'use strict';
// Reproducible layout checks and screenshots with fictional local data.
const {Store}=require('../src/store.cjs');
const {_electron}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');

async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-design-'));
  console.log(root);
  const profile=path.join(root,'profile'), recent=[];
  for(const name of ['Sleep and learning','Clinical practice','Research methods']){
    const store=new Store(path.join(root,name+'.refman'));
    const p=await store.create(name);
    recent.push({path:store.folder,name,id:p.id});
    if(recent.length===2)continue;
    if(recent.length===3){
      p.sources=[{id:'t',type:'book',number:1,authors:[{family:'Park',given:'Jo'}],year:'2024',title:'Research methods',publisher:'Sun Press',include:false}];
      await store.save(p);continue;
    }
    p.question='How does sleep quality affect learning and memory in university students?';
    p.sources=[
      ['Sleep quality and memory in university students','Hart','2024'],
      ['Evening routines and academic performance','Patel','2023'],
      ['Studying after dark','Chen','2025','book'],
      ['Sleep habits during clinical placement','Reed','2023'],
      ['The role of rest in long-term learning','Clarke','2021'],
      ['Keeping a sleep diary','Green','2022','report'],
      ['A longitudinal study of sleep and attention in first-year undergraduates living away from home '.repeat(4),'Martin','']
    ].map(([title,family,year,type='journal'],i)=>({
      id:'reading'+i,number:i+1,title,type,year,authors:[{family,given:'Isla'},...(!i?[{family:'Wong',given:'James'}]:[])],
      ...(type==='journal'?{container:'Journal of Student Research',volume:'12',issue:'3',pages:'115–128'}:{publisher:'Lake Press'}),
      include:[0,1,3,4].includes(i),notes:'Compare the findings with Patel’s study of evening routines. Look for differences in how each study measured sleep.',
      summary:'Students with consistent sleep schedules recalled more words the next day.',content:'Sample text for layout tests.'
    }));
    p.chat=[{role:'user',content:'How could I use this study in my introduction?',sourceId:'reading0'},
      {role:'assistant',content:'Use Hart and Wong to connect sleep quality with memory. Students who slept more consistently recalled more words the next day.\n\nYou could then bring in Patel to explore how evening routines might affect that pattern.',sourceId:'reading0'}];
    await store.save(p);
  }
  fs.mkdirSync(profile);fs.writeFileSync(path.join(profile,'recent.json'),JSON.stringify(recent));
  const app=await _electron.launch({...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),env:{...process.env,REFMAN_TEST_PROJECT:'',REFMAN_USER_DATA:profile,REFMAN_LIVE_AI:'0',REFMAN_TEST_OFFLINE_WORD:'1'}});
  try{
    const page=await app.firstWindow(),errors=[];
    const $=s=>page.locator(s), click=s=>$(s).click();
    page.setDefaultTimeout(7500);page.on('pageerror',err=>errors.push(err.message));
    await $('#recent-choices button').first().waitFor();
    await app.evaluate(({app})=>{
      const req=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs');
      req('./ai.cjs').chat=async()=>({reply:'Test summary complete.'});
      req('./ai.cjs').status=async()=>({connected:true,message:'Connected with ChatGPT. Your plan limits apply.'});
    });
    await page.reload();await $('#recent-choices button').first().waitFor();await $('#appearance').selectOption('dark');
    const resize=async(w,h)=>{await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(...size),[w,h]);await page.waitForTimeout(200);};
    async function shot(name){
      await page.mouse.move(1,1);
      await page.waitForTimeout(220);
      const overflow=await page.evaluate(()=>{
        const bad=[];
        for(const selector of ['html','body','main','.tabs','.topbar','#library-view','.detail-tabs','.detail-scroll','.source-panel','.source-list','.gpt-panel','.chat-messages','.citation-workspace','.brief-workspace','.surface','.detail-footer','.panel-heading','.sidebar','.gpt-heading','.chat-composer']){
          for(const el of document.querySelectorAll(selector)){
            if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)bad.push(selector+' overflows '+(el.scrollWidth-el.clientWidth)+'px');
          }
        }
        if(document.querySelector('#library-view.active')&&document.body.scrollHeight>window.innerHeight+2)bad.push('window scrolls vertically');
        return bad;
      });
      if(overflow.length)errors.push(name+' '+overflow.join(', '));
      await page.screenshot({path:path.join(root,name+'.png'),scale:'css'});
    }
    await resize(1440,920);await shot('welcome');
    await click('#recent-choices .project-item:first-child');await $('#source-title').waitFor();
    await shot('details');
    await click('[data-detail=preview]');await $('#reference-preview > div').first().waitFor();await shot('preview');
    await click('[data-detail=reading]');await shot('notes');
    await click('#add-source');await shot('add');await page.keyboard.press('Escape');
    await click('[data-view=citations]');await $('#bibliography-preview p').first().waitFor();await shot('citations');
    await click('[data-view=brief]');await shot('brief');
    await click('[data-view=library]');await click('[data-detail=preview]');
    await $('#appearance').selectOption('light');await shot('light');
    await $('#appearance').selectOption('dark');
    await resize(1280,800);await shot('laptop');
    await resize(1060,720);await shot('compact');
    await click('[data-detail=metadata]');await click('#sources .source-row:last-child');await shot('long');
    await click('#sources .source-row:first-child');await click('[data-detail=reading]');await shot('compact-notes');
    await click('#expand-chat');await shot('expanded');await page.keyboard.press('Escape');
    await click('[data-view=citations]');await shot('compact-citations');await click('[data-view=library]');
    {
      await $('#chat-input').fill('Unsent message');
      await click('#toggle-companion');assert.ok(!await $('#chat-input').isVisible());
      await click('#toggle-projects');assert.ok(!await $('#projects').isVisible());
      await shot('focused');
      await click('#toggle-projects');await click('#toggle-companion');
      assert.equal(await $('#chat-input').inputValue(),'Unsent message');
      await click('#expand-chat');await click('#toggle-companion');assert.ok(await $('#source-detail').isVisible());
      await click('#toggle-companion');assert.ok(await $('#source-detail').isVisible());
    }
    await click('#toggle-companion');await click('#duplicate-source');await $('#apply-proposal').waitFor();
    await shot('duplicate');await click('#dismiss-proposal');
    await click('#toggle-companion');await click('#summarize');await $('#chat-input').waitFor();
    await page.waitForFunction(()=>document.querySelector('#source-summary').value==='Test summary complete.');
    assert.equal(await $('#chat-input').inputValue(),'Unsent message');
    await click('#projects .project-item:nth-child(2)');await $('#source-empty').waitFor();
    await shot('empty');
    await $('#projects .project-item').filter({hasText:'Research methods'}).click();
    await $('.chat-starters button').first().waitFor();await shot('starters');
    await $('.chat-starters button').first().click();assert.match(await $('#chat-input').inputValue(),/research question/);
    assert.equal(await $('.chat-message').count(),0);
    await resize(1200,770);await shot('medium');
    await resize(1440,920);await click('#toggle-companion');await click('#toggle-projects');await shot('wide');
    assert.deepEqual(errors,[]);console.log('Layout and workspace interactions passed');
  }finally{await app.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1});
