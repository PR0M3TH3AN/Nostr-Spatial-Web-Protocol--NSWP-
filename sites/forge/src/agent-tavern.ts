// A reusable local conversation. All effects are checked Forge rules. No calls to a service.
import { newRanger, stationActor } from "./ranger.js";
import type { PlayRule } from "./play-rules.js";
import type { Draft } from "./workshop.js";
import type { Content } from "./workshop-names.js";
import type { Model, Part } from "./studio-model.js";
import { seat, stone } from "./agent-camp.js";

export function bartender(d: Draft, set: Content) {
  const { rest, sign, effect, thing } = d.lists;
  const s = d.state.rest;
  const used = (v: Content) => [1,2,3,4,16].includes(Number(v.channel));
  if (rest.has("ranger") || rest.has("rules") || rest.has("dive") || s.game ||
      [...sign.values(), ...effect.values(), ...thing.values(), ...s.zones ?? []].some(v => used(v)) ||
      used((rest.get("climate")?.is ?? {}) as Content))
    throw Error("This task needs a free character, unused rules and free channels 1–4 and 16.");
  const name = String(set.speaker ?? "Mara");
  const plaque = (x: unknown, y: unknown, z: unknown, text:string, channel:number, next:string) => {
    const key = d.apply({ do:"place", kind:"sign", set:{ x, y, z, text, w:1.18, board:"Plaque", font:"serif" } });
    const old = sign.get(key)!;
    d.put("set", "sign", key, { ...old, action:"start", channel, next }, old);
    return key;
  };
  const key = plaque(set.x, set.y, set.z, name + " · Innkeeper", 16, "");
  plaque(set.beaconX, set.y, set.beaconZ, "Light the beacon", 2, "The beacon burns");
  const ranger = newRanger();
  ranger.greeting = String(set.text ?? "Come in from the rain. What brings you to the Lantern?");
  ranger.actor = {
    ...stationActor(crypto.randomUUID().replaceAll("-","").slice(0,12), String(sign.get(key)!.id)), name,
    directions: String(set.task ?? "Light the beacon beside the front door. Then come back for your reward."),
    dialogue: [
      { id:"hello", replies:[
        { say:"Any work?", to:"directions", cue:4 },
        { say:"How is the road?", to:"line-3" },
        { say:"Good night.", to:"end" }
      ] },
      { id:"directions", replies:[
        { say:"I’ll take it.", to:"end", require:4, cue:1 },
        { say:"I need to give the task back.", to:"end", require:1, cue:2 },
        { say:"About my reward…", to:"line-1", require:1 },
        { say:"Leave it for now.", to:"end" }
      ] },
      { id:"line-1", text:"Can the travellers see the light?", replies:[
        { say:"The beacon burns.", to:"line-2", require:2, cue:3 },
        { say:"I’ll go and check.", to:"end" }
      ] },
      { id:"line-2", text:"Then the lantern in the window is yours. You’ll always find your way home.", replies:[] },
      { id:"line-3", text:"Safe as far as the bridge. The beacon keeps the ford in sight.", replies:[
        { say:"Back to the inn.", to:"hello" }, { say:"Farewell.", to:"end" }
      ] }
    ]
  };
  // 1 accepted, 2 lit, 3 rewarded, 4 offered. Only the first greeting can open the offer.
  const rules: PlayRule[] = [
    { when:"reply", cue:4, channel:4, set:"on", once:true },
    { when:"reply", cue:1, require:4, channel:2, set:"off" },
    { when:"reply", cue:1, require:4, channel:1, set:"on" },
    { when:"reply", cue:1, require:1, channel:4, set:"off" },
    { when:"reply", cue:2, require:1, channel:4, set:"on" },
    { when:"reply", cue:2, channel:1, set:"off" },
    { when:"reply", cue:3, require:1, channel:3, set:"on", once:true },
    { when:"reply", cue:3, require:3, channel:1, set:"off" }
  ];
  for (const [k,is] of Object.entries({ ranger, rules, dive:16 })) d.put("add","rest",k,{ is });
  return key;
}

function joinery(glaze: Model["glaze"], pieces:[string, number,number,number,number,number,number][]):Model {
  const parts = pieces.map(([name,x,y,z,width,height,depth],i):Part =>
    ({id:i+1, name, shape:"Box", finish:"Enamel", x,y,z,width,height,depth,yaw:0}));
  return { version:1, parts, next:parts.length+1, glaze };
}
export const counter = joinery(seat.glaze, [
  ["Oak slab",0,460,0,600,42,330], ["Front",0,243,104,550,400,44],
  ["Foot rail",0,54,142,590,64,76], ["End post",-264,220,0,54,440,285],
  ["End post",264,220,0,54,440,285], ["Shelf",0,200,-34,500,22,220],
  ["Moulding",0,408,129,572,32,31], ["Centre stile",0,247,137,40,322,24]
]);
export const hearth = joinery(stone.glaze, [
  ["Slab",0,24,10,600,48,335], ["Back",0,233,-114,550,374,47],
  ["Pier",-226,208,0,94,320,225], ["Pier",226,208,0,94,320,225],
  ["Lintel",0,407,0,552,78,260], ["Mantel",0,463,0,600,34,298],
  ["Hood",0,529,-25,440,98,212]
]);
export const flue = joinery(stone.glaze, [
  ["Chimney",0,284,0,208,568,190], ["Coping",0,557,0,255,43,228],
  ["Base",0,30,0,223,60,205], ["Lip",0,586,0,232,28,208]
]);
export const table = joinery(seat.glaze, [
  ["Plank",0,308,-104,600,32,100], ["Plank",0,308,0,600,32,100],
  ["Plank",0,308,104,600,32,100], ["Rail",0,105,0,476,42,34],
  ...[-1,1].flatMap(side=>[
    ["Foot",side*206,20,0,48,40,267], ["Trestle",side*206,157,0,50,250,99],
    ["Apron",side*206,272,0,45,40,267]
  ] as [string,number,number,number,number,number,number][])
]);

// One length of the eaves at a 3:4 rise. Both slopes share one editable Studio version.
// At 400 percent four across span 8.96 m. Five down the ridge cover 10 m.
export const eaves: Model = {
  version:1, next:2, glaze:{ color:0x526271, rough:91, shine:4 },
  parts:[{id:1,name:"Slate slope",shape:"Box",finish:"Enamel",x:0,y:210,z:0,width:560,height:420,depth:500,yaw:0,
    edits:[["Mesh",8,
      -500,-500,-500, 500,500,-500, 500,500,500, -500,-500,500,
      -500,-428,-500, 500,572,-500, 500,572,500, -500,-428,500,
      0,1,2,3, 7,6,5,4, 0,4,5,1, 1,5,6,2, 2,6,7,3, 3,7,4,0]]}]
};
