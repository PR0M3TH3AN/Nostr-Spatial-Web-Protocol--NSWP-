import { expect, it, vi } from "vitest";
import type { Saves, WorldSigner } from "nswp-sdk/three";
import { goalBook, encodeGoals, decodeGoals, goalScope, goalSlot } from "../src/goal-book.js";

const root = "a".repeat(64), scope = goalScope(root);
const place = { root, author: "c".repeat(64), world: "1".repeat(24) };

it("separates revisions, doors, playtests and accounts and accepts only completion bits", async () => {
  const scopes = [scope, goalScope(root,place), goalScope(root,{ ...place, world:"2".repeat(24) }),
    goalScope(root,{ ...place, author:"d".repeat(64) }), goalScope("b".repeat(64))];
  const slots = await Promise.all(scopes.flatMap(s => [goalSlot(s,true), goalSlot(s,false)]));
  expect(new Set(slots).size).toBe(10);
  expect(slots.every(s => /^fg-[rt]-[a-f0-9]{27}$/.test(s))).toBe(true);
  expect(() => goalScope("b".repeat(64),place)).toThrow();
  const data = encodeGoals(scope, 32768);
  expect(decodeGoals(scope,data,32768)).toBe(32768);
  for (const other of scopes.slice(1)) expect(() => decodeGoals(other,data,32768)).toThrow();
  for (const done of [0,-1,1,32769,65536,2**32+32768,1.5,"32768",null])
    expect(() => decodeGoals(scope,JSON.stringify({ v:1, scope, done }),32768)).toThrow();
  for (const bad of ["{}", "x".repeat(513), "null", JSON.stringify({v:1,scope,done:32,press:1})])
    expect(() => decodeGoals(scope,bad,32)).toThrow();
});

function fixture() {
  let changed = () => {};
  const stop = vi.fn();
  const signer = { state:"unlocked", pubkey:"a", onChange(fn:()=>void) { changed = fn; return stop; } };
  const room = {run:"one", following:false, completedGoals:32, suggestedGoals:0, offering:0,
    restoreGoals:vi.fn(()=>true), offer:vi.fn(()=>true), cancelOffer:vi.fn()};
  const saves = {
    save: vi.fn(async () => ({ kept:"account" })),
    load: vi.fn(async () => ({ data:encodeGoals(scope,96), from:"account" })),
  };
  const book = goalBook(scope,96,()=>room,vi.fn(),signer as unknown as WorldSigner,saves as unknown as Saves);
  return { book, room, saves, signer, changed, stop };
}

it("previews only missing goals and requires local confirmation before a restore or an offer", async () => {
  const {book,room,saves,stop} = fixture();
  await book.run(true);
  expect(saves.save).toHaveBeenCalledWith(encodeGoals(scope,96),await goalSlot(scope,true),{now:true});
  await book.run(false);
  expect(book.review?.bits).toBe(64);
  expect(room.restoreGoals).not.toHaveBeenCalled();
  book.cancel();
  expect(book.review).toBeUndefined();
  await book.run(false);
  book.accept();
  book.accept();
  expect(room.restoreGoals).toHaveBeenCalledExactlyOnceWith(64,false);
  room.following = true;
  await book.run(false);
  expect(room.offer).not.toHaveBeenCalled();
  book.accept();
  expect(room.offer).toHaveBeenCalledExactlyOnceWith(64);
  expect(room.restoreGoals).toHaveBeenCalledTimes(1);
  book.dispose();
  expect(stop).toHaveBeenCalledOnce();
});

it("discards changed hosts, late account replies and unapproved replacement offers",async()=>{
  const {book,room,saves,signer,changed} = fixture();
  let finish!: (r:{data:string;from:string})=>void;
  saves.load.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const loading = book.run(false);
  await vi.waitFor(()=>expect(saves.load).toHaveBeenCalledOnce());
  signer.pubkey = "another";
  changed();
  finish({from:"account",data:encodeGoals(scope,96)});
  await loading;
  expect(book.review).toBeUndefined();
  expect(book.busy).toBe(false);
  await book.run(false);
  room.run = "two";
  book.accept();
  room.suggestedGoals = 64;
  book.preview();
  room.suggestedGoals = 0;
  book.accept();
  expect(room.restoreGoals).not.toHaveBeenCalled();
  room.suggestedGoals = 64;
  book.preview();
  book.accept();
  expect(room.restoreGoals).toHaveBeenCalledExactlyOnceWith(64,true);
});

it("reports failed storage and rejects malformed saves",async()=>{
  const {book,room,saves} = fixture();
  saves.save.mockResolvedValueOnce({kept:"nowhere"});
  await book.run(true);
  expect(book.notice).toContain("Could not save");
  saves.load.mockResolvedValueOnce({from:"device",data:encodeGoals(scope,1)});
  await book.run(false);
  book.accept();
  expect(book.notice).toContain("Room unchanged");
  expect(room.restoreGoals).not.toHaveBeenCalled();
});

it("merges disjoint saved goals and never overwrites unreadable progress",async()=>{
  const {book,room,saves} = fixture();
  saves.load.mockResolvedValueOnce({from:"account",data:encodeGoals(scope,64)});
  await book.run(true);
  expect(saves.save).toHaveBeenCalledWith(encodeGoals(scope,96),await goalSlot(scope,true),{now:true});
  expect(room.completedGoals).toBe(32);
  saves.load.mockResolvedValueOnce({from:"account",data:"{}"});
  await book.run(true);
  expect(saves.save).toHaveBeenCalledTimes(1);
  expect(book.notice).toContain("Could not save");
});
