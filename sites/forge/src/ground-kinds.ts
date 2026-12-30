// Array order is private to the renderer. None of these numbers are recipe ids.
export const groundSide=512;
export const closeKinds=[
  {name:"pebbles",span:1.28,depth:.030,materials:["pebbles","gravel","talus","world-gravel"]},
  {name:"sand",span:1.536,depth:.012,materials:["sand","ripples","desert","world-sand"]},
  {name:"rock",span:1.92,depth:.044,materials:["granite","basalt","slate","volcanic","mossrock","world-rock"]},
  {name:"moss",span:1.28,depth:.018,materials:["moss","meadow","lichen","straw","world-grass"]},
];
export function closeKind(id:string) {
  return closeKinds.findIndex(k=>k.materials.includes(id));
}
