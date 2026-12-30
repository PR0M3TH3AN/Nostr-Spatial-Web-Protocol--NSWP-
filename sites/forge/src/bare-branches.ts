import {Vector3 as V,type BufferGeometry} from "three";
import type {Growth} from "./growth.js";
import {stream,sprays} from "./bare-sprays.js";

import {along,divideStem,leaders,type Axis} from "./bare-forks.js";
import {fallen} from "./bare-fallen.js";
import {habit} from "./bare-controls.js";

type Wood=BufferGeometry & {lodGrids:Uint16Array;rigLinks:Float32Array;branchLayout?:{first:number;end:number}};
const up=new V(0,1,0);
// Kinks act on all the wood and shoots at a joint together. A leaning
// trunk turns back toward the light instead of shearing the entire crown.
export function crook(p:V,f:Growth,h:number){
  const y=Math.max(0,p.y/h),g=(f.gnarled??0)*.01,s=(f.seed??359)*.83;
  const wave=(a:number)=>Math.asin(Math.sin(a));
  p.x+=g*h*(.027*(wave(13*y+s)-wave(s))+.011*(wave(29*y+p.z/h*11+s)-wave(s)));
  p.z+=g*h*.023*(wave(16*y+p.x/h*8+s)-wave(s));
  p.x+=(f.lean??0)*.01*h*(y-g*Math.max(0,y-.51)*1.35);
  return p;
}

// Read the generator's tessellated axes once, before its leafy LOD discards
// the short shoots. Each grid begins after the previous grid's seam vertex.
function skeleton(wood:Wood,f:Growth,h:number){
  const {lodGrids:grid,attributes:{position:p},rigLinks:links,branchLayout}=wood;
  const axes:Axis[]=[],g=(f.gnarled??0)/100;
  let base=0;
  for(let j=0;j<grid.length;j+=3){
    const rows=grid[j],cols=grid[j+1],level=grid[j+2],id=j/3;
    const start=base;
    base+=(rows+1)*(cols+1);
    const parent=links[j],t=links[j+1],extra=links[j+2]||0;
    const stub=id>=(branchLayout?.end??Infinity);
    if(f.brokenTop && f.brokenTop>=55 && id && parent>=0 && !stub)continue;
    if(!rows||!cols||base>p.count||level>3)continue;
    const line:V[]=[],radius:number[]=[];
    const stop=f.brokenTop&&!id?Math.max(2,Math.round(rows*(1-f.brokenTop*.008))):rows;
    for(let i=extra;i<=stop;i++){
      const a=start+i*(cols+1),v=new V(),pt=new V();
      for(let k=0;k<cols;k++)v.add(pt.fromBufferAttribute(p,a+k));
      v.divideScalar(cols);
      let r=0;
      for(let k=0;k<cols;k++)r+=pt.fromBufferAttribute(p,a+k).distanceTo(v);
      radius.push(r/cols);
      line.push(crook(v,f,h));
    }
    if(line.length<2)continue;
    if(!id&&g){
      for(let i=1;i<line.length-1;i++){
        const u=i/(line.length-1),k=(f.seed??359)%9;
        radius[i]*=1+g*(.7*Math.exp(-(((u-.29-k*.019)*19)**2))+.52*Math.exp(-(((u-.69)*24)**2)));
      }
    }
    axes.push({id,line,radius,level,parent,t,stub});
  }
  return axes;
}

