// One flat test site. Keep all changes in the trial's own recipe.
export function roomScene(minutes = 720) {
  const room = (x, y = 100) => ({
    type: "room", x, y, z: -3000, w: 6000, d: 6000, h: 3000,
    thickness: 200, finish: "gray", roof: true, roofStyle: "flat", cladding: "boards",
  });
  const lamp = (x, y) => ({ x, y, z: -900, color: 0xffbf76, power: 33, range: 7600 });
  return {
    seed: 17, terrain: { baseMm: 0, heightMm: 0 }, edits: [],
    studio: {
      surface: "natural", sky: 0xaed2ea, sun: 195, fill: 115, azimuth: 210, elevation: 50,
      atmosphere: { minutes, clouds: 12, scale: 65, speed: 0, haze: 8, shadows: true },
      blocks: [
        { ...room(-3000), openings: [{ wall: "-Z", offset: 0, width: 2700, sill: 700, height: 1750 }] },
        room(6000), room(12000), room(-13000), room(-13000, 3500),
        { type: "wall", x: -450, y: 100, z: -500, w: 700, d: 500, h: 820, thickness: 200, finish: "orange" },
      ],
      lights: [lamp(11000, 2100), lamp(-10000, 4600), lamp(1250, 2050)],
    },
  };
}

// Format 22 snapshots of lakeside() and bunker(true) from b1a80ead.
// Reproduce the raised wood from the building trial with this branch's
// wall blocks. A 100 mm shelf is the smallest block the reader accepts.
export function roomCabin(recipe) {
  const r = structuredClone(recipe);
  const wood = { type: "wall", thickness: 100, finish: "orange", cladding: "boards" };
  // The 6ad16ddc cabin, using ordinary blocks for the cut return.
  // Extend the 100 mm backing outward to keep 150 mm of clear recess.
  const host=r.studio.blocks[0];
  host.gone=["-X"];
  host.skins=host.skins.filter(k=>k.on!=="-X");
  const wall={...wood,finish:"gray",x:-5000,w:200};
  r.studio.blocks.push(
    {...wall,z:-4800,d:450,y:100,h:3000},
    {...wall,z:-3150,d:2950,y:100,h:3000},
    {...wall,z:-4350,d:1200,y:100,h:950},
    {...wall,z:-4350,d:1200,y:2000,h:1100},
    {...wall,x:-5050,w:100,z:-4350,d:1200,y:1050,h:950},
    { ...wood, x: -4800, y: 1300, z: -2900, w: 375, h: 700, d: 900 },
    { ...wood, x: -4800, y: 950, z: -4400, w: 270, h: 100, d: 1300 },
    { ...wood, x: -3550, y: 100, z: -4800, w: 3100, h: 440, d: 510 },
    { ...wood, x: -1050, y: 950, z: -800, w: 1400, h: 100, d: 600 },
  );
  return r;
}

// Close the automatic +Z doorway so only the fitted -Z opening admits light.
export function roomDaylight(clouds=12,plain=false){
  const r=roomScene();
  const room=r.studio.blocks[0];
  r.studio.blocks=[room,{type:"wall",x:-1100,y:100,z:2800,w:2200,h:3000,d:200,thickness:200,finish:"gray"}];
  r.studio.lights=[];
  r.studio.atmosphere.clouds=clouds;
  if(plain){
    delete room.cladding;
    for(const b of r.studio.blocks)b.tint=0xf6f4eb;
  }
  return r;
}

// The only window is upstairs. The lower storey has solid walls on all sides.
export function roomCellar(){
  const r=roomDaylight(12,true);
  const [upper,door]=r.studio.blocks;
  const lower={...upper};
  delete lower.openings;
  upper.y=3500;
  r.studio.blocks.push(lower,{...door,y:3500});
  return r;
}
