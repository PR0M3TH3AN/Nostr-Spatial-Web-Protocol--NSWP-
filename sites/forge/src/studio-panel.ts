import { precision, precisionWords } from "./ux-precision.js";
import type { UiItemView } from "nswp-sdk/ui";
import { letGo } from "./list-keys.js";
import { MIXED, numberGesture, scrubNumber, studioSlider } from "./studio-controls.js";

// Keep the selection above long tool lists, also on a narrow sheet. The
// anchor uses the outline colour on the stand; cyan is the mesh highlight.
export const studioStyle = `
:host([data-studio]) main{scroll-padding-top:76px}
:host([data-studio]) header b{display:none}
:host([data-studio]) header{gap:6px;padding-inline:9px}
.studio-jump{width:7.5em;min-width:0;min-height:32px;background:#323232;color:inherit;border:1px solid #555;border-radius:5px;font:500 12px system-ui;color-scheme:dark}
.studio-jump:focus-visible,:host([data-studio]) main h3:focus-visible{outline:2px solid white}
@media(pointer:coarse){.studio-jump{min-height:44px}}
:host([data-studio]) main h3{font:600 13px/1.4 system-ui;text-transform:none;letter-spacing:0;color:#ddd;border-top:1px solid #414141;padding:9px 0 3px;margin:9px 0 3px}
:host([data-studio]) main>button,.studio-choice button,.studio-choice select,.studio-number input,.studio-number button{
  min-height:32px;border-radius:5px;font-size:12px;padding:4px 6px;box-sizing:border-box}
:host([data-studio]) main>button{margin:2px 0}
:host([data-studio]) main>button[data-pair]{display:inline-block;vertical-align:middle;text-align:center;width:49%;margin-inline:.5%}
:host([data-studio]) main>button[data-mode]{display:inline-block;text-align:center;vertical-align:middle;width:24%;margin-inline:.5%;padding-inline:0}
:host([data-studio]) main>button[aria-pressed=true],.studio-choice button[aria-pressed=true]{background:#62fff2;color:#112626;font-weight:650}
.studio-selection{position:sticky;top:-6px;z-index:2;padding:6px 4px;background:#202020;box-shadow:0 1px #555;color:#ffe4ab;font-weight:650;overflow-wrap:anywhere}
.studio-selection small{display:block;color:#ddd;font:500 12px/1.4 system-ui;font-variant-numeric:tabular-nums}
.studio-choice,.studio-number{display:flex;align-items:center;gap:3px;margin:3px 0;font-size:12px;font-variant-numeric:tabular-nums}
.studio-choice>span{flex:0 1 30%;overflow-wrap:anywhere}
.studio-choice button,.studio-choice select{flex:1;min-width:0;padding-inline:2px;text-align:center}
.studio-choice select{background:#323232;color:inherit;border:1px solid #555;text-align:left;color-scheme:dark}
.studio-choice select:focus-visible{outline:2px solid white}
.studio-number{flex-wrap:wrap}
.studio-readout{display:grid;align-items:center;cursor:ew-resize}
.studio-readout>span,.studio-readout>input[type=number]{grid-area:1/1}
.studio-number .studio-readout input[type=number]{width:10ch;cursor:ew-resize;touch-action:pan-y}
.studio-readout span{pointer-events:none;text-align:right;padding:0 5px;white-space:nowrap;font-size:13px}
.studio-number .studio-readout:not(:focus-within) input[type=number],.studio-number[data-drag] .studio-readout input[type=number]{color:transparent;caret-color:transparent}
.studio-number:not([data-drag]) .studio-readout:focus-within span{visibility:hidden}
.studio-number:not([data-drag]) .studio-readout:focus-within input{cursor:text}
.studio-number label{flex:1;min-width:36px;margin:0;padding:7px 2px;color:#eee;cursor:ew-resize;user-select:none;touch-action:pan-y}
.studio-number label::after{content:" ↔";color:#aaa}
.studio-number input[type=number]{width:7ch;padding-inline:2px;text-align:right;appearance:textfield;touch-action:pan-y;font-variant-numeric:tabular-nums}
.studio-number input::-webkit-inner-spin-button,.studio-number input::-webkit-outer-spin-button{appearance:none}
.studio-number [aria-invalid=true]{border-color:#ffa192}
.studio-number small{width:2.3em;color:#ccc;font-size:11px;text-align:center}
.studio-number button{width:30px;padding:0;text-align:center;font-size:17px}
.studio-number input[type=range]{width:100%;accent-color:#6ae5cc;cursor:ew-resize;padding:0;margin:0;min-height:20px;background:none;touch-action:pan-y}
.studio-number[data-drag] label,.studio-number:focus-within label{color:#62fff2}
.studio-number[data-axis=X] label::first-letter{color:#ffada4}
.studio-number[data-axis=Y] label::first-letter{color:#a0e6b7}
.studio-number[data-axis=Z] label::first-letter{color:#a8caff}
:host([data-studio]) .studio-help{margin:4px 0 6px;font-size:12px;color:#ccc}
@media(pointer:coarse),(max-width:620px){
  :host([data-studio]) main>button,.studio-choice button,.studio-choice select,.studio-number input,.studio-number button{min-height:44px}
  .studio-number button{width:40px}
  .studio-number label{padding-block:13px}
  .studio-number input[type=number],.studio-choice select{font-size:16px}
  .studio-number input[type=range]{min-height:40px}
  .studio-selection{top:-10px}
}
`;

