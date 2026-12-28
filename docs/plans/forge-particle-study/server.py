import sys,os,json,base64,re
from cffi import FFI
ffi=FFI()
ffi.cdef("""
typedef struct _XDisplay Display; typedef struct __GLXFBConfigRec *GLXFBConfig; typedef struct __GLXcontextRec *GLXContext;
Display* XOpenDisplay(const char*);
""")
X=ffi.dlopen("libX11.so.6")
g=FFI(); g.cdef("""
typedef struct _XDisplay Display; typedef struct __GLXFBConfigRec *GLXFBConfig; typedef struct __GLXcontextRec *GLXContext;
GLXFBConfig* glXChooseFBConfig(Display*,int,const int*,int*);
unsigned long glXCreatePbuffer(Display*,GLXFBConfig,const int*);
int glXMakeContextCurrent(Display*,unsigned long,unsigned long,GLXContext);
void* glXGetProcAddressARB(const unsigned char*);
""")
GL=g.dlopen("libGL.so.1")
dpy=g.cast("Display*",int(ffi.cast("uintptr_t",X.XOpenDisplay(ffi.NULL))))
W,H=int(sys.argv[3]),int(sys.argv[4])
n=g.new("int*")
att=g.new("int[]",[0x8010,4,0x8011,1,8,8,9,8,10,8,11,8,12,24,13,8,5,1,0])
cfg=GL.glXChooseFBConfig(dpy,0,att,n)
assert n[0]>0,"no fbconfig"
c=cfg[0]
pb=GL.glXCreatePbuffer(dpy,c,g.new("int[]",[0x8041,W,0x8040,H,0]))
def proc(name,sig):
    p=GL.glXGetProcAddressARB(name.encode()); assert p!=g.NULL,name
    return g.cast(sig,p)
mk=proc("glXCreateContextAttribsARB","GLXContext(*)(Display*,GLXFBConfig,GLXContext,int,const int*)")
ctx=mk(dpy,c,g.NULL,1,g.new("int[]",[0x2091,3,0x2092,0,0x9126,4,0]))
assert ctx!=g.NULL
assert GL.glXMakeContextCurrent(dpy,pb,pb,ctx)
sigs=json.load(open(os.path.join(os.path.dirname(__file__),"sigs.json")))
fn={}
def F(name):
    if name not in fn:
        fn[name]=proc("gl"+name[0].upper()+name[1:],sigs[name]) 
    return fn[name]
i1=lambda:g.new("int[64]")
def buf(b): return g.NULL if b is None else g.from_buffer(b)
keep=[]
special={}
def sp(f): special[f.__name__]=f; return f
P=lambda n,s:proc("gl"+n,s)
gets=P("GetString","const char*(*)(unsigned)")
print("GL:",g.string(gets(0x1F01)).decode(),g.string(gets(0x1F02)).decode(),file=sys.stderr)
@sp
def gen(kind):
    v=g.new("unsigned*"); P("Gen"+kind,"void(*)(int,unsigned*)")(1,v); return v[0]
@sp
def delete(kind,i):
    v=g.new("unsigned*",i); P("Delete"+kind,"void(*)(int,const unsigned*)")(1,v)
@sp
def shaderSource(s,src):
    b=g.new("char[]",src.encode()); P("ShaderSource","void(*)(unsigned,int,const char**,const int*)")(s,1,g.new("char*[]",[b]),g.NULL)
@sp
def param(name,o,p):
    v=i1(); P(name,"void(*)(unsigned,unsigned,int*)")(o,p,v); return v[0]
@sp
def log(name,o):
    b=g.new("char[65536]"); P(name,"void(*)(unsigned,int,int*,char*)")(o,65535,g.NULL,b); return g.string(b).decode(errors="replace")
@sp
def active(name,o,i):
    b=g.new("char[512]"); s=i1(); t=g.new("unsigned*"); P(name,"void(*)(unsigned,unsigned,int,int*,int*,unsigned*,char*)")(o,i,511,g.NULL,s,t,b)
    return [g.string(b).decode(),s[0],t[0]]
@sp
def location(name,o,s): return P(name,"int(*)(unsigned,const char*)")(o,s.encode())
@sp
def blockIndex(o,s): return P("GetUniformBlockIndex","unsigned(*)(unsigned,const char*)")(o,s.encode())
@sp
def getint(p,k):
    v=i1(); P("GetIntegerv","void(*)(unsigned,int*)")(p,v); return [v[i] for i in range(k)]
