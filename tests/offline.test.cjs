const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),scope='https://example.test/money-map/',code=fs.readFileSync(path.join(root,'sw.js'),'utf8');
function fixture(){
 const handlers={},added=[],deleted=[],prefix='myspace-app:money-map:'+scope+':';
 const cache={addAll:async reqs=>added.push(...reqs.map(r=>r.url)),match:async url=>({url,cached:true})};
 vm.runInNewContext(code,{URL,Request,Set,self:{registration:{scope},addEventListener:(k,f)=>handlers[k]=f,clients:{claim:async()=>{}}},caches:{open:async()=>cache,keys:async()=>[prefix+'old','myspace-v14','stubs-v1','myspace-app:money-map:https://example.test/other/:old'],delete:async k=>deleted.push(k)},fetch:async r=>r});
 const life=async k=>{let p;handlers[k]({waitUntil:v=>p=v});await p;};
 const request=(url,opts)=>{let p;handlers.fetch({request:new Request(url,opts),respondWith:v=>p=v});return p;};
 return {added,deleted,prefix,life,request};
}
test('complete public offline shell and scoped cleanup',async()=>{
 const f=fixture();await f.life('install');for(const name of ['index.html','app.json','manifest.webmanifest','js/core.js','js/app.js','js/myspace.js','css/app.css'])assert(f.added.includes(scope+name));for(const url of f.added)assert(fs.existsSync(path.join(root,new URL(url).pathname.slice('/money-map/'.length))));
 await f.life('activate');assert.deepEqual(f.deleted,[f.prefix+'old']);
});
test('only exact public assets, never financial files, credentials or sibling apps',async()=>{
 const f=fixture();assert.equal((await f.request(scope)).url,scope+'index.html');assert.equal(await f.request(scope+'money-data.v2.enc.json'),undefined);assert.equal(f.request('https://example.test/stubs/index.html'),undefined);assert.equal(f.request('https://api.github.com/repos/test/data/contents',{headers:{Authorization:'Bearer TEST'}}),undefined);assert.equal(f.request(scope+'index.html?private=1'),undefined);
});
test('hosted CSP requires same-origin scripts; local fallback remains self-contained',()=>{
 const h=fs.readFileSync(path.join(root,'index.html'),'utf8'),local=fs.readFileSync(path.join(root,'money-map-local.html'),'utf8');
 assert(h.includes("script-src 'self'"));assert(!/<script>/.test(h));assert(!/<script src=/.test(local));assert(local.includes('var MP = (function'));assert(!local.includes('src="./js/'));
});
