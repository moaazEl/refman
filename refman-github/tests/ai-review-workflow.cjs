'use strict';
// Offline packaged integration test. Real UI, IPC, scope filtering, review parsing
// and storage, with the account and model response replaced inside this app only.
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Store}=require('../src/store.cjs');

async function workflow(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-review-'));
  console.log('Synthetic project and screenshots',root);
  const store=new Store(path.join(root,'Fixture.refman'));
  const p=await store.create('Fictional reference review');
  p.draft='PRIVATE-DRAFT';p.rules='Prefer original publication dates.';
  p.chat=[{role:'user',sourceId:'item4',content:'PRIVATE-CHAT'}];
  p.sources=[1,4,6].map((n,i)=>({
    id:'item'+n,number:n,type:'book',title:['Planning libraries','Studying on campus','Excluded reading'][i],
    authors:[{family:['Young','Ash','King'][i],given:'Ada'}],publisher:'Test Press',
    content:'Published in 2024',year:'2021',include:n!==6,notes:'PRIVATE-NOTE-'+n,summary:'PRIVATE-SUMMARY-'+n,
    overrides:{reference:'',parenthetical:'',narrative:n===4?'My manual citation':''},
    history:[{reason:'PRIVATE-HISTORY-'+n}]
  }));
  p.nextSourceNumber=7;
  await store.save(p);
  const app=await electron.launch({
    ...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),
    env:{...process.env,REFMAN_TEST_PROJECT:store.folder,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_OFFLINE_WORD:'1',REFMAN_LIVE_AI:'0'}
  });
  try{
    const page=await app.firstWindow(),errors=[];
    page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
    const $=s=>page.locator(s),click=s=>$(s).click(),snap=name=>page.screenshot({path:path.join(root,name+'.png')});
    await $('#source-title').waitFor();
    assert.equal(await $('#project-title').textContent(),p.name);
    await app.evaluate(({app})=>{
      const req=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs');
      const ai=req('./ai.cjs');
      global.reviewCalls=[];global.signedIn=false;
      ai.status=async()=>({connected:global.signedIn,message:global.signedIn?'Fixture connected':'Fixture offline'});
      ai.chat=ai.login=async()=>{throw Error('Unexpected request in offline review');};
      ai.review=async payload=>{
        global.reviewCalls.push(payload);
        const findings=payload.records.map(r=>({number:r.number,field:'year',value:'2024',
          issue:'Year disagrees with printed year for item '+r.number+'.',evidence:'Published in 2024',severity:'important'}));
        if(payload.scope==='source')findings.push({number:6,field:'publisher',value:'Imaginary Press',
          issue:'Publisher needs verification.',evidence:'Missing from excerpt',severity:'check'});
        return JSON.stringify({findings});
      };
    });
    const calls=()=>app.evaluate(()=>global.reviewCalls);
    const reload=async signed=>{
      await app.evaluate((_,v)=>{global.signedIn=v;},signed);
      await page.reload();
      await $('#source-title').waitFor();
      await page.waitForFunction(v=>document.querySelector('#ai-status').textContent.includes(v),signed?'Fixture connected':'Fixture offline');
    };
    const checkButton=async (id,connected)=>{
      const button=$(id);assert.equal(await button.count(),1);
      if(connected)await $(id+':enabled').waitFor();
      else assert.ok(await button.isHidden()||await button.isDisabled(),id+' must be unavailable offline');
    };
    const close=async()=>{
      if(await $('#review-dialog').isVisible())await click('#close-review');
      await $('#review-dialog').waitFor({state:'hidden'});
    };
    const open=async scope=>{
      const button=scope==='list'?'#review-list':'#review-source';
      const before=(await calls()).length;
      await checkButton(button,true);await click(button);await $('#review-dialog').waitFor();
      if(scope==='library')await $('#review-scope').selectOption('library');
      assert.equal(await $('#review-scope').inputValue(),scope);
      assert.equal(await $('#review-auto').isChecked(),false);
      assert.equal((await calls()).length,before,'Opening a review consumed AI usage');
    };
    const finding=text=>$('#review-results .review-finding').filter({hasText:text});
    const run=async(scope,expected)=>{
      const before=(await calls()).length;
      await click('#start-review');
      await finding('item '+expected[0]+'.').waitFor();
      const log=await calls();assert.equal(log.length,before+1);
      const request=log.at(-1);
      assert.equal(request.scope,scope);
      assert.deepEqual(request.records.map(r=>r.number).sort((a,b)=>a-b),expected);
      assert.doesNotMatch(JSON.stringify(request),/PRIVATE-/);
      if(scope==='list')assert.doesNotMatch(JSON.stringify(request),/Excluded reading/);
      for(const n of expected)await finding('item '+n+'.').locator('.review-apply').waitFor();
    };
    const checkSaved=async approved=>{
      const saved=await store.open();
      assert.equal(saved.draft,p.draft);assert.deepEqual(saved.chat,p.chat);
      assert.deepEqual(saved.sources.map(s=>s.id),p.sources.map(s=>s.id));
      for(const [i,s] of saved.sources.entries()){
        const initial=p.sources[i];
        const changed=approved&&s.number===4;
        assert.equal(s.year,changed?'2024':'2021');
        for(const k of ['number','include','notes','content','summary','title','publisher','overrides','authors'])
          assert.deepEqual(s[k],initial[k],k+' for source '+s.number);
        assert.deepEqual(s.history[0],initial.history[0]);
        if(changed)assert.ok(s.history.slice(1).some(h=>JSON.stringify(h).includes('2021')),'Previous year missing from correction history');
      }
    };
    await reload(false);await checkButton('#review-source',false);
    await click('[data-view=citations]');await checkButton('#review-list',false);
    assert.equal((await calls()).length,0);
    await reload(true);
    await click('#sources .source-row[aria-label^="Open source 6:"]');
    await open('source');await snap('before-review');await close();
    assert.equal((await calls()).length,0);
    console.log('PASS offline gating, opt-in and cancel before starting');
    await open('source');await run('source',[6]);
    const unsupported=finding('Publisher needs verification.');
    await unsupported.waitFor();assert.equal(await unsupported.locator('.review-apply:enabled').count(),0);
    await snap('unchecked-source');await close();await checkSaved(false);
    console.log('PASS unchecked individual source, no unsupported edit, dismissal');
    await open('library');await run('library',[1,4,6]);await close();await checkSaved(false);
    console.log('PASS optional whole-library scope and privacy');
    await click('[data-view=citations]');await open('list');await run('list',[1,4]);
    await checkSaved(false);await snap('included-list');
    await finding('item 4.').locator('.review-apply').click();
    await page.waitForFunction(()=>document.querySelector('#review-status').textContent.includes('Source 4 corrected'));
    await close();await checkSaved(true);
    await reload(false);await checkButton('#review-source',false);
    await click('#sources .source-row[aria-label^="Open source 4:"]');
    assert.equal(await $('#metadata-form [name=year]').inputValue(),'2024');
    await checkSaved(true);assert.equal((await calls()).length,3);
    assert.deepEqual(errors,[]);
    console.log('PASS included list only, approval of one field, preserved manual overrides, history and reopen');
  }finally{await app.close();}
}
workflow().catch(error=>{console.error(error);process.exitCode=1;});
