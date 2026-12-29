// VR's place on the bar while the browser hasn't said yet whether a headset can be used (vr-place.ts; three.ts,
// `addViewControls`): held, faint, where a yes is to be expected, so the keys after it stay where they are.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { addViewControls } from "../src/three.js";
import { createControls } from "../src/ui/model.js";
import { VR_HERE_KEY, vrExpected } from "../src/vr-place.js";

const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/40.0 Chrome/138.0 VR Safari/537.36";
const DESK = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0 Safari/537.36";
const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("location", { hostname: "world.test", host: "world.test", hash: "", search: "", pathname: "/", href: "https://world.test/", origin: "https://world.test" });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }), fullscreenElement: null }));
});
afterEach(() => vi.unstubAllGlobals());

/** A world's bar with the room's keys and Jump on it, and a browser that answers when it is told to. */
const page = (agent: string, last?: "yes" | "no") => {
  if (last) kept.set(VR_HERE_KEY, last);
  let answer!: (yes: boolean) => void;
  let fail!: (e: Error) => void;
  const requestSession = vi.fn(async () => Promise.reject(new Error("no")));
  const xr = Object.assign(new EventTarget(), { isSessionSupported: () => new Promise<boolean>((ok, no) => ([answer, fail] = [ok, no])), requestSession });
  vi.stubGlobal("navigator", { xr, userAgent: agent, userActivation: { hasBeenActive: true, isActive: true } });
  const c = createControls({ title: "A world" });
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  c.add({ id: "fresh", label: "Fresh", act: () => {} });
  c.add({ id: "comment", label: "Comment", act: () => {} });
  for (const id of ["home", "room-join", "room-mic", "room-chat", "jump"]) c.add({ id, section: "travel", label: id, hotbar: true, act: () => {} });
  const renderer = { xr: Object.assign(new EventTarget(), { isPresenting: false, getSession: () => null }), info: { render: {} }, getContext: () => null, domElement: new EventTarget() };
  const [scene, rig, camera] = [new THREE.Scene(), new THREE.Group(), new THREE.PerspectiveCamera()];
  scene.add(rig);
  rig.add(camera);
  const done = addViewControls(c, { renderer: renderer as unknown as THREE.WebGLRenderer, rig, camera, monitor: false, comments: false, fov: false });
  const bar = () => c.view().hotbar.map((i) => `${i.key} ${i.id}`);
  return { c, said, bar, requestSession, vr: () => c.view().hotbar.find((i) => i.id === "vr"), say: async (yes: boolean) => (answer(yes), await done), fail: async () => (fail(new Error("not here")), await done) };
};
const WITH = ["1 home", "2 room-join", "3 room-mic", "4 vr", "5 room-chat", "6 jump"];
const WITHOUT = ["1 home", "2 room-join", "3 room-mic", "4 room-chat", "5 jump"];

describe("VR's place on the bar before the browser has answered", () => {
  it("is held where a yes is to be expected, so that no key moves as it comes", async () => {
    for (const [agent, last] of [[QUEST, undefined], [QUEST, "yes"], [DESK, "yes"]] as const) {
      kept.clear();
      const p = page(agent, last);
      expect(p.bar()).toEqual(WITH);
      expect(p.vr()?.faint).toBe(true);
      expect(await p.say(true)).toBe(true);
      expect(p.bar()).toEqual(WITH);
      expect(p.vr()?.faint).toBe(false);
      expect(kept.get(VR_HERE_KEY)).toBe("yes");
    }
  });

  it("says so when pressed meanwhile, and asks for no session", async () => {
    const p = page(QUEST);
    p.c.run("vr");
    await new Promise((r) => setTimeout(r));
    expect(p.said).toEqual(["Still looking for your headset. Press VR again in a moment."]);
    expect(p.requestSession).not.toHaveBeenCalled();
    await p.say(true);
    p.c.run("vr");
    await new Promise((r) => setTimeout(r));
    expect(p.requestSession).toHaveBeenCalledOnce();
  });

  it("is never shown to a computer that hasn't said yes before, nor where the last answer was no", async () => {
    for (const [agent, last] of [[DESK, undefined], [DESK, "no"], [QUEST, "no"]] as const) {
      kept.clear();
      const p = page(agent, last);
      expect(p.bar()).toEqual(WITHOUT);
      await p.say(false);
      expect(p.bar()).toEqual(WITHOUT);
      expect(kept.get(VR_HERE_KEY)).toBe("no");
    }
    // Plugged in since: it comes with the answer, and has its place from the next visit on.
    kept.clear();
    const p = page(DESK);
    await p.say(true);
    expect(p.bar()).toEqual(WITH);
    expect(kept.get(VR_HERE_KEY)).toBe("yes");
  });

  it("goes where the answer is no after all, once, and a browser that fails to answer changes nothing kept", async () => {
    const gone = page(DESK, "yes");
    await gone.say(false);
    expect(gone.bar()).toEqual(WITHOUT);
    expect(kept.get(VR_HERE_KEY)).toBe("no");
    const failed = page(DESK, "yes");
    await failed.fail();
    expect(failed.bar()).toEqual(WITHOUT);
    expect(kept.get(VR_HERE_KEY)).toBe("yes");
  });

  it("goes by the browser's name where nothing can be kept, and is never expected where nothing can be asked", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    const xr = { isSessionSupported: async () => true };
    expect([vrExpected(xr, true), vrExpected(xr, false), vrExpected(undefined, true), vrExpected({}, true)]).toEqual([true, false, false, false]);
  });
});
