"""Geometry-only reference for speed-guard-count.mjs. Local Mesa, no browser."""
import ctypes as c
import os
import struct
import sys
from PIL import Image

os.environ["LP_NUM_THREADS"]="1"
gl=c.CDLL("libOSMesa.so.8")
gl.OSMesaCreateContextExt.restype=c.c_void_p
ctx=c.c_void_p(gl.OSMesaCreateContextExt(0x1908,24,0,0,None))
width,height=1680,1760
pixels=c.create_string_buffer(4*width*height)
assert gl.OSMesaMakeCurrent(ctx,pixels,0x1401,width,height)
gl.glEnable(0x0B71) # depth test
gl.glEnableClientState(0x8074) # positions
gl.glEnableClientState(0x8076) # colors
gl.glClearColor(*map(c.c_float,[.09,.11,.14,1]))
def data(n):
    return c.create_string_buffer(sys.stdin.buffer.read(n),n)
def number():
    return struct.unpack("<I",sys.stdin.buffer.read(4))[0]
for target in sys.argv[1:]:
    gl.glClear(0x4100)
    for _ in range(number()):
        gl.glLoadMatrixf(data(64))
        n=number()
        points=data(n*12)
        colors=data(n*3)
        gl.glVertexPointer(3,0x1406,0,points)
        gl.glColorPointer(3,0x1401,0,colors)
        count=number()
        gl.glDrawElements(4,count,0x1405,data(count*4))
    gl.glFinish()
    assert gl.glGetError()==0
    frame=Image.frombytes("RGBA",(width,height),pixels.raw,"raw","RGBA",0,-1)
    frame.save(target)
gl.OSMesaDestroyContext(ctx)
