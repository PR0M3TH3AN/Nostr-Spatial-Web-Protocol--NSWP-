// The page chat-sides.mjs opens: the kit's own flat controls (ui/hud.ts), with stand-ins for a room, a public feed and
// private conversations that write down what they were given.
import { createControls } from "../packages/sdk/src/ui/model.js";
import { mountHud } from "../packages/sdk/src/ui/hud.js";
import { useWorldSigner } from "../packages/sdk/src/ui/identity.js";

const went: string[] = [];
const heard: string[] = [];
const controls = createControls({ title: "A world" });
const fns = new Set<() => void>();
const signer = { state: "unlocked", pubkey: "me" as string | null, onChange: (fn: () => void) => (fns.add(fn), () => void fns.delete(fn)), dispose() {} };
useWorldSigner(signer as never);
const say = (to: string) => async (text: string) => (went.push(`${to}: ${text}`), { ok: true, said: "" });
const page = {
  controls,
  went,
  heard,
  room: (name: string) => controls.chat.attach((text) => (went.push(`${name}: ${text}`), null)),
  leave: () => controls.chat.detach(),
  feed: () => controls.feed.attach({ who: "Me", send: say("post") } as never),
  letter: (name: string, key: string) => controls.letters.attach({ with: name, key, lines: () => [], send: say(`letter to ${key}`) } as never),
  close: () => controls.letters.detach(),
  open: (side: "toggle:chat" | "toggle:feed" | "open:letters") => controls.signal(side),
  as(key: string | null) {
    Object.assign(signer, { state: key ? "unlocked" : "locked", pubkey: key });
    for (const fn of [...fns]) fn();
  },
  hud: mountHud(controls),
};
// What a world would hear of the keys.
addEventListener("keydown", (e) => void heard.push(e.key));
(globalThis as { trial?: unknown }).trial = page;
