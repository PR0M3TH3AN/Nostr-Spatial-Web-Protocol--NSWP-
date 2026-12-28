// nice -n 19 node --import tsx sites/forge/seed-survey.mjs 64 0 10
// Rotating settings by seed. Supply a fourth argument 0..287 to exhaust individual cells.
import {generateLandscape} from "./src/landscape-generation.ts";
import {terrainChoices} from "./src/landscape-world.ts";
import {identityCurve} from "./src/voxel/elevation-curve.ts";
import {fieldAt,hillsHeight} from "./src/voxel/field.ts";
import {entrance,checkArrival} from "./src/entities.ts";
import {checked} from "./src/library.ts";
import {recipeText} from "./src/voxel/recipe.ts";
const [side=64,first=0,count=5,cell]=process.argv.slice(2).filter(s=>s!=="--after").map(Number);
const make=process.argv.includes("--after")?(await import("./src/new-landscape.ts")).newLandscape:generateLandscape;
const stats={},errors={};
const add=(name,yes=true)=>{if(yes)stats[name]=(stats[name]??0)+1};
for(const kind of Object.keys(terrainChoices))for(let i=first;i<first+count;i++){
  const seed=i===29?4294967295:Math.imul(i,2654435761)>>>0;
  const n=cell??(i*101%288),flags=Math.floor(n/9);
  const options={erosion:flags&1?100:0,rivers:!!(flags&2),vegetation:!!(flags&4),
    sea:flags&8?4000:null,curve:flags&16?{...identityCurve(),scale:200,terraces:8}:undefined};
  const args=[seed,side,kind,[50,100,150][n%3],[20,60,100][Math.floor(n/3)%3],options];
  add("cases");
  try{
    const r=make(...args);
    const text=recipeText(r), copy=checked(JSON.parse(text));
    add("roundTripMismatch",text!==recipeText(copy));
    const h=(x,z)=>hillsHeight(r,x,z),sea=r.studio?.sea??-Infinity;
    const bare={...r,studio:undefined};
    const spawn=entrance(r.studio?.entities);
    const check=checkArrival(spawn,{height:h,water:()=>sea,clear:(x,y,z)=>fieldAt(bare,x,y+1600,z)>0},side*500,r.boundsMm[1],r.boundsMm[4]);
    add("wet",check.spots[0].y<sea);
    add("headInGround",fieldAt(bare,spawn.x,check.spots[0].y+1600,spawn.z)<=0);
    add("badFirst",!!check.spots[0].issue);
    add("badGroup",!check.ok);
    if(!check.ok && process.argv.includes("--after"))console.log("Incomplete",kind,i,seed,check.message);
    const heights=Array.from({length:1089},(_,k)=>h(Math.round((k%33-16)*side*1000/32),Math.round((Math.floor(k/33)-16)*side*1000/32)));
    const low=Math.min(...heights),high=Math.max(...heights);
    add("flat",kind!=="flat"&&high-low<1000);
    add("flood",heights.filter(y=>y<sea).length>980);
    add("clipped",low<=r.boundsMm[1]+250||high>=r.boundsMm[4]-250);
    const rivers=r.studio?.marks?.filter(m=>m.kind==="river")??[];
    add("requested",!!r.terrain.map&&options.rivers);
    add("missing",!!r.terrain.map&&options.rivers&&!rivers.length);
    add("uphill",rivers.some(m=>m.points.some((p,j)=>j&&p[2]>m.points[j-1][2])));
  }catch(e){
    add("throws"); errors[e.message]??=[kind,seed];
  }
}
console.log(side,first,JSON.stringify(stats),JSON.stringify(errors));
