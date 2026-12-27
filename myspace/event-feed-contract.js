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

// An independently consented companion snapshot. The original dates-only
// envelope remains byte-for-byte compatible with older Calendar releases.
export const FEED_DETAIL_KEY='myspace.shared.events.v1.money-map.details';
export const FEED_DETAIL_MAX_BYTES=262144;
export const FEED_DETAIL_MAX_ROWS=1500;
const detailFields=['contractVersion','producerAppId','feedUpdatedAt','expiresAt','currency','payments'];
const paymentFields=['date','name','pence','kind','frequency'];
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const frequencies=['weekly','fortnightly','fourweekly','monthly','quarterly','yearly'];
export function validPaymentDetails(value,feed,now=Date.now()){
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
export function makePaymentDetails(feed,currency,payments,now=Date.now()){
  const value={contractVersion:1,producerAppId:FEED_PRODUCER,feedUpdatedAt:feed.updatedAt,expiresAt:feed.expiresAt,currency,payments};
  if(!validPaymentDetails(value,feed,now)||new TextEncoder().encode(JSON.stringify(value)).length>FEED_DETAIL_MAX_BYTES)throw Error('Invalid or oversized payment details.');
  return value;
}
export function readPaymentDetails(storage,feed,now=Date.now()){
  try{
    const raw=storage.getItem(FEED_DETAIL_KEY);
    if(raw===null)return {ok:false,reason:'missing'};
    if(typeof raw!=='string'||raw.length>FEED_DETAIL_MAX_BYTES||new TextEncoder().encode(raw).length>FEED_DETAIL_MAX_BYTES)return {ok:false,reason:'invalid'};
    const value=JSON.parse(raw);
    return validPaymentDetails(value,feed,now)?{ok:true,value}:{ok:false,reason:'invalid'};
  }catch{return {ok:false,reason:'unavailable'};}
}
