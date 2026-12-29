// In memory only. Fill a region's allowance with the existing grass kind. The
// north edge is 60 m from the measuring spot. Leave the pond bed unplanted.
export function grassField(fern) {
  const world = structuredClone(fern), s = world.studio;
  world.edits = [{
    id: 1, op: "add", radiusMm: 7200, pointsMm: [[-23400,4000,-10000],[-10800,4000,-11200]],
    profile: {curve:"round",core:10,height:1850,noise:0,scale:2000},
  }];
  s.marks = [{kind:"pond",radius:5100,depth:1800,natural:true,
    points:[[13000,-6000,3900],[18000,-3900,3900],[22400,-6200,3900],[17200,-9200,3900]]}];
  s.plants = [];
  delete s.paint.garden;
  s.azimuth = 90;
  s.atmosphere = {...s.atmosphere, minutes:770, haze:10, clouds:13};
  let seed = 687;
  const jitter = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0) / 4294967296 - .5) * .60;
  for (let row = 0; row < 128; row++) for (let col = 0; col < 128; col++) {
    const x = Math.round((col-63.5+jitter())*474), z = Math.round((row-63.5+jitter())*470);
    if (Math.hypot((x-17300)/1.3,z+6250) < 5900) continue;
    s.plants.push({kind:"grass",x,z,...(x < -9000 && z > 6500 ? {scale:54} : {})});
  }
  // Put the remaining patches along a double strip at the south edge.
  for (let i=0; s.plants.length<16384; i++) {
    s.plants.push({kind:"grass",x:(i%160-80)*380,z:30300+Math.floor(i/160)*370});
  }
  return world;
}
