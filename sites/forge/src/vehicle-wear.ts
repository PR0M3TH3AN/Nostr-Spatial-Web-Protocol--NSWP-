import {clamp,mix,type V} from "./vehicle-skin.js";
export type Wear={seed:number,rust:number,dirt:number,overgrown:number,coachwork?:boolean};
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
  dash:[53,58,53],void:[23,24,21],dial:[38,42,37],plate:[41,42,37],legend:[213,204,166]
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
// Cut stencil for the survey crew. Straight guides and rounded bowls, with
// a pair of thin ties where the middle of a letter must stay in the mask.
function crew(x:number,y:number){
  const i=Math.floor(x/178),u=x-i*178-74,v=y-111,a=Math.abs(u),b=Math.abs(v);
  if(b>111||a>74||i<0||i>5||i===3)return false;
  if(i===1)return u< -43||b>81||(b<15&&u<43);
  if(i===5)return v>80||Math.abs(u-.55*v-8)<18;
  const curved=(r:number)=>Math.hypot(Math.max(0,a-17),Math.max(0,b-54))<=r;
  const rim=curved(57)&&!curved(26);
  if(i===0)return (rim&&(u<0||v< -12||v>46))||(v>=-23&&v<8&&u>0);
  if(i===4&&Math.abs(u-.45*v)<10)return true;
  return rim&&b>7;
}
export function patina({seed,rust,dirt,overgrown,coachwork}:Wear){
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
    // Measure in the sheet metal, not UV space. Stains follow the fastener
    // above them. A given chip retains its x coordinate as water runs down.
    let bleed=0,damage=0,rub=0;
    if(coachwork&&steel){
      const side=Math.abs(x)>850&&Math.abs(z)<2080, along=side?z:Math.abs(x);
      const h=y+(side&&x>0&&z>810?(2030-z)*.035:0);
      const sourceAt=(a:number,b:number,r:number)=>{
        const dy=b-h,dx=along-a;
        damage=Math.max(damage,clamp(1-Math.hypot(dx,dy)/r));
        if(dy>0)bleed=Math.max(bleed,clamp(1-Math.abs(dx+6*(spot-.5))/(r*.49))*clamp(1-dy/(7*r)));
      };
      if(side){
        if(z>810){
          for(const k of [966,1224])for(const a of [1930,1960])sourceAt(a,k,36);
          sourceAt(933,1182,32);sourceAt(1080,1182,29);
          rub=clamp(1-Math.abs(z-1004)/94)*clamp(1-Math.abs(h-1164)/44);
        }else for(const a of [-2010,-940,744])sourceAt(a,2010,59);
        damage=Math.max(damage,clamp(1-Math.abs(h-lip)/46)*.72);
      }else if(z>2210){
        sourceAt(463,898,44);sourceAt(739,898,37);sourceAt(537,1270,45);
        damage=Math.max(damage,clamp(1-Math.abs(Math.hypot(along-601,h-898)-150)/23)*.65);
      }else if(z< -2230)for(const k of [690,1640])sourceAt(706,k,67);
      if(h<890){
        // Stagger chip sites and omit whole patches sheltered from road grit.
        const row=Math.floor((h-340)/105);
        for(let k=row;k<=row+2;k++){
          const offset=46*k+noise(812,k)*300,i=Math.floor((along+offset)/133);
          const grit=noise(i+75,k+102);
          if(grit>.68){
            const a=133*i-offset+28+76*noise(i+9,k+22),b=360+105*k+67*noise(i,k+11);
            sourceAt(a,b,10+19*noise(i+73,k+6));
            if(grit>.82)sourceAt(a-13,b+8,12);
          }
        }
        if(side&&z<810){
          sourceAt(-726,676,56);sourceAt(-556,676,41);
          damage=Math.max(damage,.82*clamp(1-Math.abs(Math.max(Math.abs(z+642)-105,Math.abs(h-765)-94))/29));
        }
      }
      damage=Math.max(damage,.64*clamp(seam),.81*clamp((504-h)/94),.53*streak);
    }
    const acid=coachwork ? .16+.9*damage+.42*grainMix+.28*cloud+.16*water+.17*bleed : (kind==="sill"?.16:0)+cloud*.63+grainMix*.7+.29*water+.15*seam+.24*waterline+.14*streak+(rim?.11:0)+(kind==="bumper"?.16:0);
    const eaten=steel?clamp((acid-(1.41-rust*.59))*16)*clamp(6*rust):0;
    const primer=steel?clamp((acid-(1.38-rust*.59))*25)*clamp(6*rust):0;
    const moss=overgrown*.72*clamp((water+spot*.51+cloud*.48-1.04)*6);
    const chalk=clamp(.48*up*sky+.52*cloud);
    let col:V=material??(y>1265?[177,177,150]:[60,112,116]);
    if(kind.startsWith("paint")){const c=Number(kind.slice(5));col=[c>>16&255,c>>8&255,c&255];}
    if(!material&&!kind.startsWith("paint")&&y<1265&&y>1183)col=[196,151,66];
    if(kind==="staff")col=Math.floor(z/190)%2?[177,55,36]:[225,212,175];
    if(kind==="cargo"&&Math.abs(x)>840&&(coachwork?crew(-Math.sign(x)*z+440,y-1494):stencil("GEO 07",(-Math.sign(x)*z)+388,y-1496,46))&&grainMix>.29)col=[45,72,74];
    if(!coachwork&&kind==="plate"&&stencil("72041",u*425-28,v*129-26,13))col=[212,200,155];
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
    if(coachwork&&steel){
      const blister=4*primer*(1-eaten);
      bump+=blister*(fleck+.3);
      tone+=blister*(grain-.58)*.42;
      if(rub>.22){metal=.87;rough=.21;}
    }
    const shade=clamp(.45*grain+.43*fleck+.53*spot+.29*cloud-.45);
    const dust=dirt*clamp(.39*(1-light)+streak*.44+.36*grainMix+.14*seam);
    const rgb=col.map((c,i)=>{
      let f=mix(c,[207,202,172][i],material?0:chalk*(coachwork&&kind==="roof"?.84:.39));
      f=mix(f,[135,93,59][i],primer);
      f=mix(f,[50,30,19][i]+[135,69,30][i]*shade,eaten);
      if(coachwork){
        f=mix(f,[118,57,24][i],bleed*(.44+.42*fleck)*(1-eaten));
        f=mix(f,[182,177,163][i],clamp((rub-.16)*4));
      }
      f=mix(f,[108,93,71][i],dust);
      f=mix(f,[74,60,43][i],mud);
      f=mix(f,[66,81,31][i],moss);
      return f*tone*(1-.59*streak*dirt);
    });
    const ao=(.34+.66*light)*(1-.22*clamp(seam))*(.58+.42*clamp(y/540));
    return [...rgb,mix(rough,.87,clamp(dust+mud+moss)),metal*(1-mud),ao,bump,water];
  };
}
