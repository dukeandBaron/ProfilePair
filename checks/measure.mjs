// Single-child-at-a-time CPU comparison. In-memory input generation is outside measured processes.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const dir = path.dirname(fileURLToPath(import.meta.url));
const self = fileURLToPath(import.meta.url);
const [dest, op, nText]=process.argv.slice(2);
if(!dest) throw Error('Supply a new output folder. Existing paths are refused.');
const file=n=>path.join(dest,'scan'+n+'.csv');
const plan=n=>path.join(dest,'plan'+n+'.csv');
if(op) {
  const n=Number(nText);
  const {rollup}=await import('../long.mjs');
  const {analyze_checked}=await import('../dist/engine.mjs');
  const t=performance.now();
  // Compare consuming the same global Stats, not printing the full records to the terminal.
  const data = op==='block'
    ? rollup(file(n),'0.3',plan(n),512)
    : JSON.parse(analyze_checked(fs.readFileSync(file(n),'utf8'),'0.3',fs.readFileSync(plan(n),'utf8')));
  const ms=performance.now()-t;
  const obj={op,n,elapsed_ms:Math.round(ms),peak_KiB:process.resourceUsage().maxRSS,total:data.total,error:data.error};
  console.log(JSON.stringify(obj));
} else {
  fs.mkdirSync(dest);
  const results=[];
  for(const n of [25000,120000]){
    let a='line,seq,truth,before,after\n',b='line,seq,truth\n';
    for(let i=0;i<n;i++){
      const row='scan'+Math.floor(i/10000)+','+i+','+(i%13===0?'':'0');
      a+=row+','+(i%5===0?'':'0.123456')+','+(i%9===0?'':'0.4')+'\n';
      b+=row+'\n';
    }
    fs.writeFileSync(file(n),a,{flag:'wx'});fs.writeFileSync(plan(n),b,{flag:'wx'});
    const run=op=>{
      const ret=spawnSync(process.execPath,['--v8-pool-size=1',self,dest,op,String(n)],{encoding:'utf8',timeout:120000});
      if(ret.status!==0)throw Error(ret.stderr.slice(0,180));
      const data=JSON.parse(ret.stdout);
      results.push(data);
      return data;
    };
    if(n===25000){
      for(let i=0;i<3;i++){
        const [a,b]=i%2 ? [run('block'),run('whole')] : [run('whole'),run('block')];
        assert.equal(a.total.count,n);
        assert.deepEqual(a.total,b.total);
      }
    }else{
      const block=run('block');
      const independent = Array(9).fill(0);
      let ua=0, ub=0;
      for(let i=0;i<n;i++){
        if(i%13===0){
          if(i%5!==0)ua++;
          if(i%9!==0)ub++;
          continue;
        }
        const a=i%5===0 ? 2 : 0, b=i%9===0 ? 2 : 1;
        independent[3*a+b]++;
      }
      assert.deepEqual(block.total.cells,independent);
      assert.equal(block.total.orphan_a,ua);
      assert.equal(block.total.orphan_b,ub);
      assert.equal(block.total.count,n);
      assert.equal(block.total.unknown,Math.ceil(n/13));
      assert.equal(block.total.p95_a,.123456);
      assert.equal(block.total.p95_b,.4);
      assert.equal(block.total.longest_a,1);
      assert.equal(block.total.longest_b,1);
      assert.ok(/row limit/.test(run('whole').error));
    }
  }
  fs.writeFileSync(path.join(dest,'comparison.json'),JSON.stringify({node:process.version,results},null,2),{flag:'wx'});
  console.log(results.map(({op,n,elapsed_ms,peak_KiB,error})=>[op,n,elapsed_ms,peak_KiB,error??'ok']));
}
