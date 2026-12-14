# The GPU check (from BitBrowser)

BitBrowser's headset graphics check (BitBrowser docs/gpu-check.md), served at
https://workshop.bitblocks.network/gpu-check/ so a headset can run it on an https page
(WebXR and WebGPU need one) without adb. Copied unchanged from BitBrowser's
`tests/gpu/` at commit b2dce8ccf5; change it there, then copy it here again with the
new hashes. The page reaches nothing: its own content rules say `connect-src 'none'`.
Its *Send results to the laptop* button, shown only with `?reportTo=<host>:<port>`,
opens that address's `/meter#<report>` as the kit meter's *Send meter report* does.

| File | sha256 |
| --- | --- |
| index.html | cf66f7aa93107691339d8b3c0fe4a558d11d22ec940e6f9867414414063719ac |
| check.js | de3019248fab9a147e2efe7383d0a75fbad2ef00babb29d657ce730935f1ab00 |
| stats.mjs | f3c66b721d3fc209c26cf0d5edc9272c501ae9b0aa01189621b5339509582586 |
