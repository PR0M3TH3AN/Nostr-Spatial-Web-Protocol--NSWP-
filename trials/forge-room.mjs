// Two isolated Chrome profiles and real local WebRTC. Only the discovery relays are stand-ins, as in room-say.mjs.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, GRAPHICS, SOFTWARE, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
setTimeout(
  () => {
    console.error("forge-room: over seven minutes, stopped: something waited with no end");
    process.exit(2);
  },
  7 * 60 * 1000,
).unref();

const WORLD = "https://forge.localhost";
const DIST = join(NSWP, "sites", "forge", "dist");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".ogg": "audio/ogg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
};
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The stand-in relay: one for everyone in the trial, nothing reaching anywhere. Everything it is sent is kept, to be
// read at the end for anything of the values.
const relay = [];
const seen = [];
const subs = new Set();
const matches = (f, e) =>
  (!f.kinds || f.kinds.includes(e.kind)) &&
  (!f.authors || f.authors.includes(e.pubkey)) &&
  (!f.since || e.created_at >= f.since) &&
  Object.entries(f).every(
    ([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])),
  );

const propsTrial = process.argv.includes("--studio-prop");
const physicsTrial = propsTrial || process.argv.includes("--physics");
// Only in this sealed test, turn the loose crate into an enamel cylinder.
// Keep the other crates and the loaded turntable for the handoff exercise.
function propScene() {
  const scene=JSON.parse(readFileSync(join(DIST,"pump-dusk.json"),"utf8"));
  const model={grip:1,next:2,parts:[{depth:500,finish:"Enamel",height:600,id:1,name:"Drum",shape:"Cylinder",width:500,x:0,y:300,yaw:0,z:0}],version:1};
  const hash=createHash("sha256").update(JSON.stringify(model)).digest("hex");
  scene.studio.models.push({hash,model,poses:[{x:4550,y:4000,z:960,yaw:0,scale:100}]});
  scene.studio.effects[21].studioBody={hash,copy:0};
  return Buffer.from(JSON.stringify(scene));
}
const item = physicsTrial && JSON.parse(readFileSync(join(NSWP, "sites/items/dart-blaster.event.json")));
// Without its files the blaster is an empty frame that never fires, and the trial would only say so 25 seconds into its end.
if (item && !existsSync(join(NSWP, "sites/grove/dist/items"))) throw new Error("Build the Grove too: the blaster's files are served from sites/grove/dist");
if (item) relay.push(item);
const browser = await pw.chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    ...(physicsTrial ? GRAPHICS : SOFTWARE),
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const visitor = async (name, storageState, invite) => {
  const ctx = await browser.newContext({ storageState, ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.__copied = text; } } });
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (m[0] === "EVENT") {
        const e = m[1];
        seen.push(JSON.stringify(e));
        if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
        ws.send(JSON.stringify(["OK", e.id, true, ""]));
        for (const s of subs)
          if (s.filters.some((f) => matches(f, e)))
            try {
              s.ws.send(JSON.stringify(["EVENT", s.id, e]));
            } catch {}
      } else if (m[0] === "REQ") {
        const filters = m.slice(2);
        for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
        subs.add({ ws, id: m[1], filters });
      } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (
      physicsTrial &&
      url.origin === "https://grove.bitblocks.network" &&
      /^\/items\/[0-9a-f]{64}\.[a-z0-9]+$/.test(url.pathname)
    ) {
      const file = join(NSWP, "sites/grove/dist", url.pathname);
      if (!existsSync(file)) return route.abort();
      return fulfill(route, {
        status: 200,
        headers: { "access-control-allow-origin": "*" },
        contentType: TYPES[extname(file)] ?? "application/octet-stream",
        body: readFileSync(file),
      });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on))
      return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, {
      status: 200,
      contentType: TYPES[extname(on)] ?? "application/octet-stream",
      headers: siteRules(DIST)(url.pathname),
      body: propsTrial && url.pathname==="/pump-dusk.json" ? propScene() : readFileSync(on),
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(invite ?? WORLD + (physicsTrial ? "/?example=pump-dusk" : "/"), { timeout: 120000 });
  for (let i = 0; i < 200 && !(await ev(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++)
    await page.waitForTimeout(300);
  const room = () => ev(() => window.__nswpTest?.state?.room ?? null).catch(() => null);
  const state = () => ev(() => window.__nswpTest.state.forge);
  const act = (id, value) => ev(([x, v]) => window.__nswpTest.controls.run(x, v), [id, value]);
  const has = (id) =>
    ev(
      (x) =>
        window.__nswpTest.controls
          .view()
          .sections.flatMap((s) => s.items)
          .some((i) => i.id === x),
      id,
    );
  return { name, ctx, page, errors, ev, room, state, act, has };
};
const until = async (ask, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await Promise.resolve()
      .then(ask)
      .catch(() => null);
    if (got || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 200));
  }
};
const others = (r) => (r?.members ?? []).filter((k) => k !== r?.self);
async function machineryTrial() {
  const a = await visitor("Operator");
  let b;
  const fx = (v) => v.ev(() => window.__forge.effects());
  const open = (v) => v.ev(() => window.__forge.canStand(0, -3.09));
  const aim = (v, x, z, p) =>
    v.ev(
      ([x, z, p]) => {
        window.__nswpTest.teleport(x, z);
        window.__nswpTest.face(0, p);
      },
      [x, z, p],
    );
  const prompt = (v) => v.ev(() => document.querySelector("#forge-use:not([hidden])")?.textContent ?? "");
  const need = async (name, test) => {
    if (!(await until(test, 25000))) {
      for (const v of [a, b])
        if (v && !v.page.isClosed()) console.error(v.name, v.errors, await fx(v), await prompt(v), await v.state());
      throw Error(name);
    }
    console.log(name);
  };
  const start = async (v) => {
    await need(v.name + " ready", async () => (await v.state())?.ready);
    await need(v.name + " in play", async () => (await fx(v)).physics && !(await v.has("fg-tab-team")));
  };
  const panel = async (v, label) => {
    await aim(v, 1.77, -1.24, -7);
    await need(label, async () => (await prompt(v)).includes(label));
    await v.page.keyboard.press("e");
  };
  await start(a);
  await panel(a, "OPEN GATE");
  await need("Host opened gate", () => open(a));
  b = await visitor("Guest");
  await need("Connected via WebRTC", async () => others(await a.room()).length && others(await b.room()).length);
  await start(b);
  await need(
    "Late player joins existing simulation",
    async () => (await fx(a)).shared?.simulating && (await fx(b)).shared?.simulating === false && (await open(b)),
  );
  check("No replayed button presses", !(await fx(b)).trace.length, (await fx(b)).trace);
  for (const v of [a,b]) await aim(v,3.02,-1.24,-7);
  const primed = async v => (await prompt(v)).includes("PRIMING");
  const idle = async v => (await prompt(v)).includes("PRIME PUMP");
  await need("Both players see Prime",async()=>await idle(a)&&await idle(b));
  const before = (await fx(a)).trace.length;
  await b.page.keyboard.down("h");
  await need("Guest primes for both",async()=>await primed(a)&&await primed(b));
  check("Remote hold never replays a press",(await fx(a)).trace.length===before,await fx(a));
  await a.page.keyboard.down("h");
  await need("Host holds too",async()=> (await prompt(a)).includes("Release H"));
  await b.page.keyboard.up("h");
  await need("Host still holds",async()=> (await prompt(b)).includes("Hold H")&&await primed(a));
  await a.page.keyboard.up("h");
  await need("Both released",async()=>await idle(a)&&await idle(b));
  const restored = async v => !!((await fx(v)).roomState & 32);
  const completions = async v => (await fx(v)).trace.filter(t => t.source === "Objective 1").length;
  check("Prime never restores water", !(await restored(a)) && !(await restored(b)), null);
  await aim(b, 2.225, -7.1, 0);
  await need("Guest reaches START PUMP", async () => (await prompt(b)).includes("START PUMP"));
  await b.page.keyboard.press("e");
  await need("Host gate and guest pump restore water for both", async () => await restored(a) && await restored(b));
  check("Only the simulator runs the room rule", (await completions(a)) === 1 && !(await completions(b)), null);
  // While the mouse steers the view no button can be clicked: the button's
  // own key opens the same page.
  const objectives = async v => {
    const button = v.page.locator('aside[aria-label="Game HUD"]').getByText("Objectives");
    await button.waitFor({ state: "visible", timeout: 8000 });
    if (await v.ev(() => !!document.pointerLockElement)) await v.page.keyboard.press("l");
    else await button.click({ timeout: 8000 });
  };
  const journal = async (v, label) => {
    const game = v.page.locator('aside[aria-label="Game HUD"]');
    await objectives(v);
    await v.page.locator("nswp-hud").getByText(label).first().waitFor({timeout: 8000});
    await v.ev(() => window.__nswpTest.hud.setOpen(false));
    await game.waitFor({ state: "visible", timeout: 8000 });
  };
  const hud = v => v.page.locator("nswp-hud");
  const click = (v, name) => hud(v).getByText(name, { exact: true }).first().click({timeout: 9000});
  const menu = async v => {
    await objectives(v);
    await hud(v).getByText("Review saved goals").first().waitFor({timeout: 9000});
  };
  await menu(b);
  await click(b, "Save completed goals · Device");
  await hud(b).getByText("Goals saved on this device.").first().waitFor({timeout: 8000});
  const storageState = await b.ctx.storageState();
  storageState.cookies = [];
  for (const s of storageState.origins) s.localStorage = s.localStorage.filter(k => k.name.startsWith("nswp:save:guest:fg-t-"));
  check("One explicit goal save", storageState.origins.flatMap(s => s.localStorage).length === 1, null);
  await b.ev(() => window.__nswpTest.hud.setOpen(false));
  await journal(b, "Open gate and start pump · Complete");
  await panel(b, "CLOSE GATE");
  await need("Guest closes both gates", async () => !(await open(a)) && !(await open(b)));
  await aim(b, 4.55, 2.38, -39);
  await need("Guest can pick up", async () => (propsTrial?/pick up prop/i:/pick up crate/i).test(await prompt(b)));
  await b.page.keyboard.press("e");
  await aim(b, 4.55, 2.38, 0);
  await need(
    "Guest lifts crate on both screens",
    async () => (await fx(a)).boxes[2]?.[1] > 5 && (await fx(b)).boxes[2]?.[1] > 5,
  );
  if (propsTrial) {
    const rendered = v => v.ev(()=>{
      let root=window.__nswpTest.console.group;
      while(root.parent)root=root.parent;
      let y=0;
      root.traverse(o=>{
        if(o.name.startsWith("forge-object-") && o.material?.name==="Enamel" && o.count===1)
          y=Math.max(y,o.instanceMatrix.array[13]);
      });
      return y;
    });
    await need("Both clients draw the rising Studio copy",async()=> (await rendered(a))>4.65 && (await rendered(b))>4.65);
  }
  await b.page.keyboard.press("e");
  await need("Crate released", async () => (await fx(a)).boxes[2]?.[1] < 4.42 && (await fx(b)).boxes[2]?.[1] < 4.42);
  await panel(a, "OPEN GATE");
  await need("Both gates open", async () => (await open(a)) && (await open(b)));
  const coord = item.kind + ":" + item.pubkey + ":" + item.tags.find((t) => t[0] === "d")[1];
  const rest = (await fx(a)).lifts[0];
  await aim(b, 3.8, 4.75, -8);
  const held = await b.ev(async (c) => {
    const hold = window.__nswpTest.hold;
    const first = await hold(c);
    return first.ok ? first : await hold(c);
  }, coord);
  if (!held.ok) throw Error(JSON.stringify(held));
  await need("Guest equipped signed blaster", () =>
    b.ev(() => JSON.stringify(window.__nswpTest.play()).includes('"running"')),
  );
  await b.page.waitForTimeout(450);
  // After a page closes, the first click only takes the mouse back.
  if (!(await b.ev(() => !!document.pointerLockElement))) {
    await b.page.mouse.click(550, 350);
    await need("Mouse steers the view again", () => b.ev(() => !!document.pointerLockElement));
    await aim(b, 3.8, 4.75, -8);
  }
  // Pressed where the mouse is: while it steers the view, a click somewhere else would turn the head first.
  await b.page.mouse.down();
  await b.page.waitForTimeout(60);
  await b.page.mouse.up();
  await need("Guest shot breaks crate and raises lift on both screens", async () => {
    const [x, y] = await Promise.all([fx(a), fx(b)]);
    return !x.boxes[1] && !y.boxes[1] && x.lifts[0] > rest + 1 && y.lifts[0] > rest + 1;
  });
  await need("Four physical boards reach both players",async()=> (await fx(a)).boards===4 && (await fx(b)).boards===4);
  await need("Turning deck and cable lift both loads on both screens",async()=>{
    const states=await Promise.all([fx(a),fx(b)]);
    return states.every(s=>s.studioTimes[0]===2800&&s.boxes[0][1]>5.5&&s.boxes[3][1]>5.5);
  });
  await b.ev(() => window.__nswpTest.hold(""));
  await a.ctx.close();
  await need(
    "Guest inherits open gate",
    async () =>
      !(await fx(b)).shared && (await open(b)) && !(await fx(b)).boxes[1] && (await fx(b)).lifts[0] > rest + 1,
  );
  await panel(b, "CLOSE GATE");
  await need("Successor controls gate", async () => !(await open(b)));
  await aim(b,6.22,-1.65,-7);
  await need("Successor inherits the raised hoist",async()=> (await prompt(b)).includes("LOWER")&&(await fx(b)).studioTimes[0]===2800);
  await b.page.keyboard.press("e");
  await need("Successor lowers Studio deck and pays out the cable",async()=>{
    const p=await fx(b);return p.studioTimes[0]===0&&p.boxes[0]?.[1]<4.45&&p.boxes[3]?.[1]<4.05;
  });
  check("Objective survives handoff without replay", await restored(b) && !(await completions(b)), await fx(b));
  const c = await visitor("Rejoined");
  await start(c);
  await need("Late arrival inherits completion with gate closed", async () =>
    (await fx(c)).shared?.simulating === false && await restored(c) && !(await open(c)));
  await journal(c, "Open gate and start pump · Complete");
  check("No objective or panel replay on arrival", !(await fx(c)).trace.length && !c.errors.length, [await fx(c), c.errors]);
  await c.ctx.close();
  await b.ctx.close();
  // All simulations have ended. A different visitor starts a fresh room
  // before the player who kept a private copy of the finished checklist.
  const d = await visitor("Fresh host");
  await start(d);
  const e = await visitor("Returning teammate", storageState);
  await start(e);
  await need("Former player rejoins a fresh run as follower", async () =>
    (await fx(d)).shared?.simulating && (await fx(e)).shared?.simulating === false);
  await menu(d);
  await menu(e);
  await click(e, "Review saved goals");
  await click(e, "Offer to host");
  await click(d, "Review teammate’s goals");
  await hud(d).getByText("Open gate and start pump · Restore").first().waitFor({timeout: 8000});
  check("Preview cannot complete goals", !(await restored(d)) && !(await restored(e)), null);
  await click(e, "Withdraw offer");
  await need("Withdrawal invalidates pending review", async () => !(await d.has("game-goals-suggestion")) &&
    !(await e.has("game-goals-cancel")) && !(await d.ev(() => window.__forge.effects().suggestedGoals)));
  await click(d, "Restore room goals");
  await hud(d).getByText("Room or offer changed. Review again.").first().waitFor({timeout: 8000});
  check("Withdrawn offer did not apply", !(await restored(d)), null);
  await click(e, "Review saved goals");
  await click(e, "Offer to host");
  await click(d, "Review teammate’s goals");
  await click(d, "Restore room goals");
  await need("Accepted checklist restored after everyone left", async () => await restored(d) && await restored(e));
  for (const v of [d,e]) {
    await hud(v).getByText("Open gate and start pump · Complete").first().waitFor({timeout:8000});
    const state = await fx(v);
    check(v.name + " keeps fresh machinery without replay", state.roomState === 32 &&
      !(await open(v)) && !state.trace.length && !v.errors.length, [state, v.errors]);
  }
  await e.ctx.close();
  await d.ctx.close();
  check("Goal offers stay off relays", !seen.some(s => s.includes("goalOffer") || s.includes("fg-t-")), null);
  check("Physics stays off relays", !seen.some((s) => s.includes("forge:physics")), null);
  check("No page errors", !a.errors.length && !b.errors.length, [...a.errors, ...b.errors]);
}
try {
  if (physicsTrial) await machineryTrial();
  else await editingTrial();
} finally {
  await browser.close();
}
async function editingTrial() {
  const a = await visitor("Host"),
    b = await visitor("Builder");
  const need = async (name, test) => {
    const ok = await until(test, 25000);
    check(name, !!ok, null);
    if (!ok) {
      for (const v of [a, b]) {
        await v.act("fg-tab-team");
        console.error(
          v.name,
          v.errors,
          (await v.state())?.team,
          await v.ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "forge")),
        );
      }
      throw Error(name);
    }
    console.log(name);
  };
  for (const v of [a, b]) {
    await need("Forge ready · " + v.name, async () => (await v.state())?.ready);
    await v.act("fg-tab-team");
    await need("Overview · " + v.name, async () => (await v.state()).overview);
  }
  const solo = async v => !(await v.room()) && !(await v.has("room-join")) && !(await v.has("room-invite")) &&
    (await v.ev(() => typeof window.__nswpTest.joinRoom === "undefined"));
  await need("No BitPortal room in either editor", async () => await solo(a) && await solo(b));
  await a.act("team-host");
  await need("Host can copy a private link", () => a.has("team-copy"));
  await a.act("team-copy");
  const invite = await until(() => a.ev(() => window.__copied));
  if (!invite || !invite.startsWith(WORLD+"/#forge-invite=")) throw Error("No invite link");
  await need("No host discovery", async () => !(await b.has("team-join-0")) && !(await b.state()).team);
  await b.ev(value=>window.__nswpTest.controls.run("team-connect",value),invite);
  await need("Host asked to approve", () => a.has("team-allow-0"));
  await need("No edit access yet", async () => (await b.state()).team === "Waiting for approval");
  await a.act("team-allow-0");
  await need("Approved", async () => (await b.state()).team.includes("Revision 0"));
  const same = async (n) => {
    const x = await a.state(),
      y = await b.state();
    return (
      x.team.includes("Revision " + n) && y.team.includes("Revision " + n) && x.ready && y.ready && x.root === y.root
    );
  };
  await b.act("fg-tab-terrain");
  await a.act("fg-tab-terrain");
  await b.act("fg-natural");
  await need("Guest paint confirmed with the same hash", () => same(1));
  await a.act("forge-add");
  await a.page.mouse.click(535, 350);
  await need("Host terrain on both clients", async () => (await same(2)) && (await b.state()).strokes === 1);
  await a.act("forge-undo");
  await need("Host selective undo on both clients", async () => (await same(3)) && (await b.state()).strokes === 0);
  await b.act("fg-tab-build");
  await b.act("fg-build-room");
  await b.page.mouse.move(453, 243);
  await b.page.mouse.down();
  await b.page.mouse.move(597, 360, { steps: 5 });
  await b.page.mouse.up();
  await need("Builder room on both clients", async () => (await same(4)) && (await a.state()).blocks === 1);
  const late = await visitor("Late editor", undefined, invite);
  await need("Late editor loaded", async () => (await late.state())?.ready);
  await late.act("fg-tab-team");
  await need("Late editor in Overview", async () => (await late.state()).overview);
  await need("Link alone grants no access", async () => await solo(late) && !(await late.state()).team && await late.has("team-accept"));
  await late.act("team-accept");
  await a.act("fg-tab-team");
  await need("Second permission request", () => a.has("team-allow-0"));
  await a.act("team-allow-0");
  await need(
    "Late replay reconstructs all four revisions",
    async () => (await late.state()).root === (await a.state()).root,
  );
  await late.act("fg-tab-lighting");
  await late.ev(() => window.__nswpTest.controls.run("fg-tune-sun", "123"));
  await need(
    "Three editors agree after relighting",
    async () => (await same(5)) && (await late.state()).root === (await a.state()).root &&
      (await a.ev(() => window.__forge.recipe().studio.sun)) === 123,
  );
  await b.act("fg-tab-terrain");
  await b.act("forge-add");
  await late.act("fg-tab-terrain");
  await late.act("forge-add");
  await Promise.all([b.page.mouse.click(405, 350), late.page.mouse.click(695, 350)]);
  await need(
    "Disjoint simultaneous strokes survive",
    async () =>
      (await same(7)) && (await late.state()).root === (await a.state()).root && (await a.state()).strokes === 2,
  );
  await b.act("forge-undo");
  await need(
    "Builder undoes only their own hill",
    async () =>
      (await same(8)) && (await late.state()).root === (await a.state()).root && (await a.state()).strokes === 1,
  );
  await late.act("fg-tab-nature");
  await late.act("fg-wind");
  await late.act("fg-wind-power", "15");
  await need(
    "Wind settings converge on all three clients",
    async () =>
      (await same(9)) &&
      (await late.state()).root === (await a.state()).root &&
      (await b.ev(() => window.__forge.wind().strength === 15)),
  );
  await need("Editing stays outside BitPortal presence", async () => await solo(a) && await solo(b) && await solo(late));
  await a.act("team-remove-0");
  await need("Access revoked", async () => !(await b.state()).team);
  await a.act("team-leave");
  await need(
    "Host ends session without losing the last revision",
    async () => !(await late.state()).team && (await late.state()).root === (await a.state()).root,
  );
  check("Late editor has no page errors", !late.errors.length, late.errors);
  check("No edits at relay", !seen.some((s) => s.includes("forge:")), null);
  check("No page errors", !a.errors.length && !b.errors.length, [...a.errors, ...b.errors]);
}
console.log(results);
if (fail.length) process.exitCode = 1;
