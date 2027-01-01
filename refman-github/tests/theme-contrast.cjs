'use strict';
// REFMAN_EXECUTABLE=/path/to/Refman.app/Contents/MacOS/Refman node tests/theme-contrast.cjs
// Offline DOM audit. No screen capture, clipboard, accounts or user projects.
const {_electron:electron}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Store}=require('../src/store.cjs');

// This function runs in Chromium. Test the normal-size text target for headings too.
// Inactive controls are counted separately. Test both stops of gradient surfaces.
function scan({area,minimum}){
  const host=document.querySelector(area);
  if(!host)throw Error('Section not found '+area);
  const cache=new Map(),pixel=document.createElement('canvas');
  pixel.width=pixel.height=1;
  const ctx=pixel.getContext('2d',{willReadFrequently:true});
  function rgba(css){
    if(!cache.has(css)){
      if(!CSS.supports('color',css))throw Error('Unsupported colour '+css);
      ctx.clearRect(0,0,1,1);ctx.fillStyle=css;ctx.fillRect(0,0,1,1);
      cache.set(css,Array.from(ctx.getImageData(0,0,1,1).data,v=>v/255));
    }
    return cache.get(css);
  }
  function over([r,g,b,a],[x,y,z,c],opacity=1){
    const k=c*(1-a),alpha=a+k;
    if(!alpha)return [0,0,0,0];
    return [(r*a+x*k)/alpha,(g*a+y*k)/alpha,(b*a+z*k)/alpha,alpha*opacity];
  }
  function luminance(rgb){
    const [r,g,b]=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  const hex=c=>'#'+c.slice(0,3).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
  const transparent=[0,0,0,0],white=[1,1,1,1];
  const layers=new Map();
  function backgrounds(node){
    if(layers.has(node))return layers.get(node);
    const style=getComputedStyle(node),base=rgba(style.backgroundColor);
    let colours=[base];
    if(style.backgroundImage.includes('gradient(')){
      const stops=style.backgroundImage.match(/rgba?\([^)]*\)/g);
      if(!stops?.length)throw Error('Unparsed gradient '+style.backgroundImage);
      colours=stops.map(stop=>over(rgba(stop),base));
    }
    const layer={colours,opacity:Number(style.opacity)};
    layers.set(node,layer);
    return layer;
  }
  const samples=[];
  let disabled=0;
  for(const el of [host,...host.querySelectorAll('*')]){
    if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||el.matches('option,script,style'))continue;
    const control=el.matches('input,textarea,select');
    const hint=el.matches('input:placeholder-shown,textarea:placeholder-shown');
    const label=hint?el.placeholder:control?(el.matches('select')?el.selectedOptions[0]?.text:el.value):
      [...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join(' ');
    if(!label?.trim()||el.matches('input[type=checkbox],input[type=radio],input[type=hidden]'))continue;
    if(el.closest(':disabled')){disabled++;continue;}
    const style=getComputedStyle(el,hint?'::placeholder':null);
    const fg=[...rgba(style.color)];
    if(hint)fg[3]*=Number(style.opacity);
    // Composite twice, with and without the glyph. Respect transparent child
    // backgrounds and apply each ancestor's opacity to the whole subtree.
    let pairs=[[fg,transparent]];
    for(let n=el;n;n=n.parentElement){
      const {colours,opacity}=backgrounds(n);
      pairs=pairs.flatMap(pair=>colours.map(c=>pair.map(p=>over(p,c,opacity))));
    }
    const worst=pairs.map(pair=>{
      const [ink,paper]=pair.map(p=>over(p,white));
      const [a,b]=[luminance(ink),luminance(paper)].sort((x,y)=>x-y);
      return {ratio:(b+.05)/(a+.05),ink:hex(ink),paper:hex(paper)};
    }).sort((a,b)=>a.ratio-b.ratio)[0];
    const target=el.id?'#'+el.id:el.localName+(el.name?'[name='+el.name+']':'')+[...el.classList].map(c=>'.'+c).join('');
    samples.push({...worst,target:target+(hint?'::placeholder':''),label:label.trim().slice(0,44),hint});
  }
  samples.sort((a,b)=>a.ratio-b.ratio);
  return {count:samples.length,disabled,hints:samples.filter(s=>s.hint).length,
    lowest:samples[0],failures:samples.filter(s=>s.ratio<minimum)};
}

