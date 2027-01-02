// An isolated preview, never a change to the visitor's hands or the draft.
import * as T from "three";
import { createOwnHands, handFit, handWrist, openCover, type HeldByMe, type HandLook } from "nswp-sdk/own-hands";
import { howHeld, type HeldGrip } from "nswp-sdk/three";
import { lamp, scanner } from "../../hands/src/tools.js";
import { casting, amber, ink, zinc } from "../../hands/src/paint.js";

type Side = "left" | "right";
type Prop = "Scanner" | "Lamp" | "Rail" | "Box";
type Sample = { look: HandLook; prop: Prop; side: Side; floating: boolean };
type Fixture = Pick<HeldByMe, "model" | "size" | "grips"> & { cover?: T.Group; moving?: T.Object3D };
const looks = { work: "Leather", bulky: "Bulky", bare: "Bare" };
const props: Prop[] = ["Scanner", "Lamp", "Rail", "Box"];
export function characterFitMatrix(): Sample[] {
  const rows: Sample[] = [];
  for (const look of ["work", "bulky", "bare"] as const)
    for (const prop of props)
      for (const side of ["left", "right"] as const)
        for (const floating of [false, true]) rows.push({ look, prop, side, floating });
  return rows;
}

function rail(): Fixture {
  const model = new T.Group(), g = casting(model);
  g.box(zinc, 0, .146, 0, .08, .053, .37, .01);
  const grips: HeldGrip[] = [];
  for (const sign of [1, -1]) {
    g.box(ink, 0, .066, sign * .119, .04, .135, .04, .008);
    g.box(amber, 0, .014, sign * .119, .049, .025, .049, .004);
    grips.push({ at: [0, .069, sign * .119], close: "wrap", palm: [-sign, 0, 0], fingers: [0, 0, -1], closed: .64 });
  }
  g.finish();
  return { model, size: [.08, .173, .37], grips };
}
function box(): Fixture {
  const model = new T.Group(), g = casting(model);
  g.box(amber, 0, .071, 0, .065, .142, .076, .005);
  g.finish();
  const size: [number, number, number] = [.065, .142, .076];
  return { model, size, grips: howHeld({ size, colliders: [], aim: null }).grips };
}

