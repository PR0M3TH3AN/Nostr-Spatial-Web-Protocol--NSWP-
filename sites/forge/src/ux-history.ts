import { studio, type Studio, type Block } from "./voxel/studio.js";
let defaults:Studio|undefined;

// The history already owns both snapshots. Remember only the words while the
// step exists, rather than comparing a whole world on each toolbar update.
const names = new WeakMap<object,string>();
const piece = (b?:Block) => b?.sketch?.width ? "path" : b?.type ?? "piece";
const same = (a:unknown,b:unknown) => a===b || JSON.stringify(a)===JSON.stringify(b);
const collections = [
  ["entities","entrance"], ["lights","light"], ["effects","effect"], ["signs","sign"],
  ["decals","decal"], ["zones","volume"], ["plants","plant"], ["marks","ground stroke"],
  ["models","model"], ["waters","water"], ["rules","game rule"], ["joints","joint"],
] as const;
const settings = [
  ["paint","material"],["surface","surface"],["sea","water level"],["wind","wind"],
  ["game","HUD"],["motion","movement"],["inputs","input"],["visitors","visitor"],
  ["sky","sky color"],["fill","ambient light"],["sun","sunlight"],["azimuth","sun direction"],["elevation","sun angle"],
  ["sounds","sound"],["ranger","ranger"],["dive","diving rule"],["ocean","ocean"],["atmosphere","sky"],["climate","weather"],["backdrop","skybox"],["light","lighting"],
] as const;
export function layoutName(step:{before?:Studio;after?:Studio}){
  let label=names.get(step);
  if(!label){
    label=step.after ? describe(step.before,step.after) : fallback;
    names.set(step,label);
  }
  return label;
}
// A guest can change several pieces in one step. Only name a single
// insertion, removal or replacement when every survivor still matches.
const fallback="last change";
function changedRow(a:readonly unknown[], b:readonly unknown[]){
  if(Math.abs(a.length-b.length)>1)return -1;
  const [long,short]=a.length>b.length?[a,b]:[b,a];
  let i=0;
  while(i<short.length && same(long[i],short[i]))i++;
  if(i===long.length)return undefined;
  const offset=long.length-short.length;
  for(let j=i+1;j<long.length;j++)if(!same(long[j],short[j-offset]))return -1;
  return i;
}

function blockChange(a:Block[],b:Block[]){
  const i=changedRow(a,b);
  if(i===undefined)return;
  if(i<0)return fallback;
  if(a.length!==b.length)return a.length>b.length?"delete "+piece(a[i]):"add "+piece(b[i]);
  const p=a[i],q=b[i],name=piece(q);
  if(piece(p)!==name)return fallback;
  const keys=Object.keys({...p,...q}) as (keyof Block)[];
  const diff=keys.filter(k=>!same(p[k],q[k]));
  if(diff.every(k=>k==="w"||k==="d"||k==="h"))return "resize "+name;
  if(diff.every(k=>k==="x"||k==="y"||k==="z"))return "move "+name;
  if(diff.length!==1)return fallback;
  if(diff[0]==="openings")return "opening change";
  if(diff[0]==="finish")return name+" finish";
  return name+" edit";
}

function describe(before:Studio|undefined,after:Studio){
  const base=before??(defaults??=studio());
  let label=blockChange(base.blocks,after.blocks);
  if(label===fallback)return label;
  for(const [key,name] of collections){
    const a=base[key]??[], b=after[key]??[];
    if(a===b)continue;
    const i=changedRow(a,b);
    if(i===undefined)continue;
    if(label || i<0)return fallback;
    label=a.length>b.length?"delete "+name:a.length<b.length?"add "+name:name+" edit";
  }
  // Whoever goes takes along what they said, and a first line brings a voice: the first of these names all of them.
  for(const [key,name] of [["cast","character"],["scenes","scene"],["people","name or voice"]] as const){
    const a=base[key]??[], b=after[key]??[], i=a===b?undefined:changedRow(a,b);
    if(i===undefined)continue;
    if(label || i<0)return fallback;
    label=key==="people"?name+" change":a.length>b.length?"delete "+name:a.length<b.length?"add "+name:name+" edit";
    break;
  }
  for(const [key,name] of settings){
    if(same(base[key],after[key]))continue;
    if(label)return fallback;
    label=name+" change";
  }
  return label??fallback;
}
