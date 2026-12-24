import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createConsole } from "../src/console.js";
import type { WorldSigner } from "../src/signer.js";
import { useWorldSigner } from "../src/ui/identity.js";
import { createControls } from "../src/ui/model.js";

/** The chat panel beside the headset's menu: what is written with the keyboard up goes to whom it came up for, or nowhere. */
beforeEach(() => {
  const pen = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) } as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : /^create(Linear|Radial|Conic)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}),
    set: () => true,
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => pen }), documentElement: {}, addEventListener() {} });
  vi.stubGlobal("Path2D", class {});
});
afterEach(() => vi.unstubAllGlobals());

const panel = () => {
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  const grips = [new THREE.Group(), new THREE.Group()];
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => null } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "A world" });
  const went: string[] = [];
  const said: string[] = [];
  controls.onSay((text) => void said.push(text));
  let answer: ((text: string | null) => void) | null = null;
  const xr = createConsole(controls, { renderer, rig, ask: () => new Promise<string | null>((done) => (answer = done)) });
  const signer = { state: "unlocked", pubkey: "me" as string | null, onChange: () => () => {}, dispose() {} };
  useWorldSigner(signer as unknown as WorldSigner);
  const letter = (key: string) => controls.letters.attach({ with: "Ada", key, lines: () => [], send: async (text) => (went.push(`${key}: ${text}`), { ok: true, said: "" }) } as never);
  letter("ada-1");
  const frames = () => {
    for (let i = 0; i < 40; i++) xr.update(1 / 72, camera, true);
  };
  xr.setOpen(true);
  frames();
  controls.signal("open:letters");
  frames();
  return { controls, xr, went, said, signer, letter, write: () => (xr.press("chat:chat-write"), expect(answer).not.toBeNull()), done: async (text: string) => (answer!(text), (answer = null), await new Promise((r) => setTimeout(r))) };
};

describe("written in the headset's chat panel", () => {
  it("goes to the one it was written for", async () => {
    const p = panel();
    p.write();
    await p.done("only for you");
    expect(p.went).toEqual(["ada-1: only for you"]);
  });

  it("goes to nobody where another conversation came up meanwhile, or somebody else is signed in", async () => {
    const p = panel();
    p.write();
    p.letter("ada-2");
    await p.done("only for you");
    expect([p.went, p.said]).toEqual([[], ["Not sent: who it would go to has changed."]]);
    p.write();
    p.signer.pubkey = "somebody else";
    await p.done("only for you");
    expect(p.went).toEqual([]);
  });
});
