// The approach to the Guard quarters. All coordinates are world millimeters.
import { normalize, type Recipe } from "./voxel/recipe.js";
import { fieldReader } from "./voxel/field.js";
import type { Block, Studio } from "./voxel/studio.js";
import { reshape, type Point } from "./voxel/sketch.js";
import { vanRoad, writeVan } from "./van-placement.js";
import { assetId, type Asset } from "./studio-assets.js";
import { tavern } from "./furniture-tavern.js";
import { cableReel, loadingPallets, windrow, yardLight } from "./yard-stock.js";

/** Beyond the steps the old poured road is still there: two courses of frost-heaved slabs with staggered joints.
 * Each bears into the roadbed at its low end. */
function road(s:Studio,top:(x:number,z:number)=>number) {
  for(const [side,from,lengths] of [[-1,19525,[2760,2380,3200]],[1,18690,[2710,2900,3110]]] as const){
    let z:number=from;
    for(const [k,d] of lengths.entries()){
      const i=k+6,edge=k?2000:1610,crest=Math.max(top(side*1000,z),top(side*1000,z+d))+i%3*9+38;
      s.blocks.push({type:"floor",finish:"gray",cladding:"panels",thickness:300,x:side<0?-edge:22,z,w:edge-22,d:d-22,
        y:Math.round(crest)-360,h:360,tint:[0x706f67,0x77776e,0x656561][(i+side+1)%3]});
      z+=d;
    }
  }
}

// A broken slab has two traced pieces over a darker continuous bed. The
// hairline runs out at both edges. No hanging chips or cuts in room walls.
function fracture(s:Studio,x:number,z:number,cx:number,cz:number,depth:number,wet:boolean) {
  const i=s.blocks.findIndex(b=>b.type==="floor" && b.x===x && b.z===z);
  if(i<0)throw Error("The approach slab is missing.");
  const slab=s.blocks[i],top=slab.y+slab.h,bed=top-depth;
  const X=x+slab.w,Z=z+slab.d;
  const split: [number,number,number][] = wet ? [
    [-760,-192,9],[-496,-42,12],[-362,-80,7],[-280,34,56],
    [-215,-184,177],[-98,-87,305],[32,-62,340],[145,-31,394],
    [261,-163,202],[306,64,99],[456,25,13],[669,189,8],[849,101,12],
  ] : [
    [-615,148,9],[-449,53,18],[-245,77,6],[-142,-86,83],
    [-34,-50,202],[134,-43,229],[221,57,75],[364,62,12],[567,236,7],
  ];
  const edge=(side:number):Point[]=>[
    [cx+(wet?-320:318)+side*5,z],
    ...split.map(([dz,shift,half]):Point=>[cx+shift+side*half,cz+dz]),
    [cx+(wet?296:161)+side*7,Z],
  ];
  const broken:Block={...slab,y:top-120,h:120,thickness:100};
  // Floors are at least 100 mm thick. Set the underside below the
  // depression and let the supporting bed meet it inside the joint.
  s.blocks[i]={...slab,h:bed-slab.y,thickness:100,tint:wet?0x393833:0x514a40};
  s.blocks.push(reshape(broken,[[x,z],...edge(-1),[x,Z]]),
    reshape(broken,[[X,z],...edge(1),[X,Z]]));
  // A shallow pool under the ragged rim. The intact halves conceal its
  // rounded margin, as a bank would in open ground.
  if(wet)s.marks!.push({kind:"pond",radius:510,points:[[cx,cz,bed+17]]});
}

