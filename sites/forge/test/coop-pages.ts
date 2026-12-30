// Two real editors that build in one world, over a line with the rules of the real one: nothing comes twice, and of each name a page
// takes a few at once and then one a second.
import * as T from "three";
import {expect,vi} from "vitest";
import {room} from "nswp-sdk";
import {readValueWord,VALUE_SAID} from "../../../packages/sdk/src/room-values.js";
import {buildPage} from "./build-page.js";
import {Coop} from "../src/coop.js";
import type {Recipe} from "../src/voxel/recipe.js";

type Page=Awaited<ReturnType<typeof buildPage>>;
export type Builder=Page&{team:Coop;key:string;words:string[];after(ms:number):Promise<void>;act(id:string,value?:string):unknown};
const FAR_MS=20;

/** `lost`: whether a word on its way gets lost. `guests`: how many. `heard`: what arrives in its place, or nothing. */
export async function pages(world:Recipe,{lost=()=>false,guests=1,heard=(_,v)=>v}:{lost?:(name:string,from:string)=>boolean;guests?:number;heard?:(name:string,value:any,from:string)=>unknown}={}){
  const lines=new Map<string,{events:Map<string,(...a:any[])=>void>;members:{pubkey:string;name:string}[]}>(),builders:Builder[]=[];
  const gates=new Map<string,{left:number;at:number}>(),dropped:string[]=[];
  // The room lets a few of one name in at once, then one a second.
  const passes=(key:string)=>{
    const now=Date.now(),g=gates.get(key)??{left:VALUE_SAID.burst,at:now};
    g.left=Math.min(VALUE_SAID.burst,g.left+(now-g.at)/1000*VALUE_SAID.perSecond);g.at=now;gates.set(key,g);
    if(g.left<1)return false;
    g.left--;return true;
  };
  const keys=["a","b","c","d"].map(k=>k.repeat(64));
  let next=0;
  vi.spyOn(room,"join").mockImplementation((async()=>{
    const self=keys[next++]!,events=new Map<string,(...a:any[])=>void>(),line={events,members:[] as {pubkey:string;name:string}[]};
    for(const [key,l] of lines){l.members.push({pubkey:self,name:"Friend"});line.members.push({pubkey:key,name:"Friend"});}
    lines.set(self,line);
    return {self:{pubkey:self},get members(){return line.members;},on:(k:string,f:(...a:any[])=>void)=>events.set(k,f),sendPose(){},block(){},
      leave(){lines.delete(self);for(const [,l] of lines){l.members=l.members.filter(m=>m.pubkey!==self);l.events.get("leave")?.({pubkey:self});}},
      tellValue(word:string,to?:string){
        const v=readValueWord(word);
        if(!v)throw Error("Not a word of the room: "+word.length);
        if(lost(v.name,self))return;
        setTimeout(()=>{
          if(!passes(self+to+v.name)){dropped.push(v.name);return;}
          const value=heard(v.name,structuredClone(v.value),self);
          if(value!==undefined)lines.get(to!)?.events.get("value")?.({pubkey:self},v.name,value);
        },FAR_MS);
      }};
  }) as never);
  for(let i=0;i<=guests;i++){
    const p=await buildPage(world);
    (document as {hidden:boolean}).hidden=false;
    const rows=new Map<string,any>(),words:string[]=[];
    Object.defineProperty(p.f.view,"active",{value:true,writable:true,configurable:true});
    const add=p.controls.add.bind(p.controls);
    p.controls.add=((...r:any[])=>{for(const x of r)rows.set(x.id,x);return add(...r);}) as never;
    p.said.mockImplementation((t:any)=>{words.push(String(t));});
    const team=new Coop({scene:new T.Scene(),controls:p.controls} as never,p.f);
    p.f.team=team;
    builders.push({...p,team,key:keys[i]!,words,after:ms=>new Promise(done=>setTimeout(done,ms)),act:(id,value)=>rows.get(id)!.act(value)});
  }
  const [host,...others]=builders as [Builder,...Builder[]];
  await host.act("team-host");
  expect(host.team.hosting).toBe(true);
  const session=vi.mocked(room.join).mock.calls[0]![0]!.name!.slice(6);
  for(const g of others){
    vi.stubGlobal("location",new URL("https://forge.test/#forge-invite="+session+"."+host.key));
    await g.act("team-accept");
    await vi.waitFor(()=>expect(host.words.at(-1)).toMatch(/^Co-op request/),{timeout:4000});
    await host.act("team-allow-0");
    await vi.waitFor(()=>expect(g.team.summary).toMatch(/^Co-op/),{timeout:6000,interval:20});
  }
  for(const b of builders)b.words.length=0;
  /** All that was pressed is on every page, and they are the same world. */
  const agree=async(timeout=30000)=>{
    await vi.waitFor(()=>{
      for(const b of builders)expect([b.team.active,b.team.blocked]).toEqual([true,false]);
      expect(new Set(builders.map(b=>b.team.summary.match(/\d+$/)?.[0])).size).toBe(1);
      expect(new Set(builders.map(b=>b.f.root)).size).toBe(1);
    },{timeout,interval:25});
  };
  const close=()=>{for(const b of builders)b.team.close();};
  return {host,guest:others[0]!,others,builders,agree,close,dropped};
}
