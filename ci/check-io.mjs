import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=process.argv[2];
const execute=(cli,name,size=[])=>spawnSync(process.execPath,[
  '--v8-pool-size=1',cli+'.mjs','examples/'+name+'.csv','0.30','examples/plan.csv',...size
],{cwd:root,encoding:'utf8',timeout:30000});
const base=execute('cli','scan');
assert.equal(base.status,0);
const stats=JSON.parse(base.stdout).total;
assert.equal(stats.count,192);
for(const size of ['1','512','1000']){
  const out=execute('long','scan',[size]);
  assert.equal(out.status,0);
  assert.deepEqual(JSON.parse(out.stdout).total,stats);
  assert.equal(JSON.parse(out.stdout).paired,99);
}
for(const tool of ['cli','long']){
  const invalid=execute(tool,'omitted-line');
  assert.equal(invalid.status,1);
  assert.equal(invalid.stdout,'');
  assert.ok(invalid.stderr.trim());
}
console.log('I/O comparison and truncated input rejection passed');
