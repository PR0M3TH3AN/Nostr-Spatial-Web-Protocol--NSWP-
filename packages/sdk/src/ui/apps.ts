/**
 * The visitor's own apps in the menu: their money, their files and their agents, as tabs side by side in every world
 * (docs/plans/files-money-and-agents-everywhere.md). This is the one list of them: their order, names, icons and tabs.
 * What each does where the visitor is, is in ui/app-tabs.ts. One more app (BitSocial) is one more entry here, and one there.
 *
 * They are the visitor's, never a world's. Under a client that draws the menu a world leaves them out, and the
 * client's own stand in their place (menu-above.ts).
 */
import type { IconName } from "./icons.js";

// Twelve letters at most, as a client's menu takes a tab's id (core menu.ts, `TAB_NAME`): "bl" for BitLogin.
export const VR_WALLET_TAB = "bl-wallet";
export const VR_FILES_TAB = "bl-files";
/** BitAgents, by the name the client's own tab has, and the one it lends (ui/lent-tab.ts). */
export const AGENTS_TAB = "agents";

export interface AppTab {
  id: string;
  label: string;
  icon: IconName;
}

export const APP_TABS: readonly AppTab[] = [
  { id: VR_WALLET_TAB, label: "Wallet", icon: "coin" },
  { id: VR_FILES_TAB, label: "Files", icon: "folder" },
  { id: AGENTS_TAB, label: "BitAgents", icon: "chat" },
];
