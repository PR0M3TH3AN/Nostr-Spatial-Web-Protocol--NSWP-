// Two devices that change the characters of one level without knowing of each other: both stay (character-join.ts).
import {expect,it} from "vitest";
import {joinCast} from "../src/character-join.js";
import type {ChrAnchor} from "../src/character-level-data.js";
import {readWorld,writeWorld} from "../src/stream-state.js";
import {replay,stepsBetween,type EditRecord,type Lists} from "../src/workshop-records.js";
import {normalize,type Recipe} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";

const one=(id:number,who:ChrAnchor["who"],x:number,more:Partial<ChrAnchor>={}):ChrAnchor=>({id,who,x,y:0,z:9000,size:100,turn:0,mode:"stay",ring:3000,...more});
const dog=one(1,"dog",12000);
const world=(cast:ChrAnchor[])=>normalize({seed:26,studio:{...studio(),...(cast.length?{cast}:{})}} as unknown as Recipe);
/** Each page's edits since the version, one after the other. */
function after(version:ChrAnchor[],...pages:ChrAnchor[][][]){
  let n=0;
  const from=readWorld(world(version),()=>"b"+ ++n),lists=(cast:ChrAnchor[])=>({...from.lists,rest:readWorld(world(cast),()=>"-").lists.rest}) as Lists;
  const records=pages.flatMap((casts,i)=>casts.map((cast,k)=>({v:1,n:"pq"[i]+(k+1),by:"pq"[i],at:1,on:"",steps:stepsBetween(lists(k?casts[k-1]:version),lists(cast))}) as unknown as EditRecord));
  return writeWorld(replay(from,records)).recipe.studio!.cast;
}
it("both stay when each adds one, also as the first of the level",()=>{
  const mara=one(204,"mara",0),robot=one(77,"robot",-9000);
  expect(after([dog],[[dog,mara]],[[dog,robot]])).toEqual([dog,mara,robot]);
  expect(after([],[[mara]],[[robot]])).toEqual([mara,robot]);
});
it("one moves a character, the other makes it walk; and one taken away stays away",()=>{
  expect(after([dog],[[{...dog,x:9000,z:5000}]],[[{...dog,mode:"roam",ring:5000}]])).toEqual([{...dog,x:9000,z:5000,mode:"roam",ring:5000}]);
  const mara=one(2,"mara",0);
  expect(after([dog,mara],[[dog]],[[dog,{...mara,size:150}]])).toEqual([dog]);
  expect(after([dog,mara],[[dog]],[[mara]])).toBeUndefined();
});
it("the same number by chance: the later one gets another. More than a level holds stay out",()=>{
  const mara=one(2,"mara",0),robot=one(2,"robot",-9000);
  expect(joinCast([dog],[dog,robot],[dog,mara])).toEqual([dog,mara,{...robot,id:3}]);
  // Put on twice, it is still one.
  expect(joinCast([dog],[dog,robot],[dog,robot])).toEqual([dog,robot]);
  const many=Array.from({length:12},(_,i)=>one(i+1,"dog",i*1000));
  expect(joinCast([],[one(99,"mara",0)],many)).toEqual(many);
});
it("Undo of one device keeps the other's",()=>{
  const mara=one(204,"mara",0),robot=one(77,"robot",-9000);
  expect(after([dog],[[dog,mara],[dog]],[[dog,robot]])).toEqual([dog,robot]);
});
