// Offline WebGL material studies. Same geometry, pose, seed and simulation
// on both sides. Run under the quick lock. No timings from pixel readback.
import {build} from 'esbuild';
import {chromium} from 'playwright-core';
import {SEALED, GRAPHICS} from './lib.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const dir=process.argv[2];
mkdirSync(dir,{recursive:true});
const code=await build({bundle:true,write:false,format:'iife',define:{'import.meta.url':'"about:blank"',__roomFittings:'true'},entryPoints:['trials/forge-material-scene.js']});
const browser=await chromium.launch({channel:'chrome',headless:true,args:[...SEALED(),...GRAPHICS]});
try {
 const p=await browser.newPage({viewport:{width:960,height:640}});
 const errors=[];
 p.on('pageerror',e=>{errors.push(String(e));console.error(e.message)});
 p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|shader error/i.test(m.text())){console.error(m.text().slice(-1400));errors.push(m.text())}});
 await p.route('**/*',r=>r.abort());
 await p.addScriptTag({content:code.outputFiles[0].text});
 const result=await p.evaluate(()=>window.study());
 assert.deepEqual(errors,[]);
 for(const [key,pic] of Object.entries(result.shots)) writeFileSync(join(dir,key+'.png'),Buffer.from(pic.split(',')[1],'base64'));
 delete result.shots;
 writeFileSync(join(dir,"measurements.json"),JSON.stringify(result,null,2));delete result.timing.rows;delete result.distant.rows;
 console.log(JSON.stringify(result));
 assert.ok(result.changed>500);
 assert.equal(result.leaks,0);
 assert.equal(result.gl,0);
}finally{await browser.close()}