export function winterShape(wood:Wood,f:Growth,h:number,limit:number,low:boolean){
  const source=skeleton(wood,f,h),seed=f.seed??359;
  const pole=f.winterForm===habit.pole,down=f.winterForm===habit.fallen||f.winterForm===habit.brush;
  const hinged=f.winterForm===habit.hinged;
  const branched=!f.brokenTop&&!low&&!hinged;
  const axes=branched?leaders(source,f,h):source;
  if(branched)divideStem(axes,f.splitStem??0,seed,h);
  const treeHeight=(low?1:10)*(f.height??100)/100;
  const snapped=(f.brokenTop??0)*.008;
  // Keep forks below a break. No buds above it, no unsupported descendants.
  const groups=[0,1,2,3,4,5,6,7].map(level=>axes.filter(a=>a.level===level&&
    (!snapped||a.id===0||a.parent!==0||a.t<1-snapped)));
  // When the last order reaches its budget, distribute the surviving
  // branches around the crown instead of favouring the first leader.
  if(branched)for(const group of groups.slice(4)){
    const random=stream(seed+group.length);
    for(let i=group.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [group[i],group[j]]=[group[j],group[i]];
    }
  }
  const vineCount=Math.ceil((f.hangingVines??0)*.23);
  const sleeve=branched&&(f.hangingVines??0)>=60;
  const dry=(100-(f.bare??100))*.028;
  function mesh(budget:number,mid:boolean){
    const position:number[]=[],normal:number[]=[],color:number[]=[],uv:number[]=[],index:number[]=[];
    const paths=new Map<number,V[]>(),tips:{p:V;v:V;id:number}[]=[],hosts:V[]=[];
    const small=mid||budget<=4200,tiny=budget<=500;
    const room=(cost:number)=>index.length/3+cost<=budget;
    function vertex(p:V,n:V,u:number,v:number,light:number,red=1,blue=1){
      const id=position.length/3;
      position.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);uv.push(u,v);
      color.push(light*red,light,light*blue);
      return id;
    }
    function tube(path:V[],radii:number[],sides:number,tear=false){
      let dir=new V(1,0,0),distance=0;
      const end=path.length-1;
      for(let i=0;i<=end;i++){
        const p=path[i],axis=path[Math.min(i+1,end)].clone().sub(path[Math.max(i-1,0)]).normalize();
        if(i)distance+=p.distanceTo(path[i-1]);
        if(Math.abs(axis.dot(dir))>.999)dir=new V(0,0,1);
        const across=new V().crossVectors(axis,dir).normalize();
        dir=new V().crossVectors(across,axis).normalize();
        const light=.76+.39*Math.min(1,Math.max(0,p.y/h)*4)+Math.max(0,p.y/h)*.12;
        for(let j=0;j<=sides;j++){
          const a=j/sides*Math.PI*2,n=dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(across,Math.sin(a));
          // Long shreds of bark run down from the break. Keep the torn
          // boundary on the same side of the trunk at every detail level.
          const depth=tear?(f.peel??48)*.0046*Math.max(0,Math.cos(3*a+seed)+.35*Math.sin(7*a+seed*.7)):0;
          const raw=tear?Math.max(0,Math.min(1,(depth-(1-i/end))*end+Number(i===end))):0;
          const q=p.clone().addScaledVector(n,radii[i]*(1+.056*Math.cos(5*a+distance)));
          if(tear&&i===end)q.addScaledVector(axis,radii[i]*(.45+3.5*Math.pow(Math.max(0,Math.sin(5*a+seed)),3)+.68*Math.cos(3*a)));
          else if(raw)q.addScaledVector(n,-.085*radii[i]*raw);
          const k=vertex(q,n,j/sides,distance/Math.max(.3,radii[0]*3),light+raw*1.04,1+.33*raw,1.015-.38*raw);
          if(i&&j)index.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
        }
      }
      if(tear){
        const c=vertex(path[end],up,.5,.5,2.3,1.29,.69);
        for(let i=0;i<sides;i++)index.push(c,c-sides-1+i,c-sides+i);
      }
    }
    if(down){
      fallen(source,h,seed,f.winterForm===habit.brush,undefined,budget,tube);
      return {position,normal,color,uv,index,woodIndices:index.length};
    }
    // Retessellate whole branches in parent order. Both meshes share the
    // same junctions and tips. Fine offshoots are last to spend the budget.
    const reserve=branched?Math.floor(budget*(small?.27:.14))+Math.min(budget*.16,vineCount*(small?10:39)):
      Math.min(budget*.28,(groups[3].length+groups[2].length)*4);
    const woodBudget=hinged?Math.floor(budget*.64):budget-reserve;
    let stubs=0;
    for(const group of groups)for(const a of group){
      const {id,level:l,line,radius:r,parent,stub}=a;
      const host=paths.get(parent);
      if(id&&parent>=0&&!host)continue;
      const root=parent<0;
      if(stub&&snapped>=.44&&++stubs>2)continue;
      if(tiny&&root)continue;
      const rows=!id?(mid?(tiny?5:7):small?10:24):root||stub?(mid?1:small?2:4):
        l===1?(tiny?1:mid?3:small?4:8):l===2?(tiny||budget<=1200?1:small?2:4):!small&&l<=4?2:1;
      const sides=!id?(mid?(tiny?5:7):small?8:snapped?22:14):root||stub?(small?3:5):
        l===1?(mid?3:small?4:7):l===2?(small?3:4):3;
      const path=Array.from({length:rows+1},(_,i)=>along(line,i/rows));
      if(host)path[0]=along(host,parent===0?a.t/(1-snapped):a.t);
      const end=path[rows],v=end.clone().sub(path[0]);
      const cost=2*rows*sides+(!id&&snapped?sides:0);
      const skip=l>=3&&(small&&l>(tiny?2:3)||!branched&&r[0]*treeHeight/h<.009)||index.length/3+cost>woodBudget;
      if(skip){
        if(host&&!stub&&!snapped&&l>=2)tips.push({p:path[0],v,id});
        continue;
      }
      paths.set(id,path);
      const taper=l<3?1:l===3?.89:.72;
      const radii=path.map((_,i)=>taper*Math.max(h*(small?.00127:.00074),r[Math.round((r.length-1)*i/rows)]));
      tube(path,radii,sides,!id&&!!snapped);
      if(!stub&&!root&&id){
        if(l===1)hosts.push(along(path,.79));
        if(l>=2&&!snapped&&(!branched||l>=Math.min(7,Math.max(4,(f.divisions??4)+2))||l>=4&&id%4===0))tips.push({p:end,v,id});
      }
    }
    if(hinged){
      const trunk=paths.get(0)!;
      fallen(source,h,seed,false,along(trunk,.985),budget-index.length/3,tube);
    }
    // A heavy climber spirals up the trunk, crosses a fork and sags
    // towards the next limb. Only a few ends reach the forest floor.
    const drapes:V[]=[];
    let climber:V[]|undefined;
    // Leave room for the tips of every leader even on a 400-triangle tree.
    const tangles=Math.ceil(vineCount*(tiny?.3:small?.8:1.9));
    if(vineCount&&hosts.length){
      const trunk=paths.get(0)!,rand=stream(seed+571);
      const loose=Math.ceil(vineCount/7),steps=tiny?3:small?6:14;
      const cord=(path:V[],r:number)=>{
        const reserved=Math.max(4*vineCount,4*(tangles+hosts.length));
        if(!room((path.length-1)*6+reserved))return false;
        tube(path,path.map((_,j)=>h*r*(.81+.24*Math.sin(j*2.8))),3);
        return true;
      };
      const climb=Array.from({length:steps*2+1},(_,i)=>{
        const t=i/(steps*2),a=seed+t*13;
        return along(trunk,t*.67).addScaledVector(new V(Math.cos(a),0,Math.sin(a)),h*(.028-.014*t));
      });
      const climbing=cord(climb,.003);
      for(let j=0;j<loose;j++){
        const at=hosts[j%hosts.length],next=hosts[(j+1)%hosts.length];
        const end=new V(at.x+h*(rand()-.5)*.36,-.02*h,at.z+h*(rand()-.5)*.32);
        for(const target of [end,next]){
          const sag=target===next?.07+rand()*.11:.024;
          const arc=Array.from({length:steps+1},(_,i)=>{
            const t=i/steps,w=h*Math.sin(Math.PI*t);
            const p=at.clone().lerp(target,t);
            p.x+=w*(.027*Math.sin(t*7+j)+.008*Math.sin(t*27));
            p.z+=w*.019*Math.cos(t*9+j);p.y-=w*sag;
            return p;
          });
          if(cord(arc,target===next?.0011:.0017)&&target===next)
            drapes.push(...arc.filter((_,i)=>i%2===0));
        }
      }
      if(!small&&vineCount>9&&room(40+4*tangles+4*hosts.length)){
        const at=hosts[0];
        tube([at,at.clone().addScaledVector(up,.011*h),at.clone().addScaledVector(up,.018*h)],
          [.008*h,.019*h,.022*h],10);
      }
      if(climbing){
        climber=climb.slice(Math.floor(steps*.6));
        drapes.push(...climber);
      }
      drapes.push(...hosts);
    }
    const woodIndices=index.length,first=position.length/3;
    const cross=crosses({position,normal,color,uv,index});
    const available=Math.min(tangles,Math.floor((budget-index.length/3)/4));
    const fork=sleeve&&groups[1].find(a=>a.parent===0&&!a.stub&&paths.has(a.id));
    // Keep the random sequence and the sprays hanging from branches.
    // Only the sprays on the climbing rope move onto the trunk.
    let wrapped=0;
    hang(drapes,h,seed,available,(at,...args)=>{
      if(fork&&climber?.includes(at))wrapped++;
      else cross(at,...args);
    });
    if(fork)wrapTrunk(paths.get(0)!,source[0].radius,fork.t,h,seed,wrapped,cross);
    // Evenly distribute the remaining sprays across all parent limbs.
    const count=Math.min(tips.length,Math.floor((budget-index.length/3)/4));
    for(let i=0;i<count;i++){
      const {p,v,id}=tips[Math.floor(i*tips.length/count)],rand=stream(seed+id*773);
      const length=branched&&!small?h*(.014+.019*rand()):Math.min(h*.15,Math.max(h*.026,v.length()*1.65));
      v.normalize().y+=.16;v.setLength(length);
      cross(p,v,length*(.58+.29*rand()),rand()*6.28,rand()<dry?2:sleeve?0:id%2,1.04+rand()*.25);
    }
    // Further off, a spray stands for twigs that are bark near by. It takes their tone, or the crown would turn pink.
    if(mid)for(let i=first*3;i<color.length;i+=3){color[i]*=.88;color[i+1]*=.92;color[i+2]*=.78;}
    return {position,normal,color,uv,index,woodIndices};
  }
  // Compact residents are compared with the generator's reduced meshes,
  // which can cost substantially less than their nominal triangle cap.
  const near=mesh(pole?600:low?(limit<=1100?760:2550):(limit<=4200?1200:8100),false);
  // As much as every other tree's middle shape may have (tree-middle.ts): with less, its thin tops are missing and it shrinks as one steps back.
  const middle=mesh(Math.min(low?480:1750,Math.floor(near.index.length/(low?9:5))),true);
  let top=0;
  for(let i=1;i<near.position.length;i+=3)top=Math.max(top,near.position[i]);
  const wide=down?(f.spread??100)*.032/h:(low?1:10)*(f.spread??100)/100/top;
  function pack({position,normal,uv,color,index}:typeof near){
    const flex=new Float32Array(position.length/3*2);
    for(let i=0;i<position.length;i+=3){
      const n=new V().fromArray(normal,i);
      n.y*=wide*top/treeHeight;
      n.normalize().toArray(normal,i);
      position[i]*=wide;position[i+2]*=wide;position[i+1]*=treeHeight/top;
      flex[i/3*2]=down||hinged?0:Math.max(0,position[i+1]/treeHeight)**2*(low?.09:.24);
      flex[i/3*2+1]=low?-1:0;
    }
    const shape={position:new Float32Array(position),normal:new Float32Array(normal),color:new Float32Array(color),
      uv:new Float32Array(uv),index:new Uint16Array(index)};
    if(!index.length||!Object.values(shape).every(a=>a.every(Number.isFinite)))throw Error("Invalid winter branch.");
    return {shape,flex};
  }
  function detail(data:typeof near){
    const {shape,flex}=pack(data);
    return {...shape,flex,wood:data.woodIndices};
  }
  return {...pack(near),middle:detail(middle),woodIndices:near.woodIndices,sleeve};
}

