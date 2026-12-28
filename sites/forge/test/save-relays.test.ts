import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BITRELAY, DEFAULT_RELAYS, getTagValue, type Filter, type NostrEvent, type publishEvent } from "@nswp/core";
import { account, signer, slotOf } from "./worlds-page.js";
import { forgetRelays } from "../../../packages/sdk/src/relay-book.js";
import { Cloud, newest } from "../src/cloud.js";
import { Caretaker, copy, Rests } from "../src/copies.js";
import { memory } from "./device-memory.js";
import { id, indexSlot, thumbnail, type Document } from "../src/library.js";
import { landscapeWriter } from "../src/landscape-writer.js";
import { brushPatch } from "../src/voxel/skin-brush.js";
import { fieldReader } from "../src/voxel/field.js";
import { studio } from "../src/voxel/studio.js";
import { original, waterChoices } from "../src/catalog.js";
import { applyEdit, undoStroke } from "../src/collaboration.js";
import { normalize, recipeText, type Stroke, newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { Late } from "../src/sending.js";

beforeEach(() => { account.reset(); forgetRelays(); });
afterEach(() => vi.restoreAllMocks());

async function draw(seed: number, parent?: Document): Promise<Document> {
  const recipe = newRecipe(seed);
  return { recipe, info: { seed, count: 0, world: parent?.info.world ?? id(), name: "Island",
    root: await stateRoot(recipe), parent: parent?.info.root ?? null, date: Date.now(), thumb: thumbnail([]) } };
}

const address = (e: NostrEvent) => getTagValue(e, "d")!;
function relays() {
  const db = new Map(DEFAULT_RELAYS.map(url => [url, new Map<string, NostrEvent>()]));
  const options = {
    take: (_url: string, _slot: string) => true,
    answer: (_url: string, _slot: string) => "ok",
    wait: async (_url: string, _f: Filter) => {},
  };
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0]! : filter;
    const events = urls.flatMap(url => [...db.get(url)!.values()]).filter(e =>
      (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) &&
      (!f["#d"] || f["#d"].includes(address(e))) && (f.until === undefined || e.created_at <= f.until));
    await Promise.all(urls.map(u => options.wait(u, f)));
    return { relays: Object.fromEntries(urls.map(url => [url, "eose"])), events };
  };
  const publish: typeof publishEvent = async (urls, e) => {
    const name = slotOf(e);
    return { relays: Object.fromEntries(urls.map(url => {
      const at = db.get(url)!, old = at.get(address(e));
      if (options.take(url, name) && (!old || newest(e, old) < 0)) at.set(address(e), e);
      return [url, options.answer(url, name)];
    })) };
  };
  const page = (send = publish) => {
    const c = new Cloud({ ...signer, state: "unlocked" }, query, send);
    c.waits = [0];
    c.lateYes = 0;
    return c;
  };
  return { db, options, page, query, publish };
}

const one = "wss://relay.primal.net";

test("a previous head alone leaves the requested head pending", async () => {
  const { page, db, query, publish } = relays(), a = await draw(2);
  const rows = await page().save(a, []);
  const d = rows[0]!.address!, old = db.get(one)!.get(d)!;
  await page().save(await draw(3, a), rows);
  const current = db.get(one)!.get(d)!;
  expect(current.created_at).toBeGreaterThan(old.created_at);
  db.get(one)!.set(d, old);
  const result = await copy([current.id, d], { owner: signer.pubkey, relays: [one], query, publish, rest: new Rests() });
  expect(result).toBe("later");
});

