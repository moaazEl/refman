'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {formatSource,bibliography,combined,combinedRich}=require('../src/citations.cjs');
const person=(family,given='Alex')=>({family,given});
const book=(id,title,year='2020',authors=[person('Jones')])=>({id,title,year,authors,type:'book',publisher:'Synthetic Press',include:true});
const project=(...sources)=>({sources});

// Independently checked against Griffith APA7 author, multiple-work and no-author
// examples, plus official APA 8.20 for first-author surname ambiguity:
// https://www.griffith.edu.au/library/study/referencing/apa-7
// https://apastyle.apa.org/style-grammar-guidelines/citations/basic-principles/citing-authors-same-surname
test('one/two/three authors retain narrative/parenthetical punctuation and roman et al.',()=>{
  const one=formatSource(book('one','One'));assert.equal(one.parenthetical,'(Jones, 2020)');assert.equal(one.narrative,'Jones (2020)');
  const two=formatSource(book('two','Two','2020',[person('Jones'),person('Brown')]));assert.equal(two.parenthetical,'(Jones & Brown, 2020)');assert.equal(two.narrative,'Jones and Brown (2020)');assert.equal(two.parentheticalHtml,'(Jones &amp; Brown, 2020)');
  const three=formatSource(book('three','Three','2020',[person('Jones'),person('Brown'),person('Carter')]));assert.equal(three.firstParenthetical,'(Jones et al., 2020)');assert.equal(three.narrativeHtml,'Jones et al. (2020)');
});
test('only different first-author initials trigger initials, across publication years',()=>{
  const a=book('a','One','2020',[person('Smith','Ada'),person('Brown','Mary')]);
  const b=book('b','Two','2024',[person('Smith','Morgan'),person('Brown','Thomas')]);
  const p=project(a,b);assert.equal(formatSource(a,p).parenthetical,'(A. Smith & Brown, 2020)');assert.equal(formatSource(b,p).narrative,'M. Smith and Brown (2024)');
});
test('identical first initials and a shared surname within one work do not add redundant initials',()=>{
  const a=book('a','One','2020',[person('Smith','Jane')]),b=book('b','Two','2021',[person('Smith','John')]);
  assert.equal(formatSource(a,project(a,b)).parenthetical,'(Smith, 2020)');
  assert.match(formatSource(a,project(a,b)).warnings.join(' '),/surname and initials/);
  const family=book('f','Family','2020',[person('Chen','Anna'),person('Chen','Ben')]);assert.equal(formatSource(family,project(family)).parenthetical,'(Chen & Chen, 2020)');
});
test('et-al collisions expand enough authors without abbreviating just one remaining author',()=>{
  const a=book('a','One','2020',[person('Carter'),person('Brown'),person('Murphy'),person('Harris'),person('Green')]);
  const b=book('b','Two','2020',[person('Carter'),person('Brown'),person('Lopez'),person('Fox'),person('Patel')]);
  assert.equal(formatSource(a,project(a,b)).parenthetical,'(Carter, Brown, Murphy, et al., 2020)');
  const c=book('c','Three','2021',[person('Reed'),person('Lane'),person('Young')]),d=book('d','Four','2021',[person('Reed'),person('Lane'),person('West')]);
  assert.equal(formatSource(c,project(c,d)).narrative,'Reed, Lane, and Young (2021)');
});
test('same-author years sort no-date first, dated works chronologically, and in-press last',()=>{
  const nd=book('nd','Undated',''),early=book('early','Early','2019'),late=book('late','Later','2024'),press=book('press','Future','in press');
  const p=project(late,press,early,nd);assert.deepEqual(bibliography(p).entries.map(e=>e.id),['nd','early','late','press']);assert.equal(combined(['late','press','nd','early'],p),'(Jones, n.d., 2019, 2024, in press)');
});
test('same-author same-year suffix order matches references and ignores leading title articles',()=>{
  const zebra=book('z','The Zebra'),apple=book('a','An Apple'),p=project(zebra,apple);
  assert.equal(formatSource(apple,p).parenthetical,'(Jones, 2020a)');assert.match(bibliography(p).entries[0].reference,/2020a/);assert.equal(combined(['z','a'],p),'(Jones, 2020a, 2020b)');
  apple.year='';zebra.year='';assert.equal(combined(['z','a'],p),'(Jones, n.d.-a, n.d.-b)');
});
test('published initial forms and full given names share reference identity; all dotted initials survive',()=>{
  const a=book('a','Apple','2020',[person('Jones','Alex James')]),z=book('z','Zebra','2020',[person('Jones','A.J.')]),p=project(z,a);
  assert.match(formatSource(z,p).reference,/Jones, A\. J\. \(2020b\)/);assert.equal(combined(['z','a'],p),'(Jones, 2020a, 2020b)');
});
test('corporate grouped citations use the actual subsequent abbreviation and retain first-use rich forms',()=>{
  const a={...book('a','One','2020',[{literal:'Research & Planning Group'}]),abbreviation:'RPG'},b={...book('b','Two','2023',a.authors),abbreviation:'RPG'},p=project(a,b);
  assert.equal(formatSource(a,p).firstParentheticalHtml,'(Research &amp; Planning Group [RPG], 2020)');assert.equal(formatSource(a,p).firstNarrativeHtml,'Research &amp; Planning Group (RPG, 2020)');assert.deepEqual(combinedRich(['a','b'],p),{text:'(RPG, 2020, 2023)',html:'(RPG, 2020, 2023)'});
});
test('no-author standalone title is italic in rich citations; article/clinical titles stay quoted and roman',()=>{
  const a=book('a','The effects of GPT on memory','2020',[]);const r=formatSource(a);assert.equal(r.parenthetical,'(The Effects of GPT on Memory, 2020)');assert.equal(r.parentheticalHtml,'(<i>The Effects of GPT on Memory</i>, 2020)');assert.equal(r.firstNarrativeHtml,'<i>The Effects of GPT on Memory</i> (2020)');
  const clinical={...a,id:'c',type:'uptodate',title:'Amiloride: Drug information'};assert.equal(formatSource(clinical).parentheticalHtml,'(“Amiloride: Drug Information”, 2020)');
});
test('unchecked combined readings disambiguate mutually without mutating bibliography inclusion',()=>{
  const a={...book('a','Apple'),include:false},z={...book('z','Zebra'),include:false},p=project(z,a),before=structuredClone(p);
  assert.equal(combined(['z','a','a'],p),'(Jones, 2020a, 2020b)');assert.equal(bibliography(p).entries.length,0);assert.deepEqual(p,before);
});
test('distinct no-author titles are never collapsed merely because leading articles sort alike',()=>{
  const a=book('a','An Apple','2020',[]),b=book('b','The Apple','2020',[]),p=project(a,b);
  assert.equal(combined(['a','b'],p),'(An Apple, 2020; The Apple, 2020)');assert.doesNotMatch(formatSource(a,p).parenthetical,/2020a/);
});
test('bibliography and combined order agree for sole authors, coauthors, and title-led records',()=>{
  const solo=book('solo','Solo','2025',[person('Smith')]),brown=book('brown','With Brown','2010',[person('Smith'),person('Brown')]),young=book('young','With Young','2001',[person('Smith'),person('Young')]),title=book('title','An Apple','2020',[]),p=project(young,solo,brown,title);
  assert.deepEqual(bibliography(p).entries.map(e=>e.id),['title','solo','brown','young']);assert.equal(combined(p.sources.map(s=>s.id),p),'(An Apple, 2020; Smith, 2025; Smith & Brown, 2010; Smith & Young, 2001)');
});
test('legal rich forms italicise Act names/case names while jurisdictions, locators and bills remain roman',()=>{
  const act={id:'act',type:'legislation',title:'Example Act 2020 (Qld)',year:'2020',jurisdiction:'Qld',subdivision:'s 4'};
  assert.equal(formatSource(act).parentheticalHtml,'(<i>Example Act 2020</i> (Qld), s 4)');
  assert.equal(formatSource({...act,type:'bill',title:'Example Bill'}).narrativeHtml,'s 4 of the Example Bill 2020 (Qld)');
  const c={id:'case',type:'case',title:'Example v State',year:'2020',subdivision:'para. 7'};assert.equal(formatSource(c).parentheticalHtml,'(<i>Example v State</i>, 2020, para. 7)');
});
test('rich combined output preserves safe overrides and emphasis without leaking tracking numbers',()=>{
  const a=book('a','Book & text','2020',[]),custom={...book('custom','Custom'),number:4242,overrides:{parenthetical:'(Checked <literal>, 2020)'}},p=project(custom,a);const result=combinedRich(['custom','a'],p);
  assert.equal(result.text,'(Book & Text, 2020; Checked <literal>, 2020)');assert.equal(result.html,'(<i>Book &amp; Text</i>, 2020; Checked &lt;literal&gt;, 2020)');assert.doesNotMatch(result.html,/4242|<literal>/);
});

test('combined selections refresh an existing index without changing the saved list',()=>{
  const {indexedProject}=require('../src/citations.cjs');
  const context=indexedProject(project(book('a','Alpha'),{...book('b','Bravo'),include:false}));
  assert.equal(combined(['a','b'],context),'(Jones, 2020a, 2020b)');
  assert.deepEqual(bibliography(context).entries.map(e=>e.parenthetical),['(Jones, 2020)']);
});
