// The second script uses only commands that a disposable builder can see.
import assert from "node:assert/strict";

export async function tavern(run, x, z) {
  const find = async (category, query) => {
    const a = await run("search", {category,query});
    assert.ok(a.ok && a.results.length, JSON.stringify(a));
    return a.results[0].asset;
  };
  const bar = await find("library","oak counter"), hearth = await find("library","stone fireplace");
  const flue = await find("library","chimney"), table = await find("library","trestle table");
  const seat = await find("library","oak seat"), keeper = await find("library","bartender");
  const lamp = await find("library","woodland lantern"), fire = await find("effect","flames");
  const sky = await find("effect","sky"), clear = await find("plant","clear grass");
  const ground = await run("ground", {x,z,w:10,d:8});
  assert.ok(ground.insideMap && ground.highest-ground.lowest<.1);
  const y = ground.highest+.12;
  const use = (asset, dx, dz, h, extra={}) => ({do:"use",asset,set:{x:x+dx,z:z+dz,y:y+h,...extra}});
  const steps = [
    {do:"use", asset:clear, set:{x,z,radius:6.65}},
    {do:"place",kind:"room",set:{x,y,z,w:10,d:8,h:3.6,door:"+Z",style:"timber",roof:"gable",pitch:36,trim:true,
      openings:["+X","-X","+Z"].map(wall=>({wall,offset:wall==="+Z"?2.85:1.5,w:1.5,h:1.32,sill:1.03}))}},
    {do:"place",kind:"floor",set:{x,z:z+4.95,y:y-.16,w:3,d:1.86,h:.12}},
    use(hearth,-2.9,-3.18,0,{size:300,solid:true}),
    use(fire,-2.9,-3.04,.15,{firelight:140}),
    use(flue,-2.9,-3.25,1.73,{size:300}),
    use(flue,-2.9,-3.25,3.53,{size:300}),
    use("effect:Smoke",-2.9,-3.25,5.35),
    use(table,-2.9,.8,0,{size:230,solid:true}),
    use("light",-2.7,-2.33,1.45,{power:36,range:5,color:"#ff9647"}),
    use("light",1.9,-1.65,2.58,{power:40,range:6,color:"#ffca83"}),
    use(keeper,.95,-3.53,1.48,{speaker:"Mara",beaconX:x-2.6,beaconZ:z+4.35}),
    use(flue,-2.6,4.74,-.12,{size:100}),
    use(fire,-2.6,4.74,.48,{channel:2}),
    use(bar,2.85,3.48,0,{size:213,solid:true}),
    use(lamp,2.85,3.48,1.03),
    use("effect:Lamp",2.85,3.39,1.98,{channel:3,power:62,range:4,color:"#ffc96a",shadow:false}),
    {do:"use",asset:sky,set:{hour:17.65,clouds:95,haze:32,weather:"Rain",amount:78,shadows:false}}
  ];
  for (const dx of [.42,1.72,3.02]) steps.push(use(bar,dx,-1.34,0,{size:215,solid:true}));
  for (const dz of [-.15,1.75]) for (const dx of [-3.28,-2.52])
    steps.push(use(seat,dx,dz,0,{size:115,solid:true}));
  const plan = { job:"tavern", steps };
  const preview = await run("build",{...plan,try:true});
  assert.ok(preview.ok, JSON.stringify(preview));
  assert.equal(preview.budget.fits,true,JSON.stringify(preview.budget));
  const built = await run("build",{...plan,id:"inn-1"});
  assert.ok(built.ok,JSON.stringify(built));
  assert.equal(built.budget.fits,true);
  return built;
}
