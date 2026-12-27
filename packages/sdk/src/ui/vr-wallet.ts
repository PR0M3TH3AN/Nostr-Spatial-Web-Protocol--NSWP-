/**
 * BitLogin's wallet and Files, drawn in the menu where the visitor chose BitLogin inside VR for them (the VR way:
 * BitLogin's docs/vr-way.md; ui/vr-way.ts draws its questions). Two tabs, there only for the parts chosen:
 *
 * - **Wallet:** what it holds, large; Receive (an amount, then the invoice as a code to scan with their phone,
 *   "Waiting for the payment.", Copy invoice, and Back), Pay an invoice, and Take a token. Paying and taking are put
 *   to them as BitLogin's question first.
 * - **Files:** a row for each of their files. Opened, one is shown on the card: a picture as itself, words as words.
 *   A picture taken in a headset is saved here, at their press, as BitLogin's question (camera.ts, `keepElsewhere`).
 *
 *   controls.addSection(vrWalletSection(), vrFilesSection());
 *   controls.add(...vrWalletActions(controls), ...vrFilesActions(controls));
 *
 * Every amount is BitLogin's own reading. Nothing here holds a key, a token or a file for longer than it is shown.
 */
import { qrModules, type VrFile, type VrWallet } from "@nswp/core";
import type { Controls, UiAction, UiCard, UiSection } from "./model.js";
import { worldSigner } from "./identity.js";
import { vrHas } from "./vr-way.js";
import { setKeptElsewhere } from "../save-file.js";
import { CHECKING_PAID, closedWord, NOT_PAID, PAY_UNHEARD, type PayAnswer } from "../pay-answer.js";

// Twelve letters at most, as a client's menu takes a tab's id (core menu.ts, `TAB_NAME`): "bl" for BitLogin.
export const VR_WALLET_TAB = "bl-wallet";
export const VR_FILES_TAB = "bl-files";
/** How often a claim is asked while an invoice waits to be paid, and for how long. */
export const VR_RECEIVE = { everyMs: 3000, forMs: 10 * 60_000 } as const;

const satsSaid = (n: number): string => `${n.toLocaleString("en")} ${n === 1 ? "sat" : "sats"}`;
const sizeSaid = (n: number): string => (n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A code to scan, drawn black on white with its quiet zone, as a canvas: null where there is no page to draw on. */
export function qrCanvas(text: string, px = 6): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const rows = qrModules(text);
  const n = rows.length + 8;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n * px;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#000";
  rows.forEach((row, y) => row.forEach((on, x) => on && g.fillRect((x + 4) * px, (y + 4) * px, px, px)));
  return canvas;
}

// ---- The wallet

interface WalletState {
  wallet: VrWallet | null;
  loading: boolean;
  receiving: { invoice: string; quote: string; sats: number; code: HTMLCanvasElement | null; until: number } | null;
}
const vrWalletNow: WalletState = { wallet: null, loading: false, receiving: null };

/** The wallet's tab: what it holds, or the invoice waiting to be paid. There only where the visitor chose it. */
export const vrWalletSection = (): UiSection => ({
  id: VR_WALLET_TAB,
  label: "Wallet",
  icon: "coin",
  card: (): UiCard | null => {
    if (!vrHas("wallet")) return null;
    const r = vrWalletNow.receiving;
    if (r) return { title: `Receive ${satsSaid(r.sats)}`, tag: "BitLogin wallet", proven: false, sub: "Waiting for the payment. Scan the code with the phone that pays.", copy: "", text: "", picture: "", color: "#f2a33a", now: [], ...(r.code ? { draw: () => r.code } : {}), acts: ["wallet-copy-invoice", "wallet-back"] };
    const w = vrWalletNow.wallet;
    return {
      title: w ? satsSaid(w.balance) : vrWalletNow.loading ? "Reading your wallet…" : "Your wallet",
      tag: "BitLogin wallet",
      proven: false,
      sub: w ? (w.mints.length ? w.mints.map((m) => `${satsSaid(m.sats)} at ${mintHost(m.mint)}`).join(" · ") : "No mint added yet: add one on BitLogin's own page.") : "",
      copy: "",
      text: "",
      picture: "",
      color: "#f2a33a",
      now: [],
    };
  },
  note: () => (vrHas("wallet") ? "Your BitLogin wallet, drawn here because you chose BitLogin inside VR in this world. Paying asks you first, in BitLogin's words." : ""),
});

const mintHost = (mint: string): string => {
  try {
    return new URL(mint).host;
  } catch {
    return mint;
  }
};

