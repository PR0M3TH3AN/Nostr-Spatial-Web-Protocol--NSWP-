import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, LinearFilter } from "three";
import { corners, gauge, pigments, type GamePiece, type GameView, type GameLayout } from "./ui/game-layout.js";
import { addViewCover, type ViewBox } from "./view-covers.js";

export type GameButton = { id: string; key?:string; label: string; selected?: boolean; press: () => void };
type Move = (id: GamePiece["id"], slot: GamePiece["slot"]) => void;
const css = [
  ":host{position:fixed;inset:max(64px,env(safe-area-inset-top)) max(82px,env(safe-area-inset-right)) max(157px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));display:grid;grid-template:1fr 1fr/1fr 1fr;gap:10px;z-index:9;pointer-events:none;color:#faf9ec;font:600 calc(14px * var(--scale,1))/1.25 system-ui;letter-spacing:.01em}",
  ":host([hidden]),[hidden]{display:none!important}:host([data-preview]){right:440px;bottom:154px;top:86px;border:1px dashed #fff9;background:#0b262530;padding:10px;border-radius:22px}",
  ":host([data-preview])::after{content:'HUD   /   PREVIEW';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font:700 11px monospace;letter-spacing:.17em;background:#102c29e0;padding:7px 13px;border-radius:24px}",
  "section{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;min-height:0}section:nth-of-type(even){align-items:flex-end}section:nth-of-type(n+3){justify-content:flex-end}",
  "article,button{border:1px solid #b5eed13d;background:#102825f2;box-shadow:0 3px 10px #061c2040;border-radius:15px;box-sizing:border-box;color:inherit;max-width:100%}",
  "article{width:15em;padding:.65em .9em .8em;font-variant-numeric:tabular-nums}article[data-size=small]{font-size:.85em}article[data-size=large]{font-size:1.18em}",
  "header{display:flex;align-items:center;gap:.45em}b{color:var(--ink);font-weight:650;white-space:nowrap}span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}i{font-style:normal;color:var(--ink);font-size:1.1em}",
  "div{margin-top:.48em;border-radius:8px;background:#e0fff227;overflow:hidden}em{display:block;height:.43em;background:var(--ink);border-radius:8px;transform-origin:left}div.segment{background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),#102825 0 10%),#e0fff227}div.segment em{background:repeating-linear-gradient(90deg,var(--ink) 0 calc(10% - 2px),transparent 0 10%)}",
  "nav{display:flex;align-items:center;gap:5px;max-width:100%;overflow:auto;overscroll-behavior:contain;pointer-events:auto;scrollbar-width:thin;scrollbar-color:#99c0af #132827;scroll-snap-type:x proximity}",
  "button{font:inherit;padding:.6em .88em;cursor:pointer;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:44px;scroll-snap-align:start;border-color:var(--ink)}button:is(:focus-visible,:hover,[aria-pressed=true]){background:var(--ink);color:#152e29;outline:none}",
  ":host([data-preview]) article{pointer-events:auto;touch-action:none;cursor:grab}:host([data-preview]) article:focus-visible{outline:2px solid #fff}",
  "@media(max-width:780px){:host{inset:106px 10px 150px;font-size:12px}:host([data-preview]){inset:8px 71px auto 8px;height:145px;z-index:12;padding:5px;font-size:10px;gap:4px}:host([data-preview]) article{padding:4px 8px}:host([data-preview]) button{min-height:32px}:host([data-preview])::after{display:none}}",
  "@media(max-height:500px){:host{inset:68px 80px 82px;font-size:11px}:host([data-preview]){inset:6px min(430px,55vw) 78px 5px;height:auto}article{padding:4px 9px}}",
  // Keep both corners usable when several actions share a slot. Reserve
  // the middle for the reticle and the bottom edge for touch controls.
  ":host(:not([data-preview])){inset:max(66px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(100px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));grid-template:repeat(2,minmax(0,1fr))/repeat(2,minmax(0,1fr));font-size:clamp(12px,calc(14px * var(--scale,1)),18px)}",
  ":host(:not([data-preview])) nav{flex-wrap:wrap;max-height:100%;scroll-snap-type:y proximity}:host(:not([data-preview])) section:nth-of-type(even) nav{justify-content:flex-end}",
  "button[data-key]::before{content:attr(data-key);display:inline-block;font:600 .86em monospace;padding:.16em .33em;margin-right:.5em;border:1px solid currentColor;border-radius:5px;opacity:.8}",
  "@media(pointer:coarse),(max-width:940px){button[data-key]::before{display:none}}",
  "@media(max-width:940px),(max-height:530px){:host(:not([data-preview])){inset:max(67px,env(safe-area-inset-top)) 8px max(98px,env(safe-area-inset-bottom));font-size:clamp(11px,calc(12px * var(--scale,1)),14px);gap:5px}:host(:not([data-preview])) button{padding:.38em .55em;min-height:40px;max-width:100%}:host(:not([data-preview])) article{padding:5px 7px}:host(:not([data-preview])) section{gap:4px}}",
  "@media(max-height:530px){:host(:not([data-preview])){inset:58px 76px 42px;grid-template-rows:1fr 1fr}:host(:not([data-preview])) article{padding:3px 6px}:host(:not([data-preview])) button{min-height:36px}:host(:not([data-preview])) nav{gap:3px}}",
].join("");
const icon = { health: "✚", stamina: "ϟ", other: "◉" };
function meter(piece: GamePiece, move?: Move) {
  const el = document.createElement("article"),
    head = document.createElement("header"),
    symbol = document.createElement("i"),
    name = document.createElement("span"),
    num = document.createElement("b"),
    track = document.createElement("div"),
    fill = document.createElement("em");
  el.dataset.id = piece.id;
  el.dataset.size = piece.size;
  name.textContent = piece.label;
  head.append(symbol, name, num);
  track.append(fill);
  track.classList.toggle("segment", !!piece.segments);
  el.append(head, track);
  el.setAttribute("role", "meter");
  el.setAttribute("aria-label", piece.label);
  if (move) {
    el.tabIndex = 0;
    el.title = "Drag to a corner or press Enter to move";
    el.onkeydown = (e) => {
      if (e.key === "Enter") move(piece.id, corners[(corners.indexOf(piece.slot) + 1) % 4]);
    };
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      e.stopPropagation();
    };
    el.onpointerup = (e) => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      const box = (el.getRootNode() as ShadowRoot).host.getBoundingClientRect();
      move(
        piece.id,
        corners[(e.clientY > box.y + box.height / 2 ? 2 : 0) + (e.clientX > box.x + box.width / 2 ? 1 : 0)],
      );
    };
  }
  let last = "";
  return {
    el,
    update(view: GameView) {
      const v = gauge(piece, view);
      if (el.hidden === !!v) el.hidden = !v;
      if (!v || v.text === last) return;
      last = v.text;
      el.style.setProperty("--ink", v.low ? "#ffab82" : pigments[piece.style]);
      num.textContent = (v.low ? "Low " : "") + v.text;
      symbol.textContent = v.low ? "⚠" : icon[piece.id as keyof typeof icon];
      fill.style.transform = piece.segments ? "" : "scaleX(" + v.percent / 100 + ")";
      if (piece.segments) fill.style.clipPath = "inset(0 " + (100 - v.percent) + "% 0 0)";
      el.setAttribute("aria-valuenow", String(v.percent));
      el.setAttribute("aria-valuetext", num.textContent);
    },
  };
}
function strip() {
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Game actions");
  nav.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const list = [...nav.querySelectorAll("button")];
      list[
        (list.indexOf(e.target as HTMLButtonElement) + (e.key === "ArrowRight" ? 1 : -1) + list.length) % list.length
      ]?.focus();
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === "Escape") {
      (e.target as HTMLElement).blur();
      e.stopPropagation();
    }
  };
  nav.onwheel = (e) => {
    if (nav.scrollWidth > nav.clientWidth && e.deltaY) {
      nav.scrollLeft += e.deltaY;
      e.preventDefault();
      e.stopPropagation();
    }
  };
  return nav;
}
/**
 * Where a game's buttons stand along the foot of the view, a box for each row of them as it is seen: what the lines said
 * over the view keep clear of. Buttons in the upper half are nowhere near those lines and are left out: a line can't
 * stand above them. `rows` is each row's own box, which cuts off what is scrolled out of it, and its buttons'.
 */
