(async () => {
  // The frame's matrix pass (what three's renderer does first each frame: scene.updateMatrixWorld()), timed in this
  // page, rounds alternating: hidden choirs worked out as now, and left standing while hidden. Same page, same moment.
  let top = window.__nswpTest.console.group;
  while (top.parent) top = top.parent;
  const hidden = top.children.filter((c) => c.name === "cathedral-choir" && !c.visible);
  const time = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) top.updateMatrixWorld(); return (performance.now() - t) / n; };
  const now = [], still = [];
  for (let round = 0; round < 12; round++) {
    for (const c of hidden) c.matrixWorldAutoUpdate = true;
    now.push(time(20));
    for (const c of hidden) c.matrixWorldAutoUpdate = false;
    still.push(time(20));
    await new Promise((r) => setTimeout(r, 30));
  }
  for (const c of hidden) c.matrixWorldAutoUpdate = true;
  const mid = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  const r = (n) => Math.round(n * 100) / 100;
  return { hidden: hidden.length, msNow: r(mid(now)), msStill: r(mid(still)), spreadNow: [r(Math.min(...now)), r(Math.max(...now))], spreadStill: [r(Math.min(...still)), r(Math.max(...still))] };
})()
