// A bounded, two-pass reader for the MoonBit summary. No intermediate scores on stdout.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {start_rollup,push_rollup,rewind_rollup,finish_rollup} from './dist/engine.mjs';

function checked(message) {
  if (message) throw Error(message);
}

function* rows(file, header, hash) {
  const fd = fs.openSync(file, 'r');
  try {
    const meta = fs.fstatSync(fd);
    if (!meta.isFile() || meta.size > 512*1024*1024) throw Error('Expected a regular file of at most 512 MiB');
    const bytes = Buffer.allocUnsafe(65536);
    const utf = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
    let tail = '', first = true, total = 0;
    for (;;) {
      const n = fs.readSync(fd, bytes, 0, bytes.length, null);
      total += n;
      if (total > 512*1024*1024) throw Error('Growing input');
      if (n) hash.update(bytes.subarray(0,n));
      const text = tail + (n ? utf.decode(bytes.subarray(0,n), {stream:true}) : utf.decode());
      const entries = text.split('\n');
      tail = n ? entries.pop() : '';
      if (tail.length > 1024) throw Error('Physical row exceeds 1024 UTF-16 units');
      for (const raw of entries) {
        if (raw.length > 1024) throw Error('Physical row exceeds 1024 UTF-16 units');
        // Preserve data for the same MoonBit parser used in the ordinary mode.
        if (first) {
          if (raw.replace(/^\uFEFF/, '').replace(/\r$/, '') !== header) throw Error('Unexpected header');
          first = false;
        } else if (!/^[ \t\r]*$/.test(raw)) yield raw;
      }
      if (!n) break;
    }
  } finally {
    fs.closeSync(fd);
  }
}

function pass(acc, file, plan, size) {
  const left = createHash('sha256'), right = createHash('sha256');
  const a = rows(file, 'line,seq,truth,before,after', left);
  const b = rows(plan, 'line,seq,truth', right);
  let x = [], y = [], processed = 0;
  function flush() {
    if (!x.length) return;
    const err = push_rollup(acc, x.join('\n'), y.join('\n'));
    if (err) throw Error('Block starting at data record '+(processed+1)+': '+err);
    processed += x.length;
    x = []; y = [];
  }
  try {
    for (;;) {
      const p = a.next(), q = b.next();
      if (p.done !== q.done) throw Error('Mismatched input counts');
      if (p.done) break;
      x.push(p.value); y.push(q.value);
      if (x.length === size) flush();
    }
    flush();
  } finally { a.return(); b.return() }
  return [left.digest('hex'),right.digest('hex')];
}

// Files must remain immutable. Never mutate a summary object returned by the bridge.
export function rollup(file, tolerance, plan, size=512) {
  if (!Number.isInteger(size) || size<1 || size>1000) throw Error('Use a block size from 1 to 1000');
  if (typeof tolerance !== 'string' || tolerance.length>256) throw Error('Invalid tolerance');
  const acc = start_rollup(tolerance);
  const first = pass(acc,file,plan,size);
  checked(rewind_rollup(acc));
  const second = pass(acc,file,plan,size);
  if (first.some((v,i)=>v!==second[i])) throw Error('Input changed between passes');
  const report = JSON.parse(finish_rollup(acc));
  checked(report.error);
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file,tol,plan,size,...rest] = process.argv.slice(2);
  if (!file || !tol || !plan || rest.length) {
    console.error('node long.mjs scan.csv 0.30 plan.csv [block_rows]');
    process.exitCode=2;
  } else {
    try {
      const out = rollup(file,tol,plan,size===undefined?512:Number(size));
      process.stdout.write(JSON.stringify(out)+'\n');
    } catch (e) {
      console.error(e.code ? 'File or decoding error' : e.message);
      process.exitCode=1;
    }
  }
}
