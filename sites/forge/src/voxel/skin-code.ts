// Format 31. Only 49 of the 9 x 9 ray origins can be in the circular
// footprint. Store whole millimetres where possible. Never round clearance:
// it protects a second surface on the far side of a thin wall.
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const cells=Array.from({length:81},(_,i)=>i).filter(i=>(i%9-4)**2+(Math.floor(i/9)-4)**2<=16);
const invalid=():never=>{throw Error("Invalid surface patch.");};
// 116 ASCII characters + quotes, separators and a signed district point.
export const PATCH_CHARS=116;

export function patchFace(code:string) {
  const f=alphabet.indexOf(code[0])&7;
  if(f>=6)invalid();
  return f<3?f+1:2-f;
}

function predict(field:Int32Array,k:number){
  const a=k%9?field[k-1]:0,b=k>=9?field[k-9]:0,c=k%9 && k>=9?field[k-10]:0;
  return Math.max(Math.min(a,b),Math.min(Math.max(a,b),a+b-c));
}

// Rice residuals with a bounded unary prefix. A long outlier is literal.
function width(values:number[],bits:number){
  let best=Infinity,chosen=0;
  for(let n=0;n<bits;n++){
    let cost=0, largest=0;
    for(let i=0;i<values.length;i++){
      const q=values[i]>>>n;
      cost+=q>=5?5+bits:1+n+q;
      if(q>largest)largest=q;
    }
    if(cost<best){best=cost;chosen=n;}
    if(largest<=1)break; // Every larger width costs at least one more bit per value.
  }
  return best*16+chosen;
}
export function encodePatch(data:number[]) {
  const face=data[0];
  if(!Number.isInteger(face)||!face||Math.abs(face)>3||data.length!==82)invalid();
  const present=cells.filter(i=>data[i+1]);
  if(!data[41])invalid();
  const h=new Int32Array(81),m=new Int32Array(81);
  // Smooth on a broad face often repeats whole columns or rows.
  const matches=present.map(i=>{
    for(const d of [9,1,8,10])if(i>=d && data[i+1-d]===data[i+1])return d;
    return 0;
  });
  const repeat=matches.filter(Boolean).length>=present.length/4;
  const signed=(v:number)=>v<0?-2*v-1:2*v;
  // Header, occupancy, copy flags and exact clearance have the same
  // cost at every precision. Avoid emitting any stream that cannot fit.
  let fixed=65;
  for(let j=0;j<present.length;j++){
    if(repeat)fixed++;
    if(repeat && matches[j])fixed+=2;
    else fixed+=((data[present[j]+1]>>>10)&63)===63?1:7;
  }
  for(let shift=0;shift<=7;shift++){
    const lift=1<<shift, move=1<<Math.max(0,shift-3);
    const dh:number[]=[],dm:number[]=[];
    for(let index=0;index<present.length;index++){
      const i=present[index];
      const t=data[i+1];
      h[i]=Math.round(((t>>>16)-8192)/lift);
      m[i]=Math.round(((t&1023)-512)/move);
      if(repeat && matches[index])continue;
      dh.push(signed(h[i]-predict(h,i)));
      dm.push(signed(m[i]-predict(m,i)));
    }
    const hb=15-shift,mb=12-Math.max(0,shift-3);
    const heights=width(dh,hb),moves=width(dm,mb);
    if(fixed+(heights>>>4)+(moves>>>4)>PATCH_CHARS*6)continue;
    const a=heights&15,b=moves&15;
    let out="",word=0,used=0;
    function put(v:number,n:number){
      word|=v<<used;used+=n;
      while(used>=6){out+=alphabet[word&63];word>>>=6;used-=6;}
    }
    function rice(v:number,n:number,bits:number){
      const q=v>>>n;
      if(q>=5){put(31,5);put(v,bits);}
      else {put((1<<q)-1,q+1);put(v&((1<<n)-1),n);}
    }
    put(face>0?face-1:2-face,3);put(shift,4);put(+repeat,1);put(a,4);put(b,4);
    for(const i of cells)put(+!!data[i+1],1);
    for(let j=0,n=0;j<present.length;j++){
      if(repeat){
        put(+!!matches[j],1);
        if(matches[j]){put([9,1,8,10].indexOf(matches[j]),2);continue;}
      }
      const limits=(data[present[j]+1]>>>10)&63;
      put(+(limits!==63),1);
      if(limits!==63)put(limits,6);
      rice(dh[n],a,hb);rice(dm[n],b,mb);n++;
    }
    if(used)put(0,6-used);
    return out;
  }
  // A completely irregular patch can defeat prediction. Bound this case
  // too. 7 header bits + 49 x 14 bits fit in 116 characters. Use the nearer
  // of the two stops, so neither side of a thin surface loses protection.
  let out="",word=(face>0?face-1:2-face)|(8<<3),used=7;
  for(const i of cells){
    const t=data[i+1];
    if(t){
      const height=32+Math.round(((t>>>16)-8192)/224);
      const delta=16+Math.round(((t&1023)-512)/28);
      const stop=Math.min((t>>>10)&7,(t>>>13)&7);
      if(height<1||height>63||delta<1||delta>31)invalid();
      word|=(height+(delta<<6)+(stop<<11))<<used;
    }
    used+=14;
    while(used>=6){out+=alphabet[word&63];word>>>=6;used-=6;}
  }
  return out+alphabet[word];
}

