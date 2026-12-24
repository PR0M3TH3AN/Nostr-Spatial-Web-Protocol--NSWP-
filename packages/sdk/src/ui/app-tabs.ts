/**
 * What the tabs of the visitor's own apps do in a world: Wallet, Files and BitAgents, side by side (ui/apps.ts has the
 * list; docs/plans/files-money-and-agents-everywhere.md the rule). Each takes the first way that works where they are:
 *
 * 1. **The browser's own window over the world**, in a headset whose browser shows one (`windowsShownInVr`,
 *    BitBrowser): pressing the tab opens it, one press, and they stay in VR. It has everything their page has.
 * 2. **Drawn in this menu**: Wallet and Files where they chose BitLogin inside VR (ui/vr-wallet.ts), BitAgents where
 *    their client lends it (ui/lent-tab.ts; the lent tab then stands in this one's place).
 * 3. **One line that says what happens, and one button**: their page opens, out of VR for a moment where it must be,
 *    and BitAgents opens in their room, with the way back.
 *
 * Signed out, a tab says to sign in, with the button for it (ui/sign-in-here.ts); a guest account is offered "Secure
 * this account" there, beside whatever it can open already. The world reads none of it: these are the sign-in
 * address's and the client's pages, never a world's.
 *
 *   addOwnAppTabs(controls, { presenting });                      // Wallet and Files
 *   addAgentsTab(controls, agentsAction(controls, leaving), { presenting });
 */
import { agentsNote, agentsOpenHere } from "./agents-row.js";
import { AGENTS_TAB, APP_TABS, VR_FILES_TAB, VR_WALLET_TAB } from "./apps.js";
import { openOwnPage, ownPageWindow, OWN_PAGE_WINDOWS, paymentIsOpen, worldSigner } from "./identity.js";
import { leaveLentOut } from "./lent-tab.js";
import type { Controls, UiAction } from "./model.js";
import { signInHere } from "./sign-in-here.js";
import { outOfVr, whenScreenGone, windowsShownInVr, type Opened } from "./vr-aside.js";
import { vrAppNote, vrAppOnItsList } from "./vr-wallet.js";
import { askClientForSignIn, onClientScreen } from "../client-frame.js";
import type { WorldSigner } from "../signer.js";

interface AppTabOptions {
  /** Whether the visitor is in a headset now. */
  presenting?: () => boolean;
}

/** The two that are their sign-in address's: their tab, their row, and the words for them. */
const OWN_APPS = {
  wallet: { tab: VR_WALLET_TAB, icon: "coin", open: "Open your wallet", short: "Wallet", yours: "your wallet", opening: "Your wallet is opening in a tab of its own.", guests: "A guest's wallet opens" },
  files: { tab: VR_FILES_TAB, icon: "folder", open: "Open your files", short: "Files", yours: "your files", opening: "Your files are opening in a tab of their own.", guests: "A guest's files open" },
} as const;
export type OwnApp = keyof typeof OWN_APPS;

/** Their page with its site's head on, for a tab of its own: null for a guest, whom no page outside the client can see. */
const pageOfItsOwn = (signer: WorldSigner, which: OwnApp): string | null =>
  signer.page && signer.guest !== true ? signer.page + OWN_PAGE_WINDOWS[which].at.replace("?in=menu", "") : null;

