# VR performance monitor

In a Three.js world built with this kit, enter VR, open **View → Performance monitor** and close the menu. This starts a local display for the current session. The same switch removes it. Forge’s wrist Settings is a second way to reach it. Nothing is saved, published or transmitted by the monitor.

Each half second it shows completed **app frames** per second, session Hz when reported and the longest frame interval in that window. At 72 Hz the budget is 13.9 ms. It also shows the most recent Three.js triangle and call counters across all views in the scene render. They include the panel itself and shadow draws. Do not double the numbers. They assume Three’s normal automatic counter reset. Neither GPU time nor compositor delivery is visible here. The kit’s separate `?meter` benchmark and native logs have their own controls.

## World integration

`addViewControls` installs the View switch when the rig belongs to a Three.js scene. The shared world runtime exposes that same monitor as `kit.monitor`. A world can supply counters from its existing LOD selection. Use pre-cull counts and omit unavailable rows. No per-frame scene walk is needed.

```ts
if (kit.monitor) {
  kit.monitor.options.detail = () => ({
    surface: "Terrain LOD", saved: 31, reduced: 26,
    instances: "Trees H/M/L", plants: { high: 4, mid: 20, low: 77 },
  });
}
```

For a custom scene import `createPerformanceMonitor` from `nswp-sdk/three`, pass the renderer, scene and optional `{ blocked: () => menuOpen }`, then pass the returned `monitor` to `addViewControls`. Use `monitor.toggle()`, `monitor.active`, `monitor.reading` and `monitor.stop()` for a custom shortcut or teardown. Install world render callbacks before enabling the monitor. It wraps and restores those callbacks. It expects one main stereo scene render per frame. Pass `monitor: false` for incompatible pipelines. Other engines need their own counters.

With the display off there is no sampling, texture or extra draw. When active one unlit quad renders once per view. The canvas updates twice a second. The host may supply a local `sample(elapsedMs, appFps, sessionHz)` callback for each complete window. Unknown Hz stays unknown. This is a timing hook only. It grants no permission to collect or transmit data. Do not substitute app FPS for native presented-frame measurements.

## Quest 3S test

Compare the same path with the monitor off and on. Test a menu, sleep and resume, world travel and a fresh session. In Forge, shrink the Oak Grove and walk up to a tree. Check that detail returns without changing placement. Compare sustained cadence and peak intervals after warm-up. A simulated stereo run validates controls and sampling only.