function decode(code:string){
  if(typeof code!=="string" || !code.length || code.length>PATCH_CHARS)invalid();
  let pos=0,word=0,used=0;
  function get(n:number){
    while(used<n){
      if(pos>=code.length)invalid();
      const part=alphabet.indexOf(code[pos++]);
      if(part<0)invalid();
      word|=part<<used;used+=6;
    }
    const v=word&((1<<n)-1);
    word>>>=n;used-=n;
    return v;
  }
  function rice(n:number,bits:number){
    let q=0;
    while(q<5 && get(1))q++;
    const u=q===5?get(bits):(q<<n)+get(n);
    if(q===5 && u>>>n<5)invalid();
    return (u>>>1)^-(u&1);
  }
  const out=new Int32Array(82),h=new Int32Array(81),m=new Int32Array(81);
  out[0]=patchFace(code);
  get(3);
  const shift=get(4);
  if(shift===8){
    for(const i of cells){
      const t=get(14);
      if(!t)continue;
      if(!(t&63)||!((t>>>6)&31))invalid();
      const height=((t&63)-32)*224,delta=(((t>>>6)&31)-16)*28;
      out[i+1]=(height+8192)*65536+(t>>>11)*9216+delta+512;
    }
    if(!out[41]||pos!==code.length||word!==0)invalid();
    return out;
  }
  const repeat=get(1),a=get(4),b=get(4),ms=Math.max(0,shift-3);
  if(shift>7 || a>=15-shift || b>=12-ms)invalid();
  const present=cells.filter(()=>get(1));
  if(!present.includes(40))invalid();
  for(const i of present){
    if(repeat && get(1)){
      const src=i-[9,1,8,10][get(2)];
      if(src<0 || !out[src+1])invalid();
      h[i]=h[src];m[i]=m[src];out[i+1]=out[src+1];continue;
    }
    const explicit=get(1),limits=explicit?get(6):63;
    if(explicit && limits===63)invalid();
    h[i]=predict(h,i)+rice(a,15-shift);
    m[i]=predict(m,i)+rice(b,12-ms);
    const height=h[i]*(1<<shift),delta=m[i]*(1<<ms);
    if(Math.abs(height)>6400 || Math.abs(delta)>424)invalid();
    out[i+1]=(height+8192)*65536+limits*1024+delta+512;
  }
  if(pos!==code.length || word!==0)invalid();
  return out;
}

// Reject corrupt input while reading the recipe. A worker receiving a
// structured clone rebuilds each validated patch on first use.
const cache=new WeakMap<string[],{code:string;data:Int32Array}[]>();
export function readPatch(patches:string[],i:number){
  let list=cache.get(patches);
  if(!list)cache.set(patches,list=[]);
  const code=patches[i];
  if(!list[i] || list[i].code!==code)list[i]={code,data:decode(code)};
  return list[i].data;
}
