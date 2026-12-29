// node --import tsx sites/forge/furniture-sculpt.mjs [path to figures worktree]
// Offline authoring only. A desk per piece of stock. The shelf ships only
// checked Studio drafts and needs neither the other tree nor a mesh worker.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readDraft } from "./src/studio-model.ts";
import { modelTriangles } from "./src/studio-assets.ts";
import { validateCage } from "./src/studio-cage.ts";

const api = resolve(process.argv[2] ?? ".", "sites/forge/src/mesh/index.ts");
const { MeshDesk, PickIndex, evaluate, check, crossings } = await import(pathToFileURL(api).href);
const zero = [0,0,0], one = [1,1,1];
const smooth = ["modifier",["smooth",1]];
const all = ["select",{}], top = ["select",{facing:[0,1,0]}], bottom = ["select",{facing:[0,-1,0]}];
const station = (u, scale, delta=zero) => [u, delta, scale];
// Work from stable IDs. These are ordinary select + move operations, so a
// maker can still change any of the stations before applying subdivision.
function reshape(box, warp) {
  const desk=new MeshDesk();
  desk.run([box]);
  const commands=[box];
  desk.state.points.forEach((p,id)=>{
    const delta=warp(...p).map((v,i)=>v-p[i]);
    if(delta.some(Boolean)) commands.push(["select",{kind:"point",ids:[id]}],["move",delta]);
  });
  return [...commands,all];
}

function sculpt(name, build, glaze) {
  const parts=[];
  function edit(label, finish, ...commands) {
    const desk=new MeshDesk();
    desk.run([...commands, all, ["paint",0xffffff,finish]]);
    const mesh=evaluate(desk.state);
    function inspect(surface) {
      const {poles,...issues}=check(surface);
      const hits=crossings(surface);
      for (const [key,ids] of Object.entries(issues)) if(ids.length)
        throw Error(label+" "+key+" "+ids.join());
      if(hits.truncated || hits.faces.length) throw Error(label+" crossing");
    }
    inspect(mesh);
    // Export the evaluated surface, never feed quantised positions back
    // into the desk. Keep each set of four subdivision children together.
    const painted=mesh.faces.filter(Boolean);
    if(painted.some(f=>f.material!==finish)) throw Error(label+" needs one finish");
    const faces=painted.map(f=>f.v);
    if(faces.some(f=>f.length!==4)) throw Error(label+" needs quads");
    const smoothed=desk.state.modifiers.at(-1)?.[0]==="smooth";
    if(smoothed){
      const families=Map.groupBy(faces.splice(0),f=>f[2]);
      for(const ring of families.values()){
        if(ring.length!==4 || ring.some((f,i)=>f[1]!==ring[(i+1)%4][3]))
          throw Error(label+" needs four ordered children per face");
        faces.push(...ring);
      }
    }
    if(mesh.points.includes(null)) throw Error(label+" needs packed points");
    const vertices=mesh.points;
    const centre=[], size=[];
    for(let k=0;k<3;k++){
      const axis=vertices.map(p=>p[k]);
      const lo=Math.min(...axis), hi=Math.max(...axis);
      size.push(Math.max(2,Math.ceil((hi-lo)/2)*2));
      centre.push(Math.round((lo+hi)/2));
    }
    const points=vertices.map(p=>p.map((v,i)=>Math.round(1000*(v-centre[i])/size[i])||0));
    validateCage({points,faces});
    inspect({...mesh,points:points.map(p=>p.map((v,i)=>centre[i]+v*size[i]/1000))});
    const [x,y,z]=centre,[width,height,depth]=size;
    parts.push({id:parts.length+1,name:label,shape:"Box",finish:painted[0].material,x,y,z,width,height,depth,yaw:0,
      edits:[["Mesh",points.length,...points.flat(),...faces.flat()]]});
    return mesh;
  }
  build(edit);
  const {model}=readDraft(JSON.stringify({version:1,parts,next:parts.length+1,glaze}));
  const count=modelTriangles(model);
  if(count>=1500) throw Error(name+" over budget "+count);
  console.log(name,count,"triangles",JSON.stringify(model).length,"bytes");
  return model;
}

const armchair=sculpt("armchair", edit=>{
  // Club chair. Turn out each foot below a low hardwood apron.
  for(const x of [-309,309]) for(const z of [-283,283]){
    const dx=Math.sign(x)*13,dz=Math.sign(z)*11;
    edit("Tapered foot","Walnut",["box",[x,80,z],[79,160,79]],
      ["shape",1,[station(0,[.68,1,.68],[dx,0,dz]),station(1,one)]]);
  }
  edit("Apron","Walnut",["box",[0,166,-6],[734,101,696]],["crease",.81],smooth);
  edit("Seat bolster","Cloth",["box",[0,255,-1],[782,185,746],[2,1,2]],["crease",.21],smooth);
  edit("Sunken cushion","Cloth",["box",[0,387,54],[563,184,643],[4,1,4]],top,
    ["pull",[-34,479,41],277,[0,-126,-11]],["pull",[132,479,-39],163,[-10,-44,0]],
    ["pull",[19,479,367],210,[2,-24,21]],smooth);
  // Scoop the back from side to side and lean its crown away from the seat.
  const back=edit("Wing back","Cloth",["box",[0,638,-292],[770,748,214],[4,3,1]],
    ["shape",1,[station(0,[.89,1,.8],[0,0,61]),station(.45,one),station(1,[1.09,1,.83],[0,0,-89])]],
    ["shape",0,[station(0,one,[0,-75,106]),station(.5,one),station(1,one,[0,-75,106])]],
    ["pull",[-192,762,-160],211,[0,-26,-120]],
    ["pull",[192,762,-160],211,[0,-26,-120]],smooth);
  const cover=new PickIndex(back);
  for(const x of [-171,171]){
    const z=cover.ray([x,746,200],[0,0,-1]).at[2];
    edit("Tuft button","Old brass",["box",[x,746,z+4],[43,43,22]],smooth);
  }
  for(const s of [-1,1]){
    edit("Rolled arm","Cloth",["box",[s*325,463,42],[172,416,679],[1,3,3]],
      ["shape",1,[station(0,[.86,1,.93]),station(1/3,[.66,1,.97],[s*9,0,0]),
        station(2/3,[1.32,1,1.03],[s*15,37,0]),station(1,[1.21,1,1.04],[s*16,0,0])]],
      ["shape",2,[station(0,[1,1.21,1],[0,44,0]),station(.65,one,[0,-21,0]),station(1,one)]],smooth);
  }
});

