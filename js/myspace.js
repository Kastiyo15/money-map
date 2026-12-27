// Recovery status v1: strictly metadata-only, no private record access, no free-text fields.
(function(root){
'use strict';
const STATES=['local','pending','syncing','synced','offline','attention','unknown'];
const RECOVERY=['available','none','unknown','error'];
const idOk=id=>typeof id==='string'&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)&&id.length<=48;
const key=id=>'myspace.shared.recovery.v1.'+id;
const pref=id=>'myspace.app.'+id+'.recovery-sharing.v1';
const dateOk=(s,now)=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s&&Date.parse(s)<=now+300000;
function valid(v,id,now=Date.now()){
 if(!v||typeof v!=='object'||Array.isArray(v)||!idOk(id)||Object.keys(v).sort().join(',')!=='appId,contractVersion,exportRequestedAt,recovery,reportedAt,sync'||v.appId!==id||v.contractVersion!==1||!STATES.includes(v.sync)||!RECOVERY.includes(v.recovery)||!dateOk(v.reportedAt,now))return false;
 return v.exportRequestedAt===null||dateOk(v.exportRequestedAt,now)&&Date.parse(v.exportRequestedAt)<=Date.parse(v.reportedAt);
}
function read(storage,id,now=Date.now()){
 if(!idOk(id))return {ok:false,reason:'invalid'};
 try{const raw=storage.getItem(key(id));if(raw===null)return {ok:false,reason:'missing'};
 if(raw.length>1024)return {ok:false,reason:'invalid'};const v=JSON.parse(raw);if(!valid(v,id,now))return {ok:false,reason:'invalid'};
 const age=now-Date.parse(v.reportedAt);return {ok:true,value:v,stale:age>(['syncing','pending'].includes(v.sync)?300000:86400000)};
 }catch{return {ok:false,reason:'unavailable'};}
}
function reporter(id,{storage=()=>root.localStorage,locks=root.navigator?.locks,now=()=>Date.now()}={}){
 if(!idOk(id))throw Error('Invalid app ID');
 const supported=!!locks?.request,enabled=()=>{try{return storage().getItem(pref(id))==='yes';}catch{return false;}};
 const run=fn=>supported?locks.request('myspace-recovery-v1-'+id,fn).catch(()=>({ok:false})):Promise.resolve({ok:false});
 function write(data){
  const s=storage();
  if(!enabled()){if(s.getItem(key(id))!==null)s.removeItem(key(id));return {ok:true};}
  const time=now(),v={contractVersion:1,appId:id,reportedAt:new Date(time).toISOString(),sync:data.sync,recovery:data.recovery,exportRequestedAt:data.exportRequestedAt??null};
  if(!valid(v,id,time))return {ok:false};
  const old=read(s,id,time);
  if(old.ok){
   if(Date.parse(old.value.reportedAt)>time)return {ok:false};
   if(old.value.sync===v.sync&&old.value.recovery===v.recovery&&old.value.exportRequestedAt===v.exportRequestedAt&&time-Date.parse(old.value.reportedAt)<60000)return {ok:true};
  }
  s.setItem(key(id),JSON.stringify(v));return {ok:true};
 }
 const refresh=get=>run(()=>{try{return write(get());}catch{return {ok:false};}});
 async function change(value,get){
  if(value&&!supported)return {ok:false};
  const op=()=>{try{const s=storage();if(!value){s.removeItem(pref(id));s.removeItem(key(id));return {ok:true};}s.setItem(pref(id),'yes');return write(get());}catch{return {ok:false};}};
  return supported?run(op):op();
 }
 return {supported,enabled,refresh,change};
}
root.MySpaceRecoveryStatus=Object.freeze({key,pref,valid,read,reporter});
})(globalThis);

