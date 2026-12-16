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
  saveAddress,
  sealMessage,
  sealSave,
  verifyEvent,
  SAVE_KIND,
  WRAP_KIND,
} from "@nswp/core";
import { createInvite, REVIEW_RELAYS, readMail } from "../sites/forge/src/review-mail.ts";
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
export const invitePath = "/?edit=woodland-dive#forge-inbox=" + createInvite(agent);
export async function simulateAccount(ctx) {
  await ctx.exposeBinding("reviewSigner", ({ frame }, d) => {
    if (new URL(frame.url()).origin !== login) return { t: "refused" };
    switch (d.t) {
      case "state":
        return { t: "state", unlocked: true, pubkey, name: "Trial", guest: false, more: ["messages"] };
      case "find":
        return { t: "found", d: saveAddress(conversationKey, origin, d.slot) };
      case "save":
        return {
          t: "signed",
          event: finalizeEvent(sealSave({ ...options, slot: d.slot, data: d.data, now: ++at }), user),
        };
      case "open":
        return { t: "opened", ...openSave(d.event, options) };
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
  await ctx.routeWebSocket(/^wss?:/, (ws) =>
    ws.onMessage((raw) => {
      const [t, id, ...filters] = JSON.parse(String(raw));
      const send = (...data) => ws.send(JSON.stringify(data));
      if (t === "EVENT" && [SAVE_KIND, WRAP_KIND].includes(id.kind)) {
        assert.ok(verifyEvent(id));
        assert.doesNotMatch(raw, /pond|grove|forge-review|fg-r-|forge-inbox|recipe-mm/);
        (id.kind === SAVE_KIND ? db : wraps).set(id.id, id);
        return send("OK", id.id, true, "");
      }
      if (t !== "REQ") return;
      for (const e of db.values())
        if (
          filters.some(
            (f) =>
              f.kinds?.includes(e.kind) &&
              (!f.authors || f.authors.includes(e.pubkey)) &&
              (!f["#d"] || e.tags.some(([k, v]) => k === "d" && f["#d"].includes(v))),
          )
        )
          send("EVENT", id, e);
      send("EOSE", id);
    }),
  );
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
  console.log(mode, "sealed account sync + confirmed private inbox delivery passed");
}
