const test = require('node:test');
const assert = require('node:assert/strict');
const {lookupSource, parseHtml} = require('../src/intake.cjs');
const {formatSource} = require('../src/citations.cjs');

test('Crossref chapter import preserves subtitle, credited book editor and edition', async () => {
  const message = { DOI: '10.1234/example', type: 'book-chapter', title: ['Sleep'],
    subtitle: ['An overview'], author: [{family:'Lee',given:'Alex'}],
    editor:[{family:'Smith',given:'Jo'}], 'edition-number':'2',
    'container-title':['Sleep science'], publisher:'Example Press', page:'1-9',
    published:{'date-parts':[[2022]]} };
  const record = await lookupSource(message.DOI,{
    resolve:async()=>[{address:'8.8.8.8',family:4}],
    fetch:async()=>({status:200,headers:{get:()=>''},text:async()=>JSON.stringify({message})})
  });
  const entry = formatSource(record);
  assert.equal(entry.reference,'Lee, A. (2022). Sleep: An overview. In J. Smith (Ed.), Sleep science (2nd ed., pp. 1–9). Example Press. https://doi.org/10.1234/example');
  assert.match(entry.referenceHtml, /In J\. Smith \(Ed\.\), <i>Sleep science<\/i>/);
});

test('publisher citation labels use matching structured name parts and unambiguous Y/M/D', () => {
 const page = parseHtml('<meta name="citation_author" content="Ana de Sousa"><meta name="citation_publication_date" content="2022/04/09"><script type="application/ld+json">{"@type":"ScholarlyArticle","author":{"@type":"Person","familyName":"de Sousa","givenName":"Ana"}}</script>', 'https://example.org/article');
 assert.deepEqual(page.authors,[{family:'de Sousa',given:'Ana'}]);
 assert.equal(formatSource(page).parenthetical,'(de Sousa, 2022)');
});

test('legacy MIMS entry uses content update year and preserves database identity', () => {
 const page = parseHtml('<meta name="citation_date" content="2017-04-01"><script type="application/ld+json">{"@type":"MedicalWebPage","name":"Example drug","dateModified":"2023-04-01"}</script>', 'https://www.mimsonline.com.au/example');
 assert.equal(page.type,'mims');
 assert.equal(page.year,'2023');
 assert.match(formatSource(page).referenceHtml, /<i>MIMS Online<\/i>/);
});
