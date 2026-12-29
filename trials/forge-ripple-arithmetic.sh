#!/bin/sh
# Run locally through scripts/heavy.sh. Exercise real RG16F draws on Mesa.
set -eu
tmp=$(mktemp -d)
trap 'rm -f "$tmp/check" "$tmp/frag" "$tmp/v" "$tmp/f" "$tmp/map.ppm" && rmdir "$tmp"' EXIT
export LP_NUM_THREADS=1 EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1
node --import tsx --input-type=module > "$tmp/frag" <<'JS'
import {rippleStep} from "./sites/forge/src/ripple-shader.ts"
console.log("#version 300 es\nprecision highp float; precision highp sampler2D; out vec4 color;\n#define gl_FragColor color\n"+rippleStep)
JS
c++ -x c++ - -o "$tmp/check" -lEGL -lGLESv2 <<'CPP'
#include <EGL/egl.h>
#include <GLES3/gl3.h>
#include <iostream>
#include <vector>
#include <fstream>
#include <algorithm>
#include <cmath>
#include <cassert>
using namespace std;
GLuint compile(GLenum stage,const char *text){
  GLuint s=glCreateShader(stage); glShaderSource(s,1,&text,nullptr);glCompileShader(s);
  GLint ok;glGetShaderiv(s,GL_COMPILE_STATUS,&ok);
  if(!ok){char msg[4096];glGetShaderInfoLog(s,sizeof msg,nullptr,msg);cerr<<msg;exit(2);}
  return s;
}
int main(int argc,char**argv){
  auto d=eglGetDisplay(EGL_DEFAULT_DISPLAY);
  EGLint opts[]={EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_NONE};
  EGLConfig cfg; EGLint n;
  assert(eglInitialize(d,nullptr,nullptr)&&eglChooseConfig(d,opts,&cfg,1,&n)&&n);
  EGLint rect[]={EGL_WIDTH,128,EGL_HEIGHT,128,EGL_NONE},version[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
  auto fb=eglCreatePbufferSurface(d,cfg,rect);auto ctx=eglCreateContext(d,cfg,EGL_NO_CONTEXT,version);
  assert(eglMakeCurrent(d,fb,fb,ctx));
  string fs((istreambuf_iterator<char>(cin)),{});
  GLuint pr=glCreateProgram();
  glAttachShader(pr,compile(GL_VERTEX_SHADER,"#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}"));
  glAttachShader(pr,compile(GL_FRAGMENT_SHADER,fs.c_str()));glLinkProgram(pr);
  GLint ok;glGetProgramiv(pr,GL_LINK_STATUS,&ok);assert(ok);
  if(argc==3){
    ifstream v(argv[1]),f(argv[2]);
    string vert((istreambuf_iterator<char>(v)),{}),frag((istreambuf_iterator<char>(f)),{});
    GLuint w=glCreateProgram();
    glAttachShader(w,compile(GL_VERTEX_SHADER,vert.c_str()));
    glAttachShader(w,compile(GL_FRAGMENT_SHADER,frag.c_str()));glLinkProgram(w);
    glGetProgramiv(w,GL_LINK_STATUS,&ok);
    if(!ok){char msg[4096];glGetProgramInfoLog(w,sizeof msg,nullptr,msg);cerr<<msg;exit(3);}
    for(auto name:{"rippleMap","bankPlane","grain","shoreMap"})assert(glGetUniformLocation(w,name)>=0);
    cout<<"Inland shader linked with ripples and plane"<<endl;
  }
  glUseProgram(pr);
  auto u=[&](const char* name){return glGetUniformLocation(pr,name);};
  GLuint tex[3],f;glGenTextures(3,tex);glGenFramebuffers(1,&f);glBindFramebuffer(GL_FRAMEBUFFER,f);
  for(int i=0;i<3;i++){
    glActiveTexture(i==2?GL_TEXTURE1:GL_TEXTURE0);glBindTexture(GL_TEXTURE_2D,tex[i]);
    glTexStorage2D(GL_TEXTURE_2D,1,i==2?GL_RGBA8:GL_RG16F,i==2?32:128,i==2?32:128);
    for(auto p:{GL_TEXTURE_MAG_FILTER,GL_TEXTURE_MIN_FILTER})glTexParameteri(GL_TEXTURE_2D,p,i==2?GL_NEAREST:GL_LINEAR);
    for(auto p:{GL_TEXTURE_WRAP_S,GL_TEXTURE_WRAP_T})glTexParameteri(GL_TEXTURE_2D,p,GL_CLAMP_TO_EDGE);
  }
  glUniform2f(u("roofCenter"),40,40);
  glUniform1i(u("roof"),1);glUniform1i(u("bedMap"),1);glUniform3f(u("bedArea"),-4,-4,8);
  glUniform4f(u("grid"),-4,-4,.0625,128);
  auto run=[&](int hits,int bank=32,int speed=0,int shift=0,float rain=0){
    vector<unsigned char> b;
    for(int i=0;i<1024;i++)b.insert(b.end(),{(unsigned char)(128+speed),128,(unsigned char)(i%32<bank?128:0),0});
    glActiveTexture(GL_TEXTURE1);glTexSubImage2D(GL_TEXTURE_2D,0,0,0,32,32,GL_RGBA,GL_UNSIGNED_BYTE,b.data());
    glActiveTexture(GL_TEXTURE0);
    glUniform4f(u("hits[0]"),hits==2?.5:-.5,0,.18,.014);
    glUniform4f(u("hits[1]"),.5,0,.18,.014);
    for(int t=0;t<36;t++){
      glBindTexture(GL_TEXTURE_2D,tex[t%2]);
      glFramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,tex[1-t%2],0);
      assert(glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
      glUniform1i(u("count"),t?0:hits==3?2:hits?1:0);
      glUniform2f(u("shift"),t?(t==35?shift:0):128,0);
      glUniform2f(u("shower"),rain,t);
      glDrawArrays(GL_TRIANGLES,0,3);
    }
    vector<float> rgba(128*128*4),h;
    glReadPixels(0,0,128,128,GL_RGBA,GL_FLOAT,rgba.data());assert(glGetError()==0);
    for(int i=0;i<128*128;i++){float v=rgba[i*4];assert(isfinite(v));h.push_back(v);}
    return h;
  };
  auto a=run(1),b=run(2),both=run(3),wall=run(1,16),flow=run(1,32,64),slide=run(1,32,0,7);
  double sum=0,error=0,reflected=0,drift=0,power=0;
  for(int i=0;i<a.size();i++){
    int x=i%128;
    sum+=abs(both[i]);error+=abs(a[i]+b[i]-both[i]);
    if(x>=64)assert(wall[i]==0);else reflected+=abs(wall[i]-a[i]);
    if(x>=121)assert(slide[i]==0);else if(x>12&&x<100)assert(abs(slide[i]-a[i+7])<.00002);
    drift+=flow[i]*flow[i]*(x-55.5);power+=flow[i]*flow[i];
  }
  cout<<"height sum "<<sum<<", superposition error "<<error/sum<<", reflected "<<reflected<<", downstream cells "<<drift/power<<endl;
  assert(sum>.01&&error<.045*sum&&reflected>.03*sum&&drift/power>3);
  auto rain=run(0,32,0,0,.65);
  assert(rain==run(0,32,0,0,.65)&&rain!=run(0));
  // The test texture also encodes an overhead roof above these hits.
  glUniform2f(u("roofCenter"),0,0);
  assert(run(0,32,0,0,.65)==run(0));
  glUniform2f(u("roofCenter"),40,40);
  if(argc==2){
    // Same 4 m square, real RG16F heights. False colour of the two
    // slopes used for reflections. Top: two hits. Bottom: drizzle.
    glUniform4f(u("grid"),-8,-8,.125,128);
    glUniform3f(u("bedArea"),-8,-8,16);
    auto coarse=run(3),drizzle=run(0,32,0,0,.65);
    ofstream pic(argv[1]);pic<<"P6\n768 768\n255\n";
    for(int j=0;j<768;j++)for(int i=0;i<768;i++){
      bool fine=i<384; auto &field=j<384?(fine?both:coarse):(fine?rain:drizzle);
      float cell=fine?.0625:.125;
      float x=63.5+((i%384)-192)/(96*cell),y=63.5+((j%384)-192)/(96*cell);
      auto h=[&](int dx,int dy){
        int k=int(y)*128+int(x)+dx+dy*128;float u=x-int(x),v=y-int(y);
        return ((1-u)*field[k]+u*field[k+1])*(1-v)+((1-u)*field[k+128]+u*field[k+129])*v;
      };
      auto ink=[&](float v){pic.put(clamp(int(128+v*6400/cell),0,255));};
      float dx=h(-1,0)-h(1,0),dy=h(0,-1)-h(0,1);ink(dy);ink(dx+dy);ink(dx);
    }
  }
}
CPP
if [ -n "${1:-}" ]; then
  "$tmp/check" "$tmp/map.ppm" < "$tmp/frag"
  convert "$tmp/map.ppm" "$1"
fi
node --import tsx --input-type=module - "$tmp" <<'JS'
import {writeFileSync} from "node:fs";
import * as T from "three";
globalThis.__waterMirror=true;
globalThis.__waterRipples=true;
const {Water}=await import("./sites/forge/src/water.ts");
const {Wind}=await import("./sites/forge/src/wind.ts");
const mat=new Water(new T.Group(),new Wind()).base;
const common=`#version 300 es
precision highp float;
precision highp int;
#define texture2D texture
#define STREAM_RECIPE 1
#define OWN 1
#define SEA 1
uniform vec3 cameraPosition;
`;
writeFileSync(process.argv[2]+"/v",common+`
#define varying out
#define attribute in
in vec3 position;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
`+mat.vertexShader);
writeFileSync(process.argv[2]+"/f",common+`
#define varying in
#define gl_FragColor result
out vec4 result;
vec4 linearToOutputTexel(vec4 c){return c;}
`+mat.fragmentShader.replace(/#include <[^>]+>/g,""));
JS
"$tmp/check" "$tmp/v" "$tmp/f" < "$tmp/frag"
