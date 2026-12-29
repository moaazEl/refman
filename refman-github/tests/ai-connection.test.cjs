'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {chat,_test:ai}=require('../src/ai.cjs');
const opts={mode:'summary',sourceId:'a',project:{sources:[{id:'a',abstract:'Actual evidence',summary:'Old summary'},{id:'b',content:'Unrelated evidence'}]}};
const check=async()=>({connected:true});
test('sign-in requires successful ChatGPT status',()=>{
  assert.ok(ai.signedIn({code:0,stderr:'Logged in using ChatGPT'}));
  for(const stderr of ['not logged in using ChatGPT','Logged in using an API key',''])assert.equal(ai.signedIn({code:0,stderr}),false);
});
test('subscription default, no model pin, source scope and recovered response',async()=>{
  let args,input;
  const execute=async(a,o)=>{
    args=a;input=o.input;
    o.onLine('{"type":"error","message":"retrying"}');
    o.onLine(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:JSON.stringify({reply:'• **Finding:** 20 of 32',proposal:{sourceId:'a',changes:[{field:'year',value:'2024'}]}})}}));
    return {code:0};
  };
  assert.deepEqual(await chat(opts,undefined,{check,execute}),{reply:'• Finding: 20 of 32'});
  assert.doesNotMatch(args.join(' '),/--model\b|\s-m\b|\bmodel=|gpt-\d/);
  for(const a of ['--ignore-user-config','--ephemeral','read-only','forced_login_method="chatgpt"','features.shell_tool=false','web_search="disabled"'])assert.ok(args.includes(a));
  assert.match(input,/Actual evidence/);assert.doesNotMatch(input,/Unrelated evidence|Old summary/);
});
test('metadata, notes and missing images alone do not trigger inference',async()=>{
  let calls=0;
  for(const mode of ['extract','summary'])await assert.rejects(chat({...opts,mode,project:{sources:[{id:'a',doi:'10.0000/fixture',notes:'notes',attachments:[{missing:true,path:'missing.png'}]}]}},undefined,{check:async()=>{calls++;}}),/Source text \/ excerpts/);
  assert.equal(calls,0);
});
for(const [reason,pattern] of [['400 model_not_found model_not_in_accessible_catalog',/unavailable/],['401 authentication expired',/sign in again/],['429 usage_limit_reached',/usage limit/],['network failed',/internet/],['context_length_exceeded',/too long/],['internal error',/could not complete/]])
test('safe message for '+reason,async()=>{
  const execute=async(_,o)=>{o.onLine(JSON.stringify({type:'turn.failed',error:{message:reason+' SECRET'}}));return {code:1};};
  await assert.rejects(chat(opts,undefined,{check,execute}),e=>pattern.test(e.message)&&!e.message.includes('SECRET'));
});
test('empty reply and timeout cannot become a summary',async()=>{
  assert.throws(()=>ai.parseReply('{"reply":"  "}'),/usable/);
  await assert.rejects(chat(opts,undefined,{check,execute:async()=>{throw Error('took too long SECRET');}}),e=>/too long/.test(e.message)&&!e.message.includes('SECRET'));
});
