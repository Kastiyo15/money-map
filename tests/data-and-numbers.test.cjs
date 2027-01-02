// Regression tests for the 1.3.0 data-safety and accuracy fixes. Core logic only; no browser data is touched.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const MP=new Function(fs.readFileSync(path.join(__dirname,'../js/core.js'),'utf8')+';return MP')();
const S=o=>MP.normState(Object.assign({income:[],expenses:[],subs:[]},o));
const PASS='test-passphrase';
async function cloud(initial){
  const gh={puts:0,remote:initial?{sha:'s0',text:(await MP.encrypt(MP.cloudPayload(initial),PASS,{iter:1000})).text}:null};
  gh.device=(state)=>{
    const store={},L={state,rev:1,snaps:[],asked:0,choice:'later',status:null};
    L.engine=MP.createSync({iterations:1000,minIter:1000,metaKey:'m',timers:{set:()=>1,clear(){}},
      store:{get:k=>store[k]??null,set:(k,v)=>{store[k]=v;},remove:k=>{delete store[k];}},
      config:()=>({repo:'a/b',token:'t',pass:PASS}),getLocal:()=>({state:L.state,rev:L.rev}),
      applyRemote:rs=>{L.state=MP.normState(MP.clone(rs));L.state.sample=false;return ++L.rev;},
      snapshot:(reason,st)=>{L.snaps.push(MP.clone(st));},onStatus:k=>{L.status=k;},
      askConflict:async()=>{L.asked++;if(L.choice==='local')L.state.sample=L.state.sampleEdited=false;return L.choice;},
      fetch:async(u,o)=>{const r=(status,j)=>({status,ok:status<300,headers:{get:()=>null},text:async()=>JSON.stringify(j)});
        if(!u.includes('v2'))return r(404,{});
        if(o.method==='PUT'){gh.puts++;gh.remote={sha:'p'+gh.puts,text:atob(JSON.parse(o.body).content)};return r(200,{content:{sha:gh.remote.sha}});}
        return gh.remote?r(200,{sha:gh.remote.sha,content:btoa(gh.remote.text)}):r(404,{});}});
    return L;
  };
  return gh;
}
const real=()=>S({income:[{id:'i',name:'Real pay',amount:2000,freq:'monthly'}]});
const sample=x=>S(Object.assign({sample:true,income:[{id:'x',name:'Made up',amount:9,freq:'monthly'}]},x));

test('sample data is never uploaded by a device that already syncs',async()=>{
  const gh=await cloud(real()),d=gh.device(real());await d.engine.run(true);
  d.state=sample();d.rev++;
  assert.equal(await d.engine.run(true),'paused');assert.equal(gh.puts,0);assert.equal(d.status,'paused');
  d.state=sample({sampleEdited:true});d.rev++;
  assert.equal(await d.engine.run(true),'paused');assert.equal(gh.puts,0);
  d.state=real();d.rev++;assert.equal(await d.engine.run(true),'uptodate','sync resumes with the real numbers');
});
test('an edited sample is never replaced or uploaded silently on first connection',async()=>{
  const gh=await cloud(real()),d=gh.device(sample({sampleEdited:true}));
  await d.engine.run(true);assert.equal(d.asked,1);assert.equal(d.state.income[0].name,'Made up');assert.equal(gh.puts,0);
  d.choice='cloud';await d.engine.run(true);assert.equal(d.state.income[0].name,'Real pay');assert.equal(d.snaps.length,1,'a copy is kept');
  const empty=await cloud(null),e=empty.device(sample({sampleEdited:true}));
  assert.equal(await e.engine.run(true),'paused');assert.equal(empty.puts,0);
});
test('an untouched sample still gives way to the cloud copy',async()=>{
  const gh=await cloud(real()),d=gh.device(sample());assert.equal(await d.engine.run(true),'pulled');assert.equal(d.asked,0);
});
test('sample flags stay on this device and edited samples are not pristine or recorded as history',()=>{
  const s=sample({sampleEdited:true,returnTo:'abc'});
  assert(!MP.isPristine(s));assert(MP.isPristine(sample()));assert(!MP.recordHistory(s,'2027-01-02'));
  for(const k of ['sample','sampleEdited','returnTo'])assert(!(k in MP.cloudPayload(s)));
  assert.equal(MP.compareKey(s),MP.compareKey(Object.assign(MP.clone(s),{sampleEdited:false,returnTo:''})));
});

