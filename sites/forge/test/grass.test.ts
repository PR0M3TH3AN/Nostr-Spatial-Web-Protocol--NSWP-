import { expect, it } from "vitest";
import * as T from "three";
import { Grass, GrassField, grassBlades, grassDetail, grassRange } from "../src/grass.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import {highland,mineralColors} from "../src/geology.js";
import { original } from "../src/catalog.js";
import { groundMaterial } from "../src/weathering.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio, type Plant } from "../src/voxel/studio.js";
import { prepareRoots } from "../src/prepared-roots.js";

for (const xr of [false,true]) it(`keeps a prefix of identical curved blades in each ${xr?"stereo":"desk"} tier`, () => {
  const [outer,mid,near] = ([0,1,2] as const).map(level => grassBlades(undefined,level,xr));
  expect([outer,mid,near].map(g=>g.index!.count/3)).toEqual(xr ? [12,160,384] : [16,192,768]);
  const p = near.getAttribute("position"), n = near.getAttribute("normal"), flex = near.getAttribute("forgeFlex");
  expect(p.count).toBe(xr ? 576 : 1008);
  const color=near.getAttribute("color"), blade=near.getAttribute("grassBlade");
  let bent=0, dry=0, feet=0, tallest=0;
  for (let i=0; i<p.count; i+=2) {
    if (!blade.getX(i)) {
      feet++;
      dry+=blade.getY(i);
      expect(color.getY(i)).toBeGreaterThan(.22);
      expect(color.getY(i)).toBeLessThan(.4);
    } else if (blade.getX(i)===1) {
      expect(color.getY(i)).toBeGreaterThan(.8);
      if (p.getY(i)>.38) {
        expect(flex.getY(i)).toBe(-.5);
        tallest=Math.max(tallest,flex.getX(i));
      }
    }
    if (i && p.getY(i)>0 && p.getY(i)<p.getY(i-2)) bent++;
    const across = Math.hypot(p.getX(i)-p.getX(i+1),p.getZ(i)-p.getZ(i+1));
    expect(across).toBeGreaterThan(.0005);
    expect(across).toBeLessThan(.053);
    if (!blade.getX(i)) expect(across).toBeGreaterThan(.029);
    expect(n.getY(i)).toBeGreaterThan(.93);
    if (p.getY(i)<0) expect(flex.getX(i)).toBe(0);
    else expect(flex.getX(i)).toBeGreaterThan(0);
  }
  expect(bent).toBeGreaterThan(0);
  expect(dry).toBeGreaterThan(0);
  expect(dry/feet).toBeLessThan(.23);
  expect(tallest).toBeGreaterThan(.16);
  const limits = grassRange(xr);
  for (const [tier,limit] of [[2,limits.near],[1,limits.middle]] as const) {
    expect(grassDetail((limit-.01)**2,0,limits)).toBe(tier);
    expect(grassDetail((limit+.2)**2,tier,limits)).toBe(tier);
    expect(grassDetail((limit+.2)**2,0,limits)).toBe(tier-1);
    expect(grassDetail((limit+.36)**2,tier,limits)).toBe(tier-1);
  }
  for (const [lo,hi,limit] of [[outer,mid,limits.middle],[mid,near,limits.near]] as const) {
    for (const key of Object.keys(hi.attributes)) {
      const a = lo.getAttribute(key).array;
      expect(hi.getAttribute(key).array.slice(0,a.length)).toEqual(a);
    }
    const feet = hi.getAttribute("grassFoot");
    for (let i=lo.getAttribute("position").count;i<feet.count;i++) expect(feet.getW(i)).toBeLessThan(limit-.2);
  }
});

it("keeps straw local to a few neighbouring patches",()=>{
  const grass=new Grass(()=>{}), root={kind:"grass",matrix:new T.Matrix4()};
  const dry=(x:number,z:number)=>{
    root.matrix.makeTranslation(x,0,z);
    return grass.parameters(root,.96).b>1.065;
  };
  let patches=0, neighbours=0;
  for(let x=-30;x<30;x+=.5) for(let z=-30;z<30;z+=.5) {
    if (!dry(x,z)) continue;
    patches++;
    if (dry(x+.5,z)) neighbours++;
  }
  expect(patches).toBeGreaterThan(0);
  expect(patches).toBeLessThan(120*120*.2);
  expect(neighbours).toBeGreaterThan(patches*.5);
});

