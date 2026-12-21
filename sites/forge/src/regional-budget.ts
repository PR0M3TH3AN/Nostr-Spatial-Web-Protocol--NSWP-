// On a 640 m map the same 5 x 5 cells own both scenery and storage.
// Exact positive edges belong to the last cell. Whole gestures keep one owner.
// Global safety ceilings still apply when a creator opens the entire recipe.
export const largeLimits = {
  blocks: 1024, lights: 64, trees: 12288, grass: 32768, objects: 256, loops: 96,
};
export function regionIndex(x:number,z:number) {
  const cell=(v:number)=>Math.max(0,Math.min(4,Math.floor((v+320000)/128000)));
  return cell(x)+5*cell(z);
}
export function checkRegions<T extends {x:number; z:number}>(items:T[],cap:number,noun:string){
  if(items.length<=cap)return;
  const counts=new Uint16Array(25);
  for(const {x,z} of items){
    if(++counts[regionIndex(x,z)]>cap)
      throw Error("Up to "+cap+" "+noun+" in one 128 m region. Move some farther away.");
  }
}