const groups = [
  ["", /^(ruler|pick-part|selected|group-(up|part|enter|root)|prev|next|import-status)$/],
  ["Transform", /^(adjust-|move$|pick-grid|import-(direction|offset|stretch)$)/],
  ["Mesh", /^mesh-/],
  ["Parts", /^(pick-(finish|shape)|copy|delete|add)$/],
  ["Groups", /^group-/],
  ["Solids", /^solid-/],
  ["Materials & FX", /^surface-/],
  ["Paint & finish", /^import-(paint|color-|radius|brass|iron|porcelain)/],
  ["View", /^(zoom|orbit|recenter|import-orbit)$/],
  ["Placement", /^(physics|place|turn|scale|recall|remove-last|version)$/],
  ["Hand grip", /^(held|handle|grip|action-.+)$/],
  ["Account", /^(private|open|sync)$/],
  ["Import GLB", /^(import|import-files|example-tidekeeper)$/],
  ["Files", /^(import-(name|private|download|review|publish|cancel|keep|close)|title|terms|save|load|export|glb-note|cost|name|public|review|cancel)$/],
] as const;

// Keep programmatic and wrist actions registered. Only omit their repeated
// desk buttons when the equivalent direct control is actually installed.
export function studioGroups(items: UiItemView[]) {
  const byId = new Map(items.filter(i=>i.id.startsWith("fg-studio-")).map(i=>[i.id.slice(10),i]));
  const order = groups.map(([title])=>title);
  // In element mode the local axis belongs before whole-part transforms.
  if (byId.has("mesh-offset")) [order[1],order[2]] = [order[2],order[1]];
  else if (byId.has("import")) order.splice(1,0,...order.splice(order.indexOf("Import GLB"),1));
  const buckets = new Map<string, UiItemView[]>(order.map(title=>[title,[]]));
  for (const [id, item] of byId) {
    if (id.endsWith("-step-down") || id.endsWith("-step-up")) continue;
    if ((byId.has("pick-part") && /^(prev|next|selected)$/.test(id)) ||
        byId.has("pick-"+id) || (byId.has("adjust-uniform") && id.startsWith("group-scale-")) ||
        (byId.has("mesh-offset") && /^mesh-(axis|plus|minus|snap)$/.test(id)) ||
        (byId.has("import-orbit") && /^import-(left|right|axis|step|move--?1|scale--?1|size)$/.test(id))) continue;
    const title = groups.find(([,pattern])=>pattern.test(id))?.[0] ?? "";
    buckets.get(title)!.push(item);
  }
  const selection = buckets.get("")!;
  const picker = byId.get("pick-part");
  if (picker) selection.splice(1,0,...selection.splice(selection.indexOf(picker),1));
  return [...buckets].filter(([,rows]) => rows.length);
}

