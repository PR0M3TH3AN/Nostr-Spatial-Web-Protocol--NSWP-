// A Forge open and save, for perf.mjs's arrival track (--from-load with --then): run in the Forge's page after the press,
// it leaves three phases, each a `performance.measure("phase:<name>")` that perf.mjs prints with its long tasks and the
// functions that spent them.
//
//   arrive  first byte to the Forge built and drawing the document the address names (?recipe=/woodland.json: a
//           visitor following a link to a world file; "/" alone is the blank studio);
//   save    My Worlds → Save as "Perf open save": the snapshot (recipe checked, root, thumbnail from the meshes) kept in
//           this browser's library (localStorage), until My Worlds says "Saved on this device only";
//   open    My Worlds → that tile → Open world, from another landscape (New from seed 7, made between the two and not
//           measured): the library read, the recipe checked and hashed, every chunk meshed again, until the saved root
//           is shown and two frames are drawn.
//
// Sealed: the page has no signed-in BitLogin account (bitlogin.network is refused like every other host), so Save is the
// device-only save and nothing is signed or published; perf.mjs's stand-in relays count any EVENT and send it nowhere,
// and its line says how many there were (0 expected). The presses are the menu's own actions (controls.run, the path a
// click on the row takes), not a pointer on the screen.
//
//   NSWP_MINIFY=0 node sites/forge/build.mjs
//   npm run trial -- trials/perf.mjs --site=forge --path='/?recipe=/woodland.json' --devices=desk --runs=3 \
//     --press-nothing --from-load=3 --then=trials/perf-then/forge-open-save.js --out=forge-open-save.json
(async () => {
  const T = window.__nswpTest;
  const wait = async (what, ask, ms) => {
    const end = performance.now() + ms;
    for (;;) {
      const got = (() => { try { return ask(); } catch { return null; } })();
      if (got) return got;
      if (performance.now() > end) throw Error(`forge-open-save: no ${what} within ${ms / 1000} s: ${JSON.stringify({ forge: T?.state?.forge ?? null, note: note() })}`);
      await new Promise((ok) => setTimeout(ok, 16));
    }
  };
  const forge = () => T.state.forge ?? null;
  const note = () => T?.controls?.view().sections.find((s) => s.id === "my-worlds")?.note ?? null;
  const frames = async (n) => { const d = T.framesDrawn(); await wait(`${n} frames`, () => T.framesDrawn() >= d + n, 30000); };
  const quiet = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const run = (id, typed) => { if (!T.controls.run(id, typed)) throw Error(`forge-open-save: ${id} is not offered: ${JSON.stringify(T.controls.view().sections.find((s) => s.id === "my-worlds")?.items.map((i) => i.id))}`); };

  // arrive: from the first byte (0 on the page's clock) to the Forge ready with its document drawn.
  const startedReady = T?.state?.["forge-ready"] === true;
  await wait("Forge", () => T?.state?.["forge-ready"] === true && forge()?.ready, 120000);
  await frames(2);
  performance.measure("phase:arrive", { start: 0, end: performance.now() });
  const opened = T.state["forge-open"];
  const arrived = forge();
  await quiet(1500);

  // save: Save as, a new project kept on this device.
  const name = "Perf open save";
  await wait("ready to save", () => forge()?.ready && !forge().stroking, 30000);
  let t = performance.now();
  run("fg-as", name);
  await wait("a device save", () => /Saved on this device/.test(note() ?? "") && localStorage.getItem("forge:last") === forge().root, 60000);
  await frames(2);
  performance.measure("phase:save", { start: t, end: performance.now() });
  const saved = forge().root;
  await quiet(1500);

  // Away to another landscape, not measured, so the open below really replaces the world.
  run("fg-seed", "7");
  await wait("the seed-7 landscape", () => forge()?.ready && forge().root !== saved && /^Opened/.test(note() ?? ""), 60000);
  await frames(2);
  await quiet(1500);

  // open: My Worlds → the saved tile → Open world.
  const tile = T.controls.view().sections.find((s) => s.id === "my-worlds")?.items.find((i) => /^fg-tile-/.test(i.id) && String(i.label).startsWith(name));
  if (!tile) throw Error(`forge-open-save: no "${name}" tile in My Worlds`);
  t = performance.now();
  run(tile.id);
  // Choosing the tile shows its "Open world" row once the menu has been built again: wait for it to be offered.
  await wait("Open world offered", () => T.controls.view().sections.find((s) => s.id === "my-worlds")?.items.some((i) => i.id === "fg-open" && !i.hidden), 10000);
  run("fg-open");
  await wait("the saved world open", () => forge()?.ready && forge().root === saved && /^Opened/.test(note() ?? "") && note().includes(name), 60000);
  await frames(2);
  performance.measure("phase:open", { start: t, end: performance.now() });

  return {
    from: opened?.from ?? null,
    refused: opened?.refused ?? null,
    arriveEndExact: !startedReady,
    forgeLoadMs: arrived?.ms?.load ?? null,
    chunks: arrived?.chunks ?? null,
    triangles: arrived?.meshing?.triangles ?? null,
    saved,
    note: note(),
    phases: performance.getEntriesByType("measure").filter((m) => m.name.startsWith("phase:")).map((m) => `${m.name.slice(6)} ${Math.round(m.duration)} ms`),
  };
})()
