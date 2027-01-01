'use strict';
const {Store}=require('../src/store.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {_electron}=require('playwright');
const live=process.env.REFMAN_LIVE_AI==='1';
async function check(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-autocheck-'));
  console.log('Synthetic review',root);
  const store=new Store(path.join(root,'Paper.refman'));
  const p=await store.create('Campus design');
  p.sources=[{number:4,id:'s4',type:'book',title:'Designing quiet libraries',authors:[{family:'Wood',given:'Sam'}],publisher:'Example Press',year:'2021',content:'Designing quiet libraries by Sam Wood. Published in 2024. First and only edition. Example Press.',include:true,
    evidence:[{field:'year',provider:'Publisher',status:'verified',value:'2024'}]}];
  await store.save(p);
  const app=await _electron.launch({executablePath:process.env.REFMAN_EXECUTABLE,args:[],env:{...process.env,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_PROJECT:store.folder,REFMAN_TEST_OFFLINE_WORD:'1'}});
  try{
    const page=await app.firstWindow();page.setDefaultTimeout(live?190000:16000);
    const $=s=>page.locator(s),click=s=>$(s).click(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await $('#source-title').waitFor();
    await app.evaluate(({app,clipboard},live)=>{
      const ai=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs')('./ai.cjs');
      global.requests=[];global.copies=0;clipboard.write=()=>global.copies++;
      if(live)ai.configure({home:app.getPath('appData')+'/Refman/codex-auth'});
      else ai.status=async()=>({connected:true,message:'Test account'});
      const review=ai.review;
      ai.review=async (payload,progress)=>{
        global.requests.push(payload.scope);
        return live?review(payload,progress):JSON.stringify({findings:[{number:4,field:'year',issue:'The saved year conflicts with the publication year.',evidence:'Published in 2024',severity:'important',value:'2024'}]});
      };
    },live);
    await page.reload();await $('#review-source').waitFor({timeout:10000});
    await click('#review-source');await $('#review-auto').check();await click('#close-review');
    await $('#metadata-form [name=year]').fill('2022');
    await $('#source-review-hint.notice').waitFor();
    console.log('Warning',await $('#source-review-hint').textContent());
    assert.equal((await store.open()).sources[0].year,'2022');
    await click('#review-source');await $('.review-finding').first().waitFor();
    assert.match(await $('#review-results').textContent(),/2024/);
    await page.screenshot({path:path.join(root,'warning.png')});
    await click('#close-review');
    await click('[data-view=citations]');await click('#copy-bibliography');
    await $('.review-finding').first().waitFor();
    assert.equal(await app.evaluate(()=>global.copies),0);
    await click('#start-review');await $('#review-dialog').waitFor({state:'hidden'});await $('#copy-bibliography:enabled').waitFor();console.log('After review',await $('#toast').textContent(),await app.evaluate(()=>global.requests));
    assert.equal(await app.evaluate(()=>global.copies),1);
    await click('#copy-bibliography');await page.waitForFunction(()=>!document.querySelector('#copy-bibliography').disabled);
    assert.deepEqual(await app.evaluate(()=>global.requests),['source','list']);
    assert.equal(await app.evaluate(()=>global.copies),2);
    assert.equal((await store.open()).sources[0].year,'2022');
    await page.reload();await click('#review-source');assert.ok(!await $('#review-auto').isChecked());
    assert.deepEqual(errors,[]);
    console.log('PASS opt-in after save, list check before copy, no silent corrections, no repeated check, reset on reload');
  }finally{await app.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