// Generated pinned MySpace integration.
var MoneyMapMySpace=(function(){
"use strict";
// Runtime validation for the INF-1 v1 contracts. JSON schemas remain the interchange specification.
const VERSION = '1.0.0';
const CONTRACT_VERSION = 1;
const isId = v => typeof v === 'string' && v.length <= 48 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(v);
const isPlain = v => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const text = (v,n) => typeof v === 'string' && v.length > 0 && [...v].length <= n;
const bytes = v => new TextEncoder().encode(v).length;
const finite = v => typeof v === 'number' && Number.isFinite(v);
function shape(o, required, optional=[]) {
  return isPlain(o) && required.every(k => Object.hasOwn(o,k)) && Object.keys(o).every(k => required.includes(k) || optional.includes(k));
}
function dateUtc(v) {
  if(typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)) return NaN;
  const n=Date.parse(v);
  // Reject normalized impossible dates (e.g. February 30).
  return Number.isFinite(n) && new Date(n).toISOString().slice(0,19) === v.slice(0,19) ? n : NaN;
}
function parseBounded(raw,max) {
  if(typeof raw!=='string'|| bytes(raw)>max) return {ok:false,reason:'size-or-type'};
  try { return {ok:true,value:JSON.parse(raw)}; } catch { return {ok:false,reason:'invalid-json'}; }
}
function validateManifest(m) {
  if(!shape(m,['contractVersion','id','name','description','version','entry','icon','category','capabilities','widgets'],['accent'])) return false;
  const c=m.capabilities, w=m.widgets;
  return m.contractVersion===1 && isId(m.id) && text(m.name,40) && text(m.description,120)
    && typeof m.version==='string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(m.version)
    && ['./','index.html'].includes(m.entry) && isId(m.icon) && isId(m.category)
    && (!Object.hasOwn(m,'accent') || typeof m.accent==='string' && /^#[0-9a-f]{6}$/i.test(m.accent))
    && shape(c,['embedded','viewerProtocol','offline','localWidgets']) && Object.values(c).every(v=>typeof v==='boolean')
    && (!c.viewerProtocol||c.embedded) && Array.isArray(w) && w.length<=12 && w.every(isId) && new Set(w).size===w.length && c.localWidgets===(w.length>0);
}
function resolveEntry(base,manifest,expectedId) {
  if(!validateManifest(manifest)||manifest.id!==expectedId) return null;
  try {
    const b=new URL(base);
    if(!(b.protocol==='https:' || b.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(b.hostname)) || b.username||b.password||b.search||b.hash||!b.pathname.endsWith('/')) return null;
    const u=new URL(manifest.entry,b);
    return u.origin===b.origin&&u.pathname.startsWith(b.pathname)?u.href:null;
  } catch {return null;}
}
function validateViewerMessage(m) {
  const types={'myspace:init':[],'myspace:ready':[],'myspace:close':[],'myspace:widget-changed':['widgetId'],'myspace:navigate':['routeId']};
  if(!isPlain(m)||typeof m.type!=='string'||!Object.hasOwn(types,m.type)) return false;
  const extra=types[m.type];
  return shape(m,['contractVersion','type','appId','sessionId',...extra]) && m.contractVersion===1 && isId(m.appId)
    && typeof m.sessionId==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(m.sessionId)
    && extra.every(k=>isId(m[k])) && bytes(JSON.stringify(m))<=2048;
}
// Validate the transport context as well as the message. The caller owns session lifecycle.
function checkViewerEvent(event,{origin,source,appId,sessionId,receiver,widgets=[],routes=[]}) {
  if(!source || typeof origin!=='string'|| !origin || origin==='null'||origin==='*'||event.origin!==origin||event.source!==source) return false;
  const m=event.data;
  if(!validateViewerMessage(m)||m.appId!==appId||m.sessionId!==sessionId)return false;
  if(receiver==='hub') return ['myspace:ready','myspace:close'].includes(m.type)||m.type==='myspace:widget-changed'&&widgets.includes(m.widgetId);
  if(receiver==='child') return m.type==='myspace:init'||m.type==='myspace:navigate'&&routes.includes(m.routeId);
  return false;
}


function widgetKey(appId,widgetId) {
  if(!isId(appId)||!isId(widgetId))throw new TypeError('Invalid widget ID');
  return `myspace.shared.widget.v1.${appId}.${widgetId}`;
}
const stat=v=>shape(v,['label','value'])&&text(v.label,40)&&text(v.value,32);
const recent=v=>shape(v,['label','title'],['rating'])&&text(v.label,30)&&text(v.title,60)&&(!Object.hasOwn(v,'rating')||text(v.rating,8));
function validateSnapshot(v,{appId,widgetId,now=Date.now()}={}) {
  if(!shape(v,['contractVersion','appId','widgetId','updatedAt','expiresAt','privacy','content'])||v.contractVersion!==1||!isId(v.appId)||!isId(v.widgetId)||!['public-safe','private'].includes(v.privacy)||appId!==undefined&&v.appId!==appId||widgetId!==undefined&&v.widgetId!==widgetId)return false;
  const u=dateUtc(v.updatedAt),e=dateUtc(v.expiresAt),c=v.content;
  if(!Number.isFinite(u)||!Number.isFinite(e)||u>now+300000||e<=u||!shape(c,[],['headline','progress','stats','trend','recent','note'])||!Object.keys(c).length)return false;
  return Object.entries(c).every(([k,x])=>({
    headline:stat,
    progress:v=>shape(v,['label','percent'])&&text(v.label,40)&&finite(v.percent)&&v.percent>=0&&v.percent<=100,
    stats:v=>Array.isArray(v)&&v.length>=1&&v.length<=3&&v.every(stat),
    trend:v=>Array.isArray(v)&&v.length>=2&&v.length<=60&&v.every(n=>finite(n)&&Math.abs(n)<=1e12),
    recent,
    note:v=>text(v,80)
  })[k](x)) && bytes(JSON.stringify(v))<=8192;
}
function readWidget(storage,appId,widgetId,{enabled=false,allowPrivate=false,now=Date.now()}={}) {
  if(!enabled)return {ok:false,reason:'disabled'};
  try{
    const raw=storage.getItem(widgetKey(appId,widgetId));if(raw===null)return {ok:false,reason:'missing'};
    const r=parseBounded(raw,8192);
    if(!r.ok||!validateSnapshot(r.value,{appId,widgetId,now}))return {ok:false,reason:'invalid'};
    if(r.value.privacy==='private'&&!allowPrivate)return {ok:false,reason:'private-disabled'};
    return {ok:true,value:r.value,stale:dateUtc(r.value.expiresAt)<=now};
  }catch{return {ok:false,reason:'storage-unavailable'};}
}
// Producer instance is bound to declared IDs. Opt-in must be provided explicitly per write.
function createWidgetPublisher({storage,appId,widgetId}) {
  const key=widgetKey(appId,widgetId);
  function remove(){try{storage.removeItem(key);return {ok:true};}catch{return {ok:false,reason:'remove-failed'};}}
  function publish(snapshot,{enabled=false,allowPrivate=false,now=Date.now()}={}){
    if(!enabled || snapshot?.privacy==='private'&&!allowPrivate){const r=remove();return r.ok?{ok:false,reason:'disabled'}:r;}
    if(!validateSnapshot(snapshot,{appId,widgetId,now}))return {ok:false,reason:'invalid'};
    try {
      const raw=JSON.stringify(snapshot),previous=readWidget(storage,appId,widgetId,{enabled:true,allowPrivate:true,now});
      if(previous.ok){
        const old=dateUtc(previous.value.updatedAt),next=dateUtc(snapshot.updatedAt);
        if(next<old||next===old&&JSON.stringify(previous.value)!==raw)return {ok:false,reason:'older-or-conflict'};
        if(next===old)return {ok:true,unchanged:true};
      }
      storage.setItem(key,raw);return {ok:true};
    }catch(e){return {ok:false,reason:e?.name==='QuotaExceededError'?'quota':'write-failed'};}
  }
  return Object.freeze({key,publish,remove});
}



// Same-origin, device-local integration. Never give the parent access to app state.
function createMySpace({appId, widgets, readContents, dataKey, configKey, accountId}) {
  const consentKey = "myspace.app." + appId + ".widgets.v1";
  const hosted = location.protocol === "https:" || (location.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(location.hostname));
  const origin = hosted ? location.origin : null;
  const supported = hosted && !!navigator.locks?.request;
  let session = null, queued = false, status = "";
  const enabled = widgetId => { try { return localStorage.getItem(consentKey+"."+widgetId) === "yes"; } catch { return false; } };
  const anyEnabled = () => widgets.some(enabled);
  let account = accountId?.();
  const notify = widgetId => {
    if (session) window.parent.postMessage({contractVersion:1,type:"myspace:widget-changed",appId,sessionId:session,widgetId}, origin);
  };
  function paint() {
    const note = document.getElementById("myspace-widget-status");
    for(const widgetId of widgets) {
      const box = document.getElementById("myspace-widget-"+widgetId);
      if(box) { box.checked = enabled(widgetId); box.disabled = !supported && !box.checked; }
    }
    if (note) note.textContent = status || (!supported ? "Sharing requires HTTPS and a browser with Web Locks." : anyEnabled() ? "Sharing enabled on this device." : "Sharing is off.");
  }
  function refresh() {
    if (!supported || queued) return;
    queued = true;
    navigator.locks.request("myspace.widgets.v1." + appId, () => {
      queued = false;
      let contents = null;
      try {
        const consent = anyEnabled();
        if (consent) { try { contents = readContents(); } catch { contents = null; } }
        const now = Date.now();
        let failed = false;
        for (const widgetId of widgets) {
          const publisher = createWidgetPublisher({storage:localStorage,appId,widgetId});
          const content = contents?.[widgetId];
          const old = readWidget(localStorage,appId,widgetId,{enabled:true,allowPrivate:true,now});
          if (!enabled(widgetId) || !content) {
            const exists = localStorage.getItem(publisher.key) !== null;
            if (exists) { if (publisher.remove().ok) notify(widgetId); else failed = true; }
            continue;
          }
          if (old.ok && !old.stale && now-Date.parse(old.value.updatedAt)<3600000 && JSON.stringify(old.value.content)===JSON.stringify(content)) continue;
          const result = publisher.publish({contractVersion:1,appId,widgetId,updatedAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),privacy:"private",content},{enabled:true,allowPrivate:true,now});
          if (result.ok) { if (!result.unchanged) notify(widgetId); } else failed = true;
        }
        status = failed ? "Could not update every widget. Check browser storage." : consent ? contents ? "Sharing enabled on this device." : "Sharing enabled; no eligible saved data." : "Sharing is off.";
      } catch { status = "Widget storage is unavailable."; }
      paint();
    }).catch(() => { queued=false; status="Widget storage is unavailable."; paint(); });
  }
  async function change(widgetId, value) {
    if(!widgets.includes(widgetId)) return;
    if (value && !supported) { paint(); return; }
    try {
      const set = () => {
        if (value) localStorage.setItem(consentKey+"."+widgetId,"yes");
        else {
          localStorage.removeItem(consentKey+"."+widgetId);
          const p = createWidgetPublisher({storage:localStorage,appId,widgetId});
          if (!p.remove().ok) throw Error("Could not remove snapshot");
          notify(widgetId);
        }
      };
      if (supported) await navigator.locks.request("myspace.widgets.v1."+appId,set);
      else set();
      status = ""; refresh();
    } catch { status="Could not change widget sharing. Check browser storage."; }
    paint();
  }
  function accountChanged() {
    if(!accountId) return;
    const next = accountId();
    if(next===account) return;
    account=next;
    for(const id of widgets) change(id,false);
  }
  if (origin && window.parent !== window) window.addEventListener("message", event => {
    const msg = event.data;
    if (msg?.type !== "myspace:init" || !checkViewerEvent(event,{origin,source:window.parent,appId,sessionId:msg.sessionId,receiver:"child"})) return;
    session = msg.sessionId;
    document.documentElement.classList.add("myspace-embedded");
    window.parent.postMessage({contractVersion:1,type:"myspace:ready",appId,sessionId:session},origin);
    refresh();
  });
  document.addEventListener("change", e => { if(e.target.id?.startsWith("myspace-widget-")) change(e.target.id.slice("myspace-widget-".length),e.target.checked); });
  document.addEventListener("visibilitychange", () => { if(!document.hidden) refresh(); });
  window.addEventListener("focus",refresh);
  window.addEventListener("storage",e => { if(e.key===configKey) accountChanged(); if(e.key===null || e.key===dataKey || e.key?.startsWith(consentKey+".")) { paint(); refresh(); } });
  refresh();
  return {enabled, supported, refresh, paint, accountChanged};
}

// Only a coarse reminder, with no amount, exact date, name or count.
function reminderContents(upcoming) {
  return {"next-reminder":{note:upcoming.some(e=>e.kind==="expenses" || e.kind==="subs")?"A scheduled payment is due within 7 days":"No scheduled payments due within 7 days"}};
}

return {createMySpace,reminderContents};
})();

