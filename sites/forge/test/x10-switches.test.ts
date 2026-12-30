import { expect, it } from "vitest";
import { Mesh, Group, Scene } from "three";
import { levelRecipe } from "../place-levels.js";
import { placeScene } from "../bake-place-scene.js";
import { GuardCosts } from "../src/room-costs-switches.js";
import { x10 } from "../src/x10-spots.js";
import type { Away } from "../src/room-costs-plan.js";

it("restores original layer bits, corner shade, close-up and water strength across switches and Stop", () => {
  const group = new Group(), scene = new Scene();
  scene.add(group);
  const draws = ["forge-water", "forge-sea", "forge-ocean", "chunk 1", "plant", "studio-contact", "forge-decals", "forge-room-pieces"].map((name,i) => {
    const o = new Mesh(); o.name = name; o.layers.mask = 5 + 2*i; group.add(o);
    if (name === "plant") o.userData.formKey = 0;
    return o;
  });
  const water = { reflectionAmount: .674 }, amount = { value: .42 };
  const b = { atmosphere: { invalidate() {} }, water, coatings: { shade: { contacts: { amount } } } };
  const close = { setup: { mirror: "full" }, held: undefined }, mood = { setup: {}, held: undefined };
  const room = new GuardCosts({ group, blockout: b } as never, scene, mood as never, close as never, { stands: () => true } as never);
  room.spot = x10[5];
  const state = () => [...draws.map(o => o.layers.mask), water.reflectionAmount, amount.value, close.held, mood.held];
  const before = state();
  const parts: Away[] = ["water","plants","land","contact-shadows","marks","small-pieces","reflections","close-up","evening","outside"];
  for (const p of parts) for (const next of parts) {
    room.away(p);
    expect(state(),p).not.toEqual(before);
    expect(room.inPlace()).toBe(true);
    if (p === "reflections") {
      expect(close.held).toBeUndefined();
      expect(water.reflectionAmount).toBe(0);
    }
    room.away(next);
    room.away("full");
    expect(state(),p + " then " + next).toEqual(before);
  }
});

it("finds separately drawable parts in the real rooms of X10", async () => {
  const { b, model, scene } = await placeScene(await levelRecipe("guard"));
  const room = new GuardCosts({ group: model, blockout: b }, scene, {} as never, {} as never, {} as never);
  const seen = Object.fromEntries(x10.map(s => {
    room.spot = s;
    return [s.id, room.parts()];
  }));
  expect(seen).toMatchObject({
    desk: expect.arrayContaining(["furniture"]),
    control: ["close-up","contact-shadows"],
    lab: ["close-up","small-pieces"],
    plant: expect.arrayContaining(["furniture"]),
  });
});

it("requires finished light, settled plants and a first mirror picture, and holds the mirror pass only while absent", () => {
  const scene = new Scene(), group = new Group(), water = { reflectionAmount: .7 };
  const place = { ready:false, risen: () => 1 };
  const planting = { changing:true };
  const surroundings = { showing:true, mirrorReady:false, holdMirror:false, busy:false };
  const b = { planting, water, coatings:{shade:{ contacts:{}, programs:{preparing:false}, rooms:{place} }} };
  const close = { comes:{damage:"off"}, room:{ready:()=>true} };
  const room = new GuardCosts({group,blockout:b,surroundings} as never,scene,{inPlace:true} as never,close as never,{} as never);
  room.spot = x10[5];
  room.away("full");
  expect(room.ready()).toBe(false);
  place.ready = true;
  expect(room.ready()).toBe(false);
  planting.changing = false;
  expect(room.ready()).toBe(false);
  surroundings.mirrorReady = true;
  expect(room.ready()).toBe(true);
  for (const p of ["water","reflections"] as const) {
    room.away(p);
    expect(surroundings.holdMirror).toBe(true);
    room.away("full");
    expect(surroundings.holdMirror).toBe(false);
  }
  place.ready = false;
  expect(room.ready()).toBe(false);
});
