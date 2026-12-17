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
    ? "For the full editor, open Forge on a computer or use BitBrowser on a VR headset like Meta Quest."
    : "BitPortal worlds built in Forge are designed for VR. Play them with BitBrowser on Meta Quest and other standalone headsets."}</p>
  <footer><a href="https://browser.bitblocks.network/" target="_blank" rel="noopener noreferrer">Visit BitBrowser ↗</a>
    <button type="button" autofocus>${phone ? "Continue on mobile" : "Start creating"}</button></footer>`;
  dialog.querySelector("button")!.onclick = dismiss;
  dialog.oncancel = e => { e.preventDefault(); dismiss(); };
  document.body.append(dialog);
  return dialog;
}

/** Only mounted by the editor. Let sign-in, world pickers and immersive entry finish first. */
export function forgeWelcome() {
  const forms = deviceForms();
  const phone = forms.touch && forms.main === "touch";
  let pending = phone ? "phone" : "", dialog: HTMLDialogElement | undefined;
  const seen = new Set<string>();
  if (!phone) {
    const signer = worldSigner();
    async function refresh() {
      const key = account(signer);
      pending = "";
      if (!key) return;
      const id = "forge:welcome:" + await sha256Hex("forge:welcome:" + key);
      if (key !== account(signer) || seen.has(id)) return;
      try { if (localStorage.getItem(id)) return; } catch { /* session only */ }
      pending = id;
    }
    signer.onChange(refresh);
    void refresh();
  }
  function dismiss() {
    if (!phone && pending) {
      seen.add(pending);
      try { localStorage.setItem(pending, "1"); } catch { /* session only */ }
    }
    pending = "";
    dialog?.close();
  }
  return (busy: boolean) => {
    if (!pending || busy) {
      if (dialog?.open) dialog.close();
      return false;
    }
    dialog ??= notice(phone, dismiss);
    if (!dialog.open) dialog.showModal();
    return phone;
  };
}
