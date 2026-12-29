'use strict';
// Real renderer, save, bibliography and rich clipboard payload. Intercept the last
// clipboard write in this disposable Electron process to leave the Mac untouched.
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {Store}=require('../src/store.cjs');
async function testSelection(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-selection-'));
  const store=new Store(path.join(root,'Selection.refman'));
  const p=await store.create('Selection check');
  p.sources=['Zulu','Baker','Adams'].map((family,i)=>({
    id:'item'+i,number:i+1,type:'book',title:'Research by '+family,
    authors:[{family,given:'Taylor'}],publisher:'Test Press',include:false,year:'2024'
  }));
  await store.save(p);
  const app=await electron.launch({
    ...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),
    env:{...process.env,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_PROJECT:store.folder,REFMAN_TEST_OFFLINE_WORD:'1'}
  });
  try{
    const page=await app.firstWindow(),errors=[];
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await app.evaluate(({clipboard})=>{global.copies=[];clipboard.write=data=>global.copies.push(data);});
    const copies=()=>app.evaluate(()=>global.copies);
    const saved=async()=> (await store.open()).sources.map(s=>s.include);
    const click=s=>page.locator(s).click();
    const choices=page.locator('#citation-sources input');
    const copyList=()=>click('#copy-bibliography');
    await click('[data-view=citations]');
    for(let i=0;i<3;i++)await choices.nth(i).check();
    await page.waitForFunction(()=>document.querySelector('#combined-output').innerText.includes('Zulu'));
    await copyList();
    const waitForCopies=n=>app.evaluate(async(_,n)=>{
      const start=Date.now();
      while(global.copies.length<n && Date.now()-start<4000)await new Promise(r=>setTimeout(r,20));
      return global.copies.length;
    },n).then(total=>assert.equal(total,n));
    const list=page.locator('#bibliography-preview p');
    const dialog=page.locator('#selection-dialog');
    const library=page.locator('.include-check');
    await dialog.waitFor();
    assert.equal(await page.locator('#selection-items li').count(),3);
    assert.equal(await page.locator('#use-existing').isVisible(),false);
    await page.screenshot({path:path.join(root,'add-and-copy.png')});
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await saved(),[false,false,false]);
    assert.equal((await copies()).length,0);
    await copyList();
    await click('#include-continue');
    await waitForCopies(1);
    const [copied]=await copies();
    assert.match(copied.text,/Adams,[\s\S]+Baker,[\s\S]+Zulu,/);
    assert.equal((copied.html.match(/<i>/g)||[]).length,3);
    assert.ok(copied.rtf.includes('\\fi-720'));
    assert.equal(await list.count(),3);
    assert.deepEqual(await saved(),[true,true,true]);
    assert.equal(await page.locator('#inclusion-notice').isVisible(),false);
    await copyList();
    await waitForCopies(2);
    assert.equal((await copies())[1].text,copied.text);
    console.log('PASS all citation ticks, cancel, add, formatted copy, repeat');
    await page.reload();
    await page.waitForSelector('.include-check:checked');
    assert.equal(await page.locator('.include-check:checked').count(),3);
    await library.nth(1).uncheck();
    await click('[data-view=citations]');
    await choices.nth(1).check();
    await copyList();
    await click('#use-existing');
    await waitForCopies(3);
    const current=(await copies())[2].text;
    assert.match(current,/Adams,[\s\S]+Zulu,/);
    assert.doesNotMatch(current,/Baker/);
    assert.deepEqual(await saved(),[true,false,true]);
    await page.locator('#appearance').selectOption('dark');
    await page.screenshot({path:path.join(root,'partial.png'),animations:'disabled'});
    await copyList();
    await dialog.waitFor();
    await page.screenshot({path:path.join(root,'partial-dialog.png'),animations:'disabled'});
    await click('#selection-dialog [value=cancel]');
    await dialog.waitFor({state:'hidden'});
    await click('#add-selection');
    await page.waitForFunction(()=>document.querySelectorAll('#bibliography-preview p').length===3);
    assert.deepEqual(await saved(),[true,true,true]);
    console.log('PASS saved inclusion after reopen, partial selection, keep current, add missing');
    await choices.nth(1).uncheck();
    await click('#manage-list');
    for(let i=0;i<3;i++)await library.nth(i).uncheck();
    await click('[data-view=citations]');
    await copyList();
    await page.waitForSelector('.include-check');
    assert.equal((await copies()).length,3);
    assert.deepEqual(await saved(),[false,false,false]);
    for(let i=0;i<3;i++)await library.nth(i).check();
    await click('[data-view=citations]');
    await copyList();
    await waitForCopies(4);
    assert.equal((await copies())[3].text,copied.text);
    console.log('PASS empty list guidance, rapid library ticks then immediate copy');
    await click('#manage-list');
    await library.first().uncheck();
    await click('[data-view=citations]');
    await choices.first().check();
    for(const button of ['#update-word','#export-docx']){
      await click(button);
      await dialog.waitFor();
      await click('#selection-dialog [value=cancel]');
      await dialog.waitFor({state:'hidden'});
      assert.deepEqual(await saved(),[false,true,true]);
    }
    assert.equal((await copies()).length,4);
    console.log('PASS cancelled export and Word actions, no clipboard or project changes');
    await click('#manage-list');
    await library.nth(1).uncheck();
    await page.locator('#metadata-form [name=year]').fill('2015');
    await click('[data-view=citations]');
    await copyList();
    await click('#include-continue');
    await page.waitForSelector('#confirm-dialog[open]');
    assert.equal(await page.locator('#confirm-title').textContent(),'Review reference warnings');
    assert.match(await page.locator('#confirm-text').innerText(),/2019/);
    assert.deepEqual(await saved(),[true,false,true]);
    assert.equal((await copies()).length,4);
    await click('#confirm-accept');
    await waitForCopies(5);
    const reviewed=(await copies())[4].text;
    assert.match(reviewed,/Adams,[\s\S]+Zulu, T. \(2015\)/);
    assert.doesNotMatch(reviewed,/Baker/);
    assert.deepEqual(errors,[]);
    console.log('PASS warning review after adding ticks, unrelated source excluded',root);
  } finally { await app.close(); }
}
testSelection().catch(error=>{console.error(error);process.exitCode=1;});
