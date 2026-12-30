import {it,expect} from "vitest";
import {levelRecipe} from "../place-levels.js";
import {placeScene} from "../bake-place-scene.js";
import {fieldReader} from "../src/voxel/field.js";
import {x10} from "../src/x10-spots.js";
import {Landscape} from "../src/landscape.js";
import {Box3,Vector3,Matrix4} from "three";

it("stands on X10 with 30 cm wall clearance, outside props and above solid ground",async()=>{
  const r=await levelRecipe("guard"), field=fieldReader(r),{b,model,studio}=await placeScene(r);
  const plan=new Landscape(256);plan.compile(studio,[],()=>true);b.water.rebuild(plan,studio.paint!.water);
  const props:Box3[]=[];
  model.traverse(o=>{
    if(!o.name.startsWith("forge-object-") || !("isInstancedMesh" in o))return;
    const m=o as import("three").InstancedMesh;
    m.geometry.computeBoundingBox();
    for(let i=0;i<m.count;i++){
      const matrix=new Matrix4(); m.getMatrixAt(i,matrix);
      props.push(m.geometry.boundingBox!.clone().applyMatrix4(matrix));
    }
  });
  const checks=x10.map(({id,x,y,z})=>{
    const u=Math.round(x*1000),v=Math.round(z*1000),top=field.top(u,v)/1000;
    const ground=b.floor(x,z,y+.15,top<y+.15?top:-Infinity);
    const room=Array.from({length:16},(_,i)=>{
      const a=i*Math.PI/8,xx=x+.074*Math.sin(a),zz=z+.074*Math.cos(a);
      return b.bodyClear(xx,y,zz,1.9);
    }).every(Boolean);
    const eye=field(u,Math.round((y+1.6)*1000),v)>0;
    const body=new Box3(new Vector3(x-.15,y+.08,z-.15),new Vector3(x+.15,y+1.9,z+.15));
    const hits=props.filter(p=>p.intersectsBox(body));
    return {id,y,top,ground,room,eye,hits:hits.map(p=>p.min.toArray())};
  });
  for(const c of checks){
    expect(c.ground,c.id).toBeCloseTo(c.y,2);
    expect([c.room,c.eye,c.hits],c.id).toEqual([true,true,[]]);
  }
},60000);
