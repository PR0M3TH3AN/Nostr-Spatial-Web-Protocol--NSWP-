// Optional instrumentation for the first turn in the local keyboard walk.
// Around the existing turn, call await traceRoomTurn(page, () => turn(360)).
// Returns CPU submission timings. Does not wait for GPU completion or take pictures.
export async function traceRoomTurn(page, turn) {
  await page.evaluate(installRoomTurnTrace);
  let rows;
  try {
    await turn();
  } finally {
    rows = await page.evaluate(() => window.__roomTurnTrace?.stop());
  }
  return rows;
}

// Passed by value to the local trial. Keep all state inside this function.
export function installRoomTurnTrace() {
  const f = window.__forge.theForge(), kit = window.__nswpTest;
  const renderer = f.renderer, gl = renderer.getContext(), room = f.blockout.coatings.shade.rooms;
  if (window.__roomTurnTrace) throw Error("The room turn is already being measured.");
  const clock = () => performance.now();
  const start = clock(), rows = [], undo = [], seen = new WeakSet();
  let row, drawName, lastEnd = start;
  function watch(object, key, around) {
    const original = object[key], own = Object.getOwnPropertyDescriptor(object, key);
    if (typeof original !== "function") return;
    function wrapped(...args) {
      return around(original, this, args);
    }
    object[key] = wrapped;
    undo.push(() => {
      if (object[key] !== wrapped) return;
      if (own) Object.defineProperty(object, key, own);
      else delete object[key];
    });
  }
  function stop() {
    for (const restore of undo.reverse()) restore();
    delete window.__roomTurnTrace;
    return rows;
  }
  try {
    // Includes work outside the main camera, e.g. a cube render. Nested
    // renders are counted inside their parent's submission time.
    watch(renderer, "render", (original, self, args) => {
      if (row) {
        row.nested++;
        return original.apply(self, args);
      }
      if (rows.length >= 180) return original.apply(self, args);
      const begin = clock();
      row = { at: begin-start, gapBefore: begin-lastEnd, frame: kit.framesDrawn(), yaw: kit.heading(),
        target: !!renderer.getRenderTarget(), nested: 0, calls: 0, first: [], slow: [],
        programs: renderer.info.programs?.length, uploads: 0, compiles: 0 };
      try {
        return original.apply(self, args);
      } finally {
        lastEnd = clock();
        const u = room.uniforms;
        row.renderMs = lastEnd-begin;
        row.programsAfter = renderer.info.programs?.length;
        row.textureVersions = [u.fgRoomDepth.value?.version, u.fgRoomFlux.value?.version];
        row.job = room.live?.room;
        rows.push(row);
        row = undefined;
      }
    });
    watch(renderer, "renderBufferDirect", (original, self, args) => {
      if (!row) return original.apply(self, args);
      const mesh = args[4], material = args[3], before = drawName;
      drawName = mesh.name || mesh.type;
      row.calls++;
      const first = !seen.has(mesh);
      if (first) seen.add(mesh);
      const begin = clock();
      try {
        return original.apply(self, args);
      } finally {
        const ms = clock()-begin;
        if (first || ms >= 2) {
          const item = { draw: drawName, mesh: mesh.id, material: material.id, ms };
          if (first) row.first.push(item);
          if (ms >= 2) row.slow.push(item);
        }
        drawName = before;
      }
    });
    for (const key of ["compileShader","linkProgram","texImage2D","texImage3D","texSubImage2D","texSubImage3D",
      "texStorage2D","texStorage3D","bufferData","bufferSubData","generateMipmap","useProgram"]) {
      watch(gl, key, (original, self, args) => {
        if (!row) return original.apply(self, args);
        const compile = key === "compileShader" || key === "linkProgram";
        if (compile) row.compiles++;
        else if (key !== "useProgram") row.uploads++;
        const begin = clock();
        try {
          return original.apply(self, args);
        } finally {
          const ms = clock()-begin;
          if (compile || ms >= 2) row.slow.push({ op: key, draw: drawName, ms });
        }
      });
    }
    window.__roomTurnTrace = { stop };
  } catch (error) {
    stop();
    throw error;
  }
}
