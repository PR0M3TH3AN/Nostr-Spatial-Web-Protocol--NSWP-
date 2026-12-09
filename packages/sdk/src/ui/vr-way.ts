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
import { outOfVr, whenScreenGone, type Opened, type VrAsideWhy } from "./vr-aside.js";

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
  }
  return parts.join(" · ");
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
  if (c.what === "pay") return `Pay ${satsWords(c.sats)}`;
  if (c.what === "take") return `Take ${satsWords(c.sats)}`;
  if (c.what === "save") return "Save it";
  if (c.what === "buy") return c.sats ? `Buy for ${satsWords(c.sats)}` : "Get it";
  if (c.what === "have") return "Show it to this world";
  if (c.what === "list") return c.starting ? "Start the list" : "Change the list";
  return "Sign it";
}

/** And the one that says no. */
export const vrNoWords = (c: VrConfirm): string => (c.what === "pay" || c.what === "buy" ? "Don't pay" : "No");

/** Which way out of VR a question's part would take, where BitLogin says it is done on its own page. */
const vrAsideFor = (what: VrConfirm["what"] | null): VrAsideWhy => (what === "pay" || what === "take" ? "wallet" : what === "save" || what === "pick" ? "files" : what === "buy" || what === "have" ? "buy" : "allow");

/** The tab BitLogin's question is drawn in: its heading and amounts on a card, with the two presses. */
export const vrWaySection = (): UiSection => ({
  id: VR_ASKS_TAB,
  label: "BitLogin asks",
  icon: "key",
  card: (): UiCard | null => {
    const c = worldSigner().confirming;
    if (!c) return null;
    return {
      title: vrQuestionTitle(c),
      tag: "BitLogin asks",
      proven: false,
      sub: vrQuestionAmounts(c),
      copy: "",
      text: "",
      picture: "",
      color: "#f2a33a",
      now: [],
      acts: c.what === "pick" ? ["bitlogin-asks-no"] : ["bitlogin-asks-yes", "bitlogin-asks-no"],
    };
  },
  note: () => (worldSigner().confirming ? "In BitLogin's own words. You chose to answer BitLogin inside VR in this world: a world you let in could show you anything here." : ""),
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
    const lines = vrQuestionLines(c);
    lines.forEach((words, i) => {
      const id = `bitlogin-asks-line-${i}`;
      rows.push(id);
      controls.add({ id, section: VR_ASKS_TAB, kind: "line", label: words, act: () => {} });
    });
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
      tone: "primary",
      icon: "check",
      label: () => {
        const c = up();
        return c ? vrYesWords(c) : "";
      },
      // Not there until 0.9 s after the question came up, and not taken sooner either.
      hidden: () => !up() || up()!.what === "pick" || !ready(),
      act: () => {
        if (!signer.confirm(true)) controls.say("A moment: press again.");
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
        signer.confirm(false);
        controls.say("Nothing was done.");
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
      label: "Sign In using Phone",
      short: "Sign in",
      // For the guest a headset is using, who has an account of their own already: it takes the guest's place here.
      hidden: () => !opts.presenting?.() || signer.state !== "unlocked" || signer.guest !== true,
      act: () => {
        outOfVr(
          controls,
          () => {
            const phone = signer.signInFromPhone();
            void phone.done.then((signedIn) => signedIn && controls.say(`You are signed in as ${signer.name ?? "your account"}.`));
            return { shown: phone.opened, gone: phone.done.then(() => undefined) };
          },
          "sign-in",
        );
      },
    },
    {
      id: "create-from-phone",
      section: "you",
      icon: "key",
      label: "Create an account using Phone",
      short: "Create",
      // For the guest a headset is using: the pairing is one of the two things that leave VR.
      hidden: () => !opts.presenting?.() || signer.state !== "unlocked" || signer.guest !== true,
      act: () => {
        outOfVr(
          controls,
          () => {
            const phone = signer.createFromPhone();
            void phone.done.then((made) => made && controls.say("Your account is made, with everything this guest had. You are signed in as it."));
            return { shown: phone.opened, gone: phone.done.then(() => undefined) };
          },
          "secure",
        );
      },
    },
  ];
}
