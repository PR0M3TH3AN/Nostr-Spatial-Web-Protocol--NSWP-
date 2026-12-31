// What forge-place-light.mjs does inside the page of the guard bunker: it stands somebody at each step of a fixed walk, asks
// the shaders where in the world each pixel is and how much light it gets, and times frames.

/** Once in, along the bunk to the desk, back out, down the corridor and back: three rooms, metres. */
export const route = [[-1.6, 6.6], [1.5, 6], [2.5, 6], [3.6, 6.4], [5.4, 6.8], [4.6, 5.9], [2.5, 6], [.6, 5.6], [0, 4], [0, 1], [0, -3.5], [.3, -6.5], [0, -3.5], [0, 4], [-1.2, 6.2]];
/** Steps of the walk: where one stands and which way one looks, turning over the next metre as people do. */
export function steps(size) {
  const path = [];
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1], [bx, bz] = route[i], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / size);
    for (let k = 0; k < n; k++) path.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, (bx - ax) / l, (bz - az) / l]);
  }
  const near = Math.max(1, Math.round(.75 / size));
  return path.map(([x, z], i) => {
    let u = 0, v = 0;
    for (let k = Math.max(0, i - near); k <= Math.min(path.length - 1, i + near); k++) { u += path[k][2]; v += path[k][3]; }
    return [x, z, u, v];
  });
}

