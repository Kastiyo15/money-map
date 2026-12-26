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
