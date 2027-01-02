// Sealed glass test room. Run under scripts/heavy.sh with an output directory.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const dir=process.argv[2];
mkdirSync(dir,{recursive:true});
const code=await build({bundle:true,write:false,format:"iife",define:{"import.meta.url":'"about:blank"',__roomFittings:"true"},entryPoints:["trials/forge-plate-scene.js"]});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS]});
try {
  const p=await browser.newPage({viewport:{width:960,height:640}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error"||/GL_INVALID|shader error/i.test(m.text()))errors.push(m.text().slice(-700))});
  await p.route("**/*",r=>r.abort());
  await p.addScriptTag({content:code.outputFiles[0].text});
  const movie=process.argv.includes("--frames");
  if(movie)await p.exposeFunction("record",(i,pic)=>writeFileSync(join(dir,String(i).padStart(3,"0")+".jpg"),Buffer.from(pic.split(",")[1],"base64")));
  const result=await p.evaluate(movie=>window.plateStudy(movie),movie);
  if(!movie){
  for(const [key,pic] of Object.entries(result.shots)) writeFileSync(join(dir,key+".png"),Buffer.from(pic.split(",")[1],"base64"));
  delete result.shots;
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  assert.equal(result.gl,0);
  assert.equal(result.hole,false);
  assert.equal(result.other,true);
  assert.ok(result.falling>0);
  assert.equal(result.restored,true);
  assert.equal(result.remaining,0);
  } else {
    assert.deepEqual(errors,[]);
    assert.equal(result.gl,0);
  }
} finally {await browser.close()}
