'use strict';

// Griffith APA 7 examples: https://www.griffith.edu.au/library/study/referencing/apa-7
// This intentionally covers declared record types rather than claiming universal APA support.
const GUIDE = 'https://www.griffith.edu.au/library/study/referencing/apa-7';
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key = value => clean(value).normalize('NFKD').toLocaleLowerCase('en').replace(/^[\W_]*(a|an|the)\s+/i, '');
const compare = (a,b) => a.localeCompare(b, 'en', {sensitivity:'base', numeric:true});
const italic = value => `<i>${escapeHtml(value)}</i>`;
const end = value => /[.!?](?:<\/[^>]+>)*$/.test(value) ? value : `${value}.`;
const textFromHtml = value => value.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function authors(source) {
  const credited=(Array.isArray(source.authors)?source.authors:[]).filter(a=>clean(a?.family||a?.literal));
  return credited.length||type(source)!=='book'?credited:(Array.isArray(source.editors)?source.editors:[]).filter(a=>clean(a?.family||a?.literal));
}
function initials(given) {
  return clean(given).split(/\s+/).filter(Boolean).map(part=>part.split('-').filter(Boolean).map(p=>{
    const letters=p.includes('.')&&/^(?:\p{L}\.?)+$/u.test(p)?[...p.matchAll(/\p{L}/gu)].map(m=>m[0]):[p.match(/\p{L}/u)?.[0]].filter(Boolean);
    return letters.map(letter=>letter.toUpperCase()+'.').join(' ');
  }).join('-')).join(' ');
}
function name(a, reverse = false) {
  if(clean(a.literal)) return clean(a.literal);
  const base=reverse ? `${initials(a.given)} ${clean(a.family)}`.trim() : [clean(a.family),initials(a.given)].filter(Boolean).join(', ');
  return base+(clean(a.suffix)?`, ${clean(a.suffix)}`:'');
}
function refAuthors(source) {
  const names = authors(source).map(a => name(a));
  if (names.length > 20) return `${names.slice(0,19).join(', ')}, . . . ${names.at(-1)}`;
  if (names.length === 2) return `${names[0]}, & ${names[1]}`;
  if (names.length > 2) return `${names.slice(0,-1).join(', ')}, & ${names.at(-1)}`;
  return names[0] || '';
}
const nameKey=value=>clean(value).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function identity(source) { return authors(source).map(a=>a.literal?`group:${nameKey(a.literal)}`:`person:${nameKey(a.family)}|${nameKey(initials(a.given))}`).join('||')||`title:${nameKey(source.title)}`; }
function year(source) { const v=clean(source.year);return /^\d{4}$/.test(v)?v:/^in press$/i.test(v)?'in press':'n.d.'; }
function type(source) {
  const t = clean(source.type).toLowerCase().replace(/[_ ]/g,'-');
  const aliases = {'journal':'article','journal-article':'article','article-journal':'article','edited-book':'book','web':'webpage','website':'webpage','book-chapter':'chapter','drug':'clinical','clinical-database':'clinical','systematic-review':'cochrane','statute':'legislation','legal-case':'case','government':'report','government-report':'report','newspaper-article':'newspaper'};
  return aliases[t] || t || 'webpage';
}
const clinicalTypes = new Set(['clinical','uptodate','mims','emims','emimselite','amh','bmj','bmj-best-practice','statpearls']);
const standAlone = new Set(['book','webpage','report','thesis','conference','dataset','software','standard']);
function sameSource(a,b) { return a === b || (a.id != null && b.id != null && a.id === b.id); }
// Scope indexes to one render or save. Mutable project records never retain stale labels.
const citationIndex = Symbol('citationIndex');
function indexedProject(project) {
  if (project[citationIndex]) return project;
  const byWork = new Map(), byFamily = new Map(), byInitial = new Map();
  function add(map, key, source) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(source);
  }
  for (const item of project.sources || []) {
    if (item.include!==true) continue;
    add(byWork, identity(item)+'#'+year(item), item);
    const people=authors(item);
    if (people[0]?.family) add(byFamily,nameKey(people[0].family),item);
    for(const person of people) {
      if(person.family && person.given) add(byInitial,clean(person.family)+'#'+initials(person.given),clean(person.given));
    }
  }
  return Object.defineProperty({...project},citationIndex,{value:{byWork,byFamily,byInitial}});
}
function suffix(source,project) {
  // Different pinpoints do not change the year in an Act or case citation.
  if(['legislation','bill','case'].includes(type(source)))return '';
  const {byWork}=project[citationIndex];
  const peers=[...(byWork.get(identity(source)+'#'+year(source))||[])];
  if (!peers.some(s=>sameSource(s,source))) peers.push(source);
  peers.sort((a,b)=>compare(key(a.title),key(b.title)) || compare(clean(a.id),clean(b.id)));
  if(peers.length<2) return '';
  let index=peers.findIndex(s=>sameSource(s,source)); if(index<0) index=0;
  // Spreadsheet-style alphabetic sequence remains deterministic beyond 26 records.
  let result=''; for(let n=index+1;n>0;n=Math.floor((n-1)/26)) result=String.fromCharCode(97+(n-1)%26)+result;
  return ['n.d.','in press'].includes(year(source)) ? `-${result}` : result;
}
function yearLabel(source,project) { return year(source)+suffix(source,project); }
function citationTitle(source) {
  const value=clean(source.shortTitle || source.title) || '[Title missing]';
  const minor=new Set(['a','an','the','and','but','or','nor','for','so','yet','as','at','by','in','of','on','per','to','up','via']);
  const words=[...value.matchAll(/\p{L}[\p{L}\p{M}\p{N}'’]*/gu)];
  const title=value.replace(/\p{L}[\p{L}\p{M}\p{N}'’]*/gu,(word,offset)=>{
    const boundary=offset===words[0]?.index||offset===words.at(-1)?.index||/[:.!?—–]\s*$/.test(value.slice(0,offset));
    return !boundary&&minor.has(word.toLowerCase())?word.toLowerCase():word[0].toUpperCase()+word.slice(1);
  });
  return standAlone.has(type(source)) ? title : `“${title}”`;
}
function authorLabels(source,project) {
  const list=authors(source);
  if(!list.length) return {parent: citationTitle(source), narrative:citationTitle(source)};
  const peers=project[citationIndex].byFamily.get(nameKey(list[0].family)) || [];
  const surname = (a,index=0) => {
    if(a.literal) return clean(a.literal);
    const ambiguous=index===0&&peers.some(s=>{const b=authors(s)[0];return b&&!b.literal&&nameKey(b.family)===nameKey(a.family)&&initials(b.given)&&initials(a.given)&&nameKey(initials(b.given))!==nameKey(initials(a.given));});
    return ambiguous && clean(a.given) ? `${initials(a.given)} ${clean(a.family)}` : clean(a.family);
  };
  const labels=list.map(surname);
  if(list.length===1) return {parent:labels[0], narrative:labels[0]};
  if(list.length===2) return {parent:labels.join(' & '), narrative:labels.join(' and ')};
  let count=1;
  // Different author groups that collapse to the same et-al label need more names.
  const collision=peers.filter(s=>!sameSource(s,source) && year(s)===year(source) && authors(s).length>=3 && identity(s)!==identity(source) && surname(authors(s)[0])===labels[0]);
  while(count<list.length && collision.some(s=>authors(s).slice(0,count).map(surname).join('|')===labels.slice(0,count).join('|'))) count++;
  if(count>=list.length || count===list.length-1) return {parent:`${labels.slice(0,-1).join(', ')}, & ${labels.at(-1)}`, narrative:`${labels.slice(0,-1).join(', ')}, and ${labels.at(-1)}`};
  const label=`${labels.slice(0,count).join(', ')}${count===1?' ':', '}et al.`;
  return {parent:label,narrative:label};
}
function legalCitationName(source,project) {
  const parts=legalTitleParts(source,project);
  return parts.title+(parts.jurisdiction?` (${parts.jurisdiction})`:'');
}
function overrideHtml(source, value) {
  const literal = escapeHtml(clean(value));
  return source.overrideItalics === true
    ? literal.replace(/\*([^*]+)\*/g, '<i>$1</i>')
    : literal;
}
function inTextForms(source,project) {
  const t=type(source),as=authors(source),labels=authorLabels(source,project),cy=yearLabel(source,project);
  let labelHtml=escapeHtml(labels.parent),narrativeLabelHtml=escapeHtml(labels.narrative);
  if(!as.length&&standAlone.has(t)){labelHtml=italic(labels.parent);narrativeLabelHtml=italic(labels.narrative);}
  let parenthetical=`(${labels.parent}, ${cy})`,narrative=`${labels.narrative} (${cy})`;
  let parentheticalHtml=`(${labelHtml}, ${escapeHtml(cy)})`,narrativeHtml=`${narrativeLabelHtml} (${escapeHtml(cy)})`;
  const abbreviation=clean(source.abbreviation||as[0]?.abbreviation);
  let firstParenthetical=parenthetical,firstNarrative=narrative,firstParentheticalHtml=parentheticalHtml,firstNarrativeHtml=narrativeHtml;
  if(as.length===1&&as[0].literal&&abbreviation){
    parenthetical=`(${abbreviation}, ${cy})`;narrative=`${abbreviation} (${cy})`;
    firstParenthetical=`(${labels.parent} [${abbreviation}], ${cy})`;firstNarrative=`${labels.narrative} (${abbreviation}, ${cy})`;
    parentheticalHtml=escapeHtml(parenthetical);narrativeHtml=escapeHtml(narrative);firstParentheticalHtml=escapeHtml(firstParenthetical);firstNarrativeHtml=escapeHtml(firstNarrative);
  }
  if(['legislation','bill','case'].includes(t)){
    const title=clean(source.title)||'[Title missing]',subdivision=clean(source.subdivision||source.section);
    if(t==='case'){
      parenthetical=`(${title}, ${cy}${subdivision?`, ${subdivision}`:''})`;narrative=`${title} (${cy}${subdivision?`, ${subdivision}`:''})`;
      parentheticalHtml=`(${italic(title)}, ${escapeHtml(cy)}${subdivision?`, ${escapeHtml(subdivision)}`:''})`;narrativeHtml=`${italic(title)} (${escapeHtml(cy)}${subdivision?`, ${escapeHtml(subdivision)}`:''})`;
    }else{
      const parts=legalTitleParts(source,project),legalName=legalCitationName(source,project);
      const legalHtml=(t==='bill'?escapeHtml(parts.title):italic(parts.title))+(parts.jurisdiction?` (${escapeHtml(parts.jurisdiction)})`:'');
      parenthetical=`(${legalName}${subdivision?`, ${subdivision}`:''})`;narrative=subdivision?`${subdivision} of the ${legalName}`:legalName;
      parentheticalHtml=`(${legalHtml}${subdivision?`, ${escapeHtml(subdivision)}`:''})`;narrativeHtml=subdivision?`${escapeHtml(subdivision)} of the ${legalHtml}`:legalHtml;
    }
    firstParenthetical=parenthetical;firstNarrative=narrative;firstParentheticalHtml=parentheticalHtml;firstNarrativeHtml=narrativeHtml;
  }
  if(clean(source.overrides?.parenthetical)){parentheticalHtml=firstParentheticalHtml=overrideHtml(source,source.overrides.parenthetical);parenthetical=firstParenthetical=textFromHtml(parentheticalHtml);}
  if(clean(source.overrides?.narrative)){narrativeHtml=firstNarrativeHtml=overrideHtml(source,source.overrides.narrative);narrative=firstNarrative=textFromHtml(narrativeHtml);}
  return {parenthetical,narrative,firstParenthetical,firstNarrative,parentheticalHtml,narrativeHtml,firstParentheticalHtml,firstNarrativeHtml};
}
function doiLink(value) { return clean(value).replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,''); }
function safeLink(value) {
  if (!clean(value)) return '';
  try {
    const url=new URL(clean(value));
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password) return '';
    for (const param of [...url.searchParams.keys()]) {
      if (/^utm_|^(fbclid|gclid|msclkid)$/i.test(param)) url.searchParams.delete(param);
    }
    return url.href;
  } catch { return ''; }
}
function ordinal(value) { const n=Number(value); if(!Number.isInteger(n)) return clean(value); return `${n}${n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th')}`; }
function edition(value) {
  const v=clean(value);
  if(!v || /^(?:1|1st|first)(?:\s+(?:ed(?:ition)?\.?))?$/i.test(v)) return '';
  if(/^revised(?:\s+(?:edition|ed\.?))?$/i.test(v)) return 'Rev. ed.';
  if(/edition$/i.test(v)) return v.replace(/edition$/i,'ed.');
  return /ed\.?$/i.test(v) ? v.replace(/ed$/i,'ed.') : `${ordinal(v)} ed.`;
}
function volumeLabel(value) { const v=clean(value); return v ? /^(?:Vol|Vols)\./i.test(v) ? v : `${/[-–]/.test(v)?'Vols.':'Vol.'} ${v}` : ''; }
function pageRange(value) { return clean(value).replace(/^pp?\.?\s+/i,'').replace(/\s*[-–]\s*/g,'–'); }
function retrievalDate(value) {
  const match=clean(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if(!match) return '';
  const dt=new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00Z`);
  if(Number.isNaN(dt.getTime()) || dt.toISOString().slice(0,10)!==match[0].slice(0,10)) return '';
  return dt.toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'});
}
function legalTitleParts(source,project) {
  // Griffith italicises the Act's name/year, followed by a roman jurisdiction.
  // Preserve a jurisdiction supplied in a complete title without duplicating it.
  let title=clean(source.title)||'[Title missing]';
  const embedded=title.match(/\s+\((Cth|Qld|NSW|Vic|SA|WA|Tas|NT|ACT)\)$/i);
  const explicit=clean(source.jurisdiction).replace(/^\(|\)$/g,'');
  if(embedded) title=title.slice(0,embedded.index);
  const jurisdiction=explicit||embedded?.[1]||'';
  const conflict=!!(explicit&&embedded&&explicit.toLowerCase()!==embedded[1].toLowerCase());
  const includesYear=/^\d{4}$/.test(year(source))&&new RegExp(`\\b${year(source)}\\b`).test(title);
  return {title:`${title}${includesYear?'':` ${yearLabel(source,project)}`}`,jurisdiction,conflict};
}
function referenceDate(source,project,warnings) {
  const y=yearLabel(source,project);
  if(clean(source.year) && !/^\d{4}$/.test(clean(source.year)) && !/^in press$/i.test(clean(source.year)) && !/^n\.?d\.?$/i.test(clean(source.year))) warnings.push('Year must be a four-digit publication/update year; n.d. used pending review.');
  const t=type(source);
  if(['webpage','newspaper','report','conference'].includes(t) && source.date) {
    const d=clean(source.date).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if(d && d[1]===year(source)) {
      const dt=new Date(`${d[1]}-${d[2]}-${d[3]||'01'}T12:00:00Z`);
      if(!Number.isNaN(dt.getTime()) && dt.toISOString().slice(0,7)===`${d[1]}-${d[2]}` && (!d[3] || dt.toISOString().slice(0,10)===clean(source.date))) return `${y}, ${dt.toLocaleDateString('en-US',{timeZone:'UTC',month:'long'})}${d[3]?` ${Number(d[3])}`:''}`;
    }
    warnings.push('Publication date could not be formatted; year only used.');
  }
  return y;
}
function formatSource(source={},project={}) {
  project=indexedProject(project);
  const warnings=[]; const t=type(source); const title=clean(source.title)||'[Title missing]';
  const as=authors(source);
  const editedBook=t==='book' && !(Array.isArray(source.authors)?source.authors:[]).some(a=>clean(a?.family||a?.literal)) && as.length>0;
  const author=refAuthors(source)+(editedBook?` (${as.length===1?'Ed.':'Eds.'})`:'');
  const y=referenceDate(source,project,warnings);
  if(!source.title) warnings.push('Title missing: complete it before submitting.');
  else if (['article','book','chapter','report','webpage','thesis','cochrane','newspaper'].includes(t) && !clean(source.overrides?.reference)) {
    // Publisher metadata is often in headline case. Avoid lowercasing proper names.
    const words=title.match(/\p{L}+/gu)||[];
    const capitals=words.slice(1).filter(w=>/^\p{Lu}\p{Ll}{2,}$/u.test(w));
    if (/^\p{Ll}|(?:[:–—]|\s-)\s+\p{Ll}/u.test(title) ||
        (words.length>=4 && (title===title.toUpperCase() || (capitals.length>=3 && capitals.length*2>=words.length-1)))) {
      warnings.push('Check sentence case in the title. Capitalise the first word, the first word of the subtitle and proper names. Keep acronyms intact.');
    }
  }
  if(!as.length && !['legislation','bill','case'].includes(t)) warnings.push('No author recorded: title moved to author position. Confirm that the work has no credited author.');
  if(year(source)==='n.d.') warnings.push('No verified publication/update year: n.d. used. Do not substitute the website copyright year.');
  const supported=new Set(['article','book','chapter','webpage','report','thesis','cochrane','legislation','bill','case','newspaper','conference','dataset','software','standard',...clinicalTypes]);
  if(!supported.has(t)) warnings.push(`Source type “${t}” needs manual APA review; a webpage-style fallback is shown.`);
  let tail=''; let titleHtml=escapeHtml(title); const container=clean(source.container); const publisher=clean(source.publisher);
  const doi=doiLink(source.doi); let link=doi ? safeLink(`https://doi.org/${doi}`) : safeLink(source.url);
  if(source.url && !safeLink(source.url) && !doi) warnings.push('URL is invalid or unsupported; it was omitted.');
  if(doi && !/^10\.\d{4,9}\/\S+$/i.test(doi)) { warnings.push('DOI format is invalid; DOI omitted pending review.'); link=safeLink(source.url); }
  const urlHtml=link?`<a href="${escapeHtml(link)}">${escapeHtml(link)}</a>`:'';
  if(t==='article' || t==='newspaper') {
    if(!container) warnings.push('Journal/newspaper title missing.');
    const volume=clean(source.volume); const issue=clean(source.issue); const pages=pageRange(source.pages);
    const articleNumber=clean(source.articleNumber).replace(/^Article\s+/i,'');
    const publicationStatus=clean(source.publicationStatus).toLowerCase();
    const advance=t==='article' && ['advance-online','advance online','advance online publication'].includes(publicationStatus);
    tail=container ? italic(container) : '[Container missing]';
    if(volume) tail+=`, ${italic(volume)}${issue?`(${escapeHtml(issue)})`:''}`;
    else if(issue) { tail+=` (${escapeHtml(issue)})`; warnings.push('Issue recorded without volume; confirm the publication format.'); }
    if(articleNumber && t==='article') {
      tail+=`, Article ${escapeHtml(articleNumber)}`;
      if(pages && pages!==articleNumber && pages!==`Article ${articleNumber}`) warnings.push('Both pages and an article identifier are recorded. Article identifier used; confirm it against the publication.');
    } else if(pages) tail+=`, ${escapeHtml(pages)}`;
    if(t==='article' && !volume && !advance && year(source)!=='in press') warnings.push('Volume not recorded; check whether this is an advance online article.');
    if(t==='newspaper' && !pages && !link) warnings.push('Print newspaper page numbers missing; check the original article.');
    tail=end(tail);
    if(advance) tail+=' Advance online publication.';
    if(advance && (volume || issue || pages || articleNumber)) warnings.push('Advance-online status is recorded with final issue details. Confirm the publication status.');
  } else if(t==='cochrane' || clinicalTypes.has(t)) {
    const defaults={uptodate:'UpToDate',mims:'MIMS Online',emims:'eMIMSelite',emimselite:'eMIMSelite',amh:'Australian Medicines Handbook',bmj:'BMJ Best Practice','bmj-best-practice':'BMJ Best Practice',statpearls:'StatPearls',cochrane:'Cochrane Database of Systematic Reviews'};
    const db=container||defaults[t];
    if(!db) warnings.push('Clinical database title missing.');
    tail=end(italic(db||'[Database missing]'));
    if(clinicalTypes.has(t)) {
      const rd=retrievalDate(source.retrieved);
      if(!rd) warnings.push('This changing clinical database entry needs a valid retrieval date (YYYY-MM-DD).');
      if(rd) tail+=` Retrieved ${escapeHtml(rd)}${urlHtml?`, from ${urlHtml}`:''}`;
      else if(urlHtml) tail+=` ${urlHtml}`;
      if(!source.url && !source.doi) warnings.push('Clinical entry URL missing.');
      link='';
    }
  } else if(t==='chapter') {
    if(!container) warnings.push('Book title missing for chapter.');
    const editors=Array.isArray(source.editors)?source.editors.filter(a=>a.family||a.literal):[];
    const en=editors.map(a=>name(a,true));
    let es=en.length>1?`${en.slice(0,-1).join(', ')}${en.length>2?',':''} & ${en.at(-1)} (Eds.), `:en.length?`${en[0]} (Ed.), `:'';
    if(!en.length) warnings.push('Chapter editors missing; complete them or confirm this book has no editor.');
    const extras=[edition(source.edition),volumeLabel(source.volume),source.pages?`${/[-–,]/.test(pageRange(source.pages))?'pp.':'p.'} ${pageRange(source.pages)}`:''].filter(Boolean);
    tail=`In ${escapeHtml(es)}${italic(container||'[Book title missing]')}${extras.length?` (${escapeHtml(extras.join(', '))})`:''}.`;
    if(publisher) tail+=` ${escapeHtml(end(publisher))}`; else warnings.push('Chapter publisher missing.');
  } else if(t==='conference') {
    titleHtml=italic(title);
    const description=clean(source.description);
    if(description) titleHtml+=` [${escapeHtml(description.replace(/^\[|\]$/g,''))}]`;
    else warnings.push('Conference contribution type missing: record Paper presentation, Poster presentation, or the actual contribution type.');
    if(container) tail=escapeHtml(container);else warnings.push('Conference name missing.');
    if(source.location) tail+=`${tail?', ':''}${escapeHtml(clean(source.location))}`;
    else warnings.push('Conference location missing.');
    if(tail) tail=end(tail);
  } else {
    titleHtml=italic(title);
    const extras=[];
    if(edition(source.edition)) extras.push(edition(source.edition));
    if(t==='book' && source.volume) extras.push(volumeLabel(source.volume));
    if(source.reportNumber) extras.push(t==='thesis' && !/^Publication\s+No\./i.test(clean(source.reportNumber))?`Publication No. ${clean(source.reportNumber)}`:clean(source.reportNumber));
    if(extras.length) titleHtml+=` (${escapeHtml(extras.join(', '))})`;
    if(t==='thesis') {
      const description=clean(source.description).replace(/^\[|\]$/g,'');
      const institution=clean(source.institution);
      titleHtml+=` [${escapeHtml((description||'Thesis')+(institution && !description.includes(institution)?`, ${institution}`:''))}]`;
      if(!description || (!institution && !description.includes(','))) warnings.push('Thesis degree type and awarding institution need review; complete the description before submitting.');
      if(!publisher && !container) warnings.push('Thesis repository or database name missing.');
    }
    if(t==='report' && source.description) titleHtml+=` [${escapeHtml(clean(source.description).replace(/^\[|\]$/g,''))}]`;
    if(t==='dataset') titleHtml+=' [Data set]';
    if(t==='software') titleHtml+=' [Computer software]';
    const origin=t==='webpage'?container:t==='thesis'?container||publisher:publisher;
    const sameOrg=as.length===1 && as[0].literal && key(as[0].literal)===key(origin);
    if(origin && !sameOrg) tail=escapeHtml(end(origin));
    if(['book','report','standard'].includes(t) && !publisher) warnings.push('Publisher missing; confirm whether the author is also the publisher.');
    if(source.retrieved && urlHtml) {
      const rd=retrievalDate(source.retrieved);
      if(rd && source.dynamic) { tail+=`${tail?' ':''}Retrieved ${escapeHtml(rd)}, from ${urlHtml}`; link=''; }
      else if(!rd) warnings.push('Retrieval date is invalid.');
    }
  }
  let referenceHtml=author?`${escapeHtml(end(author))} (${escapeHtml(y)}). ${end(titleHtml)}${tail?` ${tail}`:''}`:`${end(titleHtml)} (${escapeHtml(y)}).${tail?` ${tail}`:''}`;
  if(link) referenceHtml+=` ${urlHtml}`;
  const cy=yearLabel(source,project);
  if(['legislation','bill','case'].includes(t)) {
    const jurisdiction=clean(source.jurisdiction); const subdivision=clean(source.subdivision||source.section); const country=clean(source.country);
    if(t==='case') {
      const reporter=[clean(source.volume),container,clean(source.pages)].filter(Boolean).join(' ');
      if(!source.volume || !container || !source.pages) warnings.push('Case reporter volume, abbreviation and first page are required. Use a checked override for neutral citations.');
      referenceHtml=`${italic(title)} (${escapeHtml(cy)})${reporter?` ${escapeHtml(reporter)}`:''}${country?` (${escapeHtml(country)})`:''}.`;
    } else {
      const parts=legalTitleParts(source,project);
      const legalName=`${parts.title}${parts.jurisdiction?` (${parts.jurisdiction})`:''}`;
      if(!parts.jurisdiction) warnings.push('Legal jurisdiction missing. Record it or supply a checked reference override.');
      if(parts.conflict) warnings.push('The title and jurisdiction field disagree. The jurisdiction field is shown; check the original legislation.');
      referenceHtml=`${t==='bill'?escapeHtml(parts.title):italic(parts.title)}${parts.jurisdiction?` (${escapeHtml(parts.jurisdiction)})`:''}${subdivision?` ${escapeHtml(subdivision)}`:''}${country?` (${escapeHtml(country)})`:''}.`;
    }
    if(urlHtml) referenceHtml+=` ${urlHtml}`;
    warnings.push('Legal record: confirm jurisdiction, subdivisions, parties and reporter details against the Griffith guide.');
  }
  if(as.some(a=>a.family && a.given && project[citationIndex].byInitial
    .get(clean(a.family)+'#'+initials(a.given))?.some(given=>given!==clean(a.given)))) warnings.push('Different authors share a surname and initials; manually check citation ambiguity against APA guidance.');
  if(as.some(a=>!a.literal && !a.given)) warnings.push('An individual author has no given name/initials; verify the author details.');
  if(project.minYear && /^\d{4}$/.test(clean(source.year)) && Number(source.year)<Number(project.minYear)) warnings.push(`Publication year is before this project’s ${project.minYear} limit.`);
  if(project.maxYear && /^\d{4}$/.test(clean(source.year)) && Number(source.year)>Number(project.maxYear)) warnings.push(`Publication year is after this project’s ${project.maxYear} limit.`);
  const overrides=source.overrides||{};
  if(clean(overrides.reference)) referenceHtml=overrideHtml(source,overrides.reference);
  if(Object.values(overrides).some(v=>clean(v))) warnings.push('Manual citation override applied; check it independently after changing metadata.');
  return {reference:textFromHtml(referenceHtml),referenceHtml,...inTextForms(source,project),warnings:[...new Set(warnings)]};
}
function compareAuthorOrder(a,b) {
  const parts=s=>authors(s).length?authors(s).map(person=>[nameKey(person.literal||person.family),person.literal?'':nameKey(initials(person.given))]):[[nameKey(key(s.title)),'']];
  const aa=parts(a),bb=parts(b);
  for(let i=0;i<Math.min(aa.length,bb.length);i++){const order=compare(aa[i][0],bb[i][0])||compare(aa[i][1],bb[i][1]);if(order)return order;}
  return aa.length-bb.length;
}
function dateOrder(source) {const value=year(source);return value==='n.d.'?-1:value==='in press'?10000:Number(value);}
function sortSources(sources) { return [...sources].sort((a,b)=>compareAuthorOrder(a,b)||dateOrder(a)-dateOrder(b)||compare(key(a.title),key(b.title))||compare(clean(a.id),clean(b.id))); }
function bibliography(project={}) {
  project=indexedProject(project);
  const sources=sortSources((project.sources||[]).filter(s=>s.include===true));
  const entries=sources.map(s=>({id:s.id,number:s.number,...formatSource(s,project)}));
  return {text:entries.map(e=>e.reference).join('\n\n'),html:`<div class="apa-bibliography">${entries.map(e=>`<p style="margin-left:0.5in;text-indent:-0.5in;line-height:2">${e.referenceHtml}</p>`).join('')}</div>`,entries};
}
function combinedRich(ids,project={}) {
  const wanted=new Set(ids||[]);
  const sources=sortSources((project.sources||[]).filter(s=>wanted.has(s.id)));
  // Unchecked chosen readings still need mutual disambiguation. They remain
  // unchecked; the UI should ask the user to include all works actually cited.
  const context=indexedProject({...project,sources:(project.sources||[]).map(s=>wanted.has(s.id)?{...s,include:true}:s)});
  const groups=[];
  for(const source of sources){
    const result=clean(source.overrides?.parenthetical)?formatSource(source,context):inTextForms(source,context);
    if(clean(source.overrides?.parenthetical)||['legislation','bill','case'].includes(type(source))){
      groups.push({identity:null,text:result.parenthetical.replace(/^\(/,'').replace(/\)$/,''),html:result.parentheticalHtml.replace(/^\(/,'').replace(/\)$/,'')});continue;
    }
    const as=authors(source),abbreviation=clean(source.abbreviation||as[0]?.abbreviation);
    const label=as.length===1&&as[0].literal&&abbreviation?abbreviation:authorLabels(source,context).parent;
    const labelHtml=!as.length&&standAlone.has(type(source))?italic(label):escapeHtml(label);
    const existing=groups.find(g=>g.identity===identity(source));
    if(existing){existing.years.push(yearLabel(source,context));if(label.length>existing.label.length){existing.label=label;existing.labelHtml=labelHtml;}}
    else groups.push({identity:identity(source),label,labelHtml,years:[yearLabel(source,context)]});
  }
  if(!groups.length)return {text:'',html:''};
  return {text:`(${groups.map(g=>g.text||`${g.label}, ${[...new Set(g.years)].join(', ')}`).join('; ')})`,html:`(${groups.map(g=>g.html||`${g.labelHtml}, ${escapeHtml([...new Set(g.years)].join(', '))}`).join('; ')})`};
}
function combined(ids,project={}) {return combinedRich(ids,project).text;}
module.exports={indexedProject,formatSource,bibliography,combined,combinedRich,escapeHtml,GUIDE};
