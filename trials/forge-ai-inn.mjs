// Uses only commands discoverable on the disposable workshop.
import assert from "node:assert/strict";

export async function innPlan(run,x,z) {
  const world=await run("world",{});
  assert.ok(world.firstPage.includes("inspect"));
  const measures=new Map();
  const find = async (category, query) => {
    const a = await run("search", {category,query});
    assert.ok(a.ok && a.results.length, JSON.stringify(a));
    const {asset,size}=a.results[0];
    measures.set(asset,size);
    return asset;
  };
  const ground=await run("ground",{x:x+2,z,w:13,d:11});
  assert.ok(ground.insideMap && ground.highest-ground.lowest<.1);
  const y=ground.highest+.12;
  const store=id=>world.store.includes("store:"+id);
  const ids=["bar","stool","barrel","tankard","bottles","lantern","chandelier","bench","trestle"];
  const furnished=ids.every(store);
  const stock={};
  if(furnished)for(const id of ids){
    stock[id]=await find("library","store:"+id);
    assert.equal(stock[id],"store:"+id);
  }
  const table=stock.trestle??await find("library","trestle table");
  const chair=stock.bench??await find("library","oak seat");
  const lamp=stock.lantern??await find("library","woodland lantern");
  const fire=await find("effect","flames"), keeper=await find("library","bartender");
  const slate=await find("library","slate eaves");
  const tableSize=furnished?100:230;
  const tabletop=measures.get(table).h*tableSize/100;
  const chairGap=measures.get(table).d*tableSize/200+measures.get(chair).d/2+.19;
  assert.ok(tabletop>.68&&tabletop<.85&&chairGap<1.1);
  const steps=[];
  const use=(asset,dx,dz,h,extra={})=>steps.push({do:"use",asset,set:{x:x+dx,z:z+dz,y:y+h,...extra}});
  const oak="#574032", ash="#806047", stone="#746e65";
  const box=(dx,dz,base,w,h,d,color=oak)=>steps.push({do:"place",kind:"floor",
    set:{x:x+dx,z:z+dz,y:y+base,w,h,d,color,finish:"gray",cladding:"none"}});
  steps.push({do:"use",asset:"clear",set:{x,z,radius:6.9}},{do:"use",asset:"clear",set:{x:x+6,z,radius:3}});
  const room=(dx,w,d,h,door,openings)=>steps.push({do:"place",kind:"room",
    set:{x:x+dx,z,y,w,d,h,door,style:"timber",thickness:.2,trim:true,pitch:38,roof:"gable",openings,
      ...(world.fittings?{fittings:dx?["frames"]:["door"]}:{}),
      finish:"orange",color:"#e1dccb",surfaces:[
        ...["+X","-X","+Z","-Z"].map(on=>({on,side:"both",finish:"sidewalk",color:"#e1dccb",pattern:"plain",scale:145})),
        {on:"floor",finish:"gray",color:"#90785b",pattern:"boards"},
        {on:"ceiling",finish:"gray",color:"#c9bfa6",pattern:"plain"}]}});
  const windowAt=(wall,offset)=>({wall,offset,w:1.45,h:1.28,sill:1.03});
  room(0,8,9,3.3,"+Z",[windowAt("+Z",2.55),windowAt("-X",.8),{wall:"+X",offset:0,w:1.5,h:2.2,sill:0}]);
  room(6,4,4,2.65,"-X",[windowAt("+Z",0),windowAt("+X",0)]);
  for(const side of [-1,1])for(const dz of [-4,-2,0,2,4])for(let i=0;i<2;i++)
    use(slate,side*(3.36-i*2.24),dz,3.15+1.68*i,{size:400,turn:side>0?180:0});
  box(0,0,6.5,.2,.16,10);
  for(const dz of [-4.5,4.5]){
    box(0,dz,3.12,8.5,.22,.24);
    for(const dx of [-3.91,-1.64,-.93,.93,1.64,3.91])box(dx,dz,0,.16,3.13,.26);
    for(const dx of [-2.5,-1.5,-.5,.5,1.5,2.5])
      box(dx,dz,3.34,.96,2.78-Math.abs(dx)*.75,.15,"#dfd3b9");
    for(const dx of [-2,-1,0,1,2])box(dx,dz,3.34,.16,3.18-Math.abs(dx)*.75,.24);
  }
  for(const dz of [-2.7,1.95,3.96]){
    box(0,dz,3,7.9,.28,.24); // Its ends stay inside the walls, or they flicker on the outside.
    for(const side of [-1,1])box(3.78*side,dz,0,.24,3,.24);
  }
  for(const dx of [4.13,7.88])box(dx,2,0,.17,2.6,.25);
  box(6,2,2.47,4.2,.2,.25);
  box(0,5,-.12,2.4,.12,1,stone);
  box(0,4.51,2.22,2.16,.15,.32);
  if(!world.fittings){ // Open leaf, parked beside the opening in an older build.
    box(-1.58,4.73,0,1.48,2.19,.11,ash);
    for(const h of [.32,1.72])box(-1.58,4.83,h,1.52,.12,.1,oak);
  }
  // Masonry from the hearth through the roof to a double cap.
  box(-2.3,-3.72,0,2,.15,1.1,stone);
  box(-2.3,-4.12,.15,1.84,1.25,.28,stone);
  for(const dx of [-3.02,-1.58])box(dx,-3.68,.15,.34,1.05,.68,stone);
  box(-2.3,-3.77,1.2,1.83,.3,.9,stone);
  box(-2.3,-3.75,1.5,2.04,.16,1.04);
  box(-2.3,-3.86,1.66,1.32,.54,.8,stone);
  box(-2.3,-3.86,2.2,.92,4.92,.71,stone);
  box(-2.3,-3.86,7.12,1.13,.19,.9,"#514f4a");
  use(fire,-2.3,-3.56,.16,{firelight:38});
  use("effect:Smoke",-2.3,-3.86,7.32);

  if(furnished){
    // Two fixed sets keep the clear end of the bar open for approaching Mara.
    const at=(asset,x,y,z)=>({asset,x,y,z});
    const top=measures.get(stock.bar).h;
    use("arrangement",1.59,-2.19,0,{solid:true,items:[
      at(stock.bar,0,0,0),at(stock.tankard,-.7,top,.14),
      at(stock.stool,.13,0,.85),at(stock.stool,.98,0,.85)]});
    use("arrangement",2.89,-3.88,0,{solid:true,items:[
      at(stock.barrel,0,0,0),at(stock.bottles,0,1.1,-.30)]});
    use(stock.chandelier,.24,.26,3.3-measures.get(stock.chandelier).h);
  }else{
    box(1.74,-1.83,0,3.43,.95,.65,ash);
    for(const dx of [.12,1.2,2.28,3.36])box(dx,-1.48,0,.11,.95,.12);
    box(1.74,-1.83,.95,3.6,.12,.83);
    box(1.74,-1.41,.16,3.54,.12,.14);
  }
  use(keeper,.78,-4.09,1.48,{speaker:"Mara",beaconX:x-2.62,beaconZ:z+5.38});
  steps.push({do:"place",kind:"sign",set:{x,y:y+2.73,z:z+4.72,w:2.5,text:"The Wayfarer’s Lantern",font:"serif",board:"Plaque"}});
  box(-2.62,5.38,-.12,.61,.6,.61,stone);
  use(fire,-2.62,5.38,.48,{channel:2});
  for(const [dx,dz] of [[-2.25,.48],[6,-.54]]){
    use(table,dx,dz,0,{size:tableSize,solid:true});

    for(const side of [-1,1])use(chair,dx,dz+chairGap*side,0,{size:furnished?100:115,turn:side===1?180:0,solid:true});
  }
  if(furnished)use(stock.bench,3.49,2.68,0,{turn:90,solid:true});
  else for(const dz of [1.45,2.43,3.4])use(chair,3.4,dz,0,{turn:90,size:115,solid:true});
  if(furnished){
    // Store lanterns have a backplate. Rest the base on a bracket and
    // turn the plate to the plaster. Keep both front windows clear.
    box(-3.61,-1.3,1.53,.38,.13,.48,ash);
    use(lamp,-3.615,-1.3,1.66,{turn:270});
    box(1.39,4.11,1.41,.52,.13,.38,ash);
    use(lamp,1.39,4.115,1.54,{turn:180});
  }else{
    use(lamp,2.95,-1.73,1.07);
    use(lamp,-2.5,.48,tabletop);
    box(2.55,4.13,.9,1.53,.13,.46,ash);
    use(lamp,2.55,4.09,1.03);
  }
  // Light people from the front, above eye level. Broad overlapping reaches
  // carry light to the seating. The fireplace retains its own warm centre.
  use("light",1.6,-.8,2.24,{power:19,range:5.9,color:"#fff0ce"});
  use("light",-1.95,.35,2.3,{power:16,range:5.3,color:"#ffe7bc"});
  use("light",.34,3.18,2.18,{power:11,range:5.1,color:"#d2e5ff"});
  use("light",5.98,-.05,2.15,{power:15,range:4.2,color:"#ffedce"});
  use("effect:Lamp",2.55,3.92,1.57,{channel:3,power:10,range:3,color:"#ffe3ae",shadow:false});
  steps.push({do:"use",asset:"sky",set:{hour:17.35,clouds:46,haze:14,sun:180,fill:220,weather:"Rain",amount:72,shadows:false}});
  return {job:"tavern",steps};
}

