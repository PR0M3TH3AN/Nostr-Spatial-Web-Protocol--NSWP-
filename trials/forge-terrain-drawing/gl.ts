// A WebGL2 stand-in over Mesa's OpenGL ES 3.2 (llvmpipe), enough for three.js. For pictures and shader checks only.
import { dlopen, linkSymbols, ptr, toArrayBuffer, CString } from "bun:ffi";
const lib = dlopen(import.meta.dir + "/ctx.so", { init_gl: { args: ["i32", "i32"], returns: "i32" }, proc: { args: ["cstring"], returns: "ptr" } });
const cs = (s: string) => Buffer.from(s + "\0", "utf8");
type Sig = [string, string?];
const T: Record<string, string> = { i: "i32", f: "f32", p: "ptr", u: "u32", l: "i64" };
const defs: Record<string, Sig> = {};
const D = (list: string) => { for (const line of list.trim().split(/\s+/)) { const [n, a, r] = line.split(":"); defs[n!] = [a ?? "", r || undefined]; } };
D(`ActiveTexture:i AttachShader:ii BindAttribLocation:iip BindBuffer:ii BindFramebuffer:ii BindRenderbuffer:ii BindTexture:ii BlendColor:ffff BlendEquation:i BlendEquationSeparate:ii
BlendFunc:ii BlendFuncSeparate:iiii BufferData:ilpi BufferSubData:illp CheckFramebufferStatus:i:i Clear:i ClearColor:ffff ClearDepthf:f ClearStencil:i ColorMask:iiii CompileShader:i
CreateProgram::i CreateShader:i:i CullFace:i DeleteProgram:i DeleteShader:i DepthFunc:i DepthMask:i DepthRangef:ff DetachShader:ii Disable:i DisableVertexAttribArray:i DrawArrays:iii DrawElements:iiip
Enable:i EnableVertexAttribArray:i Finish: Flush: FramebufferRenderbuffer:iiii FramebufferTexture2D:iiiii FrontFace:i GenerateMipmap:i GetAttribLocation:ip:i GetError::i
GetIntegerv:ip GetFloatv:ip GetProgramiv:iip GetProgramInfoLog:iipp GetShaderiv:iip GetShaderInfoLog:iipp GetUniformLocation:ip:i GetActiveUniform:iiipppp GetActiveAttrib:iiipppp LinkProgram:i
PixelStorei:ii PolygonOffset:ff ReadPixels:iiiiiip RenderbufferStorage:iiii Scissor:iiii ShaderSource:iipp StencilFunc:iii StencilFuncSeparate:iiii StencilMask:i StencilMaskSeparate:ii StencilOp:iii StencilOpSeparate:iiii
TexImage2D:iiiiiiiip TexParameterf:iif TexParameteri:iii TexSubImage2D:iiiiiiiip Uniform1f:if Uniform1fv:iip Uniform1i:ii Uniform1iv:iip Uniform2f:iff Uniform2fv:iip Uniform2i:iii Uniform2iv:iip Uniform3f:ifff Uniform3fv:iip Uniform3i:iiii Uniform3iv:iip
Uniform4f:iffff Uniform4fv:iip Uniform4i:iiiii Uniform4iv:iip UniformMatrix2fv:iiip UniformMatrix3fv:iiip UniformMatrix4fv:iiip UseProgram:i VertexAttrib4f:iffff VertexAttribPointer:iiiiip VertexAttribIPointer:iiiip VertexAttribDivisor:ii Viewport:iiii
BlitFramebuffer:iiiiiiiiii FramebufferTextureLayer:iiiii ReadBuffer:i RenderbufferStorageMultisample:iiiii TexStorage2D:iiiii TexStorage3D:iiiiii TexImage3D:iiiiiiiiip TexSubImage3D:iiiiiiiiiip DrawArraysInstanced:iiii DrawElementsInstanced:iiipi
BindVertexArray:i UniformBlockBinding:iii GetUniformBlockIndex:ip:i BindBufferBase:iii Uniform1ui:iu ClearBufferfv:iip DrawBuffers:ip InvalidateFramebuffer:iip GenBuffers:ip GenTextures:ip GenFramebuffers:ip GenRenderbuffers:ip GenVertexArrays:ip
DeleteBuffers:ip DeleteTextures:ip DeleteFramebuffers:ip DeleteRenderbuffers:ip DeleteVertexArrays:ip GetString:i:p GenQueries:ip BeginQuery:ii EndQuery:i GetQueryObjectuiv:iip`);
export function context(w: number, h: number) {
  const code = lib.symbols.init_gl(w, h); if (code) throw Error("no GL " + code);
  const table: any = {};
  for (const [n, [a, r]] of Object.entries(defs)) {
    const p = lib.symbols.proc(cs("gl" + n)); if (!p) throw Error("missing gl" + n);
    table[n] = { ptr: p, args: [...a].map((c) => T[c]), returns: r ? T[r] : "void" };
  }
  const g: any = linkSymbols(table).symbols;
  const gl: any = {};
  // Constants come from three's own table of WebGL numbers plus those listed here.
  const K: Record<string, number> = { DEPTH_BUFFER_BIT: 256, STENCIL_BUFFER_BIT: 1024, COLOR_BUFFER_BIT: 16384, POINTS: 0, LINES: 1, LINE_LOOP: 2, LINE_STRIP: 3, TRIANGLES: 4, TRIANGLE_STRIP: 5, TRIANGLE_FAN: 6, ZERO: 0, ONE: 1, SRC_COLOR: 768, ONE_MINUS_SRC_COLOR: 769, SRC_ALPHA: 770, ONE_MINUS_SRC_ALPHA: 771, DST_ALPHA: 772, ONE_MINUS_DST_ALPHA: 773, DST_COLOR: 774, ONE_MINUS_DST_COLOR: 775, SRC_ALPHA_SATURATE: 776, CONSTANT_COLOR: 32769, ONE_MINUS_CONSTANT_COLOR: 32770, CONSTANT_ALPHA: 32771, ONE_MINUS_CONSTANT_ALPHA: 32772, FUNC_ADD: 32774, FUNC_SUBTRACT: 32778, FUNC_REVERSE_SUBTRACT: 32779, MIN: 32775, MAX: 32776, ARRAY_BUFFER: 34962, ELEMENT_ARRAY_BUFFER: 34963, UNIFORM_BUFFER: 35345, STREAM_DRAW: 35040, STATIC_DRAW: 35044, DYNAMIC_DRAW: 35048, FRONT: 1028, BACK: 1029, FRONT_AND_BACK: 1032, CULL_FACE: 2884, BLEND: 3042, DITHER: 3024, STENCIL_TEST: 2960, DEPTH_TEST: 2929, SCISSOR_TEST: 3089, POLYGON_OFFSET_FILL: 32823, SAMPLE_ALPHA_TO_COVERAGE: 32926, NO_ERROR: 0, CW: 2304, CCW: 2305, MAX_TEXTURE_SIZE: 3379, MAX_VERTEX_ATTRIBS: 34921, MAX_VERTEX_UNIFORM_VECTORS: 36347, MAX_VARYING_VECTORS: 36348, MAX_COMBINED_TEXTURE_IMAGE_UNITS: 35661, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 35660, MAX_TEXTURE_IMAGE_UNITS: 34930, MAX_FRAGMENT_UNIFORM_VECTORS: 36349, MAX_CUBE_MAP_TEXTURE_SIZE: 34076, MAX_SAMPLES: 36183, SAMPLES: 32937, MAX_UNIFORM_BUFFER_BINDINGS: 35375, SHADER_TYPE: 35663, DELETE_STATUS: 35712, LINK_STATUS: 35714, VALIDATE_STATUS: 35715, ACTIVE_UNIFORMS: 35718, ACTIVE_ATTRIBUTES: 35721, COMPILE_STATUS: 35713, FRAGMENT_SHADER: 35632, VERTEX_SHADER: 35633, NEVER: 512, LESS: 513, EQUAL: 514, LEQUAL: 515, GREATER: 516, NOTEQUAL: 517, GEQUAL: 518, ALWAYS: 519, KEEP: 7680, REPLACE: 7681, INCR: 7682, DECR: 7683, INVERT: 5386, VENDOR: 7936, RENDERER: 7937, VERSION: 7938, SHADING_LANGUAGE_VERSION: 35724, NEAREST: 9728, LINEAR: 9729, NEAREST_MIPMAP_NEAREST: 9984, LINEAR_MIPMAP_NEAREST: 9985, NEAREST_MIPMAP_LINEAR: 9986, LINEAR_MIPMAP_LINEAR: 9987, TEXTURE_MAG_FILTER: 10240, TEXTURE_MIN_FILTER: 10241, TEXTURE_WRAP_S: 10242, TEXTURE_WRAP_T: 10243, TEXTURE_WRAP_R: 32882, TEXTURE_2D: 3553, TEXTURE_3D: 32879, TEXTURE_2D_ARRAY: 35866, TEXTURE_CUBE_MAP: 34067, TEXTURE_CUBE_MAP_POSITIVE_X: 34069, TEXTURE0: 33984, TEXTURE1: 33985, REPEAT: 10497, CLAMP_TO_EDGE: 33071, MIRRORED_REPEAT: 33648, FLOAT_VEC2: 35664, FLOAT_VEC3: 35665, FLOAT_VEC4: 35666, BYTE: 5120, UNSIGNED_BYTE: 5121, SHORT: 5122, UNSIGNED_SHORT: 5123, INT: 5124, UNSIGNED_INT: 5125, FLOAT: 5126, HALF_FLOAT: 5131, DEPTH_COMPONENT: 6402, ALPHA: 6406, RGB: 6407, RGBA: 6408, RED: 6403, RG: 33319, RED_INTEGER: 36244, RG_INTEGER: 33320, RGBA_INTEGER: 36249, R8: 33321, RG8: 33323, RGBA8: 32856, RGB8: 32849, SRGB8_ALPHA8: 35907, SRGB8: 35905, RGBA16F: 34842, RGBA32F: 34836, R16F: 33325, R32F: 33326, RG16F: 33327, RG32F: 33328, R8UI: 33330, RGBA8UI: 36220, RGB10_A2: 32857, R11F_G11F_B10F: 35898, DEPTH_STENCIL: 34041, DEPTH24_STENCIL8: 35056, DEPTH_COMPONENT16: 33189, DEPTH_COMPONENT24: 33190, DEPTH_COMPONENT32F: 36012, UNSIGNED_INT_24_8: 34042, UNSIGNED_INT_5_9_9_9_REV: 35902, UNSIGNED_INT_10F_11F_11F_REV: 35899, FRAMEBUFFER: 36160, READ_FRAMEBUFFER: 36008, DRAW_FRAMEBUFFER: 36009, RENDERBUFFER: 36161, FRAMEBUFFER_COMPLETE: 36053, COLOR_ATTACHMENT0: 36064, DEPTH_ATTACHMENT: 36096, STENCIL_ATTACHMENT: 36128, DEPTH_STENCIL_ATTACHMENT: 33306, NONE: 0, UNPACK_ALIGNMENT: 3317, UNPACK_ROW_LENGTH: 3314, UNPACK_IMAGE_HEIGHT: 32878, UNPACK_SKIP_PIXELS: 3316, UNPACK_SKIP_ROWS: 3315, UNPACK_SKIP_IMAGES: 32877, UNPACK_FLIP_Y_WEBGL: 37440, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 37441, UNPACK_COLORSPACE_CONVERSION_WEBGL: 37443, BROWSER_DEFAULT_WEBGL: 37444, SYNC_GPU_COMMANDS_COMPLETE: 37143, SCISSOR_BOX: 3088, VIEWPORT: 2978, IMPLEMENTATION_COLOR_READ_FORMAT: 35739, IMPLEMENTATION_COLOR_READ_TYPE: 35738, TEXTURE_COMPARE_MODE: 34892, TEXTURE_COMPARE_FUNC: 34893, COMPARE_REF_TO_TEXTURE: 34894, TEXTURE_MAX_LEVEL: 33085, TEXTURE_BASE_LEVEL: 33084, COLOR: 6144, DEPTH: 6145, INVALID_ENUM: 1280, CURRENT_PROGRAM: 35725 };
  Object.assign(gl, K);
  const wrap = (o: any) => (o ? o.id : 0), one = new Uint32Array(1);
  const lower = (n: string) => n[0]!.toLowerCase() + n.slice(1);
  for (const n of Object.keys(defs)) if (!/p/.test(defs[n]![0])) gl[lower(n)] = (...a: any[]) => g[n](...a.map((v) => (v && typeof v === "object" ? v.id : v === true ? 1 : v === false || v == null ? 0 : v)));
  for (const n of ["Buffer", "Texture", "Framebuffer", "Renderbuffer", "VertexArray", "Query"]) {
    const s = n === "VertexArray" ? "VertexArrays" : n === "Query" ? "Queries" : n + "s";
    gl["create" + n] = () => { g["Gen" + s](1, ptr(one)); return { id: one[0] }; };
    if (n !== "Query") gl["delete" + n] = (o: any) => { if (o) { one[0] = o.id; g["Delete" + s](1, ptr(one)); } };
  }
  gl.createProgram = () => ({ id: g.CreateProgram() }); gl.createShader = (t: number) => ({ id: g.CreateShader(t), t });
  const off = (n: number) => (n ? n : null);
  gl.shaderSource = (s: any, src: string) => { s.src = src; const b = cs(src), a = new BigUint64Array([BigInt(ptr(b))]); g.ShaderSource(s.id, 1, ptr(a), null); };
  const i4 = new Int32Array(16);
  const log = (f: string) => (o: any) => { const b = Buffer.alloc(65536); g[f](o.id, 65536, ptr(i4), ptr(b)); return b.toString("utf8", 0, i4[0]); };
  gl.getShaderInfoLog = log("GetShaderInfoLog"); gl.getProgramInfoLog = log("GetProgramInfoLog"); gl.getShaderSource = (s: any) => s.src;
  gl.getShaderParameter = (s: any, k: number) => { g.GetShaderiv(s.id, k, ptr(i4)); return k === K.COMPILE_STATUS ? !!i4[0] : i4[0]; };
  gl.getProgramParameter = (s: any, k: number) => { if (k === 37297) return true; g.GetProgramiv(s.id, k, ptr(i4)); return k === K.LINK_STATUS ? !!i4[0] : i4[0]; };
  const active = (f: string) => (p: any, i: number) => { const len = new Int32Array(1), size = new Int32Array(1), type = new Uint32Array(1), b = Buffer.alloc(512); g[f](p.id, i, 512, ptr(len), ptr(size), ptr(type), ptr(b)); return { name: b.toString("utf8", 0, len[0]), size: size[0], type: type[0] }; };
  gl.getActiveUniform = active("GetActiveUniform"); gl.getActiveAttrib = active("GetActiveAttrib");
  gl.getUniformLocation = (p: any, n: string) => { const l = g.GetUniformLocation(p.id, ptr(cs(n))); return l < 0 ? null : { id: l }; };
  gl.getAttribLocation = (p: any, n: string) => g.GetAttribLocation(p.id, ptr(cs(n)));
  gl.bindAttribLocation = (p: any, i: number, n: string) => g.BindAttribLocation(p.id, i, ptr(cs(n)));
  gl.getUniformBlockIndex = (p: any, n: string) => g.GetUniformBlockIndex(p.id, ptr(cs(n)));
  for (const n of Object.keys(defs)) {
    const m = /^Uniform(Matrix)?([1234])(fv|iv)$/.exec(n); if (!m) continue;
    const c = +m[2]! * (m[1] ? +m[2]! : 1), A: any = m[3] === "fv" ? Float32Array : Int32Array;
    gl[lower(n)] = m[1] ? (l: any, t: boolean, v: any) => { if (l) { const a = v instanceof A ? v : new A(v); g[n](l.id, a.length / c, t ? 1 : 0, ptr(a)); } }
      : (l: any, v: any) => { if (l) { const a = v instanceof A ? v : new A(v); g[n](l.id, a.length / c, ptr(a)); } };
  }
  for (const n of ["Uniform1f", "Uniform2f", "Uniform3f", "Uniform4f", "Uniform1i", "Uniform2i", "Uniform3i", "Uniform4i", "Uniform1ui"]) { const f = gl[lower(n)]; gl[lower(n)] = (l: any, ...a: any[]) => { if (l) f(l, ...a); }; }
  const bytes = (v: any) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v);
  gl.bufferData = (t: number, d: any, u: number) => typeof d === "number" ? g.BufferData(t, d, null, u) : g.BufferData(t, d.byteLength, d.byteLength ? ptr(bytes(d)) : null, u);
  gl.bufferSubData = (t: number, o: number, d: any, s = 0, l?: number) => { const v = s || l ? d.subarray(s, l ? s + l : undefined) : bytes(d); if (v.byteLength) g.BufferSubData(t, o, v.byteLength, ptr(v)); };
  let flip = false;
  gl.pixelStorei = (k: number, v: any) => { if (k === K.UNPACK_FLIP_Y_WEBGL) flip = !!v; else if (k < 37000) g.PixelStorei(k, +v); };
  const px = (d: any) => (d == null ? null : ptr(bytes(d.data ?? d)));
  gl.texImage2D = (...a: any[]) => { if (a.length === 6) { const im = a[5]; return g.TexImage2D(a[0], a[1], a[2], im.width, im.height, 0, a[3], a[4], px(im)); } g.TexImage2D(...a.slice(0, 8), px(a[8])); };
  gl.texSubImage2D = (...a: any[]) => { if (a.length === 7) { const im = a[6]; return g.TexSubImage2D(a[0], a[1], a[2], a[3], im.width, im.height, a[4], a[5], px(im)); } g.TexSubImage2D(...a.slice(0, 8), px(a[8])); };
  gl.texImage3D = (...a: any[]) => g.TexImage3D(...a.slice(0, 9), px(a[9]));
  gl.texSubImage3D = (...a: any[]) => g.TexSubImage3D(...a.slice(0, 10), px(a[10]));
  gl.vertexAttribPointer = (i: number, n: number, t: number, z: boolean, s: number, o: number) => g.VertexAttribPointer(i, n, t, z ? 1 : 0, s, off(o));
  gl.vertexAttribIPointer = (i: number, n: number, t: number, s: number, o: number) => g.VertexAttribIPointer(i, n, t, s, off(o));
  gl.drawElements = (m: number, c: number, t: number, o: number) => g.DrawElements(m, c, t, off(o));
  gl.drawElementsInstanced = (m: number, c: number, t: number, o: number, n: number) => g.DrawElementsInstanced(m, c, t, off(o), n);
  gl.readPixels = (x: number, y: number, w: number, h: number, f: number, t: number, d: any) => g.ReadPixels(x, y, w, h, f, t, ptr(d));
  gl.drawBuffers = (l: number[]) => { const a = new Uint32Array(l); g.DrawBuffers(l.length, ptr(a)); };
  gl.clearBufferfv = (b: number, i: number, v: any) => g.ClearBufferfv(b, i, ptr(new Float32Array(v))); gl.invalidateFramebuffer = () => {};
  gl.clearDepth = (d: number) => g.ClearDepthf(d);
  gl.isBuffer = (o: any) => !!o; gl.fenceSync = () => null; gl.clientWaitSync = () => 37148; gl.deleteSync = () => {}; gl.isContextLost = () => false;
  gl.getContextAttributes = () => ({ alpha: true, antialias: false, depth: true, stencil: true });
  gl.getExtension = (n: string) => (/EXT_color_buffer_float|EXT_color_buffer_half_float|OES_texture_float_linear/.test(n) ? {} : null); gl.getSupportedExtensions = () => [];
  gl.getShaderPrecisionFormat = () => ({ precision: 23, rangeMin: 127, rangeMax: 127 });
  gl.getParameter = (k: number) => {
    if (k === K.VERSION) return "WebGL 2.0"; if (k === K.SHADING_LANGUAGE_VERSION) return "WebGL GLSL ES 3.00"; if (k === K.VENDOR || k === K.RENDERER) return "Mesa";
    if (k === K.MAX_SAMPLES) return 4;
    const f = new Int32Array(16); g.GetIntegerv(k, ptr(f)); return k === K.SCISSOR_BOX || k === K.VIEWPORT ? f.slice(0, 4) : f[0];
  };
  gl.raw = g; gl.gen = (n: string) => { g["Gen" + n](1, ptr(one)); return one[0]; };
  gl.queryResult = (q: any) => { const r = new Uint32Array(1); g.GetQueryObjectuiv(q.id, 0x8866, ptr(r)); return r[0]; };
  // Everything a page draws goes to a framebuffer of its own size, so the picture never depends on the pbuffer.
  gl.canvas = { width: w, height: h, clientWidth: w, clientHeight: h, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl, setAttribute() {}, getRootNode: () => ({}) };
  gl.drawingBufferWidth = w; gl.drawingBufferHeight = h; gl.drawingBufferColorSpace = "srgb"; gl.unpackColorSpace = "srgb";
  return gl;
}
export function png(gl: any, w: number, h: number, file: string) {
  const d = new Uint8Array(w * h * 4); gl.finish(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const { deflateSync, crc32 } = require("node:zlib"), raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) raw[y * (1 + w * 3) + 1 + x * 3 + c] = d[4 * (x + (h - 1 - y) * w) + c]!;
  const chunk = (t: string, b: Buffer) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length, 0); o.write(t, 4); b.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + b.length)), 8 + b.length); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  require("node:fs").writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
  return d;
}
