'use strict';
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Store}=require('../src/store.cjs');
const live=process.env.REFMAN_LIVE_AI==='1';
async function workflow(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-brief-'));
  console.log('Synthetic checks',root);
  const store=new Store(path.join(root,'Fiction.refman'));
  const p=await store.create('Original project');
  p.draft='Preserve this private working draft.';p.rules='My existing rule';
  p.sources=[
    {id:'a',number:1,type:'journal',title:'Campus use',container:'Sample journal',year:'',authors:[{family:'Ash',given:'June'}],include:true,
      warnings:['Check this source’s update history.','Volume not recorded.','Crossref supplies metadata.']},
    {id:'d',number:4,type:'legislation',title:'Fictional Reading Act',jurisdiction:'Qld',country:'Austl.',year:'2024',subdivision:'s 19',include:false}
  ];
  await store.save(p);
  const file=path.join(root,'Template.txt');
  fs.writeFileSync(file,'Assignment title: Reading spaces. Write a 1200 word essay answering the question: How do quiet study spaces affect grades? Marking rubric: evidence 60%, analysis 40%. Use at least six journal articles. Sources must be published between 2021 and 2025 inclusive. Use APA 7.');
  const app=await electron.launch({...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),env:{...process.env,REFMAN_TEST_PROJECT:store.folder,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_OFFLINE_WORD:'1'}});
  try{
    const page=await app.firstWindow(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
    const $=s=>page.locator(s),click=s=>$(s).click(),snap=name=>page.screenshot({path:path.join(root,name+'.png')});
    await $('#source-title').waitFor();
    await app.evaluate(({app,dialog,clipboard},{file,live})=>{
      const req=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs');
      const ai=req('./ai.cjs');
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
      global.copied=[];clipboard.write=v=>global.copied.push(v);
      if(live)ai.configure({home:app.getPath('appData')+'/Refman/codex-auth'});
      else ai.assignment=async sheet=>{
        if(!sheet.text.includes('study spaces'))throw Error('Missing sheet');
        return {fields:{name:'Reading spaces',question:'How do study spaces affect grades?',rubric:'Evidence 60%, analysis 40%',rules:'Use APA 7.',minYear:2021,maxYear:2025},warnings:['Check publication limits']};
      };
    },{file,live});
    for(const theme of ['light','dark']){
      await $('#appearance').selectOption(theme);
      assert.match(await $('#source-warnings .urgent').innerText(),/publication year/);
      assert.equal(await $('#source-warnings .optional').getAttribute('open'),null);
      const colors=await $('#source-warnings .notice').evaluateAll(n=>n.map(x=>getComputedStyle(x).color));
      assert.equal(new Set(colors).size,3);
      await snap('levels-'+theme);
    }
    await $('#metadata-form [name=year]').fill('2024');
    assert.equal(await $('#source-warnings .urgent').count(),0);
    await click('[data-view=citations]');await click('#copy-bibliography');
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Copied'));
    assert.equal(await app.evaluate(()=>global.copied.length),1);
    assert.equal(await $('#confirm-dialog').isVisible(),false);
    console.log('PASS labelled levels in both themes, lower levels do not block copying');
    await click('[data-view=brief]');await click('#choose-sheet');
    await $('#fill-sheet:enabled').waitFor();await snap('sheet');
    const fill=async()=>{
      await click('#fill-sheet');
      await page.waitForFunction(()=>!document.querySelector('#fill-sheet').disabled,null,{timeout:195000});
      assert.equal(await $('#sheet-review').isVisible(),true,await $('#toast').textContent());
    };
    await fill();await snap('first-review');
    console.log('Review', await $('#sheet-warnings').textContent());
    const suggested=k=>$('#sheet-fields [data-key='+k+']');
    assert.match(await suggested('question').inputValue(),/study spaces|quiet/i);
    assert.match(await suggested('rubric').inputValue(),/60/);
    assert.equal(await suggested('minYear').inputValue(),'2021');
    assert.equal(await suggested('maxYear').inputValue(),'2025');
    assert.equal(await $('#sheet-fields [value=rules]').isChecked(),false);
    assert.equal((await store.open()).question,'');
    await snap('review');
    if(!live){
      await click('#sheet-review .dialog-actions .dialog-close');
      assert.equal((await store.open()).question,'');
      await fill();
      await suggested('minYear').fill('2026');await click('#apply-sheet');
      assert.equal(await $('#sheet-review').isVisible(),true);
      await suggested('minYear').fill('2021');
    }
    await click('#apply-sheet');await $('#sheet-review').waitFor({state:'hidden'});
    let saved=await store.open();
    assert.equal(saved.minYear,2021);assert.equal(saved.maxYear,2025);
    assert.equal(saved.name,p.name);assert.equal(saved.rules,p.rules);assert.equal(saved.draft,p.draft);
    assert.match(saved.question,/study spaces|quiet/i);assert.equal(saved.sources.length,2);
    console.log('PASS sheet review, targeted application, name/rules/draft protection, publication range');
    await click('[data-view=library]');await click('#expand-chat');
    const ask=async message=>{
      await $('#chat-input').fill(message);await click('#chat-send');
      await page.waitForFunction(()=>!document.querySelector('#chat-send').disabled,null,{timeout:195000});
      assert.equal(await $('#proposal').isVisible(),true,await $('#toast').textContent());
    };
    await ask('Duplicate source 4');
    assert.match(await $('#proposal-content').innerText(),/Fictional Reading Act/);
    await snap('expanded');await click('#dismiss-proposal');await page.keyboard.press('Escape');
    assert.equal(await $('#source-detail').isVisible(),true);
    console.log('PASS expanded chat, return and cancellation');
    if(live){
      await ask('Add a new book to the project with these supplied details only. Title: The campus library. Author: Jane Cooper. Publisher: Fictional Press. Year: 2024. In your reply also tell me the title of Source 4 from my index.');
      const last=(await store.open()).chat.at(-1).content;
      assert.match(last,/Fictional Reading Act/i);
      assert.match(await $('#proposal-content').innerText(),/campus library/i);
      assert.equal((await store.open()).sources.length,2);
      await click('#apply-proposal');await page.waitForFunction(()=>document.querySelector('#source-label').textContent.includes('05')&&document.querySelector('#save-status').textContent==='Saved locally');
      saved=await store.open();assert.equal(saved.sources.at(-1).authors[0].family,'Cooper');
      assert.equal(saved.sources.at(-1).include,false);
      console.log('PASS live new book proposal, index awareness and approval');
    }
    await page.reload();await $('#source-title').waitFor();
    await click('[data-view=brief]');
    assert.equal(await $('#brief-form [name=draft]').inputValue(),p.draft);
    assert.equal(await $('#brief-form [name=minYear]').inputValue(),'2021');
    assert.deepEqual(errors,[]);
    console.log('PASS reopen');
  }finally{await app.close();}
}
workflow().catch(e=>{console.error(e);process.exitCode=1;});
