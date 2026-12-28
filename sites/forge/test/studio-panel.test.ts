import { afterEach, expect, it, vi } from "vitest";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import { paintedControls } from "../src/studio-painted-controls.js";
import { studioPanel } from "../src/studio-panel.js";

afterEach(() => { vi.unstubAllGlobals(); });

// Exercise the panel's actual event handlers, with a stand-in for the sheet.
function sheet() {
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
    (id,value)=>rows.get(id.slice("fg-studio-import-".length))!.act(value),()=>{});
  const draw = (id:string) => {
    const before = inputs.length;
    panel.draw(rows.get(id)! as UiItemView,()=>true);
    return inputs.slice(before);
  };
  return {draw,panel,turn,reshape,pick:()=>{version++;}};
}

const pointer = {pointerId:7,isPrimary:true,button:0,clientX:10} as PointerEvent;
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
  scale.onpointermove!({...pointer,clientX:50} as PointerEvent);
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