export function gameButtonsAtFoot(rows: readonly { row: ViewBox; buttons: readonly ViewBox[] }[], tall: number): ViewBox[] {
  return rows.flatMap(({ row, buttons }) => {
    const seen = buttons.filter((b) => b.width > 0 && b.height > 0 && b.x < row.x + row.width && b.x + b.width > row.x && b.y < row.y + row.height && b.y + b.height > row.y);
    if (!seen.length) return [];
    const x = Math.max(row.x, Math.min(...seen.map((b) => b.x)));
    const y = Math.max(row.y, Math.min(...seen.map((b) => b.y)));
    const width = Math.min(row.x + row.width, Math.max(...seen.map((b) => b.x + b.width))) - x;
    const height = Math.min(row.y + row.height, Math.max(...seen.map((b) => b.y + b.height))) - y;
    return y > tall / 2 ? [{ x, y, width, height }] : [];
  });
}
/** One optional presentation per local player. Call update on changes or a bounded clock. */
export function createGameHud(layout: GameLayout, move?: Move) {
  const host = document.createElement("aside");
  host.hidden = true;
  host.setAttribute("aria-label", "Game HUD");
  host.toggleAttribute("data-preview", !!move);
  const root = host.attachShadow({ mode: "open" }),
    style = document.createElement("style");
  style.textContent = css;
  root.append(style);
  const slots = corners.map(() => {
    const el = document.createElement("section");
    root.append(el);
    return el;
  });
  const meters = layout.pieces
    .filter((p) => p.value)
    .map((p) => {
      const m = meter(p, move);
      slots[corners.indexOf(p.slot)].append(m.el);
      return m;
    });
  const strips = slots.map((s) => {
    const n = strip();
    s.append(n);
    return n;
  });
  const controls = new Map<string, HTMLButtonElement>();
  for (const event of ["pointerdown", "pointerup", "click", "mousedown", "touchstart", "touchend"])
    host.addEventListener(event, (e) => e.stopPropagation());
  document.body.append(host);
  // A line said over the view never lies on a button of the game's: said as a `card`, which only those lines keep clear
  // of, so what the visitor holds stays where it is. In a preview nothing is pressed.
  const stopCover = move
    ? () => {}
    : addViewCover(() => (host.hidden ? [] : gameButtonsAtFoot(strips.map((n) => ({ row: n.getBoundingClientRect(), buttons: [...n.children].map((b) => b.getBoundingClientRect()) })), innerHeight)), "card");
  let panel: Mesh<PlaneGeometry, MeshBasicMaterial> | undefined,
    ctx: CanvasRenderingContext2D | undefined,
    signature = "";
  function hide() {
    if (!host.hidden) host.hidden = true;
    if (panel) panel.visible = false;
  }
  function destroy() {
    stopCover();
    host.remove();
    panel?.removeFromParent();
    panel?.material.map?.dispose();
    panel?.material.dispose();
    panel?.geometry.dispose();
  }
  function update(view: GameView, buttons: GameButton[], xr: boolean, arm?: Group, scale = 1) {
    if (xr) {
      if (!host.hidden) host.hidden = true;
      if (!arm?.visible) {
        if (panel) panel.visible = false;
        return;
      }
      const lines = layout.pieces
        .filter((p) => p.value)
        .map((p) => ({ p, v: gauge(p, view) }))
        .filter((l) => l.v);
      const hint = buttons.length ? "Game  ›  " + buttons.slice(0,2).map(b=>b.label).join("  ·  ")+(buttons.length>2?"  …":"") : "";
      if (!lines.length && !hint) {
        if (panel) panel.visible = false;
        return;
      }
      if (!panel) {
        const canvas = document.createElement("canvas");
        canvas.width = 448;
        canvas.height = 248;
        ctx = canvas.getContext("2d")!;
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
        panel = new Mesh(
          new PlaneGeometry(0.21, 0.116),
          new MeshBasicMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
            fog: false,
          }),
        );
        panel.name = "game-wrist";
        panel.position.y=.013;
        panel.renderOrder = 29;
        arm.add(panel);
      }
      panel.visible = true;
      const key = hint+"|"+lines.map(({ p, v }) => p.id + v!.text).join("|");
      if (signature === key) return;
      signature = key;
      const g = ctx!;
      g.clearRect(0, 0, 448, 248);
      g.fillStyle = "#102825";
      g.beginPath();
      const height = lines.length*64 + (hint?56:0);
      g.roundRect(0,248-height,448,height,22);
      g.fill();
      lines.forEach(({ p, v }, i) => {
        const y = 248-height+64*i;
        g.font = "bold 28px sans-serif";
        g.fillStyle = "#fff";
        g.textAlign = "left";
        g.fillText(p.label, 16, y + 33, 252);
        g.fillStyle = v!.low ? "#ffab82" : pigments[p.style];
        g.textAlign = "right";
        g.fillText((v!.low ? "! Low " : "") + v!.text, 432, y + 33, 156);
        g.fillRect(16, y + 44, (416 * v!.percent) / 100, 9);
        if (p.segments) {
          g.fillStyle = "#102825";
          for (let j = 1; j < 10; j++) g.fillRect(16 + 41.6 * j, y + 44, 4, 9);
        }
      });
      if(hint){
        g.fillStyle="#c9f6e7";
        g.textAlign="left";
        g.font="bold 25px sans-serif";
        g.fillText(hint,16,228,416);
      }
      panel.material.map!.needsUpdate = true;
      return;
    }
    if (panel) panel.visible = false;
    if (host.hidden) host.hidden = false;
    host.style.setProperty("--scale", String(scale));
    for (const m of meters) m.update(view);
    for (const [id, b] of controls)
      if (!buttons.some((x) => x.id === id)) {
        b.remove();
        controls.delete(id);
      }
    const next = [0, 0, 0, 0];
    for (const a of buttons) {
      const p = layout.pieces.find((p) => p.id === a.id) ?? layout.pieces.find((p) => p.id === "toolbar");
      const index = p ? corners.indexOf(p.slot) : 2,
        nav = strips[index];
      let b = controls.get(a.id);
      if (!b) {
        b = document.createElement("button");
        b.dataset.id = a.id;
        controls.set(a.id, b);
      }
      const before = nav.children[next[index]++];
      if (b !== before) nav.insertBefore(b, before ?? null);
      if (b.textContent !== a.label) b.textContent = a.label;
      if(a.key){
        b.dataset.key=a.key;
        b.setAttribute("aria-keyshortcuts",a.key);
      } else {
        delete b.dataset.key;
        b.removeAttribute("aria-keyshortcuts");
      }
      b.setAttribute("aria-label",a.label);
      b.title=a.label;
      b.onclick = a.press;
      b.style.setProperty("--ink", pigments[p?.style ?? "mint"]);
      b.style.fontSize = p?.size === "large" ? "1.16em" : p?.size === "small" ? ".88em" : "1em";
      if (a.selected !== undefined && b.getAttribute("aria-pressed") !== String(a.selected))
        b.setAttribute("aria-pressed", String(a.selected));
    }
  }
  return { update, hide, destroy };
}
