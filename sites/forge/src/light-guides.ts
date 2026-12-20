import * as T from "three";
import { largeLimits } from "./regional-budget.js";
import type { Lamp } from "./voxel/studio.js";

const white=new T.Color(0xffffff);

function rangeWire() {
  const vertices: number[] = [];
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,b=(i+1)*Math.PI/24;
    const x=Math.cos(a),z=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
    vertices.push(x,0,z,u,0,v, 0,x,z,0,u,v, x,z,0,u,v,0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  return new T.LineSegments(g,new T.LineBasicMaterial({
    transparent:true,opacity:.65,depthWrite:false,toneMapped:false,fog:false,
  }));
}

// One screen-sized icon batch, independent of how many real lights are
// allocated by the lighting budget. Only the current selection gets a range.
export class LightGuides {
  readonly group=new T.Group();
  private readonly wire=rangeWire();
  private count=0;
  private readonly color=new T.Color();
  private readonly positions=new T.BufferAttribute(new Float32Array((largeLimits.lights+1)*3),3);
  private readonly colors=new T.BufferAttribute(new Float32Array((largeLimits.lights+1)*3),3);
  private readonly icons=new T.Points(new T.BufferGeometry(),new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec3 tint;
      void main(){
        tint=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=22.;
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float edge=length(p);
        if(edge>=1.)discard;
        float head=length(p+vec2(0.,.17))-.45;
        float stem=max(abs(p.x)-.21,abs(p.y-.34)-.19);
        float base=max(abs(p.x)-.14,abs(p.y-.64)-.05);
        float bulb=1.-smoothstep(-.05,.05,min(head,min(stem,base)));
        gl_FragColor=vec4(mix(vec3(.014),tint,bulb),1.-smoothstep(.88,1.,edge));
        #include <colorspace_fragment>
      }
    `,
  }));
  constructor(){
    this.group.name="forge-light-guides";
    this.group.visible=this.wire.visible=false;
    this.icons.geometry.setAttribute("position",this.positions);
    this.icons.geometry.setAttribute("color",this.colors);
    this.icons.frustumCulled=false;
    this.group.add(this.icons,this.wire);
  }
  update(lights:Lamp[],bulbs:{visible:boolean;position:T.Vector3}[]){
    let count=0;
    bulbs.forEach(({visible,position},i)=>{
      if(!visible)return;
      position.toArray(this.positions.array,count*3);
      this.color.setHex(lights[i].color).lerp(white,.4).toArray(this.colors.array,count*3);
      count++;
    });
    this.count=count;
    this.colors.needsUpdate=this.positions.needsUpdate=true;
  }
  select(position?:T.Vector3,lamp?:Pick<Lamp,"range"|"color">,preview=false){
    let count=this.count;
    if(preview && position && lamp){
      // Reuse the last slot for a live placement preview, even on a full map.
      position.toArray(this.positions.array,count*3);
      this.color.setHex(lamp.color).lerp(white,.4).toArray(this.colors.array,count*3);
      this.colors.needsUpdate=this.positions.needsUpdate=true;
      count++;
    }
    this.icons.visible=count>0;
    this.icons.geometry.setDrawRange(0,count);
    this.wire.visible=!!position&&!!lamp;
    if(position&&lamp){
      this.wire.position.copy(position);
      this.wire.scale.setScalar(lamp.range*.001);
      this.wire.material.color.setHex(lamp.color).lerp(white,.5);
    }
  }
}
