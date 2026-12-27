import {FEED_KEY,FEED_DETAIL_KEY,FEED_DAYS,makeEventFeed,readEventFeed,makePaymentDetails} from './event-feed-contract.js';
export const PAYMENT_FEED_PREF='myspace.app.money-map.event-feed.v1';
export const PAYMENT_DETAIL_PREF='myspace.app.money-map.event-detail.v1';
function eligible(MP,saved,today){
  if(!saved||saved.sample!==false)return null;
  return MP.upcoming(saved,today,FEED_DAYS-1).filter(x=>x.pence>0&&(x.kind==='subs'||x.kind==='expenses'&&MP.groupOf(x.item)!=='Savings'));
}
export function paymentSchedule(MP,saved,today,withDetails=false){
  const rows=eligible(MP,saved,today);if(rows===null)return null;
  const dates=[...new Set(rows.map(x=>x.date))].sort();
  if(!withDetails)return {dates};
  return {dates,currency:saved.currency,payments:rows.map(x=>({date:x.date,
    name:[...String(x.item.name||'').trim()].slice(0,120).join('')||(x.kind==='subs'?'Subscription':'Expense'),
    pence:x.pence,kind:x.kind==='subs'?'subscription':'expense',frequency:x.item.freq}))};
}
export function paymentDates(MP,saved,today){return paymentSchedule(MP,saved,today)?.dates??null;}
export function createPaymentPublisher({storage=()=>globalThis.localStorage,locks=globalThis.navigator?.locks,hosted=true,clock=()=>Date.now(),today,readDates,readSchedule,onStatus=()=>{}}={}){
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