const pay=(due,extra)=>Object.assign({name:'Pay',amount:3835,freq:'monthly',basis:'gross',due},extra);
const tax={name:'Tax',amount:985,freq:'monthly'};
test('deductions come off on payday, so a month after payday is not negative',()=>{
  const cf=MP.cashflow(S({income:[pay('2027-01-01')],deductions:[tax]}),'2027-01-02',3);
  assert.deepEqual(cf.map(b=>b.inn),[0,285000,285000]);
  assert.equal(MP.cashflow(S({income:[pay('2027-01-13')],deductions:[tax]}),'2027-01-02',1)[0].inn,285000);
});
test('deductions over a year match the plan for four-weekly, split and undated pay',()=>{
  const four=MP.cashflow(S({income:[pay('2027-01-01',{freq:'fourweekly',amount:3000})],deductions:[{...tax,freq:'fourweekly',amount:600}]}),'2027-01-01',12);
  assert(Math.abs(four.reduce((a,b)=>a+b.inn,0)-2400*100*14)<=20,'14 paydays fall in the window');
  const two=MP.cashflow(S({income:[pay('2027-01-10'),{...pay(''),amount:1000}],deductions:[tax]}),'2027-01-01',12);
  assert(Math.abs(two.reduce((a,b)=>a+b.inn,0)-(3835+1000-985)*1200)<=24);
});
test('a deduction that has ended is not taken from later paydays',()=>{
  const cf=MP.cashflow(S({income:[pay('2027-01-13')],deductions:[{...tax,end:'2027-01-31'}]}),'2027-01-02',2);
  assert.deepEqual(cf.map(b=>b.inn),[285000,383500]);
});
test('upcoming pay carries its take-home amount',()=>{
  const u=MP.upcoming(S({income:[pay('2027-01-13')],deductions:[tax]}),'2027-01-02',30);assert.equal(u[0].net,285000);
});

const isaItem={id:'l',name:'LISA',amount:250,freq:'monthly',cat:'Savings',isa:'lisa',due:'2026-04-15'};
test('ISA payments stay counted after their date passes',()=>{
  const s=S({expenses:[isaItem]});
  for(const d of ['2026-04-10','2026-04-15','2026-08-10','2027-01-02','2027-01-15','2027-04-05'])assert.equal(MP.isaStatus(s,d).total,300000,d);
});
test('a confirmed ISA figure carries on from its date, without double counting',()=>{
  const s=S({expenses:[isaItem],isa:{paid:{2026:{lisa:1000,asOf:'2026-12-20'}}}});
  let r=MP.isaStatus(s,'2027-01-16');assert.equal(r.rows.lisa.paid,125000);assert.equal(r.rows.lisa.planned,50000);assert.equal(r.asOf,'2026-12-20');
  s.isa.paid[2026].asOf='2027-01-15';assert.equal(MP.isaStatus(s,'2027-01-16').rows.lisa.paid,100000);
});
test('undated ISA payments are not assumed until a figure is confirmed',()=>{
  const e={...isaItem,due:''};
  assert.equal(MP.isaStatus(S({expenses:[e]}),'2027-01-02').rows.lisa.paid,0);
  assert(MP.isaStatus(S({expenses:[e],isa:{paid:{2026:{lisa:0,asOf:'2026-12-02'}}}}),'2027-01-02').rows.lisa.paid>20000);
});
test('ISA limits are held per tax year, with the 2027 cash ISA change',()=>{
  const s=S({isa:{limit:20000}});
  assert.equal(MP.isaLimits(s.isa,2026).cashLimit,'');assert.equal(MP.isaLimits(s.isa,2027).cashLimit,12000);assert.equal(MP.isaLimits(s.isa,2029).cashLimit,12000);
  s.isa=MP.normIsa({...s.isa,limits:{2027:{limit:20000,lisaLimit:4000,cashLimit:''}}});
  assert.equal(MP.isaLimits(s.isa,2027).cashLimit,'');assert.equal(MP.isaLimits(s.isa,2028).cashLimit,'','a choice carries forward');assert.equal(MP.isaLimits(s.isa,2026).cashLimit,'');
  const old=S({isa:{limit:18000,cashLimit:5000}});assert.equal(MP.isaLimits(old.isa,2026).limit,18000);assert.equal(MP.isaLimits(old.isa,2026).cashLimit,5000);assert.equal(MP.isaLimits(old.isa,2027).cashLimit,12000);
});

test('a typed goal moves on from its dated figure and its finish date holds still',()=>{
  const g={id:'g',name:'Trip',target:1200,saved:0,savedAt:'2027-01-02',monthly:100},s=S({goals:[g]});
  const etas=['2027-01-02','2027-02-01','2027-07-02','2027-11-30'].map(d=>MP.goalStatus(s.goals[0],s,d).eta);
  assert.deepEqual([...new Set(etas)],['2028-01-01']);
  const r=MP.goalStatus(s.goals[0],s,'2027-07-02');assert.equal(r.saved,60000);assert.equal(r.recorded,0);assert(r.estimated);
  const end=MP.goalStatus(s.goals[0],s,'2028-03-01');assert(!end.done,'an estimate never marks a goal reached');assert(end.check);assert.equal(end.saved,120000);
});
test('goals sharing an account or a payment share it instead of counting it twice',()=>{
  const s=S({expenses:[{id:'p',name:'Pot',amount:100,freq:'monthly',cat:'Savings'}],accounts:[{id:'a',name:'Saver',type:'savings',balances:[{date:'2027-01-01',amount:6000}]}],
    goals:[{id:'1',name:'A',target:5000,account:'a'},{id:'2',name:'B',target:5000,account:'a',planItem:'p'},{id:'3',name:'C',target:500,planItem:'p'}]});
  const r=s.goals.map(g=>MP.goalStatus(g,s,'2027-01-02'));
  assert.deepEqual(r.map(x=>x.saved),[500000,100000,0]);assert(r[0].done&&!r[1].done);assert(r[1].sharedAccount);assert.deepEqual([r[1].monthly,r[2].monthly],[5000,5000]);
});

