// Differential tests without creating, changing or deleting input files.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {rollup} from '../long.mjs';
import {analyze_checked} from '../dist/engine.mjs';

const head = 'line,seq,truth,before,after\n', planhead = 'line,seq,truth\n';
const V = 'virtual-measurements', M = 'virtual-plan';
const originals = Object.fromEntries(['openSync','fstatSync','readSync','closeSync'].map(k=>[k,fs[k]]));
const current = new Map();
let a, b, opens, variations=0, rejections=0;
function configure(x,y) {
  a=x; b=y; opens=[0,0];
}
function from(data, plan, block) {
  configure(data,plan);
  return rollup(V,'0.30',M,block);
}
function eq(scan,plan,blocks) {
  const base = JSON.parse(analyze_checked(scan,'0.30',plan));
  assert.ok(!base.error);
  for(const size of blocks) {
    const test=from(scan,plan,size);
    assert.deepEqual(test.total,base.total);
    assert.equal(test.lines,base.by_line.length);
    assert.equal(test.paired,base.records.filter(q=>Number.isFinite(q.error_a) && Number.isFinite(q.error_b)).length);
    assert.equal(test.coverage_check,'matched');
    assert.equal(test.tolerance,base.tolerance);
    assert.equal(current.size,0);
    variations++;
  }
}
function invalid(s,p,size=1,why) {
  assert.throws(()=>from(s,p,size),why);
  assert.equal(current.size,0);
  rejections++;
}
const raw=fs.readFileSync(new URL('../examples/scan.csv',import.meta.url),'utf8');
const goal=fs.readFileSync(new URL('../examples/plan.csv',import.meta.url),'utf8');
let seed=19981722;
const rnd=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n};
try {
  // Replace only the synchronous file reader for the duration of this isolated test.
  fs.openSync = function(name) {
    const i=name===V ? 0 : name===M ? 1 : -1;
    assert.notEqual(i,-1);
    const content=i ? b : a;
    const bytes=Buffer.from(Array.isArray(content) ? content[opens[i]] : content);
    opens[i]++;
    current.set(i,{bytes,index:0});
    return i;
  };
  fs.closeSync=id=>current.delete(id);
  fs.fstatSync=id=>({size:current.get(id).bytes.length,isFile:()=>true});
  fs.readSync=(id,buf,offset,size)=>{
    const obj=current.get(id);
    const n=obj.bytes.copy(buf,offset,obj.index,obj.index+Math.min(size,11));
    obj.index+=n;
    return n;
  };
  eq(raw,goal,[1,2,7,31,512,1000]);
  eq(head+'A,1,,1,2\nA,2,,,\nB,98,0,,',planhead+'A,1,\nA,2,\nB,98,0',[1,2,3]);
  eq(head+'A,1,0,0.065535,0.065536\nA,2,-999.999999,999.999999,-999',
     planhead+'A,1,0\nA,2,-999.999999',[1,2]);
  for (let t=0;t<64;t++) {
    const m=1+rnd(9);
    const scan=[], plan=[];
    const val=()=>rnd(9)===1?'':((rnd(1999999999)-999999999)/1e6).toFixed(6);
    for (let j=0;j<m;j++) {
      const n=1+rnd(23);
      for(let k=0;k<n;k++){
        const label='测线 '+j+'🔎,'+(k+10)+','+val();
        scan.push(label+','+val()+','+val());
        plan.push(label);
      }
    }
    eq('\uFEFF'+head+scan.join('\r\n'),planhead+plan.join('\n\n')+'\n',[1,2+rnd(11),512]);
  }
  const s=head+'A,1,0,0,0\nA,2,0,0,0';
  const p=planhead+'A,1,0\nA,2,0';
  invalid([s,s.replace('1,0,0,0','1,0,0.01,0')],p,1,/changed between passes/);
  invalid(s,[p,p+'\n'],1,/changed between passes/);
  invalid(s,p.split('\n').slice(0,2).join('\n'));
  invalid(s,p+'\nA,3,0');
  invalid(s,p.replace('2,0','2,1'));
  invalid(s.replace('A,2','A,3'),p.replace('A,2','A,3'));
  invalid(s+'\nB,0,0,,\nA,3,0,,',p+'\nB,0,0\nA,3,0');
  invalid(head,planhead);
  invalid(s,p,1001);
  invalid(s,p,0);
  invalid(s+'\n'+'0'.repeat(1026),p+'\nA,3,0');
  invalid(Buffer.concat([Buffer.from(s),Buffer.from([0xff])]),p);
  invalid('garbage\n'+s,p);
  invalid(head+'A,0,0,0,0.0000001',planhead+'A,0,0');
} finally {
  Object.assign(fs,originals);
}
console.log(JSON.stringify({variations,rejections,virtualReadBytes:11,liveFileChanges:false}));
