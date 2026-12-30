import { original } from "./catalog.js";
import { highland } from "./geology.js";
import { hillsHeight } from "./voxel/field.js";
import { clipCorner } from "./voxel/face-edit.js";
import { setLoft } from "./voxel/inn.js";
import { newRecipe, normalize, type Stroke } from "./voxel/recipe.js";
import { studio, type Block } from "./voxel/studio.js";

// Combined editable fixture. Deliberately separate from the signed comparison
// routes so switching diagnostics cannot contaminate Bellwater measurements.
export function ferryTrial(){
  const r=newRecipe(1129,640),s=studio();
  r.terrain.heightMm=0;
  s.surface="natural";
  s.sun=240;s.fill=115;s.azimuth=142;s.elevation=28;s.sky=0xb7d8e7;
  s.atmosphere={minutes:1010,clouds:38,scale:63,speed:28,haze:35,shadows:true};
  s.paint={...original,gray:0xebe0bb,grass:[145,280,82],rock:[390,375,350],
    soil:[244,144,87],cliff:35,bedding:80,water:"Glacier",geology:{...highland,snow:17000}};
  function ridge(x:number,z:number,radius:number,height:number,pitch:number,dx:number,dz:number){
    const stroke:Stroke={id:r.edits.length+1,op:height>0?"add":"dig",radiusMm:radius*1000,
      pointsMm:[[x*1000,4000,z*1000],[(x+dx)*1000,4000,(z+dz)*1000]],
      profile:{curve:"round",core:5,noise:24,scale:8000,form:height>0?"mountain":"glacier",
        height:Math.abs(height)*1000,pitchMm:pitch}};
    r.edits.push(stroke);
  }
  ridge(-230,-234,176,148,4000,-48,110);
  ridge(-112,-195,116,97,2000,-26,-95);
  ridge(194,-212,163,131,4000,-97,-47);
  ridge(230,150,135,72,4000,25,-116);
  ridge(-205,184,142,-44,4000,62,79);
  ridge(-156,-147,97,58,2000,-9,51);
  ridge(-78,-246,79,56,2000,99,-35);
  ridge(120,-227,99,53,2000,-45,82);
  const peak=hillsHeight(normalize(r),-230000,-234000);
  r.edits.push({id:r.edits.length+1,op:"dig",radiusMm:1400,pointsMm:[[-230000,peak,-234000],[-226000,peak,-229000]]});
  const inn:Block={type:"room",x:-4500,z:-14500,y:4000,w:9000,d:9000,h:3000,
    thickness:200,finish:"gray",tint:0xffdaa0,profile:"timber",door:"+Z",roof:true,trim:true,windows:true};
  setLoft(inn,true);
  s.blocks.push(inn);
  // The ridge shelter exercises the high-altitude foundation, a bevel,
  // and the far silhouette without baking a mesh into the sample.
  const summit=hillsHeight(normalize(r),104000,-204000);
  // It stands on a terrace dug into the slope, or the hillside would come up through its floor.
  r.edits.push({id:r.edits.length+1,op:"add",radiusMm:8000,pointsMm:[[104000,summit,-204000]],
    profile:{curve:"level",core:65,height:2000,noise:0,scale:2000}});
  s.blocks.push(clipCorner({type:"room",x:101000,z:-207000,y:summit+100,w:6000,d:6000,h:3100,
    thickness:220,finish:"gray",profile:"timber",windows:true,roof:true,base:3600,blend:2300},0,1350));
  s.lights.push({x:104000,y:summit+2100,z:-204000,color:0xffc078,power:6,range:4700});
  for(const [x,y,z,color] of [[-1800,5900,-8800,0xffac65],[2200,8700,-11500,0xffdb99],[0,6300,-4900,0xffae62]])
    s.lights.push({x,y,z,color,power:6,range:5200});
  s.marks=[
    {kind:"pond",points:[[-15100,-8500,3760],[-13200,9200,3760]],radius:6300,depth:1550,natural:true},
    {kind:"road",road:{surface:"dirt",line:"None",walk:0},radius:1150,points:[[0,-4900,0],[0,2300,0],[3500,12000,0],[18000,23500,0]]},
  ];
  s.plants=[];
  let seed=313;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=-24;i<25;i++)for(let j=-24;j<25;j++){
    if(Math.abs(i)<2 && Math.abs(j)<2 || rand()<.28)continue;
    const x=Math.round((i+rand()*.7)*12500),z=Math.round((j+rand()*.7)*12500);
    if((x < -65000 && z > 36000) || (z < -145000 && x < 248000) || (x > 160000 && z < 195000))continue;
    s.plants.push({kind:rand()<.84?"pine":"oak",x,z,scale:Math.round(75+rand()*115)});
  }
  return normalize({...r,studio:s});
}
