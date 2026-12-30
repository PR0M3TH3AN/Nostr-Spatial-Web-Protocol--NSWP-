// Optional surfaceless GLES probe. Build instructions are in STARS-1.md.
// stdin: byte counts, fragment shader, raw texels, then camera bases.
// One row of patches per sky location. Derivatives stay inside a patch.
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl3.h>
#include <stdio.h>
#include <stdlib.h>
#define REQUIRE(ok) do { if (!(ok)) { fprintf(stderr,"Probe failed on line %d, GL %x\n",__LINE__,glGetError());exit(2); } } while(0)
static GLuint compile(GLenum kind, const char *s) {
  GLuint sh=glCreateShader(kind);
  glShaderSource(sh,1,&s,NULL);
  glCompileShader(sh);
  GLint ok;
  glGetShaderiv(sh,GL_COMPILE_STATUS,&ok);
  if(!ok){char msg[4096];glGetShaderInfoLog(sh,sizeof msg,NULL,msg);fprintf(stderr,"%s\n",msg);}
  REQUIRE(ok);
  return sh;
}
int main(int argc,char **argv) {
  int phase=argc>1?atoi(argv[1]):0;
  EGLDisplay display=eglGetPlatformDisplay(EGL_PLATFORM_SURFACELESS_MESA,EGL_DEFAULT_DISPLAY,NULL);
  REQUIRE(eglInitialize(display,NULL,NULL));
  EGLint attrs[]={EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_NONE};
  EGLint count,ctx[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
  EGLConfig config;
  REQUIRE(eglChooseConfig(display,attrs,&config,1,&count)&&count);
  EGLContext context=eglCreateContext(display,config,EGL_NO_CONTEXT,ctx);
  REQUIRE(eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,context));
  int n,side,cube,rows,width,height;
  REQUIRE(scanf("%d %d %d %d %d %d",&n,&side,&cube,&rows,&width,&height)==6 && getchar()=='\n');
  char *source=calloc(n+1,1);
  REQUIRE(fread(source,1,n,stdin)==n);
  GLuint p=glCreateProgram();
  glAttachShader(p,compile(GL_VERTEX_SHADER,"#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}"));
  glAttachShader(p,compile(GL_FRAGMENT_SHADER,source));
  glLinkProgram(p);
  GLint ok;glGetProgramiv(p,GL_LINK_STATUS,&ok);
  REQUIRE(ok);
  glUseProgram(p);
  GLuint fb,out,atlas;
  glGenFramebuffers(1,&fb);glBindFramebuffer(GL_FRAMEBUFFER,fb);
  glGenTextures(1,&out);glBindTexture(GL_TEXTURE_2D,out);
  glTexStorage2D(GL_TEXTURE_2D,1,GL_RGBA32F,width,height);
  glFramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,out,0);
  REQUIRE(glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
  glBindTexture(GL_TEXTURE_2D,0);
  GLenum type=cube?GL_TEXTURE_CUBE_MAP:GL_TEXTURE_2D;
  glGenTextures(1,&atlas);glBindTexture(type,atlas);
  glTexParameteri(type,GL_TEXTURE_MIN_FILTER,cube?GL_NEAREST:GL_LINEAR_MIPMAP_LINEAR);
  glTexParameteri(type,GL_TEXTURE_MAG_FILTER,cube?GL_NEAREST:GL_LINEAR);
  glTexParameteri(type,GL_TEXTURE_WRAP_S,GL_CLAMP_TO_EDGE);
  glTexParameteri(type,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
  int bytes=side*side*(cube?8:1);
  void *data=malloc(bytes);
  for(int i=0;i<(cube?6:1);i++){
    REQUIRE(fread(data,1,bytes,stdin)==bytes);
    glTexImage2D(cube?GL_TEXTURE_CUBE_MAP_POSITIVE_X+i:type,0,cube?GL_RGBA16F:GL_R8,
      side,side,0,cube?GL_RGBA:GL_RED,cube?GL_HALF_FLOAT:GL_UNSIGNED_BYTE,data);
  }
  if(!cube)glGenerateMipmap(type);
  glUniform1i(glGetUniformLocation(p,"starAtlas"),0);
  glUniform1i(glGetUniformLocation(p,"globeMap"),1);
  glUniform1i(glGetUniformLocation(p,"skyNoise"),1);
  glUniform1f(glGetUniformLocation(p,"starPower"),argc>2?atof(argv[2]):1.47f);
  glUniform1i(glGetUniformLocation(p,"airless"),!phase);
  glUniform1f(glGetUniformLocation(p,"bodyRadius"),phase?.05f:0.f);
  glUniform3f(glGetUniformLocation(p,"phaseLight"),0,0,phase);
  glUniform1f(glGetUniformLocation(p,"glare"),1.f);
  glViewport(0,0,width,height);
  float *pixels=malloc(16*width*height);
  for(int row=0;row<rows;row++){
    float basis[9];
    REQUIRE(fread(basis,4,9,stdin)==9);
    glUniformMatrix3fv(glGetUniformLocation(p,"basis"),1,GL_FALSE,basis);
    if(phase){
      glUniform3fv(glGetUniformLocation(p,"poleAxis"),1,basis+6);
      glUniform3f(glGetUniformLocation(p,"northAxis"),1,0,0);
      glUniform3f(glGetUniformLocation(p,"eastAxis"),0,0,1);
    }
    glDrawArrays(GL_TRIANGLES,0,3);
    glReadPixels(0,0,width,height,GL_RGBA,GL_FLOAT,pixels);
    REQUIRE(glGetError()==GL_NO_ERROR);
    REQUIRE(fwrite(pixels,16,width*height,stdout)==(size_t)(width*height));
  }
  return 0;
}
