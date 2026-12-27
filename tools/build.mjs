import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const check=process.argv.includes('--check');
const read=p=>readFile(p,'utf8');
async function emit(p,text){if(check){if(await read(p)!==text)throw Error(p+' is stale. Run npm run build.');}else await writeFile(p,text);}
const sections=JSON.parse(await read('src/sections.json'));
async function join(group){return (await Promise.all(sections[group].map(f=>read('src/'+group+'/'+f)))).join('');}
await emit('js/core.js','// Generated from src/core; npm run build.\nvar MP = (function () {'+await join('core')+'})();\n');
await emit('js/app.js','// Generated from src/app; npm run build.\n(function () {'+await join('app')+'})();\n');
const strip=s=>s.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
const pieces=await Promise.all(['platform/contracts.js','widgets/widgets.js','bridge.js','money-map.js'].map(f=>read('myspace/'+f)));
const eventFeed=await Promise.all(['event-feed-contract.js','event-feed.js'].map(f=>read('myspace/'+f)));
await emit('js/myspace.js',await read('myspace/recovery-contract.js')+'\n// Generated pinned MySpace integration.\nvar MoneyMapMySpace=(function(){\n"use strict";\n'+pieces.map(strip).join('\n')+'\nreturn {createMySpace,reminderContents};\n})();\n'+ '\nvar MoneyMapEventFeed=(function(){\n"use strict";\n'+eventFeed.map(strip).join('\n')+'\nreturn {createPaymentPublisher,paymentDates,paymentSchedule,PAYMENT_FEED_PREF,PAYMENT_DETAIL_PREF,FEED_KEY};\n})();\n');
const html=await read('index.html');
const files=['index.html','app.json','manifest.webmanifest','assets/icon-192.png','assets/icon-512.png','css/app.css','js/theme.js','js/core.js','js/myspace.js','js/app.js','js/selftest.js','js/offline.js'];
const hash=createHash('sha256');for(const file of files.sort())hash.update(file).update(await readFile(file));hash.update(await readFile('tools/sw-runtime.js'));
await emit('sw.js','// Generated.\nconst RELEASE='+JSON.stringify(hash.digest('hex').slice(0,20))+';\nconst FILES='+JSON.stringify(files,null,2)+';\n'+await read('tools/sw-runtime.js'));
// Maintain single-file offline/direct-file compatibility without weakening the hosted CSP.
let local=html.replace(/<link rel="manifest" href="\.\/manifest.webmanifest">\s*/,'').replace(/<script src="\.\/js\/offline.js"><\/script>/,'').replace("script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self'; manifest-src 'self';","script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;");
const css=await read("css/app.css");
local=local.replace('<link rel="stylesheet" href="./css/app.css">',()=>'<style>\n'+css+'\n</style>');

for(const file of ['theme','core','myspace','app','selftest']){
 const script=await read('js/'+file+'.js');
 if(/<\/script/i.test(script))throw Error('Unsafe script close in '+file);
 local=local.replace('<script src="./js/'+file+'.js"></script>',()=>'<script>\n'+script+'\n</script>');
}
local=local.replace('Checking offline access…','Single-file edition. No service worker.');
await emit('money-map-local.html',local);
console.log((check?'Checked ':'Built ')+'Money Map (hosted shell and single-file fallback)');
