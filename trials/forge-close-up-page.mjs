// What forge-close-up.mjs does inside the page: it sets which parts of the close-up detail are drawn, waits until nothing is left to work out,
// and times frames.

/** Which parts are drawn from now on, `null` for none and no trace of them, and whether the evening's effects are too. Waits until all of it is there. */
export async function drawClose({ close, evening = false, wait = 60000 }) {
  const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, c = f.group.userData.close, e = f.group.userData.evening, from = performance.now();
  c.held = close ?? undefined;
  e.on = evening;
  let calm = 0;
  while (calm < 3) {
    await new Promise((next) => requestAnimationFrame(next));
    const lit = rooms.place.ready && (evening || e.effects ? !!e.effects?.settled : true);
    calm = lit && (!close || c.room?.ready(close)) ? calm + 1 : 0;
    if (performance.now() - from > wait) throw Error("The room was not ready within " + wait / 1000 + " seconds");
  }
}

/** Stands somewhere, [x, z, turn, tilt], and lets the picture settle. */
export async function standAt([x, z, turn, tilt]) {
  const kit = window.__nswpTest;
  kit.teleport(x, z); kit.face(turn, tilt);
  for (let i = 0; i < 30; i++) await new Promise((next) => requestAnimationFrame(next));
}

/** Milliseconds for a frame of a still view, the middle one of `n`. One pixel is read after each, so that the graphics chip has finished it. */
export async function middleFrame({ n = 36, before = 14 }) {
  const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4), gaps = [];
  const frame = async () => { await new Promise((next) => requestAnimationFrame(next)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); };
  for (let i = 0; i < before; i++) await frame();
  let last = performance.now(), drawn = kit.framesDrawn();
  for (let i = 0; i < n; i++) {
    await frame();
    const now = performance.now(), count = kit.framesDrawn();
    if (count > drawn) { gaps.push((now - last) / (count - drawn)); last = now; drawn = count; }
  }
  if (gaps.length < n / 2) throw Error("Too few frames were drawn to time");
  return gaps.sort((a, b) => a - b)[gaps.length >> 1];
}