export function studioButton(button: HTMLButtonElement, row: UiItemView) {
  const key = row.id.slice(10);
  button.toggleAttribute("data-mode", /^mesh-(Face|Edge|Object|Vertex)$/.test(key));
  button.toggleAttribute("data-pair", /^(import-files|example-tidekeeper|copy|delete|group-(root|up|enter|part|repeat-row|repeat-mirror)|mesh-(box|plane|Extrude|Inset|Bevel|flip|last|merge)|mesh-bench-(undo|redo|grab|smooth|inflate|pinch|crease|face|extrude|cut|edge|point|mode|mirror)|import-(undo|redo|brass|iron|porcelain))$/.test(key));
  if (row.kind === "swatch" && key.startsWith("import-color-")) {
    button.style.borderLeft = "12px solid "+row.color;
    button.setAttribute("data-pair","");
  }
}

// Keep the destination list in the fixed header, outside the scrolling tools.
// Only offer groups visible for the current mode. Tab continues from the heading.
export function studioJump(main: HTMLElement, before: HTMLElement) {
  const select = letGo(document.createElement("select"));
  select.className = "studio-jump";
  select.setAttribute("aria-label","Jump to Studio section");
  select.hidden = true;
  before.before(select);
  let mouse = false;
  select.addEventListener("pointerdown", () => { mouse = true; });
  select.addEventListener("keydown", () => { mouse = false; });
  select.onchange = () => {
    const index = select.selectedIndex - 2;
    select.selectedIndex = 0;
    if (index < 0) {
      main.scrollTop = 0;
      // Only the keyboard goes on from there. After a press with the mouse the keys belong to the tools.
      if (!mouse) main.querySelector<HTMLElement>("button:not([hidden]),select,input")?.focus({preventScroll:true});
      return;
    }
    const heading = main.querySelectorAll("h3")[index];
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start"});
  };
  return (studio: boolean) => {
    select.hidden = !studio;
    if (!studio) return;
    const titles = [...main.querySelectorAll("h3")].map(h => h.textContent ?? "");
    select.hidden = titles.length < 2;
    select.replaceChildren(new Option("Jump to…"), new Option("Selection"), ...titles.map(t => new Option(t)));
    select.options[0].disabled = true;
    select.selectedIndex = 0;
  };
}

type Run = (id: string, value: string) => void;

function choice(row: UiItemView, choices: readonly string[], segments: boolean, run: Run) {
  const box = document.createElement("div"), caption = document.createElement("span");
  box.className = "studio-choice";
  caption.textContent = row.label;
  box.append(caption);
  const selected = row.slider!.value();
  if (segments) {
    box.setAttribute("role","group");
    box.setAttribute("aria-label",row.label);
    choices.forEach((text,i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.dataset.id = row.id+"-"+i;
      b.setAttribute("aria-pressed", String(selected === i));
      b.onclick = () => run(row.id, String(i));
      box.append(b);
    });
  } else {
    const select = letGo(document.createElement("select"));
    select.dataset.id = row.id;
    select.setAttribute("aria-label", row.label);
    choices.forEach((text,i) => select.add(new Option(text, String(i))));
    if (!choices[selected]) {
      // The parts differ: the list says so, and any finish can be chosen.
      const mixed = new Option(MIXED, "");
      mixed.disabled = mixed.hidden = true;
      select.prepend(mixed);
    }
    select.selectedIndex = Math.max(0, selected);
    select.onchange = () => run(row.id, select.value);
    box.append(select);
  }
  return box;
}

