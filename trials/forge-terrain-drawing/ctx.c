#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <stdio.h>
#include <stdlib.h>
typedef void*GLXContext;typedef void*GLXFBConfig;typedef XID GLXPbuffer;
extern GLXFBConfig*glXChooseFBConfig(Display*,int,const int*,int*);
extern GLXPbuffer glXCreatePbuffer(Display*,GLXFBConfig,const int*);
extern int glXMakeContextCurrent(Display*,XID,XID,GLXContext);
extern void*glXGetProcAddressARB(const unsigned char*);
typedef GLXContext(*Mk)(Display*,GLXFBConfig,GLXContext,int,const int*);
int init_gl(int w,int h){
  Display*d=XOpenDisplay(0); if(!d)return 1;
  int a[]={0x8010,4,0x8011,1,8,8,9,8,10,8,11,8,12,24,13,8,5,1,0};
  int n=0;GLXFBConfig*c=glXChooseFBConfig(d,DefaultScreen(d),a,&n); if(!n)return 2;
  int p[]={0x8041,w,0x8040,h,0};GLXPbuffer b=glXCreatePbuffer(d,c[0],p);
  Mk mk=(Mk)glXGetProcAddressARB((const unsigned char*)"glXCreateContextAttribsARB");
  int k[]={0x2091,3,0x2092,2,0x9126,4,0};
  GLXContext x=mk(d,c[0],0,1,k); if(!x)return 3;
  return glXMakeContextCurrent(d,b,b,x)?0:4;
}
void*proc(const char*n){return glXGetProcAddressARB((const unsigned char*)n);}
