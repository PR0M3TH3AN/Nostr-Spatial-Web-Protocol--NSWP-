/**
 * BitLogin inside VR, the VR way, added to a place's menu in one call: its question ("BitLogin asks", ui/vr-way.ts),
 * its wallet and Files (ui/vr-wallet.ts), and under the place's own identity tab "Use BitLogin inside VR: on",
 * "Open BitLogin's own page" and "Create an account using Phone". Each is shown only where the signer's state has
 * `vr` with that part. `addViewControls` adds them this way; so does a place with an identity section of its own
 * (BitPortal's room), after handing the kit its signer (`useWorldSigner`).
 *
 *   useWorldSigner(createWorldSigner({ at }));
 *   addVrWayControls(controls, { presenting: () => renderer.xr.isPresenting });
 */
import type { Controls } from "./model.js";
import { vrWayActions, vrWaySection } from "./vr-way.js";
import { vrFilesActions, vrFilesSection, vrWalletActions, vrWalletSection } from "./vr-wallet.js";

export interface VrWayControlsOptions {
  /** Whether the visitor is in a headset now: "Create an account using Phone" is for a headset's guest. */
  presenting?: () => boolean;
  /** The place's own identity tab, where the VR way's few rows go. "you" unless it is called something else. */
  section?: string;
}

/** The tabs this adds: "BitLogin asks" (only while a question is up), "Wallet" and "Files" (only for the parts chosen). */
export const VR_WAY_TABS = 3;

export function addVrWayControls(controls: Controls, opts: VrWayControlsOptions = {}): void {
  controls.addSection(vrWaySection(() => controls.signal("signer"), () => controls.rowsNow?.told() ?? null));
  const rows = vrWayActions(controls, opts.presenting ? { presenting: opts.presenting } : {});
  controls.add(...(opts.section && opts.section !== "you" ? rows.map((r) => (r.section === "you" ? { ...r, section: opts.section } : r)) : rows));
  controls.addSection(vrWalletSection());
  controls.addSection(vrFilesSection());
  controls.add(...vrWalletActions(controls), ...vrFilesActions(controls));
}
