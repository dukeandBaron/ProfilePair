// Run after moon build --target js --release, from the project root. Node 20+.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const raw=fn=>fs.readFileSync(fn,'utf8');
const code=raw('_build/js/release/build/bridge/bridge.js');
if(!/\bexport\s*\{[^}]*analyze_text[^}]*analyze_checked\s*\}/.test(code))throw Error('Expected analyze_text export in JS build');
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/engine.mjs',code);
const library= 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const html=raw('web/base.html').replace('/*#import*/',()=> 'import {analyze_text,analyze_checked} from "'+library+'";')
.replace('/*#data*/',()=>JSON.stringify(raw('examples/scan.csv')).replaceAll('<','\\u003c'))
.replace('/*#plan*/',()=>JSON.stringify(raw('examples/plan.csv')).replaceAll('<','\\u003c'))
.replace('/*#omitted*/',()=>JSON.stringify(raw('examples/omitted-line.csv')).replaceAll('<','\\u003c'))
.replace('/*#app*/',()=>raw('web/app.js'));
if (html.includes('/*#')) throw Error('Build markers left over');
fs.writeFileSync('dist/ProfilePair.html',html);
console.log('Compiled engine and self-contained offline viewer written in dist/.')
