// Tidekeeper. Original prop and per-island paint exercise. Run with Node 22.15+.
// Writes a local binary glTF, its base color atlas, UV guide and a rendered contact sheet.
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { deflateSync,crc32 } from 'node:zlib'
import assert from 'node:assert/strict'
const {PI,cos,sin,abs,sqrt,hypot,floor,ceil,min,max,atan2,pow}=Math,tau=2*PI
const clamp=(v,l=0,h=1)=>min(h,max(l,v)),mix=(a,b,t)=>a+(b-a)*t
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const unit=a=>{let n=hypot(...a);assert(n>1e-9);return a.map(x=>x/n)}
const W=1024,P=5,charts=[],tris=[],parts=[]
const oct=(x,y,b)=>[[x-b,y],[-x+b,y],[-x,y-b],[-x,-y+b],[-x+b,-y],[x-b,-y],[x,-y+b],[x,y-b]]
const round=(n,r,ang=0)=>Array.from({length:n},(_,i)=>[r*cos(ang+i*tau/n),r*sin(ang+i*tau/n)])
// Front/back caps project in the local XY plane. The wall opens once along a chosen edge.
// Perimeter length sets U. Each band has its own V span measured along the sloping surface.
function part(name,at,vertical,rows,side,front=side,back=side,weight=1,turn=0){
 const id=parts.length, n=rows[0][1].length
 const rings=rows.map(([z,poly])=>poly.map(([u,v])=>{
   const x=u*cos(turn)-v*sin(turn),y=u*sin(turn)+v*cos(turn)
   return add(at,vertical?[x,z,-y]:[x,y,z])
 }))
 const chart=(kind,w,h,where,scale=1)=>{
   const ch={kind,w:max(.052,w)*weight*scale,h:max(.052,h)*weight*scale,where,id,k:charts.length}
   charts.push(ch);return ch
 }
 function tri(ch,p,t){
   const normal=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])))
   tris.push({ch,p,t,normal})
 }
 const start=tris.length
 for(const end of [0,1]){
   const r=end?rows.length-1:0,poly=rows[r][1],pts=rings[r]
   const xx=poly.map(p=>p[0]),yy=poly.map(p=>p[1]),x=min(...xx),y=min(...yy),w=max(...xx)-x,h=max(...yy)-y
   const ch=chart(end?front:back,w,h,end?'face':'rear',end?1.15:back==='back'?1.28:.64)
   const uv=poly.map(([a,b])=>[(a-x)/w,1-(b-y)/h])
   const mid=pts.reduce(add,[0,0,0]).map(x=>x/n)
   const tc=uv.reduce(add,[0,0]).map(x=>x/n)
   for(let j=0;j<n;j++){
     const a=end?j:(j+1)%n,b=end?(j+1)%n:j
     tri(ch,[mid,pts[a],pts[b]],[tc,uv[a],uv[b]])
   }
 }
 const lengths=[0],height=[0]
 for(let i=0;i<n;i++)lengths.push(lengths[i]+max(...rings.map(row=>hypot(...sub(row[i],row[(i+1)%n])))))
 for(let j=1;j<rings.length;j++)height.push(height[j-1]+max(...rings[j].map((p,i)=>hypot(...sub(p,rings[j-1][i])))))
 const ch=chart(side,min(2.6,lengths[n]),height.at(-1),'band',.94)
 ch.edges=lengths.map(v=>v/lengths[n]);ch.levels=height.map(v=>1-v/height.at(-1))
 for(let k=1;k<rings.length;k++)for(let i=0;i<n;i++){
   const a=rings[k-1],b=rings[k],j=(i+1)%n,u=ch.edges[i],v=ch.edges[i+1],s=ch.levels[k-1],t=ch.levels[k]
   tri(ch,[a[i],a[j],b[j]],[[u,s],[v,s],[v,t]])
   tri(ch,[a[i],b[j],b[i]],[[u,s],[v,t],[u,t]])
 }
 parts.push({name,start,count:tris.length-start})
}
const ring=(name,x,y,steps,n,edge,face,weight=1,back=edge,turn=0)=>part(name,[x,y,0],false,steps.map(([z,r])=>[z,round(n,r,PI/2)]),edge,face,back,weight,turn)
const upright=(name,steps,side,w=1,turn=0)=>part(name,[0,0,0],true,steps.map(([y,x,d,c])=>[y,oct(x,d,c)]),side,side,side,w,turn)
const rock=[[-.45,.30],[-.59,.105],[-.52,-.23],[-.31,-.39],[.32,-.34],[.54,-.24],[.56,.16],[.33,.34],[-.18,.37]]
part('Salt worn basalt',[0,0,0],true,[[0,.94],[.048,1.03],[.195,.94],[.238,.81]].map(([y,s])=>[y,rock.map(([x,z],i)=>[x*s+y*.05*cos(i),z*s+y*.06*sin(i)])]),'rock','rock','rock',1.05)
upright('Chiselled plinth',[[.212,.414,.31,.097],[.25,.445,.347,.108],[.352,.40,.303,.09],[.393,.351,.275,.071]],'slate',1,-.048)
upright('Salt oak',[[.35,.32,.20,.042],[.49,.306,.19,.039],[.97,.233,.145,.033],[1.36,.29,.17,.04],[1.87,.26,.152,.03],[1.96,.37,.195,.037]],'oak',1.32)
upright('Brass shoe',[[.372,.352,.227,.05],[.408,.361,.232,.048],[.484,.334,.215,.044],[.506,.313,.202,.041]],'metal',1.1)
upright('Lower strap',[[.556,.308,.195,.04],[.59,.307,.193,.04]],'bronze',.9)
const plaque=[[-.14,.952],[-.175,.9],[-.19,.625],[0,.545],[.19,.625],[.175,.9],[.14,.952]]
part('Harbor seal',[0,0,0],false,[[.105,plaque],[.207,plaque],[.219,plaque.map(([a,b])=>[a*.92,.75+(b-.75)*.92])]],'metal','seal','oak',1.57)
part('Yardarm',[0,1.396,0],false,[[-.157,oct(.718,.064,.032)],[-.113,oct(.74,.072,.032)],[-.096,oct(.722,.06,.026)]],'oak','beam','oak',.83)
for(const side of [-1,1]){
 const x=.604*side, tail=side>0?.43:.595
 const flag=[[-.084,1.44],[-.073,1.18],[-.112,.85],[-.11,tail+.11],[-.023,tail],[.086,tail+.145],[.072,.92],[.099,1.32],[.083,1.44]]
 part((side===1?'Right':'Left')+' pennant',[x,0,0],false,[[-.119,flag],[-.081,flag]],'red','pennant','pennant',1.18)
 ring((side===1?'Right':'Left')+' pin',x,1.39,[[-.121,.044],[-.055,.045],[-.033,.025]],8,'bronze','metal',.72)
}
upright('Weather cap',[[1.864,.265,.175,.05],[1.917,.407,.269,.071],[1.956,.431,.275,.078],[1.983,.37,.221,.064],[2.027,.176,.12,.026]],'jade',1.13)
upright('Cap lip',[[1.914,.408,.265,.066],[1.926,.43,.28,.071],[1.949,.435,.278,.075]],'metal',.84)
part('Finial',[0,0,0],true,[[2.01,.126],[2.043,.115],[2.086,.061],[2.142,.098],[2.28,.018]].map(([y,r])=>[y,round(8,r,PI/8)]),'metal','metal','bronze',.95)
const cy=1.402
ring('Turned oak case',0,cy,[[-.208,.424],[-.164,.495],[.139,.488],[.21,.437]],24,'oak','oak',.78,'back')
ring('Chased rim',0,cy,[[.12,.487],[.166,.51],[.203,.51],[.241,.488],[.253,.462]],32,'metal','border',1.03)
ring('Compass dial',0,cy,[[.249,.427],[.269,.413]],32,'jade','dial',1.55)
for(let i=0;i<8;i++){
 const a=i*PI/4
 ring('Rivet '+(i+1),.464*cos(a),cy+.464*sin(a),[[.248,.022],[.265,.022],[.272,.013]],8,'bronze','gold',.76)
}
for(const s of [1,-1]){
 const poly=s>0?[[0,.39],[-.069,.082],[0,-.015],[.069,.082]]:[[0,.015],[-.054,-.082],[0,-.302],[.054,-.082]]
 part(s===1?'North':'South',[0,cy,0],false,[[.278,poly],[.302,poly],[.32,poly.map(([x,y])=>[x*.8,y*.94])]],'gold',s===1?'needle':'ice','metal',1.34,-.39)
}
ring('Pivot',0,cy,[[.264,.084],[.328,.085],[.353,.062]],12,'metal','gold',1.1)
ring('Sea glass',0,cy,[[.349,.047],[.377,.043],[.391,.021]],10,'gem','gem',1.2)
// Pack disjoint rectangles. Five texels of color extension on each side at this resolution.
function layout(k){
 for(const c of charts){c.pw=ceil(c.w*k)+2*P;c.ph=ceil(c.h*k)+2*P}
 const order=charts.slice().sort((a,b)=>b.ph-a.ph||b.pw-a.pw)
 let x=0,y=0,bottom=0
 for(const ch of order){
   if(x+ch.pw>W){x=0;y=bottom}
   if(ch.pw>W||y+ch.ph>W)return false
   ch.x=x;ch.y=y;x+=ch.pw;bottom=max(bottom,y+ch.ph)
 }
 return true
}
let scale=325
while(!layout(scale))scale--
const texel=(c,[u,v])=>[c.x+P+.5+(c.pw-2*P-1)*u,c.y+P+.5+(c.ph-2*P-1)*v]
const pigment={
 rock:[113,105,106],slate:[81,87,99],oak:[138,69,31],beam:[165,85,36],metal:[192,115,40],gold:[239,172,72],bronze:[96,55,26],
 jade:[19,99,101],seal:[18,88,96],dial:[18,64,82],border:[198,117,40],gem:[21,192,193],red:[119,31,21],needle:[214,44,16],ice:[218,193,122],
 pennant:[189,46,23],back:[114,57,24]
}
function hash(i,j,k){
 let a=Math.imul(i,197761)+Math.imul(j,59791)+Math.imul(k,40193)
 a=Math.imul(a^a>>>15,0x7feb352d);a=Math.imul(a^a>>>16,0x846ca68b)
 return ((a^a>>>16)>>>0)/4294967296
}
function grain(x,y,k){
 const i=floor(x),j=floor(y),u=x-i,v=y-j
 return mix(mix(hash(i,j,k),hash(i+1,j,k),u),mix(hash(i,j+1,k),hash(i+1,j+1,k),u),v)-.5
}
function paint(c,u,v){
 const w=c.pw-2*P,h=c.ph-2*P,k=c.k,t=c.kind,x=u*w,y=v*h
 const field=(a,b=a)=>grain(x/a,y/b,k)
 const fleck=field(1.23),scuff=field(4.8,2.2),broad=field(19,16),brush=field(3,11)
 const X=u*2-1,Y=1-2*v,r=hypot(X,Y),a=atan2(X,Y)
 let col=pigment[t],val=14*fleck+19*scuff+26*broad+8*brush
 let edge=min(x,y,w-x,h-y)
 const dist=(v,list)=>min(...list.map(j=>abs(j-v)))
 let du=c.edges?dist(u,c.edges)*w:edge,dv=c.levels?dist(v,c.levels)*h:edge
 const tint=(color,f=1)=>{col=col.map((q,i)=>mix(q,color[i],clamp(f)))}
 const gold=[251,192,96],dark=[52,26,21],cream=[255,222,146],patina=[38,126,119]
 if(t==='oak'||t==='beam'||t==='back'){
   let s=t==='beam'?y:x,l=t==='beam'?x:y
   let strand=s+1.8*sin(s*.13+l*.057)+.91*sin(l*.14+s*.21)+.89*grain(s/9,l/21,k)
   for(const [px,py] of [[.22,.31],[.59,.64],[.79,.4]]){
     const dx=s-(t==='beam'?h:w)*px,dy=(l-(t==='beam'?w:h)*py)*.44,d=hypot(dx,dy)
     if(d<14){strand+=dx*(14-d)*.11;val+=d<2?-55:16*sin(d*2)}
   }
   val+=56*grain(strand/4,l/48,k)+20*grain(strand/1.65,l/28,k)+14*sin(strand*1.13)
   if(abs(sin(strand*.305))<.127&&grain(s/8,l/16,k)>.015)val-=43
   if(c.edges)val+=du<1.1?-38:du<2.6?34:0
   val+=21*(.6-v)-30*pow(abs(2*v-1),6)
   if(t==='back'){
     if(r>.81)val-=41
     if(abs(r-.72)<.025||abs(r-.81)<.013||abs(r-.28)<.013)tint(gold)
     if(r<.61&&r<.22+.38*pow(abs(cos(a*2)),9))tint(patina)
     if(r<.5&&r<.11+.39*pow(abs(cos(a*2)),16))tint(cream)
     if(abs(r-.65)<.028&&cos(24*a)>.6)tint(gold)
     if(r<.12)tint(dark)
     if(r<.087)tint(gold)
   }
 }else if(t==='rock'||t==='slate'){
   const line=abs(sin((x+y*.63+field(9)*7)*.048+sin(y*.08)*.68))
   val+=field(14)*62+field(2)*20+field(9,2)*27+28*(.5-v)
   val+=line<.038?-48:line<.083?18:0
   if(field(13,11)+broad+.25*scuff>.54&&v<.7)tint([110,133,68],.72)
   if(du<1.5)val+=18
   if(dv<1.4)val-=22
 }else if(['metal','gold','bronze','jade','gem'].includes(t)){
   val+=14*sin(u*42)+19*field(2,18)+23*field(22,2)+20*cos(5*v)+10*sin(5*u)
   if(t==='gem')val+=55*(Y-X-.2)
   if(t==='metal'||t==='bronze'){
     if(field(9)+broad>.49)tint(patina,.69)
     if(du<1.6)val+=17
   }
   if(dv<1.4)val+=32
   if(dv>1.4&&dv<2.7)val-=19
   if(t==='jade'){val+=field(2,30)*50;if(du<1.6)val-=43}
 }else if(t==='border'){
   if(r<.924||r>.985)tint(dark,.66)
   if(abs(r-.946)<.011||abs(r-.91)<.009)tint(cream)
   if(abs(r-.963)<.009&&cos(64*a)>.24)tint(dark)
   val+=16*cos(21*a)+22*Y
 }else if(t==='dial'){
   val+=22*Y+22*field(6)+10*sin(26*a)-20*r
   if(r<.72)tint([27,110,121],.8)
   if(abs(r-.77)<.014||abs(r-.726)<.008||abs(r-.947)<.018||abs(r-.48)<.007)tint(gold)
   if(r>.81&&r<.92&&cos(a*64)>.81)tint(cream)
   if(r>.79&&r<.94&&cos(a*16)>.968)tint(gold)
   for(const [n,len,wd] of [[8,.54,.089],[4,.735,.143]]){
     const d=Math.round(a*n/tau)*tau/n-a,p=r*cos(d),q=r*sin(d)
     const gap=wd*(len-p)/len-abs(q)
     if(gap>-.012&&p<len)tint(gap<0?dark:q>0?[206,124,39]:cream)
   }
   if(r>.95)val-=39
 }else if(t==='needle'||t==='ice'){
   val+=X<0?47:-36
   if(abs(X)<.05)val+=33
 }else if(t==='seal'){
   const sun=hypot(X,Y-.18)
   if(abs(sun-.42)<.024||abs(sun-.52)<.016)tint(gold)
   if(sun<.31)tint([251,139,36])
   if(Y<.035){
     tint([21,89,106])
     for(let i=0;i<4;i++){
       const q=Y+.06+i*.122+.049*sin(7*X+3*i)
       if(abs(q)<.028)tint(i%2?gold:[123,206,189])
     }
   }
   if(Y>.31&&sun>.56&&sun<.71&&cos(18*a)>.79)tint(cream)
   if(abs(X)>.82||Y>.89||Y<-.93+.32*abs(X))tint(gold,.83)
 }else if(t==='pennant'){
   val+=30*cos(u*11+v*6)+18*field(2,25)-34*pow(v,6)
   if(abs(X)>.67&&abs(X)<.81||abs(Y-.71)<.035||abs(Y+.61+abs(X)*.1)<.04)tint(gold)
   if(abs(abs(X)+abs(Y-.27)*3-.49)<.122||abs(X)<.056&&abs(Y+.06)<.25)tint(cream)
   if(abs(Y+.34+abs(X)*.18)<.04)tint(cream)
 }
 if(edge<1)val-=24
 else if(edge<2.4)val+=18
 return col.map((b,i)=>clamp(Math.round(b+val*[1.02,.87,.72][i]),0,255))
}
const pixels=Buffer.alloc(W*W*3,26)
for(const c of charts){
 const w=c.pw-2*P,h=c.ph-2*P
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const a=paint(c,i/(w-1),j/(h-1))
   pixels.set(a,((c.y+j+P)*W+c.x+i+P)*3)
 }
 for(let j=0;j<c.ph;j++)for(let i=0;i<c.pw;i++){
   const src=((c.y+clamp(j,P,c.ph-1-P))*W+c.x+clamp(i,P,c.pw-1-P))*3
   if(i<P||j<P||i>=c.pw-P||j>=c.ph-P)pixels.copy(pixels,((c.y+j)*W+c.x+i)*3,src,src+3)
 }
}
function png(w,h,rgb){
 const be=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
 function chunk(name,buf){
   const data=Buffer.concat([Buffer.from(name),buf])
   return Buffer.concat([be(buf.length),data,be(crc32(data))])
 }
 const image=Buffer.alloc((w*3+1)*h)
 for(let i=0;i<h;i++){
   const p=(w*3+1)*i;image[p]=1
   for(let j=0;j<w*3;j++)image[p+1+j]=rgb[i*w*3+j]-(j<3?0:rgb[i*w*3+j-3])
 }
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',Buffer.concat([be(w),be(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(image)),chunk('IEND',Buffer.alloc(0))])
}
const atlas=png(W,W,pixels)
const modelOnly=process.argv.includes('--model-only')
if(!modelOnly)write('Tidekeeper-color.png',atlas)
console.log({parts:parts.length,triangles:tris.length,islands:charts.length,scale,bytes:atlas.length})
const area=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(a-x)*(v-y)
for(const t of tris){
 const d=area(...t.t)
 assert(t.ch.where==='rear'?d>1e-10:d<-1e-10,'Fold in '+parts[t.ch.id].name+' '+t.ch.where)
}
// Verify winding on each closed component before splitting normals and UV seams.
for(const part of parts){
 const edges=new Map()
 for(const {p} of tris.slice(part.start,part.start+part.count))for(let i=0;i<3;i++){
  const a=p[i].join(','),b=p[(i+1)%3].join(','),key=a+'|'+b
  assert(!edges.has(key),'duplicate edge on '+part.name);edges.set(key,b+'|'+a)
 }
 for(const opposite of edges.values())assert(edges.has(opposite),'open edge on '+part.name)
}
const attrs=[[],[],[]],idx=[],lookup=new Map()
for(const t of tris){
 t.uv=t.t.map(point=>texel(t.ch,point))
 for(let i=0;i<3;i++){
   const row=[t.p[i],t.normal,t.uv[i].map(x=>x/W)]
   const key=row.flat().map(x=>x.toFixed(7)).join(',')
   if(!lookup.has(key)){
     lookup.set(key,lookup.size)
     row.forEach((a,j)=>attrs[j].push(...a))
   }
   idx.push(lookup.get(key))
 }
}
const pack4=(data,pad=0)=>Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,pad)])
const chunks=[...attrs.map(row=>Buffer.from(new Float32Array(row).buffer)),Buffer.from(new Uint16Array(idx).buffer),atlas]
let offset=0
const views=chunks.map((a,i)=>{
 const d={buffer:0,byteLength:a.length,byteOffset:offset}
 if(i<4)d.target=i===3?34963:34962
 offset+=pack4(a).length;return d
})
const binary=Buffer.concat(chunks.map(a=>pack4(a)))
const gltf={
 asset:{version:'2.0',generator:'Tidekeeper / original UV design study'},
 scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Tidekeeper',mesh:0}],
 meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],
 materials:[{name:'Harbor paint',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.82}}],
 images:[{bufferView:4,mimeType:'image/png'}],textures:[{source:0,sampler:0}],
 samplers:[{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}],
 buffers:[{byteLength:binary.length}],bufferViews:views,
 accessors:['VEC3','VEC3','VEC2','SCALAR'].map((type,i)=>({bufferView:i,componentType:i===3?5123:5126,count:i===3?idx.length:lookup.size,type}))
}
for(const [id,func] of [['min',min],['max',max]])gltf.accessors[0][id]=[0,1,2].map(j=>Math.fround(func(...attrs[0].filter((_,i)=>i%3===j))))
const json=pack4(Buffer.from(JSON.stringify(gltf)),32)
const le=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const glb=Buffer.concat([Buffer.from('glTF'),le(2),le(json.length+binary.length+28),le(json.length),Buffer.from('JSON'),json,le(binary.length),le(0x004e4942),binary])
write('Tidekeeper.glb',glb)
if(modelOnly)process.exit(0)
console.log({vertices:lookup.size,glb:glb.length})
const guide=Buffer.from(pixels.map(v=>v*.55))
const mask=new Uint8Array(W*W),interior=new Uint8Array(W*W)
function raster(q,size,height,visit){
 const [[x,y],[a,b],[u,v]]=q
 const d=area(...q)
 if(abs(d)<1e-7)return
 const right=min(size-1,floor(max(x,a,u))),left=max(0,floor(min(x,a,u)))
 const top=max(0,floor(min(y,b,v))),bottom=min(height-1,floor(max(y,b,v)))
 for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
  const s=i+.5-x,r=j+.5-y,B=(s*(v-y)-r*(u-x))/d,C=(r*(a-x)-s*(b-y))/d,A=1-B-C
  if(A>=-1e-8&&B>=-1e-8&&C>=-1e-8)visit(j*size+i,A,B,C,i,j)
 }
}
for(const t of tris){
 raster(t.uv,W,W,(i,a,b,c)=>{
   mask[i]=t.ch.k+1
   if(min(a,b,c)>1e-6){assert(!interior[i],'UV overlap');interior[i]=1}
 })
 for(let j=0;j<3;j++){
   const p=t.uv[j],q=t.uv[(j+1)%3],n=ceil(hypot(...sub(p,q))*2)
   for(let l=0;l<=n;l++)guide.set([146,255,218],3*(floor(mix(p[0],q[0],l/n))+W*floor(mix(p[1],q[1],l/n))))
 }
}
write('Tidekeeper-UV.png',png(W,W,guide))
// A small orthographic software preview. Depth-test triangles and sample the same corner UVs as the GLB.
const focus=[0,1.12,0]
function camera(dir,size,scale,cx,cy){
 const z=unit(dir),x=unit(cross([0,1,0],z)),y=unit(cross(z,x))
 return p=>{const a=sub(p,focus);return [cx+scale*dot(a,x),cy-scale*dot(a,y),dot(a,z)]}
}
const light=unit([-.55,1,.52]),M=1024
const sun=camera(light,M,320,M/2,M/2),depth=new Float32Array(M*M).fill(-4)
for(const t of tris){
 const q=t.p.map(sun)
 raster(q,M,M,(i,a,b,c)=>{depth[i]=max(depth[i],a*q[0][2]+b*q[1][2]+c*q[2][2])})
}
const shadow=p=>{
 const [x,y,z]=sun(p)
 let dark=0
 for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)if(depth[(floor(y)+v)*M+floor(x)+u]>z+.009)dark++
 return dark/9
}
const aa=2,width=1280*aa,height=840*aa
const pic=Buffer.alloc(width*height*3),buffer=new Float32Array(width*height).fill(-4)
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const x=i/width,y=j/height,d=min(hypot((x-.27)*1.5,(y-.47)),hypot((x-.752)*1.5,(y-.47)))
 const shade=clamp(1-1.52*d)*19-5*y
 const dist=min(hypot((x-.263)*4.6,(y-.918)*21),hypot((x-.752)*4.6,(y-.918)*21))
 const cast=34*max(0,1-dist*dist)**2
 const k=(j*width+i)*3
 for(let l=0;l<3;l++)pic[k+l]=max(0,26+l*7+shade-cast)
}
const hit=new Uint8Array(width*height),address=new Uint32Array(1280*840)
function view(angle,center){
 const dir=unit([sin(angle),.22,cos(angle)]),cam=camera(dir,width,aa*306,aa*center,aa*420)
 for(const t of tris){
   if(dot(dir,t.normal)<=0)continue
   const q=t.p.map(cam),lit=max(0,dot(light,t.normal))
   raster(q,width,height,(i,a,b,c)=>{
    const z=a*q[0][2]+b*q[1][2]+c*q[2][2]
    if(z<buffer[i])return
    buffer[i]=z;hit[i]=t.ch.k+1
    const interp=(p,j)=>p[0][j]*a+p[1][j]*b+p[2][j]*c
    const tx=interp(t.uv,0)-.5,ty=interp(t.uv,1)-.5
    if(i%2&&floor(i/width)%2){
      address[floor(i/width/2)*1280+floor((i%width)/2)]=floor(ty+.5)*W+floor(tx+.5)
    }
    const ox=floor(tx),oy=floor(ty),fx=tx-ox,fy=ty-oy
    const dim=lit?shadow([interp(t.p,0),interp(t.p,1),interp(t.p,2)]):1
    const rim=pow(1-dot(dir,t.normal),4)
    for(let k=0;k<3;k++){
     const m=3*(oy*W+ox)+k
     const base=mix(mix(pixels[m],pixels[m+3],fx),mix(pixels[m+3*W],pixels[m+3*W+3],fx),fy)
     const l=.68+.075*t.normal[1]+.035*k+(.59-.05*k)*lit*(1-dim)
     pic[i*3+k]=clamp(base*l+rim*(12+6*k),0,255)
    }
   })
 }
}
view(.36,328);view(PI+.72,955)
const out=Buffer.alloc(width*height*3/4)
for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2)for(let j=0;j<3;j++){
 const i=3*(y*width+x)+j
 out[3*(y*width/4+x/2)+j]=Math.round((pic[i]+pic[i+3]+pic[i+width*3]+pic[i+width*3+3])/4)
}
write('Tidekeeper-preview.png',png(width/2,height/2,out))
// Two hit maps allow the same component to be picked on the mesh or the sheet.
function encode(map){
 const data=[]
 for(let i=0;i<map.length;){
   const v=map[i],start=i++
   while(i<map.length&&map[i]===v&&i-start<255)i++
   data.push(i-start,v)
 }
 return Buffer.from(data).toString('base64')
}
const bothViews=Uint8Array.from({length:1280*840},(_,i)=>hit[(floor(i/1280)*2+1)*width+(i%1280)*2+1])
assert.equal(new Set(mask).size,1+charts.length)
// Store the nearest paint texel at each visible sample. A click stays on its UV island.
const projection=Buffer.alloc(bothViews.reduce((n,id)=>n+(id?3:0),0))
let cursor=0
bothViews.forEach((id,i)=>{
 if(!id)return
 const n=address[i],x=n%W,y=floor(n/W),c=charts[id-1]
 assert(x>=c.x+P&&x<c.x+c.pw-P&&y>=c.y+P&&y<c.y+c.ph-P)
 projection.writeUIntLE(n,cursor,3)
 cursor+=3
})
const template=read(new URL('inspector.html.in',import.meta.url),'utf8')
const data={
 parts,charts:charts.map(({x,y,pw,ph,where,id})=>({x,y,pw,ph,where,id})),
 model:encode(bothViews),sheet:encode(mask),projection:projection.toString('base64'),
 gltf,geometry:binary.subarray(0,views[4].byteOffset).toString('base64'),padding:P
}
const html=template.replace('@DATA@',()=>JSON.stringify(data))
 .replace('@EDIT@',()=>read(new URL('edit.js.in',import.meta.url),'utf8'))
 .replace('@PREVIEW@',read('Tidekeeper-preview.png').toString('base64'))
 .replace('@PAINT@',atlas.toString('base64'))
 .replace('@GUIDE@',read('Tidekeeper-UV.png').toString('base64'))
write('Tidekeeper.html',html)
