import { assetId } from "./studio-assets.js";
import { readDraft, draftKey, type Model } from "./studio-model.js";
import { cleanName, nameOf } from "./studio-names.js";
import { id, localPrefix, pack, unpack, validId } from "./library.js";
import { FORMAT_WAITING } from "./far-switch.js";
import { device } from "./device.js";
import { account, Cloud } from "./cloud.js";
import { worldSigner } from "nswp-sdk/three";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

import { writingModels } from "./library-switch.js";
export type Mine = { rev:string; hash:string; name:string; at:number; model:Model };
export type Changes = { cards:Mine[]; gone:string[] };
type Shelf = Changes & { pending:string[] };
const empty = ():Shelf=>({cards:[],gone:[],pending:[]});
const encode = (rows:Changes)=>JSON.stringify({format:FORMAT_WAITING,...rows});
const digest = (text:string)=>bytesToHex(sha256(new TextEncoder().encode(text))).slice(0,24);
const invalid = "This model list could not be read. Nothing was replaced.";

export function snapshot(model:Model,name:string,rev=id(),at=Date.now()):Mine {
  const copy=readDraft(JSON.stringify(model),true).model;
  return {rev,at,model:copy,hash:assetId(copy),name:cleanName(name)||"My model"};
}
export function readModels(raw:string|null):Shelf {
  if(raw===null)return empty();
  const {format,cards,gone,pending=[]}=JSON.parse(raw);
  if(format!==FORMAT_WAITING||!Array.isArray(cards)||!Array.isArray(gone)||!Array.isArray(pending)||
    !gone.every(validId)||!pending.every(validId))throw Error(invalid);
  return {cards:cards.map(c=>{
    if(!validId(c?.rev)||!Number.isSafeInteger(c.at)||c.at<0||!c.name||cleanName(c.name)!==c.name)throw Error(invalid);
    const checked=snapshot(c.model,c.name,c.rev,c.at);
    if(checked.hash!==c.hash)throw Error(invalid);
    return checked;
  }),gone,pending};
}

// Observed removals only. Two editors can both retire A and submit B and C.
// A never reappears even if it arrives last. Both children remain editable.
export function mergeModels(now:Shelf, delta:Changes):Shelf {
  const gone=new Set([...now.gone,...delta.gone]);
  const byRev=new Map<string,Mine>();
  for(const card of [...now.cards,...delta.cards]){
    if(gone.has(card.rev))continue;
    const old=byRev.get(card.rev);
    if(old&&(old.hash!==card.hash||old.name!==card.name))throw Error(invalid);
    byRev.set(card.rev,card);
  }
  return {cards:[...byRev.values()].sort((a,b)=>b.at-a.at||a.rev.localeCompare(b.rev)),gone:[...gone],pending:now.pending};
}
const limit=4*1024*1024;
export async function modelBatch(change:Changes) {
  const text=await pack(new TextEncoder().encode(encode({cards:change.cards,gone:change.gone})),limit);
  const parts=text.match(/.{1,30000}/g)!;
  if(parts.length>99)throw Error("Save fewer models at once.");
  const key="fg-m-"+digest(text);
  return parts.map((part,i)=>({slot:key+"-"+i,data:parts.length+"."+part}));
}
export async function readBatches(records:Map<string,string>) {
  const changes:Changes[]=[];
  for(const [slot,first] of records){
    if(!/^fg-m-[a-f0-9]{24}-0$/.test(slot))continue;
    const base=slot.slice(0,-1), n=Number(first.split(".",1)[0]);
    if(!Number.isInteger(n)||n<1||n>99)throw Error(invalid);
    let text="";
    for(let i=0;i<n;i++){
      const data=records.get(base+i);
      if(!data?.startsWith(n+"."))throw Error("Some models are still arriving. Open Mine again.");
      text+=data.slice(data.indexOf(".")+1);
    }
    if(base!=="fg-m-"+digest(text)+"-")throw Error(invalid);
    changes.push(readModels(new TextDecoder().decode(await unpack(text,limit))));
  }
  return changes;
}
function legacy(model:Model,name:string) {
  return snapshot(model,name||"Studio model",digest("studio/1/"+assetId(model)+"/"+name),0);
}
function browserModel(){
  const raw=localStorage.getItem(draftKey);
  if(!raw)return;
  const m=readDraft(raw,true).model;
  // The name is a mutable hint beside the old draft, not a revision.
  return snapshot(m,nameOf(m)||"Studio model",digest("browser/1/"+assetId(m)),0);
}
export const modelOwner=()=>account(worldSigner());
const shelves=new Map<string|null,ModelShelf>();
export function myModels(){
  const who=modelOwner();
  if(!shelves.has(who))shelves.set(who,new ModelShelf(who));
  return shelves.get(who)!;
}
export class ModelShelf {
  private data=empty();
  private readonly prefix:string;
  private readonly key:string;
  private queue=Promise.resolve();
  private timer?:ReturnType<typeof setTimeout>;
  private sending?:Promise<void>;
  private loading?:Promise<void>;
  private listeners=new Set<()=>void>();
  message="";
  constructor(readonly who:string|null){
    this.prefix=localPrefix(who)+"models:";
    this.key=this.prefix+"library";
  }
  get current(){return this.who===modelOwner();}
  get cards(){return this.current?this.data.cards:[];}
  watch(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
  private tell(){for(const fn of this.listeners)fn();}
  private check(){if(!this.current)throw Error("Account changed. Open Mine again.");}
  private serial<T>(run:()=>Promise<T>){
    const task=this.queue.then(run);
    this.queue=task.then(()=>{},()=>{});
    return task;
  }
  private async commit(edit:(s:Shelf)=>Shelf){
    this.check();
    if(!writingModels)throw Error("Updating Mine needs the next Forge.");
    let next!:Shelf;
    await device.write(this.prefix,[[this.key,raw=>{
      this.check();
      next=edit(readModels(raw));
      return encode(next);
    }]]);
    this.data=next;
    this.tell();
  }
  open(){
    return this.serial(async()=>{
      this.check();
      const stored=readModels(await device.body(this.key));
      this.check();
      this.data=stored;
      let old:Mine|undefined;
      try{old=browserModel();}catch{this.message="The earlier Studio draft could not be opened. It is still on this device.";}
      if(old&&!stored.gone.includes(old.rev)&&!stored.cards.some(c=>c.rev===old.rev)){
        const add={cards:[old],gone:[]};
        // The old browser slot has no owner. Never copy it to an account by merely opening the Library.
        if(writingModels)await this.commit(s=>mergeModels(s,add));
        else this.data=mergeModels(stored,add);
      }
      this.tell();
      if(this.data.pending.length)this.schedule();
    });
  }
  change(before:Mine|undefined,after:Mine|undefined,branch=false){
    return this.serial(async()=>{
      await this.commit(s=>{
        if(before&&!branch&&!s.cards.some(c=>c.rev===before.rev))throw Error("This model changed. Choose it again.");
        const gone=before?[before.rev]:[],cards=after?[after]:[];
        const next=mergeModels(s,{cards,gone});
        if(this.who)next.pending=[...new Set([...s.pending,...gone,...cards.map(c=>c.rev)])];
        return next;
      });
      this.schedule();
    });
  }
  private schedule(){
    if(!this.who||!writingModels)return;
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>void this.flush().catch(()=>{}),5000);
  }
  async flush(){
    if(this.sending)return this.sending;
    if(!this.who||!writingModels)return;
    this.sending=this.send().catch(e=>{
      this.message="Kept here. Account save failed. Check My Worlds → Make room, then retry.";
      throw Error(this.message);
    }).finally(()=>{this.sending=undefined;this.tell();});
    return this.sending;
  }
  private async send(){
    await this.queue;
    this.check();
    const cloud=new Cloud(worldSigner());
    while(this.data.pending.length){
      const ids=new Set(this.data.pending.slice(0,40));
      const batch=await modelBatch({cards:this.data.cards.filter(c=>ids.has(c.rev)),gone:this.data.gone.filter(x=>ids.has(x))});
      // The first part advertises the batch. Send it only after its other parts.
      for(const part of batch.reverse()){
        this.check();
        await cloud.modelWrite(part.slot,part.data);
      }
      await this.serial(()=>this.commit(s=>({...s,pending:s.pending.filter(x=>!ids.has(x))})));
    }
    this.message="Saved to your account";
  }
  refresh(){
    if(!this.who)return Promise.resolve();
    if(this.loading)return this.loading;
    this.check();
    const cloud=new Cloud(worldSigner());
    this.loading=(async()=>{
      const old=await cloud.studioRead();
      const records=await cloud.modelRecords();
      const changes=await readBatches(records);
      if(old)changes.push({cards:[legacy(old.model,old.name)],gone:[]});
      await this.serial(async()=>{
        this.check();
        const combine=(s:Shelf)=>changes.reduce(mergeModels,s);
        if(writingModels&&changes.length)await this.commit(combine);
        else this.data=combine(this.data);
      });
    })().catch(()=>{this.message="Couldn’t refresh Mine. Your models on this device are still here.";})
      .finally(()=>{this.loading=undefined;this.tell();});
    return this.loading;
  }
}

