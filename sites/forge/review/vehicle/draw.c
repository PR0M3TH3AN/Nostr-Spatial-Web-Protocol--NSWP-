// Single-threaded EGL review of the same indexed buffers and ES 3 programs.
#include <stdio.h>
#include <stdlib.h>
#include <EGL/egl.h>
#include <GLES3/gl3.h>
void readall(void *p,size_t n){if(fread(p,1,n,stdin)!=n)exit(2);}
int num(){int i;readall(&i,4);return i;}
void *block(){int n=num();void *p=calloc(n+1,1);readall(p,n);return p;}
int main(){
 EGLDisplay d=eglGetDisplay(EGL_DEFAULT_DISPLAY);EGLint count;EGLConfig cfg;
 if(!eglInitialize(d,0,0))return 3;
 EGLint attr[]={EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES3_BIT,EGL_DEPTH_SIZE,24,EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_BLUE_SIZE,8,EGL_NONE};
 eglChooseConfig(d,attr,&cfg,1,&count);
 int w=num(),h=num();
 EGLint size[]={EGL_WIDTH,w,EGL_HEIGHT,h,EGL_NONE},version[]={EGL_CONTEXT_CLIENT_VERSION,3,EGL_NONE};
 EGLSurface surf=eglCreatePbufferSurface(d,cfg,size);
 EGLContext ctx=eglCreateContext(d,cfg,EGL_NO_CONTEXT,version);
 if(!eglMakeCurrent(d,surf,surf,ctx))return 4;
 GLuint p=glCreateProgram();char log[4096];GLint ok;
 for(int i=0;i<2;i++){
   const char *code=block(); GLuint s=glCreateShader(i?GL_FRAGMENT_SHADER:GL_VERTEX_SHADER);
   glShaderSource(s,1,&code,0);glCompileShader(s);glGetShaderiv(s,GL_COMPILE_STATUS,&ok);
   if(!ok){glGetShaderInfoLog(s,sizeof log,0,log);fprintf(stderr,"%s\n",log);return 5;}
   glAttachShader(p,s);
 }
 glLinkProgram(p);glGetProgramiv(p,GL_LINK_STATUS,&ok);
 if(!ok){glGetProgramInfoLog(p,sizeof log,0,log);fprintf(stderr,"%s\n",log);return 6;}
 glUseProgram(p);
 #define UN(name) glGetUniformLocation(p,#name)
 glUniform1i(UN(roomCube),4);glUniform1i(UN(roomPrior),5);
 glUniform1i(UN(baseSheet),0);glUniform1i(UN(detailSheet),1);glUniform1i(UN(finishSheet),2);
 glUniform1f(UN(thickness),.007f);glUniform1i(UN(mode),num());glUniform1i(UN(hour),num());
 glUniformMatrix4fv(UN(viewMatrix),1,0,block());glUniformMatrix4fv(UN(projectionMatrix),1,0,block());
 glUniformMatrix4fv(UN(modelMatrix),1,0,block());glUniform3fv(UN(cameraPosition),1,block());
 glClearColor(.66,.72,.77,1);glClear(GL_COLOR_BUFFER_BIT|GL_DEPTH_BUFFER_BIT);
 glEnable(GL_DEPTH_TEST);glBlendFunc(GL_SRC_ALPHA,GL_ONE_MINUS_SRC_ALPHA);
 int m=num();while(m--){
   int stage=num();glUniform1i(UN(stage),stage);
   if(stage==1)glEnable(GL_BLEND);
   int size=num();
   for(int i=0;i<3&&size;i++){
     GLuint t;glGenTextures(1,&t);glActiveTexture(GL_TEXTURE0+i);glBindTexture(GL_TEXTURE_2D,t);
     glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA,size,size,0,GL_RGBA,GL_UNSIGNED_BYTE,block());
     glGenerateMipmap(GL_TEXTURE_2D);
   }
   for(int i=0;i<4;i++){
     GLuint b;glGenBuffers(1,&b);GLenum target=i==3?GL_ELEMENT_ARRAY_BUFFER:GL_ARRAY_BUFFER;
     glBindBuffer(target,b);int n=num();void *data=malloc(n);readall(data,n);
     glBufferData(target,n,data,GL_STATIC_DRAW);
     if(i<3){glVertexAttribPointer(i,i==2?2:3,GL_FLOAT,0,0,0);glEnableVertexAttribArray(i);}
     else glDrawElements(GL_TRIANGLES,n/4,GL_UNSIGNED_INT,0);
   }
   if(glGetError())return 7;
 }
 void *pixels=malloc(w*h*4);glReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,pixels);
 fwrite(pixels,4,w*h,stdout);
}
