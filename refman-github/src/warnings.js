'use strict';
function warningLevels(source,project,messages,failed=[]) {
  const levels={urgent:[],check:[],optional:[]};
  const year=String(source.year||'').trim();
  if(!year)levels.urgent.push('Missing publication year. Check the source before using n.d.');
  else if(/^\d{4}$/.test(year)){
    if(project.minYear&&+year<project.minYear)levels.urgent.push(year+' predates your project date range (from '+project.minYear+').');
    if(project.maxYear&&+year>project.maxYear)levels.urgent.push(year+' is outside your project date range (through '+project.maxYear+').');
  }else if(!/^(?:n\.?d\.?|in press)$/i.test(year))levels.urgent.push('Check publication year “'+year+'”. Enter a four-digit year.');
  else if(/^n/i.test(year))levels.check.push('No date recorded. Confirm that n.d. applies.');
  if(!String(source.title||'').trim())levels.urgent.push('Missing source title.');
  for(const e of failed){
    const low=source.type!=='case'&&/^(?:pages?|pageRange|issue|volume)$/i.test(e.field||'');
    levels[low?'optional':'urgent'].push(typeof e==='string'?e:e.message||e.note||'Verification failed for '+(e.field||'this source'));
  }
  for(let message of messages){
    message=String(message?.message||message||'').trim();
    if(!message||/^(Missing: (year|title)$|Title missing:|Publication year is (before|after)|Year must be|No verified publication|No explicit publication)/i.test(message))continue;
    if(/^Missing: authors$/i.test(message))message='Check the author or confirm the source has no credited author.';
    if(/^No author recorded/i.test(message))continue;
    if(/^Missing: container$/i.test(message))message='Missing journal or book title.';
    if(/^(Journal\/newspaper title missing|Book title missing)/.test(message)&&levels.urgent.includes('Missing journal or book title.'))continue;
    const priority=/jurisdiction missing|jurisdiction field disagree|reporter volume|URL missing|missing journal|title missing|invalid|lookup failed|failed verification|valid retrieval date|unsupported|DOI omitted|unverified year|could not be formatted|direct URL required/i.test(message)?'urgent':
      /^(Crossref supplies|Legal record:|Page metadata was|Manual citation override|Check sentence case|Volume not recorded|Issue recorded|Both pages|Some credited|Citation text was)|page numbers|missing: (pages|volume|issue)|page range/i.test(message)?'optional':'check';
    levels[priority].push(message.replace(/; /g,'. '));
  }
  for(const key in levels)levels[key]=[...new Set(levels[key])];
  return levels;
}
if(typeof module!=='undefined')module.exports={warningLevels};