/** Before the page starts. Its shaders can then answer, on asking, with places (1), light (2) and directions (3) in place of colours. Not for timing. */
export function tellPlaces(context, front = false) {
  const kind = context ?? WebGL2RenderingContext.prototype, put = kind.shaderSource, use = kind.useProgram, found = new WeakMap();
  kind.shaderSource = function (shader, source) {
    if (source.includes("gl_FragColor") && /void fgRoomFill\(/.test(source) && /vec3 fgRoomP\s*=|vec3 fgRoomP,/.test(source)) {
      const made = source.includes("fgPlaceRead"), end = source.lastIndexOf("}");
      const light = made ? "fgPlaceLight*(1.+(fgPlaceLamp(max(fgPlaceRoom,0)).w-1.)*fgPlacePart)" : "(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.02))", what = made ? "(fgPlaceK<0?-1.:float(fgPlaceK))" : "1.";
      // Only in this diagnostic pass. Keep the nearest pixel in red for comparison. Ask the same
      // shader and the same sheet again at the original world position, with no slope estimate.
      const exact = made && !front ? `
        if(uWalk.x>0){
          int i=int(gl_FragCoord.x)+uWalk.x*int(gl_FragCoord.y);
          int w=textureSize(fgPlaceBook,0).x;
          vec4 target=texelFetch(fgPlaceBook,ivec2(i%w,uWalk.y+i/w),0);
          if(target.w>0.){
            fgPlaceLight=vec3(0.);fgPlacePart=0.;fgPlaceHit=false;
            fgPlaceRead(target.xyz,fgRoomN);
            gl_FragColor.g=(${light}).g;
            gl_FragColor.a=fgPlaceHit?1.:0.;
          }
        }` : "";
      // The open air has no baked hit. Measure its full incident light too.
      const outside = front ? `else if(uTell==4)gl_FragColor=vec4((reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.02)),${made ? "fgPlaceHit?1.:0." : "0."});
        else if(uTell==5)gl_FragColor=vec4(diffuseColor.rgb,${source.includes("roomInside=0.") ? "roomInside" : "-1."});` : "";
      source = source.slice(0, end) + `if(uTell==1)gl_FragColor=vec4(fgRoomP,${front && made ? "float(fgPlaceK)" : what});else if(uTell==2){
        float pixel=(${light}).g;gl_FragColor=vec4(pixel,pixel,0.,1.);${exact}
      }else if(uTell==3)gl_FragColor=vec4(fgRoomN,1.);${outside}\n}`;
      source = source.replace(/(^|[\n;}])(\s*void main\s*\()/, "$1\nuniform int uTell; uniform ivec2 uWalk;$2");
    } else if (source.includes("gl_FragColor") && !(front && source.includes("DEPTH_PACKING"))) {
      // Glass, dust and signs are left out: one looks at what is behind them.
      const end = source.lastIndexOf("}");
      source = source.slice(0, end) + "if(uTell>0)discard;\n}";
      source = source.replace(/(^|[\n;}])(\s*void main\s*\()/, "$1\nuniform int uTell;$2");
    }
    return put.call(this, shader, source);
  };
  kind.useProgram = function (program) {
    use.call(this, program);
    if (!program) return;
    if (!found.has(program)) found.set(program, [this.getUniformLocation(program, "uTell"), this.getUniformLocation(program, "uWalk")]);
    const [at, walk] = found.get(program);
    if (at) this.uniform1i(at, globalThis.__tell ?? 0);
    if (walk) this.uniform2i(walk, globalThis.__walkWidth ?? 0, globalThis.__walkRow ?? 0);
  };
}

/**
 * The walk, looking at the same places again and again. For each place on a wall, a floor or a piece of furniture it keeps how
 * much light it got each time it was in view. A lamp that fades, a shadow that is swapped or cut: each shows as a place whose
 * light depends on where one stands. `world`: how to stand somewhere and to read a picture back.
 */
export async function walkAndLook({ path, near = .0012, tries = 2500, strip = 0 }) {
  const world = globalThis.__placeWorld, seen = new Set(), places = [], pictures = [];
  let looks = 0, targets;
  for (let f = 0; f < path.length; f++) {
    const [x, z, u, v] = path[f], { w, h, project } = await world.stand(x, z, u, v), where = world.read(1), facing = world.read(3);
    if (targets?.length !== where.length) targets = new Float32Array(where.length);
    const batches = [];
    if (f % 4 === 0) for (let n = 0; n < tries; n++) {
      const k = 4 * ((n * 7919 + f * 104729) % (w * h));
      if (where[k + 3] < 0 || where[k + 3] > 6.5) continue;
      const p = [where[k], where[k + 1], where[k + 2]], key = p.map((q) => Math.round(q * 5)).join();
      if (!seen.has(key)) { seen.add(key); places.push({ p, n: [facing[k], facing[k + 1], facing[k + 2]], what: where[k + 3], got: [] }); }
    }
    for (const q of places) {
      const at = project(q.p);
      if (!at) continue;
      const k = 4 * (at[1] * w + at[0]);
      if (Math.hypot(where[k] - q.p[0], where[k + 1] - q.p[1], where[k + 2] - q.p[2]) > near || where[k + 3] !== q.what || facing[k] * q.n[0] + facing[k + 1] * q.n[1] + facing[k + 2] * q.n[2] < .995) continue;
      // Two nearby points from different cells can project to one pixel. Keep both observations.
      let b = 0;
      while (batches[b]?.has(k)) b++;
      (batches[b] ??= new Map()).set(k,q);
    }
    for (const batch of batches) {
      targets.fill(0);
      for (const [k,q] of batch) { targets.set(q.p,k); targets[k+3]=1; }
      const light = world.read(2,targets);
      for (const [k,q] of batch) {
        if (light[k+3] !== 1 || !Number.isFinite(light[k+1])) throw Error("Missing light sample at "+q.p);
        q.got.push([f,light[k+1],light[k],slope(k,q)]); looks++;
      }
      // Reproduce the earlier slope estimate alongside the point read. Never score the estimate.
      function slope(k,q) {
        const same = m => m>=0 && m<where.length && where[m+3]===q.what &&
          facing[m]*q.n[0]+facing[m+1]*q.n[1]+facing[m+2]*q.n[2]>.995;
        const step = d => {
          const m = same(k+d) ? k+d : same(k-d) ? k-d : -1;
          return m<0 ? null : [where[m]-where[k],where[m+1]-where[k+1],where[m+2]-where[k+2],light[m]-light[k]];
        };
        const X=step(4),Y=step(4*w);
        if (!X || !Y) return;
        const D=q.p.map((p,i)=>p-where[k+i]), dot=(s,t)=>s[0]*t[0]+s[1]*t[1]+s[2]*t[2];
        const xx=dot(X,X),yy=dot(Y,Y),xy=dot(X,Y),dx=dot(D,X),dy=dot(D,Y),det=xx*yy-xy*xy;
        if (det>1e-20) return light[k]+((dx*yy-dy*xy)*X[3]+(dy*xx-dx*xy)*Y[3])/det;
      }
    }
    if (strip && f % Math.ceil(path.length / strip) === 0) pictures.push(world.picture?.());
  }
  const rows = places.filter((q) => q.got.length > 3).map((q) => {
    const l = q.got.map((g) => g[1]), mean = l.reduce((a, b) => a + b) / l.length;
    let jump = 0, at = 0;
    for (let i = 1; i < l.length; i++) { const d = Math.abs(l[i] - l[i - 1]) / (mean + .02) / (q.got[i][0] - q.got[i - 1][0]); if (d > jump) { jump = d; at = q.got[i][0]; } }
    const spread = a => a.length>3 ? 100*(Math.max(...a)-Math.min(...a))/(a.reduce((s,v)=>s+v)/a.length+.02) : null;
    return { place: q.p, times: l.length, spread: spread(l), pixel: spread(q.got.map(g=>g[2])),
      slope: spread(q.got.map(g=>g[3]).filter(Number.isFinite)), jump: 100 * jump, step: at };
  });
  const of = (key, share) => { const s = rows.map((r) => r[key]).sort((a, b) => a - b); return s.length ? +s[Math.floor(share * (s.length - 1))].toFixed(2) : NaN; };
  return { steps: path.length, places: rows.length, looks, spread: [of("spread", .5), of("spread", .99), of("spread", 1)], jump: [of("jump", .5), of("jump", .99), of("jump", 1)],
    nearby: rows.filter(r=>r.pixel>5||r.slope>5), unsteady: rows.filter((r) => r.spread > 5).length, worst: rows.sort((a, b) => b.spread - a.spread).slice(0, 5), pictures };
}

/** For the page itself: stands the visitor there and reads the world's own frame again. */
export function forgeWorld({ appendTargets = true } = {}) {
  const f = window.__forge.theForge(), kit = window.__nswpTest, r = f.renderer, gl = r.getContext(), own = r.render, V = f.group.position.constructor;
  gl.getExtension("EXT_color_buffer_float");
  let root = f.blockout.boxes;
  while (root.parent) root = root.parent;
  // A target with whole numbers of any size, made of three's own kind.
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, make = () => {
    const texture = gl.createTexture(), buffer = gl.createFramebuffer(), depth = gl.createRenderbuffer(), was = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.bindTexture(gl.TEXTURE_2D, was);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const before = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("This graphics chip can't keep places as numbers");
    gl.bindFramebuffer(gl.FRAMEBUFFER, before);
    return buffer;
  };
  const buffer = make();
  // Append the measurement coordinates to the trial's own copy of the float table.
  // No extra picture slot, no change to the light file or the timed renderer.
  const book = f.blockout.coatings.shade.rooms.place.uniforms.fgPlaceBook.value;
  if (appendTargets && book) {
    const {width,height,data} = book.image, rows = height + Math.ceil(w*h/width);
    if (rows > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw Error("The walk needs a smaller test viewport");
    const copy = new Float32Array(4*width*rows);
    copy.set(data);
    book.dispose();
    book.image = {width,height:rows,data:copy};
    book.clearUpdateRanges();
    book.needsUpdate = true;
    globalThis.__walkWidth=w;
    globalThis.__walkRow=height;
  }
  let scene, camera;
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  globalThis.__placeWorld = {
    async stand(x, z, u, v, pitch = -6) {
      kit.teleport(x, z); kit.face((Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, pitch);
      await frame();
      await new Promise((done) => {
        r.render = function (s, c) { own.call(r, s, c); if (s === root && !r.getRenderTarget()) { scene = s; camera = c; r.render = own; done(); } };
        requestAnimationFrame(() => {});
      });
      const at = new V();
      return { w, h, project: ([a, b, c]) => { at.set(a, b, c).applyMatrix4(f.group.matrixWorld).project(camera); return Math.abs(at.x) > .98 || Math.abs(at.y) > .98 || at.z > 1 ? null : [Math.floor((at.x / 2 + .5) * w), Math.floor((at.y / 2 + .5) * h)]; } };
    },
    read(mode,targets) {
      if (targets && book) {
        book.image.data.set(targets,4*book.image.width*globalThis.__walkRow);
        book.clearUpdateRanges();
        book.needsUpdate = true;
      }
      const out = new Float32Array(4 * w * h), bind = gl.bindFramebuffer, turnOn = gl.enable;
      globalThis.__tell = mode;
      // The page's own frame, drawn into numbers instead of onto the screen.
      gl.bindFramebuffer = function (kind, to) { bind.call(gl, kind, to ?? buffer); };
      // Numbers can't be blended.
      gl.enable = function (what) { if (what !== gl.BLEND) turnOn.call(gl, what); };
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.clearColor(0, 0, 0, -1); gl.clear(gl.COLOR_BUFFER_BIT);
      try {
        r.state.bindFramebuffer(gl.FRAMEBUFFER, null); bind.call(gl, gl.FRAMEBUFFER, buffer);
        own.call(r, scene, camera);
        bind.call(gl, gl.FRAMEBUFFER, buffer);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, out);
      } finally { delete gl.bindFramebuffer; delete gl.enable; bind.call(gl, gl.FRAMEBUFFER, null); r.resetState(); globalThis.__tell = 0; }
      return out;
    },
  };
}

/** Frames of a still view or of the walk, each finished by reading one pixel: the time from one to the next. */
export async function timeFrames({ view, path, count = 60 }) {
  const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4), gaps = [];
  const frame = async () => { await new Promise((resolve) => requestAnimationFrame(resolve)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); };
  const go = (i) => { if (view) { if (!i) { kit.teleport(view[0], view[1]); kit.face(view[2], view[3]); } } else { const [x, z, u, v] = path[i]; kit.teleport(x, z); kit.face((Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360, -6); } };
  go(0);
  for (let i = 0; i < 30; i++) await frame();
  let before = performance.now(), drawn = kit.framesDrawn();
  for (let i = 0; i < (path?.length ?? count); i++) {
    go(i);
    await frame();
    const now = performance.now(), n = kit.framesDrawn();
    if (n > drawn) { gaps.push([(now - before) / (n - drawn), i]); before = now; drawn = n; }
  }
  return gaps;
}
