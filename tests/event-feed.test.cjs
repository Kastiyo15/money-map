const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const NOW=Date.parse('2026-12-27T12:00:00.000Z'),DAY='2026-12-27';
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/core.js'),'utf8'),context);
const MP=context.MP, plain=x=>JSON.parse(JSON.stringify(x));
const fixture=()=>{const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};let queue=Promise.resolve();
 const locks={request:(name,opts,fn)=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;}};return {map,storage,locks};};
test('CAL-16 real payment engine selects only future dated expenses and subscriptions, deduplicated by date',async()=>{
 const {paymentDates}=await import('../myspace/event-feed.js');
 const item=(due,extra={})=>({due,freq:'monthly',amount:'123.45',name:'SECRET',cat:'Bills',...extra});
 const saved={sample:false,expenses:[item('2026-12-31'),item('2026-12-31'),item('2026-12-29',{end:'2026-12-29'}),item('2026-12-30',{amount:'0'}),item('2026-12-28',{cat:'Savings'}),item('2026-02-30')],subs:[item('2027-01-02',{end:'2027-01-02'})],income:[item('2026-12-27')]};
 assert.deepEqual(plain(paymentDates(MP,saved,DAY)),['2026-12-29','2026-12-31','2027-01-02','2027-01-31','2027-02-28']);
 assert.equal(paymentDates(MP,{...saved,sample:true},DAY),null);
 assert.equal(paymentDates(MP,null,DAY),null);
});
test('CAL-16 publisher explicit consent, redacted bounded snapshot, committed changes, rapid republish, expiry, revocation',async()=>{
 const {createPaymentPublisher,PAYMENT_FEED_PREF}=await import('../myspace/event-feed.js');
 const {FEED_KEY,FEED_TTL,readEventFeed}=await import('../myspace/event-feed-contract.js');
 const f=fixture();let dates=[DAY],now=NOW,day=DAY;
 const p=createPaymentPublisher({...f,clock:()=>now,today:()=>day,readDates:()=>dates});
 await p.refresh();assert.equal(f.map.size,0);
 assert((await p.change(true)).ok);assert.equal(f.map.get(PAYMENT_FEED_PREF),'yes');
 assert.deepEqual(readEventFeed(f.storage,now).value.dates,[DAY]);assert.equal(Object.keys(JSON.parse(f.map.get(FEED_KEY))).length,7);
 const original=f.map.get(FEED_KEY);await p.refresh();assert.equal(f.map.get(FEED_KEY),original);
 dates=['2026-12-28'];await p.refresh();assert.deepEqual(readEventFeed(f.storage,now).value.dates,dates);
 dates=['2026-12-29'];await p.refresh();assert.deepEqual(readEventFeed(f.storage,now).value.dates,dates);
 assert.equal(readEventFeed(f.storage,now+FEED_TTL+10).reason,'expired');
 now+=86400000;day='2026-12-28';await p.refresh();assert.equal(readEventFeed(f.storage,now).value.coverageStart,day);
 dates=null;await p.refresh();assert(!f.map.has(FEED_KEY));
 dates=[day];await Promise.all([p.refresh(),p.change(false)]);assert.equal(f.map.size,0);
 const unsupported=createPaymentPublisher({...f,locks:null,today:()=>day,readDates:()=>dates});
 assert(!(await unsupported.change(true)).ok);assert.equal(f.map.size,0);
});

test('CAL-16 add-on detail consent is independent, uses real committed schedule, updates same dates and revokes',async()=>{
 const {createPaymentPublisher,paymentSchedule,PAYMENT_DETAIL_PREF,PAYMENT_FEED_PREF}=await import('../myspace/event-feed.js');
 const {FEED_KEY,FEED_DETAIL_KEY,readEventFeed,readPaymentDetails,FEED_TTL}=await import('../myspace/event-feed-contract.js');
 const f=fixture();let now=NOW,saved={sample:false,currency:'GBP',expenses:[{name:'Synthetic expense',due:DAY,amount:'12.34',freq:'monthly',cat:'Bills',id:'private-id',account:'private-account'}],income:[],subs:[{name:'Synthetic sub',due:DAY,amount:'5.00',freq:'monthly'}]};
 const p=createPaymentPublisher({...f,clock:()=>now,today:()=>DAY,readSchedule:(day,detail)=>paymentSchedule(MP,saved,day,detail)});
 assert(!(await p.changeDetail(true)).ok);
 await p.change(true);assert(!f.map.has(FEED_DETAIL_KEY));assert(!f.map.has(PAYMENT_DETAIL_PREF));
 assert((await p.changeDetail(true)).ok);const base=readEventFeed(f.storage,now).value;
 let r=readPaymentDetails(f.storage,base,now);assert(r.ok);assert.equal(r.value.payments.filter(x=>x.date===DAY).length,2);
 assert(!f.map.get(FEED_KEY).includes('Synthetic'));assert(!f.map.get(FEED_DETAIL_KEY).includes('private-'));
 const old=f.map.get(FEED_KEY);saved.expenses[0].name='Changed name';saved.expenses[0].amount='19.99';await p.refresh();
 assert.equal(f.map.get(FEED_KEY),old);r=readPaymentDetails(f.storage,base,now);assert.equal(r.value.payments.find(x=>x.kind==='expense').name,'Changed name');
 assert.equal(r.value.payments.find(x=>x.kind==='expense').pence,1999);
 assert(!readPaymentDetails(f.storage,base,now+FEED_TTL).ok);
 await p.changeDetail(false);assert(!f.map.has(FEED_DETAIL_KEY));assert(f.map.has(FEED_KEY));
 await p.changeDetail(true);saved.sample=true;await p.refresh();assert(!f.map.has(FEED_KEY));assert(!f.map.has(FEED_DETAIL_KEY));
 saved.sample=false;await Promise.all([p.refresh(),p.change(false)]);assert(!f.map.has(FEED_KEY));assert(!f.map.has(FEED_DETAIL_KEY));assert(!f.map.has(PAYMENT_DETAIL_PREF));assert(!f.map.has(PAYMENT_FEED_PREF));
 await p.change(true);assert(!f.map.has(FEED_DETAIL_KEY));
});

test('CAL-16 invalid or oversized companion details fail closed without hiding the dates-only feed',async()=>{
 const {createPaymentPublisher}=await import('../myspace/event-feed.js');
 const {FEED_KEY,FEED_DETAIL_KEY}=await import('../myspace/event-feed-contract.js');
 const f=fixture(),p=createPaymentPublisher({...f,clock:()=>NOW,today:()=>DAY,readSchedule:()=>({dates:[DAY],currency:'GBP',payments:Array.from({length:1501},()=>({date:DAY,name:'Synthetic',pence:1,kind:'expense',frequency:'monthly'}))})});
 await p.change(true);const r=await p.changeDetail(true);assert.equal(r.reason,'detail-unavailable');assert(f.map.has(FEED_KEY));assert(!f.map.has(FEED_DETAIL_KEY));
});
