/**
 * BitLogin's questions in the menu share a tab and its buttons. A trigger pulled on one of them answers none that came
 * in its place before it was let go (menu-aim.ts, `up`; console.ts, `onPage`). The signer is made up.
 */
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const signer = {
  state: "unlocked", guest: null, host: "bitlogin.network", panel: false, vr: ["save"],
  confirming: null as { confirm: string } | null,
  answers: [] as string[],
  watchers: new Set<() => void>(),
  onAnswered: () => () => {},
  onRefusedWords: () => () => {},
  onChange(fn: () => void) {
    this.watchers.add(fn);
    return () => {};
  },
  confirm(yes: boolean) {
    this.answers.push(`${yes ? "yes" : "no"} to ${this.confirming?.confirm}`);
    this.confirming = null;
    return true;
  },
  vrOff() {},
};

const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  vi.resetModules();
  vi.doMock("../src/ui/identity.js", () => ({ worldSigner: () => signer, signerNamed: () => true, signerKeyNow: () => null, onSignerKey: () => () => {} }));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
  Object.assign(signer, { confirming: null, answers: [], watchers: new Set() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock("../src/ui/identity.js");
  for (const k of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[k];
});

const YES = "sheet:act:bitlogin-asks-yes";
it.each([["at once", false], ["a moment after the first went", true]])("a question that came %s answers nothing by a pull on the one before", async (_when, gap) => {
  const { vrWayActions, vrWaySection } = await import("../src/ui/vr-way.js");
  const { createControls } = await import("../src/ui/model.js");
  const { createConsole } = await import("../src/console.js");
  const { boardPoint, createMenuAim } = await import("../src/menu-aim.js");
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const grips = [new THREE.Group(), new THREE.Group()];
  rig.add(...grips);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "A world" });
  controls.addSection({ id: "you", label: "You" });
  controls.add({ id: "x", section: "you", label: "X", act() {} });
  controls.addSection(vrWaySection());
  controls.add(...vrWayActions(controls, { presenting: () => true }));
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  const aim = createMenuAim(scene, { console: con });
  /** Time goes by, and the page is drawn meanwhile. */
  const after = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 40; i++) {
      scene.updateMatrixWorld(true);
      con.update(1 / 72, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  const ask = async (confirm: string | null, title = "") => {
    signer.confirming = confirm ? ({ confirm, what: "save", title, name: title, size: 1000, lines: [], shown: Date.now() } as object as { confirm: string }) : null;
    for (const fn of signer.watchers) fn();
    controls.signal("signer");
    await after(50);
  };
  const onYes = () => {
    const b = aim.boards().find((k) => k.boxes.some((x) => x.id === YES))!;
    const box = b.boxes.find((x) => x.id === YES)!;
    const to = boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3());
    const face = new THREE.Vector3(0, 0, 1).transformDirection(b.surface.matrixWorld);
    return new THREE.Raycaster(to.addScaledVector(face, 0.004), face.negate());
  };
  const release = async () => {
    if (!aim.up(onYes(), 1)) aim.press(aim.pick(onYes())!);
    aim.drop(1);
    await after(5);
  };
  // With their menu shut a question waits at the wrist; here it is up.
  controls.signal("show:you");
  await after(1000);
  await ask("first", "One world");
  await after(1000);
  aim.down(onYes(), 1);
  if (gap) await ask(null);
  await ask("second", "Another world");
  await after(1000);
  await release();
  expect(signer.answers).toEqual([]);
  // Theirs, once it is pulled on the question that is there.
  aim.down(onYes(), 1);
  await release();
  expect(signer.answers).toEqual(["yes to second"]);
});