/** The one button of the Wallet or the Files tab: it opens their own page, by the first way that works here. */
export function ownAppAction(controls: Controls, which: OwnApp, opts: AppTabOptions = {}): UiAction {
  const app = OWN_APPS[which];
  const signer = worldSigner();
  // Whether there is a panel is said by the client a moment after the world loads.
  onClientScreen(() => controls.signal("signer"));
  return {
    id: which,
    section: app.tab,
    icon: app.icon,
    label: app.open,
    short: app.short,
    // Beside what is drawn here too: their page has all of it. Out of the way of one file opened, or an invoice to pay.
    hidden: () => signer.state !== "unlocked" || !vrAppOnItsList(which) || (!signer.panel && !ownPageWindow(signer, which, opts.presenting) && !pageOfItsOwn(signer, which)),
    act: () => {
      if (paymentIsOpen(signer)) return;
      if (openOwnPage(controls, signer, which, opts.presenting)) return;
      const open = (): Opened => {
        if (signer.panel && askClientForSignIn(which)) return { shown: true, gone: whenScreenGone(true) };
        const page = pageOfItsOwn(signer, which);
        if (!page) return { shown: false, gone: Promise.resolve() };
        // `noopener`, as over the world (`openOwnPage`): null comes back whether it opened or not.
        window.open(page, "_blank", "noopener");
        if (!opts.presenting?.()) controls.say(app.opening);
        return { shown: true, gone: whenScreenGone(false) };
      };
      // Each reason written out: vr-aside.test.ts reads every place that may take a visitor out of VR.
      let went: Opened;
      if (which === "files") went = outOfVr(controls, open, "files");
      else went = outOfVr(controls, open, "wallet");
      if (!went.shown && !opts.presenting?.()) controls.say(`${signer.host ?? "Your sign-in address"} couldn't be shown here just now.`);
    },
  };
}

/** The one line of the Wallet or the Files tab: what its button does here. Empty where nobody can sign in. */
export function ownAppNote(which: OwnApp, opts: AppTabOptions = {}): string {
  const app = OWN_APPS[which];
  const signer = worldSigner();
  const host = signer.host ?? "your sign-in address";
  if (signer.state !== "unlocked") return signer.state === "none" && !signer.unanswered && !signer.asking ? "" : `Sign in to open ${app.yours}, here and in every world.`;
  if (ownPageWindow(signer, which, opts.presenting)) return "Opens over this world. You stay in VR.";
  const drawn = vrAppNote(which);
  if (drawn) return drawn;
  if (!signer.panel && !pageOfItsOwn(signer, which)) return signer.guest === true ? `${app.guests} from BitPortal's own menu. Secure this account to open ${app.yours} from any world.` : "";
  if (opts.presenting?.()) return `Opens ${app.yours} on ${host}, out of VR for a moment. Back into VR brings you back here.`;
  return signer.panel ? `Opens ${app.yours} over this world.` : `Opens ${app.yours} in a tab of its own, at ${host}.`;
}

/** Add one app's tab: its line, the way to sign in, and its button. */
function addAppTab(controls: Controls, tab: string, note: () => string, button: UiAction, opts: AppTabOptions): void {
  const { label, icon } = APP_TABS.find((t) => t.id === tab)!;
  // The tab's card, where its app is drawn here, is ui/vr-wallet.ts's own and stays.
  controls.addSection({ id: tab, label, icon, note });
  const signIn = signInHere(controls, tab);
  // No line, no tab: nobody to sign in to, or their client's own tab stands here (ui/lent-tab.ts).
  controls.add({ ...signIn, hidden: () => note() === "" || signIn.hidden?.() === true }, button);
  // One press where the browser opens a window over the world: the tab itself is the button (menu-press.ts says it).
  controls.onSignal((name) => {
    if (name === `tab:${tab}` && opts.presenting?.() && windowsShownInVr() && worldSigner().guest !== true) controls.run(button.id);
  });
}

/** The Wallet and Files tabs, in every world that has the sign-in row. After `addVrWayControls`, whose cards they keep. */
export function addOwnAppTabs(controls: Controls, opts: AppTabOptions = {}): void {
  for (const which of ["wallet", "files"] as const) addAppTab(controls, OWN_APPS[which].tab, () => ownAppNote(which, opts), ownAppAction(controls, which, opts), opts);
}

/** The BitAgents tab, wherever their client is on a site the page names. `row` is the page's, or an engine's own. */
export function addAgentsTab(controls: Controls, row: UiAction, opts: AppTabOptions = {}): void {
  leaveLentOut(controls, (id) => id === AGENTS_TAB && agentsOpenHere());
  addAppTab(controls, AGENTS_TAB, () => (row.hidden?.() ? "" : agentsNote()), row, opts);
}
