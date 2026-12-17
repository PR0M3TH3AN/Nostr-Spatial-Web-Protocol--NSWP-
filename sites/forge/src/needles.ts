import * as T from "three";

// Alpha-cut evergreen sprig. Each near branch maps one half to either
// side of its ridge. Solid wood and the inner crown use the opaque texel.
export function needles(){
  const n=128, data=new Uint8Array(n*n*4);
  const line=(u:number,v:number,x:number,y:number,w:number,light:number)=>{
    const steps=Math.ceil(Math.hypot(u-x,v-y));
    for(let i=0;i<=steps;i++){
      const t=i/(steps||1),a=Math.round(u+(x-u)*t),b=Math.round(v+(y-v)*t);
      const r=Math.floor(w*(1-.65*t));
      for(let k=Math.max(0,b-r);k<=Math.min(n-1,b+r);k++)
        for(let j=Math.max(0,a-r);j<=Math.min(n-1,a+r);j++){
          const q=(j+k*n)*4;
          data[q]=data[q+1]=data[q+2]=light;
          data[q+3]=255;
        }
    }
  };
  line(64,0,64,127,6,226);
  for(const side of [-1,1])for(let j=0;j<13;j++){
    const y=j*8+(side+1)*1.4;
    const dx=side*(.87+.13*Math.cos(j*4.6))*(16+43*Math.sin(.26+j*.213));
    const dy=Math.min(126-y,24+6*Math.sin(j*1.8));
    const shade=Math.round(143+60*j/18+22*Math.cos(j*2+side));
    line(64,y,64+dx,y+dy,2,shade);
    for(let k=1;k<=10;k++){
      const t=k/12,x=64+t*dx,z=y+t*dy;
      line(x,z,x+side*(3+7*(1-t)),z+10,1.4,shade+24);
      line(x,z,x+side*10,z-2,1.3,shade+7);
    }
  }
  const tex=new T.DataTexture(data,n,n);
  tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
