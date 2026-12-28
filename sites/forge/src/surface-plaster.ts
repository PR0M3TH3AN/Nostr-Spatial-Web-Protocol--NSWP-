// Two broad, oblique bends in pattern space. Generate the shader and the
// four-metre comparison from the same frequencies (radians per metre).
const scale=.93, bends=[
  [.091,3.71,1.47,-1.24,3.19],
  [.045,-2.61,6.37,5.17,2.83],
];
export const plasterGLSL=/* @__PURE__ */ makePlasterGLSL();
function makePlasterGLSL(){
  return `
  const float plasterScale=${scale};
  vec2 plasterUV(vec2 p){
    return p*plasterScale${bends.map(([a,b,c,d,e])=>
      ` + ${a}*sin(mat2(${b},${d},${c},${e})*p)`).join("")};
  }
`;
}
export function plasterUV(x:number,y:number) {
  let u=x*scale,v=y*scale;
  for(const [a,b,c,d,e] of bends){
    u+=a*Math.sin(b*x+c*y);
    v+=a*Math.sin(d*x+e*y);
  }
  return [u,v];
}
