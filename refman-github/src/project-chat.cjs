'use strict';
// The project, not model-generated IDs or positions in a filtered list, owns numbering.
function mentionedNumbers(message) {
  const numbers = new Set();
  for (const match of String(message).matchAll(/(?:\b(?:sources?|references?|records?|items?)\s*(?:no\.?\s*)?#?\s*|#)(\d+(?:\s*(?:,|and|&|vs\.?)\s*#?\d+)*)\b/gi))
    for (const n of match[1].match(/\d+/g)) numbers.add(Number(n));
  return [...numbers];
}
function creationRequest(message) {
  return /\b(?:add|create|save|make|import|enter|register|duplicate|clone|copy|new source|new reference)\b/i.test(message) &&
    !/\b(?:don't|do not|never|avoid|without|don’t)\s+(?:add|creat|sav|mak|import|duplicat|copy)/i.test(message);
}
function copyRequest(message) {
  return creationRequest(message) &&
    /\b(?:duplicate|clone|copy of|copy\s+(?:source|reference|#|this|the selected)|same as|(?:exactly |just )?like (?:the |my )?(?:source|reference|#|this)|another (?:copy|version)|identical to|based on (?:source|reference))/.test(message.toLowerCase());
}
function localReply(reply,proposal) { return {local:true,reply,...(proposal?{proposal}:{})}; }
async function localRequest({project,sourceId,message,mode},lookup) {
  if(mode!=='chat')return;
  if(sourceId&&!project.sources.some(s=>s.id===sourceId))throw Error('The selected source is no longer available.');
  message=String(message||'').trim();
  const bare=/^(?:https?:\/\/|(?:doi\s*:\s*)?10\.\d{4,9}\/)[^\s<>"]+$/i.test(message);
  if(!bare&&!creationRequest(message))return;
  const numbers=mentionedNumbers(message);
  if(!bare&&copyRequest(message)){
    const candidates=project.sources.filter(s=>numbers.length?numbers.includes(Number(s.number)):s.id===sourceId);
    if(numbers.length>1||candidates.length>1)return localReply('Please choose one source number to duplicate.');
    if(!candidates.length)return localReply(numbers.length?'I couldn’t find Source '+numbers[0]+' in this project. Check the number in your library.':'Select a source or tell me its number.');
    const target=candidates[0];
    const section=message.match(/^(?:please\s+)?(?:duplicate|copy|clone)\s+(?:(?:source|reference)\s*#?\s*\d+|#\d+|this(?: source)?)\s+(?:for|with|using)\s+(?:section\s+|s\.?\s*)(\d+[a-z]*(?:\([a-z0-9]+\))*)[.!?]?$/i);
    if(section&&['legislation','statute'].includes(target.type)){
      const subdivision='s '+section[1];
      return localReply('Review the new section and check its text against the Act. Source '+target.number+' will stay unchanged.',
        {action:'duplicate',sourceId:target.id,changes:subdivision===target.subdivision?{}:{subdivision}});
    }
    // Let GPT interpret additional changes, but handle straightforward copies offline.
    if(!/\b(?:but|except|instead|change|replace|using|with|section|subdivision|for|update|different|modify|set)\b|https?:\/\/|\bs\.?\s*\d/i.test(message))
      return localReply('Review the copy of Source '+target.number+' below. The original will stay unchanged.',{action:'duplicate',sourceId:target.id,changes:{}});
  }
  const links=message.match(/https?:\/\/[^\s<>"]+|\b10\.\d{4,9}\/[^\s<>"]+/gi)||[];
  if(links.length===1&&(bare||(!copyRequest(message)&&/^\s*(?:(?:can|could|would|will)\s+(?:you|u)\s+)?(?:please\s+|pls\s+|plz\s+)?(?:add|import|create|save)\b/i.test(message)&&!/\b(?:correct|update|change|edit|replace|to source|to reference)\b/i.test(message)))){
    let input=links[0].replace(/[.,;!?]+$/,'');
    if(input.endsWith(')')&&!input.includes('('))input=input.slice(0,-1);
    const record=await lookup(input);
    return localReply(record.title?'Review the imported reference below before adding it.':'I found limited information. You can save this as an incomplete reference and check its details.',{action:'create',changes:record,imported:true});
  }
}
module.exports={mentionedNumbers,creationRequest,copyRequest,localRequest};
