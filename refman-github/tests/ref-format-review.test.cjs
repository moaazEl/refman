'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {formatSource,bibliography}=require('../src/citations.cjs');
// Independent reference-entry fixtures follow Griffith's current APA7 templates.
// Source checked 2026-12-12: https://www.griffith.edu.au/library/study/referencing/apa-7
// Synthetic titles preserve proper nouns; no personal assignment data is used.
const individual=(family,given)=>({family,given});
const base={id:'reference-review',include:true,authors:[individual('Rivera','Jamie Anne')],year:'2024',title:'A synthetic title',type:'book',publisher:'Test Press'};
const italics=html=>[...html.matchAll(/<i>(.*?)<\/i>/g)].map(match=>match[1]);

test('book references preserve author initials/suffix and title-only italics outside edition',()=>{
  const s={...base,authors:[{family:'Rivera',given:'J.A.',suffix:'Jr.'}],edition:'2nd',title:'MRI in Queensland: A practical account'};const r=formatSource(s);
  assert.equal(r.reference,'Rivera, J. A., Jr. (2024). MRI in Queensland: A practical account (2nd ed.). Test Press.');assert.deepEqual(italics(r.referenceHtml),['MRI in Queensland: A practical account']);assert.doesNotMatch(r.referenceHtml,/<i>[^<]*2nd ed/);
});
test('an edited book credits the editor instead of moving title to author position',()=>{
  const one=formatSource({...base,authors:[],editors:[individual('Editor','Emily Jane')]});assert.equal(one.reference,'Editor, E. J. (Ed.). (2024). A synthetic title. Test Press.');assert.doesNotMatch(one.warnings.join(' '),/No author recorded/);
  const two=formatSource({...base,type:'edited-book',authors:[],editors:[individual('Editor','Emily Jane'),individual('Writer','William')]});assert.equal(two.reference,'Editor, E. J., & Writer, W. (Eds.). (2024). A synthetic title. Test Press.');
});
test('authored books retain author priority; editions and named volumes remain roman',()=>{
  const r=formatSource({...base,editors:[individual('Editor','Emily')],edition:'Revised edition',volume:'4'});assert.equal(r.reference,'Rivera, J. A. (2024). A synthetic title (Rev. ed., Vol. 4). Test Press.');assert.deepEqual(italics(r.referenceHtml),['A synthetic title']);
  assert.equal(formatSource({...base,edition:'1st ed.'}).reference,formatSource(base).reference);
});
test('chapter editor order, book-title italics, edition, volume and page range follow the chapter template',()=>{
  const r=formatSource({...base,type:'chapter',title:'A chapter title',container:'A collected volume',edition:'2',volume:'4',pages:'pp. 12-20',editors:[individual('Editor','Emily Anne'),individual('Writer','William')]});assert.equal(r.reference,'Rivera, J. A. (2024). A chapter title. In E. A. Editor & W. Writer (Eds.), A collected volume (2nd ed., Vol. 4, pp. 12–20). Test Press.');assert.deepEqual(italics(r.referenceHtml),['A collected volume']);
  assert.match(formatSource({...base,type:'chapter',container:'Book',pages:'p. 12',editors:[individual('Editor','Emily')]}).reference,/\(p\. 12\)/);
});
test('journal titles and volume italicise separately; identifiers replace duplicate page data',()=>{
  const r=formatSource({...base,type:'journal',container:'Journal of MRI Research',volume:'27',issue:'4',pages:'e2741730',articleNumber:'Article e2741730',doi:'10.1234/test',url:'https://example.org/unused'});assert.equal(r.reference,'Rivera, J. A. (2024). A synthetic title. Journal of MRI Research, 27(4), Article e2741730. https://doi.org/10.1234/test');assert.deepEqual(italics(r.referenceHtml),['Journal of MRI Research','27']);assert.doesNotMatch(r.reference,/unused|Article Article/);assert.equal((r.reference.match(/e2741730/g)||[]).length,1);
  const conflicting=formatSource({...base,type:'journal',container:'Journal',volume:'2',pages:'1-9',articleNumber:'e1'});assert.match(conflicting.warnings.join(' '),/Both pages and an article identifier/);assert.doesNotMatch(conflicting.reference,/1–9/);
});
test('explicit advance-online and in-press records retain their publication status without invented issue data',()=>{
  const advance=formatSource({...base,type:'journal',container:'Journal of Test Studies',publisher:'',publicationStatus:'advance-online',doi:'10.1234/test'});assert.equal(advance.reference,'Rivera, J. A. (2024). A synthetic title. Journal of Test Studies. Advance online publication. https://doi.org/10.1234/test');assert.doesNotMatch(advance.warnings.join(' '),/Volume not recorded/);assert.deepEqual(italics(advance.referenceHtml),['Journal of Test Studies']);
  const press=formatSource({...base,type:'journal',container:'Journal of Test Studies',year:'in press',publisher:''});assert.equal(press.reference,'Rivera, J. A. (in press). A synthetic title. Journal of Test Studies.');assert.doesNotMatch(press.warnings.join(' '),/four-digit|No verified|Volume not recorded/);
  const missing=formatSource({...base,type:'journal',container:'Journal'});assert.doesNotMatch(missing.reference,/Advance online publication/);assert.match(missing.warnings.join(' '),/Volume not recorded/);
});
test('newspaper references use supplied full date and roman article title with italic newspaper',()=>{
  const r=formatSource({...base,type:'newspaper',date:'2024-03-06',container:'The Test Herald',pages:'14',publisher:''});assert.equal(r.reference,'Rivera, J. A. (2024, March 6). A synthetic title. The Test Herald, 14.');assert.deepEqual(italics(r.referenceHtml),['The Test Herald']);
  assert.match(formatSource({...base,type:'newspaper',container:'The Test Herald',publisher:''}).warnings.join(' '),/Print newspaper page numbers missing/);
});
test('clinical entries keep retrieval evidence even without a URL and never italicise entry titles',()=>{
  const r=formatSource({...base,type:'uptodate',retrieved:'2025-05-14',publisher:''});assert.equal(r.reference,'Rivera, J. A. (2024). A synthetic title. UpToDate. Retrieved May 14, 2025');assert.deepEqual(italics(r.referenceHtml),['UpToDate']);assert.match(r.warnings.join(' '),/URL missing/);
  const noAuthor=formatSource({...base,type:'mims',authors:[],retrieved:'2025-05-14',publisher:''});assert.match(noAuthor.reference,/^A synthetic title\. \(2024\)\. MIMS Online\. Retrieved May 14, 2025$/);
});
test('government/report output omits repeated corporate publisher and keeps report numbers roman',()=>{
  const r=formatSource({...base,type:'government-report',authors:[{literal:'Test Government Agency'}],date:'2024-07',publisher:'Test Government Agency',reportNumber:'No. 44',description:'Statistical report',url:'https://example.org/report'});assert.equal(r.reference,'Test Government Agency. (2024, July). A synthetic title (No. 44) [Statistical report]. https://example.org/report');assert.deepEqual(italics(r.referenceHtml),['A synthetic title']);assert.equal((r.reference.match(/Test Government Agency/g)||[]).length,1);
});
test('thesis references distinguish title, publication number, degree/institution and repository',()=>{
  const r=formatSource({...base,type:'thesis',description:'Doctoral dissertation',institution:'Test University',reportNumber:'12345',container:'Test Research Repository',publisher:'',doi:'10.1234/test'});assert.equal(r.reference,'Rivera, J. A. (2024). A synthetic title (Publication No. 12345) [Doctoral dissertation, Test University]. Test Research Repository. https://doi.org/10.1234/test');assert.deepEqual(italics(r.referenceHtml),['A synthetic title']);assert.doesNotMatch(r.warnings.join(' '),/institution need review|repository or database name missing/);
  assert.match(formatSource({...base,type:'thesis',publisher:''}).warnings.join(' '),/degree type and awarding institution need review/);
});
test('conference records use supplied contribution type/event/location and flag incomplete records',()=>{
  const r=formatSource({...base,type:'conference',date:'2024-07-03',description:'Poster presentation',container:'Test Research Conference',location:'Brisbane, Australia',publisher:'',url:'https://example.org/poster'});assert.equal(r.reference,'Rivera, J. A. (2024, July 3). A synthetic title [Poster presentation]. Test Research Conference, Brisbane, Australia. https://example.org/poster');assert.deepEqual(italics(r.referenceHtml),['A synthetic title']);assert.doesNotMatch(r.warnings.join(' '),/Source type/);
  const incomplete=formatSource({...base,type:'conference'});assert.match(incomplete.warnings.join(' '),/contribution type missing/);assert.match(incomplete.warnings.join(' '),/Conference name missing/);assert.match(incomplete.warnings.join(' '),/Conference location missing/);assert.doesNotMatch(incomplete.reference,/\[Poster presentation\]/);
});
test('reference formatting preserves HTML safety and metadata/override history without mutation',()=>{
  const source={...base,title:'Research <script>bad()</script> & practice',overrides:{reference:'Custom <entry> & literal text'},history:[{reason:'Preserve'}],attachments:[{id:'preserve'}]};const before=structuredClone(source);const r=formatSource(source);assert.equal(r.referenceHtml,'Custom &lt;entry&gt; &amp; literal text');assert.equal(r.reference,'Custom <entry> & literal text');assert.deepEqual(source,before);assert.match(r.warnings.join(' '),/Manual citation override/);
  const p={sources:[source,{...base,id:'excluded',include:false,title:'Excluded reference'}]};assert.equal(bibliography(p).entries.length,1);assert.doesNotMatch(bibliography(p).text,/Excluded reference/);
});