/** The wallet's presses. */
export function vrWalletActions(controls: Controls): UiAction[] {
  const signer = worldSigner();
  const changed = () => controls.signal("signer");
  const load = async (): Promise<void> => {
    if (vrWalletNow.loading || !vrHas("wallet")) return;
    vrWalletNow.loading = true;
    changed();
    const got = await signer.walletState().catch(() => null);
    vrWalletNow.loading = false;
    if (got) vrWalletNow.wallet = got;
    changed();
  };
  let claiming: ReturnType<typeof setTimeout> | null = null;
  const stopReceiving = () => {
    if (claiming) clearTimeout(claiming);
    claiming = null;
    vrWalletNow.receiving = null;
    changed();
  };
  const claim = (): void => {
    const r = vrWalletNow.receiving;
    if (!r) return;
    if (Date.now() > r.until) {
      stopReceiving();
      return controls.say("The invoice wasn't paid in ten minutes, so it was put away. Nothing was received.");
    }
    claiming = setTimeout(async () => {
      const got = await signer.walletClaim(r.quote).catch(() => null);
      if (vrWalletNow.receiving !== r) return;
      if (got?.claimed) {
        vrWalletNow.wallet = got;
        stopReceiving();
        return controls.say(`${satsSaid(r.sats)} arrived in your wallet.`);
      }
      claim();
    }, VR_RECEIVE.everyMs);
  };
  // Read once the visitor has the wallet here, and again when it comes back.
  let had = false;
  signer.onChange(() => {
    const has = vrHas("wallet");
    if (has && !had) void load();
    if (!has) {
      vrWalletNow.wallet = null;
      if (vrWalletNow.receiving) stopReceiving();
    }
    had = has;
  });
  const home = () => !vrHas("wallet") || !!vrWalletNow.receiving;
  return [
    {
      id: "wallet-receive",
      section: VR_WALLET_TAB,
      kind: "field",
      fits: "number",
      icon: "coin",
      label: "Receive: how many sats?",
      short: "Receive",
      hidden: home,
      act: async (typed) => {
        const sats = Number(String(typed ?? "").replace(/[\s,_]/g, ""));
        if (!Number.isSafeInteger(sats) || sats < 1) return controls.say("Type a number of sats to receive, then press Receive.");
        const got = await signer.walletReceive(sats).catch(() => null);
        if (!got) return;
        vrWalletNow.receiving = { ...got, code: qrCanvas(got.invoice.toUpperCase()), until: Date.now() + VR_RECEIVE.forMs };
        changed();
        claim();
      },
    },
    {
      id: "wallet-send",
      section: VR_WALLET_TAB,
      kind: "field",
      fits: "plain",
      icon: "tip",
      label: "Pay a lightning invoice",
      short: "Pay",
      hidden: home,
      act: async (typed) => {
        if (!String(typed ?? "").trim()) return controls.say("Paste or type the invoice to pay, then press Pay.");
        let answer = await signer.walletSendAnswer(String(typed)).catch((): PayAnswer => ({ is: "unanswered" }));
        // Its page was closed with nothing said: asked after first, and what is heard later still is said then.
        const later = answer.is === "unanswered" ? answer.later : undefined;
        if (later) {
          controls.say(CHECKING_PAID);
          answer = (await closedWord(later)) ?? answer;
          if (answer.is === "declined") return controls.say(NOT_PAID);
        }
        if (answer.is === "paid") {
          controls.say("Paid.");
          void load();
        }
        if (answer.is === "unanswered")
          void later?.then((after) => {
            if (after.is !== "paid") return;
            controls.say("Paid.");
            void load();
          });
        // Their No needs no words, and BitLogin's own are said as they come. Of anything else, only what is known.
        if (answer.is === "unanswered" || (answer.is === "refused" && !answer.words)) controls.say(PAY_UNHEARD);
      },
    },
    {
      id: "wallet-take",
      section: VR_WALLET_TAB,
      kind: "field",
      fits: "plain",
      icon: "coin",
      label: "Take a token you were given",
      short: "Take",
      hidden: home,
      act: async (typed) => {
        if (!String(typed ?? "").trim()) return controls.say("Paste or type the token, then press Take.");
        const got = await signer.walletTake(String(typed)).catch(() => null);
        if (got) {
          vrWalletNow.wallet = got;
          controls.say(`Taken. Your wallet holds ${satsSaid(got.balance)}.`);
          changed();
        }
      },
    },
    {
      id: "wallet-refresh",
      section: VR_WALLET_TAB,
      icon: "turn",
      label: "Read it again",
      short: "Refresh",
      hidden: home,
      act: () => load(),
    },
    {
      id: "wallet-copy-invoice",
      section: VR_WALLET_TAB,
      kind: "copy",
      icon: "link",
      label: "Copy invoice",
      copy: () => vrWalletNow.receiving?.invoice ?? "",
      hidden: () => !vrWalletNow.receiving,
      act: () => {},
    },
    {
      id: "wallet-back",
      section: VR_WALLET_TAB,
      icon: "previous",
      label: "Back to the wallet",
      hidden: () => !vrWalletNow.receiving,
      act: () => stopReceiving(),
    },
  ];
}

