/** Whether what is on screen is kept, and where, in the same words for the bar, a phone and the wrist. */
export interface Standing {
  name: string;
  /** Signed in to an account that saves. */
  account: boolean;
  /** Anything built yet. */
  built: boolean;
  /**
   * False once the last change couldn't be written to this device. Not while it is only being written: nothing may blink.
   * `keptAt`: when a change was last written, in ms; without it nothing of this world was ever kept.
   */
  kept: boolean;
  keptAt?: number;
  /** The last version the account is known to have: when it was saved, and whether it is all of what is on screen. */
  saved?: { at: number; all: boolean };
  /**
   * What this device remembers of `saved`, and the account itself doesn't bear out: its list doesn't name the version (`gone`), a
   * part of it is missing there (`torn`), or it hasn't answered on this visit (`silent`), which says nothing of what it has.
   */
  doubt?: "gone" | "torn" | "silent";
  /** A save is on its way to the account at this moment. */
  going?: boolean;
  /** The account's last version was made on another device, and what is on screen doesn't come from it. */
  newer?: boolean;
  /** What BitRelay lacks of `saved`, though the other relays have it, and the words where it is full. */
  bitrelay?: { full?: string };
  /** Since when (ms) parts of `saved` are in one place only, as far as this device knows. */
  thin?: number;
  /** Somebody else's world, as they made it. */
  maker?: string;
  /** In a headset nothing can be downloaded. */
  inXR?: boolean;
}
export type Press = "sign-in" | "save" | "download" | "open-newer" | "open-account" | "keep-own" | "full-copy" | "files" | "ask-again";
export const PRESSES: Record<Press, string> = {
  "sign-in": "Make this your account", save: "Save to account", download: "Download a copy", "open-newer": "Open the newer one", "open-account": "Open the one from your account", "keep-own": "Keep this as a world of its own",
  "full-copy": "Save a full copy", files: "Save to Files", "ask-again": "Ask again",
};
export interface Said {
  name: string;
  /** Beside the name, always in sight. Empty: there is nothing to say yet. */
  line: string;
  /** After a press on it. */
  more: string;
  presses: Press[];
  /** Something has to be done, or work is lost. */
  warn: boolean;
}

/** "21:04", and with its day once that isn't today: "21:04 on 24 December". */
export function clock(at: number, now = Date.now(), locale?: string): string {
  const time = new Date(at).toLocaleTimeString(locale ? [locale] : [], { hour: "numeric", minute: "2-digit" });
  return new Date(at).toDateString() === new Date(now).toDateString() ? time : time + " on " + new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

/** The moment a change couldn't be written. What to do then stands beside the world's name. */
export const NOT_WRITTEN = "This device couldn't keep your last changes.";
/** Somebody else's world, open in pieces, with the tools out. */
export const ON_SHARED = "You're building on a shared world. Some tools need a copy of your own.";
/** Told once, by itself: nothing stands above it that says where the world is. */
export const ONLY_HERE_ONCE = "Only in this browser, which may forget it. Make this your account to keep it.";

export function standing(s: Standing, now = Date.now(), locale?: string): Said {
  const say = (line: string, more = "", presses: Press[] = [], warn = false): Said => ({ name: s.name, line, more, presses, warn });
  const at = (ms: number) => clock(ms, now, locale), into: Press = s.account ? "save" : "sign-in";
  // Lost work comes before everything else.
  if (s.built && !s.kept) {
    const line = s.keptAt ? "Not kept since " + at(s.keptAt) + ". What you built before is safe." : "Not kept.";
    // One press makes it safe everywhere. Without an account a file is the quickest way, but not in a headset.
    const now = s.account ? " and save it to your account." : s.inXR ? "." : ", and download a copy to be safe.";
    return say(line, NOT_WRITTEN + " Leave this page open" + now, s.inXR ? [into] : s.account ? ["save", "download"] : ["download", into], true);
  }
  if (s.maker) return say("Made by " + s.maker, "Yours once you change it.");
  if (!s.built) return { ...say(""), name: "New world" };
  if (!s.account) return say("Only in this browser", "This browser may forget it. Make this your account to keep it.", ["sign-in"]);
  if (s.newer && !s.saved?.all) return say("Changed here and on another device", "This device has changes that aren't in your account, and your account has others. Both stay, whichever you choose.", ["open-account", "keep-own"]);
  if (s.newer) return say("Newer on another device", "What you see here stays on this device, whichever you choose.", ["open-newer", "keep-own"]);
  if (s.going) return say("On its way", "This version is going to your account. It's kept in this browser meanwhile.");
  if (!s.saved) return say("Only in this browser so far", "Your other devices can't open it yet.", ["save"]);
  if (s.doubt === "silent") return say("Your account can't be reached", (s.saved.all ? "This version was" : "This world was") + " saved there at " + at(s.saved.at) + ". Whether it's still there can't be told now. What you see is kept in this browser.", s.saved.all ? ["ask-again"] : ["ask-again", "save"]);
  if (s.doubt === "gone") return say("Not found in your account", "It was saved there at " + at(s.saved.at) + ", but your account doesn't show it now. It's kept in this browser: save it again for your other devices.", ["save"]);
  if (s.doubt === "torn") return say("Not complete in your account", "A part of this version is missing there, so your other devices can't open it. It's kept in this browser: save it again.", ["save"]);
  if (!s.saved.all) return say("In your account as of " + at(s.saved.at) + ", the rest in this browser", "Your other devices open it as it was at " + at(s.saved.at) + ".", ["save"]);
  if (s.thin !== undefined && now - s.thin > 86_400_000) return say("In your account, one copy only", "Only one relay has this version. Save to Files keeps a second copy.", ["files"]);
  if (s.thin !== undefined) return say("On its way", "One relay has this version so far. The Forge keeps sending it, also at your next visit.");
  if (s.bitrelay) return say("In your account", s.bitrelay.full ?? "Your other devices can open this version. BitRelay doesn't have it yet.");
  return say("In your account", "Saved at " + at(s.saved.at) + ". Your other devices can open it.");
}