test('items count only from their start date, everywhere',()=>{
  const job={name:'New job',amount:3000,freq:'monthly',due:'2027-09-28',start:'2027-09-01'},s=S({income:[job]});
  assert.equal(MP.totals(s,'2027-01-02').inc,0);assert.equal(MP.totals(s,'2027-09-01').inc,300000);
  assert.equal(MP.phase(s.income[0],'2027-01-02'),'future');assert.equal(MP.phase(s.income[0],'2027-09-01'),'live');
  assert.equal(MP.nextDue(s.income[0],'2027-01-02'),'2027-09-28');
  const cf=MP.cashflow(s,'2027-01-02',12);assert.equal(cf[7].inn,0);assert.equal(cf[8].inn,300000);
  const u=S({subs:[{name:'Gym',amount:31,freq:'monthly',start:'2027-03-16'}]}),c=MP.cashflow(u,'2027-01-02',4);
  assert.deepEqual(c.map(b=>b.out),[0,0,1600,3100]);
  assert.equal(MP.nextDue({amount:5,freq:'monthly',due:'2026-01-10',start:'2027-03-11'},'2027-01-02'),'2027-04-10');
});

test('overdrafts count as money owed, and future balances do not count yet',()=>{
  assert.equal(MP.parseBalance('-250').pence,-25000);assert.equal(MP.parseBalance('−250.50').pence,-25050);assert.equal(MP.parseAmount('-250').state,'invalid');
  const s=S({accounts:[{id:'c',name:'Current',type:'current',balances:[{date:'2027-01-01',amount:-250},{date:'2030-01-01',amount:9999}]},{id:'s',name:'Saver',type:'savings',balances:[{date:'2027-01-01',amount:1000}]}]});
  const n=MP.netWorth(s,'2027-01-02');assert.deepEqual([n.assets,n.liabilities,n.net],[100000,25000,75000]);
  assert.equal(MP.cashRunway(S({...MP.clone(s),expenses:[{amount:100,freq:'monthly',name:'x',cat:'Bills'}]}),'2027-01-02').cash,75000);
  assert.deepEqual(MP.netWorthSeries(s,'2027-01-02').map(p=>p.date),['2027-01-01']);
});

test('the forecast starts from the current account and finds the lowest point before payday',()=>{
  const s=S({income:[{name:'Pay',amount:2000,freq:'monthly',due:'2027-01-25'}],expenses:[{name:'Rent',amount:1000,freq:'monthly',due:'2027-01-06',cat:'Housing'},{name:'Card',amount:200,freq:'monthly',due:'2027-01-28',cat:'Debt'}],
    accounts:[{id:'c',name:'Current',type:'current',balances:[{date:'2027-01-01',amount:840}]}]});
  const cf=MP.cashflow(s,'2027-01-02',2);assert.equal(cf.start,84000);assert.equal(cf[0].cum,84000+200000-120000);
  const l=MP.lowPoint(s,'2027-01-02');assert.deepEqual([l.start,l.low,l.date,l.payday],[84000,-16000,'2027-01-06','2027-01-25']);
  assert.equal(MP.lowPoint(S({income:s.income}),'2027-01-02'),null);assert.equal(MP.cashflow(S({income:s.income}),'2027-01-02',1).start,null);
});
test('upgrading stamps undated ISA and goal figures once, from the last edit',()=>{
  const s=S({updatedAt:'2026-12-20T10:00:00.000Z',isa:{paid:{2026:{lisa:1000}}},goals:[{id:'g',name:'x',target:10,saved:5},{id:'h',name:'y',target:10,account:'a'}]});
  MP.stampDates(s,'2027-01-02');assert.equal(s.isa.paid[2026].asOf,'2026-12-20');assert.equal(s.goals[0].savedAt,'2026-12-20');assert.equal(s.goals[1].savedAt,'');
  const again=MP.canonical(s);MP.stampDates(s,'2027-05-01');assert.equal(MP.canonical(s),again);
  assert.equal(MP.canonical(MP.normState(MP.clone(s))),again,'survives a reload');
});
