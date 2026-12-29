#!/bin/sh
# Through scripts/heavy.sh, one software GL thread. Optional slope-lit sample PNG.
set -eu
ulimit -c 0
tmp=$(mktemp -d)
trap 'rm -f "$tmp/test" "$tmp/frag" "$tmp/grain" "$tmp/bed.ppm" && rmdir "$tmp"' EXIT
export LP_NUM_THREADS=1 EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1 MAGICK_THREAD_LIMIT=1
node --import tsx --input-type=module - "$tmp" <<'JS'
import {writeFileSync} from "node:fs";
import * as T from "three";
globalThis.__bedLight=true;
globalThis.__waterRipples=true;
const {Water}=await import("./sites/forge/src/water.ts");
const {Wind}=await import("./sites/forge/src/wind.ts");
const m=new Water(new T.Group(),new Wind()).base;
writeFileSync(process.argv[2]+"/grain",m.uniforms.grain.value.image.data);
writeFileSync(process.argv[2]+"/frag",`#version 300 es
precision highp float;
precision highp int;
#define texture2D texture
#define varying
#define gl_FragColor result
out vec4 result;
uniform vec4 fixture;
vec4 linearToOutputTexel(vec4 c){return c;}
`+m.fragmentShader.replace(/#include <[^>]+>/g,"").replace("void main(){",`void main(){
  p=vec3((gl_FragCoord.x-192.)/96.,0.,(gl_FragCoord.y-192.)/96.);
  eye=vec3(fixture.w,1.,0.);bank=fixture.x;lift=across=landing=0.;
  pattern=vec2(1.,0.);flow=vec4(fixture.y,0.,0.,fixture.z);
`));
JS
c++ -x c++ - -o "$tmp/test" -lEGL -lGLESv2 <<'CPP'
#include <EGL/egl.h>
#include <GLES3/gl3.h>
#include <iostream>
#include <fstream>
#include <vector>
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
  const int n=384;
  auto d=eglGetDisplay(EGL_DEFAULT_DISPLAY);
  EGLint opts[]={EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_BLUE_SIZE,8,EGL_NONE};
  EGLConfig cfg; EGLint count;
  assert(eglInitialize(d,nullptr,nullptr)&&eglChooseConfig(d,opts,&cfg,1,&count)&&count);
  EGLint rect[]={EGL_WIDTH,n,EGL_HEIGHT,n,EGL_NONE},version[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
  auto fb=eglCreatePbufferSurface(d,cfg,rect);auto ctx=eglCreateContext(d,cfg,EGL_NO_CONTEXT,version);
  assert(eglMakeCurrent(d,fb,fb,ctx));
  string fs((istreambuf_iterator<char>(cin)),{});
  GLuint pr=glCreateProgram();
  glAttachShader(pr,compile(GL_VERTEX_SHADER,"#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}"));
  glAttachShader(pr,compile(GL_FRAGMENT_SHADER,fs.c_str()));glLinkProgram(pr);
  GLint ok;glGetProgramiv(pr,GL_LINK_STATUS,&ok);assert(ok);
  glUseProgram(pr);
  auto u=[&](const char* name){return glGetUniformLocation(pr,name);};
  assert(u("bedSun")>=0);
  GLuint tex[3];glGenTextures(3,tex);
  ifstream grain(argv[1]);string bytes((istreambuf_iterator<char>(grain)),{});
  assert(bytes.size()==128*128*4);
  for(int i=0;i<3;i++){
    glActiveTexture(GL_TEXTURE0+i);glBindTexture(GL_TEXTURE_2D,tex[i]);
    glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,i?GL_LINEAR:GL_LINEAR_MIPMAP_LINEAR);
    glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MAG_FILTER,GL_LINEAR);
    if(i==0){glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,128,128,0,GL_RGBA,GL_UNSIGNED_BYTE,bytes.data());glGenerateMipmap(GL_TEXTURE_2D);}
    if(i==1){
      vector<float> h;
      for(int j=0;j<128*128;j++){
        float r=hypot(j%128-63.5,j/128-63.5);
        h.push_back(.012*exp(-pow(r-16,2)*.45));
      }
      glTexImage2D(GL_TEXTURE_2D,0,GL_R16F,128,128,0,GL_RED,GL_FLOAT,h.data());
    }
  }
  glUniform1i(u("rippleMap"),1);glUniform1i(u("shoreMap"),2);
  glUniform1f(u("waterSpan"),64);glUniform4f(u("sunlight"),0,1,0,1);
  glUniform3f(u("waterColor"),.05,.14,.16);glUniform3f(u("depthColor"),.06,.13,.15);
  glUniform3f(u("ambientTint"),1,1,1);glUniform4f(u("surface"),.1,.1,0,0);
  using Image=vector<int>;
  auto render=[&](float depth=1,float time=0,float distance=2,float speed=1,float rings=0,float bank=0,float cover=0,float cascade=0,float clarity=.89,float river=0,float foam=0,float ledge=0){
    unsigned char shore[]={(unsigned char)round((depth+.25)*255/8),255,0,0};
    glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,1,1,0,GL_RGBA,GL_UNSIGNED_BYTE,shore);
    // Water at 1 m depth above the center. The projected point
    // 2 m to the left is across a 3 m step on this synthetic bed.
    if(ledge){
      vector<unsigned char> row(256*4,255);
      for(int i=0;i<256;i++)row[i*4]=(i<124?136:40);
      glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,256,1,0,GL_RGBA,GL_UNSIGNED_BYTE,row.data());
    }
    glUniform1f(u("clockS"),time);glUniform4f(u("basin"),.05,5,speed,.1);glUniform4f(u("stream"),.1,5,speed,.1);
    glUniform3f(u("optics"),clarity,0,1);
    glUniform2f(u("froth"),foam,foam);
    glUniform4f(u("fixture"),bank,river,cascade,ledge);
    glUniform4f(u("rippleArea"),0,0,rings,.0625);
    glUniform3f(u("bedEye"),0,distance,0);
    glUniform4f(u("bedShade"),1,1,1,1);
    float box[16]={-cover,-cover,cover,cover,1,1,-1,-1,1,1,-1,-1,1,1,-1,-1};
    if(!cover){box[0]=box[1]=1;box[2]=box[3]=-1;}
    glUniformMatrix4fv(u("bedCover"),1,GL_FALSE,box);
    Image image(n*n);
    for(int on=0;on<=1;on++){
      glUniform4f(u("bedSun"),0,1,0,on);
      glDrawArrays(GL_TRIANGLES,0,3);
      vector<unsigned char> rgba(n*n*4);
      glReadPixels(0,0,n,n,GL_RGBA,GL_UNSIGNED_BYTE,rgba.data());assert(glGetError()==0);
      for(int j=0;j<n*n;j++)image[j]+=(on?1:-1)*rgba[j*4+1];
    }
    return image;
  };
  auto sum=[](const Image& image){double n=0;for(int v:image)n+=abs(v);return n/image.size();};
  auto diff=[&](Image a,const Image& b){for(int j=0;j<n*n;j++)a[j]-=b[j];return sum(a);};
  auto full=render(),late=render(1,1),stir=render(1,0,2,1,8),deep=render(4);
  cout<<"mean green gain "<<sum(full)<<", 4 m "<<sum(deep)<<", motion "<<diff(full,late)<<", ring "<<diff(full,stir)<<endl;
  assert(sum(full)>1&&sum(deep)<sum(full)&&sum(deep)>0&&sum(render(6.1))==0);
  assert(diff(full,late)>.4&&diff(full,stir)>.03);
  assert(render(1,0,2,0)==render(1,1,2,0));
  assert(render(1,.5,2,1,0,0,0,0,.89,1)==render(1,1,2,.5,0,0,0,0,.89,1));
  // At one second the other half of the two staggered phases is
  // centered on exactly the same UV. At halfway they are in motion.
  assert(render(1,0,2,1,0,0,0,0,.89,1)==render(1,1,2,1,0,0,0,0,.89,1));
  assert(render(1,0,2,1,0,0,0,0,.89,1)!=render(1,.5,2,1,0,0,0,0,.89,1));
  assert(sum(render(1,0,15))==0&&sum(render(1,0,2,1,0,.9))==0);
  assert(sum(render(1,0,2,1,0,0,8))==0&&sum(render(1,0,2,1,0,0,0,1))==0);
  assert(sum(render(1,0,2,1,0,0,0,0,.1))==0);
  assert(sum(render(1,0,2,1,0,0,0,0,.89,0,1))<sum(full));
  auto ledge=render(1,0,2,1,0,0,0,0,.89,0,0,2);
  for(int j=0;j<n;j++)for(int i=170;i<215;i++)assert(ledge[j*n+i]==0);
  ofstream pic(argv[2]);pic<<"P6\n768 384\n255\n";
  for(int j=0;j<n;j++)for(auto m:{&full,&stir})for(int i=0;i<n;i++){
    int v=(*m)[j*n+i];pic.put(min(255,20+v));pic.put(min(255,55+v));pic.put(min(255,61+v));
  }
}
CPP
"$tmp/test" "$tmp/grain" "$tmp/bed.ppm" < "$tmp/frag"
if [ -n "${1:-}" ]; then convert "$tmp/bed.ppm" "$1"; fi