async function audit(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-contrast-'));
  const store=new Store(path.join(root,'Contrast.refman'));
  const p=await store.create('Reading in libraries');
  p.sources=[1,2].map(n=>({
    id:'fixture-'+n,number:n,type:'journal',year:n===1?'2014':'2022',
    title:n===1?'A study of reading spaces':'Library design',
    authors:[{family:n===1?'West':'Lee',given:'Ada'}],container:'Example Journal',
    include:n===1,volume:'3',pages:'5–12',notes:'Check the reading section.',
    warnings:['Check the sample population.','Page metadata was supplied by the publisher.']
  }));
  p.chat=[{role:'user',content:'What does this study say?',sourceId:'fixture-1'},
    {role:'assistant',content:'This sample includes local students.',sourceId:'fixture-1'}];
  await store.save(p);
  const executablePath=process.env.REFMAN_EXECUTABLE||path.resolve(__dirname,'../dist/Refman-darwin-arm64/Refman.app/Contents/MacOS/Refman');
  const app=await electron.launch({executablePath,args:[],env:{...process.env,
    REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_PROJECT:store.folder,
    REFMAN_LIVE_AI:'0',REFMAN_TEST_OFFLINE_WORD:'1'}});
  try{
    const page=await app.firstWindow(),errors=[],failures=new Set();
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
    const $=s=>page.locator(s),click=s=>$(s).click();
    const minimum=4.5;
    let count=0,hints=0,disabled=0;
    const describe=s=>s.target+' “'+s.label+'” '+s.ink+' on '+s.paper+' '+s.ratio.toFixed(3)+':1';
    async function check(area){
      await $(area).first().waitFor();
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.allSettled(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished));
      });
      const data=await page.evaluate(scan,{area,minimum});
      assert.ok(data.count,'No visible text in '+area);
      count+=data.count;hints+=data.hints;disabled+=data.disabled;
      console.log(area,data.count+' samples, '+data.hints+' placeholders, lowest '+describe(data.lowest));
      for(const f of data.failures)failures.add(area+' '+describe(f));
    }
    await $('#source-title').waitFor();
    assert.equal(await $('#project-title').textContent(),p.name);
    await $('#appearance').selectOption('dark');
    await page.waitForSelector('html[data-theme=dark]');
    await page.mouse.move(0,0);
    await page.evaluate(()=>document.querySelectorAll('#source-warnings details,#metadata-form details').forEach(d=>d.open=true));
    for(const level of ['urgent','check','optional'])await $('#source-warnings .notice.'+level+' p').waitFor();
    await $('#chat-messages .assistant').waitFor();
    await check('body');
    for(const mode of ['reading','preview','history']){
      await click('[data-detail='+mode+']');
      if(mode==='preview')await page.waitForFunction(()=>document.querySelector('#parenthetical-preview').textContent.includes('West'));
      await check('#source-detail');
    }
    await click('#add-source');await check('#add-dialog');await page.keyboard.press('Escape');
    await click('[data-view=citations]');await $('#bibliography-preview p').first().waitFor();
    await page.evaluate(()=>document.querySelectorAll('#bibliography-warnings details').forEach(d=>d.open=true));
    await check('#citations-view');
    await click('[data-view=brief]');await check('#brief-view');
    console.log('Dark theme',count,'samples including',hints,'placeholders and excluding',disabled,'inactive controls');
    assert.ok(hints>0,'No visible placeholders measured');
    assert.deepEqual(errors,[]);
    assert.equal(failures.size,0,'Text below '+minimum+':1\n'+[...failures].join('\n'));
  }finally{await app.close();}
}
audit().catch(error=>{console.error(error);process.exitCode=1;});
