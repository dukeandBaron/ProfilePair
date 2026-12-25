// Outputs UTF-8 JSON to stdout. Failures use stderr and nonzero exit codes.
import {analyze_text,analyze_checked} from './dist/engine.mjs';
import {readFileSync,statSync} from 'node:fs';
const [file,limit,plan,...extra]=process.argv.slice(2);
if(!file||!limit||extra.length) {console.error('node cli.mjs examples/scan.csv 0.30 [examples/plan.csv]');process.exit(2)}
function read(file){
  if(!statSync(file).isFile() || statSync(file).size>8000000)throw Error('Input must be a regular file up to 8 MB');
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file));
}
try {
  const src=read(file);
  const text=plan===undefined?analyze_text(src,limit):analyze_checked(src,limit,read(plan)), obj=JSON.parse(text);
  if(obj.error)throw Error(obj.error);
  process.stdout.write(text+'\n')
}catch(e){console.error(e.message);process.exitCode=1}