var MoneyMapEventFeed=(function(){
"use strict";
// MySpace local event feed v1. Independent from the widget and viewer contracts.
// First producer: Money Map. Only one generic marker per scheduled payment DAY;
// the payload deliberately cannot contain titles, counts, amounts or source IDs.
const FEED_PRODUCER='money-map';
const FEED_KEY='myspace.shared.events.v1.money-map';
const FEED_SOURCE_ID='feed:money-map';
const FEED_DAYS=90;
const FEED_TTL=7*86400000;
const FEED_MAX_BYTES=16384;
const fields=['contractVersion','producerAppId','updatedAt','expiresAt','coverageStart','coverageEndExclusive','dates'];
const dayMs=86400000;
const civil=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d>='1900-01-01'&&d<='2201-12-31'&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const utc=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString()===d;
function feedAddDays(date,days){
  if(!civil(date)||!Number.isSafeInteger(days))throw Error('Invalid feed date.');
  const result=new Date(Date.parse(date+'T00:00:00Z')+days*dayMs).toISOString().slice(0,10);
  if(!civil(result))throw Error('Date outside supported feed bounds.');
  return result;
}
function validEventFeed(v,now=Date.now()){
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||!fields.every(k=>Object.hasOwn(v,k))||
    v.contractVersion!==1||v.producerAppId!==FEED_PRODUCER||!utc(v.updatedAt)||!utc(v.expiresAt)||!civil(v.coverageStart)||!civil(v.coverageEndExclusive))return false;
  const updated=Date.parse(v.updatedAt),expires=Date.parse(v.expiresAt),start=Date.parse(v.coverageStart+'T00:00:00Z'),end=Date.parse(v.coverageEndExclusive+'T00:00:00Z');
  if(updated>now+300000||expires<=updated||expires-updated>FEED_TTL||end-start!==FEED_DAYS*dayMs||Math.abs(start-updated)>2*dayMs)return false;
  if(!Array.isArray(v.dates)||v.dates.length>FEED_DAYS)return false;
  return v.dates.every((d,i)=>civil(d)&&d>=v.coverageStart&&d<v.coverageEndExclusive&&(i===0||v.dates[i-1]<d));
}
function makeEventFeed(dates,coverageStart,now=Date.now()){
  if(!Array.isArray(dates)||!dates.every(civil))throw Error('Invalid payment dates.');
  const v={contractVersion:1,producerAppId:FEED_PRODUCER,updatedAt:new Date(now).toISOString(),expiresAt:new Date(now+FEED_TTL).toISOString(),
    coverageStart,coverageEndExclusive:feedAddDays(coverageStart,FEED_DAYS),dates:[...new Set(dates)].sort()};
  if(!validEventFeed(v,now))throw Error('Invalid feed coverage.');
  return v;
}
function readEventFeed(storage,now=Date.now()){
  try{
    const raw=storage.getItem(FEED_KEY);
    if(raw===null)return {ok:false,reason:'missing'};
    if(typeof raw!=='string'||raw.length>FEED_MAX_BYTES||new TextEncoder().encode(raw).length>FEED_MAX_BYTES)return {ok:false,reason:'invalid'};
    const value=JSON.parse(raw);
    if(!validEventFeed(value,now))return {ok:false,reason:'invalid'};
    if(Date.parse(value.expiresAt)<=now)return {ok:false,reason:'expired'};
    return {ok:true,value};
  }catch{return {ok:false,reason:'unavailable'};}
}

// An independently consented companion snapshot. The original dates-only
// envelope remains byte-for-byte compatible with older Calendar releases.
const FEED_DETAIL_KEY='myspace.shared.events.v1.money-map.details';
const FEED_DETAIL_MAX_BYTES=262144;
const FEED_DETAIL_MAX_ROWS=1500;
const detailFields=['contractVersion','producerAppId','feedUpdatedAt','expiresAt','currency','payments'];
const paymentFields=['date','name','pence','kind','frequency'];
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const frequencies=['weekly','fortnightly','fourweekly','monthly','quarterly','yearly'];
function validPaymentDetails(value,feed,now=Date.now()){
  if(!validEventFeed(feed,now)||Date.parse(feed.expiresAt)<=now||!exact(value,detailFields)||value.contractVersion!==1||
    value.producerAppId!==FEED_PRODUCER||value.feedUpdatedAt!==feed.updatedAt||value.expiresAt!==feed.expiresAt||
    !['GBP','EUR','USD'].includes(value.currency)||!Array.isArray(value.payments)||value.payments.length>FEED_DETAIL_MAX_ROWS)return false;
  const expected=new Set(feed.dates),seen=new Set();
  for(const p of value.payments){
    if(!exact(p,paymentFields)||!expected.has(p.date)||typeof p.name!=='string'||!p.name.trim()||[...p.name].length>120||
      !Number.isSafeInteger(p.pence)||p.pence<=0||p.pence>1000000000||!['expense','subscription'].includes(p.kind)||!frequencies.includes(p.frequency))return false;
    seen.add(p.date);
  }
  return seen.size===expected.size;
}
function makePaymentDetails(feed,currency,payments,now=Date.now()){
  const value={contractVersion:1,producerAppId:FEED_PRODUCER,feedUpdatedAt:feed.updatedAt,expiresAt:feed.expiresAt,currency,payments};
  if(!validPaymentDetails(value,feed,now)||new TextEncoder().encode(JSON.stringify(value)).length>FEED_DETAIL_MAX_BYTES)throw Error('Invalid or oversized payment details.');
  return value;
}
function readPaymentDetails(storage,feed,now=Date.now()){
  try{
    const raw=storage.getItem(FEED_DETAIL_KEY);
    if(raw===null)return {ok:false,reason:'missing'};
    if(typeof raw!=='string'||raw.length>FEED_DETAIL_MAX_BYTES||new TextEncoder().encode(raw).length>FEED_DETAIL_MAX_BYTES)return {ok:false,reason:'invalid'};
    const value=JSON.parse(raw);
    return validPaymentDetails(value,feed,now)?{ok:true,value}:{ok:false,reason:'invalid'};
  }catch{return {ok:false,reason:'unavailable'};}
}


const PAYMENT_FEED_PREF='myspace.app.money-map.event-feed.v1';
const PAYMENT_DETAIL_PREF='myspace.app.money-map.event-detail.v1';
function eligible(MP,saved,today){
  if(!saved||saved.sample!==false)return null;
  return MP.upcoming(saved,today,FEED_DAYS-1).filter(x=>x.pence>0&&(x.kind==='subs'||x.kind==='expenses'&&MP.groupOf(x.item)!=='Savings'));
}
function paymentSchedule(MP,saved,today,withDetails=false){
  const rows=eligible(MP,saved,today);if(rows===null)return null;
  const dates=[...new Set(rows.map(x=>x.date))].sort();
  if(!withDetails)return {dates};
  return {dates,currency:saved.currency,payments:rows.map(x=>({date:x.date,
    name:[...String(x.item.name||'').trim()].slice(0,120).join('')||(x.kind==='subs'?'Subscription':'Expense'),
    pence:x.pence,kind:x.kind==='subs'?'subscription':'expense',frequency:x.item.freq}))};
}
function paymentDates(MP,saved,today){return paymentSchedule(MP,saved,today)?.dates??null;}
function createPaymentPublisher({storage=()=>globalThis.localStorage,locks=globalThis.navigator?.locks,hosted=true,clock=()=>Date.now(),today,readDates,readSchedule,onStatus=()=>{}}={}){
  const get=()=>typeof storage==='function'?storage():storage,supported=!!hosted&&!!locks?.request;
  const pref=key=>{try{return get().getItem(key)==='yes';}catch{return false;}};
  const enabled=()=>pref(PAYMENT_FEED_PREF),detailEnabled=()=>enabled()&&pref(PAYMENT_DETAIL_PREF);
  const removeDetails=s=>s.removeItem(FEED_DETAIL_KEY);
  const remove=s=>{removeDetails(s);s.removeItem(FEED_KEY);};
  const fail=reason=>({ok:false,reason});
  function run(operation,allowWithoutLock=false){
    const safe=()=>{try{return operation(get());}catch{return fail('storage-unavailable');}};
    if(supported)return Promise.resolve().then(()=>locks.request('myspace-event-feed-v1-money-map',{mode:'exclusive'},safe)).catch(()=>fail('coordination-unavailable'));
    return Promise.resolve(allowWithoutLock&&hosted?safe():fail('coordination-unavailable'));
  }
  function publish(s){
    if(!enabled()){remove(s);s.removeItem(PAYMENT_DETAIL_PREF);return {ok:true,reason:'disabled'};}
    try{
      const date=today(),detail=detailEnabled(),schedule=readSchedule?readSchedule(date,detail):{dates:readDates(date)},dates=schedule?.dates??null;
      if(dates===null){remove(s);return {ok:true,reason:'no-data'};}
      const now=clock(),prior=readEventFeed(s,now);let value=makeEventFeed(dates,date,now),unchanged=false;
      if(prior.ok){
        const old=prior.value,age=now-Date.parse(old.updatedAt);
        if(age< -1000){remove(s);return fail('clock-changed');}
        if(age<300000&&old.coverageStart===value.coverageStart&&JSON.stringify(old.dates)===JSON.stringify(value.dates)){value=old;unchanged=true;}
        else if(age<=0){const stamp=Date.parse(old.updatedAt)+1;value.updatedAt=new Date(stamp).toISOString();value.expiresAt=new Date(stamp+Date.parse(value.expiresAt)-now).toISOString();}
      }
      // Detail edits can occur without a change to the set of dates. Refresh the
      // companion independently, but ensure it matches the current base envelope.
      let raw=null,detailFailed=false;
      if(detail){try{raw=JSON.stringify(makePaymentDetails(value,schedule.currency,schedule.payments,now));}catch{detailFailed=true;}}
      if(!unchanged){removeDetails(s);s.setItem(FEED_KEY,JSON.stringify(value));}
      if(raw===null)removeDetails(s);
      else if(s.getItem(FEED_DETAIL_KEY)!==raw){try{s.setItem(FEED_DETAIL_KEY,raw);}catch{removeDetails(s);detailFailed=true;}}
      return {ok:true,reason:detailFailed?'detail-unavailable':'published',detail:raw!==null&&!detailFailed};
    }catch{try{remove(s);}catch{}return fail('data-unavailable');}
  }
  let pending=null,queued=false;
  function notify(result){onStatus(result);return result;}
  function refresh(){
    if(!hosted)return Promise.resolve(fail('direct-file'));
    if(pending){queued=true;return pending;}
    pending=(async()=>{let result;do{queued=false;result=await run(publish);}while(queued);return notify(result);})().finally(()=>{pending=null;});
    return pending;
  }
  async function change(value){
    const result=await run(s=>{
      if(!value){remove(s);s.removeItem(PAYMENT_DETAIL_PREF);s.removeItem(PAYMENT_FEED_PREF);return {ok:true,reason:'disabled'};}
      s.setItem(PAYMENT_FEED_PREF,'yes');return publish(s);
    },!value);
    return notify(result);
  }
  async function changeDetail(value){
    const result=await run(s=>{
      if(!value){removeDetails(s);s.removeItem(PAYMENT_DETAIL_PREF);return {ok:true,reason:'detail-disabled'};}
      if(!enabled())return fail('sharing-disabled');
      s.setItem(PAYMENT_DETAIL_PREF,'yes');return publish(s);
    },!value);
    return notify(result);
  }
  return {supported,enabled,detailEnabled,refresh,change,changeDetail};
}

return {createPaymentPublisher,paymentDates,paymentSchedule,PAYMENT_FEED_PREF,PAYMENT_DETAIL_PREF,FEED_KEY};
})();
