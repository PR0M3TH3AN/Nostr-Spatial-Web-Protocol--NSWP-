import * as T from "three";
import type {ChrFine} from "./character-fine.js";
import {chrHair} from "./character-fur.js";
import {reachUnder} from "./near-reach.js";
import {sheetsBy, sheetsOf, sheetWays} from "./wall-sheets.js";

export interface ChrWalls {
  uniforms: {
    fineRange: T.IUniform<T.Vector2>;
    fineSheet: T.IUniform<T.DataArrayTexture|null>;
  };
  observe(renderer:T.WebGLRenderer):void;
}

// Standalone previews and worlds built without wall coatings use the same
// sheets. Only start the worker on a real draw, never during a CPU capture.
const independent={
  fineRange:{value:new T.Vector2(reachUnder(0),1)},
  fineSheet:{value:null as T.DataArrayTexture|null},
};
let loading:AbortController|undefined, readers=0, coats=0, hair:T.DataTexture|undefined;
async function load(job:AbortController) {
  for(const way of sheetWays()){
    if(job.signal.aborted)return;
    try {
      const data=await sheetsBy(way,job.signal);
      if(!job.signal.aborted)independent.fineSheet.value=sheetsOf(data);
      return;
    } catch { /* Try the local worker if the built sheet could not be read. */ }
  }
}

export class ChrWardrobe {
  walls?:ChrWalls;
  private reading=false;
  private hairy=false;
  constructor(readonly supplied:ChrFine={}) {}
  get range(){return this.walls?.uniforms.fineRange??independent.fineRange;}
  get sheets(){
    return this.supplied.sheets ? {value:this.supplied.sheets} :
      this.walls?.uniforms.fineSheet??independent.fineSheet;
  }
  get hair(){
    if(this.supplied.hair)return this.supplied.hair;
    if(!this.hairy){this.hairy=true;coats++;}
    return hair??=chrHair();
  }
  observe(renderer:T.WebGLRenderer,cloth:boolean){
    if(this.walls)return this.walls.observe(renderer);
    if(!cloth||this.supplied.sheets||this.reading||typeof document==="undefined")return;
    this.reading=true;
    if(++readers===1)void load(loading=new AbortController());
  }
  dispose(){
    if(this.reading && --readers===0){
      loading?.abort();
      loading=undefined;
      independent.fineSheet.value?.dispose();
      independent.fineSheet.value=null;
    }
    if(this.hairy && --coats===0){hair?.dispose();hair=undefined;}
    this.reading=this.hairy=false;
  }
}