test("the caretaker spaces its visits to a relay that keeps the earlier head", async () => {
  const { page, db, query, publish } = relays(), a = await draw(2);
  const before = await page().save(a, []), d = before[0]!.address!, old = db.get(one)!.get(d)!;
  const rows = await page().save(await draw(3, a), before), current = db.get(one)!.get(d)!;
  expect(current.created_at).toBeGreaterThan(old.created_at);
  db.get(one)!.set(d, old);
  const ask = vi.fn(query), send = vi.fn(publish), start = Date.now(), clock = vi.spyOn(Date, "now");
  const care = new Caretaker(memory().store, "p:", {
    rows: () => rows, older: () => undefined, changed: () => {}, free: () => true, quiet: () => true, slow: () => false,
    cloud: () => ({
      copy: (piece, of, rest) => copy(piece, { owner: signer.pubkey, since: of.since, relays: [one], query: ask, publish: send, rest }),
      onlyOnce: async () => [],
    }),
  });
  const row = rows[0]!;
  care.put(row.world, row.root, [[current.id, d]]);
  for (const [minutes, calls] of [[0, 1], [9, 1], [10, 2], [20, 2], [30, 3]] as const) {
    clock.mockReturnValue(start + minutes * 60_000);
    await care.copyNext();
    expect(ask).toHaveBeenCalledTimes(calls);
    expect(care.since(row)).toBeDefined();
  }
  expect(send).not.toHaveBeenCalled();
});

test("the queued date follows the record through a later visit", async () => {
  const { page, db, query, publish } = relays(), a = await draw(2);
  const rows = await page().save(a, []), row = rows[0]!, d = row.address!, old = db.get(one)!.get(d)!;
  await page().save(await draw(3, a), rows);
  const current = db.get(one)!.get(d)!, signed = current.created_at * 1000;
  expect(current.created_at).toBeGreaterThan(old.created_at);
  const { store } = memory(), clock = vi.spyOn(Date, "now").mockReturnValue(signed - 1);
  const visit = () => new Caretaker(store, "p:", {
    rows: () => rows, older: () => undefined, changed: () => {}, free: () => true, quiet: () => true, slow: () => false,
    cloud: () => ({
      copy: (piece, of, rest) => copy(piece, { owner: signer.pubkey, since: of.since, relays: [one], query, publish, rest }),
      onlyOnce: async () => [],
    }),
  });
  visit().put(row.world, row.root, [[old.id, d]]);
  const check = (since?: number) => copy([old.id, d], { owner: signer.pubkey, since, relays: [one], query, publish, rest: new Rests() });
  expect(await check(signed - 1000)).toBe("later");
  clock.mockReturnValue(signed + 5000);
  expect(await check()).toBe("later");
  expect(await check(signed)).toBe("later");
  expect(await check(signed + 1)).toBe("later");
  db.get(one)!.delete(d);
  expect(await check(signed - 1)).toBe("later");
  db.get(one)!.set(d, current);
  expect(await check(signed - 1)).toBe("gone");
  const care = visit();
  expect(care.since(row)).toBe(signed - 1);
  await care.copyNext();
  expect(care.since(row)).toBeUndefined();
});

