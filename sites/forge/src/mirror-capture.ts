import * as T from "three";
import type {Blockout} from "./blockout.js";
import {cardPars,cardVertex} from "./plant-card-draw.js";
import {MirrorRoom,roomShader,type Receiver} from "./mirror-room.js";
import {MirrorGround} from "./mirror-ground.js";
import {ViewInstances} from "./visibility.js";
import {mirrorAirGLSL,mirrorAirVertex} from "./sky-horizon.js";
import {woodVertex} from "./wood-shade.js";
import {leafOf,turnedUp} from "./leaf-light.js";
import {leafFragment,leafVertex} from "./leaf-size.js";
import {questBudget} from "./quest-budget.js";

export type Disc={x:number;z:number;radius:number};
export type Bank=Disc&{y:number;surface?:Disc&{id:number;river:boolean;reach?:Disc[]}};
type FloodedKeep=((box:T.Box3,allDirections?:boolean)=>boolean)&{limit?:import("./mirror-exits.js").MirrorLimit};

// The mirror shader rejects every fragment below clipLevel. When the
// reflected eye is lower still, a ray must point upwards to contribute.
// For a perspective projection its world Y direction is a*x+b*y+c in
// NDC. Maximise over x to bound rows, including off-axis lenses and roll.
// Also keep the entire padded read window (water-windows.ts) on each side.
export function mirrorScissor(eyes:T.Camera[],width:number,height:number,clipLevel:number,windows?:T.Box2[]){
  const w=width/eyes.length;
  let left=width,bottom=height,right=0,top=0;
  for(let i=0;i<eyes.length;i++){
    const eye=eyes[i]!,p=eye.projectionMatrix.elements,m=eye.matrixWorld.elements;
    const box=windows?.[i];
    if(box?.isEmpty())continue;
    let low=box?.min.y??-1,high=box?.max.y??1;
    if(m[13]<clipLevel-.02&&p[11]===-1&&p[15]===0&&p[3]===0&&p[7]===0&&
        p[1]===0&&p[4]===0&&p[12]===0&&p[13]===0&&p[0]>0&&p[5]>0){
      const a=m[1]/p[0],b=m[5]/p[5],c=a*p[8]+b*p[9]-m[9];
      if(b<-.0001)high=Math.min(high,(Math.abs(a)+c)/-b);
      if(b>.0001)low=Math.max(low,-(Math.abs(a)+c)/b);
    }
    left=Math.min(left,w*(i+.5+.5*(box?.min.x??-1)));
    right=Math.max(right,w*(i+.5+.5*(box?.max.x??1)));
    bottom=Math.min(bottom,height*(.5+.5*low));
    top=Math.max(top,height*(.5+.5*high));
  }
  // Round outwards with a guard for rasterisation and float transforms.
  const x=Math.max(0,Math.floor(left)-4),y=Math.max(0,Math.floor(bottom)-4);
  const dx=Math.min(width,Math.ceil(right)+4)-x,dy=Math.min(height,Math.ceil(top)+4)-y;
  if(dx>0&&dy>0&&dx*dy<.92*width*height)return new T.Vector4(x,y,dx,dy);
}
// Project the batch sphere from the mirrored eye through the water disc.
// Multiply by height instead of dividing at the horizon. The last term
// bounds the change in that distance anywhere inside the sphere.
export function reachesWater(eye:T.Vector3,bounds:T.Sphere,bank:Bank){
  return intersectsWater(eye,bounds,bank,[]);
}
// Per eye, per capture. The projected radius multiplier depends only on
// the disc and the eye. Preserve the exact arithmetic at grazing angles.
function intersectsWater(eye:T.Vector3,bounds:T.Sphere,bank:Bank,scales:number[]){
  const area=bank.surface!;
  if(!through(eye,bounds,bank,area,scales,0))return false;
  if(!area.reach)return true;
  for(let i=0;i<area.reach.length;i++){
    if(through(eye,bounds,bank,area.reach[i],scales,i+1))return true;
  }
  return false;
}
function through(eye:T.Vector3,bounds:T.Sphere,bank:Bank,area:Disc,scales:number[],i:number){
  const h=bank.y-.09-eye.y,dx=area.x-eye.x,dz=area.z-eye.z;
  const p=bounds.center,r=area.radius+.65,y=p.y-eye.y;
  const x=h*(p.x-eye.x)-dx*y,z=h*(p.z-eye.z)-dz*y;
  const scale=scales[i]??=Math.hypot(h,Math.hypot(dx,dz)+r);
  return Math.hypot(x,z)<=r*y+bounds.radius*scale;
}
export const bankBytes=(side:number)=>6*(side*side*4+(4*side*side-1)/3*4); // depth + RGBA8 mip pyramid
export function bankTarget(side:number){
  const target=new T.WebGLCubeRenderTarget(side,{
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,depthBuffer:true,
  });
  target.texture.name="Forge bank";
  return target;
}

