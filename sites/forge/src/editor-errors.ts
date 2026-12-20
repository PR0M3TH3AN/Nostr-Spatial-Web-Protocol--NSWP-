// Keep a bounded, in-memory tally. Only fixed categories can cross the wire.
// Never retain exception text, a scene identifier, a stack or a location.
import type { Forge } from "./forge.js";

export const fields = {
  tool: ["terrain","object","paint","logic","world","asset","history","path","water","plant","light","studio","other"],
  operation: ["create","edit","move","delete","load","save","import","export","undo","redo","preview","other"],
  reason: ["invalid_input","clearance","out_of_bounds","limit","conflict","missing","unsupported","permission","storage","network","timeout","render","internal","other"],
  disposition: ["rejected","failure"],
} as const;
type Cell = { [K in keyof typeof fields]: typeof fields[K][number] };
export type Context = Partial<Cell>;

export function category(f:Forge): Cell["tool"] {
  const b=f.blockout;
  if (f.bench?.active || f.panel==="studio") return "studio";
  if (f.panel==="kits") return "asset";
  if (b.tool==="land") {
    if (["pond","river","drain"].includes(b.layer)) return "water";
    return b.layer==="forest" ? "plant" : "paint";
  }
  if (b.tool==="plant" || b.tool==="path" || b.tool==="light") return b.tool;
  if (b.tool==="zone" || f.panel==="entities" || f.panel==="hud") return "logic";
  if (f.panel==="lighting") return "light";
  if (b.tool || f.panel==="build") return "object";
  return f.panel==="terrain" ? "terrain" : "other";
}

// Adapt existing tool messages once at their shared boundary. Explicit
// operation/reason codes take priority, especially for async failures.
function reasonFor(message:string): Cell["reason"] {
  if (/entrances and stairs|clearance|keep .* clear|no space/i.test(message)) return "clearance";
  if (/budget|limit|too many|too large|world is full|make room|exceeds|all .* in use/i.test(message)) return "limit";
  if (/boundary|outside|inside the map|won't fit|out of bounds|too far/i.test(message)) return "out_of_bounds";
  if (/finish|changed|wait|sync|active|already|co-op|one stroke|busy/i.test(message)) return "conflict";
  if (/unsupported|not supported|only available|requires/i.test(message)) return "unsupported";
  if (/permission|denied|sign in|unlock/i.test(message)) return "permission";
  if (/no ground|missing|not found|no surface/i.test(message)) return "missing";
  if (/autosave|draft save|device save|storage|quota/i.test(message)) return "storage";
  if (/timeout|timed out/i.test(message)) return "timeout";
  if (/fetch|network|offline|relay/i.test(message)) return "network";
  if (/preview unavailable|worker|shader|webgl/i.test(message)) return "render";
  if (/is not a function|cannot read properties|undefined is not|maximum call stack|unexpected token/i.test(message)) return "internal";
  if (/invalid|choose|select|enter|drag|point at|use |draw |move |enable |try /i.test(message)) return "invalid_input";
  return "other";
}

export function classify(tool: Cell["tool"], text:string, context:Context={}):Cell {
  const reason=context.reason ?? reasonFor(text.slice(0,256));
  const failure=["network","storage","render","timeout","internal"].includes(reason);
  return {tool:context.tool??tool, operation:context.operation??"edit", reason,
    disposition:context.disposition??(failure?"failure":"rejected")};
}

export function payload(c:Cell) {
  for (const key of Object.keys(fields) as (keyof Cell)[])
    if (!(fields[key] as readonly string[]).includes(c[key])) return;
  const {tool,operation,reason,disposition}=c;
  return JSON.stringify({v:1,project:"forge",tool,operation,reason,disposition});
}

export class EditorErrors {
  private last?: Cell;
  private counts=new Map<string,number>();
  private failures=0;
  private rejected=0;
  stopSharing?:()=>void;
  share?: (cell:Cell)=>void;
  record(f:Forge, text:string, context:Context={}) {
    try {
      if(f.playing)return;
      const cell=classify(category(f), text, context);
      const key=payload(cell);
      if(!key)return;
      this.last=cell;
      this.counts.set(key,(this.counts.get(key)??0)+1);
      if(cell.disposition==="failure")this.failures++;else this.rejected++;
      if (cell.tool!=="world" && cell.tool!=="asset" && cell.tool!=="studio" && cell.tool!=="other")
        this.share?.(cell);
    } catch { /* Never interrupt an edit or replace its error. */ }
  }
  summary() {
    const c=this.last;
    if(!c)return "No editor issues this session";
    return this.rejected+" rejected · "+this.failures+" failed · Last "+c.tool+" "+c.operation+" · "+
      c.reason.replaceAll("_"," ")+" ×"+this.counts.get(payload(c)!);
  }
}

export function allowed(env:Window) {
  try {
    const n=env.navigator as Navigator & { globalPrivacyControl?:boolean; msDoNotTrack?:string };
    const pref=env.localStorage.getItem("bitpulse.usage.v1");
    return env===env.top && env.document.visibilityState==="visible" &&
      !(env.document as Document & {prerendering?:boolean}).prerendering &&
      !n.globalPrivacyControl && ![n.doNotTrack,n.msDoNotTrack,(env as Window & {doNotTrack?:string}).doNotTrack]
        .some(v=>v==="1"||v==="yes") && (pref===null || pref==="on" || pref==="seen") &&
      env.localStorage.getItem("nswp:unseen")!=="1" &&
      !env.document.cookie.split(/;\s*/).includes("__Secure-bpWorldsOff=1");
  }catch{return false;}
}

// Consent is scoped to one editing session started from a verified sample. No queue,
// persistence, retries, replay of prior issues or work in the render loop.
export class ErrorSharing {
  private sample?:object;
  private pending?:AbortController;
  private last=-Infinity;
  private windowStart=-Infinity;
  private sent=0;
  constructor(private current:()=>object|undefined, private post=fetch){}
  get enabled(){return !!this.sample && this.current()===this.sample;}
  toggle(){
    if(this.enabled)this.stop();
    else this.sample=this.current();
  }
  stop(){
    this.sample=undefined;
    this.pending?.abort();
  }
  send=(cell:Cell)=>{
    if(!this.enabled||this.pending)return;
    const now=performance.now();
    // Bound traffic without silently exhausting reporting for the rest of a long edit.
    if(now-this.windowStart>=120000){this.windowStart=now;this.sent=0;}
    if(now-this.last<5000||this.sent>=20)return;
    const body=payload(cell);
    if(!body)return;
    this.last=now;
    this.sent++;
    const controller=this.pending=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    void Promise.resolve().then(()=>{
      if(!this.enabled||controller.signal.aborted)return;
      // Native window.fetch rejects a class instance as its receiver.
      const post=this.post;
      return post("https://collect.relay.bitblocks.network/v1/forge-errors",{
        method:"POST",headers:{"Content-Type":"text/plain"},credentials:"omit",redirect:"error",
        cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,body,
      });
    }).then(response=>{
      if(response && response.status!==204)this.stop();
    }).catch(()=>this.stop()).finally(()=>{
      clearTimeout(timer);
      this.pending=undefined;
    });
  };
}