function winter(s:Studio,top:(x:number,z:number)=>number) {
  // Reuse the dry grass and thorn canes of the hillside, with a fallen
  // branch design among them. Keep the gate and the driver's step clear.
  s.paint!.garden!.plantC={model:275,winterForm:3,height:58,seed:212};
  const plants=s.plants!;
  for(const [x,z,n] of [
    [-4190,11260,5],[-4130,13210,7],[-3880,15720,7],[-4930,18010,5],
    [-3370,19010,6],[-4660,21210,4],[-4490,24150,4],[-5310,26030,5],
    [9110,11090,6],[8530,14700,7],[6190,16590,4],[3870,20200,6],[3570,23670,5],
  ]){
    for(let i=0;i<n;i++){
      const a=i*2.4+z*.017,r=Math.sqrt(i)*207;
      plants.push({kind:i===0?"plantB":i===3?"plantC":"plantA",
        x:x+Math.round(r*Math.cos(a)),z:z+Math.round(r*1.41*Math.sin(a)),
        scale:38+(i*19+Math.abs(x))%51});
    }
  }
  // Windblown grit enters through the gaps. The existing gravel paint
  // stays exposed at the broken slab edges instead of covering the concrete.
  function scatter(kind:"sand"|"soil"|"mineral",radius:number,points:Point[]){
    s.marks!.push({kind,radius,...(kind==="mineral"?{facing:points.map(()=>2),softness:78}:{}),
      points:points.map(([x,z])=>[x,z,Math.round(top(x,z))])});
  }
  scatter("soil",540,[[2220,13740],[2150,17420],[1710,19250],[2080,24100],[2000,26700]]);
  scatter("sand",380,[[2700,14550],[2380,14600],[1990,14930]]);
  scatter("sand",320,[[-2750,17000],[-2030,17780],[-1820,18910]]);
  scatter("sand",470,[[3130,25100],[2460,25610],[2070,26170]]);
  // Two wheel ruts leave the concrete for the gravel road.
  for(const x of [-720,720])scatter("mineral",250,[[x,27380],[x+44,29750],[x+340,33170],[x+1100,36900]]);
}

export function guardYard(recipe:Recipe,includeVan=writeVan):Recipe {
  const world=structuredClone(recipe),s=world.studio!,{top}=fieldReader(recipe);
  road(s,top);
  fracture(s,-1610,19525,-940,20775,29,false);
  fracture(s,22,21400,1020,22650,40,true);
  winter(s,top);
  // A world holds 48 marks. The three faintest on the steps make room for the yard's five. Keep the oil stain
  // even when the survey crew's van isn't in this build.
  s.decals=s.decals!.filter(d=>!(d.size<360 && d.z>13500 && ["Hairline","Scuff","Damp"].includes(d.kind)));
  s.decals.push(
    ...[-720,720].map((x,i)=>({kind:"Scuff" as const,x,y:0,z:12050,size:1850,angle:i?89:92,
      normal:[0,1000,0] as [number,number,number],opacity:67,tint:0x201f19})),
    {kind:"Splatter",x:-2560,y:Math.round(top(-2560,23450)),z:23450,size:1240,angle:49,
      normal:[0,1000,0],soil:true,opacity:93,tint:0x10160e},
    {kind:"Crack",x:6500,y:0,z:11670,size:1980,angle:34,normal:[0,1000,0]},
    {kind:"Crack",x:-1050,y:-834,z:25700,size:1400,angle:127,normal:[0,1000,0]}
  );
  function place(model:Asset["model"],poses:Asset["poses"]){
    s.models!.push({model,poses,hash:assetId(model)});
  }
  place(loadingPallets(),[{x:5250,z:11180,y:0,yaw:5,scale:100,solid:1}]);
  place(tavern.barrel(),[{x:6240,z:10900,y:0,yaw:314,scale:100,solid:1}]);
  place(cableReel(),[{x:4330,z:11990,y:0,yaw:12,scale:100,solid:1}]);
  place(yardLight(),[{x:-2770,z:9800,y:0,yaw:63,scale:100,solid:1}]);
  place(windrow(),[
    {x:-2920,z:12100,y:0,yaw:86,scale:87},
    {x:7850,z:11720,y:0,yaw:91,scale:100},
    {x:1100,z:25450,y:-834,yaw:87,scale:91},
    {x:-3030,z:19250,y:Math.round(top(-3030,19250)),yaw:0,scale:100}
  ]);
  if(writeVan && includeVan){
    const spot={x:-3300,z:22100,yaw:0},road=vanRoad(spot,fieldReader(world).top);
    if(!road?.fits)throw Error("The Guard road no longer supports the van.");
    s.vans=[{...spot,y:road.y}];
  }
  return normalize({...world,format:undefined});
}
