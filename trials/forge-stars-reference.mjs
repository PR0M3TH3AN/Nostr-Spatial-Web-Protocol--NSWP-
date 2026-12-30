// Frozen d3f2494ee dome for A/B only. Neither the code nor the old pixels ship.
export function oldAtlas() {
  const n = 1024, data = new Uint8Array(n*n);
  let seed = 321357;
  const rand = () => ((seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 7200; k++) {
    const a = rand() * Math.PI * 2, y = rand()*2 - 1, r = Math.sqrt(1-y*y);
    const x = Math.sin(a)*r, z = Math.cos(a)*r;
    const norm = Math.abs(x) + Math.abs(z) + Math.abs(y);
    const u = y < 0 ? Math.sign(x)*(1-Math.abs(z)/norm) : x/norm;
    const v = y < 0 ? Math.sign(z)*(1-Math.abs(x)/norm) : z/norm;
    const i = Math.floor((u+1)*n*.5) + Math.floor((v+1)*n*.5)*n;
    data[i] = 12 + 243*rand()**4;
  }
  return data;
}

const oldShader = `
  float visibility = airless ? 1. : (1.-lit)*smoothstep(.0,.16,d.y);
  if(visibility<=0.) return c;
  if(starPower>0.){
    vec2 uv=d.xz/dot(abs(d),vec3(1.));
    if(d.y<0.) uv=(1.-abs(uv.yx))*sign(uv);
    float star=texture2D(starAtlas,.5+.5*uv).r;
    star*=.38+1.2*smoothstep(.03,.54,star);
    c+=vec3(.79,.88,1.)*star*starPower*visibility;
  }
`;

export function oldDome(fragmentShader){
    const source=fragmentShader
      .replace("uniform samplerCube starAtlas;","uniform sampler2D starAtlas;")
      .replace(/\/\/ begin stars[\s\S]*?\/\/ end stars/,oldShader)
      .replace("c*(1.-edge)+edge*mix(behind,surface*glare*(.012+light*1.38),visibility)","mix(c,surface*glare*(.012+light*1.38),edge*visibility)");
    if(source.includes("behind,")||!source.includes("texture2D(starAtlas,"))throw Error("Reference shader patch failed");
    return source;
}
