// Five deterministic trial builders. Their only inputs are the person's words and command replies.
export const orders={
  chapel:"a small chapel on the hill",
  cabin:"a ship's cabin",
  skylight:"a workshop with a skylight",
  hut:"a hut one can live in, by the river",
  friendly:"make this room friendlier",
};

export async function order(sentence,run){
  const key=Object.keys(orders).find(k=>orders[k]===sentence);
  if(!key)throw Error("Which building or room?");
  const ask=async(c,input={})=>{
    const a=await run(c,input);
    if(!a.ok)throw Error(key+" "+c+" "+a.error);
    return a;
  };
  const world=await ask("world");
  if(!world.firstPage.includes("survey"))throw Error("Missing the building guide");
  const limits=(await ask("kinds")).kinds.room.from_to;
  const survey=await ask("survey"),notes=[],missing=[],steps=[];
  const look=await ask("look",{x:0,z:0,within:32,kinds:["room","floor"]});
  let x=0,z=0,w=6,d=6,h=3,y,existing;
  const land=()=>ask("ground",{x,z,w,d});
  if(key==="chapel"){
    w=4.8;d=6.4;h=3.7;
    const centre=await land();
    for(const p of survey.points.sort((a,b)=>b.y-a.y)){
      x=p.x;z=p.z;
      const patch=await land();
      if(patch.free&&patch.highest-patch.lowest<1.1){
        notes.push("The centre reaches "+centre.highest+" m. Moved uphill to "+patch.highest+" m after checking the whole nave.");
        break;
      }
    }
  }
  if(key==="cabin"){
    w=5.6;d=4.6;h=2.45;
    const decks=look.pieces.filter(p=>p.kind==="floor"&&p.w>w&&p.d>d);
    if(decks.length!==1)throw Error("Which deck?");
    const deck=decks[0];
    x=deck.x;z=deck.z;
    const patch=await land();
    y=deck.top;
    notes.push("Bare ground would sink the cabin "+(y-patch.highest).toFixed(2)+" m into the ship. Used the deck surface at "+y+" m.");
  }
  if(key==="hut"){
    w=5.6;d=5.4;
    const r=survey.rivers[0];
    if(!r)throw Error("Which river?");
    const [u,v]=r.line[Math.floor(r.line.length/2)];
    x=u+w/2;z=v;
    const first=await land();
    if(!first.free){
      x+=r.radius+1.3;
      notes.push("The near wall touched "+(first.waterTo!==undefined?"water at "+first.waterTo+" m":"occupied land")+". Moved inland by "+(r.radius+1.3).toFixed(1)+" m.");
    }
  }
  if(key==="friendly"){
    const rooms=look.pieces.filter(p=>p.kind==="room");
    const here=survey.here;
    const around=here?rooms.filter(p=>Math.abs(here.x-p.x)<p.w/2&&Math.abs(here.z-p.z)<p.d/2):[];
    if(rooms.length!==1&&around.length!==1)throw Error("Which room?");
    existing=around[0]??rooms[0];
    ({x,z,w,d,h,y}=existing);
    if(w<5.6||d<5.6||existing.door!=="+Z")throw Error("Choose the seating corner.");
  }
  const ground=await land();
  if(!ground.free&&y===undefined)throw Error("I need a clear, dry site.");
  y??=ground.highest+.08;
  const pos=(dx,dz,dy)=>({x:x+dx,z:z+dz,y:y+dy});
  const oak="#785138",brass="#d6a550",cream="#e7d5ae",blue="#376880";
  function block(dx,dz,dy,w,d,h,color=oak,cladding="none"){
    steps.push({do:"place",kind:"floor",set:{...pos(dx,dz,dy),w,d,h,finish:"gray",color,cladding}});
  }
  const use=(asset,dx,dz,dy,set={})=>steps.push({do:"use",asset,set:{...pos(dx,dz,dy),...set}});
  const glow=(dx,dz,power=16,color="#ffedce")=>use("light",dx,dz,2.12,{range:5,power,color});
  const models=new Map();
  async function find(id){
    if(!models.has(id)){
      const a=await ask("search",{category:"library",query:"store:"+id});
      const found=a.results.find(r=>r.asset==="store:"+id);
      models.set(id,found);
      if(!found)missing.push(id);
    }
    return models.get(id);
  }
  async function put(id,dx,dz,dy=0,turn=0){
    const m=await find(id);
    if(!m)return;
    use(m.asset,dx,dz,dy,{turn});
    return m.size;
  }
  const opening=(wall,offset,w=1.45,h=1.24,sill=1)=>({wall,offset,w,h,sill});
  const walls=["-X","+X"];
  const set={x,z,w,d,h,y,door:"+Z",thickness:.2,style:"timber",roof:"gable",trim:true,
    openings:walls.map(side=>opening(side,0)),finish:"gray",color:cream,
    surfaces:[{on:"floor",finish:"gray",pattern:"boards",color:"#ae8867"}]};
  if(!existing){
    if(key!=="cabin")set.base=Number((y-ground.lowest).toFixed(3));
    steps.push({do:"place",kind:"room",set});
  }
  if(key==="chapel"){
    const entry=await ask("ground",{x,z:z+d/2+.35,w:1.5,d:.6});
    if(y-entry.lowest>.2)set.steps=y-entry.lowest;
    set.pitch=48;
    if(!(await ask("search",{query:"bell",category:"library"})).results.length){
      missing.push("chapel bell");
      notes.push("Left the belfry open. Specified a fixed brass bell under 500 mm and 1,200 triangles.");
    }
    set.openings=walls.flatMap(side=>[-1.65,0,1.65].map(q=>opening(side,q,.65,2,1.14)));
    const crest=h+Math.min(3,w*set.pitch/100)+.18;
    block(0,2.65,crest-.72,.86,.86,.83,cream);
    for(const i of [-1,1])for(const j of [-1,1])block(.32*i,2.65+.32*j,crest+.11,.14,.14,.82);
    block(0,2.65,crest+.93,1,1,.16,blue);
    const cross=(z,a)=>{
      block(0,z,a,.13,.13,1.13,brass);
      block(0,z,a+.7,.74,.15,.13,brass);
    };
    cross(2.65,crest+1.09);cross(-2.85,1.07);
    block(0,-2.38,0,1.66,.62,.88,cream);
    for(const i of [-1,1])for(const q of [-.78,.47,1.72]){
      block(i*1.35,q,0,1.38,.4,.46);
      block(i*1.35,q+.21,.46,1.38,.12,.44);
    }
    glow(0,-1.7);glow(0,1.25,12);
  }
  if(key==="cabin"){
    set.roof="flat";set.color="#bf9266";
    set.surfaces.push({on:"ceiling",finish:"gray",pattern:"boards",color:"#d8c19c"});
    set.openings=[-1.5,0,1.5].map(q=>opening("-Z",q,.74,.74,1.18));
    for(const q of [-1.84,0,1.84])block(0,q,h-.17,w-.4,.18,.17,oak,"boards");
    if(!await put("bunk",-1.34,-1.43))block(-1.34,-1.43,0,2.06,1,.52,blue);
    if(!await put("trunk",-1.53,.68))block(-1.53,.68,0,1,.5,.57);
    const desk=await put("desk",1.39,-1.38);
    if(!desk)block(1.39,-1.38,0,1.5,.74,.8);
    await put("lamp",1.8,-1.4,desk?.h??.8);
    await put("chair",1.25,-.36,0,180);
    glow(1.3,-.76);glow(-1.4,.4,10,"#d2e5ff");
  }
  if(key==="skylight"){
    delete set.base;
    if(world.cuts){
      set.cuts=[{on:"ceiling",depth:-.18,points:[[2,2],[4,2],[4,4],[2,4]]}];
      const test=await run("build",{job:key,steps,try:true});
      if(!test.ok)notes.push(test.error+" Switched to a flat roof.");
      set.roof="flat";
    }else{
      notes.push("No ceiling cut here. Framed the opening with four separate panels.");
      set.roof="none";
      for(const i of [-1,1]){
        block(2*i,0,h,2,6,.18,blue);
        block(0,2*i,h,2,2,.18,blue);
      }
    }
    for(const i of [-1,1]){
      block(1.08*i,0,h-.14,.16,5.6,.14);
      block(0,1.08*i,h-.14,2,.16,.14);
    }
    for(const i of [-1,1]){
      if(!await put("desk",i*.75,-1.61))block(i*.75,-1.61,0,1.5,.8,.82);
      if(!await put("crate",i*2.12,.65))block(i*2.12,.65,0,.84,.55,.69);
    }
    block(0,-2.68,1.07,3.3,.14,1.08,blue);
    for(let i=-3;i<=3;i++){
      block(i*.42,-2.53,1.34,.1,.16,.54,oak);
      block(i*.42,-2.5,1.69,.28,.14,.18,brass);
    }
    glow(0,-1.28,11,"#e3efff");
  }
  if(key==="hut"){
    set.pitch=39;
    set.openings=[opening("-X",.74),opening("+Z",-1.65,1.1)];
    if(!await put("bed",-1.38,-1.9))block(-1.38,-1.9,0,2.1,1,.54,cream);
    if(!await put("stove",1.94,-1.84))block(1.94,-1.84,0,.8,.84,1.05);
    block(1.94,-1.84,3,.39,.39,1.54,"#57524b");
    if(!await put("trunk",-.85,-.93))block(-.85,-.93,0,1,.55,.45);
    const table=await put("table",-1.45,.91);
    if(!table)block(-1.45,.91,0,1.5,.8,.75);
    await put("lamp",-1.85,.91,table?.h??.75);
    await put("chair",-1.32,1.81,0,180);
    block(0,d/2+.61,-.18,3.2,1.22,.18);
    glow(-1.35,.62);glow(1.28,-1,12);
  }
  if(existing){
    steps.push({do:"change",piece:existing.piece,set:{trim:true,color:cream,
      ...(!existing.openings?{openings:[opening("-X",-.7)]}:{})}});
    const table=await put("table",-1.4,-.7);
    if(!table)block(-1.4,-.7,0,1.5,.8,.75);
    await put("lamp",-1.85,-.7,table?.h??.75);
    await put("rug",-1.4,-.7);
    for(const i of [-1,1])if(!await put("chair",-1.3,-.7+i,0,i===1?180:0))block(-1.3,-.7+i,0,.48,.48,.45);
    const shelf=await put("bookshelf",0,d/2-.38);
    if(!shelf)block(0,d/2-.38,0,1,.36,1.73);
    const draft=await ask("inspect",{steps});
    const fault=draft.issues.find(i=>i.code==="door_clearance");
    if(!fault)throw Error("Entrance check missed a blocked door");
    notes.push(fault.answer+" Moved the bookcase to the back wall.");
    Object.assign(steps.at(-1).set,pos(1.65,-d/2+.46,0));
    glow(-1.26,-.36);glow(1.33,.65,12);
  }
  const view=(name,eye,aim)=>({name,eye:[eye[0]+x,eye[1]+y,eye[2]+z],aim:[aim[0]+x,aim[1]+y,aim[2]+z]});
  const views=[
    view("approach",[-w*1.23,key==="chapel"?5:3.7,d*1.52],[0,key==="chapel"?3.65:1.62,0]),
    view("threshold",[.12,1.59,d/2-.51],[0,1.12,-d/2+.42]),
    view("detail",[w/2-.55,1.55,.98],[-1.4,1,-1]),
    view("roof",[2.8,11,4],[0,0,0]),
  ];
  const before=await ask("inspect",{views});
  let preview;
  for(let pass=0;pass<4;pass++){
    preview=await run("build",{job:key,steps,try:true});
    if(preview.ok)break;
    const why=preview.error;
    let fix;
    if(why.includes("Room detail limit")&&set.trim){
      set.trim=false;
      fix="Kept tall windows and removed the extra trim.";
    }else if(why.includes("h is")&&h<limits.h[0]){
      for(const b of steps)if(b.kind==="floor"&&b.set.y>=y+h-.2)b.set.y+=limits.h[0]-h;
      set.h=h=limits.h[0];
      fix="Raised the ceiling and beams together.";
    }else if(why.includes("base is")&&set.base<limits.base[0]){
      delete set.base;
      fix="Used the slab alone on level ground.";
    }else if(why.includes("too close to the entrance")&&key==="hut"){
      set.openings[1]=opening("+X",.54,1.1);
      fix="Moved the second window to the side wall.";
    }else throw Error(key+" "+why);
    notes.push(why+" "+fix);
  }
  if(!preview.ok)throw Error(preview.error);
  if(preview.budget.fits===false)throw Error(JSON.stringify(preview.budget));
  const draft=await ask("inspect",{steps,views});
  if(draft.issues.length)throw Error(key+" "+JSON.stringify(draft.issues));
  const built=await ask("build",{job:key,id:key+"-1",steps});
  const after=await ask("inspect",{views});
  return {sentence,notes,missing,steps,views,before,after,budget:built.budget,kept:built.kept};
}
