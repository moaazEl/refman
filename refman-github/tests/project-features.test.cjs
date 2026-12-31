'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {localRequest}=require('../src/project-chat.cjs');
const {formatSource}=require('../src/citations.cjs');
const {warningLevels}=require('../src/warnings.js');
const {buildPrompt,parseReply}=require('../src/ai.cjs')._test;
const act={id:'a',number:4,title:'Fictional Library Act',year:'2020',type:'legislation',jurisdiction:'Qld',subdivision:'s 12',content:'Fictional text',notes:'Sensitive notes',include:true};
const project={sources:[{id:'b',number:1,title:'Another book'},act,{id:'c',number:6,title:'Unrelated',content:'Omit this text'}]};
const opts={mode:'chat',sourceId:'b',project};
test('A pasted identifier imports locally and does not run a search for questions or corrections',async()=>{
  const inputs=[];
  const run=message=>localRequest({...opts,message},async v=>{inputs.push(v);return {title:'Found it'};});
  for(const m of ['doi: 10.1000/abc','https://example.org/new','Add https://example.org/study.']){
    const result=await run(m);assert.equal(result.proposal.action,'create');assert.ok(result.local);
  }
  for(const m of ['Can you explain https://example.org/new?','Change this title to https://example.org/','Do not add https://example.org/'])assert.equal(await run(m),undefined);
  assert.deepEqual(inputs,['10.1000/abc','https://example.org/new','https://example.org/study']);
});
test('Copies are resolved by number and a new subdivision keeps the same legal year',async()=>{
  const {proposal}=await localRequest({...opts,message:'Duplicate Source 4 for section 65(1)(a)'});
  assert.deepEqual(proposal,{sourceId:'a',action:'duplicate',changes:{subdivision:'s 65(1)(a)'}});
  const second={...act,id:'d',number:7,...proposal.changes},context={sources:[act,second]};
  for(const s of context.sources){
    const r=formatSource(s,context);
    assert.equal(r.parenthetical,'(Fictional Library Act 2020 (Qld), '+s.subdivision+')');
    assert.equal(r.referenceHtml,'<i>Fictional Library Act 2020</i> (Qld) '+s.subdivision+'.');
  }
  assert.equal(act.subdivision,'s 12');
  assert.ok(!(await localRequest({...opts,message:'Duplicate Source 5'})).proposal);
  await assert.rejects(localRequest({...opts,sourceId:'gone',message:'Duplicate Source 4'}));
});
test('Project index and evidence are scoped and a new record cannot become a correction',()=>{
  const message='Can you discuss source 4?';
  const body=JSON.parse(buildPrompt({...opts,message}).split('SUPPLIED DATA:\n').at(-1));
  assert.deepEqual(body.sourceIndex.map(s=>s.number),[1,4,6]);
  assert.deepEqual(body.sources.map(s=>s.number),[1,4]);
  assert.doesNotMatch(JSON.stringify(body),/Sensitive notes|Omit this text/);
  const reply=(action,sourceId,message)=>parseReply(JSON.stringify({reply:'Review',proposal:{action,sourceId,changes:[{field:'title',value:'Book'},{field:'url',value:'https://example.org/unprovided'},{field:'include',value:'true'}]}}),'b',{...opts,message}).proposal;
  assert.equal(reply('correct','b','Add a new book'),undefined);
  assert.equal(reply('correct','b','Correct Source 4'),undefined);
  assert.equal(reply('duplicate','b','Duplicate Source 4'),undefined);
  assert.equal(reply('create','','What does this paper mean?'),undefined);
  assert.deepEqual(reply('create','','Add a book titled Book').changes,{title:'Book'});
});
test('Year warnings stay prominent and journal pagination can be reviewed quietly',()=>{
  const check=year=>warningLevels({title:'Article',type:'journal',year},{minYear:2019,maxYear:2026},['Crossref supplies metadata.'],[{field:'pages',status:'unverified'}]);
  for(const y of ['2019','2026']){assert.equal(check(y).urgent.length,0);assert.equal(check(y).optional.length,2);}
  for(const y of ['','20xx','2018','2027'])assert.equal(check(y).urgent.length,1);
  assert.equal(check('n.d.').check.length,1);
  assert.equal(warningLevels({...act,type:'case'},{},[],[{field:'pages'}]).urgent.length,1);
});
