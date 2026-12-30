import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { FarStage } from "../src/far-stage.js";
import {
  farBook,
  farSamples,
  vanViews,
  type FarBody,
  type FarVan,
  farBytes,
  farHeight,
  farIds,
  farTile,
  farWidth,
  FarChoice,
  farSide,
} from "../src/far-sheet.js";
import { farSliced, farTake, farVan } from "../src/far-bake.js";
import { fieldPartyAssets } from "../src/vehicle-tour-assets.js";

// A flat plant is the same world point at both exposures. Include the
// last-to-first seam, adding one stride to the second root on that pair.
function farSlip({ rig, poses, stride }: FarBody) {
  let pairs = 0,
    worst = 0;
  for (const leg of rig.legs) {
    const foot = (step: number) => {
      const i = ((step % 8) * (farSamples / 8) * rig.bones.length + leg.first + 2) * 16;
      if (Math.abs(poses[i + 13] - leg.sole) > 0.0001 || Math.abs(poses[i + 9]) > 0.00001) return;
      return poses[i + 14] + (step * stride) / 8;
    };
    for (let s = 0; s < 8; s++) {
      const a = foot(s),
        b = foot(s + 1);
      if (a === undefined || b === undefined) continue;
      pairs++;
      worst = Math.max(worst, 1000 * Math.abs(a - b));
    }
  }
  if (rig.legs.length) expect(pairs).toBeGreaterThan(0);
  return worst;
}

it("keeps the complete cast and the van within the sheet budget", async () => {
  const pause = () => new Promise<void>((resolve) => setImmediate(resolve));
  const book = farBook(),
    used = new Set<number>();
  const bodies: FarBody[] = [];
  let car: FarVan | undefined;
  expect(book.paint.byteLength + book.face.byteLength).toBe(farBytes);
  expect(farBytes).toBeLessThan(16_000_000);
  for (let i = 0; i < 10; i++) {
    const van = i === 9;
    const result = van ? null : await farTake(i, book, pause);
    const timing = result?.timing ?? { name: "van", setup: 0, work: 0, longest: 0, slices: 0, wall: 0 };
    const body =
      result?.body ??
      (await farSliced(
        farVan(
          Uint8Array.from(gunzipSync(readFileSync("sites/forge/field-party-07/" + fieldPartyAssets.far.filename))).buffer,
          book,
        ),
        pause,
        timing,
      ));
    let min = Infinity,
      max = 0,
      border = 0;
    const directions = new Set<number>();
    for (let side = 0; side < (van ? vanViews : 8); side++) {
      const frames = new Set<number>();
      for (let step = 0; step < (van ? 1 : 8); step++) {
        const [x, y] = farTile(body, side, step);
        expect(x + body.width).toBeLessThanOrEqual(farWidth);
        expect(y + body.height).toBeLessThanOrEqual(farHeight);
        let count = 0,
          hash = 0;
        for (let v = 0; v < body.height; v++)
          for (let u = 0; u < body.width; u++) {
            const j = (y + v) * farWidth + x + u;
            if (!(book.paint[2 * j] || book.paint[2 * j + 1])) continue;
            if (!u || !v || u === body.width - 1 || v === body.height - 1) border++;
            hash = (Math.imul(hash, 31) + v * body.width + u + book.face[j]) | 0;
            count++;
          }
        frames.add(hash);
        if (!step) directions.add(hash);
        min = Math.min(min, count);
        max = Math.max(max, count);
        used.add(y * farWidth + x);
      }
      expect(frames.size, timing.name).toBe(van ? 1 : 8);
    }
    expect(directions.size, timing.name).toBe(van ? vanViews : 8);
    const slipMm = "poses" in body ? farSlip(body) : 0;
    expect(slipMm).toBeLessThan(0.01);
    if ("poses" in body) bodies.push(body);
    else car = body;
    console.log(timing.name, { min, max, border, slipMm, stride: body.stride, span: body.span, tall: body.tall, ...timing });
    expect(min).toBeGreaterThan(150);
    expect(border).toBe(0);
    if (result) expect(result.body.figure.id).toBe(farIds[i]);
  }
  expect(used.size).toBe(576 + vanViews);
  const stage = new FarStage(bodies, car!, book);
  const eye = new Vector3(0, 1.6, 0);
  try {
    for (const count of [9, 30, 100]) {
      stage.count = count;
      stage.update(1.75, 1, eye, 890, false);
      const sample = stage.stats();
      expect(sample.mixed).toEqual({ draws: 1, triangles: 2 * (count + 1) });
      expect(sample.models.draws).toBe(10);
      expect(stage.cards.mask.visible).toBe(false);
      expect(new Set(Array.from({ length: count }, (_, i) => stage.cards.motion.getX(i))).size).toBe(count);
      console.log(sample);
    }
    stage.distance = 6;
    stage.count = 9;
    stage.update(2, 0.01, eye, 890, true);
    expect(stage.stats().pictures).toBe(0);
    expect(stage.stats().vanPicture).toBe(false);
    expect(stage.stats().models).toEqual(stage.stats().mixed);
    stage.distance = 25;
    stage.mode = "auto";
    stage.update(2, 0.16, eye, 890, false);
    expect(stage.cards.mask.visible).toBe(true);
    stage.mode = "auto";
    stage.update(2, 1, eye, 890, false);
    expect(stage.stats().pictures).toBeGreaterThan(0);
    expect(stage.stats().vanPicture).toBe(false);
    stage.mode = "models";
    stage.update(2, 0.16, eye, 890, false);
    expect(stage.cards.mask.visible).toBe(false);
    expect(stage.changing.draws).toBe(0);
    expect(stage.comparison.vehicle.visible).toBe(true);
    expect(stage.comparison.vehicle.material.stencilWrite).toBe(false);
    expect(stage.changing.vehicle.visible).toBe(false);
    stage.mode = "auto";
    stage.update(2, 1, eye, 3500, false);
    expect(stage.stats().pictures).toBe(0);
    stage.distance = 80;
    stage.update(2, 1, eye, 890, false);
    expect(stage.stats().pictures).toBe(9);
    expect(stage.stats().vanPicture).toBe(true);
  } finally {
    stage.dispose();
  }
}, 60000);

