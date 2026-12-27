// MySpace local event feed v1. Independent from the widget and viewer contracts.
// First producer: Money Map. Only one generic marker per scheduled payment DAY;
// the payload deliberately cannot contain titles, counts, amounts or source IDs.
export const FEED_PRODUCER='money-map';
export const FEED_KEY='myspace.shared.events.v1.money-map';
export const FEED_SOURCE_ID='feed:money-map';
export const FEED_DAYS=90;
export const FEED_TTL=7*86400000;
export const FEED_MAX_BYTES=16384;
const fields=['contractVersion','producerAppId','updatedAt','expiresAt','coverageStart','coverageEndExclusive','dates'];
const dayMs=86400000;
const civil=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d>='1900-01-01'&&d<='2201-12-31'&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const utc=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString()===d;
export function feedAddDays(date,days){
  if(!civil(date)||!Number.isSafeInteger(days))throw Error('Invalid feed date.');
  const result=new Date(Date.parse(date+'T00:00:00Z')+days*dayMs).toISOString().slice(0,10);
  if(!civil(result))throw Error('Date outside supported feed bounds.');
  return result;
}
export function validEventFeed(v,now=Date.now()){
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||!fields.every(k=>Object.hasOwn(v,k))||
    v.contractVersion!==1||v.producerAppId!==FEED_PRODUCER||!utc(v.updatedAt)||!utc(v.expiresAt)||!civil(v.coverageStart)||!civil(v.coverageEndExclusive))return false;
  const updated=Date.parse(v.updatedAt),expires=Date.parse(v.expiresAt),start=Date.parse(v.coverageStart+'T00:00:00Z'),end=Date.parse(v.coverageEndExclusive+'T00:00:00Z');
  if(updated>now+300000||expires<=updated||expires-updated>FEED_TTL||end-start!==FEED_DAYS*dayMs||Math.abs(start-updated)>2*dayMs)return false;
  if(!Array.isArray(v.dates)||v.dates.length>FEED_DAYS)return false;
  return v.dates.every((d,i)=>civil(d)&&d>=v.coverageStart&&d<v.coverageEndExclusive&&(i===0||v.dates[i-1]<d));
}
export function makeEventFeed(dates,coverageStart,now=Date.now()){
  if(!Array.isArray(dates)||!dates.every(civil))throw Error('Invalid payment dates.');
  const v={contractVersion:1,producerAppId:FEED_PRODUCER,updatedAt:new Date(now).toISOString(),expiresAt:new Date(now+FEED_TTL).toISOString(),
    coverageStart,coverageEndExclusive:feedAddDays(coverageStart,FEED_DAYS),dates:[...new Set(dates)].sort()};
  if(!validEventFeed(v,now))throw Error('Invalid feed coverage.');
  return v;
}
export function readEventFeed(storage,now=Date.now()){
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
