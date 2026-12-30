// A person 1.75 m tall in a trial's picture, for the size of what stands round them. Drawn over the picture, so put them nearer than anything that could hide them.
export async function person(page) {
  await page.evaluate(() => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 60 175"); svg.style.cssText = "position:fixed;z-index:99999;visibility:visible;overflow:visible";
    svg.innerHTML = '<g fill="#c8563a"><circle cx="30" cy="12" r="12"/><rect x="12" y="27" width="36" height="62" rx="9"/><rect x="2" y="29" width="9" height="60" rx="4"/><rect x="49" y="29" width="9" height="60" rx="4"/><rect x="13" y="86" width="15" height="89" rx="4"/><rect x="32" y="86" width="15" height="89" rx="4"/></g>';
    window.__person = document.body.appendChild(svg);
  });
}
/** Where they stand, in metres on the ground's own plan. Gives [x, top, height] in the picture, and says no if they aren't in it. */
export async function stand(page, x, z) {
  const seen = await page.evaluate(([px, pz]) => {
    const f = window.__forge.theForge(), c = f.camera, V = c.position.constructor, plants = [...f.blockout.planting.batches.values()][0].parent;
    const at = plants.localToWorld(new V(px, f.groundBelow(f.recipe(), px, pz, 60), pz));
    const on = (y) => { const p = new V(at.x, at.y + y, at.z).project(c); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
    const [x, foot] = on(0), [, head] = on(1.75), tall = foot - head, s = window.__person.style;
    s.height = tall + "px"; s.width = tall * 60 / 175 + "px"; s.left = x - tall * 30 / 175 + "px"; s.top = head + "px";
    return [Math.round(x), Math.round(head), Math.round(tall)];
  }, [x, z]);
  if (!(seen[2] > 5) || seen[0] < 0 || seen[0] > 1440 || seen[1] > 900) throw Error("The person isn't in the picture: " + seen);
  return seen;
}
