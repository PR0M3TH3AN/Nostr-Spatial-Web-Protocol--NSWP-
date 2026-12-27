// Everything here is in the stone's own frame. Seed and kind alone choose
// the fracture planes, chipped edges and bedding. The pose comes last.
export const kinds = ["split","rounded","slate","basalt","limestone","sandstone"] as const;
export type Kind = typeof kinds[number];
export const titles = ["Split granite","Rounded granite","Slate slabs","Basalt columns","Limestone stack","Sandstone ledges"];
export const stoneTint = [0xa99b94,0x949287,0x607184,0x52545b,0xd1c4ab,0xc78556];
export type Rock = {kind:Kind; seed:number; x:number; z:number; yaw:number; radius:number};
export type Shape = {xyz:number[]; shade:number[]; indices:number[]; middle:number[]; far:number[]; feet:number[]};
export function sequence(seed:number) {
  let state=seed>>>0;
  return () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}

type Ring = [height:number,width:number,light?:number];
type Bed = {
  at:[number,number]; size:[number,number]; tiers:Ring[]; sides:number;
  turn?:number; lean?:number; dip?:number; square?:number; rake?:number;
  split?:number; rough?:number; distant:[number,number[]];
};

export function specimen(kind:Kind,seed:number): Shape {
  const rand=sequence(seed);
  const xyz:number[]=[],shade:number[]=[],indices:number[]=[],feet:number[]=[];
  const middle:number[]=[],far:number[]=[];
  const detail=sequence(seed^0x71cbe21);
  const bias=rand()*.24-.12;
  const height=.89+.23*rand();
  function bed({at:[cx,cz],size:[rx,rz],tiers,sides,distant,turn=0,lean=bias,dip=.09,square=0,rake=0,split=0,rough=.085}:Bed) {
    const base=xyz.length/3,n=tiers.length,phase=rand()*6.28;
    const tilt=rand()*.18-.09;
    const wall=kind==="sandstone", karst=kind==="limestone";
    // A broken vertical joint continues through adjacent beds. It opens
    // and narrows with the beds instead of following the angular grid.
    const crack=Math.floor(rand()*sides),broken=Math.floor((.19+.14*rand())*sides);
    for(let j=0;j<sides;j++) {
      const angle=turn+(j+.14*rand())*Math.PI*2/sides;
      const u=Math.cos(angle),v=Math.sin(angle);
      const bevel=1+square*(1/Math.max(Math.abs(u),Math.abs(v))-1);
      const joint=Math.max(0,Math.cos(angle-phase))**8;
      const edge=bevel*(1+rough*(rand()-.5-.9*joint+.5*Math.sin(3*angle+phase)));
      const chip=rough*(.3+rand())*(1+.8*joint);
      for(let k=0;k<n;k++) {
        const [h,w,tone=1]=tiers[k];
        const fault=(j+Math.floor(k*.12)+sides-crack)%sides;
        const cut=fault===0?.10+.06*joint:fault===broken?.075:0;
        const ledge=wall ? .13*Math.sin(3*angle+phase+.54*Math.floor(k/4))+.07*Math.cos(5*angle-1.4*h) :
          karst ? .075*Math.sin(4*angle+phase-.45*h) : 0;
        const rim=w*edge*(1+ledge+rough*(rand()-.5)-cut);
        let x=rx*u*rim+cx+h*lean, z=rz*v*rim+cz+h*rake;
        if(split) {
          // Both halves meet the same dipping joint, open at the crown.
          const plane=.09*z+.12*h+bias;
          x=plane+split*Math.max(.016+.044*Math.max(0,h),split*(x-plane));
        }
        const bedding=wall?.07*Math.sin(3*angle+.55*h)+.042*Math.cos(5*angle+phase):0;
        const brokenTop=k===n-1?Math.min(.55*chip,(h-tiers[k-1][0])*.7):chip*.08;
        const y=height*h+dip*z+tilt*x+bedding-brokenTop;
        xyz.push(x,y,z);
        shade.push(tone*(.8+rand()*.19)*(k===0?.56:k===n-1?1.09:1)*(1-.2*joint-1.5*cut));
        if(!k&&h<0)feet.push(base+j*n);
      }
    }
    // All levels select points on the same rock. Distant rings keep
    // kind-specific shoulders, not a hull substituted for the silhouette.
    function rings(list:number[],count:number,rows:number[]){
      const at=(i:number,k:number)=>base+Math.floor((i%count)*sides/count)*n+rows[k];
      for(let i=0;i<count;i++){
        for(let k=1;k<rows.length;k++){
          const a=at(i,k),b=at(i+1,k);
          list.push(at(i,k-1),a,b,b,at(i+1,k-1),at(i,k-1));
        }
        if(i&&i<count-1){
          const top=rows.length-1;
          list.push(at(0,0),at(i,0),at(i+1,0),at(0,top),at(i+1,top),at(i,top));
        }
      }
    }
    rings(far,...distant);
    const start=middle.length;
    rings(middle,sides,tiers.map((_,i)=>i));
    // Split every shared edge just once. A recessed wedge breaks the
    // lip, open joints go dark and cap chips stay on the cap. A split
    // between two feet is itself a foot and can seat on a steep bank.
    const cuts=new Map<number,number>();
    const midpoint=(a:number,b:number)=>{
      const key=Math.min(a,b)*65536+Math.max(a,b),known=cuts.get(key);
      if(known!==undefined)return known;
      const v=xyz.length/3;
      cuts.set(key,v);
      const ja=Math.floor((a-base)/n),jb=Math.floor((b-base)/n);
      const row=(a-base)%n,other=(b-base)%n;
      const bottom=!row&&!other,cap=row===n-1&&other===row;
      const seam=ja===jb&&(ja===crack||ja===(crack+broken)%sides);
      const notch=!bottom&&!cap&&(seam||detail()<.115);
      const amount=kind==="rounded"?.42:kind==="basalt"?.52:1;
      const bite=amount*(notch?.062+.077*detail():.037*(detail()-.44));
      const x=(xyz[3*a]+xyz[3*b])*.5,z=(xyz[3*a+2]+xyz[3*b+2])*.5;
      const y=(xyz[3*a+1]+xyz[3*b+1])*.5;
      const rise=bottom?0:cap?.032:Math.min(.022,.11*Math.abs(tiers[row][0]-tiers[other][0]));
      // Interior cap diagonals remain inside the original cap.
      const shift=(cap||bottom)&&Math.abs(ja-jb)!==1&&Math.abs(ja-jb)!==sides-1?0:bite;
      xyz.push(x-(x-cx-y*lean)*shift,y+amount*rise*(detail()-.55),z-(z-cz-y*rake)*shift);
      shade.push((shade[a]+shade[b])*.5*(notch?.49+.17*detail():.92+.16*detail()));
      if(bottom&&tiers[0][0]<0)feet.push(v);
      return v;
    };
    for(let k=start;k<middle.length;k+=3){
      const a=middle[k],b=middle[k+1],c=middle[k+2];
      const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
      indices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
    }
  }
  switch(kind) {
    case "split":
      for(const side of [-1,1]){
        const top=side<0?1.6+.18*rand():1.02+.24*rand();
        bed({at:[.44*side,.06*side],size:[.61,.82],sides:14,distant:[7,[0,2,6]],square:.8,split:side,lean:.12+side*.08,
          tiers:[[-.46,.83],[.05,1],[.42,1.06],[top*.48,.94,.73],[top*.68,.97],[top-.18,.88],[top,.59]]});
      }
      break;
    case "rounded":
      // Exfoliating granite. A broad flat crown, one undercut crescent
      // and a steep shoulder on the side opposite the lean.
      bed({at:[0,0],size:[1.17,.87],sides:19,distant:[10,[0,3,7,9]],lean:.2+bias,square:.24,rough:.068,
        tiers:[[-.32,.74],[.02,.9],[.22,.99],[.41,1],[.44,.967,.67],[.48,.99],
          [.7,.9],[.87,.74],[1.01,.45],[1.04,.24]]});
      break;
    case "slate":
      for(let i=0;i<5;i++) {
        const y=.15*i;
        bed({at:[-.14+i*.08,rand()*.17-.09],size:[1.27-.1*i,.79-.07*i],sides:10,distant:[5,[0,2]],
          turn:.24*rand(),square:.84,lean:-.31,dip:.38,rough:.082,
          tiers:[[i?y-.09:-.58,.85,.54],[y,1],[y+.13,.98],[y+.16,.88]]});
      }
      break;
    case "basalt":
      for(let i=0;i<6;i++) {
        const angle=(i-1)*Math.PI/3;
        const h=(i===0?2.55:i===2?1.01:1.28)+rand()*.72;
        bed({at:i?[.69*Math.cos(angle),.69*Math.sin(angle)]:[0,0],size:[.414,.414],sides:6,distant:[i?4:6,[0,i===2||i===5?4:5]],
          turn:.52,rough:.036,dip:.055,lean:bias*.4,
          tiers:[[-.48,1],...(i===2||i===5?[]:[[.08,1.02] as Ring]),[h*.49,1],[h*.51,.92,.59],[h*.54,1],[h,.94]]});
      }
      break;
    case "limestone":
      bed({at:[0,0],size:[.86,.73],sides:12,distant:[7,[0,2,6,8,12]],square:.44,rough:.15,dip:.12,
        tiers:[[-.45,1.08],[.12,1.13],[.51,.78],[.86,.66,.67],[1.07,.85],[1.21,.72],
          [1.58,.58,.6],[1.7,.94],[2.01,.89],[2.16,.79],[2.23,.87],[2.55,.71],[2.69,.47]]});
      bed({at:[-.8,.07],size:[.28,.39],sides:8,distant:[5,[0,4]],lean:.13,rough:.18,
        tiers:[[-.44,1.28],[.25,1.1],[.85,.62],[1.23,.77],[1.55,.32]]});
      break;
    case "sandstone":
      // One continuous cross-bedded outcrop. The neck recedes into
      // shadow, the cap projects on one side, the base flares into soil.
      bed({at:[-.08,0],size:[1.16,.92],sides:15,distant:[8,[0,3,8,11,12]],square:.78,
        lean:.115+bias*.32,dip:.125,rough:.13,rake:-.075,
        tiers:[[-.47,1.02],[.08,1.06],[.24,.98,.85],[.49,1.01],[.55,.84,.49],
          [.69,.87,.8],[.75,.99],[1.02,.91],[1.08,.75,.47],[1.21,.79,.73],
          [1.29,.91],[1.53,.89],[1.67,.67]]});
      break;
  }
  return {xyz,indices,middle,far,shade,feet};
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
    out[i+2]=(z+radius*(b*cs-a*sn))*.001;
  }
  fitHeight(shape,rock,soil,out,base);
  return out;
}

/** Reuse x,z on moving ground. Feet are recorded in vertex order by
 * specimen(). Compare at buffer precision to skip unchanged stones. */
export function fitHeight(shape:Shape,rock:Rock,soil:(x:number,z:number)=>number,
  out:Float32Array,base=soil(rock.x,rock.z)){
  if(!Number.isFinite(base))return false;
  let changed=false,foot=0;
  for(let i=0;i<out.length;i+=3){
    let y=Math.fround((base+rock.radius*shape.xyz[i+1])*.001);
    if(shape.feet[foot]===i/3){
      foot++;
      const h=soil(Math.round(out[i]*1000),Math.round(out[i+2]*1000));
      if(Number.isFinite(h))y=Math.min(y,Math.fround((h-60)*.001));
    }
    if(out[i+1]!==y){out[i+1]=y;changed=true;}
  }
  return changed;
}
