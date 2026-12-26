/**
 * "Chat" on the bar of a headset's menu: one press brings the chat, whichever tab is up. A tab a page draws itself
 * (`localPanel`, BitPortal's BitAgents tab) has no chat beside it, so the menu goes to the Room tab.
 */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createConsole } from "../src/console.js";
import { createControls } from "../src/ui/model.js";

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  for (const name of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[name];
});

/** A menu in a headset with a tab the page draws itself, in a room that is joined. */
function menu(o: { room?: boolean; joined?: boolean } = {}) {
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  const rig = new THREE.Group();
  const grips = [new THREE.Group(), new THREE.Group()];
  rig.add(camera, ...grips);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "Your room" });
  controls.addSection({ id: "own", label: "Own" });
  controls.add({ id: "in-own", section: "own", label: "Something", act: () => {} });
  controls.add({ id: "in-travel", section: "travel", label: "Something", act: () => {} });
  if (o.room !== false) controls.add({ id: "in-room", section: "room", label: "Something", act: () => {} });
  if (o.joined !== false) controls.chat.attach(() => null);
  const localPanel = (section: string) =>
    section === "own" ? { key: "own", width: 1000, height: 600, press: () => {}, scroll: () => {}, draw: () => ({ fixed: [], rows: [], viewport: { y: 0, h: 600 }, content: 600 }) } : undefined;
  const con = createConsole(controls, { renderer, rig, localPanel });
  const frames = (n = 10) => {
    for (let i = 0; i < n; i++) {
      rig.updateMatrixWorld(true);
      con.group.updateMatrixWorld(true);
      con.update(0.05, camera, true);
    }
  };
  frames(4);
  const show = (tab: string) => (controls.signal(`show:${tab}`), frames());
  const chat = () => (controls.signal("toggle:chat"), frames());
  const up = () => ({ tab: con.section, chat: con.sheet.state.chat });
  return { controls, con, show, chat, up, frames };
}

it("on a tab the page draws itself, one press goes to the Room tab with the chat beside it", () => {
  const m = menu();
  m.show("own");
  expect(m.up()).toEqual({ tab: "own", chat: "" });
  m.chat();
  expect(m.up()).toEqual({ tab: "room", chat: "room" });
  m.chat();
  expect(m.up()).toEqual({ tab: "room", chat: "" });
});

it("the tab the page draws is still there: pressed again it comes back, as often as they go", () => {
  const m = menu();
  const tabs = () => m.controls.view().sections.map((s) => s.id);
  m.show("own");
  const before = tabs();
  for (let i = 0; i < 3; i++) {
    m.chat();
    expect(m.up()).toEqual({ tab: "room", chat: "room" });
    expect(tabs()).toEqual(before);
    m.show("own");
    expect(m.up()).toEqual({ tab: "own", chat: "" });
  }
});

it("one press brings it too where it had been left up and out of sight behind that tab", () => {
  const m = menu();
  m.show("travel");
  m.chat();
  expect(m.up()).toEqual({ tab: "travel", chat: "room" });
  m.show("own");
  expect(m.up()).toEqual({ tab: "own", chat: "" });
  m.chat();
  expect(m.up()).toEqual({ tab: "room", chat: "room" });
});

it("on every other tab the tab stays, and a second press puts the chat away", () => {
  const m = menu();
  m.show("travel");
  m.chat();
  expect(m.up()).toEqual({ tab: "travel", chat: "room" });
  m.chat();
  expect(m.up()).toEqual({ tab: "travel", chat: "" });
});

it("asked for with the menu put away, the menu comes with it, also where the chat was up before", () => {
  const m = menu();
  m.show("travel");
  m.chat();
  m.con.setOpen(false);
  m.frames();
  m.chat();
  expect(m.con.open).toBe(true);
  expect(m.up().chat).toBe("room");
});

it("with no Room tab it goes to a tab the chat can stand beside; with no room joined it stays where it is", () => {
  const m = menu({ room: false });
  m.show("own");
  m.chat();
  expect(m.up().tab).not.toBe("own");
  expect(m.up().chat).toBe("room");
  const none = menu({ joined: false });
  none.show("own");
  none.chat();
  expect(none.up()).toEqual({ tab: "own", chat: "" });
});

it("a conversation opened there leaves the tab alone: such a tab may show its own", () => {
  const m = menu();
  m.show("own");
  m.controls.signal("open:letters");
  m.frames();
  expect(m.up().tab).toBe("own");
});
