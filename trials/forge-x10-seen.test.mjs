// node --test --test-concurrency=1 trials/forge-x10-seen.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { counters } from "./forge-x10-count.mjs";
import { install } from "./forge-x10-probe.mjs";
const {bounds,pixels,part,report}=counters();

test("post-vertex triangles across instance slots, group offsets, clip edges and a separating corner",()=>{
  const points=new Float32Array([
    -.5,-.5,0,1, .5,-.5,0,1, .5,.5,0,1, -.5,.5,0,1,
    2,-.5,0,1, 3,-.5,0,1, 3,.5,0,1, 2,.5,0,1,
    -3,-.5,0,1, -2,-.5,0,1, -2,.5,0,1, -3,.5,0,1,
  ]);
  const eye=[64,0,64,64];
  assert.deepEqual(bounds(points,new Uint16Array([4,5,6,4,6,7]),4,6,3,eye),{inside:2,rect:[79,15,34,34]});
  const triangle=p=>bounds(new Float32Array(p),null,0,3,1,eye).inside;
  assert.equal(triangle([0,0,-3,1, 0,1,0,1, .5,0,0,1]),1);
  assert.equal(triangle([0,0,-3,1, 0,1,-3,1, .5,0,-3,1]),0);
  assert.equal(triangle([2,.9,0,1, .9,2,0,1, 2,2,0,1]),0);
  assert.equal(triangle([-2,-2,0,1, 2,-2,0,1, 0,3,0,1]),1);
});

test("reference raster counts a hidden box, half a box, leaf holes, glass and a box behind it",()=>{
  const w=32,h=32, ids=new Uint8Array(w*h*4), depth=new Float32Array(w*h).fill(1);
  const plane=pixels(w,h,true), list=[];
  function box(name,x,y,size,z,transparent=false,accept=()=>true){
    const d={name,object:name,transparent,pass:"eyes",part:name,id:list.length+1,triangles:2,inView:2,reads:[],fragments:0,seen:0,cover:0,saturated:0};
    list.push(d);
    const rgba=new Uint8Array(size*size*4);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++)if(accept(i,j)){
      const p=(y+j)*w+x+i, k=4*(j*size+i);
      rgba[k]++;
      if(z>=depth[p])continue;
      if(transparent)rgba[k+1]++;
      else {ids[4*p]=d.id;depth[p]=z;}
    }
    plane.add(d,rgba,[x,y,size,size]);
    return d;
  }
  const hidden=box("hidden",0,0,8,.8), half=box("half",8,0,8,.6);
  box("wall",0,0,12,.2);
  const leaf=box("leaf",16,0,8,.2,false,i=>i%2===0);
  const back=box("back",0,16,8,.6), glass=box("glass",0,16,8,.1,true);
  const image=plane.finish(ids,list);
  assert.equal(hidden.seen,0);assert.equal(hidden.cover,64);
  assert.equal(half.seen,32);assert.equal(leaf.cover,32);assert.equal(leaf.seen,32);
  assert.equal(glass.seen,64);assert.equal(back.seen,64);
  assert.equal(image[(h-1)*w*4],255);
  assert.notEqual(image[(h-17)*w*4],255);
  const result=report(list,[]);
  assert.deepEqual(result.worst.map(o=>o.name),["hidden"]);
  assert.equal(result.table.find(d=>d.part==="half").overdraw,1);
});

test("demand follows visible secondary readers and either eye rescues an object",()=>{
  const draw=(pass,object,seen,...reads)=>({pass,object,part:pass,reads,seen,cover:3,triangles:1,inView:1,fragments:3,saturated:0});
  const side=(pass,key,same)=>({pass,writes:[key],same});
  const answer=report([draw("eyes",1,0,3),draw("eyes",1,2,1),draw("mirror",2,1,2)],
    [side("mirror",1,true),side("shadow",2,false),side("cloud",3,false)]);
  assert.equal(answer.worst.length,0);
  assert.deepEqual(answer.sides.map(s=>s.waste),["identical redraw",null,"no visible consumer"]);
  assert.equal(answer.table.find(d=>d.part==="eyes").noPixelShare,.5);
  assert.equal(part("forge-cover-grass",true),"Grass");
  assert.equal(part("forge-glazing"),"Panes");
  assert.equal(part("forge-cedar",false),"Trees");
});

