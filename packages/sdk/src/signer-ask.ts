/**
 * Ask the visitor to let this world do one thing more (protocol/10-identity.md, "Asking for more"): say what is
 * wanted, and open their sign-in address's window, from the press that needed it. What they pressed is done when
 * their answer comes back. One for each controls: the room's following and messages, and the Bag's `items`. In a
 * headset, where the sign-in address says `allowInVr`, it is asked inside VR instead (NSWP-10, "The VR way").
 */
import type { SignerMore } from "@nswp/core";
import { controlsOf, type Controls } from "./ui/model.js";
import { PAYMENT_FIRST, refusedWords } from "./refused.js";
import { worldSigner } from "./ui/identity.js";
import { askAnswerFirst, askedName } from "./ui/row-now.js";
import { outOfVr, whenScreenGone } from "./ui/vr-aside.js";

export type SignerAsk = (what: SignerMore, to: string, then: () => void) => string;

const askers = new WeakMap<Controls, SignerAsk>();

/** The asking for these controls, made once. `presenting` says whether the visitor is in a headset now. Kit-internal. */
export function askWorldSigner(controls: Controls, opts: { presenting: () => boolean }): SignerAsk {
  const made = askers.get(controlsOf(controls));
  if (made) return made;
  const waitingFor = new Map<SignerMore, { then: () => void; at: number; who: string | null }>();
  let watchingSigner = false;
  const askSigner: SignerAsk = (what, to, then) => {
    const signer = worldSigner();
    if (!watchingSigner) {
      watchingSigner = true;
      signer.onChange(() => {
        for (const [name, was] of [...waitingFor]) {
          if (!signer.more.includes(name)) continue;
          waitingFor.delete(name);
          // A say-so that comes long after the press isn't acted on: they may have forgotten what they pressed.
          // Nor on another account's: what they pressed was this one's.
          if (Date.now() - was.at < 300_000 && (was.who === null || was.who === signer.pubkey)) was.then();
        }
      });
    }
    const where = signer.host ?? "your sign-in address";
    // A sign-in address that says what it offers, and doesn't offer this: its window would have nothing to ask.
    if (signer.offers && !signer.offers.includes(what)) return `${where} doesn't let a world ${to} yet. It can be done at your home.`;
    if (signer.paymentFirst?.()) return refusedWords(PAYMENT_FIRST);
    if (askAnswerFirst()) return `Answer ${askedName(where)} first.`;
    waitingFor.set(what, { then, at: Date.now(), who: signer.pubkey ?? null });
    // Everything they have let it do already is asked for again beside it: an answer is for the whole of it.
    signer.want([...signer.more, what]);
    const here = signer.panel;
    // In a headset, out of VR for a moment for it, and back in one press (ui/vr-aside.ts).
    const inVr = opts.presenting();
    const toWindow = () => outOfVr(controls, () => ({ shown: signer.unlock(), gone: whenScreenGone(here) }), "allow").shown;
    // Where the sign-in address lets a world ask its Allow inside VR, it is asked here, on its card ("BitLogin
    // asks", ui/vr-way.ts), sent only now, at the press. Its own window, out of VR, only if it says no.
    if (inVr && signer.allowInVr) {
      void signer.askAllow().then((asked) => {
        if (asked === "drawn") return;
        controls.say(`${where} asks it outside VR for a moment.`);
        toWindow();
      });
      return `This world needs your say before it can ${to}: once. ${where} asks it here, in VR.`;
    }
    const shown = toWindow();
    // The row they pressed says that it is asking, or offers to open it where the browser held it back.
    if (!here && controlsOf(controls).rowsNow?.asks()) return "";
    if (inVr) return `This world needs your say before it can ${to}: once. ${where} asks it outside VR for a moment.`;
    return shown ? (here ? `This world needs your say before it can ${to}: once. ${where} is asking, here.` : `This world needs your say before it can ${to}: once, in the window of ${where} that has opened.`) : `Your browser held the window of ${where} back. Allow windows for this site.`;
  };
  askers.set(controlsOf(controls), askSigner);
  return askSigner;
}
