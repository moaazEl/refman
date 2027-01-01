'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const clone = value => structuredClone(value);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const state = {project:null, projects:[], selected:null, dirty:false, revision:0, saveTimer:null, saveChain:Promise.resolve(), format:null, bibliography:null, combined:'', ids:new Set(), proposal:null, aiBusy:false};
  const labels = {journal:'Journal article',book:'Book',chapter:'Book chapter',webpage:'Webpage',report:'Report',thesis:'Thesis',conference:'Conference paper',newspaper:'Newspaper',uptodate:'UpToDate',emims:'eMIMSelite',mims:'MIMS',legislation:'Legislation',bill:'Bill',case:'Legal case',cochrane:'Cochrane review',clinical:'Clinical database',other:'Other'};
  const typeAliases = {emimselite:'emims',article:'journal','journal-article':'journal','article-journal':'journal',web:'webpage',website:'webpage','book-chapter':'chapter',drug:'clinical','clinical-database':'clinical','systematic-review':'cochrane',statute:'legislation','legal-case':'case',government:'report','government-report':'report','newspaper-article':'newspaper'};
  const sourceType = type => typeAliases[type]||type||'journal';
  const fields = ['type','year','date','country','title','container','volume','issue','pages','articleNumber','edition','publisher','doi','url','retrieved','abbreviation','jurisdiction','subdivision','reportNumber','description','location','institution','publicationStatus'];
  const briefFields = ['name','question','rubric','draft','minYear','maxYear','rules'];
  let toastTimer, combinedRequest=0, aiPollTimer, summaryContextRequest=0;
  const source = () => state.project?.sources?.find(item => item.id === state.selected);
  function node(tag, text, className) {const item=document.createElement(tag); if(text!==undefined)item.textContent=text;if(className)item.className=className;return item;}
  function toast(message, error=false) {$('toast').textContent=message;$('toast').classList.toggle('error',error);$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},error?9000:4500);}
  async function invoke(action,payload={}) {if(!window.refman?.invoke)throw Error('Refman must be opened in its desktop app.');try{return await window.refman.invoke(action,payload);}
    catch(error){throw Error(error.message.replace(/^Error invoking remote method 'refman': (?:Error: )?/,''));}}
  function bind(id,fn) {$(id).addEventListener('click',()=>run($(id),fn));}
  async function run(button,fn) {if(button?.disabled)return;const old=button?.textContent;if(button){button.disabled=true;button.setAttribute('aria-busy','true');}try{return await fn();}catch(error){toast(error.message||String(error),true);}finally{if(button){button.disabled=false;button.removeAttribute('aria-busy');if(old&&!button.textContent)button.textContent=old;}}}
  function status(message) {$('save-status').textContent=message;}
  function authorsText(authors=[]) {return authors.map(a=>a.literal?'='+a.literal:[a.family,a.given].filter(Boolean).join(', ')).join('\n');}
  function parseAuthors(text) {return text.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{if(s.startsWith('='))return {literal:s.slice(1).trim()};const comma=s.indexOf(',');return comma<0?{family:s,given:''}:{family:s.slice(0,comma).trim(),given:s.slice(comma+1).trim()};});}
  function currentMissing(s) {const required=['legislation','bill','case'].includes(sourceType(s.type))?['title','year']:['title','authors','year'];const missing=required.filter(key=>key==='authors'?!(s.authors||[]).some(a=>String(a?.family||a?.literal||'').trim()):!String(s[key]||'').trim());if(['journal','article','chapter'].includes(sourceType(s.type))&&!String(s.container||'').trim())missing.push('container');const extra=(s.missing||[]).filter(key=>!['title','authors','year','container'].includes(key)&&!(Object.hasOwn(s,key)&&String(s[key]??'').trim()));return [...new Set([...missing,...extra])];}
  function evidenceRecords(s) {return [...new Map([...(s?.verification||[]),...(s?.evidence||[])].map(item=>[JSON.stringify(item),item])).values()];}
  function renderVerification(s) {const records=evidenceRecords(s),providers=[...new Set(records.map(item=>typeof item==='string'?'Import record':item.provider||item.source||'Import record'))];$('source-verification').textContent=records.length?providers.join(', ')+' · '+records.length+' evidence '+(records.length===1?'record':'records'):'Editable source record';$('view-evidence').hidden=!records.length;}
  function renderEvidence() {
    const s=source();$('evidence-list').replaceChildren();
    for(const item of evidenceRecords(s)){
      const row=node('section',undefined,'evidence-record');
      if(typeof item==='string'){row.append(node('p',item));$('evidence-list').append(row);continue;}
      row.append(node('h3',item.field||'Metadata check'),node('p',item.provider||item.source||'Imported evidence','muted'));
      let value=item.value;
      if(Array.isArray(value))value=value.map(part=>typeof part==='object'?part.literal||[part.family,part.given].filter(Boolean).join(', '):String(part)).join('; ');
      else if(value&&typeof value==='object')value=Object.entries(value).map(([key,entry])=>key+': '+String(entry)).join(' · ');
      if(value!==undefined)row.append(node('p',String(value),'evidence-value'));
      if(item.note||item.message)row.append(node('p',item.note||item.message,'muted'));
      if(item.checkedAt)row.append(node('p','Recorded '+new Date(item.checkedAt).toLocaleString(),'muted'));
      if(item.field&&Object.hasOwn(s,item.field)&&!same(s[item.field],item.value))row.append(node('p','Current value has been edited since this import.','evidence-edited'));
      try{const url=new URL(item.url);if(['https:','http:'].includes(url.protocol)){const link=node('a','View original evidence ↗','text-button');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';row.append(link);}}catch{}
      $('evidence-list').append(row);
    }
    $('evidence-dialog').showModal();
  }
  function authorLine(s) {const authors=(s.authors||[]).map(a=>a.literal||a.family||'').filter(Boolean);return [authors.length>2?authors[0]+' et al.':authors.join(' & '),s.year||'n.d.'].filter(Boolean).join(' · ');}
  function markDirty() {state.dirty=true;state.revision++;state.format=null;state.bibliography=null;status('Unsaved changes');clearTimeout(state.saveTimer);state.saveTimer=setTimeout(()=>save().catch(e=>toast('Could not save: '+e.message,true)),850);}
  function readingText(s) {
    if(s.contentBasis==='Pasted source text or excerpt')return s.content||'';
    return [s.content,s.extractedText,s.fullText,s.text,s.abstract].find(t=>typeof t==='string'&&t.trim())||'';
  }
  function captureSource() {const s=source();if(!s)return;const form=$('metadata-form');for(const f of fields)s[f]=form.elements.namedItem(f).value;
    // A name field cannot represent every imported attribute, such as suffixes.
    for (const role of ['authors','editors']) {
      const text=form.elements.namedItem(role+'Text').value;
      if (text!==authorsText(s[role])) s[role]=parseAuthors(text);
    }
    s.notes=$('source-notes').value;s.summary=$('source-summary').value;if($('source-content').value!==readingText(s).replace(/\r\n?/g,'\n')){s.content=$('source-content').value;s.contentBasis='Pasted source text or excerpt';showReading(s);}s.overrideItalics=$('override-italics').checked;s.overrides={...(s.overrides||{}),reference:$('override-reference').value,parenthetical:$('override-parenthetical').value,narrative:$('override-narrative').value};s.missing=currentMissing(s);}
  function captureBrief() {if(!state.project)return;for(const f of briefFields){const value=$('brief-form').elements.namedItem(f).value;state.project[f]=(f==='minYear'||f==='maxYear')?(value?Number(value):null):value;}}
  function capture() {captureSource();captureBrief();}
  function recordChanges(project) {for(const s of project.sources){const previous=state.saved?.sources?.find(old=>old.id===s.id);if(!previous)continue;const changes={};for(const key of [...fields,'authors','editors','notes','summary','content','overrides','overrideItalics','include','missing'])if(!same(s[key],previous[key]))changes[key]={before:previous[key]??'',after:s[key]??''};if(Object.keys(changes).length){s.history ||= [];s.history.push({at:new Date().toISOString(),reason:'Edited in Refman',changes});}}}
  async function save(force=false) {if(!state.project)return null;capture();clearTimeout(state.saveTimer);const currentId=state.project.id;const work=async()=>{if(state.project?.id!==currentId)return null;if(!state.dirty&&!force)return state.project;const revision=state.revision;const snapshot=clone(state.project);recordChanges(snapshot);status('Saving…');try{const result=await invoke('saveProject',{project:snapshot});if(state.project?.id===currentId){state.saved=clone(result||snapshot);if(state.revision===revision){state.project=result||snapshot;state.dirty=false;status('Saved locally');showSummaryWarning();review.saved();}else{for(const s of state.project.sources){const savedSource=state.saved.sources.find(x=>x.id===s.id);if(savedSource)s.history=savedSource.history;}status('Unsaved changes');}renderProjects();}return result;}catch(error){status('Save failed · retry Save now');throw error;}};state.saveChain=state.saveChain.catch(()=>{}).then(work);return state.saveChain;}
  function normalize(project) {project.sources ||= [];project.chat ||= [];for(const s of project.sources){s.type=sourceType(s.type);s.authors ||= [];s.editors ||= [];s.attachments ||= [];s.history ||= [];s.overrides ||= {};s.include=s.include===true;}const minimum=Math.max(0,...project.sources.map(s=>Number(s.number)||0))+1;project.nextSourceNumber=Math.max(minimum,Number.isSafeInteger(project.nextSourceNumber)?project.nextSourceNumber:1);return project;}
  function setProject(project) {if(!project)return;clearTimeout(toastTimer);$('toast').hidden=true;expandChat(false);review.reset();forgetSheet();$('chat-input').value='';clearTimeout(state.saveTimer);$('source-filter').value='all';$('source-search').value='';$('inclusion-notice').hidden=true;combinedRequest++;state.project=normalize(project);state.saved=clone(state.project);state.selected=project.sources[0]?.id||null;state.dirty=false;state.revision++;state.ids.clear();state.format=null;state.bibliography=null;state.combined='';state.proposal=null;$('proposal').hidden=true;$('combined-output').textContent='Choose one or more sources.';$('bibliography-preview').textContent='Refresh to view this project’s reference list.';$('bibliography-warnings').hidden=true;$('word-report').hidden=true;render();status('Saved locally');refreshProjects().catch(()=>{});if(document.querySelector('.tab[data-view="citations"]').classList.contains('active'))run(null,refreshBibliography);}
  async function refreshProjects() {state.projects=await invoke('recent');renderProjects();}
  function projectButton(project) {
    const button=node('button',undefined,'project-item');
    const active=project.id===state.project?.id;
    button.classList.toggle('active',active);
    button.append($('project-symbol').content.cloneNode(true),
      node('span',active?state.project.name:project.name,'project-name'));
    button.title=project.path;
    button.addEventListener('click',()=>run(button,async()=>{
      if(state.aiBusy)throw Error('Wait for the current GPT request before switching projects.');
      await save();
      const next=await invoke('openProject',{path:project.path});
      if(next)setProject(next);
    }));
    return button;
  }
  function renderProjects() {
    $('projects').replaceChildren(...state.projects.map(projectButton));
    if(!state.projects.length)$('projects').append(node('p','Your projects will appear here.','muted'));
    $('recent-choices').replaceChildren();
    if(state.project)return;
    const hasRecent=state.projects.length>0;
    $('recent-projects').hidden=!hasRecent;
    $('welcome-title').textContent=hasRecent?'Continue your research':'Start a research project';
    $('welcome-description').hidden=hasRecent;
    if(hasRecent)$('recent-choices').append(...state.projects.slice(0,3).map(projectButton));
  }
  $('welcome-open').onclick=()=>$('open-project').click();
  function render() {const active=!!state.project;$('workspace').hidden=!active;$('empty-project').hidden=active;$('project-title').textContent=state.project?.name||'Refman';const recovery=state.project?.recoveryWarnings||[];$('recovery-warning').hidden=!recovery.length;$('recovery-warning').textContent=recovery.join(' · ');for(const id of ['save-project','backup-open','reveal-project'])$(id).disabled=!active;renderProjects();if(!active)return;for(const f of briefFields)$('brief-form').elements.namedItem(f).value=state.project[f]??'';renderWordFormatting();renderSources();renderDetail();renderChat();renderCitationSources();showSelection();}
  function updateRow() {
    const current=source();
    if(!current)return;
    if($('source-search').value.trim())return renderSources();
    const row=$('sources').querySelector('.source-row.active');
    if(!row)return;
    const title=current.title||'Untitled source';
    row.setAttribute('aria-label','Open source '+current.number+': '+title);
    row.querySelector('h3').textContent=title;row.querySelector('h3').title=title;
    row.querySelector('p').textContent=authorLine(current);
    row.querySelector('.source-type').textContent=labels[current.type]||current.type||'Other';
  }
  function renderSources() {const sources=state.project?.sources||[];const query=$('source-search').value.trim().toLowerCase();$('source-count').textContent=sources.length;$('included-count').textContent=sources.filter(s=>s.include).length+' included in bibliography';$('sources').replaceChildren();const filter=$('source-filter').value;
    const visible=sources.filter(s=>{
      if(filter==='included' && !s.include || filter==='saved' && s.include)return false;
      if(!query)return true;
      const people=[...(s.authors||[]),...(s.editors||[])].map(a=>[a.literal,a.family,a.given].join(' '));
      return [s.title,s.notes,s.number,s.doi,s.container,s.year,...people].join(' ').toLowerCase().includes(query);
    });
    for(const s of visible){const row=node('div',undefined,'source-row');row.classList.toggle('active',s.id===state.selected);row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label','Open source '+s.number+': '+(s.title||'Untitled source'));const info=node('div',undefined,'source-info');info.append(node('h3',s.title||'Untitled source'),node('p',authorLine(s)||'Add publication details'),node('span',labels[s.type]||s.type||'Other','source-type'));info.querySelector('h3').title=s.title||'Untitled source';const check=node('input');check.type='checkbox';check.className='include-check';check.checked=s.include;check.setAttribute('aria-label','Include source '+s.number+' in bibliography');check.addEventListener('click',e=>e.stopPropagation());check.addEventListener('change',()=>{capture();const current=state.project.sources.find(item=>item.id===s.id);if(!current)return;current.include=check.checked;markDirty();renderSources();if(document.querySelector('[data-detail=preview]').classList.contains('active'))run(null,refreshFormat);});row.append(node('span',String(s.number).padStart(2,'0'),'source-number'),info,check);const select=()=>{capture();state.selected=s.id;state.format=null;$('sources').querySelector('.active')?.classList.remove('active');row.classList.add('active');renderDetail();};row.addEventListener('click',select);row.addEventListener('keydown',e=>{if(e.target===row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select();}});$('sources').append(row);}if(!sources.length)$('sources').append(node('p','No sources yet. Add your first reading.','list-empty'));else if(!$('sources').children.length)$('sources').append(node('p','No matching sources.','list-empty'));}
  const levels={urgent:'Needs attention',check:'Check',optional:'Optional details'};
  function issues(s,extra=[]){
    const messages=[...currentMissing(s).map(k=>'Missing: '+k),...(s.warnings||[]),...extra];
    const failed=evidenceRecords(s).filter(e=>e&&['failed','unverified','error'].includes(e.status));
    return warningLevels(s,state.project,messages,failed);
  }
  function warningBox(key,count){
    const box=node(key==='urgent'?'section':'details',undefined,'notice '+key);
    box.append(node(key==='urgent'?'strong':'summary',levels[key]+' · '+count));return box;
  }
  function showWarnings(s,extra=[]) {
    if(!s)return;
    const target=$('source-warnings'),buckets=issues(s,extra);
    target.replaceChildren();
    for(const key of Object.keys(levels)){
      const list=buckets[key];if(!list.length)continue;
      const box=warningBox(key,list.length);box.append(node('p',list.join(' ')));target.append(box);
    }
    target.hidden=!target.childElementCount;
  }
  function showSummaryWarning() {const selected=source();const stale=!!(String(selected?.summary||'').trim()&&selected.summaryNeedsRefresh);$('summary-warning').hidden=!stale;$('summary-warning').textContent='Your assignment context has changed since this summary was created. Review it or generate a new summary for your current brief.';}
  async function refreshSummaryContextFlags() {
    if(!state.project)return;
    const request=++summaryContextRequest,projectId=state.project.id;
    const context=[state.project.question,state.project.rubric,state.project.draft].join('\n');
    let hash;
    try{const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(context));hash=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');}catch{return;}
    if(request!==summaryContextRequest||state.project?.id!==projectId||[state.project.question,state.project.rubric,state.project.draft].join('\n')!==context)return;
    for(const item of state.project.sources){if(!String(item.summary||'').trim())item.summaryNeedsRefresh=false;else if(item.summaryContext)item.summaryNeedsRefresh=item.summaryContext!==hash;}
    showSummaryWarning();
  }

  function showReading(s){
    const hasText=!!readingText(s).trim();
    $('find-reading').hidden=hasText||!readingKey(s);
    $('reading-basis').textContent=hasText?(s.contentBasis||'Source text')+' · Check the text below before summarising.':readingKey(s)?'Try the public link, attach a readable file or paste an excerpt.':'';
  }
  function readingKey(s){return String(s.doi||'').trim()||String(s.url||'').trim();}
  bind('find-reading',async()=>{
    capture();
    const original=source(),projectId=state.project.id,input=readingKey(original);
    if(!input||readingText(original).trim())return;
    const button=$('find-reading');
    button.textContent='Looking for text…';
    try{
      const result=await invoke('lookup',{input});
      capture();
      const s=source();
      if(state.project?.id!==projectId||s?.id!==original.id||input!==readingKey(s)||readingText(s).trim()){
        toast('Source or text changed. Nothing was replaced.');return;
      }
      if(!result.content?.trim()||!result.contentBasis)throw Error('No readable public text found. Attach a PDF or paste an excerpt.');
      if(canonicalDOI(s)&&canonicalDOI(result)!==canonicalDOI(s))throw Error('The DOI did not match. No text was added.');
      s.content=result.content;s.contentBasis=result.contentBasis;s.readingUrl=result.readingUrl;
      s.evidence=[...(s.evidence||[]),...(result.evidence||[]).filter(e=>['content','abstract'].includes(e.field))];
      $('source-content').value=s.content;
      showReading(s);renderVerification(s);renderProposal();markDirty();await save();
      toast('Reading saved. Your reference details are unchanged.');
    }finally{button.textContent='Find reading';}
  });
  function updateContext(s) {
    $('chat-context').textContent=s?'Source '+s.number+'  ·  '+(s.title||'Untitled'):'Project context';
    $('chat-context').title=$('chat-context').textContent;
    $('source-title').title=s?.title||'';
    $('chat-messages').querySelectorAll('.chat-starters').forEach(el=>el.hidden=!s);
  }
  function renderDetail() {review.refresh();const s=source();renderProposal();$('source-detail').hidden=!s;$('source-empty').hidden=!!s;updateContext(s);if(!s)return;$('source-label').textContent='SOURCE '+String(s.number).padStart(2,'0');$('source-title').textContent=s.title||'Untitled source';$('source-title').scrollTop=0;$('source-warnings').scrollTop=0;$('source-detail').querySelector('.detail-scroll').scrollTop=0;$('source-byline').textContent=authorLine(s);const form=$('metadata-form');for(const f of fields){const el=form.elements.namedItem(f);if(f==='type'&&s[f]&&!labels[s[f]]&&!all('#metadata-form option').some(o=>o.value===s[f]))el.append(new Option(s[f],s[f]));el.value=s[f]??(f==='type'?'journal':'');}form.elements.namedItem('authorsText').value=authorsText(s.authors);form.elements.namedItem('editorsText').value=authorsText(s.editors);$('source-notes').value=s.notes||'';$('source-summary').value=s.summary||'';showSummaryWarning();$('source-content').value=readingText(s);showReading(s);$('override-italics').checked=s.overrideItalics===true;for(const f of ['reference','parenthetical','narrative'])$('override-'+f).value=s.overrides?.[f]||'';showWarnings(s);renderVerification(s);renderAttachments();renderHistory();$('reference-preview').textContent='Select Refresh to format the latest source details.';$('parenthetical-preview').textContent='—';$('narrative-preview').textContent='—';$('first-citations').hidden=true;if(document.querySelector('[data-detail="preview"]').classList.contains('active'))run(null,refreshFormat);}
  function renderAttachments() {
    $('attachments').replaceChildren();
    for(const a of source()?.attachments||[]){
      const row=node('div',undefined,'attachment'),info=node('div',undefined,'source-info');
      info.append(node('span','▱  '+(a.name||a.originalName||a.filename||a.path||'Attachment')));
      const missing=a.missing===true||!a.path;
      if(missing)info.append(node('p','Missing file. Restore the companion attachments folder or attach the original again.','muted'));
      if(a.extractionWarning)info.append(node('p','Text extraction: '+a.extractionWarning,'muted'));
      else if(a.contentBasis)info.append(node('p',a.contentBasis+(a.extractedPages?' · '+a.extractedPages+' pages':''),'muted'));
      const open=node('button',missing?'Missing file':'Open ↗','text-button');open.disabled=missing;
      open.addEventListener('click',()=>run(open,async()=>{const error=await invoke('openAttachment',{path:a.path});if(typeof error==='string'&&error)throw Error(error);}));
      row.append(info,open);$('attachments').append(row);
    }
    if(!$('attachments').children.length)$('attachments').append(node('p','No attachments yet.','muted'));
  }
  function renderHistory() {$('source-history').replaceChildren();for(const item of [...(source()?.history||[])].reverse()){const row=node('div',undefined,'history-item');row.append(node('div',item.at?new Date(item.at).toLocaleString():'Saved correction','date'),node('strong',item.reason||'Source updated'));if(item.changes)row.append(node('pre',JSON.stringify(item.changes,null,2)));else if(item.summary!==undefined)row.append(node('p',item.summary||'No previous summary.'));$('source-history').append(row);}if(!$('source-history').children.length)$('source-history').append(node('p','No corrections saved yet.','muted'));}
  function safeHtml(html,fallback) {const container=node('div');const parsed=new DOMParser().parseFromString(String(html||''),'text/html');const allowed=new Set(['P','DIV','SPAN','EM','I','STRONG','B','BR','SUP','SUB']);function copyTree(parent,target){for(const child of parent.childNodes){if(child.nodeType===Node.TEXT_NODE)target.append(document.createTextNode(child.textContent));else if(child.nodeType===Node.ELEMENT_NODE&&allowed.has(child.tagName)){const clean=node(child.tagName.toLowerCase());copyTree(child,clean);target.append(clean);}else if(child.nodeType===Node.ELEMENT_NODE&&!['SCRIPT','STYLE','IFRAME','OBJECT'].includes(child.tagName)){copyTree(child,target);}}}copyTree(parsed.body,container);if(!container.textContent.trim())container.textContent=fallback||'';return container;}
  async function refreshFormat() {const s=source();if(!s)return;await save();const selected=s.id,revision=state.revision;const formatted=await invoke('format',{sourceId:selected});if(state.selected!==selected||state.revision!==revision)return;state.format=formatted;$('reference-preview').replaceChildren(safeHtml(formatted.referenceHtml,formatted.reference));$('parenthetical-preview').replaceChildren(safeHtml(formatted.parentheticalHtml,formatted.parenthetical||'—'));$('narrative-preview').replaceChildren(safeHtml(formatted.narrativeHtml,formatted.narrative||'—'));const first=$('first-citations');first.replaceChildren();
    for(const [kind,label] of [['firstParenthetical','First parenthetical citation'],['firstNarrative','First narrative citation']]){
      const subsequent=kind==='firstParenthetical'?formatted.parenthetical:formatted.narrative;
      if(!formatted[kind]||formatted[kind]===subsequent)continue;
      const button=node('button','Copy','text-button');
      button.addEventListener('click',()=>run(button,async()=>{
        if(selected!==state.selected||revision!==state.revision)throw Error('Refresh the preview before copying this citation.');
        await copy(formatted[kind],formatted[kind+'Html']);
      }));
      const row=node('div');row.append(node('strong',label),safeHtml(formatted[kind+'Html'],formatted[kind]),button);first.append(row);
    }
    first.hidden=!first.childElementCount;showWarnings(source(),formatted.warnings||[]);}
  function renderCitationSources() {$('citation-sources').replaceChildren();for(const s of state.project?.sources||[]){const label=node('label',undefined,'citation-source-choice');const check=node('input');check.type='checkbox';check.checked=state.ids.has(s.id);check.addEventListener('change',()=>{if(check.checked)state.ids.add(s.id);else state.ids.delete(s.id);run(null,refreshCombined);});const text=node('span',s.title||'Untitled source');text.append(node('small','#'+s.number+' · '+authorLine(s)));label.append(check,text);$('citation-sources').append(label);}if(!$('citation-sources').children.length)$('citation-sources').append(node('p','Add sources to build a citation.','muted'));}
  function missingSelections() {
    return state.project.sources.filter(s=>state.ids.has(s.id) && !s.include);
  }
  function showSelection() {
    review.refresh();
    const missing=missingSelections();
    $('inclusion-notice').hidden=!missing.length;
    const first=missing.slice(0,4).map(s=>'#'+s.number).join(', ');
    const extra=missing.length>4?' and '+(missing.length-4)+' more':'';
    $('missing-selection').textContent=missing.length?'Outside your reference list — '+first+extra:'';
    const count=state.project.sources.filter(s=>s.include).length;
    $('list-count').textContent=count+' of '+state.project.sources.length+(state.project.sources.length===1?' source included':' sources included');
  }
  async function refreshCombined() {
    const request=++combinedRequest;
    showSelection();
    await save();
    if(request!==combinedRequest)return;
    const ids=state.project.sources.filter(s=>state.ids.has(s.id)).map(s=>s.id);
    const rich=ids.length?await invoke('combinedRich',{ids}):{text:''};
    if(request!==combinedRequest)return;
    state.combined=rich.text||'';
    state.combinedHtml=rich.html||'';
    $('combined-output').replaceChildren(safeHtml(state.combinedHtml,state.combined||'Choose one or more sources.'));
  }
  async function refreshBibliography() {
    const projectId=state.project.id, revision=state.revision;
    await save();
    if(projectId!==state.project.id || revision!==state.revision)return null;
    const b=await invoke('bibliography');
    // A slow response from a previous project or save must not replace this list.
    if(projectId!==state.project.id || revision!==state.revision)return null;
    state.bibliography=b;
    showSelection();
    const preview=$('bibliography-preview');
    if(b.entries.length)preview.replaceChildren(safeHtml(b.html,b.text));
    else preview.textContent=state.project.sources.length?
      'Choose sources to include in your reference list.':'Add your first source in Sources.';
    renderBibliographyWarnings(b);
    return b;
  }
  function chooseSources() {
    $('source-filter').value='all';
    $('source-search').value='';
    renderSources();
    document.querySelector('.tab[data-view=library]').click();
    ($('sources').querySelector('.include-check')||$('add-source')).focus();
  }
  async function addSelection() {
    const missing=missingSelections();
    if(!missing.length)return;
    const projectId=state.project.id;
    for(const s of missing)s.include=true;
    markDirty();
    renderSources();
    showSelection();
    const revision=state.revision;
    await refreshCombined();
    if(projectId!==state.project.id || revision!==state.revision)return null;
    return refreshBibliography();
  }
  function askAboutSelection(missing,count,action) {
    const dialog=$('selection-dialog');
    $('selection-description').textContent=missing.length===1?
      'This source is ticked for your in-text citation but is missing from your reference list.':
      'These '+missing.length+' sources are ticked for your in-text citation but are missing from your reference list.';
    $('selection-items').replaceChildren(...missing.map(s=>node('li','#'+s.number+' · '+(s.title||'Untitled source'))));
    $('use-existing').hidden=count===0;
    $('use-existing').textContent=action.existing+' ('+count+')';
    $('include-continue').textContent=action.include;
    dialog.returnValue='cancel';
    dialog.showModal();
    return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true}));
  }
  async function listForAction(action) {
    let b=await refreshBibliography();
    if(!b)throw Error('Your selection changed. Please try again.');
    const missing=missingSelections();
    if(missing.length) {
      const revision=state.revision;
      const choice=await askAboutSelection(missing,b.entries.length,action);
      if(choice!=='include' && choice!=='existing')return;
      if(revision!==state.revision)throw Error('Your selection changed. Please try again.');
      if(choice==='include')b=await addSelection();
      if(!b)throw Error('Your selection changed. Please try again.');
    }
    if(!b.entries.length) {
      chooseSources();
      toast(state.project.sources.length?'Tick the Include boxes for your reference list.':'Add a source to start your reference list.');
      return;
    }
    const revision=state.revision;
    if(!await reviewBibliography(b,action.review))return;
    if(revision!==state.revision||!await review.beforeList()||revision!==state.revision)return;
    return b;
  }
  function bibliographyWarningGroups(bibliography) {
    const groups={urgent:[],check:[],optional:[]};
    for(const entry of bibliography.entries||[]){
      const s=state.project.sources.find(item=>item.id===entry.id);if(!s)continue;
      const lists=issues(s,entry.warnings);
      for(const key of Object.keys(groups))if(lists[key].length)groups[key].push({id:s.id,number:s.number,title:s.title||'Untitled source',warnings:lists[key]});
    }
    return groups;
  }
  function openSourceForReview(id) {expandChat(false);capture();state.selected=id;state.format=null;all('.detail-tabs button').forEach(button=>button.classList.toggle('active',button.dataset.detail==='metadata'));all('.detail-page').forEach(page=>page.classList.toggle('active',page.dataset.page==='metadata'));renderSources();renderDetail();document.querySelector('.tab[data-view="library"]').click();}
  function warningGroupNode(group,canOpen=false) {const section=node('section',undefined,'reference-warning-group');const heading=node('div',undefined,'label-action');heading.append(node('strong','Source '+group.number+' · '+group.title));if(canOpen){const open=node('button','Review source ↗','text-button');open.addEventListener('click',()=>openSourceForReview(group.id));heading.append(open);}section.append(heading);const list=node('ul');for(const warning of group.warnings)list.append(node('li',warning));section.append(list);return section;}
  function renderBibliographyWarnings(bibliography) {
    const lists=bibliographyWarningGroups(bibliography),target=$('bibliography-warnings');
    target.replaceChildren();
    for(const [key,groups] of Object.entries(lists)){
      if(!groups.length)continue;
      const box=warningBox(key,groups.length);
      if(key==='urgent')box.append(node('h3','Review '+groups.length+' '+(groups.length===1?'source':'sources')+' before using this list'));
      for(const group of groups)box.append(warningGroupNode(group,true));target.append(box);
    }
    target.hidden=!target.childElementCount;
  }
  async function reviewBibliography(bibliography,action) {const groups=bibliographyWarningGroups(bibliography).urgent;if(!groups.length)return true;const review=node('div',undefined,'reference-review notice urgent');review.append(node('strong','Needs attention'));review.append(node('p','Check these entries against the original publications. An absent date or an intentional override can be valid; continue once you have reviewed the warnings.','muted'));for(const group of groups)review.append(warningGroupNode(group));return confirmAction('Review reference warnings',review,action,'Return to review');}
  async function copy(text,html,bibliography=false,message='Copied to clipboard.') {if(!text)throw Error('There is no citation to copy yet.');await invoke('copy',{text,html,bibliography,...readWordFormatting()});toast(message);}
  function renderChat() {
    const count=state.project?.sources.length||0;
    $('chat-scope').textContent=count+(count===1?' source':' sources')+' · ⌘ Enter to send';
    const messages=state.project?.chat||[],pane=$('chat-messages');
    pane.replaceChildren();
    if(!messages.length){
      const intro=$('chat-start').content.cloneNode(true);
      intro.querySelector('.chat-starters').hidden=!source();
      for(const button of intro.querySelectorAll('button')){
        button.onclick=()=>{
          const input=$('chat-input');
          if(!input.value.trim())input.value=button.dataset.question;
          input.focus();
        };
      }
      pane.append(intro);
      return;
    }
    for(const message of messages){
      const card=node('div',undefined,'chat-message '+(message.role==='user'?'user':'assistant'));
      const number=state.project.sources.find(s=>s.id===message.sourceId)?.number;
      const label=message.local?'':message.sourceId?' · Source '+(number??'removed'):' · Project';
      card.append(node('span',(message.role==='user'?'You':message.local?'Refman':'GPT')+label,'chat-message-label'),
        document.createTextNode(message.content||message.text||''));
      pane.append(card);
    }
    pane.scrollTop=pane.scrollHeight;
  }
  function mergeRemote(remote,base) {capture();const local=state.project;if(!remote||local.id!==base.id)return;const remoteBaseline=clone(remote);for(const key of Object.keys(local)){if(['sources','chat'].includes(key))continue;if(!same(local[key],base[key]))remote[key]=clone(local[key]);}for(const original of base.sources){const edited=local.sources.find(s=>s.id===original.id);const updated=remote.sources.find(s=>s.id===original.id);if(!edited){remote.sources=remote.sources.filter(s=>s.id!==original.id);continue;}if(updated)for(const key of Object.keys(edited))if(key!=='history'&&!same(edited[key],original[key]))updated[key]=clone(edited[key]);}for(const added of local.sources)if(!base.sources.some(s=>s.id===added.id))remote.sources.push(clone(added));state.project=normalize(remote);state.saved=remoteBaseline;state.format=null;state.bibliography=null;render();}
  function copyFields(s) {
    const {id,number,include,summary,summaryContext,summaryNeedsRefresh,history,notes,...data}=s;
    for(const k of [...fields,'authors','editors','overrides','overrideItalics'])if(data[k]===''||data[k]===false)delete data[k];
    if(data.overrides)data.overrides=Object.fromEntries(Object.entries(data.overrides).filter(([,v])=>v));
    delete data.missing;
    return clone(data);
  }
  function prepareAddition(proposal,project){
    const original=proposal.action==='duplicate'?project.sources.find(s=>s.id===proposal.sourceId):null;
    if(proposal.action==='duplicate'&&!original)throw Error('That source is no longer available.');
    const snapshot=original?copyFields(original):null;
    const record={...(original?clone(original):{}),...clone(proposal.changes)};
    for(const key of ['id','number','notes','summary','history','summaryNeedsRefresh','summaryContext','include'])delete record[key];
    if(snapshot&&Object.keys(proposal.changes).length){
      // A manually fixed citation or section link can point to the old subdivision.
      record.overrides={};
      if(record.subdivision!==original.subdivision){
        if(record.url===original.url&&/#(?:sec|s[.-]?\d)/i.test(record.url||''))record.url=record.url.split('#')[0];
        for(const key of ['section','content','contentBasis','readingUrl','text','extractedText','fullText','abstract','attachments'])delete record[key];
        for(const key of ['evidence','verification'])record[key]=(record[key]||[]).filter(e=>!['subdivision','section','content','abstract','url'].includes(e.field));
      }
    }
    return {adding:true,projectId:project.id,snapshot,sourceId:original?.id,number:original?.number,record,changes:proposal.changes};
  }
  function additionCurrent(p){
    if(p.projectId!==state.project.id)return false;
    const original=state.project.sources.find(s=>s.id===p.sourceId);
    return !p.snapshot||!!original&&same(copyFields(original),p.snapshot);
  }
  function showAddition(p){
    const valid=additionCurrent(p),r=p.record;
    $('apply-proposal').disabled=!valid||state.aiBusy;
    $('apply-proposal').textContent=p.snapshot?'Create copy':'Add source';
    $('proposal').querySelector('h3').textContent=p.snapshot?'Copy Source '+p.number:'Review new source';
    const duplicate=!p.snapshot&&duplicateOf(r);
    const addedFields=Object.entries(p.changes||{}).filter(([key,value])=>value&&['date','container','volume','issue','pages','articleNumber','edition','publisher','retrieved','abbreviation','editors','reportNumber','country'].includes(key)&&(!Array.isArray(value)||value.length))
      .map(([k,v])=>k[0].toUpperCase()+k.slice(1)+' · '+(Array.isArray(v)?authorsText(v):v));
    const parts=[r.title||'Untitled source',authorsText(r.authors),[labels[sourceType(r.type)]||r.type,r.year,r.jurisdiction,r.subdivision].filter(Boolean).join(' · '),
      ...(p.snapshot?[r.container,r.publisher]:[]),...addedFields,r.doi,r.url,duplicate?'Similar to Source '+duplicate.number+'. Check before adding.':'',
      p.snapshot?(p.snapshot.subdivision!==r.subdivision?'Check the new section and link. The old reading, attachments and manual citations stay with the original.':'Copies reference details and readings. Notes and summary start empty.'):'Check the details against the original.',
      'Starts outside the reference list.'];
    $('proposal-content').textContent=valid?parts.filter(Boolean).join('\n'):'The original changed. Request a new copy to review the latest details.';
  }
  function proposalStillCurrent(proposal,s) {
    return s?.id===proposal.sourceId && proposal.evidence===readingText(s) && same(proposal.attachments,s.attachments||[]) && Object.entries(proposal.original).every(([key,value])=>same(s[key]??'',value));
  }
  function renderProposal() {
    const proposal=state.proposal,s=source();
    $('proposal').hidden=!proposal||(!proposal.adding&&proposal.sourceId!==s?.id);
    if(proposal?.adding){showAddition(proposal);return;}
    $('apply-proposal').textContent='Apply correction';
    if($('proposal').hidden)return;
    const valid=proposalStillCurrent(proposal,s);
    $('apply-proposal').disabled=!valid||state.aiBusy;
    $('proposal').querySelector('h3').textContent='Suggested correction · Source '+s.number;
    const display=value=>Array.isArray(value)?authorsText(value):typeof value==='object'?JSON.stringify(value):value;
    $('proposal-content').textContent=valid?Object.entries(proposal.changes).map(([key,value])=>
      key.charAt(0).toUpperCase()+key.slice(1)+'  '+(display(proposal.original[key])||'—')+' → '+display(value)
    ).join('\n'):'You edited this source. Ask again for an updated correction.';
  }
  async function chat(mode='chat',suppliedMessage) {
    if(state.aiBusy)return;
    if(!state.project)throw Error('Open a project first.');
    const projectId=state.project.id,sourceId=state.selected;
    const message=mode==='summary'?'Summarise this source for my research question, using the supplied source content. Identify limitations and keep claims tied to the source.':(suppliedMessage||$('chat-input').value.trim());
    if(!message)return;
    if(mode!=='chat'&&!source())throw Error('Select a source first.');
    setPanel('companion',true);
    state.aiBusy=true;
    const buttons=['chat-send','summarize','extract-details','ai-login','duplicate-source'];
    for(const id of buttons)$(id).disabled=true;
    $('ai-status').textContent='GPT is working…';
    const statusBefore=state.lastAIStatus;
    $('apply-proposal').disabled=true;
    try {
      const saved=await save();
      if(!saved||state.project?.id!==projectId)throw Error('The project changed. Please send your request again.');
      const before=clone(saved.sources.find(s=>s.id===sourceId));
      const result=await invoke('aiChat',{message,sourceId,mode,projectId});
      if(state.project?.id!==projectId)throw Error('The project changed. Please send your request again.');
      capture();
      const current=state.project.sources.find(s=>s.id===sourceId);
      const at=new Date().toISOString();
      state.project.chat.push({role:'user',content:message,at,sourceId,local:!!result.local},{role:'assistant',content:result.reply,at,sourceId,local:!!result.local});
      let notice=result.local?'Reply saved.':'GPT response saved.';
      if(mode==='summary'){
        if(current&&before&&(current.summary||'')===(before.summary||'')&&readingText(current)===readingText(before)&&same(current.attachments||[],before.attachments||[])){
          current.history ||= [];
          current.history.push({at,reason:'Previous summary',summary:current.summary||''});
          current.summary=result.reply;
          current.summaryContext=result.summaryContext;
          if(sourceId===state.selected){$('source-summary').value=result.reply;renderHistory();}
          notice='Source '+current.number+' summary saved. Review it against the original.';
        }else notice='Your edits were kept. The new summary is in the chat for review.';
      }
      if(mode==='chat'&&!suppliedMessage&&$('chat-input').value.trim()===message)$('chat-input').value='';
      state.proposal=null;
      if(mode==='chat'&&['duplicate','create'].includes(result.proposal?.action)){
        state.proposal=prepareAddition(result.proposal,saved);
        notice='Review the new source before adding it.';
      }else if(result.proposal?.sourceId===sourceId&&before&&current){
        const original=Object.fromEntries(Object.keys(result.proposal.changes).map(key=>[key,before[key]??'']));
        state.proposal={...result.proposal,original,evidence:readingText(before),attachments:before.attachments||[]};
        if(sourceId!==state.selected)notice='Review the suggested correction on Source '+current.number+'.';
      }
      renderProposal();renderChat();
      markDirty();await save();
      toast(notice);
      showAIStatus(result.local?(statusBefore||{message:'Local request complete.'}):{connected:true,message:'ChatGPT replied. Your plan limits apply.'});
    } catch(error) {
      if(/needs readable text|select an existing source/i.test(error.message)&&statusBefore)showAIStatus(statusBefore);
      else showAIStatus({connected:false,message:'Request failed. Use the arrow to check sign-in.'});
      throw error;
    } finally {
      state.aiBusy=false;
      for(const id of buttons)$(id).disabled=false;
      renderProposal();
    }
  }
  function showAIStatus(result) {if(typeof result?.connected==='boolean')review.connection(result.connected);state.lastAIStatus=result;$('ai-status').textContent=result?.message||(result?.authenticated||result?.loggedIn||result?.connected?'Connected to GPT':result?.available?'Connect your GPT account':'GPT connection unavailable');}
  function watchAIConnection() {
    clearTimeout(aiPollTimer);const deadline=Date.now()+180000;
    const check=async()=>{try{const result=await invoke('aiStatus');showAIStatus(result);if(result?.pending&&Date.now()<deadline)aiPollTimer=setTimeout(check,3000);}catch(error){$('ai-status').textContent='Use the connection button to refresh sign-in status.';}};
    aiPollTimer=setTimeout(check,2500);
  }
  function renderAudit(result) {
    const target=$('word-report');target.hidden=false;target.replaceChildren(node('h3','Document check'));
    target.append(node('p',result.document||'Your Word draft','muted'));
    const analysis=result.analysis;
    if(!analysis){target.append(node('p',result.note||'Review these detected citation candidates against your source library.','muted'));const list=node('ul');for(const citation of result.citations||[])list.append(node('li',typeof citation==='string'?citation:citation.text||''));if(list.children.length)target.append(list);else target.append(node('p','No citation candidates detected. Review narrative citations manually.','muted'));return;}
    const summary=analysis.summary||{};
    const counts=node('div',undefined,'audit-counts');
    for(const [key,label] of [['matchedSources','Cited sources matched'],['unmatchedCitations','Citations to review'],['uncitedSelected','Selected sources not detected'],['notIncluded','Cited sources excluded'],['ambiguous','Ambiguous matches']]){const card=node('div');card.append(node('strong',String(summary[key]??analysis[key]?.length??0)),node('span',label));counts.append(card);}target.append(counts);
    const sections=[['notIncluded','Cited sources excluded from your reference list'],['unmatchedCitations','Citations without a clear library match'],['ambiguous','Matches that need your review'],['uncitedSelected','Selected references without a detected citation'],['matched','Matched citations']];
    for(const [key,title] of sections){const items=analysis[key]||[];if(!items.length)continue;const section=node('section',undefined,'audit-section');section.append(node('h3',title));for(const item of items){const row=node('div',undefined,'audit-row');const description=node('div');if(item.text)description.append(node('strong',item.text));if(item.title)description.append(node('p',item.title));if(item.citation&&!item.text)description.append(node('p',item.citation));if(item.reason)description.append(node('p',item.reason,'muted'));if(item.candidates?.length)description.append(node('p','Possible sources: '+item.candidates.map(candidate=>candidate.title||'Untitled source').join(' · '),'muted'));row.append(description);if(item.sourceId&&state.project.sources.some(s=>s.id===item.sourceId)){const open=node('button','Open source ↗','text-button');open.addEventListener('click',()=>{capture();state.selected=item.sourceId;state.format=null;renderSources();renderDetail();document.querySelector('.tab[data-view="library"]').click();});row.append(open);}section.append(row);}target.append(section);}
    if(analysis.warnings?.length){const section=node('section',undefined,'audit-section');section.append(node('h3','Additional checks'));for(const warning of analysis.warnings)section.append(node('p',typeof warning==='string'?warning:warning.message,'muted'));target.append(section);}
    target.append(node('p',result.notice||'Plain-text matching is advisory. Review uncertain matches and check cited claims against the original sources. Claim support is not checked.','audit-notice'));
  }
  function showWordStatus(result) {$('word-status').textContent=result?.message||(result?.available?'Word is available. Open your draft to insert citations.':'Open Microsoft Word and a document to continue.');}
  function readWordFormatting() {return {font:$('word-font').value||'Times New Roman',size:Number($('word-size').value)||12,spacing:Number($('word-spacing').value)||2};}
  function applyPreviewStyle() {
    const {font,size,spacing}=readWordFormatting();
    const style=document.documentElement.style;
    style.setProperty('--reference-font',JSON.stringify(font));
    style.setProperty('--reference-size',size+'pt');
    style.setProperty('--reference-spacing',String(spacing));
  }
  function renderWordFormatting() {const options=state.project?.wordFormatting||{};for(const [id,key,fallback] of [['word-font','font','Times New Roman'],['word-size','size',12],['word-spacing','spacing',2]]){const select=$(id);const value=String(options[key]||fallback);if(![...select.options].some(option=>option.value===value))select.append(new Option(value,value));select.value=value;}applyPreviewStyle();}
  async function confirmAction(title,text,accept='Continue',cancel='Cancel') {$('confirm-title').textContent=title;if(typeof text==='string')$('confirm-text').textContent=text;else $('confirm-text').replaceChildren(text);$('confirm-accept').textContent=accept;$('confirm-cancel').textContent=cancel;$('confirm-dialog').showModal();return new Promise(resolve=>{const finish=value=>{$('confirm-dialog').close();$('confirm-accept').onclick=null;$('confirm-cancel').onclick=null;$('confirm-dialog').onclose=null;resolve(value);};$('confirm-accept').onclick=()=>finish(true);$('confirm-cancel').onclick=()=>finish(false);$('confirm-dialog').onclose=()=>finish(false);});}
  function comparisonText(value) {return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
  function canonicalDOI(s) {let value=String(s.doi||(/^https?:\/\/(?:dx\.)?doi\.org\//i.test(s.url||'')?s.url:'')).trim();try{value=decodeURIComponent(value);}catch{}return value.replace(/^doi\s*:\s*/i,'').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').trim().toLowerCase();}
  function duplicateOf(candidate) {const doi=canonicalDOI(candidate),title=comparisonText(candidate.title),year=comparisonText(candidate.year),authors=comparisonText(authorsText(candidate.authors));return state.project.sources.find(existing=>(doi&&doi===canonicalDOI(existing))||(title&&title===comparisonText(existing.title)&&year===comparisonText(existing.year)&&authors===comparisonText(authorsText(existing.authors))));}
  async function addSource(partial={},reviewed=false) {
    capture();
    const s={type:'journal',authors:[],year:'',title:'',container:'',volume:'',issue:'',pages:'',publisher:'',edition:'',doi:'',url:'',retrieved:'',notes:'',summary:'',content:'',attachments:[],overrides:{},history:[],verification:[],missing:[],...partial};
    const duplicate=duplicateOf(s);
    if(!reviewed&&duplicate&&!await confirmAction('This source may already be in your library',`Source ${duplicate.number}, “${duplicate.title||'Untitled source'}”, has the same DOI or publication details. Keep a separate record or skip this addition?`,'Keep separate','Skip duplicate')){toast('Duplicate skipped. Your existing source is unchanged.');return;}
    if(reviewed){
      all('.detail-tabs button').forEach(b=>b.classList.toggle('active',b.dataset.detail==='metadata'));
      all('.detail-page').forEach(b=>b.classList.toggle('active',b.dataset.page==='metadata'));
      $('metadata-form').querySelector('details').open=['legislation','bill','case'].includes(s.type);
    }
    expandChat(false);normalize(state.project);s.type=sourceType(s.type);s.id=crypto.randomUUID();s.number=state.project.nextSourceNumber++;s.include=false;
    $('source-filter').value='all';$('source-search').value='';state.project.sources.push(s);state.selected=s.id;markDirty();$('add-dialog').close();render();await save();
    $('sources').querySelector('.active')?.scrollIntoView({block:'nearest'});
    if(reviewed){
      toast('Source '+s.number+' added. Tick Include when ready.');return;
    }toast(s.doi||s.url?(readingText(s)?'Source added. '+(s.contentBasis||'Text')+' saved in Notes & reading.':'Source added without readable text. Attach a PDF in Notes & reading.'):'Source added. Check the details and select Include when ready.');
  }
  for(const id of ['create-project','welcome-create'])bind(id,()=>{$('project-dialog').showModal();});
  bind('open-project',async()=>{if(state.aiBusy)throw Error('Wait for GPT before switching projects.');await save();const p=await invoke('openProject');if(p)setProject(p);});
  $('project-create-form').addEventListener('submit',event=>{event.preventDefault();run(event.submitter,async()=>{if(state.aiBusy)throw Error('Wait for GPT before switching projects.');await save();const p=await invoke('createProject',{name:$('new-project-name').value.trim()});if(p){$('project-dialog').close();$('new-project-name').value='';setProject(p);}});});
  all('.dialog-close').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
  for(const id of ['add-source','empty-add'])bind(id,()=>{if(!state.project)throw Error('Open a project first.');$('lookup-error').hidden=true;$('lookup-input').value='';$('add-dialog').showModal();});
  bind('manual-source',()=>addSource());
  $('source-add-form').addEventListener('submit',event=>{event.preventDefault();run(event.submitter,async()=>{const input=$('lookup-input').value.trim();if(!input){$('lookup-error').textContent='Enter a DOI or URL, or choose Add manually.';$('lookup-error').hidden=false;return;}const dialog=$('add-dialog'),project=state.project.id,button=$('lookup-source');
    let result;button.textContent='Finding source and text…';
    try{result=await invoke('lookup',{input});}catch(error){$('lookup-error').textContent=error.message+' You can still add this source manually.';$('lookup-error').hidden=false;return;}finally{button.textContent='Find source ↗';}if(dialog.open&&state.project?.id===project&&input===$('lookup-input').value.trim())await addSource(result.source||result);});});
  $('source-search').addEventListener('input',renderSources);
  $('source-filter').addEventListener('change',renderSources);
  $('metadata-form').addEventListener('submit',e=>e.preventDefault());$('brief-form').addEventListener('submit',e=>e.preventDefault());
  for(const id of ['metadata-form','source-notes','source-summary','source-content','override-italics','override-reference','override-parenthetical','override-narrative'])$(id).addEventListener('input',()=>{captureSource();markDirty();$('source-title').textContent=source()?.title||'Untitled source';$('source-byline').textContent=source()?authorLine(source()):'';if(source()){review.refresh();if(id==='metadata-form')showReading(source());updateContext(source());showWarnings(source());}renderProposal();updateRow();});
  $('brief-form').addEventListener('input',event=>{captureBrief();markDirty();if(['question','rubric','draft'].includes(event.target.name))refreshSummaryContextFlags();$('project-title').textContent=state.project.name||'Untitled project';if(source())showWarnings(source());renderProjects();});
  for(const id of ['save-project','source-save','brief-save'])bind(id,async()=>{await save(true);renderHistory();toast('Project saved locally.');});
  all('.tab').forEach(button=>button.addEventListener('click',()=>{capture();all('.tab').forEach(b=>b.classList.toggle('active',b===button));all('.view').forEach(v=>v.classList.toggle('active',v.id===button.dataset.view+'-view'));if(button.dataset.view==='library'&&source()&&!state.format&&document.querySelector('[data-detail=preview]').classList.contains('active'))run(null,refreshFormat);if(button.dataset.view==='citations'&&state.project)run(null,async()=>{renderCitationSources();await refreshCombined();await refreshBibliography();showWordStatus(await invoke('wordStatus'));});}));
  all('.detail-tabs button').forEach(button=>button.addEventListener('click',()=>{captureSource();$('source-detail').querySelector('.detail-scroll').scrollTop=0;all('.detail-tabs button').forEach(b=>b.classList.toggle('active',b===button));all('.detail-page').forEach(p=>p.classList.toggle('active',p.dataset.page===button.dataset.detail));if(button.dataset.detail==='preview')run(null,refreshFormat);if(button.dataset.detail==='history')renderHistory();}));
  bind('source-menu',async()=>{const s=source();if(!s)return;if(state.aiBusy)throw Error('Wait for GPT before removing a source.');if(!await confirmAction('Remove this source?',`Remove “${s.title||'Untitled source'}” from this project? Earlier saved versions remain available in Backups.`, 'Remove source'))return;capture();state.project.sources=state.project.sources.filter(x=>x.id!==s.id);state.ids.delete(s.id);state.selected=state.project.sources[0]?.id||null;markDirty();render();await save();});
  bind('attach',async()=>{if(!source())return;await save();const base=clone(state.project);const result=await invoke('attach',{sourceId:state.selected});if(result?.project){mergeRemote(result.project,base);markDirty();await save();toast('Attachment added to your project.');}});
  bind('refresh-preview',refreshFormat);
  bind('view-evidence',renderEvidence);
  for(const kind of ['reference','parenthetical','narrative'])bind('copy-'+kind,async()=>{await refreshFormat();if(!state.format)throw Error('The source changed. Refresh the preview and try again.');await copy(state.format[kind],state.format[kind+'Html'],kind==='reference');});
  function updateTypography(){
    if(!state.project)return;
    state.project.wordFormatting=readWordFormatting();
    applyPreviewStyle();
    markDirty();
  }
  $('word-font').addEventListener('change',()=>{
    const sizes={'Times New Roman':12,Arial:11,Calibri:11,Georgia:11};
    const size=sizes[$('word-font').value];
    if(size)$('word-size').value=String(size);
    updateTypography();
  });
  for(const id of ['word-size','word-spacing'])$(id).addEventListener('change',updateTypography);
  bind('apa-defaults',()=>{
    $('word-font').value='Times New Roman';
    $('word-size').value='12';
    $('word-spacing').value='2';
    updateTypography();
  });
  bind('refresh-bibliography',refreshBibliography);
  bind('manage-list',chooseSources);
  bind('add-selection',addSelection);
  bind('copy-bibliography',async()=>{
    const b=await listForAction({existing:'Copy current list',include:'Add and copy',review:'Copy reviewed list'});
    if(b){
      await copy(b.text,b.html,true,b.entries.length===1?'Copied 1 reference.':'Copied '+b.entries.length+' references.');
    }
  });
  bind('copy-combined',async()=>{await refreshCombined();await copy(state.combined,state.combinedHtml);});
  bind('insert-combined',async()=>{await refreshCombined();if(!state.combined)throw Error('Select at least one source first.');const result=await invoke('wordInsert',{...readWordFormatting(),text:state.combined,html:state.combinedHtml});if(!result?.canceled)toast('Citation inserted at the Word selection.');});
  bind('export-docx',async()=>{const b=await listForAction({existing:'Export current list',include:'Add and export',review:'Export reviewed list'});if(!b)return;const result=await invoke('exportDocx',{html:b.html,text:b.text,...readWordFormatting()});if(result)toast('Word reference file exported.');});
  bind('update-word',async()=>{const b=await listForAction({existing:'Use current list',include:'Add and continue',review:'Update reviewed references'});if(!b)return;const result=await invoke('wordUpdate',{html:b.html,text:b.text,...readWordFormatting()});if(!result?.canceled){if(result?.hash){state.project.wordState={hash:result.hash,document:result.document,at:new Date().toISOString()};markDirty();await save();}toast(result?.message||'Reference list updated in Word.');}});
  bind('audit-word',async()=>{await save();const result=await invoke('auditWord');renderAudit(result);});
  // Only change visibility. Leave the message draft and current work intact.
  function setPanel(key,visible){
    const toggle=$('toggle-'+key);
    const panel=$(toggle.getAttribute('aria-controls'));
    panel.hidden=!visible;
    const label=key==='projects'?'projects':'chat';
    toggle.setAttribute('aria-expanded',String(visible));
    toggle.title=(visible?'Hide ':'Show ')+label;
    toggle.setAttribute('aria-label',toggle.title);
  }
  for(const key of ['projects','companion']){
    const toggle=$('toggle-'+key);
    toggle.onclick=()=>{
      const opening=toggle.getAttribute('aria-expanded')==='false';
      if(key==='companion' && !opening && $('library-view').classList.contains('expanded-chat'))expandChat(false);
      setPanel(key,opening);
    };
  }
  function expandChat(on){
    const button=$('expand-chat');
    $('library-view').classList.toggle('expanded-chat',on);
    button.setAttribute('aria-pressed',String(on));
    button.title=on?'Restore sidebar':'Expand chat';button.setAttribute('aria-label',button.title);
    if(on)setPanel('companion',true);
    if(on)$('chat-input').focus();
    $('chat-messages').scrollTop=$('chat-messages').scrollHeight;
  }
  $('expand-chat').onclick=()=>expandChat(!$('library-view').classList.contains('expanded-chat'));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')&&$('library-view').matches('.active.expanded-chat'))expandChat(false);});
  let sheet=null,sheetReview=null;
  function forgetSheet(){
    if(sheet)invoke('forgetAssignment',{token:sheet.token}).catch(()=>{});
    sheet=null;sheetReview=null;
    $('sheet-info').textContent='Choose a PDF, Word document, PowerPoint, text file or screenshot.';
    $('choose-sheet').textContent='Choose file';$('fill-sheet').disabled=true;
  }
  bind('choose-sheet',async()=>{
    const id=state.project.id;
    const result=await invoke('chooseAssignment');
    if(!result||id!==state.project?.id)return;
    sheet=result;$('sheet-info').textContent=[sheet.name,sheet.warning].filter(Boolean).join(' · ');
    $('choose-sheet').textContent='Change file';$('fill-sheet').disabled=false;
  });
  const sheetLabels={name:'Project name',question:'Research question / assignment',rubric:'Assessment criteria',rules:'Project rules',minYear:'Earliest publication year',maxYear:'Latest publication year'};
  bind('fill-sheet',async()=>{
    if(!sheet||state.aiBusy)throw Error('Choose a sheet and wait for any current request to finish.');
    const id=state.project.id,token=sheet.token;
    state.aiBusy=true;$('choose-sheet').disabled=true;
    $('fill-sheet').textContent='Reading assignment…';
    try{
      await save();
      const original=clone(state.project);
      const result=await invoke('fillAssignment',{projectId:id,token});
      if(id!==state.project?.id||token!==sheet?.token)return;
      captureBrief();sheetReview={id,rows:[]};
      const fields=$('sheet-fields');fields.replaceChildren();
      $('sheet-warnings').replaceChildren(...(result.warnings||[]).map(v=>node('p',v)));
      for(const [key,label] of Object.entries(sheetLabels)){
        const value=result.fields[key];if(value==null||value==='')continue;
        const row=node('div',undefined,'sheet-row');
        const check=node('input');check.type='checkbox';check.value=key;
        const changed=!same(original[key],state.project[key]);
        const current=state.project[key];
        check.checked=!changed&&key!=='name'&&(!current||['minYear','maxYear'].includes(key));
        const heading=node('label');heading.append(check,document.createTextNode(label));
        row.append(heading);
        if(current)row.append(node('small',(changed?'Edited while reading · ':'Current · ')+String(current).slice(0,300)));
        const input=node(['question','rubric','rules'].includes(key)?'textarea':'input');
        input.value=value;input.setAttribute('aria-label','Suggested '+label);input.dataset.key=key;
        if(input.tagName==='TEXTAREA')input.rows=4;
        input.oninput=()=>{check.checked=true;};
        row.append(input);fields.append(row);sheetReview.rows.push({key,input,check});
      }
      if(!sheetReview.rows.length)fields.append(node('p','No fields could be filled. Try a clearer copy of the assignment instructions.'));
      $('apply-sheet').disabled=!sheetReview.rows.length;
      $('sheet-review').showModal();
      showAIStatus({connected:true,message:'ChatGPT replied. Your plan limits apply.'});
    }catch(e){showAIStatus({connected:false,message:'Check your ChatGPT connection.'});throw e;}
    finally{state.aiBusy=false;$('choose-sheet').disabled=false;$('fill-sheet').textContent='✦ Fill from assignment';}
  });
  bind('apply-sheet',async()=>{
    if(!sheetReview||state.project.id!==sheetReview.id)return;
    const data={};
    for(const {key,input,check} of sheetReview.rows){
      if(!check.checked)continue;
      const value=input.value.trim(),year=key.endsWith('Year');
      if(!value||(year&&!/^[12]\d{3}$/.test(value))){input.setCustomValidity(year?'Enter a four-digit year.':'Enter a value or untick this field.');input.reportValidity();input.setCustomValidity('');return;}
      data[key]=year?Number(value):value;
    }
    const lo=data.minYear??state.project.minYear,hi=data.maxYear??state.project.maxYear;
    if(!Object.keys(data).length||lo&&hi&&lo>hi){
      $('sheet-warnings').replaceChildren(node('p',!Object.keys(data).length?'Choose at least one field.':'The earliest publication year must be no later than the latest.'));return;
    }
    for(const [k,v] of Object.entries(data))$('brief-form').elements.namedItem(k).value=v;
    captureBrief();markDirty();await save();$('sheet-review').close();
    $('project-title').textContent=state.project.name;renderProjects();if(source())showWarnings(source());
    forgetSheet();toast('Brief saved. Your working draft was preserved.');
  });
  bind('ai-login',async()=>{const result=await invoke('aiLogin');showAIStatus(result);if(result?.pending)watchAIConnection();toast(result?.message||'Follow the account sign-in instructions.');});
  $('chat-form').addEventListener('submit',event=>{event.preventDefault();run(null,()=>chat());});
  $('chat-input').addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();run(null,()=>chat());}});
  bind('summarize',()=>chat('summary'));
  bind('extract-details',()=>{return chat('extract','Inspect this source’s available content and attached files or screenshots. Extract publication metadata that is explicitly visible or supported by supplied evidence, and offer a metadata correction proposal for my review. Include authors, year/date, title, source type, publication/container, volume, issue, pages, publisher, DOI and URL only where supported. Explain what evidence supports the values and list missing or uncertain fields. Do not invent details or infer publication facts from the file name. Do not apply changes automatically.');});
  bind('duplicate-source',async()=>{
    if(!source()||state.aiBusy)return;
    capture();state.proposal=prepareAddition({action:'duplicate',sourceId:state.selected,changes:{}},state.project);
    setPanel('companion',true);renderProposal();$('apply-proposal').focus();
  });
  bind('dismiss-proposal',()=>{state.proposal=null;$('proposal').hidden=true;});
  bind('apply-proposal',async()=>{
    const proposal=state.proposal;
    if(!proposal||state.aiBusy)return;
    if(proposal.adding){
      capture();if(!additionCurrent(proposal))throw Error('Please review a new copy of this source.');
      state.proposal=null;renderProposal();expandChat(false);
      await addSource(proposal.record,true);return;
    }
    await save();
    if(state.aiBusy||state.proposal!==proposal||!proposalStillCurrent(proposal,source()))throw Error('This correction is out of date. Review the selected source and ask again.');
    const base=clone(state.project);
    const project=await invoke('applyProposal',{proposal:{sourceId:proposal.sourceId,changes:proposal.changes,reason:proposal.reason}});
    if(state.proposal===proposal)state.proposal=null;
    mergeRemote(project,base);markDirty();await save();toast('Correction applied and saved in source history.');
  });
  bind('reveal-project',()=>invoke('revealProject'));
  bind('backup-open',async()=>{await save();const backups=await invoke('backups');$('backups-list').replaceChildren();for(const backup of backups){const row=node('div',undefined,'backup-row'),info=node('div');info.append(node('strong',backup.name),node('small',backup.date?new Date(backup.date).toLocaleString():'Saved version'));const restore=node('button','Restore','secondary small');restore.addEventListener('click',()=>run(restore,async()=>{if(state.aiBusy)throw Error('Wait for GPT before restoring.');await save();const p=await invoke('restore',{name:backup.name});if(p){$('backup-dialog').close();setProject(p);toast('Backup restored.');}}));row.append(info,restore);$('backups-list').append(row);}if(!backups.length)$('backups-list').append(node('p','No earlier versions yet. Backups appear as you save changes.','muted'));$('backup-dialog').showModal();});
  document.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'){event.preventDefault();run(null,()=>save(true));}});
  window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue='Your latest changes are still saving. Use Save now before closing.';run(null,()=>save());}});
  const review=installReview({state,source,save,invoke,node,toast,fields,readingText,
    openSource:id=>{expandChat(false);$('source-filter').value='all';$('source-search').value='';openSourceForReview(id);},
    async apply(id,finding){
      const saved=await save(),revision=state.revision;
      const current=saved?.sources.find(s=>s.id===id);
      if(!current||String(current[finding.field]||'').trim()!==finding.before||!fields.includes(finding.field))throw Error('This source changed. Please check it again.');
      const proposal={sourceId:id,changes:{[finding.field]:finding.value},reason:'AI check approved · '+finding.issue};
      const p=await invoke('applyProposal',{proposal,projectId:saved.id,updatedAt:saved.updatedAt});
      const changed=p.sources.find(s=>s.id===id);
      if(changed)changed.missing=currentMissing(changed);
      if(state.project.id!==saved.id)return;
      mergeRemote(p,saved);
      if(state.revision===revision){markDirty();await save();}
      if(document.querySelector('[data-view=citations]').classList.contains('active')){
        await refreshCombined();await refreshBibliography();
      }
    }
  });
  window.refman?.onProgress?.(progress=>{if(progress?.review){review.progress(progress);return;}$('ai-status').textContent=typeof progress==='string'?progress:progress?.message||progress?.status||'GPT is working…';});
  run(null,async()=>{const boot=await invoke('boot');state.projects=boot.projects||[];run(null,async()=>{const ai=await invoke('aiStatus');showAIStatus(ai);if(ai.pending)watchAIConnection();});if(boot.project)setProject(boot.project);else render();});
})();