// The same instance matrices, tree pictures and triangles as the scene.
// No scene material hooks, sky, water or visitors. Keep linear
// colour premultiplied by coverage. Clear sky to transparent black so
// bilinear and mip filtering soften the silhouette and colour together.
/** "tree": a design of the plant library, with bark and twigs in one picture (leaf-size.ts). */
type Surface="land"|"solid"|"leaf"|"tree"|"card";
// The ground's colours without their grain: which material a slope has, the
// floor of the woods and what was painted by hand, from the very map the
// ground itself reads (weathering.ts). Under a wood on a plain green hill
// the dark feet of its trunks would stand out like battlements.
const landInk=`
      varying vec3 site;
      varying vec2 worn;
      uniform vec3 landCover,landEarth,landStone,landSand,landShore;
      uniform vec4 landSlopes,landPlain;
      uniform vec3 landKind; // how uneven its edges are, how dark its hollows, and where the snow begins
      uniform sampler2D landLayers;
      uniform bool landPainted;
      vec3 groundInk(){
        // On the average the grain takes a tenth off the wear, and this much off the slope.
        float exposure=.91*worn.x,up=site.z-.09*landKind.x,slope=1.-smoothstep(landSlopes.x,landSlopes.y,up);
        vec3 ink=mix(mix(landCover,landEarth,max(smoothstep(.04,.5,exposure),1.-smoothstep(landSlopes.z,landSlopes.w,up))),
          landStone,max(slope,smoothstep(.48,.95,exposure+.13*slope)))*(1.-.19*exposure);
        ink=mix(ink,vec3(.81,.87,.95),smoothstep(landKind.z-.64,landKind.z+.91,height)*smoothstep(.31,.83,site.z-.21*exposure));
        ink=mix(ink,landPlain.rgb,landPlain.a);
        if(!landPainted)return ink;
        ivec2 atlas=textureSize(landLayers,0);
        bool paged=atlas.x!=256,large=atlas.y%130==20;
        float width=paged?(large?640.:320.):64.;
        float extent=1.-smoothstep(width*.5,width*.5+.25,max(abs(site.x),abs(site.y)));
        vec2 cell=clamp((site.xy/width+.5)*(width*4.),vec2(.5),vec2(width*4.-.5)),pigment=cell+vec2(0.,256.);
        bool hand=atlas.y>atlas.x;
        if(paged){
          ivec2 tile=ivec2(cell)/128;
          vec4 slots=floor(texelFetch(landLayers,large?tile:ivec2(tile.x+10*tile.y,0),0)*255.+.5);
          vec2 local=cell-vec2(tile)*128.+vec2(1.,large?21.:2.);
          cell=slots.rg*130.+local;
          pigment=slots.ba*130.+local;
          hand=slots.b+slots.a>0.;
        }
        vec2 mask=texture2D(landLayers,cell/vec2(atlas)).ba;
        float needles=smoothstep(0.,1.,mask.x*1.55)*smoothstep(.18,.65,site.z)*extent;
        ink=mix(ink,mix(landEarth,vec3(.49,.245,.062),.46)*.8,.85*needles);
        // The strip that the water has just left, beside water that has painted one.
        float lies=height-waterLevel;
        ink=mix(ink,landShore*mix(.56,1.08,smoothstep(-.08,.17,lies)),step(.006,mask.y)*(1.-smoothstep(.08,.55,lies)));
        if(hand){
          vec4 painted=texture2D(landLayers,pigment/vec2(atlas))*extent;
          float total=dot(painted,vec4(1.));
          ink=ink*max(0.,1.-total)+(painted.r*landCover+painted.g*landEarth+painted.b*landStone+painted.a*landSand)/max(1.,total);
        }
        return ink*(1.-landKind.y*worn.y);
      }`;