type Buffers={position:number[];normal:number[];color:number[];uv:number[];index:number[]};
function crosses({position,normal,color,uv,index}:Buffers){
  return (p:V,v:V,width:number,turn:number,cell:number,light:number)=>{
    const axis=v.clone().normalize(),a=new V(Math.cos(turn),0,Math.sin(turn));
    const b=axis.clone().cross(a).normalize();
    for(const side of [b,b.clone().cross(axis)]){
      const n=side.clone().cross(axis).normalize(),first=position.length/3;
      for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
        const q=p.clone().addScaledVector(v,y).addScaledVector(side,(x-.5)*width);
        position.push(q.x,q.y,q.z);normal.push(n.x,n.y,n.z);color.push(light,light,light);
        uv.push(((cell%2)+x)*.5,-.001-((cell>>1)+y)*.5);
      }
      index.push(first,first+1,first+2,first,first+2,first+3);
    }
  };
}

// Reassign some of the existing crossed sprays to the bark below the
// first fork. Anchor them around the curved stem in each detail mesh.
function wrapTrunk(line:V[],radii:number[],fork:number,h:number,seed:number,count:number,cross:ReturnType<typeof crosses>){
  const rand=stream(seed+214);
  for(let i=0;i<count;i++){
    const t=fork*(1-.82*(i+rand()*.6)/count),a=seed+2.4*i;
    const at=along(line,t),out=new V(Math.cos(a),0,Math.sin(a));
    const radius=radii[Math.round((radii.length-1)*t)];
    const length=Math.min(at.y,h*(.098+rand()*.127));
    at.addScaledVector(out,radius*.96);
    const down=new V(0,-length,0).addScaledVector(out,h*(.01+rand()*.026));
    cross(at,down,h*(.05+.073*rand()),a,1,.88+.36*rand());
  }
}

