/**
 * BitLogin inside VR, "the VR way" (BitLogin's docs/vr-way.md; NSWP docs/backlog/everything-in-vr.md). Where the
 * visitor chose it at the pairing, on their phone, BitLogin hands this world careful questions to draw (a payment, a
 * purchase, a file, a post, a world's list) in its own words and amounts. The kit draws them in the menu, the same
 * on a flat screen and in a headset, and sends the visitor's press back: never sooner than 0.9 s after the question
 * came up, and within a minute.
 *
 *   controls.addSection(vrWaySection());
 *   controls.add(...vrWayActions(controls, { presenting }));
 *
 * Every word of a question is BitLogin's, drawn as it came. What the visitor was told when they chose it still holds:
 * a world they let in could show them anything here.
 */
import { VR_CONFIRM, type VrConfirm, type VrPart } from "@nswp/core";
import type { Controls, UiAction, UiCard, UiSection } from "./model.js";
import { worldSigner } from "./identity.js";
import { outOfVr, whenScreenGone, windowsShownInVr, type Opened, type VrAsideWhy } from "./vr-aside.js";

/** The tab a question is drawn in, there only while one is up. */
// Twelve letters at most, as a client's menu takes a tab's id (core menu.ts, `TAB_NAME`): "bl" for BitLogin.
export const VR_ASKS_TAB = "bl-asks";
/** What BitLogin says where something is done only on its own page. */
export const OWN_PAGE_WORDS = "Do this on BitLogin's own page.";

/** Whether this world may draw that part of BitLogin in VR, as the visitor chose. */
export function vrHas(part: VrPart): boolean {
  return worldSigner().vr.includes(part);
}

/**
 * Open BitLogin's screen for something, from the visitor's press: drawn here where the visitor chose BitLogin inside
 * VR for that part (it comes back as a question, `vrWaySection`), and otherwise out of VR for a moment (`outOfVr`).
 */
export function vrOrAside(controls: Controls, part: VrPart, open: () => Opened, why: VrAsideWhy): Opened {
  return vrHas(part) ? open() : outOfVr(controls, open, why);
}

const satsWords = (n: number | undefined): string => `${(n ?? 0).toLocaleString("en")} ${n === 1 ? "sat" : "sats"}`;
const sizeWords = (n: number | undefined): string => {
  const v = n ?? 0;
  return v < 1024 ? `${v} bytes` : v < 1024 * 1024 ? `${Math.round(v / 1024)} KB` : `${(v / 1024 / 1024).toFixed(1)} MB`;
};

/** The question's heading: BitLogin's title where it gave one, else what is asked, with its amount. */
export function vrQuestionTitle(c: VrConfirm): string {
  if (c.title) return c.title;
  if (c.what === "allow") return `Allow ${c.siteName ?? c.site ?? "this site"}?`;
  if (c.what === "pay") return `Pay ${satsWords(c.sats)}`;
  if (c.what === "take") return `Take ${satsWords(c.sats)}`;
  if (c.what === "save") return `Save ${c.name ?? "this file"} to your files`;
  if (c.what === "pick") return "Choose a file for this world";
  if (c.what === "buy" || c.what === "have") return "Buy this";
  if (c.what === "list") return c.starting ? "Start this world's list" : "Change this world's list";
  return "Sign this";
}

/** The amounts, in one line, as BitLogin read them. */
export function vrQuestionAmounts(c: VrConfirm): string {
  const parts: string[] = [];
  if (c.what === "buy") {
    if (c.sats !== undefined) parts.push(c.total !== undefined && c.total !== c.sats ? `${satsWords(c.sats)} to pay, of ${satsWords(c.total)}` : satsWords(c.sats));
    if (c.fee) parts.push(`at most ${satsWords(c.fee)} for routing`);
    if (c.seller) parts.push(`from ${c.seller}`);
    if (c.service) parts.push(`through ${c.service}`);
    if (c.lasts) parts.push(`lasts ${Math.max(1, Math.round(c.lasts / 86400))} ${Math.round(c.lasts / 86400) === 1 ? "day" : "days"}`);
  } else if (c.what === "pay") {
    parts.push(satsWords(c.sats));
    if (c.fee !== undefined) parts.push(`at most ${satsWords(c.fee)} for routing`);
  } else if (c.what === "take") {
    parts.push(satsWords(c.sats));
    if (c.mint) parts.push(`from ${c.mint}`);
  } else if (c.what === "save") {
    if (c.size !== undefined) parts.push(sizeWords(c.size));
    if (c.private !== undefined) parts.push(c.private ? "kept private" : "public: anyone with its address can fetch it");
  } else if (c.what === "allow") {
    if (c.site) parts.push(c.site);
    if (c.family) parts.push(c.family);
    if (c.lasts) parts.push(`for ${lastsWords(c.lasts)}`);
  }
  return parts.join(" · ");
}

