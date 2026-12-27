import type {WorldKit} from "../../shared/world.js";
import type {UiAction} from "nswp-sdk/ui";

export const localNotice="Preview · kept in this browser only";
export function localAsset(input:RequestInfo|URL,origin:string,options?:RequestInit){
  const request=input instanceof Request?input:undefined;
  const url=new URL(request?.url??String(input),origin);
  const method=options?.method??request?.method??"GET";
  return (method==="GET"||method==="HEAD")&&(url.origin===origin&&url.protocol==="https:"||url.protocol==="data:"||url.protocol==="blob:"&&url.origin===origin);
}

/** Whoever comes here in a headset stays in it: of an arrival only that one word is kept, written anew. */
export function stayInVr(hash:string){
  try{
    const value=new URLSearchParams(hash.slice(1)).get("nswp");
    if(!value||value.length>16384)return "";
    const said=JSON.parse(atob(value.replace(/-/g,"+").replace(/_/g,"/")));
    if(said?.immersive!==true||!/^nswp\/arrival\/[\w.]{1,12}$/.test(said.v))return "";
    return "#nswp="+btoa(JSON.stringify({v:said.v,immersive:true})).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }catch{return "";}
}

// Installed before the kit loads. Same-origin static reads only. The page
// policy independently limits subresources, workers and frames.
export function localOnly(){
  const deny=():never=>{throw new Error(localNotice);};
  const read=window.fetch.bind(window);
  window.fetch=async(input,init)=>localAsset(input,location.origin,init)
    ?read(input,{...init,redirect:"error",credentials:"omit"}):deny();
  for(const name of ["WebSocket","EventSource","RTCPeerConnection","WebTransport","XMLHttpRequest"] as const){
    if(name in window)Object.defineProperty(window,name,{value:class{constructor(){deny();}}});
  }
  Object.defineProperty(navigator,"sendBeacon",{value:()=>false});
  Object.defineProperty(navigator,"share",{value:undefined});
  window.open=()=>null;
  // Nothing here outlives the visit, and in a headset the browser's "Leave site?" may never be seen: nobody is asked.
  const listen=window.addEventListener.bind(window) as (...a:unknown[])=>void;
  window.addEventListener=((type:string,...rest:unknown[])=>{if(type!=="beforeunload")listen(type,...rest);}) as typeof window.addEventListener;
  // This is a standalone visit. Accept no remote identities, rooms,
  // destinations, editing instructions or recipes from an arrival.
  Reflect.deleteProperty(window,"__nswpTrial");
  history.replaceState(null,"",location.pathname+stayInVr(location.hash));
}

export function permitted(id:string,section:string){
  if(section==="my-worlds")return id.startsWith("preview-");
  if(section==="view")return ["vr","fullscreen","jump","performance","monitor","refresh"].includes(id);
  if(section==="controls"||section==="sound"||section==="accessibility")return !/share|online|music|voice|mic|wavlake/.test(id);
  if(!["forge","world-settings"].includes(section))return false;
  if(!/^(fg-|forge-|arm-)/.test(id))return false;
  return !/(?:^|-)(?:agent|guest|team|comment[s]?|account|seat|login|share|publish|public|private|sync|review|invite|kept|bitportal|destination|download|export|inbox|send|drafts|carry|benchmark)(?:-|$)/.test(id)
    && !/^fg-(?:studio-(open|cancel|glb-note)|kit-(more|create|import)|sky-help|spawn-probe|level-transition|door|sign-action)/.test(id);
}

export function localControls(kit:WorldKit){
  const c=kit.controls,add=c.add.bind(c),run=c.run.bind(c);
  for(const section of c.view().sections)for(const item of section.items)
    if(!permitted(item.id,section.id))c.remove(item.id);
  const addSection=c.addSection?.bind(c);
  if(addSection)c.addSection=section=>{
    if(["my-worlds","forge","world-settings","view","controls","sound","accessibility"].includes(section.id))addSection(section);
  };
  const allowed=new Set<string>();
  for(const section of c.view().sections)for(const item of section.items)allowed.add(item.id);
  c.add=(...rows:UiAction[])=>add(...rows.filter(row=>{
    if(!permitted(row.id,row.section??""))return false;
    allowed.add(row.id);
    return true;
  }));
  c.run=(id,...args)=>allowed.has(id)&&run(id,...args);
  kit.visitWorld=()=>c.say(localNotice);
}