// Clipping the wall below the waterline opens a view under it to distant
// terrain. Clip that view before generating the atlas mipmaps. Interpolate
// the intersection in homogeneous coordinates, separately for each eye.
const floodedVertex=`
uniform float waterLevel;
varying vec3 crossing;
vec3 roomCrossing(vec3 p,vec3 eye,float level){
  vec3 d=p-eye;
  return vec3(eye.xz*d.y+d.xz*(level-eye.y),d.y);
}
void forgeWay(vec3 p,vec3 eye){crossing=roomCrossing(p,eye,waterLevel);}
`;
const floodedFragment=`
uniform float waterLevel;
uniform vec4 bankRoom;
varying vec3 crossing;
float wallCover(float gap,float pixel){
  return smoothstep(0.,max(.000001,pixel),gap);
}
`;
function paint(kind:Surface,light:Record<string,T.IUniform>,stereo:boolean,flooded:boolean,room?:ReturnType<typeof roomShader>){
  const card=kind==="card",tree=kind==="tree",map=card||tree||kind==="leaf",land=kind==="land";
  return new T.ShaderMaterial({
    uniforms:{...light,dye:{value:new T.Color()},picture:{value:null}},
    side:T.DoubleSide,
    vertexShader:`
      ${stereo?"uniform mat4 otherProjection,otherView; uniform vec3 pairEye[2]; varying float insideEye;":""}
      uniform vec3 toward,skyward,day,over,under,dye;
      uniform float woodPower,crownPower;
      uniform vec3 rainDamp; // where the rain has made things wet, and how much
      ${room?.vertexPars??""}
      ${flooded?floodedVertex:mirrorAirVertex}
      ${woodVertex}
      varying float height;
      ${land?"attribute vec4 wear; varying vec3 site; varying vec2 worn;":""}
      #ifdef PLANT
      attribute vec3 forgeFade;
      varying vec3 dyed,softer; // its own color, and what a leaf gets on top (leaf-light.ts)
      #endif
      varying vec3 radiance;
      varying vec2 vMapUv;
      ${card?cardPars:""}
      void main(){
        vMapUv=uv;
        ${tree?leafVertex:""}
        ${stereo?"int eyeIndex=gl_InstanceID & 1;":""}
        ${card?(stereo?"standCard(pairEye[eyeIndex]);":"standCard(cameraPosition);")+cardVertex:"vec3 transformed=position;"}
        vec4 q=vec4(transformed,1.);
        ${card?"vec3 n=normalize(cardRight*cardAt.x*.56+cardUp*cardAt.y*.4+vec3(0.,.22,0.)+cardEye*.65);":"vec3 n=normal;"}
        vec3 ink=dye;
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        ink*=color.rgb;
        #endif
        #ifdef USE_INSTANCING_COLOR
        ink*=instanceColor;
        #endif
        #ifdef USE_INSTANCING
        q=instanceMatrix*q;
        n=mat3(instanceMatrix)*n;
        #endif
        n=mat3(modelMatrix)*n;
        n*=inversesqrt(max(.00001,dot(n,n)));
        ${land?"ink=vec3(1.);site=vec3(position.xz,normal.y);worn=wear.yz;":""}
        // The same light as in the scene, less of it inside a wood (wood-shade.ts).
        float dark=${land?"wear.x*woodPower":"0."};
        #ifdef PLANT
        dark=(1.-forgeOpen(forgeFade.y,forgeFade.z,transformed.y*length(instanceMatrix[1].xyz)))*woodPower;
        #endif
        dark=clamp(dark,0.,1.);
        float crown=${land?"wear.w*crownPower":"0."};
        float facing=dot(n,skyward),open=(1.-.72*dark)*(1.-.959*crown)*(1.-.15*crown);
        radiance=ink*(mix(under,over,.5+.5*facing)*open+
          day*((1.-.82*dark)*(1.-crown)*max(0.,dot(n,toward))));
        vec4 world=modelMatrix*q;
        vec3 place=world.xyz;
        ${room?.vertex??""}
        height=place.y;
        float damp=1.-.4*rainDamp.z*(1.-smoothstep(12.,15.5,distance(place.xz,rainDamp.xy)));
        radiance*=damp;
        #ifdef PLANT
        dyed=ink;
        softer=ink*(over-under)*(.5*(${turnedUp("facing")}-facing)*open*damp);
        #endif
        forgeWay(place,${stereo?"pairEye[eyeIndex]":"cameraPosition"});
        ${stereo?`
        // Each adjacent pair of instances is one object, seen from
        // the two current eyes. Clip the inner edge of each viewport.
        vec4 clip=projectionMatrix*(viewMatrix*world);
        if(eyeIndex==1)clip=otherProjection*(otherView*world);
        float side=eyeIndex==0?-1.:1.;
        insideEye=clip.w+side*clip.x;
        gl_Position=vec4(.5*(clip.x+side*clip.w),clip.yzw);`:"gl_Position=projectionMatrix*(viewMatrix*world);"}
      }`,
    fragmentShader:`
      varying float height;
      varying vec3 radiance;
      #ifdef PLANT
      varying vec3 dyed,softer;
      #endif
      varying vec2 vMapUv;
      uniform sampler2D picture;
      uniform float clipLevel;
      ${room?.fragmentPars??""}
      ${flooded?floodedFragment:mirrorAirGLSL}
      ${stereo?"varying float insideEye;":""}
      ${land?landInk:""}
      void main(){
        ${flooded?`vec2 inset=min(crossing.xy-bankRoom.xy*crossing.z,bankRoom.zw*crossing.z-crossing.xy);
        float gap=min(inset.x,inset.y),wallFade=wallCover(gap,fwidth(gap));
        if(gap<=0.)discard;`:""}
        if(height<clipLevel${stereo?"||insideEye<0.":""})discard;
        vec3 c=radiance;
        ${tree?"vec4 diffuseColor=vec4(1.);"+leafFragment.replace("textureGrad(map,","textureGrad(picture,")+"vec4 tex=diffuseColor; if(tex.a<.4)discard;":map?"vec4 tex=texture2D(picture,vMapUv); if(tex.a<.4)discard;":""}
        #ifdef PLANT
        vec3 own=dyed${map?"*tex.rgb":""};
        c+=softer*${tree?"float(blade)":leafOf("own")};
        #endif
        ${map?"c*=tex.rgb;":""}
        ${land?"c*=groundInk();":""}
        ${room?.fragment??""}
        ${flooded?"":"c=forgeMirrorAir(c);"}
        // A nearly horizontal strip of soil on the far side of a wave
        // can project over the entire horizon. Fade only the bottom of
        // terrain into the clear background, never a post or stone.
        ${land?"float cover=smoothstep(.003,.14,height-clipLevel); gl_FragColor=vec4(c*cover,cover);":"gl_FragColor=vec4(c,1.);"}
        ${flooded?"gl_FragColor*=wallFade;":""}
      }`,
  });
}

