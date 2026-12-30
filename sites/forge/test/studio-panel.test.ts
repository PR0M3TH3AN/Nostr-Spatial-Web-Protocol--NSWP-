import { afterEach, expect, it, vi } from "vitest";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import { paintedControls } from "../src/studio-painted-controls.js";
import { studioPanel } from "../src/studio-panel.js";
import { studioChoice } from "../src/studio-controls.js";

afterEach(() => { vi.unstubAllGlobals(); });

// Exercise the panel's actual event handlers, with a stand-in for the sheet.
function sheet(say?: (words: string) => void) {
  const inputs: HTMLInputElement[] = [];
  class Field {
    dataset = {};
    isConnected = true;
    validity = {valid:true};
    value = "";
    get valueAsNumber() { return Number(this.value); }
    attributes = new Set<string>();
    setAttribute(name:string) { this.attributes.add(name); }
    removeAttribute(name:string) { this.attributes.delete(name); }
    hasAttribute(name:string) { return this.attributes.has(name); }
    setPointerCapture() {}
    append() {}
    blur() {}
    reportValidity() { return this.validity.valid; }
    getRootNode() { return {activeElement:null}; }
  }
  vi.stubGlobal("HTMLInputElement",Field);
  vi.stubGlobal("window",new EventTarget());
  vi.stubGlobal("cancelAnimationFrame",()=>{});
  vi.stubGlobal("document",{createElement(tag:string) {
    const el = new Field();
    if (tag === "input") inputs.push(el as unknown as HTMLInputElement);
    return el;
  }});
  const rows = new Map<string,UiAction>();
  let version = 0;
  const turn = vi.fn(), reshape = vi.fn(() => { version++; });
  paintedControls((id,a)=>rows.set(id,{...a,id:"fg-studio-import-"+id}),{
    inXR:()=>false,painting:()=>false,pointMode:()=>false,vertexSelected:()=>false,
    axis:()=>1,setAxis(){},editVersion:()=>version,yaw:()=>30,turn,
    radius:()=>3,brush(){},reshape,
  });
  const panel = studioPanel(new Field() as unknown as HTMLElement,
    (id,value)=>rows.get(id.slice("fg-studio-import-".length))!.act(value),()=>{},say);
  const draw = (id:string) => {
    const before = inputs.length;
    panel.draw(rows.get(id)! as UiItemView,()=>true);
    return inputs.slice(before);
  };
  return {draw,panel,turn,reshape,pick:()=>{version++;}};
}

const pointer = {pointerId:7,isPrimary:true,button:0,clientX:10,preventDefault(){}} as PointerEvent;
const arrow = {key:"ArrowRight"} as KeyboardEvent;
function change(track:HTMLInputElement,value:number) {
  track.value = String(value);
  track.oninput!(new Event("input") as InputEvent);
  track.onchange!(new Event("change"));
}

it.each(["Escape","window blur"])("ignores trailing turntable input after %s until a fresh drag", reason => {
  const {draw,panel,turn} = sheet();
  const [entry,track] = draw("orbit");
  track.onpointerdown!(pointer);
  change(track,45);
  if (reason === "Escape") panel.stop();
  else window.dispatchEvent(new Event("blur"));
  change(track,80);
  track.onpointerup!(pointer);
  expect(turn).not.toHaveBeenCalled();
  expect([entry.value,track.value,panel.busy()]).toEqual(["30","30",false]);
  track.onpointerdown!(pointer);
  change(track,90);
  track.onpointerup!(pointer);
  expect(turn.mock.calls).toEqual([[90]]);
});

it("keeps a held arrow edit pending when Shift is released", () => {
  const {draw,panel,turn} = sheet();
  const [,track] = draw("orbit");
  track.onkeydown!(arrow);
  change(track,31);
  track.onkeyup!({key:"Shift"} as KeyboardEvent);
  expect(panel.busy()).toBe(true);
  expect(turn).not.toHaveBeenCalled();
  track.onkeydown!(arrow);
  change(track,32);
  track.onkeyup!(arrow);
  expect(turn.mock.calls).toEqual([[32]]);
});

it("discards typed and dragged deltas if the selected piece changes before release", () => {
  const {draw,reshape,pick} = sheet();
  const [move] = draw("offset");
  move.value = "-12";
  move.oninput!(new Event("input") as InputEvent);
  pick();
  move.onkeydown!({key:"Enter",preventDefault(){}} as KeyboardEvent);
  expect(move.value).toBe("0");
  const [scale] = draw("stretch");
  scale.onpointerdown!(pointer);
  scale.onpointermove!({...pointer,clientX:30} as PointerEvent);
  expect(scale.value).toBe("120");
  pick();
  scale.onpointerup!(pointer);
  expect(scale.value).toBe("100");
  expect(reshape).not.toHaveBeenCalled();
});