// Draft.line follows the Studio's Undo stack across New, Open and Change.
// It is deliberately separate from Draft.source, which can replace placed copies.
export class StudioKeeper {
  private lines=new Map<number,{shelf:ModelShelf; card:Mine}>();
  private last:{model:Model;name:string;line:number};
  private pending=Promise.resolve();
  private kept?:typeof this.last;
  private failed=false;
  constructor(private draft:import("./studio-model.js").Draft,private warn:(words:string)=>void){
    this.last=this.state();
  }
  private state(){const {line,model,name}=this.draft;return {line,model,name};}
  editing(card:Mine){
    this.lines.set(this.draft.line,{shelf:myModels(),card});
    this.kept=this.last=this.state();
    this.failed=false;
  }
  get saved(){
    const d=this.draft,k=this.kept;
    return !!k&&k.line===d.line&&k.model===d.model&&k.name===d.name&&!!this.lines.get(d.line)?.shelf.current;
  }
  observe(force=false){
    const d=this.draft;
    if(this.last.model===d.model&&this.last.name===d.name&&this.last.line===d.line&&(!force||this.saved))return;
    const state=this.last=this.state(),{line,model,name}=state;
    const shelf=myModels();
    this.pending=this.pending.then(async()=>{
      const old=this.lines.get(line);
      if(old&&old.shelf!==shelf&&!force)throw Error("Account changed. Choose Keep in Mine to save a copy.");
      const prior=old?.shelf===shelf?old.card:undefined;
      const card=snapshot(model,name);
      if(!prior||prior.hash!==card.hash||prior.name!==card.name||force&&!shelf.cards.some(c=>c.rev===prior.rev)){
        await shelf.change(prior,card,true);
        this.lines.set(line,{shelf,card});
      }
      this.failed=false;
      this.kept=state;
    }).catch(e=>{
      this.failed=true;
      this.warn(e.message?.startsWith("Account changed")?e.message:"Couldn’t keep this model. Make room on this device or save it to a file.");
    });
  }
  async save(sync=false){
    this.observe(true);
    await this.pending;
    if(this.failed||!this.saved)return false;
    if(sync){
      const shelf=myModels();
      if(!shelf.who)throw Error("Open your account first.");
      await shelf.flush();
    }
    return true;
  }
}
