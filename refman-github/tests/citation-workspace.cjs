'use strict';
const { _electron: electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {Store} = require('../src/store.cjs');
async function check() {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-ui-'));
  const store=new Store(path.join(root,'Sample.refman'));
  const p=await store.create('Sleep and learning');
  const sample={type:'journal',title:'How sleep shapes memory',authors:[{family:'Adams',given:'Taylor',suffix:'Jr.'},{family:'Chen',given:'Chris'}],container:'Journal of Learning',volume:'12',issue:'2',pages:'45-52',year:'2024',include:true};
  p.sources=[{...sample,id:'a',number:1},{...sample,id:'b',number:2,title:'The role of sleep duration',include:false}];
  await store.save(p);
  const app=await electron.launch({
    ...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),
    env:{...process.env,REFMAN_TEST_PROJECT:store.folder,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_OFFLINE_WORD:'1'}
  });
  try {
    const page=await app.firstWindow();
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.locator('#source-filter').selectOption('included');
    assert.equal(await page.locator('.source-row').count(),1);
    await page.locator('#source-filter').selectOption('all');
    await page.locator('#source-search').fill('Chen');
    assert.equal(await page.locator('.source-row').count(),2);
    await page.locator('#source-search').fill('');
    await page.locator('[data-detail=preview]').click();
    await page.waitForSelector('#reference-preview i');
    const font=selector=>page.locator(selector).evaluate(el=>[getComputedStyle(el).fontFamily,getComputedStyle(el).fontSize]);
    assert.match((await font('#reference-preview'))[0],/Times New Roman/);
    assert.match(await page.locator('#reference-preview').innerText(),/Jr[.]/);
    await page.locator('[data-view=citations]').click();
    await page.locator('#citation-sources input').last().check();
    await page.waitForSelector('#inclusion-notice');
    assert.match(await page.locator('#inclusion-notice').innerText(),/#2/);
    await page.locator('[data-view=library]').click();
    await page.locator('.source-row .include-check').last().check();
    await page.waitForFunction(()=>document.querySelector('#parenthetical-preview').innerText.includes('2024a'));
    await page.screenshot({path:path.join(root,'preview.png')});
    await page.locator('[data-view=citations]').click();
    await page.locator('#citation-sources input').first().check();
    await page.locator('#citation-sources input').last().check();
    await page.waitForFunction(()=>document.querySelector('#combined-output').innerText.includes('2024a, 2024b'));
    await page.locator('#word-font').selectOption('Arial');
    assert.equal(await page.locator('#word-size').inputValue(),'11');
    assert.match((await font('#combined-output'))[0],/Arial/);
    await page.locator('#apa-defaults').click();
    assert.equal((await font('#bibliography-preview'))[1],'16px');
    await page.locator('#save-project').click();
    await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Saved locally');
    await page.screenshot({path:path.join(root,'list.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS filter, search, author-year refresh, combined citations and font presets',root);
  } finally {await app.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
