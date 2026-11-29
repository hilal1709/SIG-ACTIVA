// Balance monitoring phase 1. Provisional accounting rules; reconcile before production.
// Monetary values are integer minor units; serialize BigInt explicitly at API boundary.
export function dateDay(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Expected ISO calendar date');
  const d=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value) throw new Error('Invalid calendar date');
  return d.getTime()/86400000;
}

export function minorUnits(value) {
  if(typeof value!=='string'||!/^[-+]?\d+(?:\.\d{1,2})?$/.test(value)) throw new Error('Expected decimal IDR string, up to 2 decimals');
  const neg=value.startsWith('-'),[whole,frac='']=value.replace(/^[-+]/,'').split('.');
  const n=BigInt(whole)*100n+BigInt(frac.padEnd(2,'0'));
  return neg?-n:n;
}

export function classify(row,baseline,movement) {
  const base=dateDay(baseline),end=dateDay(movement);
  if(end<base) throw new Error('Movement before baseline');
  const posted=dateDay(row.postingDate), clearing=row.clearingDate==null||row.clearingDate===''?null:dateDay(row.clearingDate);
  if(clearing!==null&&clearing<posted) throw new Error('Clearing before posting');
  if(typeof row.gl!=='string'||!/^(11|21)\d+$/.test(row.gl)) throw new Error('Unsupported GL; requires validated account rule');
  const amount=minorUnits(row.amount);
  if(posted>base||clearing!==null&&clearing<=base) return null;
  const days=base-posted, abnormal=row.gl.startsWith('11')?amount<0n:amount>0n;
  const status=abnormal?'AB':amount!==0n&&days>365?'LO':'OS';
  return {status,days,movement:clearing!==null&&clearing<=end?'Closed':'Open',amount};
}

export function summarize(rows) {
  const result={LO:{baseline:0n,open:0n,closed:0n,grossOpen:0n,count:0},AB:{baseline:0n,open:0n,closed:0n,grossOpen:0n,count:0}};
  for(const r of rows){if(!r||r.status==='OS')continue;const s=result[r.status];s.baseline+=r.amount;s.count++;if(r.movement==='Closed')s.closed+=r.amount;else {s.open+=r.amount;s.grossOpen+=r.amount<0n?-r.amount:r.amount;}}
  return result;
}
