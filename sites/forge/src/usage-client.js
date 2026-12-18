// BitPulse public surface counters. Standalone first-party script, no remote dependencies.
(() => {
  "use strict";
  if (window.BitPulseUsage) return;
  const hosts = {
    "https://forge.bitblocks.network": ["forge", "stress", "world"],
  };
  const key = "bitpulse.usage.v1";
  const inert = Object.freeze({
    enabled: () => false,
    stop() {},
    setEnabled() {},
    setSurface() {},
  });
  let running;
  function install({ app, surface, eligible } = {}) {
    const [allowed, ...surfaces] = hosts[location.origin] || [];
    if (
      window !== window.top ||
      !allowed ||
      app !== allowed ||
      typeof eligible !== "function" ||
      !document.body
    )
      return inert;
    if (running) return running;
    const worlds = app === "bitportal" || app === "forge";
    const blocked = () =>
      navigator.globalPrivacyControl === true ||
      [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(
        (value) => value === "1" || value === "yes",
      );
    let stopped = false,
      failed = false,
      elapsed = 0,
      last,
      timer;
    const sent = new Set(),
      pending = new Set();
    const refusal = () =>
      worlds &&
      document.cookie.split(/;\s*/).includes("__Secure-bpWorldsOff=1");
    const read = () => {
      try {
        if (stopped || failed || blocked() || refusal()) return false;
        return ["seen", "on"].includes(localStorage.getItem(key));
      } catch {
        return false;
      }
    };
    let first = false;
    try {
      if (!blocked() && !refusal() && localStorage.getItem(key) === null) {
        localStorage.setItem(key, "seen");
        first = true;
      }
    } catch {
      failed = true;
    }
    function element(tag, styles) {
      const el = document.createElement(tag);
      Object.assign(el.style, styles);
      return el;
    }
    const buttonStyle = {
      font: "inherit",
      borderRadius: "8px",
      padding: "7px 11px",
      cursor: "pointer",
      color: "#f8fafc",
      backgroundColor: "#252741",
      border: "1px solid #9496af",
      minHeight: "34px",
    };
    // Forge has a persistent switch in View. Keep the first notice above
    // the touch controls, beneath the kit menu, away from Field journal.
    const info = element("div", {
      position: "fixed",
      left: "50%",
      transform: "translateX(-50%)",
      top: "max(72px, env(safe-area-inset-top))",
      width: "100%",
      maxWidth: "min(365px, calc(100vw - 24px))",
      maxHeight: "min(45vh, 220px)",
      overflow: "auto",
      boxSizing: "border-box",
      padding: "14px",
      borderRadius: "12px",
      backgroundColor: "#17192f",
      color: "#fff",
      boxShadow: "0 4px 24px #0004",
      zIndex: "2147482999",
      font: "14px/1.45 system-ui,sans-serif",
      textAlign: "left",
    });
    const copy = element("p", {
      margin: "0 0 10px",
      font: "inherit",
      color: "inherit",
    });
    copy.textContent =
      "BitPulse counts public visits at 10 and 30 visible seconds. Only daily totals are saved. No account or page address is sent. Cloudflare sees your IP. Change this for Portal and Forge under View.";
    function button(text, fn) {
      const el = element("button", buttonStyle);
      el.type = "button";
      el.textContent = text;
      el.onclick = fn;
      return el;
    }
    const off = button("Turn off", () => {
      setEnabled(false);
      close();
    });
    const done = button("Close", close);
    done.style.marginLeft = "8px";
    function close() {
      info.hidden = true;
    }
    info.hidden = !first;
    info.append(copy, off, done);
    document.body.append(info);
    function reset() {
      last = undefined;
      elapsed = 0;
      for (const controller of pending) controller.abort();
      pending.clear();
    }
    function sync() {
      const on = read();
      if (!on) reset();
      if (!on) info.hidden = true;
      return on;
    }
    function setEnabled(on) {
      if (stopped || typeof on !== "boolean" || (on && blocked())) return;
      try {
        localStorage.setItem(key, on ? "on" : "off");
        if (worlds)
          document.cookie =
            "__Secure-bpWorldsOff=1; Path=/; Domain=bitblocks.network; Secure; SameSite=Strict; Max-Age=" +
            (on ? "0" : "34560000");
      } catch {
        failed = true;
      }
      sync();
    }
    function ready() {
      try {
        return (
          document.visibilityState === "visible" &&
          !document.prerendering &&
          info.isConnected &&
          surfaces.includes(surface) &&
          eligible() === true &&
          read()
        );
      } catch {
        return false;
      }
    }
    function count(metric) {
      const slot = surface + "/" + metric;
      if (sent.has(slot) || !ready()) return;
      sent.add(slot);
      const controller = new AbortController();
      pending.add(controller);
      const expiry = setTimeout(() => controller.abort(), 5000);
      try {
        fetch("https://collect.relay.bitblocks.network/v1/totals", {
          method: "POST",
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ v: 1, app, surface, metric }),
          signal: controller.signal,
        })
          .catch(() => {})
          .finally(() => {
            clearTimeout(expiry);
            pending.delete(controller);
          });
      } catch {
        clearTimeout(expiry);
        pending.delete(controller);
      }
    }
    function tick() {
      if (!sync() || !ready()) {
        last = undefined;
        return;
      }
      const now = performance.now();
      if (last !== undefined)
        elapsed += Math.max(0, Math.min(1250, now - last));
      last = now;
      if (elapsed >= 10000) count("view");
      if (elapsed >= 30000) count("active30");
    }
    function pause() {
      last = undefined;
    }
    function setSurface(value) {
      if (!stopped && surface !== value) {
        reset();
        surface = value;
      }
    }
    function stop() {
      stopped = true;
      clearInterval(timer);
      reset();
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("pagehide", pause);
      info.remove();
      running = undefined;
    }
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("pagehide", pause);
    running = Object.freeze({ stop, setEnabled, enabled: read, setSurface });
    tick();
    timer = setInterval(tick, 1000);
    return running;
  }
  window.BitPulseUsage = Object.freeze({ install });
})();
