import {abandoned,type Wear} from "./vehicle-wear.js";
import {glassChoices,windscreen,type Glass} from "./vehicle-glass.js";
import type {Model} from "./vehicle-tools.js";
export type Choice={wear:Wear,glass:Glass,model?:Model,site:"van"|"inn"|"cabin"};
export type Edit=
 | {do:"Make it old",model?:Model,wear?:Partial<Wear>}
 | {do:"Glass",look:Glass["look"],tempered?:boolean,seed?:number}
 | {do:"Crack point",point:[number,number]}
 | {do:"Inspect",site:Choice["site"]}
 | {do:"Undo"};
function range(x:number){if(!Number.isFinite(x)||x<0||x>1)throw Error("Choose a value from zero to one.");return x;}
export class Choices{
  value:Choice={wear:abandoned,glass:windscreen,site:"van"};
  private previous?:Choice;
  edit(command:Edit){
    const old=this.value;
    if(command.do==="Undo"){
      if(this.previous)this.value=this.previous;
      this.previous=undefined;
      return this.value;
    }
    const next={...old};
    switch(command.do){
      case "Make it old":{
        const wear={...old.wear,...command.wear};
        for(const x of [wear.rust,wear.dirt,wear.overgrown])range(x);
        if(!Number.isSafeInteger(wear.seed))throw Error("Choose a whole seed.");
        next.wear=wear;next.site="van";
        if(command.model)next.model=command.model;
        break;
      }
      case "Glass":
        if(!glassChoices.includes(command.look))throw Error("Choose a glass finish.");
        if(command.seed!==undefined&&!Number.isSafeInteger(command.seed))throw Error("Choose a whole seed.");
        next.glass={...old.glass,look:command.look,seed:command.seed??old.glass.seed,tempered:command.tempered??old.glass.tempered};
        break;
      case "Crack point":
        next.glass={...old.glass,point:[range(command.point[0]),range(command.point[1])]};
        break;
      case "Inspect":
        if(!["van","inn","cabin"].includes(command.site))throw Error("Choose a window.");
        next.site=command.site;next.model=undefined;
        break;
      default:throw Error("Unknown edit.");
    }
    this.previous=old;this.value=next;return next;
  }
}
