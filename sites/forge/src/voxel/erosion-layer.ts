// One bounded, immutable layer per generated base. Store little-endian
// signed millimetres at half the generator resolution. Outside the original
// footprint the adjustment is zero, including in adjacent atlas districts.
export const erosionSize=129;
const count=erosionSize*erosionSize;
export type Erosion={strength:number; deltas:string};
const decoded=new WeakMap<Erosion,Int16Array>();

export function packErosion(strength:number,values:Int32Array):Erosion {
  if(values.length!==count)throw Error("Invalid erosion dimensions.");
  let bytes="";
  for(const value of values)bytes+=String.fromCharCode(value&255,(value>>8)&255);
  return {strength,deltas:btoa(bytes)};
}

function unpack(e:Erosion){
  const old=decoded.get(e);
  if(old)return old;
  const bytes=atob(e.deltas),data=new Int16Array(count);
  if(bytes.length!==count*2 || btoa(bytes)!==e.deltas)throw Error("Invalid erosion data.");
  for(let i=0;i<count;i++)data[i]=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8);
  decoded.set(e,data);
  return data;
}

// A stroke, Undo and Redo often validate new objects containing the same
// layer. Reuse only an exact match, including the validation bounds.
let previous: {span:number; layer:Erosion}|undefined;
export function readErosion(e:Erosion,span:number):Erosion {
  if(!e || !Number.isInteger(e.strength) || e.strength<1 || e.strength>100 ||
     typeof e.deltas!=="string" || e.deltas.length!==4*Math.ceil(count*2/3) ||
     Object.keys(e).some(k=>k!=="strength"&&k!=="deltas"))throw Error("Invalid erosion layer.");
  if(previous?.span===span && previous.layer.strength===e.strength && previous.layer.deltas===e.deltas)
    return previous.layer;
  const verified=Object.freeze({strength:e.strength,deltas:e.deltas});
  const data=unpack(verified), limit=span/128*2.5*e.strength/100;
  for(let i=0;i<count;i++) {
    if(!data[i])continue;
    const x=i%129-64,z=Math.floor(i/129)-64;
    if(Math.abs(data[i])>limit || Math.abs(x)===64 || Math.abs(z)===64 || x*x+z*z<=9)
      throw Error("Erosion exceeds the landscape boundary or depth.");
  }
  previous={span,layer:verified};
  return verified;
}

export function erosionAt(e:Erosion,i:number,j:number) {
  if(Math.abs(i)>=128 || Math.abs(j)>=128)return 0;
  const data=unpack(e);
  const index=((j+128)>>1)*129+((i+128)>>1);
  const a=index+(i&1),b=(j&1)*129;
  return (data[index]+data[a]+data[index+b]+data[a+b])/4;
}