test('Australian legislation italicises title/year only and leaves jurisdiction/subdivision/country roman',()=>{
  const act={id:'act-review',type:'legislation',title:'Synthetic Land Rights Act',year:'1983',jurisdiction:'NSW',subdivision:'s 36AA',country:'Austl.',url:'https://example.org/act#s36AA'};
  const r=formatSource(act);assert.equal(r.reference,'Synthetic Land Rights Act 1983 (NSW) s 36AA (Austl.). https://example.org/act#s36AA');assert.deepEqual(italics(r.referenceHtml),['Synthetic Land Rights Act 1983']);assert.match(r.referenceHtml,/<\/i> \(NSW\) s 36AA \(Austl\.\)/);
  const complete=formatSource({...act,title:'Synthetic Land Rights Act 1983 No 42 (NSW)'});assert.deepEqual(italics(complete.referenceHtml),['Synthetic Land Rights Act 1983 No 42']);assert.equal((complete.reference.match(/\(NSW\)/g)||[]).length,1);
  const conflicting=formatSource({...act,title:'Synthetic Land Rights Act 1983 (Qld)'});assert.match(conflicting.warnings.join(' '),/title and jurisdiction field disagree/);assert.match(conflicting.reference,/1983 \(NSW\)/);assert.doesNotMatch(conflicting.reference,/\(Qld\)/);
});
test('bills stay roman while reported case names alone are italicised',()=>{
  const bill=formatSource({type:'bill',title:'Synthetic Services Bill',year:'2024',jurisdiction:'Qld',subdivision:'ch 2 pt 3',country:'Austl.'});assert.deepEqual(italics(bill.referenceHtml),[]);assert.equal(bill.reference,'Synthetic Services Bill 2024 (Qld) ch 2 pt 3 (Austl.).');
  const caseEntry=formatSource({type:'case',title:'Rivera v Example [No. 2]',year:'2024',volume:'175',container:'CLR',pages:'1, 5',country:'Austl.'});assert.deepEqual(italics(caseEntry.referenceHtml),['Rivera v Example [No. 2]']);assert.match(caseEntry.referenceHtml,/<\/i> \(2024\) 175 CLR 1, 5 \(Austl\.\)/);
});
test('Cochrane and drug databases italicise the source, not review or entry titles',()=>{
  const review=formatSource({...base,type:'cochrane',title:'Synthetic systematic review',doi:'10.1234/review',volume:'2024',issue:'1',pages:'CD000001'});assert.deepEqual(italics(review.referenceHtml),['Cochrane Database of Systematic Reviews']);assert.doesNotMatch(review.reference,/2024\(1\)|CD000001/);
  for(const type of ['mims','emims','emimselite','amh','bmj','statpearls']){const r=formatSource({...base,type,authors:[],retrieved:'2024-12-31',url:'https://example.org/clinical-entry',publisher:''});assert.equal(italics(r.referenceHtml).length,1);assert.doesNotMatch(r.referenceHtml,/<i>A synthetic title/);assert.match(r.reference,/Retrieved December 31, 2024, from/);}
});
test('valid full publication dates tolerate surrounding whitespace without confusing retrieval dates',()=>{
  const r=formatSource({...base,type:'webpage',date:' 2024-03-06 ',container:'Test Website',retrieved:'2025-04-01',url:'https://example.org/page'});assert.match(r.reference,/\(2024, March 6\)/);assert.doesNotMatch(r.reference,/Retrieved/);assert.doesNotMatch(r.warnings.join(' '),/Publication date could not/);
});

test('chapter with three editors uses a comma before the final ampersand',()=>{
  const result=formatSource({...base,type:'chapter',container:'A collected volume',editors:[individual('Brown','Jay'),individual('Chan','Kim'),individual('Patel','Lily')]});
  assert.match(result.reference,/In J\. Brown, K\. Chan, & L\. Patel \(Eds\.\),/);
});

test('flags likely title and subtitle capitalisation issues without changing proper names',()=>{
  for(const title of ['The Effects of Sleep on Memory','Sleep in Australia: a review','SLEEP IN YOUNG ADULTS']){
    const result=formatSource({...base,title});
    assert.match(result.warnings.join(' '),/sentence case/);
    assert.ok(result.reference.includes(title));
  }
  assert.doesNotMatch(formatSource({...base,title:'Sleep in Australia: A review of NSW data'}).warnings.join(' '),/sentence case/);
});
