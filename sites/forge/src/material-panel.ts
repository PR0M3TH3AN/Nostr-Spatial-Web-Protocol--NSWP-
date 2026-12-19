import { stepped } from "./slider-steps.js";
// The left rail stays put while the selected channel scrolls. Actions and
// current values still come from the same controls as the wrist.
export const materialStyles = `
 :host([data-workbench]){width:min(505px,calc(100vw - 110px));height:min(645px,calc(100dvh - 190px));max-height:calc(100dvh - 190px);bottom:auto;border-radius:10px}
 :host([data-workbench]) main{display:grid;grid-template-columns:132px minmax(0,1fr);padding:0;min-height:0;flex:1;overflow:hidden}
 .channels,.properties{overflow-y:auto;scrollbar-width:thin;scrollbar-color:#555 transparent;overscroll-behavior:contain;min-width:0}
 .channels{padding:8px;background:#181818;border-right:1px solid #414141}
 .channels button,.properties button{display:block;width:100%;margin:2px 0;min-height:31px;padding:5px 9px;font-size:12px;border-radius:5px}
 .channels button{background:transparent;display:flex;align-items:center;gap:7px}
 .channels button:hover{background:#373737}
 .channels button[aria-pressed=true]{background:#eee;color:#161616;font-weight:650}
 .channels button[data-id=fg-mat-back]{background:#2d2d2d;margin-bottom:8px}
 .channels button:not([data-id=fg-mat-preview],[data-id=fg-mat-back])::before{content:"";width:6px;height:6px;transform:rotate(45deg);border:1px solid currentColor;opacity:.65;flex:none}
 .channels button[aria-pressed=true]::before{background:currentColor}
 .channels button[data-id=fg-mat-preview]{display:flex;flex-direction:column;padding:5px 0 10px;color:#ccc;font-size:11px;border-bottom:1px solid #444}
 .channels canvas{margin:0}
 .properties h3{margin:8px 0 10px;padding:10px 0 0}
 .properties :is([data-id=fg-mat-clear],[data-id=fg-natural]){margin-top:12px}
 @media(max-height:720px){
   .channels button{min-height:27px;margin:1px 0;padding:3px 8px}
   .channels button[data-id=fg-mat-preview]{padding:0 0 5px}
 }
 .properties{background:#262626;padding:10px 13px 18px;font-variant-numeric:tabular-nums}
 .properties button[data-id=fg-mat-slot]{background:#171717;font-weight:600;padding:9px 10px;margin-bottom:12px}
 .properties label{font-size:12px;color:#ddd;margin:8px 0 3px}
 .properties input[type=range]{height:20px;min-height:0;margin:0;padding:0;accent-color:#ededed}
 .properties button:is([data-id^=fg-mat-road-type-],[data-id=fg-mat-road-plain]){display:inline-block;width:31.3%;margin:3px 1%;padding:6px 2px;text-align:center;font-size:12px}
 .properties button:is([data-id^=fg-mat-ground-set-],[data-id=fg-mat-ground-new]){display:inline-block;width:23%;margin:3px 1%;padding:6px 2px;text-align:center;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .properties button[data-id^=fg-mat-road-turn-]{display:inline-block;width:31.3%;margin:3px 1%;padding:6px 2px;text-align:center;font-size:12px}
 .properties button[data-id^=fg-mat-road-line-]{display:inline-block;width:48%;margin:3px 1%;font-size:12px}
 .properties button:is([data-id=fg-mat-road-preview],[data-id=fg-mat-ground-chart]){display:flex;flex-direction:column;align-items:flex-start;gap:4px;background:#171717}
 .properties button:is([data-id=fg-mat-road-preview],[data-id=fg-mat-ground-chart]) canvas{width:100%;max-width:240px;height:auto;margin:0}
 .properties button:is([data-id^=fg-mat-pick-],[data-id^=fg-mat-starter-]){display:inline-block;vertical-align:middle;width:48%;margin:3px 1%;padding:7px 5px;font-size:12px}
 .properties button[data-id^=fg-mat-l-pick-]{border-left:3px solid #777}
 .properties button[data-id=fg-mat-l-map]{display:flex;align-items:center;gap:6px}
 .properties .hsv{display:grid;grid-template-columns:32px 1fr 48px;gap:8px;align-items:center;margin:10px 0}
 .hsv input{appearance:none;width:100%;cursor:ew-resize;border-radius:4px}
 .hsv input::-webkit-slider-thumb{appearance:none;width:6px;height:20px;border:1px solid #222;border-radius:2px;background:white;box-shadow:0 0 0 1px #fff}
 .hsv output{text-align:right}
 .properties details{margin-top:14px;border-top:1px solid #474747;padding:12px 0}
 .properties summary{cursor:pointer;color:#ddd}
 @media(max-width:620px){
   :host([data-workbench]){width:calc(100vw - 16px);height:calc(100dvh - 102px);max-height:calc(100dvh - 102px)}
   :host([data-workbench]) main{grid-template-columns:112px minmax(0,1fr)}
   .channels{padding:3px}.channels button{font-size:11px;padding:5px}
   .properties{padding:7px}.properties button[data-id^=fg-mat-pick-]{width:100%}
 }
`;

