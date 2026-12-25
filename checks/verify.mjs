// Node 20+. Differential tests use integer millionths and an independent
// ungrouped reference. No model, file outside this project, or network needed.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {analyze_checked as compare,analyze_text as loose} from '../dist/engine.mjs';
const head='line,seq,truth,before,after\n', plan='line,seq,truth\n';
const read=(n)=>fs.readFileSync(new URL('../examples/'+n+'.csv',import.meta.url),'utf8');
const ok=(s,t,m)=>{const v=JSON.parse(compare(s,t,m));assert(!v.error,v.error);assert.equal(v.coverage_check,'matched');return v};
function refuse(s,t,m){
 const v=JSON.parse(compare(s,t,m));assert.equal(typeof v.error,'string');assert(!('total' in v));return v.error
}
const sample=read('scan'),manifest=read('plan'),subset=read('omitted-line');
const total=ok(sample,'0.30',manifest).total;
assert.equal(total.count,192);
assert.deepEqual(total.cells,[82,0,1,11,6,5,1,0,38]);
assert.equal(JSON.parse(loose(subset,'0.30')).coverage_check,'unverified');
assert.equal(JSON.parse(loose(subset,'0.30')).total.bad_delta,-11);
assert.match(refuse(subset,'0.30',manifest),/manifest/);
const source=sample.trimEnd().split('\n');
let mutations=0;
for(let idx=1;idx<source.length;idx++){
 const cut=source.slice();cut.splice(idx,1);refuse(cut.join('\n'),'.3',manifest);
 const change=source.slice(), row=change[idx].split(',');
 row[2]=row[2]===''?'0':'';
 change[idx]=row.join(',');refuse(change.join('\n'),'.3',manifest);mutations+=2;
}
for(let k=0;k<4;k++){
 const cut=source.slice();cut.splice(1+k*48,48);refuse(cut.join('\n'),'.3',manifest);mutations++;
}
const decimal=v=>v===null?'':(v/1000000).toFixed(6);
let seed=1225;
const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const value=()=>draw(5)===0?null:draw(2001)-1000;
const state=(p,t,l)=>p===null?2:Number(Math.abs(p-t)>l);
function oracle(input,limit){
 const m=Array(9).fill(0),gaps=[],errors=[[],[]],orphans=[0,0];let unknown=0;
 for(const {truth:t,before:a,after:b} of input){
  if(t===null){unknown++;orphans[0]+=+(a!==null);orphans[1]+=+(b!==null);continue}
  m[3*state(a,t,limit)+state(b,t,limit)]++;
  if(a!==null&&b!==null){errors[0].push(Math.abs(a-t));errors[1].push(Math.abs(b-t))}
 }
 for(const side of ['before','after']){
  let i=0;
  while(i<input.length){
   const first=input[i++];
   if(first[side]!==null)continue;
   while(i<input.length && first.line===input[i].line && input[i][side]===null)i++;
   gaps.push({line:first.line,side,first:first.seq,last:input[i-1].seq})
  }
 }
 const p95=errors.map(xs=>xs.length?xs.sort((a,b)=>a-b)[Math.ceil(95*(xs.length-1)/100)]/1e6:null);
 const longest=['before','after'].map(s=>gaps.reduce((n,q)=>s===q.side?Math.max(n,q.last-q.first+1):n,0));
 return {m,unknown,orphans,gaps,p95,longest}
}
const sorted=a=>a.map(g=>[g.line,g.side,g.first,g.last].join('|')).sort();
let positions=0,scans=0;
for(let j=0;j<256;j++){
 const parts=[];let csv=head,reference=plan;const lim=draw(1150);
 for(let k=0;k<=j%6;k++){
  const part=[];parts.push(part);const line='S'+k,base=draw(1000),length=1+draw(82);
  for(let i=0;i<length;i++){
   const t=value(),a=value(),b=value(),seq=i+base;
   part.push({line,seq,truth:t,before:a,after:b});
   const key=[line,seq,decimal(t)].join(',');
   csv+=key+','+decimal(a)+','+decimal(b)+'\n';reference+=key+'\n'
  }
 }
 const rows=parts.flat(),report=ok(csv,decimal(lim),reference);
 const unverified=JSON.parse(loose(csv,decimal(lim)));
 assert.deepEqual({...unverified,coverage_check:'matched'},report);
 for(const [k,subset] of [...parts,rows].entries()){
  const all=k===parts.length,got=all?report.total:report.by_line[k];
  const expected=oracle(subset,lim);
  assert.deepEqual(got.cells,expected.m);
  assert.equal(got.count,subset.length);assert.equal(got.unknown,expected.unknown);
  assert.deepEqual([got.orphan_a,got.orphan_b],expected.orphans);
  assert.deepEqual([got.p95_a??null,got.p95_b??null],expected.p95);
  assert.deepEqual([got.longest_a,got.longest_b],expected.longest);
  if(all)assert.deepEqual(sorted(report.gaps),sorted(expected.gaps));
  const count=(side,cls)=>subset.filter(v=>v.truth!==null&&state(v[side],v.truth,lim)===cls).length;
  const d=count('after',1)-count('before',1),q=count('after',2)-count('before',2);
  assert.equal(got.bad_delta,d);assert.equal(got.missing_delta,q);
  if(q && -d/q>=0)assert(got.crossing===-d/q);
  else assert.equal(got.crossing??null,null)
 }
 positions+=rows.length;scans+=parts.length
}
console.log(JSON.stringify({seed:1225,positions,scans,batches:256,rejected_mutations:mutations,ok:true}));
if(process.argv.includes('--large')){
 const make=(n,per)=>{const a=[],p=[];for(let i=0;i<n;i++){
  const key='L'+Math.floor(i/per)+','+(i%per)+',0';
  p.push(key);a.push(key+(i%2?',0.300001,':',,0.3'))
 }
 return [head+a.join('\n'),'0.3',plan+p.join('\n')]};
 const full=make(100000,100);const start=performance.now();
 const big=ok(...full),ms=performance.now()-start;
 assert.equal(big.total.count,100000);assert.equal(big.by_line.length,1000);
 assert.equal(big.gaps.length,100000);assert.equal(big.total.cells[5],50000);assert.equal(big.total.cells[6],50000);
 assert(!('p95_a' in big.total));
 assert.match(refuse(...make(100001,100001)),/row limit/);
 assert.match(refuse(...make(1001,1)),/line count limit/);
 console.log(JSON.stringify({measuredRows:big.total.count,lines:big.by_line.length,gaps:big.gaps.length,oneRunMs:Math.round(ms),maxRSSKiB:process.resourceUsage().maxRSS,limitPlusOneRejected:true}));
}
