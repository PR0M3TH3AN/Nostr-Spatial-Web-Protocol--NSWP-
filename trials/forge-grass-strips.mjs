/** Where the strip lies, and how far back the grass has to think the eye is to draw that strip as it is drawn past the border. */
export const strip = radius => { const near=.81*(radius-.35); return {near,back:1.08*radius-near}; };

// One strip of soil in two actual screenshots from one place: with the grass it has this side of the border, and with the grass it has
// beyond it. Two strips side by side would compare the ground too: a hill's own shadow or a brighter slope counted as a difference.
// The strip follows an arc and the hill's changing height. No shader override, depth readback or sampling during the timed walk.
export async function grassStrips({pngs,radius,near,arc}) {
  const f=window.__forge.theForge(), b=f.blockout, eye=f.localEye;
  const images=[]; let width,height;
  for(const png of pngs) {
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:"image/png"}));
    ({width,height}=bitmap);
    const ctx=new OffscreenCanvas(width,height).getContext("2d");
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    images.push(ctx.getImageData(0,0,width,height).data);
  }
  const cameras=f.inXR?f.renderer.xr.getCamera().cameras:[f.camera];
  const point=eye.clone(), across=width/cameras.length;
  const soil=(x,z)=>b.soil(Math.round(x*1000),Math.round(z*1000))/1000;
  function survey(radius) {
    // Intersect a ray along the ground with the same 3D distance sphere
    // used for the tiers. Interpolate between the surveyed angular samples.
    const halfWidth=Math.max(.20,radius*.055);
    const rows=[];
    for(let i=0;i<=80;i++) {
      const a=arc*(i/40-1), dx=Math.sin(a), dz=-Math.cos(a);
      rows.push([-1,1].map(side=>{
        const d=radius+halfWidth*side;
        let lo=0,hi=d,h=1.6;
        for(let j=0;j<16;j++) {
          // On level ground this takes a single probe. Fall back to
          // bisection if the rise would send the next probe past the root.
          const guess=Math.sqrt(d*d-h*h);
          const r=guess>lo && guess<hi ? guess : (lo+hi)/2;
          point.set(eye.x+dx*r,0,eye.z+dz*r);
          point.y=soil(point.x,point.z);
          h=eye.y-point.y;
          const error=point.distanceTo(eye)-d;
          if(Math.abs(error)<.003)break;
          if(error>0)hi=r;else lo=r;
        }
        if(!Number.isFinite(h)||Math.abs(point.distanceTo(eye)-d)>.025)throw Error("Missing strip footing at "+d);
        return point.clone().applyMatrix4(f.group.matrixWorld);
      }));
    }
    const views=cameras.map((cam,index)=>{
      const lines=rows.map(row=>row.map(p=>p.clone().project(cam)));
      const pixels=new Set();
      for(let i=0;i<80;i++) for(let k=0;k<12;k++) {
        const u=(k+.5)/12;
        const start=lines[i][0].clone().lerp(lines[i+1][0],u);
        const stop=lines[i][1].clone().lerp(lines[i+1][1],u);
        for(let j=0;j<64;j++) {
          point.copy(start).lerp(stop,(j+.5)/64);
          // Keep clear of the centre reticle, top bar and bottom controls.
          if(Math.abs(point.z)>1||Math.abs(point.x)>.95||Math.abs(point.y)>.70||Math.hypot(point.x,point.y)<.055)continue;
          const x=Math.floor((index+.5+.5*point.x)*across), y=Math.floor((.5-.5*point.y)*height);
          pixels.add(4*(x+width*y));
        }
      }
      if(pixels.size<120) throw Error("Too few strip pixels at "+radius+" m ("+pixels.size+")");
      return images.map(image=>{
        const rgb=[0,0,0];
        for(const p of pixels)for(let i=0;i<3;i++)rgb[i]+=image[p+i];
        return {samples:pixels.size,rgb:rgb.map(v=>v/pixels.size)};
      });
    });
    return {radius,halfWidth,views};
  }
  return {eye:eye.toArray(),bands:[survey(near)]};
}

// Relative to the midpoint of the two displayed sRGB means. Check both
// vector distance (including hue changes) and perceived brightness.
export function colourDifference([{rgb:a},{rgb:b}]) {
  const luma=([r,g,b])=>.2126*r+.7152*g+.0722*b;
  const mean=a.map((v,i)=>(v+b[i])/2);
  if (!(luma(mean)>0)) throw Error("Unlit strip");
  const colour=Math.hypot(...a.map((v,i)=>v-b[i]))/Math.hypot(...mean);
  const brightness=Math.abs(luma(a)-luma(b))/luma(mean);
  return {colour,brightness,pass:Math.max(colour,brightness)<.03};
}