/** What a plant alone has, on each of its instances: the wood it stands in. */
const planted=(o:T.Mesh)=>{
  const fade=o.geometry.getAttribute("forgeFade");
  // The Studio shares the visibility sorter but only has a scalar dissolve.
  return o instanceof T.InstancedMesh && fade instanceof T.InstancedBufferAttribute && fade.itemSize===3;
};
// One air's own numbers, handed over by reference while there is one.
const airKeys=["airBase","airSun","airBreak","airShower","airLayer","airAxes","airBed","airCentre","airHeights","airEye"] as const;
const airless=()=>({airBase:{value:new T.Color()},airSun:{value:new T.Color()},airBreak:{value:new T.Color()},airShower:{value:new T.Vector2()},
  airLayer:{value:new T.Vector4(0,0,0,1)},airAxes:{value:new T.Vector4()},airBed:{value:new T.Vector4()},airCentre:{value:new T.Vector2()},
  airHeights:{value:new T.Matrix4()},airEye:{value:new T.Vector3()}});
type Source=T.Material & {color?:T.Color;emissive?:T.Color;emissiveIntensity?:number;map?:T.Texture;bankCard?:Record<string,T.IUniform>};

// A pair reads the same numbers as the batch it doubles, out of a buffer of its own. Three would send that whole at every change, with
// all the room it has for more copies: the walls' is over a megabyte for some hundred pieces. So each says which part is drawn.
const held=new WeakMap<T.InstancedBufferAttribute,{version:number;count:number;next:number;most:number}>();
/** A buffer of its own for both eyes, with the numbers of `of`. */
export function twice(of:T.InstancedBufferAttribute){
  const copy=new T.InstancedBufferAttribute(of.array,of.itemSize,of.normalized,2),h={version:-1,count:0,next:-1,most:0};
  held.set(copy,h);
  // Also after the first upload, which is always whole and leaves the part that was named.
  copy.onUpload(()=>{h.version=h.next;h.count=h.most;copy.clearUpdateRanges();});
  return copy;
}
/** What changed in the first `count` of `of` goes to the chip with the next picture. Nothing, if all of it is there. */
export function follow(copy:T.InstancedBufferAttribute,of:T.InstancedBufferAttribute,count:number){
  const h=held.get(copy);
  if(!h){copy.version=of.version;return;}
  if(h.version===of.version&&count<=h.count)return;
  h.next=of.version;h.most=count;
  copy.clearUpdateRanges();
  copy.addUpdateRange(0,count*copy.itemSize);
  copy.needsUpdate=true;
}
/** So many pictures a pair is kept that had no part in them: a look aside would otherwise give all its buffers back, and make them anew. */
const keepPairs=300;