it("holds the same coverage on approach, retreat and pause, with a hard floor on both displays", () => {
  const c = new FarChoice();
  for (const headset of [false,true]) {
    const points=[14, 23, 24, 25, 27, 29, 30, 31];
    const walk=(d:number)=>c.update(55,d,headset,.001,"auto");
    const out=points.map(walk);
    expect(out).toEqual([0,0,0,1/6,.5,5/6,1,1]);
    expect(points.reverse().map(walk).reverse()).toEqual(out);
    expect(c.update(55,27,headset,100,"auto")).toBe(.5);
    expect(c.update(42,14.999,headset,.01,"pictures")).toBe(0);
    expect(c.update(10,16,headset,1,"pictures")).toBe(.5);
  }
  expect(farSide(0, Math.PI / 2)).toBe(6);
});

it("fits the van to its mesh between views, including the turn across zero",async()=>{
  const book=farBook();
  const job=farVan(Uint8Array.from(gunzipSync(readFileSync("sites/forge/field-party-07/"+fieldPartyAssets.far.filename))).buffer,book);
  let result=job.next();
  while(!result.done) result=job.next();
  const van=result.value;
  const {FarCards}=await import("../src/far-draw.js");
  const views=vanViews;
  const cards=new FarCards(book);
  try {
    const edges=(angle:number)=>{
      let left=Infinity,right=-Infinity;
      for(let i=0;i<van.position.length;i+=3) {
        const x=Math.cos(angle)*van.position[i]-Math.sin(angle)*van.position[i+2];
        left=Math.min(left,x);right=Math.max(right,x);
      }
      return [left,right];
    };
    let worst=0;
    for(let deg=-180;deg<180;deg++) {
      const angle=deg*Math.PI/180;
      cards.begin(new Vector3(0,1.6,0),false);
      cards.add(van,0,-40,-angle,0,1);
      const g=cards.mesh.geometry.attributes;
      const side=Math.round(angle*views/(2*Math.PI));
      const edge=g.vanFit;
      expect(g.farMotion.getZ(0)).toBe((side+views)%views);
      expect(side+edge.getZ(0)).toBeCloseTo(angle*views/(2*Math.PI),5);
      const source=edges(side*2*Math.PI/views),target=edges(angle);
      const scale=g.farSize.getX(0)/van.span,shift=g.farMotion.getX(0);
      for(let i=0;i<2;i++) worst=Math.max(worst,Math.abs(scale*source[i]+shift-target[i]));
    }
    expect(worst).toBeLessThan(.002);
  } finally {cards.dispose();}
});
