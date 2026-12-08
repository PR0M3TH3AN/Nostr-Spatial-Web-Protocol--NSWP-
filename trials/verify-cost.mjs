// What reading the same events from several relays costs the kit's reader (`queryRelays`): every relay answers with
// the same EVENTS, as relays do, and the time spent and the signatures checked are counted. No browser and no
// network: the relays are made up here, in place of the WebSocket the reader opens.
//
//   npm run build -w @nswp/core && node trials/verify-cost.mjs [--events=300] [--relays=4] [--core=<a core dist>]
//
// --core points at another build of @nswp/core (main's, say) to compare before with after on this machine.
import { ROOT } from "./lib.mjs";

const flag = (name, dflt) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? dflt;
const N = Number(flag("events", 300));
const R = Number(flag("relays", 4));
const core = await import(`${flag("core", `${ROOT}/packages/core/dist`)}/index.js`);

// Made-up keys and events: the made-up worlds of a hall, a few each by 50 makers.
const keys = Array.from({ length: 50 }, (_, i) => Uint8Array.from({ length: 32 }, (_, j) => (i * 7 + j * 13 + 1) % 255 || 1));
const events = Array.from({ length: N }, (_, i) => core.finalizeEvent({ kind: 37300, created_at: 1_765_000_000 + i, tags: [["d", `world-${i}`]], content: JSON.stringify({ name: `World ${i}` }) }, keys[i % keys.length]));
const wire = events.map((e) => JSON.stringify(e));

class StandInRelay {
  static OPEN = 1;
  readyState = 0;
  constructor(url) {
    this.url = url;
    setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0);
  }
  send(text) {
    const m = JSON.parse(text);
    if (m[0] !== "REQ") return;
    // Each relay sends its own copy of every event, as text, then the end of what it holds.
    setTimeout(() => {
      for (const w of wire) this.onmessage?.({ data: `["EVENT",${JSON.stringify(m[1])},${w}]` });
      this.onmessage?.({ data: JSON.stringify(["EOSE", m[1]]) });
    }, 0);
  }
  close() { this.readyState = 3; setTimeout(() => this.onclose?.(), 0); }
}
globalThis.WebSocket = StandInRelay;

const relays = Array.from({ length: R }, (_, i) => `wss://relay-${i}.test`);
const rounds = [];
for (let round = 0; round < 3; round++) {
  const before = core.verifyCounts ? { ...core.verifyCounts } : null;
  const t = performance.now();
  const got = await core.queryRelays(relays, { kinds: [37300] }, 60_000);
  const ms = performance.now() - t;
  rounds.push({ round: round + 1, ms: Math.round(ms), events: got.events.length, checked: before ? core.verifyCounts.checked - before.checked : "not counted", remembered: before ? core.verifyCounts.remembered - before.remembered : "not counted" });
}
console.log(`${N} events from each of ${R} relays (${N * R} copies), read three times over by queryRelays:`);
for (const r of rounds) console.log(`  read ${r.round}: ${r.ms} ms, ${r.events} events kept, signatures checked in full ${r.checked}, found already good ${r.remembered}`);