export class BankCamera {
  private scene=new T.Scene();
  private clear=new T.Color();
  private camera:T.CubeCamera;
  private copies=new WeakMap<T.Mesh,T.Mesh>();
  private ground=new MirrorGround();
  private stereo=false;
  private aperture?:Bank;
  private windows?:T.Box2[];
  private readonly scales:number[][]=[[],[]];
  private aired=false;
  private dusk=new T.Color();
  private inverse=new T.Matrix4();
  private noAir=new T.Vector4(0,0,0,1);
  private pairs=new Map<T.Mesh,T.InstancedMesh>();
  private used=new Set<T.Mesh>();
  private readonly unused=new WeakMap<T.Mesh,number>();
  private frusta=[new T.Frustum(),new T.Frustum()];
  private bounds=new T.Sphere();
  private crown=new T.Box3();
  private floodedKeep?:FloodedKeep;
  private room=new MirrorRoom();
  private indoor?:"live"|"finished";
  private vp=new T.Matrix4();
  private light={
    otherProjection:{value:new T.Matrix4()},otherView:{value:new T.Matrix4()},
    pairEye:{value:[new T.Vector3(),new T.Vector3()]},
    clipLevel:{value:-1e6},bankRoom:{value:new T.Vector4()},
    toward:{value:new T.Vector3()},skyward:{value:new T.Vector3(0,1,0)},day:{value:new T.Color()},over:{value:new T.Color()},under:{value:new T.Color()},
    woodPower:{value:0},crownPower:{value:0},rainDamp:{value:new T.Vector3()},waterLevel:{value:0},plainAir:{value:new T.Vector4()},
    ...airless(),
    landCover:{value:new T.Color()},landEarth:{value:new T.Color()},landStone:{value:new T.Color()},landSand:{value:new T.Color()},landShore:{value:new T.Color()},landKind:{value:new T.Vector3()},
    landSlopes:{value:new T.Vector4()},landPlain:{value:new T.Vector4()},landLayers:{value:null as T.Texture|null},landPainted:{value:false},
  };
  private materials=new Map<string,T.ShaderMaterial>();
  /** Kinds of thing that have their program, and the first thing of each kind that has none yet, in the water's view or not. */
  private readonly made=new WeakSet<T.Material>();
  private readonly unmade=new Map<T.Material,T.Mesh>();
  private making?:{material:T.Material;program?:{isReady?():boolean;getUniforms?():unknown}};
  private readonly opened=new Set<boolean>();
  constructor(target=new T.WebGLCubeRenderTarget(1)){
    this.camera=new T.CubeCamera(.035,48,target);
    this.camera.coordinateSystem=T.WebGLCoordinateSystem;
    this.camera.updateCoordinateSystem();
    this.scene.matrixWorldAutoUpdate=false;
  }
  dispose(){
    for(const m of this.materials.values())m.dispose();
    this.materials.clear();this.unmade.clear();this.making=undefined;this.opened.clear();
    this.ground.dispose();
    for(const m of this.pairs.values())this.drop(m);
    this.pairs.clear();this.used.clear();
  }
  // Both eyes need the same face finish and paint, just as for a plant's fade.
  private twin(of:T.BufferGeometry,lanes:string[]){
    const g=new T.BufferGeometry();
    g.index=of.index;g.morphAttributes=of.morphAttributes;g.morphTargetsRelative=of.morphTargetsRelative;
    g.attributes={...of.attributes};
    for(const key of lanes){
      g.setAttribute(key,twice(of.attributes[key] as T.InstancedBufferAttribute));
    }
    g.userData.lanes=lanes;
    g.userData.of=of;
    return g;
  }
  private drop(pair:T.InstancedMesh){
    const g=pair.geometry;
    // Never the buffers it shares with the scene.
    if(g.userData.of){g.index=null;g.attributes=Object.fromEntries(g.userData.lanes.map((k:string)=>[k,g.attributes[k]]));g.dispose();}
    pair.dispose();
  }
  private omit?: (mesh:T.Mesh,terrain:boolean)=>boolean;
  private include(o:T.Mesh,kind:Surface,model:T.Group,b?:Blockout,receiver?:Receiver){
    const source=(Array.isArray(o.material)?o.material[0]:o.material) as Source;
    if(!source?.visible||!o.visible||!o.geometry.drawRange.count)return;
    const instances=o instanceof T.InstancedMesh;
    if(instances&&!o.count)return;
    const colors=!!o.geometry.attributes.color;
    const plant=planted(o),way=receiver&&this.indoor;
    const finish=!!way&&o.geometry.hasAttribute("finishKind");
    const skins=finish&&!!b?.skins.on&&o.geometry.hasAttribute(receiver==="wall"?"skinUp":"skinRow");
    const lanes=plant?["forgeFade"]:finish&&instances?skins?["finishKind","skinUp","skinDown"]:["finishKind"]:[];
    const id=kind+(colors?"+":"")+(plant?" plant":"")+(this.stereo?" pair":"")+(this.indoor?" flooded":"")+
      (way?way+receiver+(finish?" finish":"")+(skins?" paint":""):"");
    let material=this.materials.get(id);
    if(!material){
      material=paint(kind,this.light,this.stereo,!!this.indoor,way&&roomShader(way,receiver!,finish,skins));
      if(way)Object.assign(material.uniforms,this.room.bind(b!,model));
      material.vertexColors=colors;
      if(plant)material.defines.PLANT=1;
      this.materials.set(id,material);
    }
    let copy=this.stereo?this.pairs.get(o):this.copies.get(o);
    if(this.stereo&&instances&&copy instanceof T.InstancedMesh&&
        (copy.instanceMatrix.array!==o.instanceMatrix.array||copy.instanceColor?.array!==o.instanceColor?.array||
          (copy.geometry.userData.of??copy.geometry)!==o.geometry||
          (copy.geometry.userData.lanes?.length??0)!==lanes.length||
          lanes.some(k=>copy!.geometry.attributes[k]?.array!==o.geometry.attributes[k].array))){
      this.drop(copy);this.pairs.delete(o);copy=undefined;
    }
    if(!copy){
      if(this.stereo){
        const pair=new T.InstancedMesh(lanes.length?this.twin(o.geometry,lanes):o.geometry,material,1);
        // A private divisor of two leaves the original batch untouched.
        // Share its CPU arrays, including any reordering by visibility.
        if(instances){
          pair.instanceMatrix=twice(o.instanceMatrix);
          if(o.instanceColor)pair.instanceColor=twice(o.instanceColor);
        }else pair.instanceMatrix.meshPerAttribute=2;
        this.pairs.set(o,pair);
        copy=pair;
      }else copy=instances?new T.InstancedMesh(o.geometry,material,0):new T.Mesh(o.geometry,material);
      copy.matrixAutoUpdate=copy.matrixWorldAutoUpdate=false;
      copy.onBeforeRender=(_r,_s,_c,_g,m)=>{
        const source=(Array.isArray(o.material)?o.material[0]:o.material) as Source;
        const shader=m as T.ShaderMaterial,u=shader.uniforms;
        // Three uploads shared lighting and eye matrices on material
        // changes. Only force another upload for changed per-copy inputs.
        const dye=u.dye.value as T.Color,picture=source.map??null,glow=u.mirrorGlow?.value as T.Color|undefined;
        const lit=glow&&source.emissive?source.emissiveIntensity??1:0,e=source.emissive;
        const changed=(source.color?!dye.equals(source.color):dye.r!==1||dye.g!==1||dye.b!==1)||
          !!glow&&(glow.r!==(lit?e!.r*lit:0)||glow.g!==(lit?e!.g*lit:0)||glow.b!==(lit?e!.b*lit:0));
        if(!changed && u.picture.value===picture && !source.bankCard)return;
        if(source.color)dye.copy(source.color);
        else dye.setScalar(1);
        if(glow){
          if(lit)glow.copy(e!).multiplyScalar(lit);
          else glow.setScalar(0);
        }
        u.picture.value=picture;
        if(source.bankCard)Object.assign(u,source.bankCard);
        shader.uniformsNeedUpdate=true;
      };
      if(!this.stereo)this.copies.set(o,copy);
    }
    if(this.stereo&&lanes.length){
      copy.geometry.drawRange=o.geometry.drawRange;
      copy.geometry.boundingSphere=o.geometry.boundingSphere;
      for(const k of lanes)follow(copy.geometry.attributes[k] as T.InstancedBufferAttribute,
        o.geometry.attributes[k] as T.InstancedBufferAttribute,instances?o.count:1);
    }else copy.geometry=o.geometry;
    copy.material=material;
    const morph=o.geometry.morphAttributes.position;
    if(morph)copy.morphTargetInfluences=o.morphTargetInfluences??morph.map(()=>0);
    if(this.stereo&&copy instanceof T.InstancedMesh){
      this.used.add(o);
      copy.count=2*(instances?o.count:1);
      if(instances){
        follow(copy.instanceMatrix,o.instanceMatrix,o.count);
        if(copy.instanceColor&&o.instanceColor)follow(copy.instanceColor,o.instanceColor,o.count);
        if(!o.boundingSphere)o.computeBoundingSphere();
        copy.boundingSphere=o.boundingSphere;
      }else{
        if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
        copy.boundingSphere=o.geometry.boundingSphere;
      }
      copy.frustumCulled=false;
    }else if(instances&&copy instanceof T.InstancedMesh){
      copy.instanceMatrix=o.instanceMatrix;copy.instanceColor=o.instanceColor;
      copy.morphTexture=o.morphTexture;
      copy.count=o.count;
      copy.boundingSphere=o.boundingSphere;
      copy.frustumCulled=!!o.boundingSphere;
    }
    if(o.matrixAutoUpdate)o.updateMatrix();
    if(this.stereo&&!this.made.has(material)&&!this.unmade.has(material))this.unmade.set(material,copy);
    copy.matrixWorld.copy(o.matrix);
    for(let p=o.parent;p&&p!==model;p=p.parent){
      if(!p.visible)return;
      if(p.matrixAutoUpdate)p.updateMatrix();
      copy.matrixWorld.premultiply(p.matrix);
    }
    if(this.stereo||this.aperture){
      const owner=instances?o:o.geometry;
      if(!owner.boundingSphere)owner.computeBoundingSphere();
      this.bounds.copy(owner.boundingSphere!).applyMatrix4(copy.matrixWorld);
      if(this.bounds.center.y+this.bounds.radius<this.light.clipLevel.value||
        !this.frusta.some((f,i)=>(!i||this.stereo)&&!this.windows?.[i]?.isEmpty()&&f.intersectsSphere(this.bounds)&&
          (!this.aperture||intersectsWater(this.light.pairEye.value[i],this.bounds,this.aperture,this.scales[i]))))return;
      // A batch's sphere can span the entire room. Test its actual
      // wind-expanded crowns without touching the main view's ordering.
      // Preview edits bypass the bounds cache. Keep huge batches whole.
      const keep=this.floodedKeep;
      if(plant&&keep&&o instanceof ViewInstances&&o.frustumCulled&&o.count<=128&&
          !o.some(bound=>keep(bound.getBoundingBox(this.crown).applyMatrix4(copy!.matrixWorld))))return;
    }
    this.scene.children.push(copy);
  }
  private collect(b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,range:number){
    const u=this.light,s=b.roomSun,f=b.roomFill;
    u.toward.value.subVectors(s.position,s.target.position).normalize();
    u.day.value.copy(s.color).multiplyScalar(Math.min(.98,s.intensity/Math.PI));
    const fill=Math.min(.83,f.intensity/Math.PI);
    // Three.js takes the sky light's direction from where the light stands in the world, and it moves with the model.
    u.skyward.value.setFromMatrixPosition(f.matrixWorld).transformDirection(this.inverse.copy(model.matrixWorld).invert());
    u.over.value.copy(f.color).multiplyScalar(fill);
    u.under.value.copy(f.groundColor).multiplyScalar(fill);
    const {wood,leaves}=b.coatings.shade,{rain,airNow,hazeNow}=b.atmosphere,patch=rain.uniforms.rainPatch.value;
    u.woodPower.value=wood.uniforms.woodPower.value;
    u.crownPower.value=leaves;
    u.rainDamp.value.set(patch.x,patch.y,rain.damp);
    // A stored picture is looked at from many places: how much air lies before it isn't known.
    const air=this.aired?airNow:undefined,haze=this.aired?hazeNow:undefined;
    if(air)for(const key of airKeys)(u[key] as T.IUniform).value=air[key].value;
    else u.airLayer.value=this.noAir;
    if(haze){
      // Three.js lays its plain haze over the finished picture, in the screen's own colors.
      const {r,g,b}=this.dusk.copy(haze.color).convertLinearToSRGB();
      u.plainAir.value.set(r,g,b,haze.density*model.matrixWorld.getMaxScaleOnAxis());
    }
    else u.plainAir.value.w=0;
    // The mean of each material's grain in weathering.ts.
    const g=b.pigments,own=g.kind.x<0;
    u.landCover.value.copy(g.grass).multiplyScalar(own?.96:1);
    u.landEarth.value.copy(g.soil).multiplyScalar(.92);
    u.landStone.value.copy(g.rock);
    if(!own){
      if(g.kind.z<.5)u.landCover.value.lerp(g.carpet,.36);else u.landCover.value.copy(g.carpet);
      u.landCover.value.multiplyScalar(.885);
      u.landEarth.value.copy(g.sediment).lerp(g.soil,.15).multiplyScalar(1-.34*T.MathUtils.clamp(g.climate.y-.17,0,1));
      u.landStone.value.copy(g.bedrock).lerp(g.rock,.19).multiplyScalar(.9);
    }
    u.landSand.value.copy(g.sand).multiplyScalar(.97);
    u.landShore.value.copy(g.shore).multiplyScalar(.97);
    u.landKind.value.set(g.edges.value,own?0:.4,!own&&g.climate.x<25?g.climate.x:1e6);
    u.landSlopes.value.copy(g.slopes);
    const plain=b.plainColor;
    if(plain)u.landPlain.value.set(plain.r,plain.g,plain.b,1);else u.landPlain.value.w=0;
    u.landLayers.value=g.layers.value;
    u.landPainted.value=g.painted.value;
    for(const m of ground){
      const box=m.geometry.boundingBox;
      if(box&&box.distanceToPoint(this.camera.position)>range)continue;
      if(!this.omit?.(m,true))this.include(m,"land",model);
    }
    for(const m of b.captureObjects())this.include(m,"solid",model,b,m instanceof T.InstancedMesh?"wall":"slab");
    for(const m of model.children)
      if(m instanceof T.Mesh&&(m.name==="forge-crags"||m.name==="forge-chosen-rocks"||m.name.startsWith("forge-object-")))
        if(!m.name.startsWith("forge-object-")||!this.omit?.(m,false))
          this.include(m,"solid",model,b,m.name.startsWith("forge-object-")?"piece":undefined);
    for(const m of b.planting.batches.values()){
      if(m.userData.low)continue;
      const surface=m.material as Source;
      this.include(m,surface.bankCard?"card":surface.userData.twigs?"tree":surface.map?"leaf":"solid",model);
    }
  }
  // A new kind of thing in the water needs a program of its own, and walking into a room can bring eight at once. Made in the picture that
  // shows them, that picture waits for all. So one is begun in each picture, on the browser's own threads, also for what the water doesn't
  // show yet, and a thing joins its reflection once its program is there. All that the first picture of all shows is made in it, as ever.
  private prepare(r:T.WebGLRenderer,eye:T.Camera){
    const making=this.making,list=this.scene.children as T.Mesh[];
    const all=!this.opened.has(this.stereo)||typeof r.compile!=="function"||!r.extensions?.has?.("KHR_parallel_shader_compile");
    this.opened.add(this.stereo);
    if(all){
      for(const m of list)this.made.add(m.material as T.Material);
      for(const m of this.unmade.keys())if(this.made.has(m))this.unmade.delete(m);
      return;
    }
    if(making){
      if(making.program?.isReady?.()!==false){
        // Three's own first look at a finished program. It is quick by now.
        try{making.program?.getUniforms?.();}catch{/* said in the picture that shows it */}
        this.made.add(making.material);this.unmade.delete(making.material);this.making=undefined;
      }
    }else{
      const next=list.find(m=>!this.made.has(m.material as T.Material))??this.unmade.values().next().value;
      if(next){
        const material=next.material as T.Material;
        try{
          r.compile(next,eye,this.scene);
          this.making={material,program:(r.properties.get(material) as {currentProgram?:{isReady?():boolean}}).currentProgram};
        }catch{this.made.add(material);this.unmade.delete(material);}
      }
    }
    let n=0;
    for(const m of list)if(this.made.has(m.material as T.Material))list[n++]=m;
    list.length=n;
  }
  private draw(r:T.WebGLRenderer,b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,draw:()=>void,range=Infinity){
    const old=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
    const xr=r.xr.enabled,shadows=r.shadowMap.enabled,alpha=r.getClearAlpha();
    r.getClearColor(this.clear);
    try{
      this.collect(b,model,ground,range);
      r.xr.enabled=r.shadowMap.enabled=false;
      r.setClearColor(0,0);
      draw();
    }finally{
      this.scene.children.length=0;
      try{r.setClearColor(this.clear,alpha);r.setRenderTarget(old,face,level);}
      finally{r.xr.enabled=xr;r.shadowMap.enabled=shadows;}
    }
  }
  // Only the last face generates the rough levels. Keep this target
  // private until every direction is ready, including after an edit.
  face(r:T.WebGLRenderer,target:T.WebGLCubeRenderTarget,index:number,bank:Bank,b:Blockout,model:T.Group,ground:Iterable<T.Mesh>){
    this.camera.position.set(bank.x,bank.y,bank.z);
    this.camera.updateMatrixWorld();
    this.light.clipLevel.value=-1e6;
    this.light.waterLevel.value=-1e6;
    this.draw(r,b,model,ground,()=>{
      target.texture.mipmapsAutoUpdate=index===5;
      r.setRenderTarget(target,index);
      if(!r.autoClear||!r.autoClearColor||!r.autoClearDepth)r.clear();
      r.render(this.scene,this.camera.children[index] as T.Camera);
    },48);
  }
  // Render both eyes into one atlas with paired instances. Every
  // object gets both asymmetric projections on this very frame.
  plane(r:T.WebGLRenderer,target:T.WebGLRenderTarget,eyes:T.Camera[],bank:Bank,b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,cull=true,windows?:T.Box2[],omit?:(mesh:T.Mesh,terrain:boolean)=>boolean,keepLand?:(views:T.Frustum[])=>FloodedKeep|undefined,atlasClip?:T.Vector4){
    this.windows=windows;
    this.aperture=cull?bank:undefined;
    this.camera.position.set(bank.x,bank.y,bank.z);
    this.light.clipLevel.value=bank.y-.091;
    this.light.waterLevel.value=bank.y-.09;
    this.aired=true;
    const tiles=this.ground.collect(ground,this.camera.position,this.light.clipLevel.value,b.coatings.shade);
    let calls=0,triangles=0;
    this.omit=omit;
    this.stereo=eyes.length===2;
    try{
      const roof=b.water.lamps.uniforms.waterRoof.value;
      if(bank.surface?.id===-2&&roof.y>roof.x&&Math.abs(bank.y-.09-roof.x)<.001){
        const {x,y,z,w}=b.water.lamps.uniforms.waterRoom.value,t=roof.z;
        this.light.bankRoom.value.set(x+t,y+t,z-t,w-t);
        this.indoor=this.room.prepare(b,model);
      }
      if(this.stereo){
        this.light.otherProjection.value.copy(eyes[1].projectionMatrix);
        this.light.otherView.value.copy(eyes[1].matrixWorldInverse);
      }
      for(let i=0;i<eyes.length;i++){
        this.scales[i].length=0;
        const eye=eyes[i],vp=this.vp;
        vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
        this.light.pairEye.value[i].setFromMatrixPosition(eye.matrixWorld);
        // Narrow object selection without changing either texture projection.
        const window=windows?.[i];
        if(window&&!window.isEmpty()){
          const {min,max}=window, x=max.x-min.x,z=max.y-min.y;
          vp.premultiply(new T.Matrix4().makeScale(2/x,2/z,1).setPosition(-(min.x+max.x)/x,-(min.y+max.y)/z,0));
        }
        this.frusta[i].setFromProjectionMatrix(vp);
      }
      if(this.indoor&&keepLand){
        const keep=keepLand(this.frusta);
        if(keep){
          const limit=this.ground.interior?keep.limit:undefined;
          this.floodedKeep=limit?box=>limit.allows(box)&&keep(box):keep;
          this.ground.trim(box=>keep(box,true),keep,limit);
        }
      }
      this.draw(r,b,model,tiles,()=>{
        r.setRenderTarget(target);
        this.prepare(r,eyes[0]);
        const crop=atlasClip??(questBudget&&cull&&!target.scissorTest&&mirrorScissor(eyes,target.width,target.height,this.light.clipLevel.value,windows));
        // Clear the whole atlas before restricting draws. The transparent
        // sky and every mip level must start clean even after a head turn.
        if(crop||!r.autoClear||!r.autoClearColor||!r.autoClearDepth)r.clear();
        const now=r.info.render,before=r.info.autoReset?[0,0]:[now.calls,now.triangles];
        if(crop){
          const old=target.scissor.clone(),auto=r.autoClear;
          try{
            r.autoClear=false;
            target.scissor.copy(crop);target.scissorTest=true;
            r.setRenderTarget(target);
            r.render(this.scene,eyes[0]);
          }finally{
            r.autoClear=auto;
            target.scissor.copy(old);target.scissorTest=false;
          }
        }else r.render(this.scene,eyes[0]);
        calls=now.calls-before[0];triangles=now.triangles-before[1];
      });
    }finally{
      if(this.floodedKeep)this.ground.trim();
      this.floodedKeep=undefined;
      this.omit=undefined;this.stereo=this.aired=false;this.aperture=undefined;this.windows=undefined;this.indoor=undefined;
      // Two in a picture at the most: three looks through all it knows for each, and a whole room's pairs grow old in the same picture.
      let drops=2;
      for(const [source,pair] of this.pairs){
        const idle=this.used.has(source)?0:source.parent?(this.unused.get(source)??0)+1:keepPairs;
        if(idle<keepPairs||!drops){if(idle)this.unused.set(source,idle);else this.unused.delete(source);continue;}
        drops--;
        this.drop(pair);this.pairs.delete(source);this.unused.delete(source);
      }
      this.used.clear();
    }
    return {calls,triangles};
  }
}
