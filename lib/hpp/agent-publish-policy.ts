import type { PeriodPlan, ExistingObservation } from './import-model';
export type SapDisposition='hold'|'fill'|'replace'|'unchanged';
export function sapDisposition(plan: PeriodPlan,previous: ExistingObservation[]):SapDisposition{
 if(plan.action==='empty'||plan.action==='blocked'||plan.cleared>0)return 'hold';
 if(plan.action==='unchanged')return 'unchanged';
 return previous.some(r=>r.cogm!==null||r.deliveryQty!==null)?'replace':'fill';
}
export function autoSapDisposition(mode:string, enabled:boolean, approved:boolean, disposition:SapDisposition){
 return mode==='SAP_SCRIPT'&&enabled&&approved&&(disposition==='fill'||disposition==='unchanged');
}
export function explicitReplacement(required:SapDisposition, confirmation:unknown){
 return required!=='replace'||confirmation===true;
}
