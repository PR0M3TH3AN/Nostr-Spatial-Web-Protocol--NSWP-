// Everything here is in the stone's own frame. Seed and kind alone choose
// the fracture planes, chipped edges and bedding. The pose comes last.
export const kinds = ["split","rounded","slate","basalt","limestone","sandstone"] as const;
export type Kind = typeof kinds[number];
export const titles = ["Split granite","Rounded granite","Slate slabs","Basalt columns","Limestone stack","Sandstone ledges"];
export const stoneTint = [0xa99b94,0x949287,0x607184,0x52545b,0xd1c4ab,0xc78556];
export type Rock = {kind:Kind; seed:number; x:number; z:number; yaw:number; radius:number};
export type Shape = {xyz:number[]; shade:number[]; indices:number[]; feet:number[]};
export function sequence(seed:number) {
  let state=seed>>>0;
  return () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}

type Ring = [height:number,width:number,light?:number];
type Bed = {
  at:[number,number]; size:[number,number]; tiers:Ring[]; sides:number;
  turn?:number; lean?:number; dip?:number; square?:number; rake?:number;
  split?:number; rough?:number;
};

export function specimen(kind:Kind,seed:number): Shape {
  const rand=sequence(seed);
  const xyz:number[]=[],shade:number[]=[],indices:number[]=[],feet:number[]=[];
  const bias=rand()*.24-.12;
  const height=.89+.23*rand();
  function bed({at:[cx,cz],size:[rx,rz],tiers,sides,turn=0,lean=bias,dip=.09,square=0,rake=0,split=0,rough=.085}:Bed) {
    const base=xyz.length/3,n=tiers.length,phase=rand()*6.28;
    const tilt=rand()*.18-.09;
    for(let j=0;j<sides;j++) {
      const angle=turn+(j+.14*rand())*Math.PI*2/sides;
      const u=Math.cos(angle),v=Math.sin(angle);
      const bevel=1+square*(1/Math.max(Math.abs(u),Math.abs(v))-1);
      const joint=Math.max(0,Math.cos(angle-phase))**8;
      const edge=bevel*(1+rough*(rand()-.5-.9*joint+.5*Math.sin(3*angle+phase)));
      const chip=rough*(.3+rand())*(1+.8*joint);
      for(let k=0;k<n;k++) {
        const [h,w,tone=1]=tiers[k];
        const rim=w*edge*(1+rough*(rand()-.5));
        let x=rx*u*rim+cx+h*lean, z=rz*v*rim+cz+h*rake;
        if(split) {
          // Both halves meet the same dipping joint, open at the crown.
          const plane=.09*z+.12*h+bias;
          x=plane+split*Math.max(.016+.044*Math.max(0,h),split*(x-plane));
        }
        const y=height*h+dip*z+tilt*x-(k===n-1?chip*.65:chip*.08);
        xyz.push(x,y,z);
        shade.push(tone*(.83+rand()*.16)*(k===0?.59:k===n-1?1.13:1)*(1-.12*joint));
        const a=base+j*n+k,b=base+((j+1)%sides)*n+k;
        if(!k&&h<0)feet.push(a);
        if(k)indices.push(a-1,a,b,b,b-1,a-1);
        if(j && j<sides-1) {
          if(!k)indices.push(base,a,b);
          if(k===n-1)indices.push(base+k,b,a);
        }
      }
    }
  }
  switch(kind) {
    case "split":
      for(const side of [-1,1]){
        const top=side<0?1.6+.18*rand():1.02+.24*rand();
        bed({at:[.44*side,.06*side],size:[.61,.82],sides:13,square:.8,split:side,lean:.12+side*.08,
          tiers:[[-.46,.83],[.05,1],[.42,1.06],[top*.68,.97],[top-.18,.88],[top,.59]]});
      }
      break;
    case "rounded":
      // Exfoliating granite. A broad flat crown, one undercut crescent
      // and a steep shoulder on the side opposite the lean.
      bed({at:[0,0],size:[1.17,.87],sides:17,lean:.2+bias,square:.24,rough:.068,
        tiers:[[-.32,.74],[.02,.9],[.22,.99],[.41,1],[.44,.967,.67],[.48,.99],
          [.7,.9],[.87,.74],[1.01,.45],[1.04,.24]]});
      break;
    case "slate":
      for(let i=0;i<5;i++) {
        const y=.15*i;
        bed({at:[-.14+i*.08,rand()*.17-.09],size:[1.27-.1*i,.79-.07*i],sides:10,
          turn:.24*rand(),square:.84,lean:-.31,dip:.38,rough:.082,
          tiers:[[i?y-.09:-.58,.85,.54],[y,1],[y+.13,.98],[y+.16,.88]]});
      }
      break;
    case "basalt":
      for(let i=0;i<6;i++) {
        const angle=(i-1)*Math.PI/3;
        const h=(i===0?2.55:i===2?1.01:1.28)+rand()*.72;
        bed({at:i?[.69*Math.cos(angle),.69*Math.sin(angle)]:[0,0],size:[.414,.414],sides:6,
          turn:.52,rough:.036,dip:.055,lean:bias*.4,
          tiers:[[-.48,1],[.08,1.02],[h*.54,1],[h*.55,.95,.58],[h*.57,1],[h-.08,.98],[h,.81]]});
      }
      break;
    case "limestone":
      bed({at:[0,0],size:[.86,.73],sides:14,square:.44,rough:.15,dip:.12,
        tiers:[[-.45,1.08],[.12,1.13],[.51,.78],[.86,.66,.67],[1.07,.85],[1.21,.72],
          [1.58,.58,.6],[1.7,.94],[2.01,.89],[2.16,.79],[2.23,.87],[2.55,.71],[2.69,.47]]});
      bed({at:[-.8,.07],size:[.28,.39],sides:8,lean:.13,rough:.18,
        tiers:[[-.44,1.28],[.25,1.1],[.85,.62],[1.23,.77],[1.55,.32]]});
      break;
    case "sandstone":
      for(let i=0;i<3;i++) {
        const y=i*.51;
        bed({at:[i*.09-.15,0],size:[1.23-.12*i,.91-.09*i],sides:12,square:.64,lean:-.08,dip:.04,
          tiers:[[i?y-.09:-.4,.76,.64],[y+.14,.78,.72],[y+.25,1.02],[y+.37,.98],
            [y+.4,.91,.69],[y+.44,.97],[y+.55,.85]]});
      }
      break;
  }
  return {xyz,indices,shade,feet};
}

/** Millimetre pose to metres in the terrain frame. Only the bottom ring
 * reaches for the bed. Never modify the specimen held in the palette. */
export function seated(shape:Shape,rock:Rock,soil:(x:number,z:number)=>number) {
  const {x,z,radius,yaw}=rock, cs=Math.cos(yaw*Math.PI/180),sn=Math.sin(yaw*Math.PI/180);
  const base=soil(x,z);
  if(!Number.isFinite(base))return;
  const out=new Float32Array(shape.xyz.length);
  for(let i=0;i<out.length;i+=3){
    const a=shape.xyz[i],b=shape.xyz[i+2];
    out[i]=(x+radius*(a*cs+b*sn))*.001;
    out[i+1]=(base+radius*shape.xyz[i+1])*.001;
    out[i+2]=(z+radius*(b*cs-a*sn))*.001;
  }
  for(const i of shape.feet) {
    const h=soil(Math.round(out[3*i]*1000),Math.round(out[3*i+2]*1000));
    if(Number.isFinite(h))out[3*i+1]=Math.min(out[3*i+1],(h-60)*.001);
  }
  return out;
}
