'use strict';
// Public lookup opt-in. Uses no assigned work, Word, clipboard or AI inference.
if(process.env.REFMAN_PUBLIC_TEST!=='1')throw Error('Set REFMAN_PUBLIC_TEST=1 to request the public lookup checks.');
const assert=require('node:assert/strict');
const {Store}=require('../src/store.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {_electron:electron}=require('playwright');
async function test(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'refman-lookup-'));
 const store=new Store(path.join(root,'Sample.refman'));
 const project=await store.create('Public metadata check');
 project.sources=[{id:'a',number:1,title:'Original record',year:'2020',type:'book',include:true,notes:'Untouched example',url:'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'}];
 await store.save(project);
 const app=await electron.launch({executablePath:process.env.REFMAN_EXECUTABLE,args:[],env:{...process.env,REFMAN_USER_DATA:path.join(root,'profile'),REFMAN_TEST_PROJECT:store.folder,REFMAN_TEST_OFFLINE_WORD:'1'}});
 try{
   console.log('Temporary profile',root);
   const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(26000);
   const $=q=>page.locator(q),click=q=>$(q).click();
   await $('#source-title').waitFor();
   await click('#add-source');
   await $('#lookup-input').fill('10.1371/journal.pmed.1000097');await click('#lookup-source');
   await $('#add-dialog').waitFor({state:'hidden'});
   await click('[data-detail=reading]');
   await $('#source-content').scrollIntoViewIfNeeded();
   const article=await $('#source-content').inputValue();
   console.log('DOI',article.length,await $('#reading-basis').textContent());
   assert.ok(article.length>1000);assert.doesNotMatch(article,/Cookies must be enabled/);
   await page.screenshot({path:path.join(root,'reading.png')});
   await $('#chat-input').fill('https://pubmed.ncbi.nlm.nih.gov/18048823/');await click('#chat-send');
   await $('#proposal').waitFor();
   await click('#apply-proposal');await page.waitForFunction(()=>document.querySelector('#source-label').textContent.includes('03')&&document.querySelector('#save-status').textContent==='Saved locally');
   const p=await store.open();assert.equal(p.sources[0].notes,'Untouched example');
   const s=p.sources.at(-1);console.log('PubMed',s.contentBasis,s.content.length);assert.ok(s.content.length>200);
   assert.equal(s.include,false);
   await $('#sources .source-row').first().click();await click('[data-detail=reading]');
   await click('#find-reading');
   await $('#find-reading').waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Saved locally');
   const direct=(await store.open()).sources[0];
   assert.equal(direct.title,'Original record');assert.equal(direct.notes,'Untouched example');
   console.log('PDF',direct.contentBasis,direct.content.length);
   assert.match(direct.content,/dummy\s*pdf\s*file/i);
   await page.reload();await $('#source-title').waitFor();
   await $('#sources .source-row').nth(1).click();
   assert.equal(await $('#source-content').inputValue(),article);
   assert.deepEqual(errors,[]);console.log('PASS DOI, chat PubMed lookup, public PDF and reopened text');
 }finally{await app.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
