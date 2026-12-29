'use strict';
// Explicit Mac-only integration check. Run with Electron in an approved GUI
// execution context. Never run on a user document: this creates and closes its
// own unsaved scratch. Clipboard snapshots stay in native process memory.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), vm = require('node:vm');
const { createRequire } = require('node:module');
const { spawn, execFileSync } = require('node:child_process');
if (!process.versions.electron) throw new Error('Run this explicit integration check with Electron, not node.');
const { app, clipboard } = require('electron');
const word = require('../src/word.cjs');
const citations = require('../src/citations.cjs');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'refman-word-paste-'));
app.setPath('userData', path.join(temporary, 'profile'));
const literal = word._test.literal, SEP = '\u001e';
const apple = source => execFileSync('/usr/bin/osascript', ['-'], { input:source, encoding:'utf8', timeout:45000 }).replace(/\n$/, '');
const guardCode = `ObjC.import('AppKit');
var pb = $.NSPasteboard.generalPasteboard;
var saved = $.NSMutableArray.alloc.init;
var original = pb.pasteboardItems;
for (var i=0; i<original.count; i++) {
  var source=original.objectAtIndex(i), item=$.NSPasteboardItem.alloc.init;
  var types=source.types;
  for (var j=0; j<types.count; j++) { var type=types.objectAtIndex(j); var data=source.dataForType(type); if (data && !data.isNil()) item.setDataForType(data,type); }
  saved.addObject(item);
}
function emit(text) { $.NSFileHandle.fileHandleWithStandardOutput.writeData($(text+'\\n').dataUsingEncoding($.NSUTF8StringEncoding)); }
emit('READY');
$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
pb.clearContents;
if(saved.count && !pb.writeObjects(saved)) throw Error('Clipboard restore failed');
emit('RESTORED');`;
async function protectClipboard() {
  const file = path.join(temporary, 'clipboard-guard.js'); fs.writeFileSync(file, guardCode);
  const process = spawn('/usr/bin/osascript', ['-l', 'JavaScript', file], {stdio:['pipe','pipe','pipe']});
  let output = '', error = '';
  process.stdout.on('data', data => output += data);
  process.stderr.on('data', data => error += data);
  const closed = new Promise((resolve,reject) => { process.on('close', code => code === 0 ? resolve() : reject(Error('Clipboard guard failed: '+error))); process.on('error', reject); });
  closed.catch(()=>{});
  await new Promise((resolve,reject) => {
    const timer = setTimeout(()=>reject(Error('Clipboard snapshot timed out')),10000);
    process.stdout.on('data',()=>{if(output.includes('READY')){clearTimeout(timer);resolve();}});
    process.on('close',()=>{clearTimeout(timer);reject(Error('Clipboard snapshot failed: '+error));});
  });
  return async () => { process.stdin.end(); await closed; assert.ok(output.includes('RESTORED'),'Clipboard restoration did not complete'); };
}
function actualCopyRoute() {
  const filename=path.resolve(__dirname,'../src/main.cjs'), nativeRequire=createRequire(filename);
  const context={require:name=>name==='electron'?{app:{whenReady:()=>new Promise(()=>{}),on:()=>{},setPath:()=>{}},clipboard}:nativeRequire(name),process:{env:{}},console,__dirname:path.dirname(filename),structuredClone};
  vm.createContext(context); vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
  return (action,payload)=>context.route(action,payload);
}
let scratch;
function scratchGuard() {return `tell application "Microsoft Word"\nset d to document ${literal(scratch)}\nif name of active document is not ${literal(scratch)} then error "The active document changed; scratch test stopped."`;}
function resetScratch() {
  apple(`${scratchGuard()}\nset content of text object of d to "After the fixture." & return\nset name of font object of text object of d to "Courier New"\nset font size of font object of text object of d to 10\nset paragraph format left indent of paragraph format of text object of d to 0\nset first line indent of paragraph format of text object of d to 0\nset line spacing rule of paragraph format of text object of d to line space multiple\nset line spacing of paragraph format of text object of d to 24\nset space before of paragraph format of text object of d to 0\nset space after of paragraph format of text object of d to 0\nset r to create range d start 0 end 0\nselect r\nend tell`);
}
function inspect(expected, italicTokens, paragraphCount = 1, typography = {font:'Arial',size:11}) {
  const result=apple(`${scratchGuard()}
set flags to ""
set typographyErrors to ""
repeat with i from 0 to ${expected.length - 1}
set r to create range d start i end (i + 1)
if (content of r) is not return then
if (name of font object of r) is not ${literal(typography.font)} or (font size of font object of r) is not ${typography.size} then set typographyErrors to typographyErrors & (i as text) & ":" & (name of font object of r) & ":" & (font size of font object of r as text) & ";"
end if
if italic of font object of r then
set flags to flags & "1"
else
set flags to flags & "0"
end if
end repeat
set layout to ""
repeat with j from 1 to ${paragraphCount}
set pf to paragraph format of paragraph j of d
set layout to layout & (paragraph format left indent of pf as text) & "," & (first line indent of pf as text) & "," & (line spacing of pf as text) & "," & (space before of pf as text) & "," & (space after of pf as text) & "," & (line spacing rule of pf as text) & ";"
end repeat
return (content of text object of d) & character id 30 & flags & character id 30 & layout & character id 30 & typographyErrors
end tell`);
  const [text,flags,layout,typographyErrors]=result.split(SEP);
  assert.equal(text.slice(0,expected.length),expected);
  assert.equal(typographyErrors,'',`Font/size differs from ${typography.font} ${typography.size}pt: ${typographyErrors}`);
  const wanted=Array(expected.length).fill('0');
  for(const token of italicTokens){const index=expected.indexOf(token);assert.notEqual(index,-1,'Fixture token missing: '+token);for(let i=index;i<index+token.length;i++)wanted[i]='1';}
  for(let i=0;i<expected.length;i++)if(expected[i]!=='\r')assert.equal(flags[i],wanted[i],`Italic mismatch at ${i} (${expected.slice(Math.max(0,i-12),i+12)})`);
  return {text,layout:layout.split(';').filter(Boolean).map(row=>row.split(',').map((value,index)=>index<5?Number(value):value))};
}
async function run() {
  let restore;
  const checks=[];
  try {
    restore=await protectClipboard();
    const route=actualCopyRoute();
    scratch=apple('tell application "Microsoft Word"\nset d to make new document\nreturn name of d\nend tell');
    const project={sources:[
      {id:'synthetic-journal',type:'article',authors:[{family:'Smith',given:'Jane'}],year:'2024',title:'A study',container:'Example Journal',volume:'12',issue:'3',pages:'4–9',doi:'10.0000/test',include:true},
      {id:'synthetic-book',type:'book',authors:[{family:'Lee',given:'Kim'}],year:'2023',title:'A book',edition:'2',publisher:'Example Press',include:true}
    ]};
    const b=citations.bibliography(project);
    resetScratch();
    await route('copy',{...b,bibliography:true,font:'Arial',size:11,spacing:1.5});
    assert.ok(clipboard.readRTF().includes('\\fi-720'));
    apple(`${scratchGuard()}\npaste object selection\nend tell`);
    const expected=word._test.richRuns(b.html,b.text).map(run=>run.text).join('');
    const pasted=inspect(expected,['A book','Example Journal','12'],2);
    console.log('Synthetic pasted paragraph settings:',JSON.stringify(pasted.layout));
    assert.deepEqual(pasted.layout.map(row=>row.slice(0,5)),[[36,-36,18,0,0],[36,-36,18,0,0]]);
    checks.push('Real copy IPC → native clipboard → Word paste: exact Arial 11pt on every reference character, italics, hanging indent, 1.5 spacing and zero added paragraph space');
    const noAuthor={id:'synthetic-no-author',type:'book',authors:[],title:'A guide to evidence',year:'2025',publisher:'Example Press',include:true};
    const formatted=citations.formatSource(noAuthor,{sources:[noAuthor]});
    assert.ok(formatted.parentheticalHtml,'Rich citation formatter must be ready before running this check.');
    const italic=word._test.richRuns(formatted.parentheticalHtml).filter(run=>run.italic).map(run=>run.text);
    assert.ok(italic.length,'Standalone no-author title must be italic');
    for (const typography of [{font:'Arial',size:11},{font:'Times New Roman',size:12}]) {
      resetScratch();await route('copy',{text:formatted.parenthetical,html:formatted.parentheticalHtml,...typography,spacing:1.5});
      apple(`${scratchGuard()}\npaste object selection\nend tell`);
      const pastedInline=inspect(formatted.parenthetical,italic,1,typography);
      assert.deepEqual(pastedInline.layout[0].slice(0,5),[0,0,24,0,0],'Inline paste must preserve surrounding paragraph layout');
      resetScratch();await route('wordInsert',{text:formatted.parenthetical,html:formatted.parentheticalHtml,...typography,spacing:1.5});
      const insertedInline=inspect(formatted.parenthetical,italic,1,typography);
      assert.deepEqual(insertedInline.layout[0].slice(0,5),[0,0,24,0,0],'Inline insertion must preserve surrounding paragraph layout');
    }
    checks.push('Inline citation copy/paste and direct insertion: Arial 11pt and Times New Roman 12pt on every character, exact title italics, surrounding paragraph layout preserved');
    resetScratch();
    const first=await word.update({...b,font:'Arial',size:11,spacing:1.5});assert.equal(first.needsConfirmation,true);
    const updated=await word.update({...b,font:'Arial',size:11,spacing:1.5,confirmed:true,expectedHash:first.expectedHash});assert.equal(updated.updated,true);
    assert.deepEqual(inspect(expected,['A book','Example Journal','12'],2).layout.map(row=>row.slice(0,5)),[[36,-36,18,0,0],[36,-36,18,0,0]]);
    checks.push('Managed Word update preserves Arial 11pt on every character, exact italic runs and paragraph formatting');
    const file=path.join(temporary,'synthetic-references.docx');
    await word.exportDocx({...b,font:'Arial',size:11,spacing:1.5},file);
    // Opening a temporary file via Apple events can leave Word blocked on
    // Grant File Access. Inspect the actual exported run data independently.
    const xml=execFileSync('/usr/bin/unzip',['-p',file,'word/document.xml'],{encoding:'utf8'});
    const runs=[...xml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)].map(m=>m[1]);
    const text=r=>r.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/)?.[1]||'';
    assert.equal(runs.map(text).join(''),'References'+expected.replaceAll('\r',''));
    for (const run of runs) {
      assert.match(run,/w:ascii="Arial"/);
      assert.match(run,/w:sz w:val="22"/);
    }
    assert.deepEqual(runs.filter(r=>/<w:i\s*\/>/.test(r)).map(text),['A book','Example Journal','12']);
    assert.equal((xml.match(/w:hanging="720"/g)||[]).length,2);
    assert.equal((xml.match(/w:line="360"/g)||[]).length,3);
    checks.push('DOCX file data: Arial 11pt throughout, exact italic runs, hanging indent and 1.5 spacing');
  } finally {
    try { if(scratch) apple(`tell application "Microsoft Word"\nclose document ${literal(scratch)} saving no\nend tell`); }
    finally { if(restore) await restore(); }
  }
  console.log(JSON.stringify({passed:true,checks,clipboardRestored:true,scratchClosedWithoutSaving:true},null,2));
}
app.whenReady().then(run).then(()=>app.quit()).catch(error=>{console.error(error.stack||error);app.exit(1);});
