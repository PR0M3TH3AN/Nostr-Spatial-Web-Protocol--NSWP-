// A display choice only. The layout, history and co-op patches keep the
// original numbers until the maker actually edits the sky.
import type { Studio } from "./voxel/studio.js";

export function hasChosenSky(s?:Studio):boolean {
  return !!s && (s.sky!==0x637184 || s.fill!==115 || s.sun!==195 || s.azimuth!==45 || s.elevation!==50 ||
    s.atmosphere!==undefined || s.light!==undefined || s.climate!==undefined || s.backdrop!==undefined);
}

export type SkyStart=0|1|2;
declare const __openSkyTrial:boolean;
// Shut until its maker has seen it: without the build's switch every world keeps the sky it has.
const open=typeof __openSkyTrial!=="undefined" && __openSkyTrial;
const trial=open && typeof location!=="undefined" ? new URLSearchParams(location.search).get("newSky") : null;
export const skyStart:SkyStart=!open||trial==="0"?0:trial==="2"?2:1;

// Keep the bearing with the time. The first is the afternoon used in the
// Quest halls. The second has a lower sun and longer shadows.
export function skyFor(s:Studio,start:SkyStart=skyStart):Studio {
  if(!start||hasChosenSky(s))return s;
  return start===1
    ? {...s,azimuth:109,atmosphere:{minutes:860,clouds:20,scale:65,speed:20,haze:12,shadows:true}}
    : {...s,azimuth:72,atmosphere:{minutes:990,clouds:34,scale:65,speed:20,haze:18,shadows:true}};
}
