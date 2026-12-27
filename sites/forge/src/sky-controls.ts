import type { UiAction } from "nswp-sdk/ui";
import type { Answer } from "./workshop.js";
import type { SkyEffect } from "./sky-air.js";
import type { Forge } from "./forge.js";
import { noon, orbitLimits, type Day } from "./environment.js";
import type { Studio } from "./voxel/studio.js";

// Keep the saved daylight gains in the existing Studio fields. Reading a
// legacy balance never rewrites it. Moving Brightness sets both gains.
export const brightness = (s: Studio) => Math.min(300, Math.round(50 * (s.sun / 195 + s.fill / 115)));

export function setBrightness(s: Studio, percent: number) {
  s.sun = Math.round(195 * percent / 100);
  s.fill = Math.round(115 * percent / 100);
}

export const daySliders = [
  ["clouds", "Cloud cover"],
  ["scale", "Cloud size"],
  ["stretch", "Cloud stretch"],
  ["pattern", "Cloud pattern"],
  ["speed", "Drift"],
  ["haze", "Distance haze"],
] as const;

// The overview previews a shallow copy while dragging. Only release commits
// an undo step. A preview must never request a shadow bake or rebuild meshes.
export function previewSky(s: Studio, id: string, value: number): Studio | undefined {
  const atmosphere: Day = { ...noon, ...s.atmosphere, shadows: false };
  const copy = { ...s, atmosphere };
  if (id === "fg-day-time") atmosphere.minutes = value;
  else if (id === "fg-day-brightness") setBrightness(copy, value);
  else if (id === "fg-day-bearing") copy.azimuth = value;
  else if (id.startsWith("fg-day-orbit-")) {
    const key = (Object.keys(orbitLimits) as (keyof typeof orbitLimits)[]).find(k => id === "fg-day-orbit-" + k);
    if (!key) return;
    atmosphere[key] = value + orbitLimits[key][0];
  } else {
    const key = daySliders.find(([key]) => id === "fg-day-" + key)?.[0];
    if (!key) return;
    atmosphere[key] = value + (key === "scale" ? 1 : 0);
  }
  return copy;
}

// One picture for both inspectors, made only when the control comes into view.
let shadowTile: HTMLCanvasElement | undefined;
function cloudPicture() {
  if (shadowTile) return shadowTile;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  const g = tile.getContext("2d")!;
  g.scale(4, 4);
  g.fillStyle = "#72bde6";
  g.fillRect(0, 0, 24, 24);
  g.fillStyle = "#ffe796";
  g.beginPath(); g.arc(17, 6, 4, 0, 2*Math.PI); g.fill();
  g.fillStyle = "#f6fcff";
  g.fill(new Path2D("M6 13a3 3 0 1 1 .2-6 5 5 0 0 1 9.8 1 2.5 2.5 0 1 1 0 5Z"));
  g.fillStyle = "#aaca6b";
  g.fill(new Path2D("M0 17Q10 13 24 16V24H0Z"));
  g.fillStyle = "#42655b";
  g.beginPath(); g.ellipse(9, 19, 8, 1.9, -.09, 0, 2*Math.PI); g.fill();
  return shadowTile = tile;
}

/** Registration and the author / busy checks stay in the workshop. Set explicitly
 * so that replaying a request can never toggle the person's choice back. */
export const cloudShadowCommand = {
  name: "cloud_shadows", description: "Preview cloud shadows for this visit. Leaves the saved sky unchanged.",
  inputSchema: { type: "object", properties: { on: { type: "boolean" } }, required: ["on"], additionalProperties: false as const },
};
export interface CloudPreview {
  cloudShadows(on: boolean): Promise<Answer>;
  skyEffect(effect: SkyEffect, on: boolean): Promise<Answer>;
}

