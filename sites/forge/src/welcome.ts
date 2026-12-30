import { firstStroke, uxFixes } from "./ux-fixes.js";
import { deviceForms, worldSigner } from "nswp-sdk/three";
import { account } from "./cloud.js";
import { toolPaths } from "./tool-icons.js";
import { sha256Hex } from "./voxel/canonical.js";

function notice(phone: boolean, dismiss: () => void) {
  const dialog = document.createElement("dialog");
  dialog.id = "forge-welcome";
  dialog.setAttribute("aria-labelledby", "forge-welcome-title");
  dialog.setAttribute("aria-describedby", "forge-welcome-copy");
  dialog.classList.toggle("phone", phone);
  dialog.innerHTML = `<style>
    #forge-welcome {
      color-scheme:dark; color:#fafafa; background:#212121; box-sizing:border-box;
      width:min(420px,100vw - 32px); max-height:calc(100dvh - 24px); overflow:auto;
      margin:auto; padding:clamp(20px,5vw,30px); border:1px solid #ffffff20;
      border-radius:14px; box-shadow:0 12px 48px #0004; font:15px/1.5 system-ui,sans-serif;
    }
    #forge-welcome::backdrop { background:#0008 }
    #forge-welcome.phone::backdrop {
      background:linear-gradient(#ffffff0a 1px,transparent 1px),
        linear-gradient(90deg,#ffffff0a 1px,transparent 1px), #383838;
      background-size:32px 32px;
    }
    #forge-welcome header {display:flex;gap:10px;align-items:center;letter-spacing:.14em;font:bold 12px monospace;color:#ccc}
    #forge-welcome h2 {font:600 24px/1.2 system-ui;margin:16px 0 10px}
    #forge-welcome p {margin:0 0 22px;color:#ddd}
    #forge-welcome footer {display:flex;gap:10px;flex-wrap:wrap}
    #forge-welcome :is(a,button) {flex:auto;display:grid;place-items:center;box-sizing:border-box;
      cursor:pointer;border:none;border-radius:7px;padding:10px 12px;min-height:44px;
      font:600 14px system-ui;background:#383838;color:white;text-decoration:none}
    #forge-welcome.phone footer {flex-direction:column}
    #forge-welcome:not(.phone) button, #forge-welcome.phone a {background:#eee;color:#161616}
    #forge-welcome :is(a,button):hover {filter:brightness(1.16)}
    #forge-welcome :focus-visible {outline:2px solid white;outline-offset:3px}
  </style>
  <header><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.6" aria-hidden="true"><path d="${toolPaths.VR}"/></svg> BITPORTAL FORGE</header>
  <h2 id="forge-welcome-title">${phone ? "Build on desktop or in VR" : "Welcome to Forge"}</h2>
  <p id="forge-welcome-copy">${phone
    ? "Forge is designed for desktop and VR. Open it on a computer or use BitBrowser on a headset like Meta Quest."
    : "BitPortal worlds built in Forge are designed for VR. Play them with BitBrowser on Meta Quest and other standalone headsets."}</p>
  <footer><a href="https://browser.bitblocks.network/" target="_blank" rel="noopener noreferrer">Visit BitBrowser ↗</a>
    <button type="button" autofocus>${phone ? "Continue on mobile" : "Start creating"}</button></footer>`;
  const start = dialog.querySelector("button")!;
  if (uxFixes.open) {
    start.parentElement!.prepend(start);
    start.textContent = "Start creating";
    const visit=dialog.querySelector("a")!;
    visit.removeAttribute("target");
    visit.textContent="Visit BitBrowser";
    visit.style.cssText="background:#383838;color:white";
    start.style.cssText="background:#eee;color:#161616";
  }
  start.onclick = () => {
    if (uxFixes.open) firstStroke.start();
    dismiss();
  };
  dialog.oncancel = e => { e.preventDefault(); dismiss(); };
  document.body.append(dialog);
  return dialog;
}

/** A phone may report a fine primary pointer when a mouse is attached.
 * Desktop windows stay desktops even when narrowed to phone width. */
export function mobileEditor(forms: ReturnType<typeof deviceForms>, userAgent: string, mobile?: boolean) {
  return mobile === true || /Android|iPhone|iPad|iPod|Mobile\//i.test(userAgent) ||
    (forms.touch && forms.main === "touch");
}

/** Start before the editor loads. Some mobile browsers lack WebGL or never
 * register a VR button. A genuine immersive display takes precedence. */