function hang(hosts:V[],h:number,seed:number,count:number,cross:ReturnType<typeof crosses>,cell=3){
  if(!hosts.length)return;
  const rand=stream(seed);
  for(let i=0;i<count;i++){
    const at=hosts[Math.floor(rand()*hosts.length)];
    const length=h*(.055+rand()*.155);
    cross(at,new V((rand()-.5)*h*.11,-Math.min(at.y,length),h*.13*(rand()-.5)),
      h*(.06+rand()*.17),rand()*6.28,cell,.84+rand()*.26);
  }
}

// A leafy tree keeps its own leaf drawings. All parts bend together, including hand-drawn limbs.
export function weatherLeafy(buffers:Buffers,wood:Wood,f:Growth,h:number,vines:number,atlas:Uint8Array,n:number){
  const {position}=buffers,seed=f.seed??359;
  if(vines){
    // The first quarter of the leaf picture has a single leaf, which no twig shows (leaf-size.ts). The vines take its place.
    for(let y=0;y<n/2;y++)atlas.fill(0,4*n*(n+y),4*n*(n+y)+2*n);
    sprays(atlas,n,seed,true);
    const axes=skeleton(wood,{},h);
    const hosts=axes.filter(a=>a.level===1&&a.parent===0&&!a.stub).map(a=>along(a.line,.79));
    if(!hosts.length&&axes.length)hosts.push(along(axes[0].line,.82));
    hang(hosts,h,seed,vines,crosses(buffers),0);
  }
  if(!f.gnarled)return;
  const point=new V(),shape={...f,lean:0},g=f.gnarled*.01;
  for(let i=0;i<position.length;i+=3){
    point.fromArray(position,i);
    const swell=1+g*.37*Math.exp(-(((point.y/h-.28)*23)**2))*Math.exp(-((Math.hypot(point.x,point.z)/h*9)**2));
    point.x*=swell;point.z*=swell;
    crook(point,shape,h).toArray(position,i);
  }
}
