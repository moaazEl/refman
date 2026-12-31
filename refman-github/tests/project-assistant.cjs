'use strict';
// Run with node tests/project-assistant.cjs. This is an offline-only exercise of
// the app, renderer, saved versions and proposal approval on temporary data.
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Store}=require('../src/store.cjs');

async function testAssistant(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-proposals-'));
  const store=new Store(path.join(root,'Review.refman'));
  const project=await store.create('Reviewing proposals');
  const act={
    id:'act',number:4,type:'legislation',title:'Fictional Library Act',year:'2020',
    jurisdiction:'Qld',subdivision:'s 12',country:'Austl.',url:'https://example.org/act#s12',
    include:true,authors:[],notes:'Unshared note from the Act',summary:'Old summary only',
    content:'Section 12 concerns community reading rooms.',contentBasis:'Supplied text',
    evidence:[{field:'title',value:'Fictional Library Act',provider:'Fixture supplied'}],
    history:[{reason:'Original edit only'}],overrides:{narrative:'Original manual wording'}
  };
  project.sources=[
    {id:'opening',number:1,type:'book',title:'Planning libraries',authors:[{family:'Read',given:'Jo'}],year:'2022',publisher:'Example Press',include:false},
    act,
    {id:'last',number:6,type:'book',title:'Design of reading rooms',authors:[{family:'Hall',given:'Jan'}],year:'2023',publisher:'Example Press',include:false,content:'Unshared extract from book six'}
  ];
  project.nextSourceNumber=7;
  await store.save(project);
  const attachment=path.join(root,'reading.txt');
  fs.writeFileSync(attachment,'A fictional source supplement for review.');
  await store.attach(act.id,attachment);
  const get=(p,n)=>p.sources.find(s=>s.number===n);
  const original=get(await store.open(),4);
  const app=await electron.launch({
    ...(process.env.REFMAN_EXECUTABLE?{executablePath:process.env.REFMAN_EXECUTABLE,args:[]}:{args:[path.resolve(__dirname,'..')]}),
    env:{...process.env,REFMAN_LIVE_AI:'0',REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_PROJECT:store.folder,REFMAN_TEST_OFFLINE_WORD:'1'}
  });
  try{
    console.log('Synthetic project and screenshots',root);
    const page=await app.firstWindow(),errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    const $=s=>page.locator(s),click=s=>$(s).click();
    const select=n=>click('#sources .source-row[aria-label^="Open source '+n+':"]');
    const field=key=>$('#metadata-form [name="'+key+'"]');
    const snapshot=file=>page.screenshot({path:path.join(root,file+'.png')});
    const numbers=async list=>{
      const saved=await store.open();
      assert.deepEqual(saved.sources.map(s=>s.number),list);
      assert.equal(new Set(saved.sources.map(s=>s.id)).size,list.length);
      assert.equal(saved.nextSourceNumber,list.at(-1)+1);
      assert.deepEqual(saved.sources.filter(s=>s.include).map(s=>s.number),[4]);
      return saved;
    };
    const ready=async()=>page.waitForFunction(()=>!document.querySelector('#chat-send').disabled && !document.querySelector('#save-project').disabled && !document.querySelector('#save-project').hasAttribute('aria-busy'));
    const save=async()=>{await click('#save-project');await ready();};
    const ask=async message=>{await $('#chat-input').fill(message);await click('#chat-send');await ready();};
    const proposal=async title=>{
      await $('#proposal').waitFor();
      assert.ok((await $('#proposal').textContent()).includes(title),'Proposal must identify '+title);
      await $('#apply-proposal:enabled').waitFor();
    };
    const discard=async()=>{
      await click('#dismiss-proposal');
      await $('#proposal').waitFor({state:'hidden'});
    };
    const accept=async number=>{
      await click('#apply-proposal');
      await $('#proposal').waitFor({state:'hidden'});
      await page.waitForFunction(n=>{
        const label=document.querySelector('#source-label').textContent;
        return Number(label.match(/\d+/)?.[0])===n && document.querySelector('#save-status').textContent==='Saved locally' &&
          !document.querySelector('#apply-proposal').hasAttribute('aria-busy');
      },number);
      assert.ok(await $('#metadata-form').isVisible());
    };
    const checkCopy=(copy,parent)=>{
      assert.notEqual(copy.id,parent.id);
      for(const key of ['title','year','type','url','jurisdiction','subdivision','country','content','contentBasis','evidence'])
        assert.deepEqual(copy[key],parent[key],key);
      assert.equal(copy.overrides.narrative,parent.overrides.narrative);
      assert.equal(copy.attachments[0].path,parent.attachments[0].path);
      assert.equal(fs.readFileSync(store.attachmentPath(copy.attachments[0].path),'utf8'),'A fictional source supplement for review.');
      assert.equal(copy.include,false);
      assert.equal(copy.summary||'','');
      assert.equal(copy.notes||'','');
      assert.ok(!copy.history?.some(h=>h.reason==='Original edit only'));
    };
    await $('#source-title').waitFor();
    assert.equal(await $('#project-title').textContent(),project.name);
    await app.evaluate(({app})=>{
      const require=process.getBuiltinModule('module').createRequire(app.getAppPath()+'/src/main.cjs');
      const ai=require('./ai.cjs');
      global.assistantCalls=[];
      ai.status=async()=>({connected:true,message:'Offline test response'});
      ai.chat=async options=>{
        const prompt=ai._test.buildPrompt(options);
        const payload=JSON.parse(prompt.split('SUPPLIED DATA:\n').at(-1));
        global.assistantCalls.push({message:options.message,payload});
        if(!options.message.includes('New Book'))return {reply:'No fixture proposal for this request.'};
        return {reply:'Review the supplied book details.',proposal:{action:'create',changes:{
          type:'book',title:'New Book',year:'2024',authors:[{family:'West',given:'Ada'}],publisher:'Example Press'
        },reason:'Supplied'}};
      };
    });
    const calls=()=>app.evaluate(()=>global.assistantCalls);
    const create='Add a book titled New Book by Ada West, published by Example Press in 2024.';
    await ask(create);await proposal('New Book');
    const [{payload}]=await calls();
    assert.deepEqual(payload.sourceIndex.map(s=>[s.number,s.title]),project.sources.map(s=>[s.number,s.title]));
    assert.doesNotMatch(JSON.stringify(payload),/Unshared note from the Act|Unshared extract from book six/);
    await snapshot('new-book-review');
    await numbers([1,4,6]);
    await discard();await numbers([1,4,6]);
    console.log('PASS sparse project index, limited evidence, review and dismissal of book creation');

    await select(4);await click('#duplicate-source');await proposal(act.title);
    await discard();await numbers([1,4,6]);
    await click('#duplicate-source');await proposal(act.title);
    await field('title').fill('Revised Library Act');
    assert.ok(await $('#proposal').isHidden()||await $('#apply-proposal').isDisabled(),'An edited source must invalidate an earlier copy');
    if(await $('#proposal').isVisible())await discard();
    await field('title').fill(act.title);await save();await numbers([1,4,6]);
    await click('#duplicate-source');await proposal(act.title);
    await snapshot('manual-copy-review');
    await accept(7);
    const first=await numbers([1,4,6,7]);
    checkCopy(get(first,7),original);
    const extras=$('#metadata-form details.extra-fields');
    if(!await field('subdivision').isVisible())await extras.locator('summary').click();
    await field('subdivision').fill('s 15');
    await field('url').fill('https://example.org/act#s15');
    await save();
    const edited=await numbers([1,4,6,7]);
    assert.equal(get(edited,7).subdivision,'s 15');
    assert.equal(get(edited,4).subdivision,'s 12');
    assert.equal(get(edited,4).url,act.url);
    assert.equal(get(edited,4).notes,act.notes);
    assert.equal(get(edited,4).summary,act.summary);
    console.log('PASS manual copy dismissal, stale review, approval and independent section change');

    await select(6);
    const before=(await calls()).length;
    await ask('can you add another source to the list, make it exactly like source 4');
    await proposal(act.title);
    assert.equal((await calls()).length,before,'Exact local copy requested a model');
    await numbers([1,4,6,7]);
    await select(1);await proposal(act.title);
    await snapshot('chat-copy-review');
    await accept(8);
    checkCopy(get(await numbers([1,4,6,7,8]),8),original);
    await ask('Duplicate source 5');
    assert.ok(await $('#proposal').isHidden(),'Missing source must not copy the selected record');
    await numbers([1,4,6,7,8]);
    console.log('PASS local chat duplicate by number, unrelated selection, review across switches and missing source');

    await select(1);await ask(create);await proposal('New Book');
    await numbers([1,4,6,7,8]);await accept(9);
    const final=await numbers([1,4,6,7,8,9]);
    const book=get(final,9);
    assert.equal(book.type,'book');assert.equal(book.title,'New Book');
    assert.equal(book.year,'2024');assert.equal(book.publisher,'Example Press');
    assert.deepEqual(book.authors,[{family:'West',given:'Ada'}]);
    assert.equal(book.include,false);
    assert.equal(get(final,1).title,'Planning libraries');
    assert.equal(get(final,6).title,'Design of reading rooms');
    assert.match(fs.readFileSync(path.join(store.folder,'project.txt'),'utf8'),/SOURCE 9: New Book/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(store.folder,'project.json'),'utf8')).sources.length,6);
    await page.reload();await $('#source-title').waitFor();
    await select(7);assert.equal(await field('subdivision').inputValue(),'s 15');
    await select(8);assert.equal(await field('subdivision').inputValue(),'s 12');
    await select(9);assert.equal(await field('title').inputValue(),'New Book');
    assert.ok(await $('#proposal').isHidden());
    await ask('Duplicate Source 4 for section 65(1)');await proposal('s 65(1)');
    await accept(10);
    const revised=await numbers([1,4,6,7,8,9,10]),section=get(revised,10);
    assert.equal(section.subdivision,'s 65(1)');
    assert.equal(section.url,'https://example.org/act');
    assert.equal(section.content||'','');assert.equal(section.attachments.length,0);
    assert.ok(!section.overrides?.narrative);
    assert.equal(get(revised,4).url,original.url);assert.equal(get(revised,4).content,original.content);
    assert.deepEqual(get(revised,4).attachments,original.attachments);
    console.log('PASS changed section has no stale fragment, override or prior section text');
    assert.deepEqual(errors,[]);
    console.log('PASS approved book creation, stable numbers and IDs, originals, backup records and reopen');
  }finally{await app.close();}
}
testAssistant().catch(error=>{console.error(error);process.exitCode=1;});