it("estimates slope from planted heights and respects the edge of a square", () => {
  const field = new GrassField(64);
  const plant = (x:number,z:number) => field.stamp({kind:"grass",matrix:new T.Matrix4().makeTranslation(x,155+.32*x,z)});
  for (let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) plant(i,j);
  const slope = new T.Color();
  field.slope(new T.Matrix4().makeTranslation(0,155,0).elements,slope);
  expect(slope.r).toBeCloseTo(.32,1);
  expect(slope.g).toBeCloseTo(0,2);
  plant(-32,-32);
  expect(field.data[0]).toBeGreaterThan(0);
  expect(field.data[(field.side-1)*4]).toBe(0);
  expect(field.data.at(-4)).toBe(0);
});

function setup() {
  const plants = new Planting(new T.Group(), new Wind()), land = groundMaterial();
  plants.grass.ground(land);
  const visible = () => Array.from(plants.batches.values()).filter(m=>m.visible && m.name==="forge-grass");
  const settle = (z=0,camera?:T.Camera) => {
    let frames = 0;
    do {
      plants.viewer(0,z,false,1.6,undefined,.016,camera);
      if (++frames > 500) throw Error("Grass still pending");
    } while (plants.grass.pending);
  };
  const shader = (mat:T.Material) => {
    const s = {...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(s,{} as T.WebGLRenderer);
    return s;
  };
  return { plants,land,visible,settle,shader };
}

it("changes only the drawing, including when a headset is put on and taken off", () => {
  const { plants,land,visible,settle,shader } = setup();
  const data = normalize({seed:31,studio:{...studio(),plants:[{kind:"grass",x:0,z:0},{kind:"grass",x:0,z:26000}]}});
  const before = JSON.stringify(data);
  plants.apply(data.studio!.plants,()=>0,original,()=>true);
  settle();
  const old = shader(land);
  expect(visible().reduce((total,m)=>total+m.count,0)).toBe(2);
  expect(old.fragmentShader).not.toContain("grassMap");
  plants.grassCover=true;
  settle();
  expect(visible()).toHaveLength(1);
  const patch=visible()[0], after=shader(land);
  expect(patch.geometry.index!.count/3).toBe(768);
  expect(patch.castShadow).toBe(false);
  expect(patch.material).toMatchObject({flatShading:false,transparent:false,depthWrite:true});
  const blades = shader(patch.material as T.Material);
  expect(blades.vertexShader).toContain("forgeWindAt(root)");
  expect(blades.vertexShader).toContain("grassFoot.xy");
  expect(blades.fragmentShader).toContain("normal *= faceDirection");
  expect(blades.fragmentShader).toContain("woodLeaf *");
  expect(after.fragmentShader).toContain("grassMix");
  expect(after.fragmentShader).toContain("grassGrain = textureGrad(coatNoise");
  // The ground under it keeps its own colour and its own light: no pale patch with a rim round a tuft.
  expect(Object.keys(after.uniforms).filter(k=>!(k in old.uniforms)).sort()).toEqual(["grassMap","grassWidth"]);
  expect(after.fragmentShader.split("void main")[1].match(/diffuseColor(\.rgb)?\s*\*?=[^;]*grassMix[^;]*;/g)).toEqual(["diffuseColor.rgb *= 1. + grassMix*(.5*grassGrain-.1*tuft.a);"]);
  expect(after.fragmentShader.match(/getShadow\( directionalShadowMap/g)?.length).toBe(old.fragmentShader.match(/getShadow\( directionalShadowMap/g)?.length);
  expect(blades.fragmentShader).toContain("irradiance *= max(.34,min(skyHere,woodSky))");
  for(const s of [blades.fragmentShader]){
    expect(s.match(/getShadow\( directionalShadowMap/g)).toHaveLength(5);
    expect(s.indexOf("sunHere = mix(sunHere, canopy")).toBeLessThan(s.indexOf("directLight.color *= sunHere;"));
    expect(s).toContain("getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal)");
    expect(s).toContain("directionalLight.color * (1.-sunHere)");
    expect(s).toContain("min(missing,sky*2.2)");
  }
  expect(old.fragmentShader).not.toContain("float canopy =");
  expect(after.fragmentShader).not.toContain("grassCell");
  expect(blades.fragmentShader).toContain("(vGrassLight) * toward");
  expect(blades.fragmentShader).not.toContain("float leaf =");
  expect(blades.uniforms.grassDry.value).toBe(0);
  expect(after.uniforms.grassMap.value.image.width).toBe(192);
  settle(0,new T.ArrayCamera());
  expect(visible()[0].geometry.index!.count/3).toBe(384);
  settle(0,new T.PerspectiveCamera());
  expect(visible()[0].geometry.index!.count/3).toBe(768);
  plants.grassCover=false;
  settle();
  expect(visible()).toHaveLength(2);
  expect(shader(land).fragmentShader).toBe(old.fragmentShader);
  expect(JSON.stringify(data)).toBe(before);
});

it("retains far colour while walking and clears it on erasing the last patch",()=>{
  const {plants,land,visible,settle,shader} = setup();
  const field:Plant[]=Array.from({length:603},(_,i)=>({kind:"grass",x:1000*(i%9-4),z:900*(Math.floor(i/9)-33)}));
  plants.grassCover=true;
  plants.apply(field,()=>4000,original,()=>true);
  settle(-28);
  const map=shader(land).uniforms.grassMap.value;
  const lastRow=4*(Math.floor((.5+29.7/64)*192)*192+96);
  expect(map.image.data[lastRow]).toBeGreaterThan(0);
  for (const z of [-22,-15,-5,0,12,22,28]) {
    settle(z);
    expect(visible().length).toBeLessThanOrEqual(3);
    expect(shader(land).uniforms.grassMap.value).toBe(map);
  }
  const empty = plants.stagePlants(prepareRoots([],undefined,()=>true,original),original);
  const step=empty.next();
  if (!step.done) throw Error("Empty stage should finish immediately");
  expect(shader(land).uniforms.grassMap.value).toBe(map);
  step.value();
  expect(visible()).toHaveLength(0);
  expect(shader(land).fragmentShader).not.toContain("grassMap");
});

it("uses one additional terrain sampler and no blade sampler or screen-door discard",()=>{
  const {plants,land,settle,shader,visible}=setup();
  const samplers=(s:T.WebGLProgramParametersWithUniforms)=>[s.vertexShader,s.fragmentShader].flatMap(stage=>
    Array.from(stage.matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g),m=>m[1].split(",")).flat());
  const off=samplers(shader(land));
  plants.grassCover=true;
  plants.apply([{kind:"grass",x:0,z:0}],()=>0,original,()=>true);
  const key=land.customProgramCacheKey();
  settle();
  expect(land.customProgramCacheKey()).toBe(key);
  const on=samplers(shader(land));
  expect(on.filter(name=>!off.includes(name))).toEqual(["grassMap"]);
  expect(on.length+1).toBeLessThanOrEqual(16); // Allow the sun's shadow.
  const blade=shader(visible()[0].material as T.Material);
  expect(samplers(blade)).toEqual([]);
  expect(blade.fragmentShader).not.toContain("discard;");
});

it("refreshes the field after a lift, a replacement and a cancelled staged planting",()=>{
  const {plants,land,settle,shader}=setup();
  const a:Plant={kind:"grass",x:0,z:0}, b:Plant={kind:"grass",x:8400,z:0};
  const ground=()=>4000;
  plants.grassCover=true;
  plants.apply([a],ground,original,()=>true);
  settle();
  const map=shader(land).uniforms.grassMap.value;
  const at=4*(96*192+96);
  const height=()=>{const d=map.image.data;return (d[at+1]*256+d[at+2])*255/(127*d[at])-128;};
  expect(height()).toBeCloseTo(4,2);
  plants.lift(new Map([[0,6000]]));
  settle();
  expect(height()).toBeCloseTo(6,2);
  const staged=plants.stagePlants(prepareRoots([b],ground,()=>true,original),original);
  staged.next(); // Never commit this staging job.
  settle();
  expect(height()).toBeCloseTo(6,2);
  expect(plants.swap([a],[b],new Set([a]),new Set([b]),new Map(),ground,original,()=>true,24,64)).toBe(true);
  settle();
  expect(map.image.data[at]).toBe(0);
  expect(map.image.data[at+25*4]).toBeGreaterThan(0);
});


it("gives a plant the chosen paint, hue and autumn",()=>{
  const {plants,land,visible,settle,shader}=setup();
  plants.grassCover=true;
  const paint={...original,finishes:{grass:{color:0x58875e}},garden:{grass:{hue:120}}};
  plants.apply([{kind:"grass",x:0,z:0}],()=>0,paint,()=>true);
  settle();
  const blade=shader(visible()[0].material as T.Material).uniforms;
  const {r,g,b}=new T.Color(0x58875e);
  expect(blade.grassTint.value.toArray()).toEqual([r,g,b]);
  const stem=visible()[0].geometry.getAttribute("grassBlade");
  expect(stem.getZ(0)).toBeCloseTo(-.5);
  expect(stem.getW(0)).toBeCloseTo(Math.sqrt(.75));
  expect(blade.grassDry.value).toBe(0);
  plants.grass.paint({...paint,season:288});
  expect(blade.grassDry.value).toBe(1);
  expect(blade.grassTint.value.r).toBeGreaterThan(r);
  plants.grass.paint({...paint,season:140});
  expect(blade.grassDry.value).toBe(0);
  expect(blade.grassTint.value.toArray()).toEqual([r,g,b]);
});

it("gives blades the colour of the moss they stand in, and leaves them green in snow",()=>{
  const {plants,visible,settle,shader}=setup();
  plants.grassCover=true;
  const blades=(cover:"moss"|"snow")=>({...original,geology:{...highland,cover}});
  plants.apply([{kind:"grass",x:0,z:0}],()=>0,blades("moss"),()=>true);
  settle();
  const tint=shader(visible()[0].material as T.Material).uniforms.grassTint.value as T.Color,moss=new T.Color(mineralColors.moss);
  const share=({r,g,b}:T.Color)=>[r/(r+g+b),b/(r+g+b)];
  share(tint).forEach((v,i)=>expect(Math.abs(v-share(moss)[i])).toBeLessThan(.05));
  plants.grass.paint(blades("snow"));
  expect(tint.g).toBeGreaterThan(1.2*Math.max(tint.r,tint.b));
});

for(const temporary of [false,true])it("returns the original grass after measuring "+(temporary?"a temporary stand":"a painted stand"),()=>{
  const {plants,land,visible,settle,shader}=setup();
  const patch:Plant={kind:"grass",x:0,z:0};
  const originalPlants:Plant[]=temporary?[{kind:"fern",x:0,z:0}]:[patch];
  plants.apply(originalPlants,()=>0,original,()=>true);
  settle();
  const before=shader(land).fragmentShader;
  expect(plants.grassCover).toBe(false);
  expect(plants.hasGrass).toBe(!temporary);
  const trial=plants.measureGrass(temporary?{roots:prepareRoots([patch],()=>0,()=>true,original),paint:original}:undefined)!;
  settle();
  expect(visible()[0].geometry.index!.count/3).toBe(768);
  expect(shader(land).fragmentShader).toContain("grassMap");
  trial.off();
  settle();
  expect(visible()).toHaveLength(0);
  expect(shader(land).fragmentShader).toBe(before);
  trial.release();
  settle();
  expect(plants.grassCover).toBe(false);
  expect(plants.hasGrass).toBe(!temporary);
  expect(visible()).toHaveLength(temporary?0:1);
  if(!temporary)expect(visible()[0].geometry.index!.count/3).toBe(24);
  expect(shader(land).fragmentShader).toBe(before);
  expect(originalPlants).toHaveLength(1);
});
