// Serialized into the first script on /x10/ and the banner of its workers.
// This is a visit. No migration, persistence request, shared lock or live tab channel.
export function isolate(page) {
  const define = (object, name, value) => {
    Object.defineProperty(object, name, { value, writable:false, configurable:false });
    if (object[name] !== value) throw Error("Couldn't isolate " + name);
  };
  const marker = Symbol.for("forge.x10.isolated");
  if (page[marker]) return;
  if (page.document) {
    let native;
    try { native = page.localStorage; } catch { /* Storage denied. Sharing stays off. */ }
    const memory = (local) => {
      const values = new Map();
      const read = (key) => {
        try { return native ? native.getItem(key) : "0"; } catch { return "0"; }
      };
      const queued = "x10-try:unsent-tests";
      // The two switches that hold results back. Off here or off in the live Forge is off, also after a reload. The live one is only read.
      const switches = { "forge:share-tests": ["x10-try:share-tests", "0"], "nswp:unseen": ["x10-try:unseen", "1"] };
      const held = (key) => local && Object.hasOwn(switches, key) ? switches[key] : null;
      const outbox = key => local && key === "forge:unsent-tests";
      return {
        getItem(key) {
          key = String(key);
          // The real visitor's choices can veto a send at any time. Nothing here can undo them.
          const choice = held(key);
          if (choice) {
            const mine = values.get(key) ?? (native ? read(choice[0]) : null);
            return read(key) === choice[1] || mine === choice[1] ? choice[1] : mine;
          }
          if (outbox(key)) return native?.getItem(queued) ?? null;
          return values.get(key) ?? null;
        },
        setItem(key, value) {
          key = String(key);
          if (outbox(key)) {
            if (!native) throw Error("No outbox storage");
            native.setItem(queued, String(value));
          } else {
            values.set(key, String(value));
            const choice = held(key);
            if (choice) try { native?.setItem(choice[0], String(value)); } catch { /* It holds for this visit. */ }
          }
        },
        removeItem(key) {
          key = String(key);
          if (outbox(key)) native?.removeItem(queued);
          else {
            values.delete(key);
            const choice = held(key);
            if (choice) native?.removeItem(choice[0]);
          }
        },
        clear() { values.clear(); if (local) native?.removeItem(queued); },
        get length() { return values.size; },
        key(index) { return [...values.keys()][index] ?? null; },
      };
    };
    define(page, "localStorage", memory(true));
    define(page, "sessionStorage", memory(false));
    // A native StorageEvent carries a reference to the other tab's storage area.
    page.addEventListener("storage", e => e.stopImmediatePropagation(), true);
  }
  for (const name of ["indexedDB", "caches", "BroadcastChannel", "SharedWorker"]) define(page, name, undefined);
  for (const name of ["locks", "storage", "serviceWorker"]) define(page.navigator, name, undefined);
  define(page, marker, true);
}

// Every build which writes tour-guard.json must also ship its readers and van files.
export function tourReaders({ preview, runner, quest, speed, van }) {
  const tour = !preview && (runner || quest || speed);
  return { tour, readSurveyVan: tour || van };
}

export const address = "https://forge.bitblocks.network/x10/";
export function x10Flag(args) {
  const found = args.filter(a => a.split("=")[0] === "--x10-to-try");
  if (!found.length) return false;
  if (found.length !== 1 || found[0] !== "--x10-to-try=" + address ||
      !args.includes("--quest-tour") || !args.includes("--x10-speed-tour") ||
      args.some(a => /^--(rifle-to-try|acting-try|preview|vehicle|far-page|with-runner)(=|$)/.test(a)))
    throw Error("Use --quest-tour --x10-speed-tour --x10-to-try=" + address + " alone on the Forge.");
  return true;
}

// Every JS entry and chunk, including worker modules, checks before its first statement.
export const banner = `if(typeof document==="undefined"){(${isolate})(globalThis)}else if(!globalThis[Symbol.for("forge.x10.isolated")])throw Error("Open X10 through its own page.");`;

export function routeAssets(page, files) {
  const own = new Set(files);
  const here = url => {
    const u = new URL(url instanceof Request ? url.url : url, page.document.baseURI);
    return u.origin === page.location.origin && own.has(u.pathname.split("/")[1]) ? u.origin + "/x10" + u.pathname + u.search + u.hash : null;
  };
  const { fetch: ask, Worker: Work } = page;
  page.fetch = (url, how) => {
    const at = here(url);
    return ask.call(page, at ? (url instanceof Request ? new Request(at,url) : at) : url, how);
  };
  page.Worker = class extends Work { constructor(url, how) { super(here(url) ?? url, how); } };
}
