(() => {
  // A choir not shown is not worked out each frame: its matrices stand still while it is hidden.
  let top = window.__nswpTest.console.group;
  while (top.parent) top = top.parent;
  let n = 0;
  for (const c of top.children) if (c.name === "cathedral-choir" && !c.visible) { c.matrixWorldAutoUpdate = false; n++; }
  return n;
})()
