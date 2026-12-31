// Private world IDs are 24 hex digits taken from a v4 UUID. Reserve the version
// nibble (normally 4) for imported levels. The first six digits identify the
// source, leaving 66 random bits so independent offline saves stay distinct.
// Older clients already preserve the complete ID on every revision and rename.
import { id, living, merge, type Entry, type Mark } from "./library.js";
import {fromLevel} from "./level-link.js";
import type { UiAction } from "nswp-sdk/ui";

export type Level = { tag:string; name:string; note:string };
export function levelId(tag:string) {
  if(!/^[a-f0-9]{6}$/.test(tag))throw Error("Unknown source.");
  const key=id();
  return tag+key.slice(6,12)+"d"+key.slice(13);
}

export function levelRows(tag:string,rows:Entry[],marks:Mark[]) {
  const seen=new Set<string>();
  return living(merge(rows),marks).filter(r=>{
    if(!fromLevel(tag,r.world)||seen.has(r.world))return false;
    seen.add(r.world);return true;
  });
}
export function when(date:number){
  return new Date(date).toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"});
}
export type Shelf={rows:Entry[];online:boolean};
type Port={
  who():string|null; name?():string|null; login():void; original?():void; redraw():void;
  read(owner:string):Promise<Shelf>;
  save(owner:string,still:()=>boolean,online:boolean):Promise<Entry>;
  open(owner:string,row:Entry,chosen:boolean):void;
};
export class LevelMenu{
  private owner:string|null=null;
  private version=0;
  private shelf:Shelf={rows:[],online:false};
  private busy="";
  private asking=false;
  private message="";

  private page=0;
  constructor(readonly level:Level,private p:Port){}
  async refresh(){
    const owner=this.owner=this.p.who(),n=++this.version;
    this.asking=false;this.page=0;
    this.message="";this.shelf={rows:[],online:false};
    this.busy=owner?"Checking My Worlds…":"";
    this.p.redraw();
    if(!owner)return;
    try{
      const next=await this.p.read(owner);
      if(n===this.version&&owner===this.p.who())this.shelf=next;
    }catch{if(n===this.version)this.message="Couldn’t read My Worlds. Check again.";}
    finally{if(n===this.version){this.busy="";this.p.redraw();}}
  }
  private async confirm(){
    const owner=this.owner,n=this.version,still=()=>this.version===n&&owner===this.p.who();
    if(!owner||!still())return this.refresh();
    if(!this.asking||this.busy)return;
    this.asking=false;this.busy="Saving…";this.message="";this.p.redraw();
    try{
      const approvedOnline=this.shelf.online;
      const fresh=await this.p.read(owner);
      if(!still())return;
      this.shelf=fresh;
      if(fresh.rows.length)return;
      const saved=await this.p.save(owner,still,approvedOnline);
      if(!still())return;
      this.shelf={rows:[saved],online:!!saved.event};
      this.message=saved.event?"Saved to your account.":"Only on this device. Open it and use Save to account to retry.";
    }catch(e){
      if(still())this.message="Not saved, keep this page open. "+(e instanceof Error?e.message:"Check My Worlds.");
    }finally{if(n===this.version){this.busy="";this.p.redraw();}}
  }
  rows(section:string):UiAction[]{
    const {level,p}=this,items:UiAction[]=[];
    const add=(key:string,label:()=>string,show:()=>boolean,act:()=>void|Promise<void>,line=false)=>{
      items.push({section,id:"fg-level-"+key,label,hidden:()=>!show(),act,...(line?{kind:"line" as const}:{})});
    };
    const here=()=>this.owner===p.who(),copies=()=>here()?this.shelf.rows:[],idle=()=>!this.busy&&!this.asking;
    const offer=()=>idle()&&!copies().length&&!this.message;
    add("account",()=>this.owner&&here()?"Signed in as "+(p.name?.()||"BitLogin")+" · "+this.owner.slice(0,8)+"…"+this.owner.slice(-4):"Sign in with BitLogin to save.",()=>true,()=>{},true);
    add("status",()=>this.busy||this.message||"Account unavailable. Only this device was checked.",()=>!!(this.busy||this.message||this.owner&&!this.shelf.online),()=>{},true);
    add("note",()=>level.note,()=>!!level.note&&(offer()||this.asking),()=>{},true);
    add("save",()=>"Save "+level.name+" to My Worlds",offer,()=>{
      if(!here())return this.refresh();
      if(!this.owner)return p.login();
      this.asking=true;p.redraw();
    });
    add("confirm",()=>this.shelf.online?"Save to account":"Save on this device",()=>this.asking,()=>this.confirm());
    add("cancel",()=>"Cancel",()=>this.asking,()=>{this.asking=false;p.redraw();});
    const at=(i:number)=>copies()[this.page+i];
    for(let i=0;i<3;i++){
      add("edit-"+i,()=>{
        const r=at(i);
        return r?"Edit my "+level.name+(copies().length>1?" · "+r.name+" · "+when(r.date):""):"";
      },()=>idle()&&!!at(i),()=>{
        if(!here())return this.refresh();
        const row=at(i);
        if(this.owner&&row&&idle())p.open(this.owner,row,copies().length>1);
      });
    }
    add("date",()=>{
      const r=at(0);
      return r?(this.shelf.online&&r.event?"Yours, saved ":"On this device · ")+when(r.date)+" · "+r.name:"";
    },()=>idle()&&copies().length===1,()=>{},true);
    add("more",()=>"More copies",()=>copies().length>3,()=>{this.page=this.page+3<copies().length?this.page+3:0;p.redraw();});
    add("original",()=>"Open the original",()=>idle()&&!!copies().length,()=>{
      p.original?.();
    });
    add("retry",()=>"Check My Worlds again",()=>idle()&&!!this.owner&&(!this.shelf.online||!!this.message),()=>this.refresh());
    return items;
  }
}