export function mobileWelcome() {
  const device = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (!mobileEditor(deviceForms(), device.userAgent, device.userAgentData?.mobile)) return;
  const welcome = forgeWelcome(true);
  let immersive = false, busy = false, checking = false;
  if (device.xr?.isSessionSupported) {
    checking = true;
    const fallback = setTimeout(() => { checking=false; welcome(busy); }, 1200);
    void Promise.resolve().then(() => device.xr!.isSessionSupported("immersive-vr"))
      .catch(() => false).then(supported => {
        clearTimeout(fallback);
        checking = false;
        immersive = supported;
        welcome(immersive || busy);
      });
  } else welcome(false);
  return (blocked: boolean) => {
    busy = blocked;
    return welcome(checking || immersive || busy);
  };
}

/** How long the card waits to hear whether somebody who signs in has worlds. */
export const ASK_MS = 4000;
/**
 * Somebody signs in while they have the editor open. Is this the moment to greet them? Not when they have built something
 * or have worlds from before: then the card waits for their next visit. `busy` says so, or nothing while it isn't known.
 */
export const greetNow = (busy: boolean | undefined, waitedMs: number): "yes" | "next visit" | "wait" =>
  busy === false ? "yes" : busy || waitedMs > ASK_MS ? "next visit" : "wait";

/** Only mounted by the editor. Let sign-in, world pickers and immersive entry finish first. */
export function forgeWelcome(phone = false, ready?: () => void, signedInLate?: () => boolean, atWork?: () => boolean | undefined) {
  let asking = -1;
  let hashing = false;
  const phoneKey="forge:welcome:phone";
  let pending = phone ? phoneKey : "", dialog: HTMLDialogElement | undefined;
  if (phone && uxFixes.open) {
    try {
      if (localStorage.getItem(phoneKey)==="1" || localStorage.getItem("forge:first-stroke:closed")==="1") pending="";
    } catch { /* session only */ }
  }
  const seen = new Set<string>();
  if (!phone) {
    const signer = worldSigner();
    async function refresh() {
      const key = account(signer);
      pending = "";
      hashing = !!key;
      if (!key) return;
      const id = await sha256Hex("forge:welcome:" + key).then(hash => "forge:welcome:" + hash, () => "");
      if (key !== account(signer)) return;
      hashing = false;
      if (!id) return;
      if (seen.has(id)) return;
      try { if (localStorage.getItem(id)) return; } catch { /* session only */ }
      pending = id;
      asking = signedInLate?.() ? performance.now() : -1;
      ready?.();
    }
    signer.onChange(refresh);
    void refresh();
  }
  function dismiss() {
    if (pending && (!phone || uxFixes.open)) {
      seen.add(pending);
      try { localStorage.setItem(pending, "1"); } catch { /* session only */ }
    }
    pending = "";
    dialog?.close();
  }
  return (busy: boolean) => {
    if (pending && asking >= 0) {
      const now = greetNow(atWork?.(), performance.now() - asking);
      if (now === "wait") return false;
      if (now === "next visit") pending = "";
      asking = -1;
    }
    if (!pending || busy || (uxFixes.open && document.getElementById("forge-start-error"))) {
      if (dialog?.open) dialog.close();
      return hashing && !busy;
    }
    dialog ??= notice(phone, dismiss);
    if (!dialog.open) dialog.showModal();
    return true;
  };
}

/** Start the same once-per-account notice while the editor is booting.
 * A slow device query or missing signer must never strand a guest. */
export function desktopWelcome(atWork?: () => boolean | undefined) {
  // Whether a guest has had the editor to themselves: who signs in after that was in the middle of something.
  let guest = false;
  const show = forgeWelcome(false, () => refresh(), () => guest, atWork);
  let blocked = false, immersive = false, checking = !!navigator.xr?.isSessionSupported;
  const signer = worldSigner();
  const deadline = performance.now() + 1200;
  function refresh() {
    const waiting = performance.now() < deadline && (checking || signer.state === "none");
    return show(blocked || immersive || waiting) || (waiting && !blocked && !immersive);
  }
  if (checking) {
    void Promise.resolve().then(() => navigator.xr!.isSessionSupported("immersive-vr"))
      .catch(() => false).then(ok => { checking = false; immersive = ok; refresh(); });
  }
  signer.onChange(refresh);
  refresh();
  return (busy: boolean) => {
    blocked = busy;
    const showing = refresh();
    guest ||= !showing && !busy && !account(signer);
    return showing;
  };
}
