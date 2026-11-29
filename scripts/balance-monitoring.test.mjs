import {dateDay,minorUnits,classify,summarize} from '../lib/balance-monitoring/engine.mjs';
import {test} from 'node:test';
test('baseline boundaries, signs, aging, clearing, exact gross/net and invalid data', ()=>{
const row={gl:'11100001',postingDate:'2025-09-29',clearingDate:null,amount:'100.25'}, b='2026-09-30',m='2026-11-20';
const c=x=>classify({...row,...x},b,m);const eq=(a,b)=>{if(a!==b)throw new Error(String(a)+' != '+String(b));};
eq(c({}).status,'LO');eq(c({postingDate:'2025-09-30'}).status,'OS');eq(c({amount:'-100'}).status,'AB');eq(c({gl:'21100001',amount:'100'}).status,'AB');eq(c({gl:'21100001',amount:'-100'}).status,'LO');eq(c({amount:'0'}).status,'OS');eq(c({clearingDate:b}),null);eq(c({postingDate:'2026-10-01'}),null);eq(c({clearingDate:m}).movement,'Closed');eq(c({clearingDate:'2026-11-21'}).movement,'Open');const s=summarize([c({}),c({clearingDate:m}),c({gl:'21100001',amount:'-200.25'}),c({amount:'-50.10'}),c({gl:'21100001',amount:'10.10'})]);eq(s.LO.baseline,s.LO.open+s.LO.closed);eq(s.LO.grossOpen,30050n);eq(s.AB.grossOpen,6020n);eq(s.AB.open,-4000n);
for(const x of [{postingDate:'2026-02-30'},{amount:'1,000'},{gl:'13000000'},{clearingDate:'2020-01-01'}]){let failed=false;try{c(x)}catch{failed=true}eq(failed,true);}
});
