const test = require('node:test');
const assert = require('node:assert/strict');
const { formatSource, combinedRich } = require('../src/citations.cjs');
test('manual emphasis is explicit, safe to paste, and consistent across single and combined copies', () => {
  const s = {id:'a',include:true,title:'Example',year:'2024',overrides:{
    reference:'*Title* (2024). & <Press>.', parenthetical:'(*Title*, 2024)'}};
  assert.equal(formatSource(s).parenthetical, '(*Title*, 2024)');
  s.overrideItalics = true;
  assert.equal(formatSource(s).referenceHtml, '<i>Title</i> (2024). &amp; &lt;Press&gt;.');
  assert.deepEqual(combinedRich(['a'],{sources:[s]}), {text:'(Title, 2024)',html:'(<i>Title</i>, 2024)'});
});
