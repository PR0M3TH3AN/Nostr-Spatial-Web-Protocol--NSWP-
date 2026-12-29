// The real editor and panel over the real ground shader. The page is laid out by WeasyPrint, not by a browser.
import { Window } from "happy-dom";
import { deflateSync } from "node:zlib";
const VW = Number(process.env.VW ?? 1440), VH = Number(process.env.VH ?? 860), WIDE = VW > 940;
import { setup, hills, light, png, T, S } from "./ground.ts";
const { gl, r } = setup(VW, VH);
const win = new Window({ width: VW, height: VH, url: "http://localhost/" }) as any;
// canvases that only take ImageData and copies
win.HTMLCanvasElement.prototype.getContext = function () { const c = this; return { createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData: (d: any) => { c.__pic = d; }, drawImage: (f: any) => { c.__pic = f.__pic; } }; };
const glDoc = (globalThis as any).document;
const doc = win.document; doc.createElementNS = ((old: any) => function (ns: string, n: string) { return old.call(doc, ns, n); })(doc.createElementNS);
Object.assign(globalThis, { document: doc, CSS: { escape: (s: string) => s }, requestAnimationFrame: (f: any) => { queueMicrotask(f); return 1; } });
Object.defineProperty(doc, "baseURI", { value: "http://localhost/" });
const { groundMaterial } = await import(S + "weathering.ts"), { original } = await import(S + "catalog.ts"), { layout, studio } = await import(S + "voxel/studio.ts"), { GroundRegions } = await import(S + "region-paint.ts");
const { TerrainEditor } = await import(S + "terrain-editor.ts"), { terrainPanel } = await import(S + "terrain-panel.ts");
export const mat = groundMaterial(), regions = new GroundRegions(160000);
const mesh = hills(mat, 160, 400, 26), scene = new T.Scene(); light(scene); scene.add(mesh);
export const f: any = {
  ready: true, root: "a", mode: "off", note() {}, refuse(s: string) { console.log("REFUSED", s); }, setMode(_: string, tool: any = null) { f.blockout.tool = tool; },
  *groundPoints() { yield { position: mesh.geometry.attributes.position, normal: mesh.geometry.attributes.normal }; },
  async change(s: any) { const n = layout(s, 160000); f.blockout.state = n; f.saved++; mat.paint(n.paint ?? original); if (regions.update(n.marks)) { const d = regions.data; if (d) { const t = new T.DataTexture(d, regions.side, regions.side); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; mat.regions(t, 320); } else mat.regions(null); } },
  saved: 0, blockout: { state: layout({ ...studio(), surface: "natural", paint: original }, 160000), landRadius: 6000, regionSoftness: 50, regionSet: 1, layer: "grass", tool: null, showLand(p: any) { mat.land(p); } },
};
mat.paint(original);
export const editor = new TerrainEditor(f), panel = terrainPanel(editor, { matches: WIDE, media: "(min-width:941px)" }); editor.openMaterial = () => {};
export const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 5)); };
export const root = () => panel.host.shadowRoot as any;
export const id = (n: string) => root().querySelector(`[data-id="${n}"]`);

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function uri(p: any) {
  const raw = Buffer.alloc((p.width * 4 + 1) * p.height); for (let y = 0; y < p.height; y++) Buffer.from(p.data.buffer, y * p.width * 4, p.width * 4).copy(raw, y * (p.width * 4 + 1) + 1);
  const ch = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(p.width, 0); h.writeUInt32BE(p.height, 4); h[8] = 8; h[9] = 6;
  return "data:image/png;base64," + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", h), ch("IDAT", deflateSync(raw)), ch("IEND", Buffer.alloc(0))]).toString("base64");
}
// Media rules picked by hand, :host by its element, and drawn stand-ins for form fields.
function css(text: string) {
  let out = "", i = 0;
  while (i < text.length) {
    const at = text.indexOf("@media", i); if (at < 0) { out += text.slice(i); break; }
    out += text.slice(i, at); const open = text.indexOf("{", at), q = text.slice(at, open); let d = 1, j = open + 1; for (; d; j++) d += text[j] === "{" ? 1 : text[j] === "}" ? -1 : 0;
    const on = (q.includes("not all") ? !WIDE : WIDE) && (!q.includes("max-height") || VH <= 500); if (on) out += css(text.slice(open + 1, j - 1)); i = j;
  }
  return out;
}
export function html(cam: string, scroll = 0) {
  const box = doc.createElement("div"); const src = root();
  const originals = [...src.querySelectorAll("canvas,input")], style = src.querySelector("style").textContent;
  const copy = doc.createElement("aside"); copy.id = "host"; for (const a of panel.host.attributes) copy.setAttribute(a.name, a.value);
  for (const c of src.children) if (c.tagName !== "STYLE") copy.append(c.cloneNode(true));
  [...copy.querySelectorAll("canvas,input")].forEach((c: any, n) => {
    const o = originals[n] as any;
    if (o.tagName === "CANVAS") { const i = doc.createElement("img"); i.setAttribute("src", uri(o.__pic)); if (c.closest(".plot")) i.setAttribute("style", "image-rendering:auto"); c.replaceWith(i); return; }
    const e = doc.createElement("span"); e.className = "in " + (o.type === "text" ? "typed" : o.type); for (const a of ["data-id"]) if (o.getAttribute(a)) e.setAttribute(a, o.getAttribute(a));
    if (o.type === "range") { const at = 100 * (o.value - o.min) / (o.max - o.min); e.innerHTML = `<i class="t" style="background:linear-gradient(to right,#eee ${at}%,#4a4a4a ${at}%)"></i><i class="h" style="left:calc(${at}% - ${at * .18}px)"></i>`; }
    else if (o.type === "color") e.setAttribute("style", "background:" + o.value); else { e.textContent = o.value || o.placeholder; if (!o.value) e.className += " none"; if (o.className) e.className += " " + o.className; }
    c.replaceWith(e);
  });
  const fix = css(style).replace(/\n \.value:has[^\n]*\n[^\n]*placeholder[^\n]*/, "").replace(/:host\(([^)]*)\)/g, "#host$1").replace(/:host/g, "#host").replace(/([\d.]+)dvh/g, (_, n) => VH * n / 100 + "px").replace(/([\d.]+)vh/g, (_, n) => VH * n / 100 + "px").replace(/canvas/g, "img").replace(/inset 0 0 0 1px #0005/g, "").replace(/(^|\n)\s*:is\(button,input,summary,\.edge\):focus-visible[^\n]*/g, "").replace(/--below:[^;]*;\s*--beside:[^}]*/, `--below:${process.env.TOP ?? 70}px`).replace(/position:fixed/g, "position:absolute").replace(/--side:[^;]*;/, "");
  copy.querySelectorAll("svg").forEach((v: any) => { v.outerHTML = v.outerHTML.replace(/currentColor/g, v.closest(".eye") ? "#b4b4b4" : v.closest(".grip") ? "#8a8a8a" : "#d8d8d8"); });
  box.append(copy);
  return (`<!doctype html><meta charset="utf-8"><style>@page{size:${VW}px ${VH}px;margin:0}html,body{margin:0;width:${VW}px;height:${VH}px;overflow:hidden;font-family:Inter,sans-serif}
  .bg{position:absolute;left:0;top:0;width:${VW}px;height:${VH}px}svg{overflow:visible}
  ${fix} #host{font-family:Inter,sans-serif} main{position:relative} #host main{overflow:hidden} main>*:first-child{margin-top:${-scroll}px}
  .values{width:156px;flex:none}btn{display:flex;align-items:center}.name{align-items:flex-start!important}.material,.swatch{display:block!important}.value:has(.none) .unit{visibility:hidden}.in{display:inline-block;box-sizing:border-box}.in.range{position:relative;display:block;width:100%;height:28px}.in .t{position:absolute;left:0;right:0;top:12px;height:4px;border-radius:2px}.in .h{position:absolute;top:5px;width:18px;height:18px;border-radius:9px;background:#fff}
  .value .in{flex:1;text-align:right}.none{color:#8a8a8a}.in.color{width:46px;height:28px;border-radius:7px}.in.text.text{line-height:34px}
  summary::marker{content:""} details:not([open])>*:not(summary){display:none!important}
  #host main{width:${WIDE ? 398 : VW}px}
  </style><img class="bg" src="${cam}">` + box.innerHTML).replace(/\bbutton\b/g, "btn");
}
let n = 0;
const cam = new T.PerspectiveCamera(48, VW / VH, .1, 1000);
export function view(pos = [-46, 24, 66], look = [14, 6, -12]) { cam.position.set(...pos); cam.lookAt(look[0], look[1], look[2]); }
view();
if (WIDE) cam.setViewOffset(VW, VH, 190, 0, VW, VH); else cam.setViewOffset(VW, VH, 0, VH * .27, VW, VH);
export async function shot(name: string, scroll = 0) {
  await settle(); r.render(scene, cam); const file = `${import.meta.dir}/bg${process.pid}-${n++}.png`; png(gl, VW, VH, file); if (gl.getError()) console.log("GL ERROR");
  await Bun.write(import.meta.dir + "/" + name + ".html", html("file://" + file, scroll));
  const p = Bun.spawnSync(["python3", "sheet.py", name + ".html", name + ".png", String(VW), String(VH), process.env.SCALE ?? "1.5"]); console.log(p.stdout.toString().trim(), p.stderr.toString().slice(-600));
}

// A hand on a handle: the page has no boxes here, so each element that is asked gets the one it is given.
const W2 = win;
export function hand(el: any, box: [number, number, number, number], from: [number, number], path: [number, number][], hold = false) {
  const b = { left: box[0], top: box[1], width: box[2], height: box[3], right: box[0] + box[2], bottom: box[1] + box[3] };
  for (const e of [el, root().querySelector(".plot")]) if (e) e.getBoundingClientRect = () => b;
  el.setPointerCapture = () => {};
  const go = (t: string, [x, y]: [number, number]) => { const e = new W2.PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0 }); el.dispatchEvent(e); };
  go("pointerdown", from); for (const p of path) go("pointermove", p); if (!hold) go("pointerup", path.at(-1)!); return () => go("pointerup", path.at(-1)!);
}