export async function previewCloudShadows(f: Forge, on: boolean): Promise<Answer> {
  const b = f.blockout;
  if (typeof on !== "boolean") return { ok: false, error: "Choose on or off." };
  if (on && (!b.state.atmosphere || b.state.atmosphere.space)) return { ok: false, error: "Choose a sky with air first." };
  try {
    await b.atmosphere.setCloudShadows(on);
    return { ok: true, on: b.atmosphere.cloudShadows };
  } catch {
    return { ok: false, error: "Cloud shadows couldn’t load. Try again." };
  }
}

export function cloudShadowControl(f: Forge): UiAction {
  const b = f.blockout;
  return {
    id: "fg-day-cloud-shadows", kind: "tile", picture: cloudPicture, label: "Cloud shadows", careful: false,
    hidden: () => !b.state.atmosphere || !!b.state.atmosphere.space,
    on: () => b.atmosphere.cloudShadows,
    async act() {
      const answer = await previewCloudShadows(f, !b.atmosphere.cloudShadows);
      if (answer.error) f.refuse(answer.error);
    },
  };
}

const labels = { billows:"Cloud banks", towers:"Cloud towers", valley:"Valley mist", front:"Storm front" };
export const skyEffectCommand = {
  name:"sky_effect", description:"Preview cloud banks (billows), cloud towers, valley mist or a moving storm front. Choose one cloud shape at a time.",
  inputSchema:{ type:"object", properties:{ effect:{type:"string",enum:Object.keys(labels)}, on:{type:"boolean"} },
    required:["effect","on"], additionalProperties:false as const },
};

export async function previewSkyEffect(f:Forge, effect:SkyEffect, on:boolean): Promise<Answer> {
  const b=f.blockout;
  if(typeof effect!=="string" || !Object.hasOwn(labels,effect) || typeof on!=="boolean")
    return {ok:false,error:"Choose an effect and turn it on or off."};
  if(on && (!b.state.atmosphere || b.state.atmosphere.space))return {ok:false,error:"Choose a sky with air first."};
  try {
    await b.atmosphere.setSkyEffect(effect,on);
    return {ok:true,on:b.atmosphere.skyEffectOn(effect)};
  } catch {
    return {ok:false,error:"The sky couldn’t load. Try again."};
  }
}

function airPicture(key:SkyEffect){
  const tile=document.createElement("canvas");
  tile.width=tile.height=96;
  const g=tile.getContext("2d")!;
  g.scale(4,4);
  const paint=(color:string,d:string)=>{ g.fillStyle=color; g.fill(new Path2D(d)); };
  g.fillStyle=key==="front"?"#495b83":"#72bde6";
  g.fillRect(0,0,24,24);
  if(key==="valley"){
    paint("#3e6363","M0 4L13 18L24 6V24H0Z");
    paint("#d3e7ed","M0 13Q8 17 24 12V24H0Z");
    paint("#32645c","M0 15L14 24H0ZM24 15L16 24H24Z");
  }else{
    paint("#d5e4fa","M3 16Q0 9 6 10Q10 3 15 9Q23 7 22 16Z");
    paint("#fff",key==="towers"?"M6 13Q2 8 8 7Q8 0 14 3Q17 4 16 8Q23 8 20 13Z":"M0 13Q2 9 6 12Q10 7 14 11Q20 7 24 13Z");
    paint("#657894","M3 16Q11 12 22 16Q13 19 3 16");
    if(key==="front")paint("#ffdf69","M11 11H16L12 16H15L7 23L10 18H7Z");
  }
  return tile;
}

export function skyEffectControls(f:Forge):UiAction[] {
  const b=f.blockout;
  return (Object.keys(labels) as SkyEffect[]).map(key=>{
    let picture:HTMLCanvasElement|undefined;
    const on=()=>b.atmosphere.skyEffectOn(key);
    return {
      id:"fg-day-air-"+key, kind:"tile", label:labels[key], careful:false, on,
      hidden:()=>!b.state.atmosphere || !!b.state.atmosphere.space,
      picture:()=>picture??=airPicture(key),
      async act(){
        const answer=await previewSkyEffect(f,key,!on());
        if(answer.error)f.refuse(answer.error);
      },
    };
  });
}
