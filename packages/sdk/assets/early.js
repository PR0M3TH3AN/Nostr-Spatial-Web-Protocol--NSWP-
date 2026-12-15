// The kit's early listener (docs/controls-kit.md, "However early the grant"): first in a world's page, a plain script
// before any module. A headset session the browser carries from the page before is counted however early it says so
// (`sessiongranted`), and the kit takes it as heard when it loads (nswp-sdk/arrive, ui/headset.ts: `nswpGranted`).
if (navigator.xr && !/WebXRViewer\//.test(navigator.userAgent)) navigator.xr.addEventListener("sessiongranted", function () { window.nswpGranted = (window.nswpGranted || 0) + 1; });
