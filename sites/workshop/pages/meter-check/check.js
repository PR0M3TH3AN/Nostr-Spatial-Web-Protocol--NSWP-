// Can a meter report send itself? The owner's Quest check 86 (docs/owner-quest-checks.md).
//
// A kit world can't reach the laptop's plain-http drop page: its content rules allow https connections only. The
// laptop's local server takes reports over https (scripts/meter-drop.mjs, at /.well-known/nswp-meter), so this
// page, on a public https site as a world is, tries each way a report could reach it, and says what happened:
//   flat     on this page, before VR, by itself (where a browser would ask about the local network, if it asks)
//   vr       in VR, 10 s in, by itself
//   trigger  in VR, on a trigger pull, to the same https address
//   opened   in VR, on the same pull, by opening the laptop's http drop page (as the meter's button does today)
// Each sends one `NSWP-METER-CHECK {...}` line: the way, the browser, the time and a made-up run id, to the address
// in this page's link only (an address on the same network: a public one is refused).
const q = new URLSearchParams(location.search);
/** An address on this network only, `host` or `host:port` (the kit meter's own rule, packages/core/src/meter.ts). */
function near(given) {
  const m = /^([a-z0-9.-]+?)(?::(\d{1,5}))?$/i.exec(String(given ?? '').trim());
  if (!m) return null;
  const host = m[1].toLowerCase();
  const port = m[2] ? Number(m[2]) : null;
  if (port !== null && (port < 1 || port > 65535)) return null;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  let ok;
  if (v4) {
    if (v4.slice(1).some((x) => Number(x) > 255)) return null;
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    ok = a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  } else ok = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$/.test(host);
  return ok ? (port !== null ? `${host}:${port}` : host) : null;
}
const to = near(q.get('meterTo'));
const drop = near(q.get('dropTo')) ?? (to ? `${to.replace(/:\d+$/, '')}:8898` : null);
const WAYS = [
  ['flat', 'On this page, before VR, by itself'],
  ['vr', 'In VR, by itself, 10 s in'],
  ['trigger', 'In VR, on the trigger pull, to the https address'],
  ['opened', "In VR, on the trigger pull, by opening the laptop's drop page"],
  ['ended', 'What VR did after the pull'],
];
const KEY = 'nswp-meter-check';
const el = (id) => document.getElementById(id);
const fresh = () => ({ run: Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''), results: {} });
let state;
try {
  state = JSON.parse(sessionStorage.getItem(KEY)) ?? fresh();
} catch {
  state = fresh();
}
function show() {
  sessionStorage.setItem(KEY, JSON.stringify(state));
  el('ways').replaceChildren(...WAYS.map(([way, what]) => {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = what;
    const span = document.createElement('span');
    span.textContent = state.results[way] ?? 'not tried yet';
    li.append(b, span);
    return li;
  }));
}
const set = (way, said) => {
  state.results[way] = said;
  show();
};
const line = (way) => 'NSWP-METER-CHECK ' + JSON.stringify({ way, run: state.run, browser: navigator.userAgent, at: new Date().toISOString(), page: location.origin + location.pathname });

/** One way to the laptop's https address: "sent" only when the laptop said it saved it. */
async function send(way) {
  set(way, 'sending...');
  const ctl = new AbortController();
  const late = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(`https://${to}/.well-known/nswp-meter`, { method: 'POST', body: line(way), signal: ctl.signal });
    set(way, r.ok ? 'sent: the laptop saved it' : `refused: the laptop answered ${r.status}`);
  } catch (e) {
    set(way, ctl.signal.aborted ? 'no answer in 10 s' : `refused by the browser (${e.name}: ${String(e.message).slice(0, 120)})`);
  } finally {
    clearTimeout(late);
  }
}

const COLOUR = { wait: [0.03, 0.07, 0.16], ask: [0.45, 0.26, 0.02], done: [0.03, 0.24, 0.08] };
async function startVr() {
  el('start').disabled = true;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { xrCompatible: true }) ?? canvas.getContext('webgl', { xrCompatible: true });
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-vr');
  } catch (e) {
    el('status').textContent = `VR didn't start: ${e.message}`;
    el('start').disabled = false;
    return;
  }
  let mood = 'wait';
  let begun = null;
  let pulledAt = null;
  let endingItself = false;
  const buzz = () => {
    for (const s of session.inputSources) for (const h of s.gamepad?.hapticActuators ?? []) h.pulse?.(0.8, 300);
  };
  session.addEventListener('end', () => {
    if (endingItself) set('ended', 'VR stayed on after the pull (this page ended it 6 s later)');
    else if (pulledAt !== null) set('ended', `VR ended ${((performance.now() - pulledAt) / 1000).toFixed(1)} s after the pull`);
    else if (!state.results.ended) set('ended', 'VR ended before the pull');
    el('status').textContent = 'Done. Read the lines below.';
    el('start').disabled = false;
  });
  // The pull: the https address first (its fetch begins now), then the drop page, opened while the pull still counts.
  session.addEventListener('select', () => {
    if (mood !== 'ask') return;
    mood = 'done';
    pulledAt = performance.now();
    void send('trigger');
    const opened = drop ? window.open(`http://${drop}/meter#${encodeURIComponent(line('opened'))}`, '_blank') : null;
    if (opened) opened.opener = null;
    set('opened', !drop ? 'no drop page address' : opened ? 'a page opened (the laptop says whether it arrived)' : 'refused: the browser opened no page');
    // If VR stays on, it ends by itself a little later, so the page can be read.
    setTimeout(() => {
      endingItself = true;
      session.end().catch(() => {});
    }, 6000);
  });
  await gl.makeXRCompatible?.();
  session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
  const space = await session.requestReferenceSpace('local');
  const frame = (now, f) => {
    session.requestAnimationFrame(frame);
    if (!f.getViewerPose(space)) return;
    begun ??= now;
    if (mood === 'wait' && now - begun > 10000) {
      mood = 'ask';
      void send('vr');
      buzz();
    }
    if (now - begun > 90000) session.end().catch(() => {});
    const layer = session.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.clearColor(...COLOUR[mood], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  session.requestAnimationFrame(frame);
}

el('again').onclick = () => {
  state = fresh();
  show();
  if (to) void send('flat');
};
show();
if (!to) {
  el('status').textContent = 'No laptop address in the link: add ?meterTo=<laptop address>:<port>.';
} else {
  el('to').textContent = `Sends to https://${to}/.well-known/nswp-meter, and opens http://${drop}/meter on the trigger pull.`;
  // By itself, as soon as the page is open: where a browser asks about the local network, it asks now.
  if (!state.results.flat) void send('flat');
  navigator.xr?.isSessionSupported('immersive-vr').then((ok) => {
    el('start').disabled = !ok;
    if (!ok) el('status').textContent = 'This browser has no VR here.';
  }, () => (el('status').textContent = 'This browser has no VR here.'));
  el('start').onclick = () => void startVr();
}