test("shader instrumentation keeps discard, vertex displacement and the original color in normal mode",()=>{
  class GL {
    SHADER_TYPE=1;VERTEX_SHADER=2;INTERLEAVED_ATTRIBS=3;
    getShaderParameter(s){return s.type;}
    shaderSource(s,text){s.code=text;}
    getAttachedShaders(p){return p;}
    transformFeedbackVaryings(p,names){this.names=names;}
    linkProgram(){}
  }
  const page={};
  new Function("WebGL2RenderingContext","window","("+install.toString()+")(null)")(GL,page);
  const g=new GL(), v={type:2},f={type:3};
  g.shaderSource(v,"void main(){gl_Position=wind(instanceMatrix);}");
  g.shaderSource(f,"layout(location=0) out highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nvoid main(){if(!leaf)discard;gl_FragColor=tint;}");
  g.linkProgram([v,f]);
  assert.deepEqual(g.names,["x10Clip"]);
  assert.match(v.code,/wind\(instanceMatrix\).*x10Clip=gl_Position/s);
  assert.match(f.code,/discard;gl_FragColor=tint;.*x10Original\(\);.*if\(x10Paint.a>0\./s);
});

test("Forge main bundle bytes match when trial files are excluded",async()=>{
  const options={entryPoints:["sites/forge/src/main.ts"],write:false,bundle:true,format:"esm",target:"es2022",
    minify:true,logLevel:"silent",metafile:true,define:{__x10Try:"true",__questTour:"true",__waterMirror:"true",__roomFittings:"true"}};
  const without=await build({...options,plugins:[{name:"no-trial",setup(b){
    b.onLoad({filter:/[/\\]trials[/\\]/},()=>({errors:[{text:"Trial dependency in release"}]}));
  }}]});
  const withTrial=await build(options);
  assert.equal(Object.keys(withTrial.metafile.inputs).some(k=>k.includes("trials/")),false);
  assert.ok(withTrial.outputFiles[0].contents.length>100000);
  assert.ok(Buffer.from(withTrial.outputFiles[0].contents).equals(without.outputFiles[0].contents));
});

test("side tables, layer totals and a hidden object are kept separate from the two-eye ranking",()=>{
  const draw=(pass,object,seen,transparent=false)=>({pass,object,name:"mesh "+object,part:pass,reads:[],seen,cover:4,triangles:2,inView:2,fragments:5,saturated:0,transparent});
  const rows=[draw("eyes",1,4),draw("eyes",2,3,true),draw("eyes",3,0),draw("shadow",4,0),draw("shadow",5,4)];
  const r=report(rows,[{pass:"shadow",writes:[1],part:"Shadows",same:null}]);
  assert.deepEqual(r.worst.map(o=>o.object),[3]);
  assert.deepEqual(r.sides[0].worst.map(o=>o.object),[4]);
  assert.equal(r.sides[0].totals.draws,2);
  assert.equal(r.sides[0].totals.noPixelShare,.5);
  const main=r.table.find(d=>d.part==="eyes");
  assert.equal(main.opaqueSeen,4);
  assert.equal(main.transparentSeen,3);
  assert.equal(main.wastedFragments,8);
  assert.equal(r.table.find(d=>d.part==="Panes").noPixelShare,null);
});

test("counts passes at draw time, separating depth-only passes from shaded fragments and final owners",()=>{
  const p=pixels(2,1,false);
  const draws=[true,false].map((depthOnly,i)=>{
    const d={id:i+1,depthOnly,transparent:false,pass:"eyes",part:"Walls and floors",object:i,cover:0,fragments:0,seen:0,saturated:0,triangles:3,inView:3,reads:[]};
    p.add(d,new Uint8Array([3,i?1:2,0,255,1,0,0,255]),[0,0,2,1]);
    return d;
  });
  p.finish(new Uint8Array([2,0,0,0,0,0,0,0]),draws);
  const r=report(draws,[]).table.find(t=>t.part==="Walls and floors");
  assert.deepEqual([r.passed,r.shaded,r.seen],[3,1,1]);
});
