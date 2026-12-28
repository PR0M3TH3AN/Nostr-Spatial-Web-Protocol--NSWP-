import * as T from "three";
import { surfaceTile } from "./finishes.js";
import { FineWalls, panelDetail } from "./surface-detail.js";
import { presets } from "./surface-coats.js";
import { millerSkin } from "./surface-fabric.js";
import { handGeometry } from "./surface-samples.js";
import { falloffTable, thinBack, thinPass, thinProfiles } from "./surface-thin.js";

const captions = [
  ["Wood", "Stone", "Bare oak", "Skin"],
  ["Fine grain", "Soft joints", "Lacquered oak", "Backlit skin"],
];
const pitch=.36, rowHeight=.37, top=1.56, halfWidth=.755;
const centre=(column:number,row:number)=>new T.Matrix4().makeTranslation(
  (column-1.5)*pitch,top-row*rowHeight,.02);

// Two narrow text strips share one texture. The rest of the backing samples
// a solid corner of the same atlas. No text drawing during a visit.
function sign(){
  const canvas=typeof document==="undefined" ? null : document.createElement("canvas");
  if(canvas){
    canvas.width=1024;
    canvas.height=96;
  }
  const ctx=canvas?.getContext("2d");
  if(ctx){
    ctx.fillStyle="#182328";
    ctx.fillRect(0,0,1024,96);
    ctx.font="600 25px sans-serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    captions.forEach((row,j)=>row.forEach((text,i)=>{
      ctx.fillStyle=j?"#ffd798":"#edf1ec";
      ctx.fillText(text,512+(i-1.5)*pitch*512/halfWidth,24+48*j,234);
    }));
  }
  const texture=canvas && ctx ? new T.CanvasTexture(canvas) : null;
  if(texture)texture.colorSpace=T.SRGBColorSpace;
  const p:number[]=[],uv:number[]=[],index:number[]=[];
  for(let j=0;j<2;j++){
    const y=top-j*rowHeight;
    for(const label of [false,true]){
      const i=p.length/3, x=halfWidth;
      const lo=y+(label ? .144 : -.154),hi=y+(label ? .21 : .144);
      p.push(-x,lo,0,x,lo,0,x,hi,0,-x,hi,0);
      if(label)uv.push(0,.5-j*.5,1,.5-j*.5,1,1-j*.5,0,1-j*.5);
      else for(let k=0;k<4;k++)uv.push(.008,.75);
      index.push(i,i+1,i+2,i,i+2,i+3);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(p,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  const material=new T.MeshBasicMaterial({map:texture,color:texture?0xffffff:0x182328,toneMapped:false,fog:false});
  const mesh=new T.Mesh(geometry,material);
  mesh.name="Surface captions";
  return mesh;
}

// Local lamps keep each pair under the same light without modifying the
// host scene or changing the light count of any other material.
const varying=`
  varying vec3 point,face,eye;
  flat varying int sampleId;
`;
function vertex(skin=false){
  return varying+`
    ${skin?"attribute float depthMM; varying float thinDepth;":""}
    void main(){
      ${skin?"thinDepth=depthMM;":""}
      sampleId=gl_InstanceID;
      point=position;
      face=normal;
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
      eye=transpose(mat3(modelViewMatrix))*(-mv.xyz);
      gl_Position=projectionMatrix*mv;
    }
  `;
}
const output=`
  gl_FragColor=vec4(colour,1.);
  #include <colorspace_fragment>
`;
type Range=T.IUniform<T.Vector2>;

function panels(fine:FineWalls|null,range:Range){
  const lacquer=presets.lacquer;
  const material=new T.ShaderMaterial({
    toneMapped:false,
    uniforms:{
      tile:{value:surfaceTile()},fineRange:range,fineSheet:{value:null},
      fineStrength:{value:1},
      ...(fine && {fineKind:fine.uniforms.fineKind, fineFinish:fine.uniforms.fineFinish,
        plasterSlot:fine.uniforms.plasterSlot}),
      bump:{value:lacquer.bump/100},
      rough:{value:Math.max(.32,T.MathUtils.lerp(lacquer.rough/100,.27,lacquer.coat/100))},
    },
    vertexShader:vertex(),
    fragmentShader:varying+`
      uniform sampler2D tile;
      uniform float rough,bump;
      ${fine ? `#define FG_OVERLAY\nuniform float plasterSlot[${fine.uniforms.plasterSlot.value.length}];\n`+panelDetail.pars : ""}
      void main(){
        int column=sampleId%3;
        bool stone=column==1, targetWall=sampleId<3;
        // Place the first pair at one of the sheet's actual knots.
        vec2 plane=point.xy+(column==0 ? vec2(.06,.08) : vec2(.51,.052));
        vec2 texel=texture2D(tile,plane*.5).rg;
        vec3 wood=column==0 ? vec3(.28,.103,.044) : vec3(.45,.185,.068);
        vec4 diffuseColor=vec4(stone ? vec3(.32,.31,.28) : wood,1.);
        vec4 finishLight=vec4(.68,0.,0.,1.);
        float base=(stone ? texel.g : texel.r)*1.16;
        vec3 n=face;
        ${fine ? `
          vec3 vViewPosition=eye;
          float styleId=stone ? 4. : 3., surfaceKind=styleId;
          int coatSlot=0;
          ${panelDetail.base}
          base=mix(base,fineBody,fineClose);
          ${panelDetail.coordinates}
          ${panelDetail.sample}
          if(face.z>.5)n=normalize(vec3(-fineSlope*(column==2 ? bump : 1.),1.));
        ` : ""}
        vec3 l=normalize(vec3(-.72,.53,.64));
        vec3 colour=diffuseColor.rgb*base*(.31+.91*max(0.,dot(n,l)));
        if(column==2 && !targetWall){
          // Single Quest coat lobe. Move sideways to catch the softbox.
          vec3 h=normalize(normalize(eye)+normalize(vec3(.085,-.055,.75)-point));
          float nh=max(0.,dot(n,h)),a2=rough*rough*rough*rough;
          float q=nh*nh*(a2-1.)+1.;
          colour=colour*vec3(1.19,.87,.59)+vec3(.004*a2/(q*q));
        }
        ${output}
      }
    `,
  });
  const mesh=new T.InstancedMesh(new T.BoxGeometry(.334,.268,.026),material,6);
  mesh.name="Wood, stone and oak";
  for(let i=0;i<6;i++)mesh.setMatrixAt(i,centre(i%3,Math.floor(i/3)));
  return mesh;
}

function hands(range:Range){
  const profile=thinProfiles.hand;
  const material=new T.ShaderMaterial({
    toneMapped:false,
    uniforms:{
      skin:{value:new T.Color(millerSkin)},thinCurve:{value:falloffTable()},
      thinTint:{value:new T.Color(profile.colour).multiplyScalar(profile.strength)},
      thinScale:{value:profile.thickness/profile.distance},thinRange:range,
    },
    vertexShader:vertex(true),
    fragmentShader:varying+`
      #include <common>
      varying float thinDepth;
      uniform sampler2D thinCurve;
      uniform vec3 thinTint,skin;
      uniform vec2 thinRange;
      uniform float thinScale;
      void main(){
        vec3 n=normalize(face),v=normalize(eye);
        vec3 fill=vec3(.45,.2,.76)-point;
        vec3 colour=skin*(.15+3.*max(dot(n,normalize(fill)),0.)/dot(fill,fill))*RECIPROCAL_PI;
        vec3 lamp=vec3(0.,.07,-.44)-point;
        IncidentLight light;
        light.direction=normalize(lamp);
        light.color=vec3(1.,.92,.85)/dot(lamp,lamp);
        colour+=skin*light.color*max(dot(n,light.direction),0.)*RECIPROCAL_PI;
        float weight=(1.-smoothstep(.65,thinRange.x,length(eye)))*thinRange.y;
        if(sampleId==1 && weight>0.){
          ${thinBack(profile)}
          ${thinPass(profile)}
          colour+=light.color*thinTint*(RECIPROCAL_PI*back*pass*weight);
        }
        ${output}
      }
    `,
  });
  const mesh=new T.InstancedMesh(handGeometry(),material,2);
  mesh.name="Light through skin";
  for(let i=0;i<2;i++)mesh.setMatrixAt(i,centre(3,i));
  return mesh;
}

// Local tour only. Place the origin on the floor, with +Z towards the
// visitor. Borrow the builder's sheet if present. Explicit null is basic.
export function createSurfaceStop(source:FineWalls|"standalone"|null="standalone",pressure=0){
  const owned=source==="standalone";
  const fine=source==="standalone" ? new FineWalls() : source;
  const group=new T.Group();
  group.name="Surfaces";
  const range={value:new T.Vector2()};
  const board=sign(), wall=panels(fine,range), hand=hands(range);
  if(!owned && fine)wall.material.onBeforeRender=renderer=>fine.observe(renderer);
  // Establish culling bounds with both rows before lowering the instance counts.
  wall.computeBoundingSphere();
  hand.computeBoundingSphere();
  group.add(board,wall,hand);
  wall.count=3;
  let started=false,disposed=false;
  function update(pressure=0){
    if(disposed)return;
    const load=Number.isFinite(pressure) ? T.MathUtils.clamp(pressure,0,1) : 1;
    if(owned && fine?.preparing && load>=1){
      fine.set(false);
      started=false;
    }
    if(owned && fine && !started && load<.65){
      started=true;
      fine.set(true);
    }
    const budget=fine?.uniforms.fineRange.value;
    const gain=Math.min(1-load,budget?.y??0);
    range.value.set(Math.min(2.6-load*1.6,budget?.x??2.6),gain);
    // Admission follows pressure. The shared sheet can still be fading in.
    const show=gain>0 && (wall.count===6 || load<.65);
    const sheet=show && fine?.on ? fine.uniforms.fineSheet.value : null;
    wall.material.uniforms.fineSheet.value=sheet;
    wall.count=sheet ? 6 : 3;
    hand.count=sheet ? 2 : 1;
    board.geometry.setDrawRange(0,sheet ? 24 : 12);
  }
  update(pressure);
  return {
    group,update,
    get comparing(){return !disposed && hand.count===2;},
    dispose(){
      if(disposed)return;
      disposed=true;
      group.removeFromParent();
      group.clear();
      wall.material.onBeforeRender=T.Material.prototype.onBeforeRender;
      wall.material.uniforms.fineSheet.value=null;
      if(owned && fine){
        fine.set(false);
        fine.uniforms.fineSheet.value?.dispose();
        fine.uniforms.fineSheet.value=null;
      }
      board.material.map?.dispose();
      hand.material.uniforms.thinCurve.value.dispose();
      wall.dispose();
      hand.dispose();
      for(const mesh of [board,wall,hand]){
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
