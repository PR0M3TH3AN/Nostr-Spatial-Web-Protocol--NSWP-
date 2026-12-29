import {clamp,mix,type V} from "./vehicle-skin.js";
export type Wear={seed:number,rust:number,dirt:number,overgrown:number};
export const abandoned:Wear={seed:7207,rust:.78,dirt:.67,overgrown:.51};
export function field(seed:number){
  const data=new Float32Array(65536);
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed>>>0)/4294967296;}
  return (x:number,y:number)=>{
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
    const k=(i&255)+((j&255)<<8),l=((i+1)&255)+((j&255)<<8);
    return mix(mix(data[k],data[l],a),mix(data[(k+256)&65535],data[(l+256)&65535],a),b);
  };
}
const palette:Record<string,V>={
  paper:[206,185,137],rubber:[48,47,44],iron:[76,72,64],rim:[173,168,143],chrome:[192,193,187],
  lens:[191,189,162],amber:[218,104,29],red:[158,32,20],seat:[83,62,45],
  dash:[53,58,53],void:[23,24,21],dial:[38,42,37],plate:[41,42,37]
};
const letters:Record<string,string>={
 G:"0111010000101111000101110",E:"1111110000111101000011111",O:"0111010001100011000101110",
 "0":"0111010011101011100101110","7":"1111100001000100010001000","2":"1111000001011101000011111",
 "4":"1001010010111110001000010","1":"0010001100001000010001110"
};
function stencil(word:string,x:number,y:number,unit:number){
 const i=Math.floor(x/unit),j=4-Math.floor(y/unit);
 return i>=0&&j>=0&&j<5&&i%6<5&&letters[word[Math.floor(i/6)]]?.[j*5+i%6]==="1";
}
export function patina({seed,rust,dirt,overgrown}:Wear){
  const noise=field(seed);
  return (kind:string,[x,y,z]:V,n:V,u:number,v:number,edge:number,curve:number,sky:number,light:number)=>{
    const X=x+.79*z,Y=y+.29*z-.14*x;
    const grain=noise(X/3,Y/3),fleck=noise(X/12,Y/12),spot=noise(X/43,Y/43);
    const cloud=.55*noise(X/320,Y/320)+.3*noise(X/87,Y/87)+.15*spot;
    const grainMix=.35*grain+.31*fleck+.34*spot;
    const vertical=1-Math.abs(n[1]),up=Math.max(0,n[1]);
    const material=palette[kind],rubber=kind==="rubber",rim=kind==="rim";
    const steel=!material||rim||kind==="iron",polish=kind==="chrome",lens=kind==="lens";
    const seam=clamp(1-edge/32)+clamp(2.4*curve);
    // Flow starts at the gutter, belt, wheel lip, lamp crimp or door return.
    const axle=Math.abs(Math.abs(z)-1330);
    const lip=axle<435?396+Math.sqrt(435**2-axle**2):0;
    const ledge=y<lip?lip:y<935?935:y<1230?1230:y<1320?1320:2036;
    const down=Math.max(0,ledge-y),waterline=clamp((562-y)/148);
    const source=noise(X/41,ledge*.065);
    const streak=vertical*clamp(1-down/(31+source*520))*clamp(3.9*(source-.41))*noise(X/7+spot*.63,y/283);
    const water=clamp(.58*up*sky+.38*(1-light)+.52*waterline+streak+.21*seam);
    const mud=dirt*.72*clamp((635-y)/146+grainMix*1.51-1.01);
    const acid=(kind==="sill"?.16:0)+cloud*.63+grainMix*.7+.29*water+.15*seam+.24*waterline+.14*streak+(rim?.11:0)+(kind==="bumper"?.16:0);
    const eaten=steel?clamp((acid-(1.41-rust*.59))*16)*clamp(6*rust):0;
    const primer=steel?clamp((acid-(1.38-rust*.59))*25)*clamp(6*rust):0;
    const moss=overgrown*.72*clamp((water+spot*.51+cloud*.48-1.04)*6);
    const chalk=clamp(.48*up*sky+.52*cloud);
    let col:V=material??(y>1265?[177,177,150]:[60,112,116]);
    if(kind.startsWith("paint")){const c=Number(kind.slice(5));col=[c>>16&255,c>>8&255,c&255];}
    if(!material&&!kind.startsWith("paint")&&y<1265&&y>1183)col=[196,151,66];
    if(kind==="staff")col=Math.floor(z/190)%2?[177,55,36]:[225,212,175];
    if(kind==="cargo"&&Math.abs(x)>840&&stencil("GEO 07",(-Math.sign(x)*z)+388,y-1496,46)&&grainMix>.29)col=[45,72,74];
    if(kind==="plate"&&stencil("72041",u*425-28,v*129-26,13))col=[212,200,155];
    let metal=polish?1:kind==="iron"?.5:0;
    let rough=polish?.16:lens?.17:rubber?.86:material&&!rim?.68:.29+chalk*.28;
    let bump=grainMix*.52;
    let tone=.83+.31*cloud+.33*(grainMix-.5);
    if(rubber){
      const crack=clamp(1-Math.abs(fleck+.25*spot-.59)*31);
      tone-=crack*.44;bump-=crack;
    }
    if(lens){const flute=Math.cos(x*.45);tone+=.25*flute+.18*Math.sin(y*.14);bump+=1.5*flute;}
    if(polish&&grainMix>.76){tone*=.31;bump=-1;rough=.72;metal=0;}
    if(steel){
      bump+=primer*1.8-eaten*(2+grain*3);
      rough=mix(rough,.79+.16*grain,primer);
      metal*=1-primer;
    }
    const shade=clamp(.45*grain+.43*fleck+.53*spot+.29*cloud-.45);
    const dust=dirt*clamp(.39*(1-light)+streak*.44+.36*grainMix+.14*seam);
    const rgb=col.map((c,i)=>{
      let f=mix(c,[207,202,172][i],material?0:chalk*.39);
      f=mix(f,[135,93,59][i],primer);
      f=mix(f,[50,30,19][i]+[135,69,30][i]*shade,eaten);
      f=mix(f,[108,93,71][i],dust);
      f=mix(f,[74,60,43][i],mud);
      f=mix(f,[66,81,31][i],moss);
      return f*tone*(1-.59*streak*dirt);
    });
    const ao=(.34+.66*light)*(1-.22*clamp(seam))*(.58+.42*clamp(y/540));
    return [...rgb,mix(rough,.87,clamp(dust+mud+moss)),metal*(1-mud),ao,bump,water];
  };
}
