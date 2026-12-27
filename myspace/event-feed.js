import {FEED_KEY,FEED_DAYS,makeEventFeed,readEventFeed} from './event-feed-contract.js';
export const PAYMENT_FEED_PREF='myspace.app.money-map.event-feed.v1';
// Only explicitly dated, valid expense/subscription payments. One marker per
// calendar day, no row identifiers, count, payee, amount, balance or category.
export function paymentDates(MP,saved,today){
  if(!saved||saved.sample!==false)return null;
  const dates=MP.upcoming(saved,today,FEED_DAYS-1).filter(x=>
    x.pence>0&&(x.kind==='subs'||x.kind==='expenses'&&MP.groupOf(x.item)!=='Savings')).map(x=>x.date);
  return [...new Set(dates)].sort();
}
export function createPaymentPublisher({storage=()=>globalThis.localStorage,locks=globalThis.navigator?.locks,hosted=true,clock=()=>Date.now(),today,readDates,onStatus=()=>{}}={}){
  const get=()=>typeof storage==='function'?storage():storage,supported=!!hosted&&!!locks?.request;
  const enabled=()=>{try{return get().getItem(PAYMENT_FEED_PREF)==='yes';}catch{return false;}};
  const remove=s=>{s.removeItem(FEED_KEY);};
  const fail=reason=>({ok:false,reason});
  function run(operation,allowWithoutLock=false){
    const safe=()=>{try{return operation(get());}catch{return fail('storage-unavailable');}};
    if(supported)return Promise.resolve().then(()=>locks.request('myspace-event-feed-v1-money-map',{mode:'exclusive'},safe)).catch(()=>fail('coordination-unavailable'));
    return Promise.resolve(allowWithoutLock&&hosted?safe():fail('coordination-unavailable'));
  }
  function publish(s){
    if(!enabled()){remove(s);return {ok:true,reason:'disabled'};}
    try{
      const date=today(),dates=readDates(date);
      if(dates===null){remove(s);return {ok:true,reason:'no-data'};}
      const now=clock(),value=makeEventFeed(dates,date,now),prior=readEventFeed(s,now);
      if(prior.ok){
        const old=prior.value,age=now-Date.parse(old.updatedAt);
        if(age< -1000){remove(s);return fail('clock-changed');}
        if(age<300000&&old.coverageStart===value.coverageStart&&JSON.stringify(old.dates)===JSON.stringify(value.dates))return {ok:true,reason:'published'};
        if(age<=0){const stamp=Date.parse(old.updatedAt)+1;value.updatedAt=new Date(stamp).toISOString();value.expiresAt=new Date(stamp+Date.parse(value.expiresAt)-now).toISOString();}
      }
      s.setItem(FEED_KEY,JSON.stringify(value));return {ok:true,reason:'published'};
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
      if(!value){remove(s);s.removeItem(PAYMENT_FEED_PREF);return {ok:true,reason:'disabled'};}
      s.setItem(PAYMENT_FEED_PREF,'yes');return publish(s);
    },!value);
    return notify(result);
  }
  return {supported,enabled,refresh,change};
}
