// Same real editor, disposable signer and intercepted WebSockets. No account or outside network.
import assert from "node:assert/strict";
import {
  buildMessageRelays,
  finalizeEvent,
  getConversationKey,
  getPublicKey,
  nowSeconds,
  openSave,
  openWrap,
  prepareForWorld,
  saveAddress,
  sealMessage,
  sealSave,
  joinCommentParts,
  verifyEvent,
  SAVE_KIND,
  WRAP_KIND,
} from "@nswp/core";
import { createInvite, REVIEW_RELAYS, readMail } from "../sites/forge/src/review-mail.ts";
import { prepareRunner } from "../sites/forge/runner-envelope.mjs";
import { fulfill } from "./lib.mjs";
const origin = "https://forge.bitblocks.network",
  login = "https://bitlogin.network";
const secret = () => crypto.getRandomValues(new Uint8Array(32));
const user = secret(),
  agent = secret(),
  pubkey = getPublicKey(user),
  recipient = getPublicKey(agent);
const conversationKey = getConversationKey(user, pubkey),
  options = { conversationKey, pubkey, world: origin };
const db = new Map(),
  wraps = new Map();
let at = nowSeconds() - 30;
for (const key of [user, agent]) {
  const list = finalizeEvent(buildMessageRelays(REVIEW_RELAYS, at), key);
  db.set(list.id, list);
}
// The same disposable account, for a trial that needs to look at, or damage, what it keeps.
export const kept = {
  db,
  bitrelay: new Map(),
  /** The slots BitRelay has, and which save stands in each. */
  slots: () => new Map([...kept.bitrelay.values()].map((e) => [openSave(e, options).slot, e.id])),
  addressOf: (slot) => saveAddress(conversationKey, origin, slot),
  opened: (id) => openSave(db.get(id), options)?.data,
  pubkey,
  /** Signs a note as this person, marked for the Forge. */
  sign: (note, when = ++at) => finalizeEvent(prepareForWorld(note, origin, when), user),
  /** A careful kind, as BitLogin signs it after its own question. */
  signCareful: (note) => finalizeEvent({ kind: note.kind, content: note.content, tags: [...note.tags.filter(([k]) => k !== "nswp:world"), ["nswp:world", origin]], created_at: nowSeconds() }, user),
  slotOf: (id) => openSave(db.get(id), options)?.slot,
  read: (slot) => [...db.values()].filter((e) => e.kind === SAVE_KIND).map((e) => openSave(e, options)).filter((r) => r?.slot === slot).sort((a, b) => b.at - a.at)[0],
  /** The comments that wait for this person in BitAgents, read as it reads them: strictly, and only what they wrote themselves. */
  comments: () => joinCommentParts([...wraps.values()].map((e) => openWrap(e, user)).filter(Boolean), { from: pubkey }),
  write: (slot, data) => {
    const e = finalizeEvent(sealSave({ ...options, slot, data, now: ++at }), user);
    keep(e);
    return e;
  },
};
/** With `kept.replaces` the newest save of an address takes the older one's place, as on a real relay. */
function keep(e) {
  const d = (x) => x.tags.find(([k]) => k === "d")?.[1];
  if (kept.replaces) for (const old of [...db.values()]) if (old.kind === SAVE_KIND && e.kind === SAVE_KIND && d(old) === d(e)) db.delete(old.id);
  db.set(e.id, e);
}
const BITRELAY = "relay.bitblocks.network";
/** With `kept.room` BitRelay has a copy of its own, and so many bytes for this account. Nothing, or why it says no. */
function atBitRelay(e) {
  const slot = e.tags.find(([k]) => k === "d")[1], size = (x) => (x ? JSON.stringify(x).length : 0), old = kept.bitrelay.get(slot);
  if (old && old.created_at > e.created_at) return;
  const used = [...kept.bitrelay.values()].reduce((n, x) => n + size(x), 0) - size(old) + size(e);
  if (used > kept.room && size(e) > size(old)) return "restricted: your " + kept.room / 1e6 + " MB on BitRelay is full. Delete old records at https://" + BITRELAY + "/account, or sign in with BitLogin there for 10 MB free";
  kept.bitrelay.set(slot, e);
}
export const invitePath = "/?edit=woodland-dive#forge-inbox=" + createInvite(agent);
export const firstHeadset = process.argv.includes("--runner");
let unwrapped = 0;
const late = process.argv.includes("--late-messages");
let allowed = !late;
export async function simulateAccount(ctx) {
  if (firstHeadset) {
    const file = JSON.stringify(prepareRunner({owners:[pubkey]}, agent));
    assert.ok(!file.includes(pubkey) && !file.includes(recipient));
    await ctx.route(origin + "/forge-runner.json", route =>
      fulfill(route, {contentType:"application/json", body:file}));
  }
  await ctx.exposeBinding("reviewSigner", async ({ frame }, d) => {
    if (new URL(frame.url()).origin !== login) return { t: "refused" };
    switch (d.t) {
      case "state":
        // Signed out until a trial says otherwise.
        if (kept.out) return { t: "state", unlocked: false, more: [] };
        return { t: "state", unlocked: true, pubkey, name: "Trial", guest: false, more: allowed ? ["messages"] : [], ...(kept.agents ? { agents: true } : {}), ...(kept.vr ? { vr: kept.vr } : {}) };
      case "trial-allow":
        allowed = true;
        return { t: "state", unlocked: true, pubkey, name: "Trial", guest:false, more: ["messages"] };
      case "agents": case "agentsAllow": case "agentsSend": case "agentsComments":
        // A computer of theirs, made up by the trial: `kept.agents(ask)` answers as BitLogin does (docs/agents-comment.md there).
        return kept.agents ? kept.agents(d) : { t: "refused", why: "not-allowed" };
      case "propose": case "confirmed":
        // `kept.proposed(ask)`: how this person answers a careful question of BitLogin's.
        return kept.proposed ? kept.proposed(d) : { t: "refused" };
      case "find":
        return { t: "found", d: saveAddress(conversationKey, origin, d.slot) };
      case "save":
        // `kept.refuse(slot)`: BitLogin gives no signature for this one.
        if (kept.refuse?.(d.slot)) return { t: "refused" };
        return {
          t: "signed",
          event: finalizeEvent(sealSave({ ...options, slot: d.slot, data: d.data, now: ++at }), user),
        };
      case "open":
        if (kept.slow) await new Promise((r) => setTimeout(r, kept.slow));
        return { t: "opened", ...openSave(d.event, options) };
      case "unwrap": {
        const message = openWrap(d.event, user);
        if (!message) return { t: "refused" };
        unwrapped++;
        return { t: "message", message };
      }
      case "seal":
        return { t: "sealed", ...sealMessage({ secretKey: user, to: d.to, text: d.text, now: nowSeconds() }) };
      default:
        return { t: "refused" };
    }
  });
  await ctx.route(login + "/**", (route) =>
    fulfill(route, {
      contentType: "text/html",
      body: `<!doctype html><script>
    const say=d=>parent.postMessage({nswp:"nswp-signer",v:1,...d},"https://forge.bitblocks.network");
    addEventListener("message",async e=>{
      if(e.origin!=="https://forge.bitblocks.network" || e.data?.nswp!=="nswp-signer")return;
      say({id:e.data.id,...await window.reviewSigner(e.data)});
    });
    say({t:"ready"});
  </script>`,
    }),
  );
  await ctx.routeWebSocket(/^wss?:/, (ws) => {
    // `kept.connect`: how long it takes to reach a relay, in ms, before the first word on that connection.
    const reached = kept.connect ? new Promise((r) => setTimeout(r, kept.connect)) : undefined;
    ws.onMessage(async (raw) => {
      if (reached) await reached;
      const [t, id, ...filters] = JSON.parse(String(raw));
      const send = (...data) => ws.send(JSON.stringify(data));
      // `kept.relay(url, t, id, filters, send)`: true where a trial answers for this relay itself.
      if (kept.relay?.(ws.url(), t, id, filters, send)) return;
      if (t === "EVENT" && [SAVE_KIND, WRAP_KIND].includes(id.kind)) {
        assert.ok(verifyEvent(id));
        // The content is sealed text and nothing else (NIP-44 v2, base64). Its letters spell "pond" by chance now and then,
        // so the words are looked for in all the rest.
        assert.match(id.content, /^A[A-Za-z0-9+/]+={0,2}$/, "something went out unsealed");
        assert.equal(Buffer.from(id.content, "base64")[0], 2, "not NIP-44 v2");
        assert.doesNotMatch(JSON.stringify({ ...id, content: "", pubkey: "", sig: "" }), /pond|grove|forge-review|fg-r-|forge-inbox|recipe-mm/);
        // A relay that doesn't take this one, when a trial asks for it.
        const no = id.kind === SAVE_KIND && kept.lose?.(openSave(id, options)?.slot, id);
        if (no) return send("OK", id.id, false, typeof no === "string" ? no : "error: try later");
        if (id.kind === SAVE_KIND && kept.room && new URL(ws.url()).host === BITRELAY) {
          const no = atBitRelay(id);
          if (no) return send("OK", id.id, false, no);
        } else if (id.kind === SAVE_KIND) keep(id);
        else wraps.set(id.id, id);
        return send("OK", id.id, true, "");
      }
      if (t !== "REQ") return;
      // `kept.late`: how long the relays take over this question, in ms. Infinity: they never answer it.
      const late = kept.late?.(filters) ?? 0;
      if (late === Infinity) return;
      if (late) await new Promise((r) => setTimeout(r, late));
      for (const e of kept.room && new URL(ws.url()).host === BITRELAY ? kept.bitrelay.values() : db.values())
        if (
          filters.some(
            (f) =>
              f.kinds?.includes(e.kind) &&
              (!f.ids || f.ids.includes(e.id)) &&
              (!f.authors || f.authors.includes(e.pubkey)) &&
              (!f["#d"] || e.tags.some(([k, v]) => k === "d" && f["#d"].includes(v))),
          )
        )
          send("EVENT", id, e);
      send("EOSE", id);
    });
  });
}
export async function checkFirstLogin(page) {
  assert.equal(new URL(page.url()).hash, "");
  if (late) {
    await page.waitForResponse(response => response.url().endsWith("/forge-runner.json"), {timeout:2000}).catch(() => {});
    assert.equal(unwrapped, 0);
    assert.equal([...db.values()].filter(e => e.kind === SAVE_KIND).length, 0);
    const signer = page.frames().find(frame => frame.url().startsWith(login + "/"));
    assert.ok(signer);
    await signer.evaluate(async () => {
      const state = await window.reviewSigner({t:"trial-allow"});
      parent.postMessage({nswp:"nswp-signer",v:1,...state},"https://forge.bitblocks.network");
    });
  }
  await page.waitForFunction(() => Object.keys(localStorage).some(k => k.endsWith(":reviewer:v1")));
  assert.equal(unwrapped, 1);
  assert.equal(wraps.size, 0);
  const saved = [...db.values()].filter(e => e.kind === SAVE_KIND).map(e => openSave(e, options))
    .find(record => record?.slot === "forge-reviewer-v1");
  assert.equal(JSON.parse(saved.data).owner, pubkey);
  assert.ok(JSON.parse(saved.data).invite.startsWith(recipient + "."));
  console.log("fresh XR login paired via the sealed desktop configuration before opening Comments");
}
export async function exerciseInbox(page, run, book, load, mode) {
  const click = async (id) => {
    await page.waitForFunction(
      (id) => window.__nswpTest.controls.view().sections.some((s) => s.items.some((r) => r.id === "fg-comment-" + id)),
      id,
    );
    if (mode === "desk")
      await page
        .getByLabel("Forge inspector")
        .locator('[data-id="fg-comment-' + id + '"]')
        .click();
    else await run("fg-comment-" + id);
  };
  const wait = async (id) =>
    page.waitForFunction(
      (id) => window.__nswpTest.controls.view().sections.some((s) => s.items.some((r) => r.id === "fg-comment-" + id)),
      id,
    );
  const saved = (await book()).saved[0];
  const before = wraps.size;
  if (mode === "desk")
    await page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
  await click("reviews");
  await click("sync");
  await click("refresh");
  await wait("resolve");
  assert.ok([...db.values()].some((e) => e.kind === SAVE_KIND));
  assert.equal(wraps.size, before);
  if (mode === "desk") await click("pair");
  else await wait("forget"); // XR inherited the trusted runner from the desktop account.
  await click("send");
  await wait("confirm");
  assert.equal(wraps.size, before);
  if (mode === "desk") {
    await page.screenshot({ path: "/tmp/forge-private-confirm.png" });
    await click("cancel");
    assert.equal(wraps.size, before);
    await click("send");
  }
  await click("confirm");
  await wait("send");
  const opened = [...wraps.values()].map((e) => openWrap(e, agent)).filter(Boolean);
  const received = (await readMail(opened, recipient)).find((r) => r.comment.id === saved.id);
  assert.equal(received?.from, pubkey);
  assert.equal(received.comment.text, saved.text);
  assert.deepEqual(received.comment.marks, saved.marks);
  assert.ok([...wraps.values()].some((e) => openWrap(e, user)));
  if (mode === "desk") {
    await page.evaluate(() => localStorage.clear());
    await load("/?edit=woodland-dive");
    assert.ok(!(await book())?.saved.length);
    if (mode === "desk")
      await page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }).click();
    else await run("fg-tab-comments");
    await click("reviews");
    await wait("forget"); // New profile, same BitLogin, no invitation.
    await click("refresh");
    await click("load");
    await wait("export");
    assert.deepEqual((await book()).saved[0], saved);
    await click("reviews");
    await click("refresh");
    await click("resolve");
    await page.getByText("Review resolved.", { exact: true }).waitFor();
    await click("resolve");
    await page.getByText("Review reopened.", { exact: true }).waitFor();
    await page.getByLabel("Forge inspector").getByRole("button", { name: "Close", exact: true }).click();
  }
  if (firstHeadset) {
    assert.equal(unwrapped, 1);
    await click("forget");
    await wait("invite");
    await page.evaluate(() => localStorage.clear());
    await load("/?edit=woodland-dive");
    await page.waitForFunction(()=>window.__nswpTest.state.forge?.root);
    await run("fg-tab-comments");
    await page.waitForFunction(()=>window.__nswpTest.state.forge.panel==="comments");
    await click("reviews");
    await wait("invite");
    assert.equal(unwrapped, 1);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.endsWith(":reviewer:v1"))), false);
    console.log("Forget survived a clean profile with the same runner installed");
  }
  console.log(mode, "sealed account sync + confirmed private inbox delivery passed");
}
