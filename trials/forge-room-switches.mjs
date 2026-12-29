// What a frame of the guard room is made of: each part switched off by itself, on the page, and put back exactly.
// `roomSwitches` is handed to the page as text (forge-room-parts.mjs), so it uses nothing from outside itself.
//
// These change uniforms, or the material that everything is drawn with. The program stays the same, so a part that is
// off still stands in it, unused. None of it belongs in a world.
export function roomSwitches(f) {
  const b = f.blockout, coat = b.coatings, shade = coat.shade, rooms = shade.rooms, u = rooms.uniforms, undo = [];
  /** The page writes some of these every frame. Until it is undone, it writes into nothing. */
  const hold = (uniform, value) => {
    const kept = uniform.value;
    Object.defineProperty(uniform, "value", { configurable: true, enumerable: true, get: () => value, set() {} });
    undo.push(() => { delete uniform.value; uniform.value = kept; });
  };
  let root = b.boxes;
  while (root.parent) root = root.parent;
  const over = (material, change = {}) => {
    Object.assign(material, change);
    root.overrideMaterial = material;
    undo.push(() => { root.overrideMaterial = null; material.dispose(); });
    return material;
  };
  const Lit = b.roofs.cap.material.constructor, Flat = b.ghost.material.constructor;
  const parts = {
    live() { rooms.enabled = true; rooms.sharp = rooms.baked = false; },
    baked() { rooms.enabled = true; rooms.sharp = false; rooms.baked = true; },
    none() { rooms.enabled = false; rooms.sharp = rooms.baked = false; },
    /** The patch of sun through a window is worked out live in both, and not at all without lamp shadows. */
    noSun() { hold(u.fgRoomDay, false); },
    /** One texel for all, so nothing waits for memory. Every lamp is lit everywhere. */
    smallMask() {
      const map = u.fgMaskMap.value, tiny = new map.constructor(new Uint8Array(4).fill(255), 1, 1, 1);
      tiny.needsUpdate = true;
      hold(u.fgMaskMap, tiny);
      undo.push(() => tiny.dispose());
    },
    lanes() { rooms.mask.lanes = true; undo.push(() => { rooms.mask.lanes = false; }); },
    noBounce() { hold(u.fgRoomIndirect, false); },
    /** Hidden, so three builds the shaders again without any lamp. Together with noBounce this is the least that fully baked light can cost: it adds its own reads. */
    noLamps() {
      const assign = b.assignLights;
      b.assignLights = function (...args) { assign.apply(this, args); for (const l of b.roomLamps) l.visible = false; };
      for (const l of b.roomLamps) l.visible = false;
      undo.push(() => { delete b.assignLights; for (const l of b.roomLamps) l.visible = true; });
    },
    /** Contact darkening, the roof map and the light probes of the building. */
    noShade() { hold(shade.contacts.amount, 0); hold(shade.any, false); hold(shade.probes.mode, 0); },
    noFine() {
      if (!coat.fine?.on) return;
      const range = coat.fine.uniforms.fineRange.value.clone().set(1, 0);
      hold(coat.fine.uniforms.fineRange, range);
    },
    /** Paint, stains, maps and shine. The walls keep one colour. */
    noFinish() { hold(coat.active, false); hold(coat.maps.uniforms.fgPack, coat.maps.uniforms.fgPack.value.clone().set(-1, 1, 0, 0)); },
    /** All shapes in three's own plain material under the same lamps, then in one colour without any light. */
    plainLit() { over(new Lit({ color: 0xb0a898 })); },
    oneColour() { over(new Flat({ color: 0x6b675f })); },
    /** Nothing but the page's own work, the shapes and one pixel. */
    onePixel() {
      const r = f.renderer, scissor = r.getScissor(new u.fgPaneStyle.value.constructor()), test = r.getScissorTest();
      r.setScissor(0, 0, 1, 1); r.setScissorTest(true);
      undo.push(() => { r.setScissor(scissor); r.setScissorTest(test); });
    },
    /** The whole picture a second time over its own depth. Only what is seen passes, so the extra time is a frame without any surface drawn behind another. */
    twice() {
      const r = f.renderer, draw = r.render, clear = r.clear;
      r.render = function (scene, camera) {
        draw.call(r, scene, camera);
        if (scene !== root || r.getRenderTarget()) return;
        r.clear = (...args) => { if (r.getRenderTarget()) clear.apply(r, args); };
        try { draw.call(r, scene, camera); } finally { r.clear = clear; }
      };
      undo.push(() => { r.render = draw; });
    },
    /** Baked from real shapes with the light, and one sharp shadow near by. */
    new() { rooms.enabled = true; rooms.sharp = true; },
    /** Everything as if it were far away: the baked picture alone. What moves shades softly. */
    noNear() { const fade = rooms.near.fade, sharp = fade.sharp; fade.sharp = [-2, -1]; undo.push(() => { fade.sharp = sharp; }); },
    /** The walls take each lamp and the bounced light for each pixel again, with the new shadows. */
    noLight() { rooms.mask.lighting = false; undo.push(() => { rooms.mask.lighting = true; }); },
    /** The walls' program built without what works out a lamp or the bounced light, rather than stepping over it. Right only where the light is baked. */
    litOnly() {
      const all = [...new Set(b.captureObjects().flatMap((m) => m.material))];
      for (const m of all) { m.defines = { ...m.defines, FG_LIT_ONLY: 1 }; m.needsUpdate = true; }
      undo.push(() => { for (const m of all) { delete m.defines.FG_LIT_ONLY; m.needsUpdate = true; } });
    },
    /** The sharp shadow's cube is left as it is, and nobody looks for what has moved. */
    still() { const frame = rooms.near.frame; rooms.near.frame = () => {}; undo.push(() => { rooms.near.frame = frame; }); },
    /** All six faces of the lamp's cube with every frame, as if something moved all around it. */
    redraw() { rooms.near.always = true; undo.push(() => { rooms.near.always = false; }); },
    /** Every other frame bright, so that the lamp is never as it was built. */
    flicker() { rooms.flicker = "ln"; undo.push(() => { rooms.flicker = ""; }); },
    /** The picture's depth alone first, so that a surface behind another isn't worked out. */
    depthFirst() {
      const r = f.renderer, draw = r.render, clear = r.clear, colour = r.state.buffers.color;
      r.render = function (scene, camera) {
        if (scene !== root || r.getRenderTarget()) return draw.call(r, scene, camera);
        colour.setMask(false); colour.setLocked(true);
        try { draw.call(r, scene, camera); } finally { colour.setLocked(false); colour.setMask(true); }
        r.clear = (...args) => { if (r.getRenderTarget()) clear.apply(r, args); else clear.call(r, true, false, false); };
        try { draw.call(r, scene, camera); } finally { r.clear = clear; }
      };
      undo.push(() => { r.render = draw; });
    },
  };
  return {
    names: Object.keys(parts),
    set(names) {
      while (undo.length) undo.pop()();
      for (const name of names) { if (!parts[name]) throw Error("No such part: " + name); parts[name](); }
    },
    ready(names) {
      if (names.includes("none")) return true;
      if (names.includes("new")) return rooms.mask.ready && rooms.near.ready && (names.includes("noLight") || rooms.mask.lighted);
      return rooms.ready && (!names.includes("baked") || rooms.mask.ready);
    },
    /** How often a pixel's colour is worked out in one picture: every surface adds one step where it passes the depth test. */
    layers(gl, width, height) {
      const r = f.renderer, camera = f.camera;
      const plain = new Flat({ color: 0x080808, toneMapped: false, fog: false });
      plain.blending = 2; // additive
      // The parts carry colours of their own, and each has to add the same.
      plain.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <dithering_fragment>", "gl_FragColor=vec4(vec3(8./255.),1.);"); };
      const tone = r.toneMapping, sky = root.background, colour = r.getClearColor(new plain.color.constructor()), alpha = r.getClearAlpha(), kept = root.overrideMaterial;
      root.overrideMaterial = plain; root.background = null; r.toneMapping = 0; r.setClearColor(0, 1);
      const step = [0, 0];
      try {
        r.render(root, camera);
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        for (let i = 0; i < pixels.length; i += 4) step[0] += pixels[i];
        step[1] = pixels.length / 4;
      } finally {
        root.overrideMaterial = kept; root.background = sky; r.toneMapping = tone; r.setClearColor(colour, alpha);
        plain.dispose();
      }
      return step[0] / step[1] / 8;
    },
  };
}
