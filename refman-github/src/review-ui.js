'use strict';
// Review results are ephemeral. Only an explicitly accepted correction enters a project.
function installReview({state,source,save,invoke,node,toast,run,apply,openSource,fields,readingText}){
  const $=id=>document.getElementById(id);
  const dialog=$('review-dialog'),scope=$('review-scope'),auto=$('review-auto');
  const results=$('review-results'),status=$('review-status'),start=$('start-review');
  const cache=new Map(),pending=new Set(),baseline=new Map();
  let enabled=false,token=null,timer,session=0,current=null,proceed=null,saving=false;
  const sourceKey=s=>'source/'+s.id;
  const key=(mode,s)=>mode==='source'?sourceKey(s):mode;
  const items=mode=>mode==='source'?[source()].filter(Boolean):state.project.sources.filter(s=>mode==='library'||s.include);
  const idFor=s=>JSON.stringify([...fields.map(k=>s[k]||''),s.authors,s.editors,s.number,
    s.overrides?.reference||'',s.overrides?.parenthetical||'',s.overrides?.narrative||'',!!s.overrideItalics,
    readingText(s).slice(0,10000),s.evidence,s.verification]);
  const stamp=(mode,s)=>JSON.stringify([state.project.id,state.project.rules,state.project.minYear,state.project.maxYear,
    ...(mode==='source'?[s]:items(mode)).map(x=>[x.id,x.include,idFor(x)])]);
  const fresh=entry=>entry&&entry.session===session&&entry.revision===state.revision;
  const cached=(mode,s)=>{const e=cache.get(key(mode,s));return e&&e.stamp===stamp(mode,s)?e:null;};
  const failed='No AI check was completed. You can still use the normal reference checks.';
  function refresh(){
    const s=source(),visible=enabled&&!!s;
    $('source-review-bar').hidden=$('review-source').hidden=!visible;
    $('review-list').hidden=!enabled;
    $('review-list').disabled=!state.project?.sources?.some(x=>x.include);
    const hint=$('source-review-hint');
    hint.className='';hint.textContent='';
    if(!visible)return;
    const e=cached('source',s);
    if(e?.findings.length){
      const urgent=e.findings.some(f=>f.severity==='important');
      hint.className='notice '+(urgent?'urgent':'check');
      hint.textContent=(urgent?'Needs attention':'Check')+' · '+e.findings[0].issue;
    }else hint.textContent=e?'AI · No further issues flagged':auto.checked?'Automatic checks on':'';
    $('review-source').textContent=e?.findings.length?'Review '+e.findings.length:'✦ AI check';
  }
  function cancel(){
    if(token){invoke('cancelReview',{token}).catch(()=>{});token=null;scope.disabled=false;}
  }
  function reset(){
    session++;cancel();clearTimeout(timer);pending.clear();cache.clear();baseline.clear();auto.checked=false;
    if(dialog.open)dialog.close();current=null;
  }
  function connection(connected){
    if(!connected)reset();
    enabled=connected;refresh();
  }
  function schedule(delay=5000){
    clearTimeout(timer);
    if(!enabled||!auto.checked||!pending.size)return;
    timer=setTimeout(async()=>{
      if(!enabled||!auto.checked)return;
      if(token||state.aiBusy||state.dirty||document.querySelector('dialog[open]'))return schedule(2000);
      const id=pending.values().next().value;pending.delete(id);
      const s=state.project.sources.find(x=>x.id===id);
      if(s&&!cached('source',s)){
        try{
          const entry=await request('source',s,true);
          if(!entry&&enabled&&auto.checked&&state.project?.sources.some(x=>x.id===id))pending.add(id);
          if(entry?.findings.length){
            toast('AI check · Source '+s.number+' · '+entry.findings[0].issue);
          }
        }catch(error){
          auto.checked=false;pending.clear();toast('Automatic checks paused. '+error.message,true);
        }
      }
      refresh();schedule(1800);
    },delay);
  }
  function saved(){
    if(!enabled||!auto.checked)return;
    for(const s of state.project.sources){
      const fingerprint=idFor(s);
      if(baseline.get(s.id)===fingerprint)continue;
      baseline.set(s.id,fingerprint);
      if(!saving&&(s.title?.trim()||s.doi||s.url||readingText(s).trim()))pending.add(s.id);
    }
    refresh();schedule();
  }
  auto.onchange=()=>{
    clearTimeout(timer);pending.clear();baseline.clear();
    if(!enabled){auto.checked=false;return;}
    if(auto.checked){
      for(const s of state.project.sources)baseline.set(s.id,idFor(s));
    }else if(!dialog.open)cancel();
    refresh();
  };
  function coverage(){
    const n=items(scope.value).length;
    const label=scope.value==='source'?'Source '+source()?.number+' · '+(source()?.title||'Untitled'):
      n+(scope.value==='list'?' included in the reference list':' in the project, including unticked sources');
    $('review-coverage').textContent=label+(n>12?' · Multiple requests':'');
    start.disabled=!n||!!token;
    start.textContent='Run check';
  }
  function setup(mode){
    scope.value=mode;
    for(const opt of scope.options)opt.disabled=!items(opt.value).length;
    $('review-options').hidden=false;scope.disabled=false;
    auto.disabled=false;results.replaceChildren();status.textContent='';current=null;
    $('review-done').textContent='Close';start.hidden=false;coverage();
  }
  function close(){
    if(saving)return;
    cancel();dialog.close();finishList();
  }
  function finishList(){
    if(!proceed)return;
    const done=proceed;proceed=null;done(dialog.returnValue==='continue');
  }
  $('close-review').onclick=close;
  $('review-done').onclick=close;
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('close',()=>{
    // A previous close event can arrive after another review has already opened.
    if(dialog.open)return;
    finishList();current=null;refresh();schedule();
  });
  scope.onchange=()=>setup(scope.value);
  function open(mode){
    if(!enabled||!state.project)return;
    if(state.aiBusy||token){toast('A check or ChatGPT request is still running.');return;}
    if(!items(mode).length){toast('Choose sources first.');return;}
    dialog.returnValue='';setup(mode);dialog.showModal();
    const previous=cached(mode,source());
    if(previous)render({...previous,revision:state.revision});
  }
  $('review-source').onclick=()=>open('source');
  $('review-list').onclick=()=>open('list');
  async function request(mode,s,background=false){
    if(!enabled||token||state.aiBusy)throw Error('Wait for the current request to finish.');
    const id=crypto.randomUUID(),revision=state.revision,projectId=state.project.id;
    token=id;
    if(!background){
      status.textContent='Checking references…';start.disabled=true;scope.disabled=true;results.replaceChildren();
    }
    try{
      const saved=await save();
      if(token!==id)return;
      if(!saved||saved.id!==projectId||revision!==state.revision)throw Error('The project changed. Check again.');
      const result=await invoke('aiReview',{scope:mode,token:id,sourceId:s?.id,projectId,updatedAt:saved.updatedAt});
      if(token!==id)return;
      if(revision!==state.revision||state.project.id!==projectId){
        if(background)return;
        throw Error('The project changed. Results were discarded. Run a new check.');
      }
      const entry={...result,mode,session,revision,stamp:stamp(mode,s)};
      cache.set(key(mode,s),entry);
      if(mode==='source')pending.delete(s.id);
      else for(const item of items(mode))pending.delete(item.id);
      refresh();return entry;
    }catch(error){
      if(token!==id)return;
      if(/sign in|sign-in|connect chatgpt|authentication/i.test(error.message)){
        auto.checked=false;auto.disabled=true;pending.clear();enabled=false;cache.clear();refresh();
      }
      throw error;
    }finally{
      if(id===token)token=null;
      if(!token){start.disabled=false;scope.disabled=false;}
    }
  }
  function render(entry){
    current=entry;
    results.replaceChildren();
    const n=entry.findings.length;
    status.textContent=(entry.count===1?'1 source checked':entry.count+' sources checked')+' · '+
      (n?n+(n===1?' possible issue':' possible issues'):'No additional issues flagged. Check against the original before submitting.');
    if(entry.limited.length)results.append(node('p','Only the saved details and citation wording were available for '+entry.limited.map(n=>'#'+n).join(', ')+'.','muted'));
    const list=[...entry.findings].sort((a,b)=>Number(b.severity==='important')-Number(a.severity==='important'));
    for(const f of list){
      const s=state.project.sources.find(x=>Number(x.number)===f.number);
      if(!s)continue;
      const card=node('section',undefined,'review-finding');
      const urgent=f.severity==='important';
      card.append(node('strong','Source '+f.number+' · '+(s.title||'Untitled')),
        node('p',(urgent?'Needs attention':'Check')+' · '+f.issue,'notice '+(urgent?'urgent':'check')));
      if(f.evidence)card.append(node('p','Evidence · '+f.evidence,'review-proof'));
      if(f.manual)card.append(node('p','Manual citation wording will stay in place. Check it separately.','muted'));
      const actions=node('div',undefined,'button-row');
      if(f.value){
        card.append(node('p',f.field[0].toUpperCase()+f.field.slice(1)+' · '+(f.before||'Missing')+' → '+f.value,'review-change'));
        const accept=node('button','Apply correction','primary small review-apply');
        accept.onclick=async()=>{
          if(saving||token||!fresh(entry))return;
          saving=true;accept.disabled=true;start.disabled=true;scope.disabled=true;
          try{
            await apply(s.id,f);
            cache.delete('library');cache.delete('list');cache.delete(sourceKey(s));pending.delete(s.id);refresh();
            results.replaceChildren();current=null;
            status.textContent='Source '+s.number+' corrected. Review again for any remaining issues.';
            start.textContent='Run again';
            if(proceed){start.hidden=true;$('review-done').textContent='Return to updated list';}
          }catch(e){status.textContent=e.message;}
          finally{saving=false;start.disabled=false;scope.disabled=false;}
        };
        actions.append(accept);
      }
      const edit=node('button','Open source','text-button');
      edit.onclick=()=>{if(!saving){close();openSource(s.id);}};
      actions.append(edit);card.append(actions);results.append(card);
    }
    start.textContent=proceed?'Continue without changes':'Check again';
  }
  start.onclick=async()=>{
    if(proceed){dialog.returnValue='continue';close();return;}
    if(saving||token)return;
    try{
      const result=await request(scope.value,source());
      if(result&&dialog.open)render(result);
    }catch(error){status.textContent=error.message+' '+failed;start.hidden=!enabled;}
  };
  async function beforeList(){
    if(!enabled||!auto.checked)return true;
    const previous=cached('list');
    if(previous?.acknowledged||previous&&!previous.findings.length)return true;
    if(token||state.aiBusy){toast('A check is running. Try the list again in a moment.');return false;}
    dialog.returnValue='';setup('list');$('review-options').hidden=true;
    start.hidden=true;dialog.showModal();
    let entry=previous;
    try{
      entry||=await request('list',source());
      if(!entry||!dialog.open)return false;
      if(!entry.findings.length){close();return true;}
    }catch(error){status.textContent=error.message+' '+failed;}
    if(!dialog.open)return false;
    const answer=new Promise(resolve=>{proceed=resolve;});
    start.hidden=false;start.textContent='Continue without AI check';
    if(entry)render({...entry,revision:state.revision});
    const ok=await answer;
    if(ok&&entry)entry.acknowledged=true;
    return ok;
  }
  return {connection,reset,refresh,saved,beforeList,progress:p=>{if(p.review===token&&dialog.open)status.textContent=p.message;}};
}
