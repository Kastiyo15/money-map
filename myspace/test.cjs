const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
(async()=>{
 const dir=require('node:path').join(__dirname,'../js');
 const scripts=process.argv.includes('--local')?[...fs.readFileSync(require('node:path').join(__dirname,'../money-map-local.html'),'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]):['theme','core','myspace','app','selftest'].map(f=>fs.readFileSync(require('node:path').join(dir,f+'.js'),'utf8'));
 const el=()=>({style:{},dataset:{},classList:{add(){},remove(){}},appendChild(){},querySelector:()=>el(),setAttribute(){}});
 const ctx={console,TextEncoder,TextDecoder,crypto:webcrypto,Uint8Array,ArrayBuffer,atob,btoa,setTimeout,clearTimeout,location:{hash:'#selftest'},document:{body:el(),documentElement:el(),getElementById:()=>el(),querySelector:()=>el(),createElement:()=>el()},navigator:{},localStorage:{getItem(){throw Error('selftest accessed browser data');}}};
 ctx.window=ctx;vm.createContext(ctx);for(const script of scripts)vm.runInContext(script,ctx);
 for(let i=0;i<200&&!ctx.__selftest;i++)await new Promise(r=>setTimeout(r,100));
 assert(ctx.__selftest);console.log('Money Map selftest:',ctx.__selftest.total,'checks;',ctx.__selftest.failed,'failed');if(ctx.__selftest.failed)console.log(ctx.__selftest.results.filter(x=>!x.ok));assert.equal(ctx.__selftest.failed,0);
 const c=vm.runInContext("MoneyMapMySpace.reminderContents([{kind:'expenses',item:{name:'PRIVATE',amount:'123.45'},date:'2026-01-01'}])",ctx);
 assert.equal(c['next-reminder'].note,'A scheduled payment is due within 7 days');
 assert.equal(vm.runInContext("MoneyMapMySpace.reminderContents([{kind:'income'}])['next-reminder'].note",ctx),'No scheduled payments due within 7 days');
 console.log('Reminder redaction tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