// Repair by reading the page's answers. A rejected draft creates no landing, history or job.
// The builder knows how to lay out an inn. It never receives the editor or the scene graph.
export async function mendInn(run,plan,x,z){
  const fixed=structuredClone(plan);
  const passes=[];
  for(let attempt=0;attempt<4;attempt++){
    const draft=await run("inspect",{steps:fixed.steps});
    assert.ok(draft.ok,draft.error);
    const found=new Set(draft.issues.map(issue=>issue.code));
    passes.push([...found]);
    if(!found.size)return {fixed,passes};
    const ideal=await innPlan(run,x,z);
    const replace=new Set();
    for(const issue of draft.issues){
      switch(issue.code){
        case "too_orange":
          for(const step of fixed.steps){
            if(step.asset==="light"&&step.set.power>=24)Object.assign(step.set,{power:8,color:"#ffe3ae",range:3});
            if(step.set?.firelight>50)step.set.firelight=38;
          }
          break;
        case "too_dark":
          Object.assign(fixed.steps.find(row=>row.asset==="sky").set,{hour:17.35,fill:220,sun:180});
          break;
        case "inside_wall":case "floating":
          for(const row of fixed.steps){
            if(!row.set||!issue.at)continue;
            if(Math.hypot(row.set.x-issue.at[0],row.set.z-issue.at[2])<.07&&Math.abs(row.set.y-issue.at[1])<.06)
              replace.add(row);
          }
          break;
        case "door_clearance":
          for(const row of fixed.steps){
            if(row.kind==="room")Object.assign(row.set,{doorWidth:1.5,doorHeight:2.2});
            else if(row.set?.solid&&Math.hypot(row.set.x-issue.at[0],row.set.z-issue.at[2])<1.2)replace.add(row);
          }
          break;
        default: // Rebuild the shell from the guide, matching the current ground and available fittings.
          return mendShell(run,ideal,passes);
      }
    }
    for(const row of replace){
      const i=fixed.steps.indexOf(row);
      const other=ideal.steps[i];
      if(other&&row.asset===other.asset&&row.kind===other.kind)fixed.steps[i]=other;
      else fixed.steps.splice(i,1);
    }
  }
  throw Error("The inn still needs work. "+JSON.stringify(passes));
}

async function mendShell(run,fixed,passes){
  const check=await run("inspect",{steps:fixed.steps});
  assert.ok(check.ok,check.error);
  assert.deepEqual(check.issues,[]);
  return {fixed,passes:[...passes,[]]};
}

export async function tavern(run,x,z,{deferInspection=false}={}) {
  const {fixed:plan,passes}=await mendInn(run,await innPlan(run,x,z),x,z);
  const preview=await run("build",{...plan,try:true});
  assert.ok(preview.ok,JSON.stringify(preview));
  assert.equal(preview.budget.fits,true,JSON.stringify(preview.budget));
  const built=await run("build",{...plan,id:"inn-1"});
  assert.ok(built.ok,JSON.stringify(built));
  assert.equal(built.budget.fits,true);
  if(deferInspection)return {...built,passes};
  const review=await run("inspect",{});
  assert.ok(review.ok,review.error);
  return {...built,passes,review};
}
