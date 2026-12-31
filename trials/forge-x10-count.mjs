// Shared by the sealed WebGL trial and the offline, deterministic checks.
// No module references: this function is also installed in the test page.
export function counters() {
  // Transform feedback gives clip positions after skinning, wind, instancing etc.
  // Common case: accept three inside vertices or reject a shared separating plane.
  // Otherwise clip in homogeneous coordinates, including triangles crossing w=0.
  function bounds(xyzw, index, first, n, instances, viewport, mode = 4) {
    const stride = xyzw.length / (4 * instances), [x,y,w,h] = viewport;
    let left=1, right=-1, bottom=1, top=-1, inside=0;
    const codes=new Uint8Array(stride*instances);
    for(let j=0;j<codes.length;j++){
      const i=j*4, a=xyzw[i], b=xyzw[i+1], c=xyzw[i+2], d=xyzw[i+3];
      codes[j]=(a < -d) | ((a>d)<<1) | ((b < -d)<<2) | ((b>d)<<3) | ((c < -d)<<4) | ((c>d)<<5);
    }
    function include(a,b,d) {
      if(!(d>0))return;
      left=Math.min(left,a/d); right=Math.max(right,a/d);
      bottom=Math.min(bottom,b/d); top=Math.max(top,b/d);
    }
    function clipped(a,b,c) {
      let p=[a,b,c].map(i=>xyzw.subarray(i*4,i*4+4));
      for(let k=0;k<6&&p.length;k++){
        const out=[], distance=v=>v[3]+(k%2?-1:1)*v[k>>1];
        let u=p.at(-1),du=distance(u);
        for(const v of p){
          const dv=distance(v);
          if((du<0)!==(dv<0)){
            const t=du/(du-dv);
            out.push([0,1,2,3].map(j=>u[j]+(v[j]-u[j])*t));
          }
          if(dv>=0)out.push(v);
          u=v;du=dv;
        }
        p=out;
      }
      for(const v of p)include(v[0],v[1],v[3]);
      return p.length>=3;
    }
    for(let row=0;row<instances;row++){
      const at=i=>row*stride+(index?index[i]-first:i);
      for(let i=0;i+2<n;i+=mode===4?3:1){
        const a=at(mode===6?0:i), b=at(i+1), c=at(i+2);
        if(codes[a]&codes[b]&codes[c])continue;
        if(codes[a]|codes[b]|codes[c]){
          if(clipped(a,b,c))inside++;
        }else{
          inside++;
          include(xyzw[4*a],xyzw[4*a+1],xyzw[4*a+3]);
          include(xyzw[4*b],xyzw[4*b+1],xyzw[4*b+3]);
          include(xyzw[4*c],xyzw[4*c+1],xyzw[4*c+3]);
        }
      }
    }
    const l=Math.max(0,Math.floor((1+left)*w/2)-1), b=Math.max(0,Math.floor((1+bottom)*h/2)-1);
    const r=Math.min(w,Math.ceil((1+right)*w/2)+1), t=Math.min(h,Math.ceil((1+top)*h/2)+1);
    return {inside,rect:!inside?null:r>l&&t>b?[x+l,y+b,r-l,t-b]:viewport};
  }
  function part(name,low) {
    if(/glazing|glass|pane\b/i.test(name))return "Panes";
    if(/grass/i.test(name))return "Grass";
    if(/forge-cover-|sprig/i.test(name))return "Low plants";
    if(low!==undefined)return low?"Low plants":"Trees";
    if(/rifle|hand|grip|controller|weapon|pistol|forearm/i.test(name))return "Hands and gear";
    if(/menu|panel|hud|wrist|toolbar|console|label|reticle|compass/i.test(name))return "Menus";
    if(/forge-object-|studio-contact|forge-shade-|imported-model|van-|vehicle/i.test(name))return "Furniture and models";
    if(/room-pieces|pipe|cable|bulb|spot-can|fixture|vent|fitting/i.test(name))return "Fittings and pipes";
    if(/wall|floor-block|close-edges|roof|building/i.test(name))return "Walls and floors";
    if(/crags|chosen-rock|boulder|outcrop/i.test(name))return "Rock";
    if(/water|ocean|wet-floor|forge-sea|ribbons|strand/i.test(name))return "Water";
    if(/damage|stain|decals|fracture|mark/i.test(name))return "Marks";
    if(/beam|dust|atmosphere|light-pool/i.test(name))return "Beams and dust";
    if(/particle|emitter|spray|smoke|flame|spark|heat/i.test(name))return "Particles";
    if(/skybox|daylight|sky\b|weather|cloud/i.test(name))return "Sky";
    if(/terrain-batch|chunk |horizon-|fresh-ground|landform/i.test(name))return "Land";
    if(/tree|canopy|trunk|foliage/i.test(name))return "Trees";
    return name;
  }
  function pixels(width,height,heat) {
    const hits=heat&&new Uint16Array(width*height), layers=heat&&new Uint16Array(width*height);
    return {
      // Red adds all surviving fragments, green the samples passing depth in submission order.
      add(draw,rgba,[x,y,w,h]){
        for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
          const n=rgba[k], seen=rgba[k+1];
          if(!n)continue;
          draw.cover++;
          draw.fragments+=n;
          if(n===255)draw.saturated++;
          draw.passed=(draw.passed??0)+seen;
          if(seen&&draw.transparent!==false)draw.seen++;
          if(hits){
            const at=(j+y)*width+i+x;
            hits[at]+=n;
            if(seen&&draw.transparent!==false)layers[at]++;
          }
        }
      },
      finish(rgba,draws){
        const image=heat?new Uint8ClampedArray(width*height*4):null;
        for(let i=0;i<width*height;i++){
          const id=rgba[i*4]+256*rgba[i*4+1];
          if(id)draws[id-1].seen++;
          if(!image)continue;
          const visible=layers[i]+Number(!!id), excess=Math.max(0,hits[i]-visible);
          const k=((height-1-Math.floor(i/width))*width+i%width)*4;
          const v=visible?85+((id*31)%85):18;
          image[k]=excess?255:v/2;
          image[k+1]=excess?Math.max(0,75-excess*16):v;
          image[k+2]=excess?30:v+25;
          image[k+3]=255;
        }
        return image;
      }
    };
  }
  function report(draws,sides) {
    // Propagate demand back through textures, including captures fed by other captures.
    const used=new Set(["eyes"]);
    for(let changed=true;changed;){
      changed=false;
      for(const d of draws)if(d.seen&&used.has(d.pass))for(const s of sides)
        if(!used.has(s.pass)&&d.reads.some(t=>s.writes.includes(t))){used.add(s.pass);changed=true;}
    }
    for(const s of sides){
      s.consumers=draws.filter(d=>d.pass!==s.pass&&d.seen&&used.has(d.pass)&&d.reads.some(t=>s.writes.includes(t))).map(d=>d.id);
      s.unused=s.writes.length?!used.has(s.pass):null;
      s.waste=s.unused?"no visible consumer":s.same?"identical redraw":null;
    }
    const rows=new Map(), objects=new Map();
    const add=(map,key,values,d)=>{
      const v=map.get(key)??{...values,draws:0,triangles:0,inView:0,cover:0,seen:0,fragments:0,passed:0,shaded:0,empty:0,saturated:0,opaqueSeen:0,transparentSeen:0,transparentDraws:0};
      v.draws++;
      v.passed+=d.passed??0;
      if(!d.depthOnly)v.shaded+=d.passed??0;
      if(d.transparent){v.transparentDraws++;v.transparentSeen+=d.seen;}else v.opaqueSeen+=d.seen;
      for(const k of ["triangles","inView","cover","seen","fragments","saturated"])v[k]+=d[k];
      if(!d.seen)v.empty++;
      map.set(key,v);
    };
    for(const d of draws){
      add(rows,d.part,{part:d.part},d);
      add(objects,d.pass+"/"+d.object,{name:d.name,object:d.object,at:d.at,pass:d.pass},d);
    }
    const metrics=row=>({...row,overdraw:row.seen?(row.fragments-row.seen)/row.seen:null,
      wastedFragments:row.fragments-row.seen,noPixelShare:row.empty/row.draws});
    const table=[...rows.values()].map(metrics).sort((a,b)=>b.triangles-a.triangles);
    for(const part of ["Walls and floors","Furniture and models","Fittings and pipes","Land","Rock","Trees","Low plants","Grass","Water","Water mirror","Marks","Panes","Beams and dust","Particles","Sky","Hands and gear","Menus","Shadows"])
      if(!rows.has(part))table.push({part,draws:0,triangles:0,inView:0,cover:0,seen:0,fragments:0,passed:0,shaded:0,wastedFragments:0,empty:0,saturated:0,opaqueSeen:0,transparentSeen:0,transparentDraws:0,overdraw:null,noPixelShare:null});
    const worst=[...objects.values()].filter(o=>o.triangles&&!o.seen).sort((a,b)=>b.triangles-a.triangles);
    for(const s of sides){
      const totals=new Map();
      for(const d of draws)if(d.pass===s.pass)add(totals,s.pass,{part:s.part},d);
      if(totals.size)s.totals=metrics(totals.get(s.pass));
      s.worst=worst.filter(o=>o.pass===s.pass).slice(0,10);
    }
    return {table,worst:worst.filter(o=>o.pass==="eyes").slice(0,10),sides,draws};
  }
  return {bounds,pixels,part,report};
}
