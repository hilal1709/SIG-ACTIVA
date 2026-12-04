import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';

const sha=s=>createHash('sha256').update(s).digest('hex');
class AgentError extends Error { constructor(message,status){super(message);this.status=status;} }
const server={
 AgentError,sha,equalHash:(a,b)=>a===b,body:async req=>req.body,
 reply:(data,status=200)=>({data,status}),fail:e=>({data:{error:e.message},status:e.status??500}),
 device:async()=> 'D1',user:async()=>({id:7,role:'ADMIN_SYSTEM'}),
};
function load(path,imports={}){
 const raw=readFileSync(new URL(path,import.meta.url),'utf8');
 const output=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 const req=(key)=>{if(!(key in imports))throw Error('Unexpected test import '+key);return imports[key]};
 new Function('require','module','exports',output)(req,module,module.exports);
 return module.exports;
}
const importer=load('./import-model.ts'), policy=load('./agent-publish-policy.ts'), model=load('./agent-model.ts'), access=load('./access.ts'),presence=load('./agent-presence.ts');
const writer=load('./agent-publish.ts',{'./agent-server':server,'./agent-model':model,'./import-model':importer,'./agent-publish-policy':policy});
async function scenario({current='none',before=null,incoming='2',flag=true,mode='SAP_SCRIPT',approved=true}={}){
 const oldFlag=process.env.HPP_AGENT_AUTO_FILL_ENABLED,oldPublish=process.env.HPP_AGENT_SAP_PUBLISH_ENABLED,oldAgent=process.env.NEXT_PUBLIC_HPP_AGENT_ENABLED;
 process.env.NEXT_PUBLIC_HPP_AGENT_ENABLED='true';
 process.env.HPP_AGENT_SAP_PUBLISH_ENABLED='true';
 process.env.HPP_AGENT_AUTO_FILL_ENABLED=String(flag);
 const scope=[{code:'TEST',plant:'7302',name:'Fixture'}],lease='a'.repeat(64);
 const result={year:2099,period:10,mode,rows:scope.map(r=>({...r,cogm:incoming,deliveryQty:incoming}))};
 const job={id:'J1',deviceId:'D1',status:'RUNNING',baselineId:7,requestedById:7,result:null,resultHash:null,leaseUntil:new Date(Date.now()+60000),leaseHash:sha(lease),scope,fiscalYear:2099,fiscalPeriod:10};
 const versions=current==='none'?[]:[{id:9,revision:1,isCurrent:true}];
 const asDecimal=x=>x===null?null:{toFixed:()=>x};
 const observations=current==='none'?[]:[{periodVersionId:9,materialCode:'TEST',materialName:'Fixture',plant:'7302',cogm:asDecimal(before),deliveryQty:asDecimal(before),currency:null,priceUnit:null,quantityUnit:null}];
 const changed=[];
 const tx={
  desktopAgentDevice:{updateMany:async()=>({count:1})},
  hppSyncJob:{
   findFirst:async()=>job,findUnique:async()=>job,
   updateMany:async({where,data})=>{if(job.status!==where.status)return {count:0};Object.assign(job,data);return {count:1}},
  },
  user:{findUnique:async()=>({id:7,isApproved:approved,role:'ADMIN_SYSTEM'})},
  hppPeriodVersion:{
   findFirst:async()=>versions.find(x=>x.isCurrent)??null,
   aggregate:async()=>({_max:{revision:versions.at(-1)?.revision??null}}),
   create:async({data})=>{const v={id:10,...data};versions.push(v);return v;},
   updateMany:async({where,data})=>{const v=versions.find(x=>x.id===where.id&&x.isCurrent);if(!v)return {count:0};Object.assign(v,data);changed.push(v.id);return {count:1}},
   update:async({where,data})=>Object.assign(versions.find(x=>x.id===where.id),data)
  },
  hppObservation:{
   findMany:async({where})=>observations.filter(x=>x.periodVersionId===where.periodVersionId),
   createMany:async({data})=>{observations.push(...data);return {count:data.length}}
  },
 };
 const prisma={$transaction:async(fn,opts)=>{assert.equal(opts.isolationLevel,'Serializable');return fn(tx)}};
 const imports={'@/lib/prisma':{prisma},'@/lib/hpp/agent-server':server,'@/lib/hpp/agent-model':model,'@/lib/hpp/agent-presence':presence,'@/lib/hpp/access':access,'@/lib/hpp/agent-publish':writer,'@/lib/hpp/agent-publish-policy':policy,'node:crypto':{randomUUID:()=> 'UUID'}};
 const machine=load('../../app/api/desktop-agent/route.ts',imports), human=load('../../app/api/hpp/sync/route.ts',imports);
 const complete=()=>machine.POST({body:{protocol:1,action:'complete',kind:'HPP_EXTRACT',jobId:'J1',lease,result}});
 const publish=(replace,overrides={})=>human.POST({body:{action:'publish',jobId:'J1',hash:job.resultHash,currentId:9,reason:'Reviewed forecast',confirm:true,confirmReplace:replace,...overrides}});
 const restore=()=>{for(const [k,v] of [['HPP_AGENT_AUTO_FILL_ENABLED',oldFlag],['HPP_AGENT_SAP_PUBLISH_ENABLED',oldPublish],['NEXT_PUBLIC_HPP_AGENT_ENABLED',oldAgent]]){if(v===undefined)delete process.env[k];else process.env[k]=v}};
 return {job,versions,observations,changed,complete,publish,restore};
}
test('new period fills once and machine retry is idempotent',async()=>{
 const x=await scenario();try{
  assert.equal((await x.complete()).data.status,'PUBLISHED');
  assert.equal((await x.complete()).data.status,'PUBLISHED');
  assert.equal(x.versions.length,1);assert.equal(x.versions[0].isCurrent,true);assert.equal(x.observations.length,1);
 }finally{x.restore()}
});
test('placeholder period fills with retained revision; no populated values overwritten',async()=>{
 const x=await scenario({current:'exists'});try{
  assert.equal((await x.complete()).data.status,'PUBLISHED');
  assert.deepEqual(x.versions.map(v=>v.isCurrent),[false,true]);assert.equal(x.observations.length,2);
 }finally{x.restore()}
});
test('existing zero needs explicit replacement and fresh version/hash before commit',async()=>{
 const x=await scenario({current:'exists',before:'0'});try{
  assert.equal((await x.complete()).data.status,'REVIEW');
  assert.equal(x.versions.length,1);assert.equal((await x.publish(false)).status,400);
  assert.equal((await x.publish(true,{currentId:8})).status,409);
  assert.equal((await x.publish(true,{hash:'old'})).status,409);
  assert.equal(x.versions.length,1);assert.equal(x.versions[0].isCurrent,true);
  assert.equal((await x.publish(true)).data.status,'PUBLISHED');
  assert.deepEqual(x.versions.map(v=>v.isCurrent),[false,true]);assert.equal(x.observations[0].cogm.toFixed(),'0');
 }finally{x.restore()}
});
test('identical is marked unchanged with no new version',async()=>{
 const x=await scenario({current:'exists',before:'2'});try{
  assert.equal((await x.complete()).data.status,'UNCHANGED');assert.equal(x.versions.length,1);assert.equal(x.changed.length,0);
 }finally{x.restore()}
});
test('synthetic, unapproved and disabled auto never write dashboard',async()=>{
 for(const opts of [{mode:'SYNTHETIC'},{approved:false},{flag:false}]){
  const x=await scenario(opts);try{
   assert.equal((await x.complete()).data.status,'REVIEW');assert.equal(x.versions.length,0);
   if(opts.mode==='SYNTHETIC')assert.equal((await x.publish(true,{currentId:null})).status,403);
  }finally{x.restore()}
 }
});