it.each([false,true])("accepts Tab from Move by to Scale by only for the same pick (changed: %s)", changed => {
  const {draw,reshape,pick} = sheet();
  const [move] = draw("offset"), [scale] = draw("stretch");
  move.value = "-12";
  move.oninput!(new Event("input") as InputEvent);
  move.onblur!({} as FocusEvent);
  scale.onfocus!({} as FocusEvent);
  if (changed) pick();
  scale.value = "120";
  scale.oninput!(new Event("input") as InputEvent);
  scale.onkeydown!({key:"Enter",preventDefault(){}} as KeyboardEvent);
  expect(reshape.mock.calls).toEqual(changed ? [["y",-12,1]] : [["y",-12,1],["y",0,1.2]]);
});

/** A list as the browser has it, as far as the panel goes. */
function list(read: () => number, put: (n: number) => void) {
  const made: { options: { text: string; value: string; disabled?: boolean }[]; selectedIndex: number; value: string; heard: EventTarget; onchange(): void }[] = [];
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("Option", function (this: object, text: string, value: string) { Object.assign(this, { text, value }); });
  vi.stubGlobal("document", { activeElement: undefined, createElement(tag: string) {
    const el: any = { dataset: {}, options: [], selectedIndex: 0, setAttribute() {}, append() {}, heard: new EventTarget(), blur() { if (document.activeElement === el) (document as any).activeElement = undefined; },
      addEventListener(...a: Parameters<EventTarget["addEventListener"]>) { el.heard.addEventListener(...a); },
      add(o: object) { el.options.push(o); }, prepend(o: object) { el.options.unshift(o); }, get value() { return el.options[el.selectedIndex].value; } };
    if (tag === "select") made.push(el);
    return el;
  } });
  const row = studioChoice({ id: "fg-studio-pick-finish", label: "Finish" }, ["Brass", "Iron"], read, put);
  const panel = studioPanel({ append() {} } as unknown as HTMLElement, (_, v) => { void row.act(v); }, () => {});
  return () => { panel.draw(row as unknown as UiItemView, () => true); return made.at(-1)!; };
}

it("says Mixed in a list whose parts differ, and any finish can be chosen from there", () => {
  let now = -1;
  const draw = list(() => now, n => { now = n; }), mixed = draw();
  expect(mixed.options.map(o => o.text)).toEqual(["Mixed", "Brass", "Iron"]);
  expect([mixed.selectedIndex, mixed.options[0].disabled]).toEqual([0, true]);
  mixed.selectedIndex = 1;
  mixed.onchange();
  expect(now).toBe(0);
  const one = draw();
  expect([one.options.map(o => o.text), one.selectedIndex]).toEqual([["Brass", "Iron"], 0]);
});

it("gives the keyboard back after a finish chosen with the mouse, and keeps it in a list worked with arrows", () => {
  let now = 0;
  const draw = list(() => now, n => { now = n; }), page = document as unknown as { activeElement?: object };
  for (const mouse of [true, false]) {
    const el = draw();
    page.activeElement = el;
    if (mouse) el.heard.dispatchEvent(new Event("pointerdown"));
    el.selectedIndex = 1 - now;
    el.heard.dispatchEvent(new Event("change"));
    el.onchange();
    expect(page.activeElement).toBe(mouse ? undefined : el);
  }
  expect(now).toBe(0);
});

it("takes the limit for a number beyond it and says so, instead of putting the old number back", () => {
  const said: string[] = [], { draw, turn } = sheet(w => { said.push(w); });
  const type = (n: string, leave: boolean) => {
    const [entry] = draw("orbit");
    entry.value = n;
    (entry.validity as { valid: boolean }).valid = !n || +n >= +entry.min && +n <= +entry.max;
    entry.oninput!(new Event("input") as InputEvent);
    if (leave) entry.onblur!({} as FocusEvent);
    else entry.onkeydown!({ key: "Enter", preventDefault() {} } as KeyboardEvent);
    return entry;
  };
  const { max, min } = type("30", true);
  type("620", false); type("620", true);
  type("-9", true);
  expect(turn.mock.calls).toEqual([[+max], [+max], [+min]]);
  expect(said).toEqual([max + " is the most", max + " is the most", min + " is the least"]);
  // An empty field keeps what was there, and so does one that somebody only looked into.
  type("", true); type("30", true);
  expect(turn).toHaveBeenCalledTimes(3);
  expect(said).toHaveLength(3);
});

it("drags the number itself by one step per pixel and holds one edit through Shift",async()=>{
  const {precision}=await import("../src/ux-precision.js");
  const before=precision.enabled;
  try{
    precision.enabled=true;
    const {draw,reshape}=sheet();
    const numbers=draw("offset");
    expect(numbers).toHaveLength(1);
    const [input]=numbers;
    input.onpointerdown!({...pointer,preventDefault(){}} as PointerEvent);
    for(const [clientX,shiftKey] of [[0,false],[0,true],[-20,true],[-20,false]] as const)
      input.onpointermove!({...pointer,clientX,shiftKey} as PointerEvent);
    expect(input.value).toBe("-12");
    expect(reshape).not.toHaveBeenCalled();
    input.onpointerup!(pointer);
    input.onlostpointercapture!(pointer);
    expect(reshape.mock.calls).toEqual([["y",-12,1]]);
  }finally{precision.enabled=before;}
});