export function characterHands(renderer: T.WebGLRenderer, parent: HTMLElement, back: () => void) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(51, 1, .01, 10);
  const sun = new T.DirectionalLight(0xffecd4, 2.4);
  sun.position.set(-3, 6, 4);
  scene.background = new T.Color(0x25353b);
  scene.add(camera, sun, new T.HemisphereLight(0xe0faff, 0xffcfa6, 1.7));
  const hands = createOwnHands(camera, { at: "./gloves/", sleeves: true });
  const fixtures: Record<Prop, Fixture> = { Scanner: scanner(), Lamp: lamp(), Rail: rail(), Box: box() };
  const current: Sample = { look: "work", side: "right", floating: false, prop: "Scanner" };
  const width = 384;
  const target = new T.WebGLRenderTarget(width, width, { samples: 2 });
  target.texture.colorSpace = T.SRGBColorSpace;
  const pixels = new Uint8Array(width * width * 4);
  let phase = .55, distance = .65, disposed = false, busy = false, playing = false;
  let edited: "Main" | "Latch" = "Latch";
  const corrections = new Map<string, T.Vector3>();
  function offset(point: Sample, role: string) {
    const key = [point.look,point.side,role].join("/");
    if (!corrections.has(key)) corrections.set(key, new T.Vector3());
    return corrections.get(key)!;
  }
  parent.replaceChildren();
  const wrap = document.createElement("div");
  wrap.style.cssText = "grid-column:1/-1;display:grid;gap:9px;scroll-margin-top:85px";
  parent.append(wrap);
  const style = document.createElement("style");
  style.textContent = `
    .hand-preview{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px;align-items:center}
    .hand-preview canvas{max-height:none;border-radius:12px;margin:0}
    .hand-preview output{display:block;white-space:pre-line;line-height:1.68;font:600 14px/1.7 system-ui;color:#c2ede3}
    .hand-tools{display:flex;gap:6px;flex-wrap:wrap}
    .hand-tools button,.hand-tools select,.hand-list button{font:600 14px system-ui;min-height:35px;flex:auto;padding:6px 10px;border-radius:9px;color:#fff;background:#34444a}
    .hand-tools input[type=range]{flex:1;min-width:85px;accent-color:#83dfc4}
    .hand-tools label{font:500 14px system-ui;color:#dbeae5;align-self:center;min-width:102px}
    .hand-list{display:grid;gap:4px;scroll-margin-top:95px}.hand-list button{text-align:left;grid-column:1/-1}
  `;
  wrap.append(style);
  const row = (name = "hand-tools") => {
    const node = document.createElement("div");
    node.className = name;
    wrap.append(node);
    return node;
  };
  function button(container: HTMLElement, label: string, act: () => void) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => { if (!busy) act(); };
    container.append(b);
    return b;
  }
  const top = row();
  button(top, "‹ Characters", back);
  const side = button(top, "Right hand", () => { current.side = current.side === "right" ? "left" : "right"; draw(); });
  const mode = button(top, "Desktop", () => { current.floating = !current.floating; draw(); });
  const preview = row("hand-preview");
  const canvas = document.createElement("canvas");
  canvas.dataset.handPreview = "";
  canvas.width = canvas.height = width;
  const context = canvas.getContext("2d")!, image = context.createImageData(width, width);
  const report = document.createElement("output");
  report.textContent = "Loading glove…";
  preview.append(canvas,report);
  const choices = row();
  const skins = (Object.keys(looks) as HandLook[]).map(look =>
    button(choices,looks[look],() => { current.look = look; void load(); }));
  const items = row();
  const tools = props.map(prop => button(items,prop,() => { current.prop = prop; playing = false; draw(); }));
  function slider(title: string, low: number, high: number, initial: number, unit: string, change: (value: number) => void) {
    const holder = row(), label = document.createElement("label"), input = document.createElement("input");
    input.type = "range"; input.min = String(low); input.max = String(high);
    input.setAttribute("aria-label",title);
    input.oninput = () => { if (!busy) { playing = false; change(Number(input.value)); draw(); } };
    holder.append(label,input);
    const set = (n: number) => { input.value = String(n); label.textContent = title + " " + n + unit; };
    set(initial);
    return { holder, input, set };
  }
  const time = slider("Cover",0,100,55,"%",n => phase = n / 100);
  let start = 0;
  const replay = button(time.holder,"Replay",() => {
    if (playing) { playing = false; draw(); return; }
    start = performance.now(); playing = true; tick();
  });
  slider("Distance",34,95,65," cm",n => distance = n / 100);
  const settings = row();
  const role = button(settings,"Adjust latch",() => { edited = edited === "Latch" ? "Main" : "Latch"; draw(); });
  button(settings,"Reset",() => { offset(current,edited).setScalar(0); results.replaceChildren(); draw(); });
  const sleeves = button(settings,"Sleeves",() => { hands.sleeves = !hands.sleeves; draw(); });
  button(settings,"Lighting",() => { sun.position.x *= -1; draw(); });
  const axes = (["x","y","z"] as const).map(axis =>
    slider(axis.toUpperCase(),-25,25,0," mm",n => { offset(current,edited)[axis] = n; results.replaceChildren(); }));
  const note = document.createElement("small");
  note.textContent = "Offsets apply to this glove and leading side in this preview. Floating VR simulates the primary grip. Check intersections visually.";
  wrap.append(note);
  button(row(),"Check 48 fits",() => void scan());
  const results = row("hand-list");
  const housing = [new T.Box3(new T.Vector3(-.081,.118,-.10),new T.Vector3(.081,.195,.10))];
  function pose(s: Sample, at: number) {
    const f = fixtures[s.prop], sign = s.side === "left" ? -1 : 1;
    for (const o of Object.values(fixtures)) o.model.removeFromParent();
    camera.add(f.model);
    f.model.position.set(.026*sign,-.178,-distance);
    f.model.rotation.set(.36,.48*sign,0,"YXZ");
    if (f.cover) f.cover.rotation.x = -1.97 * T.MathUtils.smoothstep(at,.4,.8);
    const held: HeldByMe = { ...f, side:s.side, tracked:s.floating, support:!s.floating };
    if (f.moving && !s.floating) held.contact = openCover(f.moving,at);
    hands.place(held,0);
    for (const part of ["Main","Latch"] as const) {
      if (part === "Latch" && !held.contact) continue;
      const wrist = handWrist(hands.object,part === "Main" ? s.side : s.side === "left" ? "right" : "left");
      if (!wrist) continue;
      const delta = offset(s,part);
      wrist.matrix.premultiply(new T.Matrix4().makeTranslation(delta.x*.001,delta.y*.001,delta.z*.001));
      wrist.matrixWorldNeedsUpdate = true;
    }
    scene.updateMatrixWorld(true);
    return handFit(hands.object,held,f.moving ? housing : undefined);
  }
  const mm = (n:number|null) => n === null ? "—" : n.toFixed(1)+" mm";
  const summary = (s:Sample) => [looks[s.look],s.prop,s.side,s.floating ? "VR" : "Desk"].join(" · ");
  function draw() {
    if (disposed || busy || renderer.xr.isPresenting || !hands.loaded) return;
    let fit = pose(current,phase);
    const original = renderer.getRenderTarget(), xr = renderer.xr.enabled;
    try {
      renderer.xr.enabled = false;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.readRenderTargetPixels(target,0,0,width,width,pixels);
    } finally {
      renderer.setRenderTarget(original);
      renderer.xr.enabled = xr;
    }
    // The first render can release Kit shader warmup. Remeasure that same
    // frame once the wrist becomes visible, even on a paused preview.
    if (fit.fallback && hands.shown) fit = pose(current,phase);
    const stride = width * 4;
    for (let i = 0; i < width; i++) image.data.set(pixels.subarray(i*stride,(i+1)*stride),(width-i-1)*stride);
    context.putImageData(image,0,0);
    const latch = current.prop === "Scanner" && !current.floating;
    if (!latch) edited = "Main";
    report.textContent = [summary(current), "Phase · "+fit.phase, "Palm · "+mm(fit.palmMm),
      "Pinch midpoint · "+mm(fit.padMm),
      "Index · "+mm(fit.indexMm), "Thumb · "+mm(fit.thumbMm),
      "Housing overlap · "+(fit.proxyIntersection === null ? "—" : fit.proxyIntersection ? "Yes" : "No"),
      fit.fallback ? "Fallback" : current.prop === "Box" ? "Inferred grip" : "Authored grip",
      current.floating ? "Off-hand untracked" : "Local preview"].join("\n");
    mode.textContent = current.floating ? "Floating VR" : "Desktop";
    side.textContent = current.side === "left" ? "Left hand" : "Right hand";
    role.textContent = "Adjust "+edited.toLowerCase();role.disabled = !latch;
    time.holder.style.display = current.prop === "Scanner" ? "flex" : "none";
    time.set(Math.round(phase*100));
    replay.textContent = playing ? "Pause" : "Replay";
    skins.forEach(b => b.setAttribute("aria-pressed",String(b.textContent === looks[current.look])));
    tools.forEach(b => b.setAttribute("aria-pressed",String(b.textContent === current.prop)));
    sleeves.setAttribute("aria-pressed",String(hands.sleeves && !current.floating));
    sleeves.disabled = current.floating;
    axes.forEach((a,i) => a.set(offset(current,edited).getComponent(i)));
  }
  let timer = 0;
  function tick() {
    clearTimeout(timer);
    if (disposed || renderer.xr.isPresenting) return;
    if (playing) {
      phase = Math.min(1,(performance.now()-start)/2000);
      if (phase === 1) playing = false;
    }
    draw();
    if (playing || !hands.shown) timer = window.setTimeout(tick,60);
  }
  async function load() {
    playing = false;
    const look = current.look;
    await hands.wear(look);
    if (disposed || current.look !== look) return;
    if (!hands.loaded || hands.look !== look) { report.textContent = "Glove unavailable"; return; }
    tick();
  }
  async function scan() {
    if (busy || !hands.shown) return;
    playing = false; busy = true; results.replaceChildren();
    try {
      for (const s of characterFitMatrix()) {
        if (disposed || renderer.xr.isPresenting) return;
        if (s.look !== hands.look) await hands.wear(s.look);
        if (disposed || renderer.xr.isPresenting) return;
        let frame = .55;
        let fit = hands.look === s.look ? pose(s,frame) : null;
        if (fit && s.prop === "Scanner" && !s.floating) {
          for (const t of [.4,.47,.62,.7,.79]) {
            const candidate = pose(s,t);
            if (candidate.proxyIntersection && !fit.proxyIntersection ||
                candidate.proxyIntersection === fit.proxyIntersection && (candidate.padMm ?? 0) > (fit.padMm ?? 0)) {
              frame = t;
              fit = candidate;
            }
          }
        }
        const label = !fit || fit.fallback ? "Unavailable" : "Palm "+mm(fit.palmMm)+" · Pinch "+mm(fit.padMm)+(fit.proxyIntersection ? " · Overlap" : "");
        const b = button(results,summary(s)+" · "+label,() => {
          Object.assign(current,s); phase = frame; void load(); wrap.scrollIntoView({block:"start"});
        });
        if (!fit || fit.fallback || fit.proxyIntersection || (fit.palmMm??0)>2 || (fit.padMm??0)>5) b.style.color = "#ffba79";
      }
    } finally {
      busy = false;
      if (!disposed) {
        await load();
        if (!disposed) results.scrollIntoView({ block: "start" });
      }
    }
  }
  void load();
  return {
    dispose() {
      disposed = true;
      clearTimeout(timer);
      hands.dispose();target.dispose();
      for (const f of Object.values(fixtures)) f.model.traverse(o => {
        if (!(o instanceof T.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) { m.map?.dispose(); m.dispose(); }
      });
      wrap.remove();
    }
  };
}