// The main sheet is redrawn by control notifications. Keep a held field
// alive, and discard its preview if the sheet closes or the target changes.
export function studioPanel(main: HTMLElement, run: Run, refresh: () => void, say: (words: string) => void = () => {}) {
  let cancel: (() => void) | undefined;
  const stop = () => { cancel?.(); };
  window.addEventListener("blur", stop);
  // pointerdown precedes blur. Accept typed input before another control
  // takes its place, even when the next gesture starts on a label.
  const leaveField = () => {
    const old = (main.getRootNode() as ShadowRoot).activeElement;
    if (old instanceof HTMLInputElement && old.closest(".studio-number")) old.blur();
  };

  function draw(row: UiItemView, sameTarget: () => boolean, into: HTMLElement = main) {
    if (row.id === "fg-studio-ruler" || row.id === "fg-studio-import-status") {
      const selection = document.createElement("div");
      selection.className = "studio-selection";
      selection.setAttribute("role","status");
      const [name,...words] = row.label.split(" · ");
      const size = document.createElement("small");
      size.textContent = words.join(" · ");
      selection.append(name,size);
      into.append(selection);
      return true;
    }
    if (!row.slider) return false;
    const slider = studioSlider(row.id,row.slider);
    const spec = slider.studio!;
    if (spec.choices) {
      into.append(choice(row,spec.choices(),!!spec.segments,run));
      return true;
    }

    const box = document.createElement("div"), label = document.createElement("label"),
      input = document.createElement("input"), unit = document.createElement("small");
    const gesture = numberGesture(slider, raw => run(row.id,raw));
    const {min,max,value:before} = gesture;
    const scale = spec.stepsPerUnit ?? 1;
    const clay = row.id === "fg-studio-mesh-bench-size";
    const title = clay ? "Brush radius (% of longest side)" : row.label + (spec.unit ? " ("+spec.unit.trim()+")" : "");
    const axis = /^Position ([XYZ])$/.exec(row.label)?.[1];
    if (axis) box.dataset.axis = axis;
    box.className = "studio-number";
    label.htmlFor = input.id = input.dataset.id = row.id;
    label.textContent = axis ? axis+" position" : row.label;
    label.title = "Drag horizontally. Hold Shift for fine steps.";
    unit.textContent = spec.unit;
    input.type = "number";
    input.step = String(1/scale);
    input.required = true;
    input.min = String(min/scale);
    input.max = String(max/scale);
    input.value = String(gesture.value/scale);
    input.setAttribute("aria-label",title);
    input.title = min/scale+" to "+max/scale+spec.unit + (spec.relative ? " per edit" : "");
    const formatted=scale===1 && precision.enabled && /^(mm|°|%)$/.test(spec.unit.trim());
    const display=formatted?document.createElement("span"):null;
    const describe=()=>{
      const n=gesture.value;
      if(display){
        display.textContent=precisionWords(n,spec.unit);
        input.title=n===min?"Minimum":n===max?"Maximum":"Drag or tap to type";
        unit.textContent=n===min?"min":n===max?"max":"";
      }
    };
    if(display){
      const cell=document.createElement("span");
      cell.className="studio-readout";
      display.setAttribute("aria-hidden","true");
      cell.append(input,display);
      box.append(label,cell,unit);
    }else box.append(label,input,unit);

    // Long distances use relative scrubbing. Short bounded properties also
    // get an absolute track for jumping to a location with one tap.
    const range = !(precision.enabled && (axis || formatted && spec.unit.trim()==="mm")) && !spec.relative && !row.id.startsWith("fg-studio-adjust-") ? document.createElement("input") : null;
    let pointer: number | undefined, origin = 0;
    let scrub: ReturnType<typeof scrubNumber> | undefined;
    let frame = 0, previewed = false;
    let keyHeld: string | undefined, ignoreTrack = false;
    const show = () => {
      input.value = String(gesture.value/scale);
      input.removeAttribute("aria-invalid");
      describe();
      if (range) {
        range.value = String(gesture.value);
        range.setAttribute("aria-valuetext",input.value+spec.unit);
      }
    };
    const finish = (discard = false, keepFocus = false) => {
      pointer = scrub = undefined;
      keyHeld = undefined;
      box.removeAttribute("data-drag");
      if (cancel === abort) cancel = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      if (previewed) spec.preview?.(null);
      previewed = false;
      gesture.finish(discard || !sameTarget() || !box.isConnected);
      show();
      if (!keepFocus) {
        input.blur();
        range?.blur();
      }
      queueMicrotask(refresh);
    };
    const abort = () => {
      // The native thumb may still emit input after Escape or window blur.
      // Wait for a new interaction before accepting samples from the track.
      if (pointer !== undefined && !scrub) ignoreTrack = true;
      finish(true);
    };
    const begin = () => {
      if (cancel !== abort) stop();
      cancel = abort;
    };
    const move = (n: number) => {
      begin();
      gesture.move(n);
      show();
      if (spec.preview && !frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (sameTarget() && box.isConnected) {
          spec.preview?.(gesture.value);
          previewed = true;
        }
      });
    };
    // Native number entry (including spinner/keyboard repeats) stays pending
    // until submission or blur. Never convert a blank field to zero.
    describe();
    input.onfocus = () => { begin(); if(display)unit.textContent=spec.unit; };
    input.oninput = () => {
      begin();
      const valid = input.validity.valid && Number.isSafeInteger(Math.round(input.valueAsNumber * scale));
      input.setAttribute("aria-invalid",String(!valid));
      if (valid) {
        gesture.move(input.valueAsNumber * scale);
        if (range) range.value = String(gesture.value);
      }
    };
    /** Takes what was typed. Past a limit it takes the limit and says so, for the old number back would look like a refusal. */
    const typed = (keepFocus = false) => {
      const n = input.valueAsNumber * scale, none = !input.value || !Number.isFinite(n) || n === before;
      if (!none) {
        gesture.move(n);
        if (n > max) say(max / scale + " is the most");
        else if (n < min) say(min / scale + " is the least");
      }
      finish(none, keepFocus);
    };
    input.onblur = () => {
      if (cancel === abort && pointer === undefined) typed();
    };
    input.onkeydown = e => {
      if (precision.enabled && e.key === "Escape"){e.stopPropagation();abort();return;}
      if (e.key === "Enter") {
        e.preventDefault();
        if (!input.value && !input.reportValidity()) return;
        typed();
      }
    };
    input.onkeyup = e => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") typed(true);
    };
    for (const target of [label,input]) {
      target.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0 || pointer !== undefined) return;
        if (display && target===input && cancel===abort && pointer===undefined)return;
        if(display)e.preventDefault();
        if (cancel !== abort) leaveField();
        begin();
        pointer = e.pointerId;
        origin = e.clientX;
        scrub = scrubNumber(origin,gesture.value,min,max);
        target.setPointerCapture(pointer);
      };
      target.onpointermove = e => {
        if (pointer !== e.pointerId || !scrub) return;
        if (Math.abs(e.clientX - origin) < (display ? 1 : 3) && !box.hasAttribute("data-drag")) return;
        box.setAttribute("data-drag","");
        move(scrub(e.clientX,e.shiftKey));
      };
      target.onpointerup = e => {
        if (pointer !== e.pointerId) return;
        pointer = undefined;
        if (box.hasAttribute("data-drag")) finish();
        else {input.focus();if(display)input.select();}
      };
      target.onlostpointercapture = target.onpointercancel = e => {
        if (pointer === e.pointerId) abort();
      };
    }
    label.onclick = e => e.preventDefault();
    if (spec.reset) {
      const reset = document.createElement("button");
      const n = spec.reset();
      reset.type = "button";
      reset.dataset.id = row.id+"-reset";
      reset.textContent = "↺";
      reset.title = "Reset "+row.label+" to "+(display?precisionWords(n,spec.unit):n+spec.unit);
      reset.setAttribute("aria-label",reset.title);
      // A reset replaces unfinished typing. Do not commit it on blur first.
      reset.onpointerdown = e => { if (e.isPrimary && e.button === 0 && cancel === abort) abort(); };
      reset.onclick = () => { move(n); finish(); };
      box.append(reset);
    }
    if (range) {
      range.type = "range";
      range.min = String(min);
      range.max = String(max);
      range.dataset.id = row.id+"-track";
      range.setAttribute("aria-label",title+" slider");
      show();
      range.onfocus = () => { ignoreTrack = false; };
      range.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0 || pointer !== undefined) return;
        if (cancel !== abort) leaveField();
        ignoreTrack = false;
        pointer = e.pointerId;
        range.setPointerCapture(pointer);
        begin();
      };
      range.onkeydown = e => {
        if (!/^(Arrow|Home|End|Page)/.test(e.key)) return;
        ignoreTrack = false;
        keyHeld = e.key;
        begin();
      };
      range.onkeyup = e => { if (keyHeld === e.key) finish(false, true); };
      range.oninput = () => ignoreTrack ? show() : move(range.valueAsNumber);
      range.onchange = () => { if (pointer === undefined && !keyHeld && gesture.active) finish(); };
      range.onpointerup = e => { if (pointer === e.pointerId) finish(); };
      range.onpointercancel = range.onlostpointercapture = e => { if (pointer === e.pointerId) abort(); };
      range.onblur = () => { if (cancel === abort && pointer === undefined) finish(); };
      box.append(range);
    }
    if (clay) {
      const info = document.createElement("p");
      info.className = "studio-help";
      info.textContent = "Radius as a percentage of the longest side. Current radius " + slider.text?.() + ".";
      into.append(info);
    }
    into.append(box);
    return true;
  }
  return { draw, stop, busy: () => !!cancel };
}
