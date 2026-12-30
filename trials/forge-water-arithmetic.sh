#!/bin/sh
# Run at the repo root through scripts/heavy.sh. Local Mesa GLES 3 only.
# Black silhouette left of center, clear sky to its right and a green
# stored photograph. Read the actual shader on a 1 cm sample grid.
set -eu
tmp=$(mktemp -d)
trap 'rm -f "$tmp/read" "$tmp/glsl" "$tmp/rgba" "$tmp/sea.vert" "$tmp/sea.frag" && rmdir "$tmp"' EXIT
c++ -x c++ - -o "$tmp/read" -lEGL -lGLESv2 <<'CPP'

#include <EGL/egl.h>
#include <GLES3/gl3.h>
#include <iostream>
#include <fstream>
#include <vector>
GLuint compile(GLenum stage,const char *text){
  GLuint s=glCreateShader(stage); glShaderSource(s,1,&text,nullptr);glCompileShader(s);
  GLint ok;glGetShaderiv(s,GL_COMPILE_STATUS,&ok);
  if(!ok){char msg[4096];glGetShaderInfoLog(s,sizeof msg,nullptr,msg);std::cerr<<msg;exit(2);}
  return s;
}
int main(int argc,char **argv){
  auto d=eglGetDisplay(EGL_DEFAULT_DISPLAY);
  EGLint opts[]={EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_NONE};
  EGLConfig cfg; EGLint n;
  if(!eglInitialize(d,nullptr,nullptr)||!eglChooseConfig(d,opts,&cfg,1,&n)||!n)return 3;
  EGLint rect[]={EGL_WIDTH,128,EGL_HEIGHT,128,EGL_NONE},version[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
  auto fb=eglCreatePbufferSurface(d,cfg,rect);auto ctx=eglCreateContext(d,cfg,EGL_NO_CONTEXT,version);
  if(!eglMakeCurrent(d,fb,fb,ctx))return 4;
  std::string fs((std::istreambuf_iterator<char>(std::cin)),{});
  GLuint pr=glCreateProgram();
  std::string vs;
  if(argc>1){
    std::ifstream file(argv[1]);
    vs.assign(std::istreambuf_iterator<char>(file),{});
  }
  glAttachShader(pr,compile(GL_VERTEX_SHADER,argc>1?vs.c_str():"#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}"));
  glAttachShader(pr,compile(GL_FRAGMENT_SHADER,fs.c_str()));glLinkProgram(pr);
  GLint ok;glGetProgramiv(pr,GL_LINK_STATUS,&ok);
  if(!ok){char msg[4096];glGetProgramInfoLog(pr,sizeof msg,nullptr,msg);std::cerr<<msg;return 5;}
  if(argc>1){
    if(glGetUniformLocation(pr,"bankPlane")<0)return 7;
    std::cerr<<"Rolling sea linked with the plane sampler\n";
    return 0;
  }
  glUseProgram(pr);
  auto u=[&](const char* name){return glGetUniformLocation(pr,name);};
  GLuint tex[2];glGenTextures(2,tex);
  glBindTexture(GL_TEXTURE_2D,tex[0]);
  std::vector<unsigned char> img(256*256*4);
  for(int i=0;i<256*256;i++)img[i*4+3]=i%256<128?255:0;
  glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA,256,256,0,GL_RGBA,GL_UNSIGNED_BYTE,img.data());
  glGenerateMipmap(GL_TEXTURE_2D);
  glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_LINEAR_MIPMAP_LINEAR);
  glActiveTexture(GL_TEXTURE1);glBindTexture(GL_TEXTURE_CUBE_MAP,tex[1]);
  unsigned char green[]={0,255,0,255};
  for(int i=0;i<6;++i)glTexImage2D(GL_TEXTURE_CUBE_MAP_POSITIVE_X+i,0,GL_RGBA,1,1,0,GL_RGBA,GL_UNSIGNED_BYTE,green);
  for(auto name:{"bankA","bankB","rainBank"})glUniform1i(u(name),1);
  float vp[]={1,0,0,0,0,-1,0,0,0,0,0,-1,0,-1.2f,0,0};
  glUniformMatrix4fv(u("bankPlaneVP"),1,GL_FALSE,vp);
  glUniform4f(u("bankFromA"),0,.09,0,7);
  glUniform4f(u("bankPlaneArea"),0,0,0,12);
  glUniform2f(u("bankStrength"),1,0);
  glUniform1f(u("bankPlaneWide"),1);
  glUniform3f(u("bankEye"),0,1.2,0);
  for(int i=0;i<10;++i){
    if(i==7){
      for(int k=0;k<256*256;k++)img[k*4+3]=k%256<128?255:0;
      glTexSubImage2D(GL_TEXTURE_2D,0,0,0,256,256,GL_RGBA,GL_UNSIGNED_BYTE,img.data());
      glGenerateMipmap(GL_TEXTURE_2D);
    }
    if(i==6){
      // One thin rail, seen at 128 different wave strengths.
      for(int k=0;k<256*256;k++)img[k*4+3]=k/256==102?255:0;
      glActiveTexture(GL_TEXTURE0);
      glTexSubImage2D(GL_TEXTURE_2D,0,0,0,256,256,GL_RGBA,GL_UNSIGNED_BYTE,img.data());
      glGenerateMipmap(GL_TEXTURE_2D);
    }
    glUniform1i(u("testCase"),i==4?1:i);
    if(i==9)glUniform4f(u("bankPlaneArea"),14,0,19.5,12);
    glUniform2f(u("bankPlaneBlend"),1,i==8?2:i==2||i==9);
    glUniform3f(u("bankWeather"),i==4?2.67f:1.18f,i==1||i==4,0);
    glDrawArrays(GL_TRIANGLES,0,3);
    glReadPixels(0,0,128,128,GL_RGBA,GL_UNSIGNED_BYTE,img.data());
    if(glGetError())return 6;
    std::cout.write((char*)img.data(),128*128*4);
  }
}
CPP
node --import tsx --input-type=module >"$tmp/glsl" <<'JS'
globalThis.__waterMirror=true;
const {waterMirrorPars,waterMirrorLight,seaScenery}=await import(process.env.MIRROR_TEST_SOURCE??"./sites/forge/src/mirror-light.ts");
const shader=`#version 300 es
#define FG_MIRROR
precision highp float;
uniform vec3 cameraPosition;
uniform int testCase;
out vec4 result;
${waterMirrorPars}
${seaScenery??""}
void main(){
  if(testCase==8){
    // Calm, 55 cm crest, white water, submerged, 1 m crest, rising swell,
    // plus the same location seen by a lake at the sea's level.
    int row=int(gl_FragCoord.y)/16;
    float lift=row==1?.55:row==4?1.:0.;
    vec3 here=vec3(-2.,lift,-6.);
    vec2 slope=vec2(0.,row==6?.25:row==7?-.25:0.);
    vec4 land=${seaScenery?"seaScenery(here,vec3(0.,1.3-lift,6.),slope,vec2(0.),lift,row==2?1.:0.,1.,row==5?.6:0.,.32,row==3)":"vec4(0.)"};
    result=vec4(land.a,abs(planeShare(here,lift,0.)),0.,1.);
    return;
  }
  vec3 p=vec3(.09+.01*gl_FragCoord.x,0.,-5.+.01*gl_FragCoord.y);
  if(testCase==7){
    // Same vertical edge at the waterline and 3.6 m above it.
    float tip=step(64.,gl_FragCoord.y),t=mix(.01,6.,tip);
    float x=(gl_FragCoord.x-64.)*24./(256.*16.);
    vec4 hit=planeRead(vec3(x,0.,-12.+.8*t),vec3(0.,.6,-.8),t,tip,0.,0.,.09);
    result=vec4(vec3(hit.a),1.);return;
  }
  if(testCase==6){
    float rise=1.2+(gl_FragCoord.y-64.)*.012;
    vec4 hit=planeRead(vec3(0.,0.,-6.12),vec3(0.,rise/6.,-.98),6.,1.,gl_FragCoord.x/128.,1.,.09);
    result=vec4(vec3(hit.a),1.);return;
  }
  if(testCase==0 || testCase==3 || testCase==5){
    // At a wind crest a downward ray must not read the land behind
    // the waterline. Check a valid upward ray against the same trunk.
    vec4 hit=planeRead(vec3(testCase==5?-80.:-2.,0.,-5.),vec3(0.,testCase==0?-.2:.2,-.98),6.,1.,1.,0.,.09);
    result=vec4(vec3(1.-hit.a),1.);return;
  }
  float channelMix=testCase==2?1.:0.;
  if(testCase==2){p.y=.131;p.x+=1.;}
  vec4 a=vec4(.5),b=a,basin=vec4(0.,1.,1.,0.),stream=basin;
  vec4 flow=vec4(0.,channelMix,0.,0.),surface=vec4(.09,.09,.56,.72);
  float depth=1.,mirror=.7,absorb=1.,spec=0.,detailWeight=1.,fine=1.,wavelength=1.;
  float lift=0.,rush=0.,cascade=0.,seconds=0.,riverTime=0.;
  vec2 pattern=vec2(1.,0.),coast=vec2(1.);
  vec3 v=normalize(vec3(0.,.25,1.)),sky=vec3(1.);
  if(testCase==9){
    // Looking across the bridge bend. Half a metre of interpolated
    // flow, at 12 mm per row. The right half is a straight control.
    float z=(gl_FragCoord.y-64.)*.012;
    p=vec3(14.+mod(gl_FragCoord.x,64.)*.008,0.,19.5+z);
    flow.xy=mix(vec2(-.27,.96),vec2(.19,.98),gl_FragCoord.x<64.?clamp(.5+2.*z,0.,1.):1.);
    channelMix=1.;pattern.x=.38;wavelength=5.;
  }
  ${waterMirrorLight.replace("vec3 bent=",`if(testCase==9){
      result=vec4(.5+32.*slope,0.,1.);return;
    }
    vec3 bent=`)}
  result=vec4(sky,1.);
}`;
process.stdout.write(shader);
JS
export EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=1
# Link the complete rolling shader too. Supply the Three declarations,
# with an identity output conversion for this isolated test.
node --import tsx --input-type=module - "$tmp" <<'JS'
import {writeFileSync} from "node:fs";
globalThis.__waterMirror=true;
const {seaVertex,seaFragment}=await import("./sites/forge/src/sea-shader.ts");
const common=`#version 300 es
#define FG_MIRROR
precision highp float;
precision highp int;
#define texture2D texture
uniform vec3 cameraPosition;
`;
writeFileSync(process.argv[2]+"/sea.vert",common+`
#define varying out
in vec3 position;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
`+seaVertex(11));
writeFileSync(process.argv[2]+"/sea.frag",common+`
#define varying in
#define gl_FragColor result
out vec4 result;
vec4 linearToOutputTexel(vec4 c){return c;}
`+seaFragment.replace(/#include <[^>]+>/g,""));
JS
"$tmp/read" "$tmp/sea.vert" <"$tmp/sea.frag"
"$tmp/read" <"$tmp/glsl" >"$tmp/rgba"
node --input-type=module - "$tmp/rgba" <<'JS'
import {readFileSync} from "node:fs";
const pixels=readFileSync(process.argv[2]);
const count=128*128;
if(pixels.length!==count*40)throw Error("Incomplete mirror readback");
// Measure the row-to-row reversal of the slope along the view,
// before the reflected color exaggerates it at a rail or sky edge.
const bend=(x,y)=>pixels[(9*count+y*128+x)*4+1];
let chatter=0,range=0;
for(let x=0;x<64;x++){
  for(let y=46;y<82;y++)
    chatter+=Math.abs(2*bend(x,y)-bend(x,y-1)-bend(x,y+1))/(64*36);
  const straight=Array.from({length:128},(_,y)=>bend(x+64,y));
  range+=(Math.max(...straight)-Math.min(...straight))/64;
}
console.log("bridge bend second difference and straight reach range",chatter,range);
if(chatter>12||range<100)process.exitCode=1;
const cases=[
  ["wind below horizon reads scenery",r=>r<250],
  // A soft edge intentionally shades neighboring pixels. Detect dark
  // specks by their contrast to the same sample as the ring passes.
  ["rain flashes across clear sky", (r,g,j)=>Math.abs(r-pixels[(4*count+j)*4])>42],
  ["green bank leaks into the river", (r,g)=>g>r+5],
  ["valid reflection lost",r=>r>10],
  ["rain darkens clear sky", (r,g,j)=>pixels[(count+j)*4]<210],
  ["offscreen ray reads scenery",r=>r<250],
];
for(const [i,[label,bad]] of cases.entries()){
  let fails=0;
  for(let j=0;j<count;j++){
    const at=(i*count+j)*4;
    if(bad(pixels[at],pixels[at+1],j))fails++;
  }
  console.log(label,fails,"/",count);
  if(fails)process.exitCode=1;
}
// The reflected rail can grow softer, but a single line should not
// split into several parallel lines. Allow three levels for rounding.
let repeats=0,deepest=0,missing=0;
for(let x=0;x<128;x++){
  const line=Array.from({length:128},(_,y)=>pixels[(6*count+y*128+x)*4]);
  const peak=Math.max(...line),center=line.indexOf(peak);
  if(peak<10)missing++;
  let dip=0;
  for(const side of [line.slice(0,center).reverse(),line.slice(center+1)]){
    let low=peak;
    for(const a of side){low=Math.min(low,a);dip=Math.max(dip,a-low);}
  }
  if(dip>3)repeats++;
  deepest=Math.max(deepest,dip);
}
console.log("bridge rail repeats",repeats,"/ 128, largest rebound",deepest,"/ 255, missing",missing);
if(repeats||missing)process.exitCode=1;
const widths=[0,64].map(y=>Array.from({length:128},(_,x)=>pixels[(7*count+y*128+x)*4])
  .filter(alpha=>alpha>25&&alpha<230).length/16);
console.log("branch 10–90% edge, foot and tip",widths,"texels");
if(!widths[0]||widths[0]>1||widths[1]<=widths[0])process.exitCode=1;
const sea=Array.from({length:8},(_,row)=>pixels[(8*count+16*row*128)*4]);
console.log("sea coverage, calm, raised, foam, below, high, rough, opposing slopes",sea);
if(sea[0]<245||sea[1]>=100||sea[1]===0||sea[2]||sea[3]||sea[4]||!sea[5]||sea[5]>=sea[0]||Math.abs(sea[6]-sea[7])<120||pixels[8*count*4+1])process.exitCode=1;
JS