@sp
def getstr(p):
    v=gets(p); return g.string(v).decode() if v!=g.NULL else ""
@sp
def bufferData(t,size,data,u): P("BufferData","void(*)(unsigned,intptr_t,const void*,unsigned)")(t,size,buf(data),u)
@sp
def bufferSubData(t,o,data): P("BufferSubData","void(*)(unsigned,intptr_t,intptr_t,const void*)")(t,o,len(data),buf(data))
@sp
def texImage2D(t,l,i,w,h,b,f,ty,d): P("TexImage2D","void(*)(unsigned,int,int,int,int,int,unsigned,unsigned,const void*)")(t,l,i,w,h,b,f,ty,buf(d))
@sp
def texSubImage2D(t,l,x,y,w,h,f,ty,d): P("TexSubImage2D","void(*)(unsigned,int,int,int,int,int,unsigned,unsigned,const void*)")(t,l,x,y,w,h,f,ty,buf(d))
@sp
def texImage3D(t,l,i,w,h,dd,b,f,ty,d): P("TexImage3D","void(*)(unsigned,int,int,int,int,int,int,unsigned,unsigned,const void*)")(t,l,i,w,h,dd,b,f,ty,buf(d))
@sp
def texSubImage3D(t,l,x,y,z,w,h,dd,f,ty,d): P("TexSubImage3D","void(*)(unsigned,int,int,int,int,int,int,int,unsigned,unsigned,const void*)")(t,l,x,y,z,w,h,dd,f,ty,buf(d))
@sp
def uniformv(name,loc,count,data):
    ty="float" if "f" in name[-3:] else ("unsigned" if "u" in name[-3:] else "int")
    P(name,"void(*)(int,int,const %s*)"%ty)(loc,count,g.cast("const %s*"%ty,buf(data)))
@sp
def uniformm(name,loc,count,tr,data): P(name,"void(*)(int,int,unsigned char,const float*)")(loc,count,tr,g.cast("const float*",buf(data)))
@sp
def pointer(i,s,t,n,st,o): P("VertexAttribPointer","void(*)(unsigned,int,unsigned,unsigned char,int,const void*)")(i,s,t,n,st,g.cast("void*",o))
@sp
def ipointer(i,s,t,st,o): P("VertexAttribIPointer","void(*)(unsigned,int,unsigned,int,const void*)")(i,s,t,st,g.cast("void*",o))
@sp
def drawElements(m,c,t,o): P("DrawElements","void(*)(unsigned,int,unsigned,const void*)")(m,c,t,g.cast("void*",o))
@sp
def drawElementsInstanced(m,c,t,o,n): P("DrawElementsInstanced","void(*)(unsigned,int,unsigned,const void*,int)")(m,c,t,g.cast("void*",o),n)
@sp
def drawBuffers(l): P("DrawBuffers","void(*)(int,const unsigned*)")(len(l),g.new("unsigned[]",l))
@sp
def readPixels(x,y,w,h,f,t,size):
    b=g.new("unsigned char[]",size); P("ReadPixels","void(*)(int,int,int,int,unsigned,unsigned,void*)")(x,y,w,h,f,t,b); return bytes(g.buffer(b))
@sp
def bindAttribLocation(o,i,n): P("BindAttribLocation","void(*)(unsigned,unsigned,const char*)")(o,i,n.encode())
sigs.update({"pixelStorei":"void(*)(unsigned,int)","createShader":"unsigned(*)(unsigned)","createProgram":"unsigned(*)()","clearDepthf":"void(*)(float)","depthRangef":"void(*)(float,float)"})
inp=open(sys.argv[1],"rb",buffering=1<<20); out=open(sys.argv[2],"wb",buffering=0)
err=P("GetError","unsigned(*)()")
while True:
    line=inp.readline()
    if not line: break
    name,args,sizes,want=json.loads(line)
    blobs=[inp.read(s) for s in sizes]
    args=[blobs[a["b"]] if isinstance(a,dict) else a for a in args]
    r=None
    try:
        if name=="sync": r=1
        elif name in special: r=special[name](*args)
        else: r=F(name)(*args)
        e=err()
        if e: print("GLERR",hex(e),name,str(args)[:200],file=sys.stderr)
    except Exception as x: print("FAIL",name,str(args)[:200],repr(x),file=sys.stderr); 
    if want:
        if isinstance(r,bytes): out.write(json.dumps({"n":len(r)}).encode()+b"\n"); out.write(r)
        else: out.write(json.dumps({"r":r}).encode()+b"\n")
