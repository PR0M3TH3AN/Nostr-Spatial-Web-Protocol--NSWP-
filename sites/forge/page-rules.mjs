// What the Forge's own pages may load and run (their Content-Security-Policy). Worlds made by strangers are opened here, so
// scripts and workers come from this address alone: a world is data, and none of it can become code.
// test/page-rules.test.ts holds that. Widen a line there and here together, and say why in both.
import { connectSrc } from "../../scripts/site-connect.mjs";

/** `framers`: the clients that may show the Forge in a frame. */
export function pageRules(framers) {
  const page = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https://stream.wavlake.com",
    // A world's own reach (scripts/build-sites.mjs): relays (wss), the room's ICE service by name, and its visitor's
    // signer in a frame. Account saves and shared notes use the same relay connections.
    connectSrc({ world: true, carries: false }),
    "frame-src 'self' https:",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors 'self' ${framers.join(" ")}`,
  ].join("; ");
  const policy="connect-src 'self' blob:; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'none'; object-src 'none'";
  const common=page.split(";").map(s=>s.trim()).filter(s=>/^(default-src|script-src|worker-src|style-src|base-uri|form-action) /.test(s));
  return {
    page,
    previewAssets:policy,
    preview:[...common,policy,"frame-ancestors 'none'"].join("; "),
    /** Where visitors' items are drawn: their models lie wherever their makers keep them. */
    carried: page.replace(/connect-src [^;]+/, connectSrc({ world: true, carries: true })),
    /** The Empty room sends nothing, and may ask no address for anything. */
    emptyRoom: page.replace(/connect-src [^;]+/, "connect-src 'none'").replace(/frame-src [^;]+/, "frame-src 'none'").replace(/worker-src [^;]+/, "worker-src 'none'"),
  };
}