// ---- Files

interface FilesState {
  files: VrFile[] | null;
  loading: boolean;
  open: { file: VrFile; type: string; picture: CanvasImageSource | null; text: string } | null;
}
const vrFilesNow: FilesState = { files: null, loading: false, open: null };

/** The Files tab: a file opened, on its card. There only where the visitor chose it. */
export const vrFilesSection = (): UiSection => ({
  id: VR_FILES_TAB,
  label: "Files",
  icon: "list",
  card: (): UiCard | null => {
    if (!vrHas("files")) return null;
    const o = vrFilesNow.open;
    if (!o) return { title: vrFilesNow.files ? (vrFilesNow.files.length === 1 ? "1 file" : `${vrFilesNow.files.length} files`) : vrFilesNow.loading ? "Reading your files…" : "Your files", tag: "BitLogin files", proven: false, sub: "", copy: "", text: "", picture: "", color: "#f2a33a", now: [] };
    return {
      title: o.file.name,
      tag: "BitLogin files",
      proven: false,
      sub: [o.type, sizeSaid(o.file.size), o.file.folder, o.file.private ? "private" : "public"].filter(Boolean).join(" · "),
      copy: "",
      text: o.text,
      picture: "",
      color: "#f2a33a",
      now: [],
      ...(o.picture ? { draw: () => o.picture } : {}),
      acts: ["files-back"],
    };
  },
  note: () => (vrHas("files") ? "Your BitLogin files, drawn here because you chose BitLogin inside VR in this world." : ""),
});

/** The most of a text file shown on its card. */
const TEXT_SHOWN = 1200;

/** The Files presses: one row for each file, and Back. A picture taken in a headset is saved here too. */
export function vrFilesActions(controls: Controls): UiAction[] {
  const signer = worldSigner();
  const changed = () => controls.signal("signer");
  let rows: string[] = [];
  const lay = (): void => {
    for (const id of rows) controls.remove(id);
    rows = [];
    (vrFilesNow.files ?? []).forEach((file, i) => {
      const id = `files-${i}`;
      rows.push(id);
      controls.add({
        id,
        section: VR_FILES_TAB,
        icon: file.type.startsWith("image/") ? "camera" : "list",
        label: `${file.name} · ${sizeSaid(file.size)}${file.folder ? ` · ${file.folder}` : ""}`,
        hidden: () => !vrHas("files") || !!vrFilesNow.open,
        act: () => open(file),
      });
    });
    changed();
  };
  const load = async (): Promise<void> => {
    if (vrFilesNow.loading || !vrHas("files")) return;
    vrFilesNow.loading = true;
    changed();
    const got = await signer.filesList().catch(() => null);
    vrFilesNow.loading = false;
    if (got) vrFilesNow.files = got;
    lay();
  };
  const open = async (file: VrFile): Promise<void> => {
    const got = await signer.fileOpen(file.id).catch(() => null);
    if (!got) return controls.say(`${file.name} couldn't be opened here.`);
    let picture: CanvasImageSource | null = null;
    let text = "";
    if (got.type.startsWith("image/") && typeof createImageBitmap === "function") picture = await createImageBitmap(new Blob([got.bytes as BlobPart], { type: got.type })).catch(() => null);
    else if (got.type.startsWith("text/") || got.type === "application/json") {
      const all = new TextDecoder().decode(got.bytes.slice(0, TEXT_SHOWN * 4));
      text = all.length > TEXT_SHOWN ? `${all.slice(0, TEXT_SHOWN)}…` : all;
    }
    vrFilesNow.open = { file, type: got.type, picture, text };
    if (!picture && !text) controls.say(`${file.name} can't be shown in VR. Its name and size are on the card.`);
    changed();
  };
  let had = false;
  signer.onChange(() => {
    const has = vrHas("files");
    if (has && !had) void load();
    if (!has) {
      vrFilesNow.files = null;
      vrFilesNow.open = null;
      lay();
    }
    had = has;
  });
  // A picture or clip taken in a headset is saved to their BitLogin files, at their press, as BitLogin's question.
  setKeptElsewhere({
    here: () => vrHas("files"),
    keep: async (blob, name) => {
      const saved = await signer.fileSave({ name, type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()), private: true }).catch(() => null);
      if (saved) void load();
      return !!saved;
    },
  });
  return [
    {
      id: "files-back",
      section: VR_FILES_TAB,
      icon: "previous",
      label: "Back to your files",
      hidden: () => !vrFilesNow.open,
      act: () => {
        vrFilesNow.open = null;
        changed();
      },
    },
    {
      id: "files-refresh",
      section: VR_FILES_TAB,
      icon: "turn",
      label: "Read them again",
      short: "Refresh",
      hidden: () => !vrHas("files") || !!vrFilesNow.open,
      act: () => load(),
    },
  ];
}
