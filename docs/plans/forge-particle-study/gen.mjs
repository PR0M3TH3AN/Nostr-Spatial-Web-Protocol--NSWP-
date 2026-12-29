import fs from "fs";
const d=fs.readFileSync("/opt/node-tools/node_modules/typescript/lib/lib.dom.d.ts","utf8");
const C={},S={};
for(const m of d.matchAll(/^    readonly ([A-Z][A-Z0-9_]+): (0x[0-9A-Fa-f]+|\d+|-1);/gm))C[m[1]]??=Number(m[2]);
C.TIMEOUT_IGNORED=-1;
const T={GLenum:"unsigned",GLint:"int",GLfloat:"float",GLclampf:"float",GLboolean:"unsigned char",GLbitfield:"unsigned",GLsizei:"int",GLintptr:"intptr_t",GLsizeiptr:"intptr_t",GLuint:"unsigned",void:"void",GLuint64:"uint64_t"};
const names=["WebGLRenderingContextBase","WebGL2RenderingContextBase","WebGLRenderingContextOverloads","WebGL2RenderingContextOverloads"];
for(const n of names){const a=d.indexOf("interface "+n+" {"),b=d.indexOf("\n}\n",a);const body=d.slice(a,b);
 for(const m of body.matchAll(/^    ([a-z]\w+)\(([^)]*)\): ([\w ]+)( \| null)?;/gm)){
  if(S[m[1]])continue;
  const ps=m[2]?m[2].split(", ").map(p=>p.replace(/^\w+\??: /,"")):[];
  const cs=ps.map(p=>/UniformLocation/.test(p)?"int":/^WebGL\w+( \| null)?$/.test(p)?"unsigned":T[p]);
  if(cs.some(x=>!x)||!T[m[3]])continue;
  S[m[1]]=`${T[m[3]]}(*)(${cs.join(",")})`;
 }}
fs.writeFileSync("sigs.json",JSON.stringify(S));fs.writeFileSync("consts.json",JSON.stringify(C));
console.log(Object.keys(S).length,Object.keys(C).length,S.uniform3f,S.blendFuncSeparate,C.TEXTURE_2D,C.RGBA32F);
