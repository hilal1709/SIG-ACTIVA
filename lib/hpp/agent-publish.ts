import type { Prisma } from '@prisma/client';
import { AgentError,sha } from './agent-server';
import { validateAgentResult,validateScope } from './agent-model';
import { decimal,planPeriod } from './import-model';
import { sapDisposition } from './agent-publish-policy';
import { REPLACEMENT_DECLINED } from './agent-history';
export async function readSapReview(tx:Prisma.TransactionClient,id:string){
 const j=await tx.hppSyncJob.findUnique({where:{id}});
 if(!j||j.status!=='REVIEW'||!j.result||!j.resultHash)throw new AgentError('Job belum siap review',409);
 let r:ReturnType<typeof validateAgentResult>;
 try{r=validateAgentResult(j.result,j.fiscalYear,j.fiscalPeriod,validateScope(j.scope));}
 catch{throw new AgentError('Hasil job tidak lolos validasi',409);}
 if(sha(JSON.stringify(r))!==j.resultHash)throw new AgentError('Hash hasil tidak sesuai',409);
 const current=await tx.hppPeriodVersion.findFirst({where:{fiscalYear:j.fiscalYear,fiscalPeriod:j.fiscalPeriod,isCurrent:true},select:{id:true,revision:true}});
 const prev=current?await tx.hppObservation.findMany({where:{periodVersionId:current.id},take:1001}):[];
 if(prev.length>1000)throw new AgentError('Cakupan periode terlalu besar',413);
 const next=r.rows.map(x=>({materialCode:x.code,materialName:x.name,plant:x.plant,cogm:x.cogm,deliveryQty:x.deliveryQty}));
 const old=prev.map(x=>({materialCode:x.materialCode,materialName:x.materialName,plant:x.plant,cogm:decimal(x.cogm?.toFixed()??null),deliveryQty:decimal(x.deliveryQty?.toFixed()??null),currency:x.currency,quantityUnit:x.quantityUnit,priceUnit:x.priceUnit?.toFixed()??null}));
 const plan=planPeriod(j.fiscalPeriod,next,old,current?.id??null,current?.revision??null);
 return {j,r,next,plan,previous:old.map(({materialCode,plant,cogm,deliveryQty})=>({code:materialCode,plant,cogm,deliveryQty})),disposition:sapDisposition(plan,old)};
}
// Called only inside a Serializable transaction. Old revisions are never deleted.
export async function writeSapReview(tx:Prisma.TransactionClient,x:Awaited<ReturnType<typeof readSapReview>>,actorId:number,reason:string,auto:boolean){
 const {j,r,next,plan,disposition}=x;
 if(r.mode!=='SAP_SCRIPT'||disposition==='hold'||(auto&&disposition==='replace'))throw new AgentError('Hasil SAP belum boleh disimpan',409);
 let publishedId=plan.currentId,status='UNCHANGED';
 if(disposition!=='unchanged'){
  const max=await tx.hppPeriodVersion.aggregate({where:{fiscalYear:j.fiscalYear,fiscalPeriod:j.fiscalPeriod},_max:{revision:true}});
  const version=await tx.hppPeriodVersion.create({data:{fiscalYear:j.fiscalYear,fiscalPeriod:j.fiscalPeriod,revision:(max._max.revision??0)+1,sourceType:'SAP_AGENT',sourceName:'SAP job '+j.id,sourceSha256:j.resultHash,createdById:actorId,correctionNote:reason,isCurrent:false}});
  await tx.hppObservation.createMany({data:next.map(row=>({...row,periodVersionId:version.id}))});
  if(plan.currentId!==null){
   const old=await tx.hppPeriodVersion.updateMany({where:{id:plan.currentId,isCurrent:true},data:{isCurrent:false}});
   if(old.count!==1)throw new AgentError('Versi berubah; review ulang',409);
  }
  await tx.hppPeriodVersion.update({where:{id:version.id},data:{isCurrent:true,publishedAt:new Date()}});
  publishedId=version.id;status='PUBLISHED';
 }
 const done=await tx.hppSyncJob.updateMany({where:{id:j.id,status:'REVIEW',resultHash:j.resultHash},data:{status,publishedId,reviewedAt:new Date(),reviewedById:actorId,leaseUntil:null,...(auto?{}:{leaseHash:null})}});
 if(done.count!==1)throw new AgentError('Job berubah; review ulang',409);
 return {status,publishedId};
}


export async function keepCurrentSapReview(tx:Prisma.TransactionClient,x:Awaited<ReturnType<typeof readSapReview>>,actorId:number){
 const {j,r,plan,disposition}=x;
 if(r.mode!=='SAP_SCRIPT'||disposition!=='replace'||plan.currentId===null)throw new AgentError('Data periode berubah; muat ulang antrean',409);
 const done=await tx.hppSyncJob.updateMany({where:{id:j.id,status:'REVIEW',resultHash:j.resultHash},data:{status:'UNCHANGED',publishedId:plan.currentId,errorCode:REPLACEMENT_DECLINED,reviewedAt:new Date(),reviewedById:actorId,leaseUntil:null}});
 if(done.count!==1)throw new AgentError('Job berubah; review ulang',409);
 return {status:'UNCHANGED',publishedId:plan.currentId};
}
