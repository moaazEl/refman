'use strict';
// Run on a temporary project only. No live calls by default. REFMAN_LIVE_AI=1
// explicitly opts into synthetic requests using Refman's existing Mac sign-in.
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Store}=require('../src/store.cjs');
const live=process.env.REFMAN_LIVE_AI==='1';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-ai-workflow-'));
const profile=path.join(root,'profile');
const store=new Store(path.join(root,'Reading.refman'));
const abstract='Fictional article. Publication year: 2024. Abstract: A survey asked 32 students whether they used the campus quiet room. Exactly 20 reported using it. We did not measure grades or any other academic outcome. No statistical tests were performed.';
const stored=()=>store.open();
async function workflow(){
  const p=await store.create('Synthetic reading test');
  p.question='Does access to quiet study spaces improve student grades?';
  p.sources=['Quiet rooms on campus','Other source','Screenshot'].map((title,i)=>({
    id:'fixture-'+i,number:i+1,type:'journal',authors:[{family:'Banks',given:'Lee'}],
    year:'2021',title,container:'Fictional Campus Journal',include:false,
    doi:i===0?'10.0000/fixture':'',notes:i===0?'Look for evidence on grades.':'',
    content:i===1?'Other source only. The code is ORCHID-853.':''
  }));
  await store.save(p);
  const app=await electron.launch({
    ...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),
    env:{...process.env,REFMAN_USER_DATA:profile,REFMAN_TEST_PROJECT:store.folder,REFMAN_TEST_OFFLINE_WORD:'1'}
  });
  try{
    console.log('Profile and project are temporary',root);
    const page=await app.firstWindow(),errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    const $=s=>page.locator(s), click=s=>$(s).click();
    const select=n=>$('#sources .source-row').nth(n-1).click();
    const ready=()=>page.waitForFunction(()=>!document.querySelector('#summarize').disabled,null,{timeout:205000});
    const toast=()=>$('#toast').textContent();
    const ask=async message=>{await $('#chat-input').fill(message);await click('#chat-send');};
    const expectAnswer=async count=>{
      await ready();
      const saved=await stored();
      assert.equal(saved.chat.length,count*2,await toast());
      assert.match(await $('#ai-status').textContent(),/ChatGPT replied/);
      const last=saved.chat.at(-1);
      assert.equal(last.role,'assistant');
      console.log('Reply',count,last.content.slice(0,500));
      return last.content;
    };
    await $('#source-title').waitFor();
    assert.equal(await $('#project-title').textContent(),p.name);
    await page.waitForFunction(()=>document.querySelector('#ai-status').textContent.includes('Connect ChatGPT'));
    await click('[data-detail=reading]');
    await click('#summarize');await ready();
    assert.match(await toast(),/Source text \/ excerpts/);
    assert.doesNotMatch(await toast(),/remote method|Error:/);
    await click('#extract-details');await ready();
    assert.match(await toast(),/readable text/);
    assert.equal((await stored()).chat.length,0);
    await $('#source-content').fill(abstract);
    await click('#summarize');await ready();
    assert.match(await toast(),/Connect ChatGPT/);
    assert.equal((await stored()).chat.length,0);
    console.log('PASS empty evidence and disconnected account are handled without login or a generation');
    await app.evaluate(({app},live)=>{
      const require=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs');
      const ai=require('./ai.cjs');
      if(live){
        // Only give the official CLI its existing auth directory. The Electron
        // library and the project remain on the isolated test profile.
        ai.configure({home:app.getPath('appData')+'/Refman/codex-auth'});
        return;
      }
      global.calls=[];
      ai.status=async()=>({connected:true,message:'Signed in to ChatGPT. Fixture only.'});
      ai.chat=options=>new Promise(resolve=>{
        global.calls.push({mode:options.mode,sourceId:options.sourceId});
        global.complete=resolve;
      });
    },live);
    const status=await page.evaluate(()=>window.refman.invoke('aiStatus'));
    assert.equal(status.connected,true,status.message);
    const finish=async(reply,proposal)=>app.evaluate((_,data)=>global.complete(data),{reply,proposal});
    const waitRequest=async n=>{
      for(let i=0;i<120;i++){
        const calls=await app.evaluate(()=>global.calls);
        if(calls.length>=n){assert.equal(calls.length,n);return calls.at(-1);}
        await new Promise(r=>setTimeout(r,50));
      }
      throw Error('Expected request '+n+' but received '+await toast());
    };
    const proposal={sourceId:'fixture-0',changes:{year:'2024'},reason:'Printed publication year'};
    if(!live){
      await $('#source-notes').fill('Updated note');
      await page.evaluate(()=>{
        document.querySelector('#summarize').click();
        document.querySelector('#chat-input').value='do not send twice';
        document.querySelector('#chat-form').requestSubmit();
        document.querySelectorAll('.source-row')[1].click();
      });
      assert.deepEqual(await waitRequest(1),{mode:'summary',sourceId:'fixture-0'});
      await click('[data-detail=metadata]');
      await finish('A summary about quiet rooms.');
      await expectAnswer(1);
      assert.equal(await $('#source-title').textContent(),'Other source');
      assert.equal(await $('#source-summary').inputValue(),'');
      assert.equal(await $('[data-detail=metadata]').evaluate(el=>el.classList.contains('active')),true);
      assert.match(await $('.assistant .chat-message-label').textContent(),/Source 1/);
      await select(1);await click('[data-detail=reading]');
      assert.equal(await $('#source-summary').inputValue(),'A summary about quiet rooms.');
      console.log('PASS switch during save and duplicate submit');
      await click('#summarize');await waitRequest(2);
      await $('#source-summary').fill('My own revision');
      await click('#save-project');
      await finish('Late reply');
      await expectAnswer(2);
      assert.equal((await stored()).sources[0].summary,'My own revision');
      assert.match(await toast(),/edits were kept/);
      await click('#summarize');await waitRequest(3);
      await $('#source-content').fill('A different abstract.');
      await finish('Reply from earlier evidence');
      await expectAnswer(3);
      assert.equal((await stored()).sources[0].summary,'My own revision');
      assert.equal((await stored()).sources[0].content,'A different abstract.');
      await ask('Correct year');await waitRequest(4);
      await $('#chat-input').fill('Next unsent question');
      await select(2);
      await finish('Correct year to 2024',proposal);
      await expectAnswer(4);
      assert.equal(await $('#chat-input').inputValue(),'Next unsent question');
      assert.equal(await $('#proposal').isVisible(),false);
      await select(1);await $('#proposal').waitFor();
      await click('[data-detail=metadata]');
      await $('#metadata-form [name=year]').fill('2023');
      assert.equal(await $('#apply-proposal').isDisabled(),true);
      await ask('Anything else?');await waitRequest(5);
      await finish('Nothing to add.');
      await expectAnswer(5);
      assert.equal(await $('#proposal').isVisible(),false);
      await page.reload();await $('#source-title').waitFor();
      assert.equal(await $('#metadata-form [name=year]').inputValue(),'2023');
      assert.equal(await $('#source-summary').inputValue(),'My own revision');
      assert.equal((await stored()).sources[0].notes,'Updated note');
      assert.deepEqual(errors,[]);
      console.log('PASS retained manual edits, source changes, stale proposals, unsent text and reopen');return;
    }
    console.log('PASS existing ChatGPT sign-in');
    await click('#summarize');
    const summary=await expectAnswer(1);
    assert.match(summary,/\b20\b/);assert.match(summary,/\b32\b/);
    assert.match(summary,/grade|academic/i);assert.match(summary,/abstract|excerpt|extract/i);
    assert.equal(await $('#source-summary').inputValue(),summary);
    assert.equal((await stored()).sources[0].notes,p.sources[0].notes);
    await page.screenshot({path:path.join(root,'summary.png')});
    await ask('What p-value was reported for grades? If none was reported, state that. Keep it short. Remember my label SUNSET-246 for the next question.');
    const chat=await expectAnswer(2);
    assert.match(chat,/not|none|no |unavailable|didn.t/i);
    assert.doesNotMatch(chat,/ORCHID-853|0\.\d+/);
    await ask('Repeat my label from my last question, then propose correcting only the year field to match the publication year in the supplied excerpt. Do not change other fields.');
    const followup=await expectAnswer(3);
    assert.match(followup,/SUNSET-246/i);
    await $('#proposal').waitFor();
    assert.match(await $('#proposal-content').textContent(),/2021.*2024/);
    assert.equal((await stored()).sources[0].year,'2021');
    await select(2);assert.equal(await $('#proposal').isVisible(),false);
    await select(1);await $('#proposal').waitFor();
    await page.screenshot({path:path.join(root,'review.png')});
    await click('#apply-proposal');
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Correction applied'));
    await click('[data-detail=preview]');
    await page.waitForFunction(()=>document.querySelector('#parenthetical-preview').textContent.includes('2024'));
    assert.equal(await $('#parenthetical-preview').textContent(),'(Banks, 2024)');
    const corrected=(await stored()).sources[0];
    assert.equal(corrected.year,'2024');
    assert.ok(corrected.history.some(entry=>entry.before?.year==='2021'&&entry.changes.year==='2024'));
    console.log('PASS summary, grounded Q&A, follow-up, approval, history and citation');
    // A synthetic image ensures the year is available only to the vision path.
    await select(3);await click('[data-detail=reading]');
    const png=path.join(root,'fixture.png');
    await page.evaluate(()=>{
      const panel=document.createElement('div');panel.id='fixture';
      panel.style.cssText='position:fixed;top:0;left:0;background:white;color:black;font:26px Arial;padding:40px;z-index:99999;white-space:pre';
      panel.textContent='Campus Reading Habits\nBy June Wattle\nPublished in 2025\nFictional Campus Journal';
      document.body.append(panel);
    });
    await $('#fixture').screenshot({path:png});
    await page.evaluate(()=>document.getElementById('fixture').remove());
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},png);
    await click('#attach');
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Attachment added'));
    assert.equal(await $('#source-content').inputValue(),'');
    await click('#extract-details');
    const extract=await expectAnswer(4);
    await $('#proposal').waitFor();
    const changes=await $('#proposal-content').textContent();
    assert.match(changes,/Wattle/i);assert.match(changes,/2025/);
    assert.match(extract+' '+changes,/Campus Reading Habits/i);
    await click('#dismiss-proposal');assert.equal(await $('#proposal').isVisible(),false);
    await page.reload();await $('#source-title').waitFor();
    const saved=await stored();
    assert.equal(saved.sources[2].year,'2021');
    assert.equal(saved.sources[2].authors[0].family,'Banks');
    assert.equal(saved.sources[0].summary,summary);
    assert.equal(saved.sources[0].year,'2024');
    assert.equal(saved.chat.length,8);
    assert.deepEqual(errors,[]);
    console.log('PASS screenshot-only extraction, dismissal and reopen');
  } finally {await app.close();}
}
workflow().catch(error=>{console.error(error);process.exitCode=1;});
