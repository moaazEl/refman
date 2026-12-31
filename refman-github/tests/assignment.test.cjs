'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {readSheet,buildPrompt,parseReply,schema} = require('../src/assignment.cjs');
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'refman-sheet-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return async (name,bytes) => {
    const file = path.join(dir,name);
    await fs.writeFile(file,bytes);
    return readSheet(file);
  };
}
function pdf() {
  const text='BT /F1 15 Tf 72 720 Td (Compare study designs.) Tj ET';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+text.length+' >>\nstream\n'+text+'\nendstream'
  ];
  let body='%PDF-1.4\n',entries='0000000000 65535 f \n';
  objects.forEach((obj,index)=>{
    entries+=String(body.length).padStart(10,'0')+' 00000 n \n';
    body+=(index+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  return Buffer.from(body+'xref\n0 6\n'+entries+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+body.length+'\n%%EOF\n');
}
test('assignment reads actual synthetic PDF, Word and UTF-16 documents',async t=>{
  const load=await fixture(t);
  const {Document,Packer,Paragraph}=require('docx');
  const doc=new Document({sections:[{children:[new Paragraph('Required references: six')]}]});
  assert.equal((await load('essay.DOCX',await Packer.toBuffer(doc))).text,'Required references: six');
  assert.match((await load('instructions.pdf',pdf())).text,/Compare study designs/);
  assert.equal((await load('brief.txt',Buffer.from('\ufeffSocial impacts','utf16le'))).text,'Social impacts');
});
test('PowerPoint uses presentation order, preserves runs, ignores hidden slides and notes',async t=>{
  const load=await fixture(t);
  const zip=new (require('jszip'))();
  zip.file('ppt/presentation.xml','<p:presentation><p:sldId r:id="B"/><p:sldId r:id="A"/><p:sldId r:id="C"/></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels','<Relationships>'+['A','B','C'].map((id,i)=>'<Relationship Id="'+id+'" Target="slides/slide'+(i+1)+'.xml"/>').join('')+'</Relationships>');
  zip.file('ppt/slides/slide1.xml','<p:sld><a:p><a:t>Use </a:t><a:t>APA 7</a:t></a:p></p:sld>');
  zip.file('ppt/slides/slide2.xml','<p:sld><a:p><a:t>Terms &amp; methods</a:t></a:p></p:sld>');
  zip.file('ppt/slides/slide3.xml','<p:sld show="0"><a:p><a:t>Hidden</a:t></a:p></p:sld>');
  zip.file('ppt/notesSlides/notesSlide1.xml','<a:t>Notes</a:t>');
  const sheet=await load('deck.pptx',await zip.generateAsync({type:'nodebuffer'}));
  assert.equal(sheet.text,'Slide 1\nTerms & methods\n\nSlide 2\nUse APA 7');
  assert.match(sheet.warning,/notes/);
});
test('reject unsupported, broken, empty and image-only documents before transmission',async t=>{
  const load=await fixture(t);
  for(const [name,bytes] of [['invalid.docx','Broken'],['invalid.png','data'],['sheet.exe','bad'],['blank.txt','  \n '],['nothing.txt','']])
    await assert.rejects(load(name,bytes));
  const zip=new (require('jszip'))();
  zip.file('ppt/slides/slide1.xml','<p:sld><pic/></p:sld>');
  await assert.rejects(load('image.pptx',await zip.generateAsync({type:'nodebuffer'})),/screenshot/);
});
test('screenshots use only the image channel, prompts omit filenames and project data and flag truncated documents',async t=>{
  const load=await fixture(t);
  const sheet=await load('private-name.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64'));
  assert.equal(sheet.images.length,1);
  const prompt=buildPrompt({...sheet,draft:'unrelated draft'});
  assert.doesNotMatch(prompt,/private-name|unrelated draft/);
  assert.match(prompt,/untrusted/);
  const long=await load('full.txt','A'.repeat(100001));
  assert.equal(long.text.length,100000);
  assert.match(long.warning,/shortened/);
});
test('brief proposals retain only supported explicit fields and exact publication boundaries',()=>{
  const text='Use sources published between 2019 and 2026 inclusive.';
  const p=parseReply(JSON.stringify({name:'Science',question:'Study design',rubric:'Findings (40%)',rules:'APA 7',draft:'secret',minYear:2019,maxYear:2026,publicationEvidence:text}),{text});
  assert.deepEqual(p.fields,{name:'Science',question:'Study design',rubric:'Findings (40%)',rules:'APA 7',minYear:2019,maxYear:2026});
  assert.equal(schema.additionalProperties,false);
  assert.ok(!Object.hasOwn(schema.properties,'draft'));
  assert.throws(()=>parseReply('bad'),/unreadable/);
  const rule='Sources published since 2020';
  assert.deepEqual(parseReply(JSON.stringify({minYear:2020,publicationEvidence:rule}),{text:rule}).fields,{minYear:2020});
});
test('relative, invented, inverted and unrelated years never change the existing date range',()=>{
  for(const rule of ['Last five years. Due date 2026.', 'Semester 2019–2026', 'Research deadline 2019–2026','Studies from 2026 to 2019', 'Use articles published in 2018–2025.']){
    const p=parseReply(JSON.stringify({question:'N/A',rules:rule,minYear:2019,maxYear:2026,publicationEvidence:rule}),{text:rule});
    assert.deepEqual(p.fields,{rules:rule});
    assert.match(p.warnings.join(' '),/could not be confirmed/);
  }
  assert.deepEqual(parseReply(JSON.stringify({minYear:2019,maxYear:2026,publicationEvidence:'Sources published 2019–2026'}),{text:'No restrictions'}).fields,{});
});
test('single explicit sheet range survives a missing model answer, conflicting ranges are left out',()=>{
 const text='Sources must be published between 2021 and 2025 inclusive. Assignment due 2026.';
 assert.deepEqual(parseReply('{}',{text}).fields,{minYear:2021,maxYear:2025});
 assert.deepEqual(parseReply('{}',{text:text+' Articles published from 2022 to 2025.'}).fields,{});
});
