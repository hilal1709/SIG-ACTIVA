import type { SapDisposition } from './agent-publish-policy';
export const AUTO_FILL_NOTE='SAP: isi periode kosong atau hasil identik';
export const REPLACEMENT_DECLINED='REPLACEMENT_DECLINED';
type HistoryInput={status:string;sourceMode:string|null;errorCode:string|null;published?:{revision:number;correctionNote:string|null}|null};
export function hppJobHistory(j:HistoryInput,disposition: SapDisposition|null){
 const revision=j.published?' (revisi '+j.published.revision+')':'';
 if(j.status==='PUBLISHED'){
  const reason=j.published?.correctionNote;
  if(!reason)return {label:'Complete',note:'Data HPP dipublikasikan'+revision,action:'none'} as const;
  if(reason===AUTO_FILL_NOTE)return {label:'Complete',note:'Periode kosong terisi otomatis'+revision,action:'none'} as const;
  return {label:'Complete',note:'Diganti setelah review'+revision+': '+reason,action:'none'} as const;
 }
 if(j.status==='UNCHANGED')return {label:'Complete',note:(j.errorCode===REPLACEMENT_DECLINED?'Data lama dipertahankan setelah review':'Hasil SAP identik; data tidak berubah')+revision,action:'none'} as const;
 if(j.status==='REVIEW'){
  if(j.sourceMode==='SAP_SCRIPT'&&disposition==='replace')return {label:'Menunggu review',note:'Hasil SAP berbeda; menunggu keputusan penggantian',action:'review'} as const;
  if(j.sourceMode==='SAP_SCRIPT'&&disposition==='unchanged')return {label:'Complete',note:'Hasil SAP identik; data tidak berubah',action:'none'} as const;
  if(j.sourceMode==='SAP_SCRIPT'&&disposition==='fill')return {label:'Belum tersimpan',note:'Pengisian otomatis belum berjalan; data belum ditampilkan',action:'none'} as const;
  return {label:'Tertahan',note:j.sourceMode==='SAP_SCRIPT'?'Hasil tidak lolos validasi; data tidak berubah':'Hasil uji tidak disimpan ke dashboard',action:'none'} as const;
 }
 if(j.status==='CANCELLED')return {label:'Dibatalkan',note:j.errorCode==='DEVICE_REVOKED'?'Akses perangkat dicabut':'Job dibatalkan',action:'none'} as const;
 if(j.status==='FAILED')return {label:'Gagal',note:j.errorCode??'Penarikan SAP gagal',action:'none'} as const;
 if(j.status==='QUEUED'||j.status==='RUNNING')return {label:j.status==='QUEUED'?'Queue':'On progress',note:'-',action:'cancel'} as const;
 return {label:j.status,note:j.errorCode??'-',action:'none'} as const;
}
