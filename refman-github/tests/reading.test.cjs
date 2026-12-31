const test=require('node:test'),assert=require('node:assert/strict');
const {lookupSource}=require('../src/intake.cjs');
const doi='10.1234/study';
function fake(id=doi,xmlId=doi){
 return {resolve:async()=>[{address:'8.8.8.8',family:4}],fetch:async url=>{
 const data=url.includes('/search?')?JSON.stringify({resultList:{result:[{doi:id,abstractText:'Matched study abstract',isOpenAccess:'Y',pmcid:'PMC42'}]}}):
 url.includes('fullTextXML')?'<front><article-id pub-id-type="doi">'+xmlId+'</article-id></front><body><p>'+'Methods and findings. '.repeat(30)+'</p></body><back>Unrelated</back>':
 url.includes('example.org')?'<html><meta name="citation_doi" content="'+doi+'"><body>Sign in to view</body></html>':
 JSON.stringify({message:{DOI:doi,title:['Study'],type:'journal-article'}});
 return new Response(data,{headers:{'Content-Type':url.includes('example.org')?'text/html':'application/json'}});
 }};
}
for(const input of [doi,'https://doi.org/'+doi+'?tracking=1','https://example.org/study'])test('exact reading lookup '+input,async()=>{
 const s=await lookupSource(input,fake());assert.match(s.content,/Methods and findings/);assert.doesNotMatch(s.content,/Unrelated|Sign in/);assert.match(s.contentBasis,/open article/);assert.equal(s.summary,'');
});
test('rejects wrong article and falls back to matching abstract',async()=>{
 assert.equal((await lookupSource(doi,fake(doi,'10.1234/other'))).content,'Matched study abstract');
 assert.equal((await lookupSource(doi,fake('10.1234/wrong'))).content,'');
});

const index=(rows)=>new Response(JSON.stringify({resultList:{result:rows}}),{headers:{'content-type':'application/json'}});
const html=text=>new Response('<html><head><title>pubmed.ncbi.nlm.nih.gov</title></head><body>'+text+'</body></html>',{headers:{'content-type':'text/html'}});
const options=fetch=>({resolve:async()=>[{address:'8.8.8.8',family:4}],fetch});
const pubmed='https://pubmed.ncbi.nlm.nih.gov/19621072/';
const record={id:'19621072',source:'MED',title:'A fictional paper',authorList:{author:[{firstName:'June',lastName:'Smith'}]},pubYear:'2024',journalInfo:{journal:{title:'Journal of Examples'}},abstractText:'Abstract from a matched PubMed record.'};
test('PubMed URL looks up the exact MED ID, never search text or arbitrary query parameters',async()=>{
  const calls=[];
  const source=await lookupSource(pubmed+'?private=never-forward',options(async url=>{
    calls.push(url);
    return index([{...record,id:'999',title:'Other paper'},{...record,source:'PMC',title:'Wrong collection'},record]);
  }));
  assert.equal(calls.length,1);
  assert.equal(new URL(calls[0]).searchParams.get('query'),'EXT_ID:19621072 AND SRC:MED');
  assert.doesNotMatch(calls[0],/never-forward/);
  assert.equal(source.title,record.title);assert.equal(source.type,'article');
  assert.equal(source.content,record.abstractText);assert.equal(source.contentBasis,'Europe PMC abstract');
  assert.deepEqual(source.authors,[{family:'Smith',given:'June'}]);
  assert.equal(source.year,'2024');assert.deepEqual(source.verification,source.evidence);
});
test('PubMed cookie prompts are never imported as text or titles when the index fails',async()=>{
  for(const challenge of ['Cookies must be enabled Enable cookies for pubmed.ncbi.nlm.nih.gov and reload this page to continue. HHS Vulnerability Disclosure','Verify you are human','Checking your browser','Please enable JavaScript and Cookies to continue']){
    const result=await lookupSource(pubmed,options(async url=>url.includes('/search?')?index([{...record,id:'111'}]):html(challenge)));
    assert.equal(result.content,'');assert.equal(result.title,'');assert.match(result.warnings.join(' '),/browser check/);
  }
});
test('PubMed Central identity mismatch rejects even a plausible long body and uses the matching abstract',async()=>{
  const pmc='PMC46051';
  const sample=await lookupSource('https://pmc.ncbi.nlm.nih.gov/articles/'+pmc+'/',options(async url=>url.includes('/search?')?index([{...record,pmcid:pmc,isOpenAccess:'Y'}]):
    new Response('<front><article-id pub-id-type="pmid">1</article-id><article-id pub-id-type="pmc">46051</article-id></front><body>'+'no '.repeat(500)+'</body>')));
  assert.equal(sample.content,record.abstractText);
});
test('PubMed Central XML fallback checks ID and ignores back matter',async()=>{
  const sample=await lookupSource(pubmed,options(async url=>url.includes('/search?')?index([{...record,pmcid:'PMC42',isOpenAccess:'Y'}]):
    url.includes('fullTextXML')?new Response('',{status:500}):new Response('<front><article-id pub-id-type="pmid">19621072</article-id><article-id pub-id-type="pmc">42</article-id></front><body><p>'+'Article body. '.repeat(60)+'</p></body><back>Omit</back>')));
  assert.equal(sample.contentBasis,'PubMed Central open article text');assert.match(sample.content,/Article body/);assert.doesNotMatch(sample.content,/Omit/);
});
test('a sign-in prompt cannot replace an explicit publisher abstract, generic descriptions are not evidence',async()=>{
  const page=await lookupSource('https://example.org/',options(async()=>html('<meta name="citation_title" content="Paper"><meta name="citation_abstract" content="Publication abstract.">Sign in to read now')));
  assert.equal(page.content,'Publication abstract.');assert.equal(page.contentBasis,'Publisher page abstract');
  const missing=await lookupSource('https://example.org/',options(async()=>html('<meta name="description" content="Read every article on this site">')));
  assert.equal(missing.content,'');
});
test('shared timeout returns saved citation and abstract when an additional lookup hangs',async()=>{
  const start=Date.now();
  const r=await lookupSource(doi,{...options(async url=>url.includes('/search?')?new Promise(()=>{}):new Response(JSON.stringify({message:{DOI:doi,type:'journal-article',title:['Test'],abstract:'Matched abstract'}}))),timeoutMs:60});
  assert.ok(Date.now()-start<1000);assert.equal(r.content,'Matched abstract');
});
test('automatic PDF imports retain the same 3 MB response cap and reject unreadable PDFs',async()=>{
  const source=await lookupSource('https://example.org/scan.pdf',options(async()=>new Response('tiny',{headers:{'content-type':'application/pdf','content-length':'3999999'}})));
  assert.match(source.warnings[0],/3 MB/);assert.equal(source.content,'');
  const noText=await lookupSource('https://example.org/scan.pdf',options(async()=>new Response('%PDF-1.4')));
  assert.match(noText.warnings[0],/without readable text/);
});