const lastsWords = (s: number): string => {
  const [n, unit] = s >= 86400 ? [Math.round(s / 86400), "day"] : s >= 3600 ? [Math.round(s / 3600), "hour"] : [Math.max(1, Math.round(s / 60)), "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
};

/** One row of an Allow, as drawn: BitLogin's heading where its group changes, or one thing it would allow. */
export interface VrAllowRow {
  heading: boolean;
  words: string;
  sensitive: boolean;
}

/**
 * An Allow's rows, in BitLogin's order with the sensitive ones last (as core reads them): a heading wherever the group
 * changes, and each line, a sensitive one marked as such in its words, so every menu shows it.
 */
export function vrAllowRows(c: VrConfirm): VrAllowRow[] {
  const rows: VrAllowRow[] = [];
  let group: string | null = null;
  for (const l of c.allows ?? []) {
    if (l.group !== group && l.group) rows.push({ heading: true, words: l.group, sensitive: l.sensitive });
    group = l.group;
    rows.push({ heading: false, words: l.sensitive ? `Sensitive: ${l.words}` : l.words, sensitive: l.sensitive });
  }
  return rows;
}

/** The lines under it: BitLogin's warning, its words, and each part of a price. */
export function vrQuestionLines(c: VrConfirm): string[] {
  return [
    ...(c.warning ? [c.warning] : []),
    ...(c.words ?? []),
    ...(c.lines ?? []).map((l) => `${l.label ?? l.role}: ${satsWords(l.sats)}${l.paid ? ", paid already" : ""}`),
  ];
}

/** The press that says yes, in words that say what it does. */
export function vrYesWords(c: VrConfirm): string {
  if (c.what === "allow") return "Allow";
  if (c.what === "pay") return `Pay ${satsWords(c.sats)}`;
  if (c.what === "take") return `Take ${satsWords(c.sats)}`;
  if (c.what === "save") return "Save it";
  if (c.what === "buy") return c.sats ? `Buy for ${satsWords(c.sats)}` : "Get it";
  if (c.what === "have") return "Show it to this world";
  if (c.what === "list") return c.starting ? "Start the list" : "Change the list";
  return "Sign it";
}

/** And the one that says no. */
export const vrNoWords = (c: VrConfirm): string => (c.what === "pay" || c.what === "buy" ? "Don't pay" : c.what === "allow" ? "Not now" : "No");

/** The account an Allow is answered as, by its number: the one BitLogin chose first, until the visitor presses another. */
let allowAs: { confirm: string; n: number } | null = null;
const allowingAs = (c: VrConfirm): number | undefined => (allowAs?.confirm === c.confirm ? allowAs.n : c.chosen);

/**
 * An account's picture, decoded here from what BitLogin sent (never fetched), and drawn only where it is within
 * `VR_CONFIRM.picturePx` on a side. Undefined while it decodes, null where it is not drawn.
 */
const faces = new Map<string, HTMLImageElement | null>();
const decoding = new Set<string>();
function vrFace(picture: string | undefined, decoded?: () => void): HTMLImageElement | null | undefined {
  if (!picture || typeof Image === "undefined") return null;
  if (faces.has(picture)) return faces.get(picture);
  if (decoding.has(picture)) return undefined;
  if (faces.size > 24) faces.clear();
  decoding.add(picture);
  const img = new Image();
  const done = (ok: boolean) => {
    decoding.delete(picture);
    faces.set(picture, ok && img.naturalWidth > 0 && img.naturalWidth <= VR_CONFIRM.picturePx && img.naturalHeight <= VR_CONFIRM.picturePx ? img : null);
    decoded?.();
  };
  img.onload = () => done(true);
  img.onerror = () => done(false);
  img.src = picture;
  return undefined;
}

/** Which way out of VR a question's part would take, where BitLogin says it is done on its own page. */
const vrAsideFor = (what: VrConfirm["what"] | null): VrAsideWhy => (what === "pay" || what === "take" ? "wallet" : what === "save" || what === "pick" ? "files" : what === "buy" || what === "have" ? "buy" : "allow");

/**
 * The tab BitLogin's question is drawn in: its heading and amounts on a card, with the two presses. For an Allow the
 * card is the account it would be allowed as: its picture where BitLogin sent one that fits, else its colour.
 * `redraw` is called when such a picture has been decoded.
 */
export const vrWaySection = (redraw?: () => void): UiSection => ({
  id: VR_ASKS_TAB,
  label: "BitLogin asks",
  icon: "key",
  card: (): UiCard | null => {
    const c = worldSigner().confirming;
    if (!c) return null;
    const as = c.what === "allow" ? c.accounts?.find((a) => a.n === allowingAs(c)) : undefined;
    const face = as ? vrFace(as.picture, redraw) : null;
    return {
      title: vrQuestionTitle(c),
      tag: "BitLogin asks",
      proven: false,
      sub: vrQuestionAmounts(c),
      copy: "",
      text: as ? `As ${as.name}${as.short && as.short !== as.name ? ` · ${as.short}` : ""}` : "",
      picture: "",
      ...(face ? { face } : {}),
      color: as?.color ?? "#f2a33a",
      now: [],
      acts: c.what === "pick" ? ["bitlogin-asks-no"] : ["bitlogin-asks-yes", "bitlogin-asks-no"],
    };
  },
  note: () => {
    const signer = worldSigner();
    if (!signer.confirming) return "";
    // An Allow asked in VR because BitLogin lets every world ask one so, where the visitor never chose the VR way.
    if (signer.confirming.what === "allow" && !signer.vr.length) return "In BitLogin's own words, asked inside VR, where BitLogin's own page can't be seen: a world could show you anything here.";
    return "In BitLogin's own words. You chose to answer BitLogin inside VR in this world: a world you let in could show you anything here.";
  },
});

/**
 * The presses: yes and no on a question, a row for each of its lines and each file of a pick, "Use BitLogin inside
 * VR: on" (which turns it off), and for a guest in a headset "Sign In using Phone" (their real account) and "Create an
 * account using Phone" (the guest made one): both paths, as BitLogin's own client offers a guest.
 */
export function vrWayActions(controls: Controls, opts: { presenting?: () => boolean } = {}): UiAction[] {
  const signer = worldSigner();
  let shown: string | null = null;
  let rows: string[] = [];
  let lastWhat: VrConfirm["what"] | null = null;
  let ownPageUntil = 0;
  const up = () => signer.confirming;
  /** The rows that change with each question: its lines, and a pick's files. */
  const lay = (): void => {
    const c = up();
    const now = c ? c.confirm : null;
    if (now === shown) return;
    shown = now;
    for (const id of rows) controls.remove(id);
    rows = [];
    if (!c) return;
    lastWhat = c.what;
    const lines = c.what === "allow" ? [] : vrQuestionLines(c);
    lines.forEach((words, i) => {
      const id = `bitlogin-asks-line-${i}`;
      rows.push(id);
      controls.add({ id, section: VR_ASKS_TAB, kind: "line", label: words, act: () => {} });
    });
    if (c.what === "allow") {
      allowAs = null;
      // Which account: a row for each where there is a choice, the one it would be allowed as on.
      const accounts = c.accounts ?? [];
      if (accounts.length > 1) {
        accounts.forEach((a, i) => {
          const id = `bitlogin-asks-as-${i}`;
          rows.push(id);
          controls.add({
            id,
            section: VR_ASKS_TAB,
            icon: "you",
            label: `As ${a.name}${a.short && a.short !== a.name ? ` · ${a.short}` : ""}`,
            on: () => (up() ? allowingAs(up()!) === a.n : false),
            act: () => {
              const now = up();
              if (now?.confirm !== c.confirm) return;
              allowAs = { confirm: c.confirm, n: a.n };
              controls.signal("signer");
            },
          });
        });
      }
      const allow = [...(c.warning ? [{ heading: false, words: c.warning, sensitive: true }] : []), ...vrAllowRows(c), ...(c.more ? [{ heading: false, words: c.more, sensitive: false }] : [])];
      allow.forEach((r, i) => {
        const id = `bitlogin-asks-allow-${i}`;
        rows.push(id);
        controls.add({ id, section: VR_ASKS_TAB, kind: "line", icon: r.heading ? "list" : r.sensitive ? "key" : "check", ...(r.sensitive ? { tone: "warn" as const } : {}), label: r.words, act: () => {} });
      });
    }
    (c.files ?? []).forEach((file, i) => {
      const id = `bitlogin-asks-file-${i}`;
      rows.push(id);
      controls.add({
        id,
        section: VR_ASKS_TAB,
        icon: "list",
        label: `${file.name} · ${sizeWords(file.size)}${file.folder ? ` · ${file.folder}` : ""}${file.private ? "" : " · public"}`,
        // A press sooner than 0.9 s after the question came up isn't taken: it may have been meant for what was there.
        act: () => {
          if (!signer.confirm(true, file.id)) controls.say("A moment: press again.");
        },
      });
    });
    // The menu comes up on the question, and the press that says yes is offered once the guard has passed.
    controls.signal(`show:${VR_ASKS_TAB}`);
    setTimeout(() => controls.signal("signer"), VR_CONFIRM.guardMs + 20);
  };
  signer.onChange(() => {
    lay();
    controls.signal("signer");
  });
  signer.onRefusedWords((words) => {
    controls.say(words);
    if (words === OWN_PAGE_WORDS) {
      ownPageUntil = Date.now() + VR_CONFIRM.withinMs;
      controls.signal("signer");
    }
  });
  const ready = (): boolean => {
    const c = up();
    return !!c && Date.now() - c.shown >= VR_CONFIRM.guardMs;
  };
  return [
    {
      id: "bitlogin-asks-yes",
      section: VR_ASKS_TAB,
      // Allow and Not now are drawn alike: neither is the one to press.
      get tone() {
        return up()?.what === "allow" ? ("normal" as const) : ("primary" as const);
      },
      icon: "check",
      label: () => {
        const c = up();
        return c ? vrYesWords(c) : "";
      },
      // Not there until 0.9 s after the question came up, and not taken sooner either.
      hidden: () => !up() || up()!.what === "pick" || !ready(),
      act: () => {
        const c = up();
        if (!signer.confirm(true, undefined, c?.what === "allow" ? allowingAs(c) : undefined)) controls.say("A moment: press again.");
      },
    },
    {
      id: "bitlogin-asks-no",
      section: VR_ASKS_TAB,
      icon: "close",
      label: () => {
        const c = up();
        return c ? vrNoWords(c) : "";
      },
      hidden: () => !up(),
      act: () => {
        const c = up();
        const allowing = c?.what === "allow";
        signer.confirm(false, undefined, allowing ? allowingAs(c) : undefined);
        controls.say(allowing ? "Nothing was allowed." : "Nothing was done.");
      },
    },
    {
      id: "bitlogin-own-page",
      section: "you",
      icon: "key",
      label: () => `Open ${signer.host ?? "BitLogin"}'s own page`,
      short: "BitLogin",
      // For a minute after BitLogin said that is where it is done.
      hidden: () => Date.now() > ownPageUntil,
      act: () => {
        ownPageUntil = 0;
        outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(signer.panel) }), vrAsideFor(lastWhat));
      },
    },
    {
      id: "vr-way",
      section: "you",
      icon: "vr",
      label: "Use BitLogin inside VR: on",
      short: "In VR",
      on: () => signer.vr.length > 0,
      hidden: () => signer.vr.length === 0,
      act: () => {
        signer.vrOff();
        controls.say(`BitLogin inside VR is off for this world: what it asks is on its own page again. Turning it back on is done on your phone, at a pairing.`);
      },
    },
    {
      id: "sign-in-from-phone",
      section: "you",
      icon: "key",
      // BitLogin's own window over the world where the browser shows windows in VR (BitBrowser), else the phone.
      label: () => (windowsShownInVr() ? "Sign In" : "Sign In using Phone"),
      short: "Sign in",
      // For the guest a headset is using, who has an account of their own already: it takes the guest's place here.
      hidden: () => !opts.presenting?.() || signer.state !== "unlocked" || signer.guest !== true,
      act: () => {
        if (windowsShownInVr()) {
          outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(signer.panel) }), "sign-in");
          return;
        }
        outOfVr(
          controls,
          () => {
            const phone = signer.signInFromPhone();
            void phone.done.then((signedIn) => signedIn && controls.say(`You are signed in as ${signer.name ?? "your account"}.`));
            return { shown: phone.opened, gone: phone.done.then(() => undefined) };
          },
          "phone",
        );
      },
    },
    {
      id: "create-from-phone",
      section: "you",
      icon: "key",
      // BitLogin's own window over the world, securing this guest, where the browser shows windows in VR (BitBrowser);
      // else the phone.
      label: () => (windowsShownInVr() ? "Create an account" : "Create an account using Phone"),
      short: "Create",
      // For the guest a headset is using: the pairing is one of the two things that leave VR.
      hidden: () => !opts.presenting?.() || signer.state !== "unlocked" || signer.guest !== true,
      act: () => {
        if (windowsShownInVr()) {
          outOfVr(controls, () => ({ shown: signer.secureInWindow(), gone: whenScreenGone(signer.panel) }), "secure");
          return;
        }
        outOfVr(
          controls,
          () => {
            const phone = signer.createFromPhone();
            void phone.done.then((made) => made && controls.say("Your account is made, with everything this guest had. You are signed in as it."));
            return { shown: phone.opened, gone: phone.done.then(() => undefined) };
          },
          "phone",
        );
      },
    },
  ];
}
