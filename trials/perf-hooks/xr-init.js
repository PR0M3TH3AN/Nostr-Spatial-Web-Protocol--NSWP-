// Keep hold of three's renderers and scenes as they are made (three's devtools hook), for the --then script.
(() => {
  const seen = { renderers: [], scenes: [] };
  window.__seen = seen;
  const hook = new EventTarget();
  hook.addEventListener("observe", (e) => {
    const o = e.detail;
    if (o?.isWebGLRenderer) seen.renderers.push(o);
    else if (o?.isScene) seen.scenes.push(o);
  });
  window.__THREE_DEVTOOLS__ = hook;
})();