const sack=sculpt("sack", edit=>{
  const body=reshape(["box",zero,[2,5,2],[2,5,2]],(x,y,z)=>{
    const k=y+2.5;
    const round=x*z ? [.87,.87,.74,.74,.68,.73][k] : 1;
    return [x*223*round,90*k,z*176*round];
  });
  const cloth=edit("Full sack","Linen",...body,
    ["shape",1,[station(0,[.98,1,1]),station(.2,[1.14,1,1.15],[0,-15,8]),
      station(.4,[1.17,1,1.28],[8,0,3]),station(.6,[1.09,1,1.07],[-8,0,-3]),
      station(.8,[.83,1,.81],[-15,12,9]),station(1,[.24,1,.24],[15,0,10])]],
    ["pull",[-237,180,3],137,[19,-36,32]],["pull",[-15,372,150],159,[44,-40,-61]],
    ["pull",[8,180,229],161,[-45,-33,20]],bottom,["crease",1],top,["crease",.82],smooth);
  // Woven mill stripes follow the filled surface up to the gathers.
  const picks=new PickIndex(cloth);
  for(const [offset,width] of [[-106,17],[-84,7]]) {
    const stripe=reshape(["box",zero,[1,16,1],[1,16,1]],(i,j,k)=>{
      const y=(j+8)*27+1;
      const x=(offset+width*i)*(1-.78*(y/433)**5)+17*Math.cos(y/84);
      const z=picks.ray([x,y,380],[0,0,-1]).at[2];
      return [x,y,z-1+10*k];
    });
    edit("Woven stripe","Cloth",...stripe);
  }
  // Flare the cloth above the binding, fold its edge back down inside.
  edit("Gathered mouth","Linen",["box",[15,451,10],[112,22,91],[2,1,2]],top,
    ["extrude",[-6,51,-7],[1.88,1,1.8]],["extrude",[0,6,0],[.84,1,.82]],
    ["extrude",[5,-43,5],[.49,1,.5]],all,
    ["pull",[-94,512,3],65,[23,42,13]],["pull",[9,514,92],64,[12,-30,-42]],smooth,["apply"],all,
    ["pull",[100,510,3],46,[-16,-10,5]],["pull",[-70,538,11],42,[11,-18,0]],
    ["pull",[63,505,76],57,[-5,12,-10]],["pull",[-36,514,-70],47,[8,-11,12]]);
  edit("Binding","Cloth",["box",[15,449,10],[139,37,115],[2,1,2]],["crease",.22],smooth);
  edit("Knot","Cloth",["box",[25,446,66],[50,41,44]],["turn",[0,0,1],29],smooth);
  for(const s of [-1,1])edit("Tie","Cloth",["box",[25,440,71],[19,12,21]],
    ["select",{facing:[0,-1,0]}],["extrude",[s*22,-23,30]],["extrude",[s*11,-32,39]],
    ["extrude",[s*16,-28,25],[1.46,1,1]],smooth);
});

const loaf=sculpt("loaf", edit=>{
  edit("Paddle","Walnut",["box",[0,12,0],[422,24,226],[3,1,2]],
    ["select",{facing:[1,0,0]}],["extrude",[29,0,0],[1,1,.89]],["extrude",[28,0,0],[1,1,.32]],
    ["extrude",[102,0,0],[1,1,1.17]],["extrude",[19,0,0],[1,1,.81]],
    all,["crease",.54],bottom,["crease",1],smooth);
  const dough=reshape(["box",zero,[4,2,2],[4,2,2]],(x,y,z)=>{
    const end=Math.abs(x)===2;
    const corner=y*z ? .79 : 1, radius=end ? .6 : 1;
    return [x*(end?83*corner:48),y===-1?22:68+y*83*corner*radius-(end?14:0),
      z*106*corner*radius];
  });
  const crust=edit("Loaf","Enamel",...dough,bottom,["crease",.58],smooth);
  const picks=new PickIndex(crust);
  for(const x of [-78,-1,78]){
    const score=reshape(["box",zero,[1,1,4],[1,1,4]],(i,j,k)=>{
      const w=k/2;
      const u=x+w*28+i*(35-32*w*w),z=68*w;
      const y=picks.ray([u,300,z],[0,-1,0]).at[1];
      return [u,y-3+22*j,z];
    });
    edit("Score","Linen",...score,smooth);
  }
},{color:0xb36228,rough:96,layers:[{noise:[0,56,53,70,0,0,40],
  ramp:[[0,0x6e2d0e],[100,0xffca77]],blend:"Normal",opacity:26}]});

writeFileSync(new URL("./src/furniture-sculpted.json",import.meta.url),
  JSON.stringify({armchair,sack,loaf}).replaceAll('},{"id"', '},\n{"id"')+"\n");
