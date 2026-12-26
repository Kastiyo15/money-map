// Build pinned v1 modules into the original single-file app without changing its CSP.
import { readFile, writeFile } from 'node:fs/promises';
const read = file => readFile(new URL(file,import.meta.url),'utf8');
const strip = source => source.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
const sources = await Promise.all(['platform/contracts.js','widgets/widgets.js','bridge.js','money-map.js'].map(read));
const body = '/* MYSPACE GENERATED START */\nvar MoneyMapMySpace = (function(){\n"use strict";\n'+sources.map(strip).join('\n')+'\nreturn {createMySpace,reminderContents};\n})();\n/* MYSPACE GENERATED END */';
const path = new URL('../index.html',import.meta.url);
const original = await readFile(path,'utf8');
const next = original.replace(/\/\* MYSPACE GENERATED START \*\/[\s\S]*?\/\* MYSPACE GENERATED END \*\//,()=>body);
if(process.argv.includes('--check')) {if(next!==original) throw Error('Stale MySpace inline bundle');}
else await writeFile(path,next);