test("a late answer with the newer library is considered before replacement", async () => {
  const { page, options, db } = relays(), a = await draw(2), rows = await page().save(a, []);
  const d = (await signer.find(indexSlot))!, old = db.get(one)!.get(d)!;
  const b = await draw(3, a);
  await page().save(b, rows);
  for (const [url, store] of db) if (url !== BITRELAY) store.set(d, old);
  let delayed = 0;
  options.wait = async (url, f) => {
    if (url === BITRELAY && f["#d"]?.includes(d) && delayed < 2) {
      delayed++;
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
  };
  await page().save(await draw(4), []).catch(e => { if (!(e instanceof Late)) throw e; });
  expect(delayed).toBeGreaterThan(0);
  expect((await page().index()).map(r => r.seed)).toContain(3);
}, 10_000);

test("without any readable copy a positive reply alone does not finish a save", async () => {
  const { page, options } = relays();
  options.take = () => false;
  await expect(page().save(await draw(2), [])).rejects.toBeInstanceOf(Late);
});

test("changing account while signing stops the pending write", async () => {
  const { db, query, publish } = relays();
  const s = { ...signer, state: "unlocked" as const, async save(name: string, data: string) {
    const e = await signer.save(name, data);
    s.pubkey = "a".repeat(64);
    return e;
  } };
  await expect(new Cloud(s, query, publish).save(await draw(2), [])).rejects.toThrow(/same BitLogin/);
  expect([...db.values()].every(m => !m.size)).toBe(true);
});

test("a returning part is handed over on a subsequent visit", async () => {
  const { handOverSaves } = await import("../../../packages/sdk/src/relay-room.js");
  const { Handing } = await import("../src/handing.js");
  const { db, query, publish, page } = relays(), c = page();
  c.most.chars = 300;
  const rows = await c.save(await draw(2), []);
  const tail = [...db.get(one)!.values()].find(e => slotOf(e).endsWith("-1"))!;
  expect(tail).toBeDefined();
  for (const store of db.values()) store.delete(address(tail));
  const { store } = memory();
  const given = { ...signer, canRelayPublish: true, relayPublish: async (e: NostrEvent) => {
    db.get(BITRELAY)!.set(address(e), e);
    return { ok: true };
  } };
  const gone: string[] = [];
  const visit = () => new Handing(store, "local:", {
    rows: () => rows, older: () => undefined, account: () => page().index(), quiet: () => true, can: () => true,
    records: (r, current) => page().records(r, current),
    hand: async (ids, o) => {
      const result = await handOverSaves(given as unknown as Parameters<typeof handOverSaves>[0], ids, { ...o, query, publish, storage: store });
      gone.push(...result.gone);
      return result;
    },
  });
  await visit().next();
  expect(gone).toContain(tail.id);
  db.get(one)!.set(address(tail), tail);
  await visit().next();
  expect(db.get(BITRELAY)!.get(address(tail))?.id).toBe(tail.id);
});

test("a private world with a co-op cave stroke and posed plants survives a writer rollback",async()=>{
  const shipped=landscapeWriter.open;
  try{
    landscapeWriter.open=true;
    const world=normalize({...newRecipe(7),terrain:{heightMm:0,baseMm:14000},
      edits:[{id:1,op:"dig",radiusMm:2000,pointsMm:[[-9000,11300,0],[9000,11300,0]]},
        {id:2,op:"add",radiusMm:500,pointsMm:[[0,13300,0]]}],
      studio:{...studio(),plants:[{kind:"treeA",x:100,z:-340,form:{model:0},origin:[-210,110],lift:350,turn:30}],
        paint:{...original,season:287,water:"Karst"},
        marks:[{kind:"outcrop",points:[[0,0,500]],radius:3000,formation:{stone:"granite",seed:5,density:75,rise:100}}]}});
    expect(world.format).toBe(30);
    const stroke:Stroke={id:3,op:"smooth",strength:3,radiusMm:2500,pointsMm:[[0,12800,0]],skin:{patches:[]}};
    const patch=brushPatch(world,fieldReader(world),stroke,{curve:"round",core:10,height:400,noise:0,scale:2000},stroke.pointsMm[0],0);
    expect(patch).toBeDefined();
    stroke.skin!.patches.push(patch!);
    const edit={stroke}, recipe=applyEdit(world,edit);
    expect(recipe.format).toBe(31);
    const info={...(await draw(7)).info,count:recipe.edits.length,root:await stateRoot(recipe)};
    const {page}=relays(), rows=await page().save({recipe,info},[]);
    landscapeWriter.open=false;
    expect(waterChoices()).not.toContain("Karst");
    const restored=await page().latest(rows[0].address!);
    expect(recipeText(restored.recipe)).toBe(recipeText(recipe));
    expect(fieldReader(restored.recipe)(0,12950,0)).toBe(fieldReader(recipe)(0,12950,0));
    const again=await page().save(restored,rows);
    landscapeWriter.open=true;
    const reopened=await page().latest(again[0].address!);
    expect(recipeText(reopened.recipe)).toBe(recipeText(recipe));
    const remove=undoStroke([{by:"peer",seq:1,request:1,root:info.root,edit}],"peer");
    expect(remove).toBe(3);
    expect(applyEdit(reopened.recipe,{remove:remove!})).toEqual(world);
  }finally{landscapeWriter.open=shipped;}
},15000);
