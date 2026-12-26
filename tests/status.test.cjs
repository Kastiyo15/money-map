const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const contractCode=fs.readFileSync(path.join(__dirname,'../myspace/recovery-contract.js'),'utf8');
const NOW=Date.UTC(2026,11,26,12);
function fixture(){
 const ctx=vm.createContext({});vm.runInContext(contractCode,ctx);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 let q=Promise.resolve(),time=NOW;
 const locks={request:(name,fn)=>{const p=q.then(fn);q=p.catch(()=>{});return p;}};
 const c=ctx.MySpaceRecoveryStatus,r=c.reporter('stubs',{storage:()=>storage,locks,now:()=>time});
 return {map,storage,c,r,advance:n=>time+=n};
}
const data=()=>({sync:'synced',recovery:'available',exportRequestedAt:null,token:'SECRET',repo:'PRIVATE',amount:321.45});
test('recovery status is off by default, explicitly enabled, bounded and redacted',async()=>{
 const {map,c,r,storage}=fixture();await r.refresh(data);assert.equal(map.size,0);
 assert((await r.change(true,data)).ok);
 const raw=map.get(c.key('stubs'));assert(!/SECRET|PRIVATE|321/.test(raw));assert(c.read(storage,'stubs',NOW).ok);
 await r.change(false,data);assert.equal(map.has(c.key('stubs')),false);assert(!r.enabled());
});
test('invalid/unregistered app IDs, extra properties, unsupported payloads and future timestamps fail closed',async()=>{
 const {map,c,r,storage}=fixture();await r.change(true,data);
 const key=c.key('stubs'),v=JSON.parse(map.get(key));
 for(const invalid of [{...v,token:'secret'},{...v,contractVersion:2},{...v,appId:'money-map'},{...v,reportedAt:new Date(NOW+600000).toISOString()},{...v,sync:'arbitrary text'}]){
  map.set(key,JSON.stringify(invalid));assert(!c.read(storage,'stubs',NOW).ok);
 }
 assert(!c.read(storage,'bad id',NOW).ok);
});
test('stale reports marked, locks required, and queued disable wins',async()=>{
 const {c,r,map,storage,advance}=fixture();await r.change(true,()=>({...data(),sync:'pending'}));
 assert(c.read(storage,'stubs',NOW+600000).stale);
 await Promise.all([r.refresh(data),r.change(false,data)]);assert(!map.has(c.key('stubs')));
 const noLocks=c.reporter('money-map',{storage:()=>storage,locks:null,now:()=>NOW});assert(!(await noLocks.change(true,data)).ok);
 advance(1000);
});
