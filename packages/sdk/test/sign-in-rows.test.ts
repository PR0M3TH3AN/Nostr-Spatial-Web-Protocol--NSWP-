import { GUEST_WORDS } from "../src/ui/identity.js";
import { describe, expect, it, vi } from "vitest";
import { createControls } from "../src/ui/model.js";
import { signInRows } from "../src/ui/port-below.js";

/**
 * The client's own You rows for the world in its frame (`signInRows`), worded from the facts the world says. A guest
 * account over a world (BitPortal's live check of 0.92.0) read "Signed in to The Grove. Sign out here", the words for
 * an account. Now the world says `state.guest`, and a guest is told who they are as one, offered an account, and
 * offered to secure this one.
 */
type State = { named: boolean; guest: boolean; signIn: "none" | "ready" | "asking" | "unanswered"; signOut?: boolean };
function client(state: State) {
  const c = createControls({ title: "The portal" });
  const ask = vi.fn();
  const secure = vi.fn();
  const signOut = vi.fn();
  const below = { world: { title: "The Grove", state }, signOut } as never;
  c.add(...signInRows(below, { ask, secure }));
  const shown = () => (c.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => ({ id: i.id, label: i.label }));
  return { c, ask, secure, signOut, shown };
}

describe("the client's You rows for the world in its frame", () => {
  it("to a guest account: Other ways to sign in, then Make this your account, each saying what it does; no Sign out", () => {
    const k = client({ named: true, guest: true, signIn: "ready" });
    expect(k.shown()).toEqual([
      { id: "world-sign-in", label: "Other ways to sign in" },
      { id: "world-secure", label: "Make this your account" },
    ]);
    const items = k.c.view().sections.find((s) => s.id === "you")?.items ?? [];
    expect(items.map((i) => i.detail)).toEqual(["A passkey, a password, or a new account", "It becomes a real account, with everything it has"]);
    // One main button in You, and it is the client's own: none of these.
    expect(items.some((i) => i.tone === "primary")).toBe(false);
    k.c.run("world-secure");
    k.c.run("world-sign-in");
    return Promise.resolve().then(() => {
      expect([k.secure.mock.calls.length, k.ask.mock.calls.length, k.signOut.mock.calls.length]).toEqual([1, 1, 0]);
    });
  });

  it("tells a guest what is true of every browser, and names the row that keeps what they have", () => {
    expect(GUEST_WORDS).toBe("You're a guest, and this browser may forget you. Make this your account to keep your name and your things.");
    const row = client({ named: true, guest: true, signIn: "ready" }).shown().find((r) => r.id === "world-secure");
    expect(GUEST_WORDS).toContain(String(row?.label));
  });

  it("to an account: Sign out, saying it is here only", () => {
    const k = client({ named: true, guest: false, signIn: "ready" });
    expect(k.shown()).toEqual([{ id: "world-sign-out", label: "Sign out" }]);
    expect(k.c.view().sections.find((s) => s.id === "you")?.items[0]?.detail).toBe("Here only: you become a guest in The Grove");
  });

  it("to an account where the world can't sign them out: no Sign out, which would do nothing; an older page that doesn't say has it", () => {
    const at = (signOut?: boolean) => client({ named: true, guest: false, signIn: "ready", ...(signOut === undefined ? {} : { signOut }) }).shown().map((i) => i.id);
    expect([at(false), at(true), at()]).toEqual([[], ["world-sign-out"], ["world-sign-out"]]);
  });

  it("to nobody yet, as before: Sign in to the world", () => {
    const k = client({ named: false, guest: false, signIn: "ready" });
    expect(k.shown()).toEqual([{ id: "world-sign-in", label: "Sign in to The Grove" }]);
  });

  it("offers no Secure where the client has nothing to secure with", () => {
    const c = createControls({ title: "The portal" });
    c.add(...signInRows({ world: { title: "The Grove", state: { named: true, guest: true, signIn: "ready" } }, signOut: () => {} } as never, { ask: () => {} }));
    expect((c.view().sections.find((s) => s.id === "you")?.items ?? []).map((i) => i.id)).toEqual(["world-sign-in"]);
  });
});
