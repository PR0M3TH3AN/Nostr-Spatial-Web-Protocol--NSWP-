import * as T from "three";
import type {Blockout} from "./blockout.js";
import {cardPars,cardVertex} from "./plant-card-draw.js";
import {MirrorGround} from "./mirror-ground.js";
import {original} from "./catalog.js";

export type Disc={x:number;z:number;radius:number};
export type Bank=Disc&{y:number;surface?:Disc&{id:number;river:boolean;reach?:Disc[]}};
// Project the batch sphere from the mirrored eye through the water disc.
// Multiply by height instead of dividing at the horizon. The last term
// bounds the change in that distance anywhere inside the sphere.
export function reachesWater(eye:T.Vector3,bounds:T.Sphere,bank:Bank){
  const area=bank.surface!;
  return through(eye,bounds,bank,area)&&(!area.reach||area.reach.some(d=>through(eye,bounds,bank,d)));
}
function through(eye:T.Vector3,bounds:T.Sphere,bank:Bank,area:Disc){
  const h=bank.y-.09-eye.y,dx=area.x-eye.x,dz=area.z-eye.z;
  const p=bounds.center,r=area.radius+.65,y=p.y-eye.y;
  const x=h*(p.x-eye.x)-dx*y,z=h*(p.z-eye.z)-dz*y;
  return Math.hypot(x,z)<=r*y+bounds.radius*Math.hypot(h,Math.hypot(dx,dz)+r);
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
// No material hooks, shadows, fog, sky, water or visitors. Keep linear
// colour premultiplied by coverage. Clear sky to transparent black so
// bilinear and mip filtering soften the silhouette and colour together.
type Surface="land"|"solid"|"leaf"|"card";
function paint(kind:Surface,light:Record<string,T.IUniform>,stereo:boolean){
  const card=kind==="card",map=card||kind==="leaf";
  return new T.ShaderMaterial({
    uniforms:{...light,dye:{value:new T.Color()},picture:{value:null}},
    side:T.DoubleSide,
    vertexShader:`
      ${stereo?"uniform mat4 pairVP[2]; uniform vec3 pairEye[2]; varying float insideEye;":""}
      uniform vec3 toward,day,ambient,dye,rock,grass;
      varying float height;
      varying vec3 radiance;
      varying vec2 vMapUv;
      ${card?cardPars:""}
      void main(){
        vMapUv=uv;
        ${stereo?"int eyeIndex=gl_InstanceID & 1;":""}
        ${card?(stereo?"standCard(pairEye[eyeIndex]);":"standCard(cameraPosition);")+cardVertex:"vec3 transformed=position;"}
        vec4 q=vec4(transformed,1.);
        vec3 n=normal;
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
        ${kind==="land"?"ink=mix(rock,grass,smoothstep(.52,.91,n.y));":""}
        radiance=ink*(ambient+day*max(0.,dot(n,toward)));
        ${card?"radiance=ink*(ambient+day*.54);":""}
        height=(modelMatrix*q).y;
        ${stereo?`
        // Each adjacent pair of instances is one object, seen from
        // the two current eyes. Clip the inner edge of each viewport.
        vec4 clip=pairVP[eyeIndex]*(modelMatrix*q);
        float side=eyeIndex==0?-1.:1.;
        insideEye=clip.w+side*clip.x;
        gl_Position=vec4(.5*(clip.x+side*clip.w),clip.yzw);`:"gl_Position=projectionMatrix*modelViewMatrix*q;"}
      }`,
    fragmentShader:`
      varying float height;
      varying vec3 radiance;
      varying vec2 vMapUv;
      uniform sampler2D picture;
      uniform float clipLevel;
      ${stereo?"varying float insideEye;":""}
      void main(){
        if(height<clipLevel${stereo?"||insideEye<0.":""})discard;
        vec3 c=radiance;
        ${map?"vec4 tex=texture2D(picture,vMapUv); if(tex.a<.4)discard; c*=tex.rgb;":""}
        // A nearly horizontal strip of soil on the far side of a wave
        // can project over the entire horizon. Fade only the bottom of
        // terrain into the clear background, never a post or stone.
        ${kind==="land"?"float cover=smoothstep(.003,.14,height-clipLevel); gl_FragColor=vec4(c*cover,cover);":"gl_FragColor=vec4(c,1.);"}
      }`,
  });
}

type Source=T.Material & {color?:T.Color;map?:T.Texture;bankCard?:Record<string,T.IUniform>};

export class BankCamera {
  private scene=new T.Scene();
  private clear=new T.Color();
  private camera:T.CubeCamera;
  private copies=new WeakMap<T.Mesh,T.Mesh>();
  private ground=new MirrorGround();
  private stereo=false;
  private aperture?:Bank;
  private pairs=new Map<T.Mesh,T.InstancedMesh>();
  private used=new Set<T.Mesh>();
  private frusta=[new T.Frustum(),new T.Frustum()];
  private bounds=new T.Sphere();
  private light={
    pairVP:{value:[new T.Matrix4(),new T.Matrix4()]},
    pairEye:{value:[new T.Vector3(),new T.Vector3()]},
    clipLevel:{value:-1e6},
    toward:{value:new T.Vector3()},day:{value:new T.Color()},ambient:{value:new T.Color()},
    rock:{value:new T.Color()},grass:{value:new T.Color()},
  };
  private materials=new Map<string,T.ShaderMaterial>();
  constructor(target=new T.WebGLCubeRenderTarget(1)){
    this.camera=new T.CubeCamera(.035,48,target);
    this.camera.coordinateSystem=T.WebGLCoordinateSystem;
    this.camera.updateCoordinateSystem();
    this.scene.matrixWorldAutoUpdate=false;
  }
  dispose(){
    for(const m of this.materials.values())m.dispose();
    this.materials.clear();
    this.ground.dispose();
    for(const m of this.pairs.values())m.dispose();
    this.pairs.clear();this.used.clear();
  }
  private include(o:T.Mesh,kind:Surface,model:T.Group){
    const source=(Array.isArray(o.material)?o.material[0]:o.material) as Source;
    if(!source?.visible||!o.visible||!o.geometry.drawRange.count)return;
    const instances=o instanceof T.InstancedMesh;
    if(instances&&!o.count)return;
    const colors=!!o.geometry.attributes.color;
    const id=kind+(colors?"+":"")+(this.stereo?" pair":"");
    let material=this.materials.get(id);
    if(!material){
      material=paint(kind,this.light,this.stereo);
      material.vertexColors=colors;
      this.materials.set(id,material);
    }
    let copy=this.stereo?this.pairs.get(o):this.copies.get(o);
    if(this.stereo&&instances&&copy instanceof T.InstancedMesh&&
        (copy.instanceMatrix.array!==o.instanceMatrix.array||copy.instanceColor?.array!==o.instanceColor?.array)){
      copy.dispose();this.pairs.delete(o);copy=undefined;
    }
    if(!copy){
      if(this.stereo){
        const pair=new T.InstancedMesh(o.geometry,material,1);
        // A private divisor of two leaves the original batch untouched.
        // Share its CPU arrays, including any reordering by visibility.
        const twice=(a:T.InstancedBufferAttribute)=>new T.InstancedBufferAttribute(a.array,a.itemSize,a.normalized,2);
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
        if(source.color)u.dye.value.copy(source.color);
        else u.dye.value.setScalar(1);
        u.picture.value=source.map??null;
        if(source.bankCard)Object.assign(u,source.bankCard);
        shader.uniformsNeedUpdate=true;
      };
      if(!this.stereo)this.copies.set(o,copy);
    }
    copy.geometry=o.geometry;
    copy.material=material;
    const morph=o.geometry.morphAttributes.position;
    if(morph)copy.morphTargetInfluences=o.morphTargetInfluences??morph.map(()=>0);
    if(this.stereo&&copy instanceof T.InstancedMesh){
      this.used.add(o);
      copy.count=2*(instances?o.count:1);
      if(instances){
        copy.instanceMatrix.version=o.instanceMatrix.version;
        if(copy.instanceColor&&o.instanceColor)copy.instanceColor.version=o.instanceColor.version;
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
        !this.frusta.some((f,i)=>(!i||this.stereo)&&f.intersectsSphere(this.bounds)&&
          (!this.aperture||reachesWater(this.light.pairEye.value[i],this.bounds,this.aperture))))return;
    }
    this.scene.children.push(copy);
  }
  private collect(b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,range:number){
    const u=this.light,s=b.roomSun,f=b.roomFill;
    u.toward.value.subVectors(s.position,s.target.position).normalize();
    u.day.value.copy(s.color).multiplyScalar(Math.min(.98,s.intensity/Math.PI));
    u.ambient.value.copy(f.color).lerp(f.groundColor,.32).multiplyScalar(Math.min(.83,f.intensity/Math.PI));
    const palette=b.state.paint??original;
    u.rock.value.fromArray(palette.rock).multiplyScalar(.001);
    u.grass.value.fromArray(palette.grass).multiplyScalar(.001);
    for(const m of ground){
      const box=m.geometry.boundingBox;
      if(box&&box.distanceToPoint(this.camera.position)>range)continue;
      this.include(m,"land",model);
    }
    for(const m of b.captureObjects())this.include(m,"solid",model);
    for(const m of model.children)
      if(m instanceof T.Mesh&&(m.name==="forge-crags"||m.name==="forge-chosen-rocks"||m.name.startsWith("forge-object-")))this.include(m,"solid",model);
    for(const m of b.planting.batches.values()){
      if(m.userData.low)continue;
      const surface=m.material as Source;
      this.include(m,surface.bankCard?"card":surface.map?"leaf":"solid",model);
    }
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
    this.draw(r,b,model,ground,()=>{
      target.texture.mipmapsAutoUpdate=index===5;
      r.setRenderTarget(target,index);
      if(!r.autoClear||!r.autoClearColor||!r.autoClearDepth)r.clear();
      r.render(this.scene,this.camera.children[index] as T.Camera);
    },48);
  }
  // Render both eyes into one atlas with paired instances. Every
  // object gets both asymmetric projections on this very frame.
  plane(r:T.WebGLRenderer,target:T.WebGLRenderTarget,eyes:T.Camera[],bank:Bank,b:Blockout,model:T.Group,ground:Iterable<T.Mesh>,cull=true){
    this.aperture=cull?bank:undefined;
    this.camera.position.set(bank.x,bank.y,bank.z);
    this.light.clipLevel.value=bank.y-.091;
    const tiles=this.ground.collect(ground,this.camera.position,this.light.clipLevel.value);
    let calls=0;
    this.stereo=eyes.length===2;
    try{
      for(let i=0;i<eyes.length;i++){
        const eye=eyes[i],vp=this.light.pairVP.value[i];
        vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
        this.light.pairEye.value[i].setFromMatrixPosition(eye.matrixWorld);
        this.frusta[i].setFromProjectionMatrix(vp);
      }
      this.draw(r,b,model,tiles,()=>{
        r.setRenderTarget(target);
        if(!r.autoClear||!r.autoClearColor||!r.autoClearDepth)r.clear();
        const previous=r.info.autoReset?0:r.info.render.calls;
        r.render(this.scene,eyes[0]);
        calls=r.info.render.calls-previous;
      });
    }finally{
      this.stereo=false;this.aperture=undefined;
      for(const [source,pair] of this.pairs)if(!this.used.has(source)){
        pair.dispose();this.pairs.delete(source);
      }
      this.used.clear();
    }
    return calls;
  }
}
