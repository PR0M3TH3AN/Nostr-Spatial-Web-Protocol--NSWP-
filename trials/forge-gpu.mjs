// Serialized by Playwright. Only the sealed desktop trial calls this function.
// Exercise the normal renderer with a single change at a time. Do not launch
// an extra render, stall the GPU, read pixels, or change a saved world.
export function profileStereo() {
  const modes = ["full", "quarterPixels", "noParticles", "noWater", "noPlants", "noTerrain"];
  const rounds = 8;
  const order = Array.from({ length: rounds }, (_, i) => i % 2 ? [...modes].reverse() : modes).flat();
  const rows = [];
  const pending = [];
  const median = xs => {
    xs.sort((a, b) => a - b);
    const mid = xs.length / 2;
    return +((xs[mid-1] + xs[mid]) / 2).toFixed(3);
  };
  const skip = (mode, object) => {
    const name = object.name;
    switch (mode) {
      case "noParticles": return name === "forge-particles" || name === "forge-spray" || name === "forge-heat" || name === "forge-weather";
      case "noWater": return name === "forge-water" || name === "forge-ribbons";
      case "noPlants": return object.userData.detail !== undefined;
      case "noTerrain": return name.startsWith("chunk ") || name === "forge-terrain-batch" || name === "forge-terrain";
      default: return false;
    }
  };
  let scene = window.__nswpTest.console.group;
  while (scene.parent) scene = scene.parent;
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  const freeze = window.__forge.freezeBudget;
  return new Promise((resolve, reject) => {
    let gl, timer, active, restore, frame, drain = 0, disjoint = 0;
    const deadline = setTimeout(() => finish(new Error("GPU probe stalled")), 15000);
    function clearQueries() {
      for (const { query } of pending) gl.deleteQuery(query);
      pending.length = 0;
    }
    function finish(error) {
      clearTimeout(deadline);
      scene.onBeforeRender = before;
      scene.onAfterRender = after;
      restore?.();
      freeze?.(false);
      clearQueries();
      if (error) return reject(error);
      const samples = modes.map(mode => {
        const group = rows.filter(s => s.mode === mode);
        const gpu = group.filter(s => s.gpuMs != null).map(s => s.gpuMs);
        return {
          mode, gpuSamples:gpu.length,
          gpuMs:gpu.length === rounds ? median(gpu) : null,
          submitMs:median(group.map(s => s.submitMs)),
          calls:median(group.map(s => s.calls)),
          triangles:median(group.map(s => s.triangles)),
          skipped:median(group.map(s => s.skipped)),
        };
      });
      resolve({timer:!!timer, disjoint, frozen:!!freeze, rounds, samples});
    }
    function poll() {
      if (!timer) return;
      if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        disjoint++;
        clearQueries();
        return;
      }
      while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
        const { query, row } = pending.shift();
        const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
        gl.deleteQuery(query);
        if (Number.isFinite(ns) && ns > 0) row.gpuMs = ns / 1e6;
      }
    }
    freeze?.(true);
    scene.onBeforeRender = function (...args) {
      before.apply(this, args);
      const [r,,camera] = args;
      if (!r.xr.enabled || camera !== r.xr.getCamera()) return;
      if (camera.cameras.length !== 2 || !camera.cameras.every(eye => eye.viewport?.z > 0 && eye.viewport.w > 0))
        return finish(new Error("Expected two eye viewports"));
      if (!gl) {
        gl = r.getContext();
        timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      }
      if (gl.isContextLost()) return finish(new Error("Lost WebGL during GPU probe"));
      poll();
      if (rows.length === order.length) {
        if (!pending.length || ++drain >= 10) finish();
        return;
      }
      const mode = order[rows.length];
      const row = { mode, skipped:0 };
      const draw = r.renderBufferDirect;
      const views = camera.cameras.map(eye => eye.viewport);
      if (mode === "quarterPixels") {
        camera.cameras.forEach(eye => {
          const v = eye.viewport.clone();
          v.z = Math.floor(v.z / 2);
          v.w = Math.floor(v.w / 2);
          eye.viewport = v;
        });
      }
      r.renderBufferDirect = function (...params) {
        if (camera.cameras.includes(params[0]) && skip(mode, params[4])) {
          row.skipped++;
          return;
        }
        return draw.apply(this, params);
      };
      if (timer && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
        active = gl.createQuery();
        if (active) gl.beginQuery(timer.TIME_ELAPSED_EXT, active);
      }
      const start = performance.now();
      frame = row;
      restore = () => {
        row.submitMs = performance.now() - start;
        r.renderBufferDirect = draw;
        camera.cameras.forEach((eye, i) => { eye.viewport = views[i]; });
        if (active) {
          if (gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === active) {
            gl.endQuery(timer.TIME_ELAPSED_EXT);
            pending.push({query:active, row});
          } else gl.deleteQuery(active);
          active = undefined;
        }
        restore = undefined;
      };
    };
    scene.onAfterRender = function (...args) {
      const [r,,camera] = args;
      if (frame && camera === r.xr.getCamera()) {
        restore();
        frame.calls = r.info.render.calls;
        frame.triangles = r.info.render.triangles;
        rows.push(frame);
        frame = undefined;
      }
      after.apply(this, args);
    };
  });
}
