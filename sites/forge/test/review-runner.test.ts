import { afterEach, expect, it, vi } from "vitest";
import type { WorldSigner } from "nswp-sdk/three";
import { getPublicKey, openWrap, type NostrEvent } from "@nswp/core";
import { configuredRunner, runnerInvite, RunnerPermission, RUNNER_TTL } from "../src/review-runner.js";
import { readInvite } from "../src/review-mail.js";
import { restoreReviewer } from "../src/review-send.js";
import { prepareRunner } from "../runner-envelope.mjs";

const secret = () => crypto.getRandomValues(new Uint8Array(32));
function setup() {
  const user = secret(), agent = secret(), owner = getPublicKey(user);
  const record = prepareRunner({owners:[owner]}, agent);
  const unwrap = vi.fn(async (wrap: NostrEvent) => openWrap(wrap, user));
  const signer = {pubkey:owner, state:"unlocked", guest:false, device:false, more:["messages"], unwrap} as unknown as WorldSigner;
  const data = new Map<string,string>();
  vi.stubGlobal("localStorage", {
    getItem:(k:string) => data.get(k) ?? null,
    setItem:(k:string,v:string) => data.set(k,v),
    removeItem:(k:string) => data.delete(k),
  });
  vi.stubGlobal("location",new URL("https://forge.bitblocks.network/"));
  const store = { reviewRead: vi.fn(async () => null), reviewWrite: vi.fn(async () => {}) };
  return {signer,record,owner,agent,unwrap,data,store};
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("only the configured full account opens a sealed runner invitation",async () => {
  const {signer,record,owner,agent,unwrap} = setup();
  const raw = JSON.stringify(record);
  expect(raw).not.toContain(owner);
  expect(raw).not.toContain(getPublicKey(agent));
  for (const role of [{guest:true},{device:true},{state:"locked" as const},{pubkey:getPublicKey(secret())}]) {
    const s = {...signer,...role};
    expect(await runnerInvite(s,s.pubkey!,record)).toBeNull();
  }
  await expect(runnerInvite({...signer, more:[]},owner,record)).rejects.toBeInstanceOf(RunnerPermission);
  expect(unwrap).not.toHaveBeenCalled();
  expect(readInvite((await runnerInvite(signer,owner,record))!).pubkey).toBe(getPublicKey(agent));
  expect(unwrap).toHaveBeenCalledTimes(1);
  expect(() => prepareRunner({owners:[owner,owner]},agent)).toThrow();
  expect(() => prepareRunner({owners:[getPublicKey(agent)]},agent)).toThrow();
});
it("rejects tampering, an unrelated author and an expired desktop setup",async () => {
  const {signer,record,owner,unwrap} = setup();
  await expect(runnerInvite(signer,owner,{...record,sig:"0".repeat(128)})).rejects.toThrow();
  expect(unwrap).not.toHaveBeenCalled();
  const wrong = {...signer, unwrap:async (w:NostrEvent) => ({...(await unwrap(w))!, from:getPublicKey(secret())})};
  await expect(runnerInvite(wrong,owner,record)).rejects.toThrow(/Wrong/);
  vi.useFakeTimers();
  vi.setSystemTime(Date.now() + (RUNNER_TTL + 1) * 1000);
  await expect(runnerInvite(signer,owner,record)).rejects.toThrow(/verify/);
});
it("never fetches by user key or follows a link to configure a desktop", async () => {
  const {signer,owner,record,store} = setup();
  const fetcher = vi.fn(async () => Response.json(record));
  vi.stubGlobal("fetch",fetcher);
  location.hash = "forge-inbox=broken";
  await restoreReviewer(signer,store);
  location.href = "https://other.test/";
  expect(await configuredRunner(signer,owner)).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  location.href = "https://forge.bitblocks.network/";
  await restoreReviewer(signer,store);
  expect(fetcher).toHaveBeenCalledWith("/forge-runner.json", expect.objectContaining({redirect:"error",credentials:"omit"}));
  expect(store.reviewWrite).toHaveBeenCalledTimes(1);
});
it("never overwrites a forget marker or installs a result after sign-out or save failure",async () => {
  const {signer,record,owner,store,data} = setup();
  const source = vi.fn(async () => runnerInvite(signer,owner,record));
  await restoreReviewer(signer,{...store,reviewRead:async()=>({id:"old",data:JSON.stringify({owner,invite:null})})},source);
  expect(source).not.toHaveBeenCalled();
  const invite = await source();
  const switching = {...signer};
  await restoreReviewer(switching,store,async()=>{ switching.pubkey = null; return invite; });
  expect(store.reviewWrite).not.toHaveBeenCalled();
  store.reviewWrite.mockRejectedValueOnce(Error("unavailable"));
  await expect(restoreReviewer(signer,store,source)).rejects.toThrow(/unavailable/);
  expect(data.size).toBe(0);
});
