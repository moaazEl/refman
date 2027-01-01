'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {prepare,parse,check}=require('../src/review.cjs');
const ai=require('../src/ai.cjs');
const s={number:4,id:'a',title:'Campus design',authors:[{family:'Ivy',given:'Jay'}],include:true,year:'2021',content:'Published in 2024',type:'book',publisher:'Demo',notes:'PRIVATE-NOTE',summary:'PRIVATE-SUMMARY'};
const p={id:'p',draft:'PRIVATE-DRAFT',question:'PRIVATE-QUESTION',chat:['PRIVATE-CHAT'],sources:[s,{...s,number:9,id:'b',include:false,title:'EXCLUDED'}]};
const list={scope:'list'},data=prepare(p,list)[0];
const item={number:4,field:'year',value:'2024',evidence:'Published in 2024',severity:'important',issue:'Year mismatch'};
const read=(f={},payload=data)=>parse(JSON.stringify({findings:[{...item,...f}]}),payload)[0];
test('Review sends only requested records and includes actual rendered output',()=>{
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE|EXCLUDED/);
  assert.match(data.records[0].reference,/<i>Campus design<\/i>/);
  assert.match(data.records[0].parenthetical,/Ivy, 2021/);
  assert.equal(prepare(p,{scope:'library'})[0].records.length,2);
  assert.throws(()=>prepare(p,{scope:'source',sourceId:'absent'}));
  assert.throws(()=>prepare({...p,sources:[]},list));
});
test('Only explicit independent evidence allows a change',()=>{
  assert.equal(read().value,'2024');
  assert.equal(read({value:'2025'}).value,'');
  assert.equal(read({evidence:'Publisher invented'}).value,'');
  assert.equal(read({field:'reference',value:'Citation'}).value,'');
  assert.throws(()=>read({number:9}));
  assert.throws(()=>read({field:'include'}));
  assert.throws(()=>parse('broken',data));
  for(const content of ['Cited 2024','Published in 2024 and published in 2023','']){
    const ctx=prepare({sources:[{...s,content}]},list)[0];
    assert.equal(read({},ctx).value,'');
  }
  const ctx=prepare({sources:[{...s,evidence:[{field:'year',status:'verified',value:'2020'}]}]},list)[0];
  assert.equal(read({},ctx).value,'');
  assert.equal(read({value:'2020'},ctx).value,'2020');
});
test('Scoped ordered batches and cancellation prevent an incomplete all-clear',async()=>{
  const proj={sources:Array.from({length:26},(_,i)=>({...s,id:'id'+i,number:i+1}))};
  const batches=prepare(proj,list);
  assert.equal(batches.length,3);assert.equal(batches[0].order.length,26);
  let active=true,calls=0;
  await assert.rejects(check(proj,list,{review:async()=>{calls++;active=false;return '{"findings":[]}';}},()=>{},()=>active),/cancelled/);
  assert.equal(calls,1);
});
test('Review refuses disconnected sessions before sending data',async()=>{
  let sent=false;
  await assert.rejects(ai.review(data,()=>{},{check:async()=>({connected:false}),execute:async()=>{sent=true;}}),/Connect/);
  assert.equal(sent,false);
});
