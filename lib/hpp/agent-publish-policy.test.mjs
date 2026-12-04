import test from 'node:test';
import assert from 'node:assert/strict';
import { planPeriod } from './import-model.ts';
import {sapDisposition,autoSapDisposition,explicitReplacement} from './agent-publish-policy.ts';
const row=(cogm,deliveryQty)=>({materialCode:'A',materialName:'A',plant:'7302',cogm,deliveryQty});
const next=[row('8','2')];
const decision=(old,id=19)=>sapDisposition(planPeriod(10,next,old,id,1),old);
test('absent month and null placeholders can be filled, zero counts as existing',()=>{
 assert.equal(decision([],null),'fill');
 assert.equal(decision([row(null,null)]),'fill');
 assert.equal(decision([row('0',null)]),'replace');
 assert.equal(decision([row(null,'0')]),'replace');
});
test('identical data does not create a new version',()=>assert.equal(decision(next),'unchanged'));
test('missing or cleared numeric rows and protected units are held',()=>{
 const prev=[row('9','2'),{...row('4','1'),materialCode:'B'}];
 assert.equal(decision(prev),'hold');
 const zeroed=[row(null,'2')];
 assert.equal(sapDisposition(planPeriod(10,zeroed,next,19,1),next),'hold');
 assert.equal(decision([{...row(null,null),priceUnit:'1000'}]),'hold');
});
test('auto requires real SAP, enabled flag and authorized requester; replacement never automatic',()=>{
 assert.equal(autoSapDisposition('SAP_SCRIPT',true,true,'fill'),true);
 assert.equal(autoSapDisposition('SAP_SCRIPT',true,true,'unchanged'),true);
 for(const state of ['hold','replace'])assert.equal(autoSapDisposition('SAP_SCRIPT',true,true,state),false);
 assert.equal(autoSapDisposition('SYNTHETIC',true,true,'fill'),false);
 assert.equal(autoSapDisposition('SAP_SCRIPT',false,true,'fill'),false);
 assert.equal(autoSapDisposition('SAP_SCRIPT',true,false,'fill'),false);
});
test('replacement requires explicit boolean consent',()=>{
 assert.equal(explicitReplacement('replace',undefined),false);
 assert.equal(explicitReplacement('replace','true'),false);
 assert.equal(explicitReplacement('replace',true),true);
});