const pendingHue = new Map<string, number>();
function colorEditor(input: HTMLInputElement, slot: string) {
  const rgb = [1, 3, 5].map((i) => parseInt(input.value.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb,
    v = Math.max(...rgb),
    d = v - Math.min(...rgb);
  const hue = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  const hsv = [Math.round((360 + hue * 60) % 360), Math.round(v ? (100 * d) / v : 0), Math.round(100 * v)];
  // Gray and black have no hue. Keep the intended value while saturation or
  // brightness is zero so the next slider can bring it back.
  if (!d) hsv[0] = pendingHue.get(slot) ?? 0;
  const box = document.createElement("div");
  const tracks = ["Hue", "Saturation", "Brightness"].map((name, i) => {
    const label = document.createElement("label"),
      range = document.createElement("input"),
      out = document.createElement("output");
    label.className = "hsv";
    range.type = "range";
    range.max = i ? "100" : "360";
    range.value = String(hsv[i]);
    range.setAttribute("aria-label", name);
    const value = () => {
      out.value = range.value + (i ? "%" : "°");
    };
    value();
    range.oninput = () => {
      hsv[i] = range.valueAsNumber;
      value();
      draw();
      const [h, s, v] = hsv;
      input.value =
        "#" +
        [5, 3, 1]
          .map((n) => {
            const k = (n + h / 60) % 6;
            return Math.round(2.55 * v * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) + 1e-8)
              .toString(16)
              .padStart(2, "0");
          })
          .join("");
    };
    range.onchange = () => {
      pendingHue.set(slot, hsv[0]);
      range.blur();
      input.dispatchEvent(new Event("change"));
    };
    // The label names the track itself, not the step button that now comes first.
    range.id = "hsv-" + slot + "-" + i;
    label.htmlFor = range.id;
    label.append(["H", "S", "B"][i], stepped(range, name), out);
    box.append(label);
    return range;
  });
  function draw() {
    const hue = "hsl(" + hsv[0] + " 100% 50%)";
    tracks[0].style.background = "linear-gradient(to right,red,#ff0,lime,cyan,blue,magenta,red)";
    tracks[1].style.background = "linear-gradient(to right,#fff," + hue + ")";
    tracks[2].style.background = "linear-gradient(to right,#000," + hue + ")";
  }
  draw();
  input.after(box);
}

export function organizeMaterial(main: HTMLElement, stack: boolean, shared: boolean, scroll: number) {
  const rail = document.createElement("div"),
    panel = document.createElement("div");
  rail.className = "channels";
  panel.className = "properties";
  rail.setAttribute("role", "group");
  rail.setAttribute("aria-label", "Material channels");
  const take = (id: string) => main.querySelector<HTMLButtonElement>('button[data-id="fg-mat-' + id + '"]');
  const slot = take("slot");
  if (!slot) return;
  panel.append(slot);
  const preview = take("preview");
  if (preview) rail.append(preview);
  const back = take("back");
  if (back) rail.append(back);
  const channels = ["color", "road", "ground", "pattern", "noise", "bump", "reflect", "preset"].map((key) => take("channel-" + key));
  for (const b of channels) if (b) rail.append(b);
  for (const [id, label, active] of [
    ["layers", "Layers", stack],
    ["library", "Library", shared],
    ["fx-Glass","Glass",false],["fx-Maps","Maps",false],
  ] as const) {
    const b = take(id);
    if (!b) continue;
    b.title = b.textContent ?? label;
    b.textContent = label;
    b.setAttribute("aria-pressed", String(active));
    rail.append(b);
  }
  const reset = take("clear");
  const more = document.createElement("details"),
    title = document.createElement("summary");
  title.textContent = "Terrain rules";
  more.append(title);
  const natural = main.querySelector<HTMLButtonElement>('[data-id="fg-natural"]');
  natural?.remove();
  let terrain = false;
  for (const el of [...main.children]) {
    if (el.tagName === "H3") {
      terrain = el.textContent === "Terrain rules";
      continue;
    }
    if (el.tagName === "NAV" || el === take("open") || el === reset) continue;
    (terrain ? more : panel).append(el);
  }
  const base = panel.querySelector<HTMLInputElement>('[data-id="fg-mat-color"]');
  const selected = channels.find((b) => b?.getAttribute("aria-pressed") === "true");
  if (selected) {
    const h = document.createElement("h3");
    h.textContent = selected.textContent;
    slot.after(h);
  }
  if (base) colorEditor(base, slot.textContent ?? "");
  if (reset) panel.append(reset);
  if (natural) panel.append(natural);
  if (more.children.length > 1) {
    more.open = main.dataset.rules === "true";
    more.ontoggle = () => {
      if (more.isConnected) main.dataset.rules = String(more.open);
    };
    panel.append(more);
  }
  main.replaceChildren(rail, panel);
  panel.scrollTop = scroll;
}
