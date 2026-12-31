// Works out a small GLSL function as it is written in the shader, so that a test judges the very text the graphics card gets.
// Knows floats, vectors, mat2(a,b,c,d), swizzles, +-*/, comparisons, calls, declarations, assignments, if and return.
type V=number|number[];
const each=(f:(...n:number[])=>number)=>(...a:V[]):V=>{
  const n=Math.max(...a.map(v=>typeof v==="number"?0:v.length));
  return n?Array.from({length:n},(_,i)=>f(...a.map(v=>typeof v==="number"?v:v[i]!))):f(...(a as number[]));
};
class Turn{constructor(readonly m:number[]){}}
const add=each((a,b)=>a+b),sub=each((a,b)=>a-b),div=each((a,b)=>a/b),times=each((a,b)=>a*b);
const mul=(a:V|Turn,b:V)=>a instanceof Turn?[a.m[0]!*(b as number[])[0]!+a.m[2]!*(b as number[])[1]!,a.m[1]!*(b as number[])[0]!+a.m[3]!*(b as number[])[1]!]:times(a,b);
const vec=(n:number)=>(...a:V[])=>{const v=a.flat();return v.length===1?Array(n).fill(v[0]) as number[]:v.slice(0,n);};
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
const dot=(a:V,b:V)=>[a].flat().reduce((s,v,i)=>s+v*[b].flat()[i]!,0);
export const glsl={
  vec2:vec(2),vec3:vec(3),vec4:vec(4),mat2:(...m:number[])=>new Turn(m),dot,length:(a:V)=>Math.sqrt(dot(a,a)),
  sin:each(Math.sin),cos:each(Math.cos),exp:each(Math.exp),sqrt:each(Math.sqrt),inversesqrt:each(x=>1/Math.sqrt(x)),abs:each(Math.abs),max:each(Math.max),min:each(Math.min),pow:each(Math.pow),
  clamp:each(clamp),mix:each((a,b,t)=>a+(b-a)*t),smoothstep:each((a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}),
};
const swizzle=(v:V,names:string)=>{const at=[...names].map(c=>(v as number[])["xyzwrgba".indexOf(c)%4]!);return at.length===1?at[0]!:at;};
function compile(text:string){
  const tokens=text.replace(/\/\/.*$/gm,"").match(/\d*\.\d+|\d+\.?|\w+|[<>=!+*/-]=|&&|\|\||[^\s\w]/g)!;
  let i=0;
  const eat=(t?:string)=>{if(t&&tokens[i]!==t)throw Error("Expected "+t+" at "+tokens.slice(i,i+6).join(" "));return tokens[i++]!;};
  const primary=():string=>{
    let t=eat(),out:string;
    if(t==="("){out="("+expression()+")";eat(")");}
    else if(t==="-")return "$.sub(0,"+primary()+")";
    else if(/^[\d.]/.test(t))out=String(Number(t));
    else if(tokens[i]==="("){
      eat();const args:string[]=[];
      while(tokens[i]!==")"){args.push(expression());if(tokens[i]===",")eat();}
      eat();out="$."+t+"("+args+")";
    }else out="$v."+t;
    while(tokens[i]==="."){eat();out="$.swizzle("+out+",'"+eat()+"')";}
    return out;
  };
  const chain=(next:()=>string,names:Record<string,string>)=>()=>{
    let left=next();
    while(names[tokens[i]!]){const op=names[eat()]!;const right=next();left=/^\w+$/.test(op)?"$."+op+"("+left+","+right+")":"("+left+op+right+")";}
    return left;
  };
  const either=chain(chain(chain(chain(primary,{"*":"mul","/":"div"}),{"+":"add","-":"sub"}),{"<":"<",">":">","<=":"<=",">=":">="}),{"&&":"&&","||":"||"});
  // One value or the other: a ? b : c.
  const expression=():string=>{const when=either();if(tokens[i]!=="?")return when;eat();const yes=expression();eat(":");return "("+when+"?"+yes+":"+expression()+")";};
  const statement=():string=>{
    if(tokens[i]==="if"){eat();eat("(");const when=expression();eat(")");return "if("+when+")"+statement();}
    if(tokens[i]==="{"){eat();let out="{";while(tokens[i]!=="}")out+=statement();eat();return out+"}";}
    if(tokens[i]==="return"){eat();const out="return "+expression()+";";eat(";");return out;}
    if(tokens[i]==="const")eat();
    if(/^(float|vec[234])$/.test(tokens[i]!)&&tokens[i+1]!=="(")eat();
    let out="";
    do{
      if(tokens[i]===",")eat();
      const name="$v."+eat(),op=eat(),value=expression(),does={"+=":"add","-=":"sub","*=":"mul","/=":"div"}[op];
      out+=name+"="+(does?"$."+does+"("+name+","+value+")":value)+";";
    }while(tokens[i]===",");
    eat(";");
    return out;
  };
  let body="";
  while(i<tokens.length)body+=statement();
  return body;
}
/** The function called `name` in a shader's text. `more` holds what it reads besides its own arguments: uniforms, textures, other functions. */
export function shaderFunction(shader:string,name:string,more:Record<string,unknown>={}){
  const head=new RegExp("\\b(?:float|vec[234])\\s+"+name+"\\(([^)]*)\\)\\s*\\{").exec(shader);
  if(!head)throw Error("No "+name+" in this shader");
  const from=head.index+head[0].length;
  let to=from;
  for(let deep=1;deep;to++)deep+=+(shader[to]==="{")-+(shader[to]==="}");
  const names=head[1]!.split(",").map(a=>a.trim().split(/\s+/).pop()!);
  const run=new Function("$","$v",compile(shader.slice(from,to-1))) as (library:object,values:object)=>V;
  const library={...glsl,add,sub,mul,div,swizzle,...more};
  return (...args:V[])=>run(library,{...more,...Object.fromEntries(names.map((n,k)=>[n,args[k]]))});
}
type Picture={width:number;height:number;data:ArrayLike<number>|null};
/** textureLod of a repeating picture of bytes with its mipmaps. */
export function textureOf({width:side,data}:Picture){
  const levels=[Float64Array.from(data!,v=>v/255)];
  for(let n=side;n>1;n/=2){
    const from=levels.at(-1)!,m=n/2,to=new Float64Array(m*m*4);
    for(let j=0;j<m;j++)for(let i=0;i<m;i++)for(let k=0;k<4;k++){
      const at=(x:number,y:number)=>from[4*(x+y*n)+k]!;
      to[4*(i+j*m)+k]=(at(2*i,2*j)+at(2*i+1,2*j)+at(2*i,2*j+1)+at(2*i+1,2*j+1))/4;
    }
    levels.push(to);
  }
  const read=(level:number,x:number,y:number)=>{
    const n=side>>level,p=levels[level]!,u=x*n-.5,v=y*n-.5,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,wrap=(a:number)=>((a%n)+n)%n;
    return [0,1,2,3].map(k=>{const at=(a:number,b:number)=>p[4*(wrap(a)+n*wrap(b))+k]!;
      return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t;});
  };
  return (_:unknown,uv:V,lod:V)=>{
    const [x,y]=uv as number[],low=Math.min(levels.length-1,Math.floor(lod as number)),part=(lod as number)-low;
    const a=read(low,x!,y!);
    if(!part)return a;
    const b=read(Math.min(levels.length-1,low+1),x!,y!);
    return a.map((v,k)=>v*(1-part)+b[k]!*part);
  };
}
