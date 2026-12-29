'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const word = require('../src/word.cjs');
const fixture = {
  text: 'Smith, J. (2024). A study. Example Journal, 12(3), 4–9. https://doi.org/10.0000/test\n\nLee, K. (2023). A book (2nd ed.). Press.',
  html: '<div><p>Smith, J. (2024). A study. <i>Example Journal</i>, <i>12</i>(3), 4–9. https://doi.org/10.0000/test</p><p>Lee, K. (2023). <i>A book</i> (2nd ed.). Press.</p></div>',
  font: 'Arial', size: 11, spacing: 1.5, bibliography: true
};
const decode = text => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
test('reference clipboard transport carries italics and selected paragraph formatting in HTML and RTF', () => {
  const output = word.clipboardPayload(fixture);
  assert.equal(output.text, fixture.text);
  assert.match(output.html, /<i>Example Journal<\/i>, <i>12<\/i>\(3\)/);
  assert.match(output.html, /<i>A book<\/i> \(2nd ed\.\)/);
  assert.match(output.html, /font-size:11pt/);
  assert.match(output.html, /line-height:150%/);
  assert.match(output.html, /margin:0 0 0 0.5in;text-indent:-0.5in/);
  assert.match(output.rtf, /\\li720\\fi-720\\sb0\\sa0\\sl360\\slmult1/);
  assert.match(output.rtf, /\\fs22/);
  assert.match(output.rtf, /\{\\i1\\b0 Example Journal\}/);
  assert.match(output.rtf, /\{\\i0\\b0 \(3\)/);
  assert.equal((output.rtf.match(/\\pard/g) || []).length, 2);
});
test('citation clipboard transport remains inline and escapes literal source text', () => {
  const output = word.clipboardPayload({ text: '(A book, 2024)', html: '(<i>A book</i>, 2024)' });
  assert.equal(output.html, '(<i>A book</i>, 2024)');
  assert.equal(output.rtf, undefined);
  assert.doesNotMatch(output.html, /margin|font-size|<p/);
  assert.equal(word.clipboardPayload({ text: '<literal> & text' }).html, '&lt;literal&gt; &amp; text');
  assert.doesNotMatch(word.clipboardPayload({html:'<script>bad()</script><i>Safe</i>'}).html, /bad|script/);
});
test('explicit inline typography reaches clipboard and Word without paragraph formatting', () => {
  const options = {text:'(A book, 2024)',html:'(<i>A book</i>, 2024)',font:'Arial',size:11,spacing:1.5};
  const output = word.clipboardPayload(options);
  assert.match(output.html, /font-family:'Arial';font-size:11pt/);
  assert.match(output.html, /\(<i>A book<\/i>, 2024\)/);
  assert.match(output.rtf, /\\f0 Arial/);
  assert.match(output.rtf, /\\fs22/);
  assert.doesNotMatch(output.html, /margin|line-height|text-indent|<p/);
  assert.doesNotMatch(output.rtf, /\\pard|\\li\d|\\fi-|\\sl\d/);
  const source = word._test.insertScript(options);
  assert.match(source, /set name of font object of r to "Arial"/);
  assert.match(source, /set font size of font object of r to 11/);
  assert.doesNotMatch(source, /paragraph format/);
});
test('structured runs preserve Unicode and escape RTF syntax', () => {
  const output = word.clipboardPayload({runs:[{text:'García {A} \\ 2024. '},{text:'Étude 🧪',italic:true}],bibliography:true});
  assert.match(output.rtf, /Garc\\u237\?a \\\{A\\\} \\\\/);
  assert.match(output.rtf, /\\u-10178\?\\u-8726\?/);
  assert.equal(output.text, 'García {A} \\ 2024. Étude 🧪');
});
test('Word inline insertion keeps styles bounded and preserves the current story', () => {
  const source = word._test.insertScript({text:'(A book, 2024)',html:'(<i>A book</i>, 2024)'});
  assert.match(source, /collapse range \(text object of selection\) direction collapse start/);
  assert.match(source, /set range r start \(p \+ 1\) end \(p \+ 7\)/);
  assert.match(source, /set italic of font object of partRange to true/);
  assert.match(source, /set italic of font object of partRange to false/);
  assert.doesNotMatch(source, /create range d|set font size|paragraph format/);
  assert.match(source, /select cursorRange/);
});
test('Word cursor destination is validated by position without comparing missing empty-range content', () => {
  const script = word._test.updateScript({documentId:'Scratch',hasReferences:false,selectionStart:0,selectionEnd:0,selectionText:''},{},[{text:'Reference',italic:false,bold:false}]);
  assert.match(script, /selected Word destination changed/);
  assert.doesNotMatch(script, /The selected text changed/);
});
test('DOCX export retains exact italic runs, font, spacing and hanging indents', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'refman-rich-docx-'));
  try {
    const file = path.join(temp, 'references.docx');
    await word.exportDocx(fixture, file);
    const xml = execFileSync('/usr/bin/unzip', ['-p', file, 'word/document.xml'], { encoding:'utf8' });
    const runs = [...xml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)].map(match => ({text:[...match[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(m => decode(m[1])).join(''), italic:/<w:i\s*\/>/.test(match[1]), xml:match[1]})).filter(run => run.text);
    assert.deepEqual(runs.filter(run => run.italic).map(run => run.text), ['Example Journal', '12', 'A book']);
    assert.equal(runs.some(run => run.italic && /Smith|2024|\(3\)|doi|2nd/.test(run.text)), false);
    assert.match(xml, /w:ascii="Arial"/);
    assert.match(xml, /w:sz w:val="22"/);
    for (const run of runs) {
      assert.match(run.xml, /w:ascii="Arial"/, `Font missing from ${run.text}`);
      assert.match(run.xml, /w:sz w:val="22"/, `Size missing from ${run.text}`);
    }
    assert.equal((xml.match(/w:hanging="720"/g)||[]).length, 2);
    assert.equal((xml.match(/w:line="360"/g)||[]).length, 3);
    assert.equal((xml.match(/w:after="0"/g)||[]).length, 3);
  } finally { fs.rmSync(temp, {recursive:true,force:true}); }
});
