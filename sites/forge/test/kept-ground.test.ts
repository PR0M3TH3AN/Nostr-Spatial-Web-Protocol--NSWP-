import { expect, it } from "vitest";
import { BrushCache, chunkField, fieldReader, type ChunkKey } from "../src/voxel/field.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

let n = 1;
const rnd = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
/** A stroke of any kind the ground brushes make, somewhere within 14 m of the middle. */
function stroke(id: number): Stroke {
  const kind = rnd(0, 6), x = rnd(-14000, 14000), z = rnd(-14000, 14000), radiusMm = rnd(1500, 9000);
  const pointsMm = Array.from({ length: rnd(1, 9) }, (_, i) => [x + i * 900, rnd(1000, 8000), z + i * rnd(-700, 700)]) as Stroke["pointsMm"];
  const profile = { curve: (["round", "ridge", "linear"] as const)[rnd(0, 2)]!, core: 35, height: rnd(200, 1800), noise: 30, scale: 4000 };
  if (kind === 0) return { id, op: "dig", radiusMm: Math.min(radiusMm, 4000), pointsMm };
  if (kind === 1) return { id, op: "smooth", strength: 2, radiusMm, profile, pointsMm };
  if (kind === 2) return { id, op: "add", radiusMm, profile: { ...profile, curve: "level" }, pointsMm };
  if (kind === 3) return { id, op: "erode", pattern: rnd(0, 1) ? "runoff" : "strata", strength: 2, radiusMm, profile, pointsMm };
  if (kind === 4) return { id, op: "smooth", strength: 3, radiusMm: Math.min(radiusMm, 3000), pointsMm };
  return { id, op: kind === 5 ? "dig" : "add", radiusMm, profile, pointsMm };
}
const river = { ...studio(), marks: [{ kind: "river" as const, natural: true, radius: 2000, points: [[-9000, 0, 5000], [9000, 3000, 4600]] as [number, number, number][] }] };
const world = (edits: Stroke[], more: Partial<Recipe> = {}) => normalize({ ...newRecipe(7), edits, ...more });
const all: ChunkKey[] = [-2, -1, 0, 1].flatMap((cx) => [-2, -1, 0, 1].flatMap((cz) => [-1, 0, 1].map((cy) => ({ cx, cy, cz }))));
const some = () => all.filter(() => rnd(0, 5) === 0);
const same = (read: (c: ChunkKey) => ReturnType<typeof chunkField>, r: Recipe, keys: ChunkKey[], why: string) => {
  for (const c of keys) {
    const a = read(c), b = chunkField(r, c), at = why + " " + [c.cx, c.cy, c.cz].join();
    expect(Buffer.compare(Buffer.from(a.values.buffer), Buffer.from(b.values.buffer)), at).toBe(0);
    expect(Buffer.compare(Buffer.from(a.wear?.buffer ?? new ArrayBuffer(0)), Buffer.from(b.wear?.buffer ?? new ArrayBuffer(0))), at + " wear").toBe(0);
    expect(a.crosses, at).toBe(b.crosses);
  }
};

it.each([["with room for all", undefined, 26], ["with room for seven pieces", 7 * 90000, 13], ["with room for none", 1000, 13]])("the ground is the same to the last bit, whatever is done to it, %s", (_, limit, steps) => {
  n = 4711;
  const cache = new BrushCache(limit), gone: Stroke[] = [];
  let edits = Array.from({ length: 24 }, (_, i) => stroke(i + 1)), more: Partial<Recipe> = {};
  let older: [ReturnType<BrushCache["prepare"]>, Recipe] | undefined;
  for (let step = 0; step < steps; step++) {
    const what = ["stroke", "undo", "undo", "redo", "stroke", "below", "changed", "river", "forget", "stroke", "undo", "somebody", "dry"][step % 13]!;
    if (what === "stroke" || what === "somebody") edits = [...edits, stroke(edits.at(-1)!.id + 1)];
    // Undo gives the number free again: another stroke may carry it afterwards.
    if (what === "undo") { gone.push(edits.at(-1)!); edits = edits.slice(0, -1); }
    if (what === "redo") edits = [...edits, gone.pop()!];
    if (what === "below") edits = edits.filter((_, i) => i !== rnd(5, 20));
    if (what === "changed") edits = edits.map((s, i) => i === 11 ? { ...stroke(s.id) } : s);
    if (what === "river") more = { studio: river };
    if (what === "dry") more = {};
    if (what === "forget") cache.forget();
    const r = world(edits, more), read = cache.prepare(r);
    same(read, r, some(), step + " " + what);
    // The next stroke is drawn while this one is still being finished.
    const tip = world([...edits, stroke(edits.at(-1)!.id + 1)], more);
    same(cache.prepare(tip), tip, some(), step + " the next one's preview");
    same(read, r, some(), step + " " + what + ", finished late");
    if (older) same(older[0], older[1], some().slice(0, 3), step + " a reader from before");
    older = [read, r];
    expect(cache.kept).toBeLessThanOrEqual(limit ?? 12 * 1024 * 1024);
  }
}, 60000);

it("finds a large stroke's pieces again, and strokes taken back one after the other", () => {
  n = 99;
  const cache = new BrushCache(), edits = Array.from({ length: 60 }, (_, i) => ({ ...stroke(i + 1), radiusMm: 9000, pointsMm: [[0, 4000, 0]] as Stroke["pointsMm"] })), keys = all.filter((c) => c.cx > -2 && c.cz > -2 && c.cx < 1 && c.cz < 1);
  const ask = (list: Stroke[]) => { const was = cache.checkpointHits, read = cache.prepare(world(list)); for (const c of keys) read(c); return cache.checkpointHits - was; };
  ask(edits.slice(0, 50));
  for (let i = 51; i <= 54; i++) expect(ask(edits.slice(0, i))).toBe(keys.length);
  expect(ask(edits.slice(0, 53))).toBe(keys.length);
  // The second in a row is worked out again, and from there the kept ground lies a few strokes lower.
  expect(ask(edits.slice(0, 52))).toBe(0);
  for (let i = 51; i > 46; i--) expect(ask(edits.slice(0, i)), String(i)).toBe(keys.length);
  expect(ask([...edits.slice(0, 47)])).toBe(keys.length);
});

it("one piece too many costs one piece, and a stroke elsewhere throws nothing away", () => {
  n = 5;
  const near = Array.from({ length: 12 }, (_, i) => ({ ...stroke(i + 1), op: "add" as const, strength: undefined, pattern: undefined, profile: { curve: "round" as const, core: 35, height: 500, noise: 0, scale: 4000 }, radiusMm: 9000, pointsMm: [[0, 4000, 0]] as Stroke["pointsMm"] }))
    .map(({ strength: _, pattern: __, ...s }) => s as Stroke);
  const keys = [-1, 0].flatMap((cx) => [-1, 0].map((cz) => ({ cx, cy: 0, cz }))), size = chunkField(world(near), keys[0]!).values.byteLength;
  const cache = new BrushCache(3 * size + 10);
  const ask = (list: Stroke[], which = keys) => { const was = cache.checkpointHits, read = cache.prepare(world(list)); for (const c of which) read(c); return cache.checkpointHits - was; };
  ask(near); expect(ask(near)).toBe(3); expect(ask(near)).toBe(3);
  const far = { ...near[0]!, id: 13, radiusMm: 2000, pointsMm: [[25000, 4000, 25000]] as Stroke["pointsMm"] };
  expect(ask([...near, far])).toBe(3);
  expect(ask([...near, { ...far, id: 13, radiusMm: 2500 }])).toBe(3);
  cache.forget(); expect(cache.kept).toBe(0);
});

it("the texts of strokes long gone don't pile up, and the ground stays the same", () => {
  n = 23;
  const base = Array.from({ length: 12 }, (_, i) => stroke(i + 1)), one = JSON.stringify(base).length, cache = new BrushCache(undefined, 2 * one);
  let most = 0, dropped = 0;
  for (let i = 0; i < 40; i++) {
    // Drawn, taken back, drawn otherwise: each time other texts under the same numbers.
    const r = world([...base.slice(0, 8), ...Array.from({ length: 4 }, (_, k) => stroke(9 + k))]), was = cache.lettersKept;
    same(cache.prepare(r), r, some(), "round " + i);
    most = Math.max(most, cache.lettersKept);
    if (cache.lettersKept < was) dropped++;
  }
  expect(dropped).toBeGreaterThan(1);
  // It lets go before the next stroke, so by at most one world's texts more than the limit.
  expect(most).toBeLessThan(3.5 * one);
});

it("a visitor's helper keeps nothing: opening a published world leaves the memory free, and the ground is the same", () => {
  n = 77;
  const r = world(Array.from({ length: 30 }, (_, i) => stroke(i + 1))), cache = new BrushCache();
  same(cache.prepare(r, false), r, all, "visit"); expect(cache.kept).toBe(0);
  same(cache.prepare(r), r, all, "editor"); expect(cache.kept).toBeGreaterThan(0);
  // They explore: what there was goes, and nothing comes back.
  same(cache.prepare(r, false), r, all, "explore"); expect(cache.kept).toBe(0);
});

// Strokes made from the map view lift everything sculpted before them.
const high = (edits: Stroke[], more: Partial<Recipe> = {}) => normalize({ ...newRecipe(7, 320), boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000], edits, ...more });
const wide = (id: number, x: number, z: number): Stroke => ({ id, op: rnd(0, 3) ? "add" : "dig", radiusMm: rnd(16000, 25000), pointsMm: [[x, 4000, z], [x + 5000, 5000, z + 3000]],
  profile: { curve: "round", core: 30, noise: 20, scale: 6000, height: rnd(1500, 5000), pitchMm: 1000 } });
const tall: ChunkKey[] = [-2, -1, 0, 1].flatMap((cx) => [-2, -1, 0, 1].flatMap((cz) => [-2, -1, 0, 1, 2, 3].map((cy) => ({ cx, cy, cz }))));

it.each([["with room for all", undefined, 28], ["with room for seven pieces", 7 * 90000, 14]])("on high ground too, with large strokes between the small ones, %s", (_, limit, steps) => {
  n = 1812;
  const cache = new BrushCache(limit), gone: Stroke[] = [];
  let edits = Array.from({ length: 24 }, (_, i) => i % 7 === 3 ? wide(i + 1, rnd(-12000, 12000), rnd(-12000, 12000)) : stroke(i + 1)), more: Partial<Recipe> = {};
  let older: [ReturnType<BrushCache["prepare"]>, Recipe] | undefined, solid = 0;
  const next = () => edits.at(-1)!.id + 1, some = () => tall.filter(() => rnd(0, 7) === 0);
  for (let step = 0; step < steps; step++) {
    const what = ["stroke", "wide", "stroke", "undo", "undo", "redo", "wide far off", "stroke", "wide undone", "below", "river", "undo", "forget", "wide changed"][step % 14]!;
    if (what === "stroke") edits = [...edits, stroke(next())];
    if (what === "wide") edits = [...edits, wide(next(), rnd(-9000, 9000), rnd(-9000, 9000))];
    if (what === "wide far off") edits = [...edits, wide(next(), 90000, 90000)];
    if (what === "undo") { gone.push(edits.at(-1)!); edits = edits.slice(0, -1); }
    if (what === "redo") edits = [...edits, gone.pop()!];
    if (what === "wide undone") { const at = edits.map((s) => !!s.profile?.pitchMm).lastIndexOf(true); edits = edits.filter((_, i) => i !== at); }
    if (what === "wide changed") { const at = edits.findIndex((s) => s.profile?.pitchMm); edits = edits.map((s, i) => i === at ? wide(s.id, 3000, -3000) : s); }
    if (what === "below") edits = edits.filter((_, i) => i !== rnd(5, 20));
    if (what === "river") more = more.studio ? {} : { studio: river };
    if (what === "forget") cache.forget();
    const r = high(edits, more), read = cache.prepare(r);
    same(read, r, some(), step + " " + what);
    for (const s of [stroke(next()), wide(next(), rnd(-9000, 9000), rnd(-9000, 9000))]) {
      const tip = high([...edits, s], more);
      same(cache.prepare(tip), tip, some(), step + (s.profile?.pitchMm ? " a large" : " a small") + " one's preview");
    }
    same(read, r, some(), step + " " + what + ", finished late");
    if (older) same(older[0], older[1], some().slice(0, 3), step + " a reader from before");
    older = [read, r];
    for (const c of some().slice(0, 4)) if (chunkField(r, c).crosses) solid++;
  }
  // The pieces asked for hold the ground's surface, not only rock and air.
  expect(solid).toBeGreaterThan(steps / 4);
  expect(cache.checkpointHits).toBeGreaterThan(limit ? 5 : 50);
}, 120000);

it("on high ground a small stroke finds its pieces again; a large one over them doesn't, one elsewhere changes nothing", () => {
  n = 31;
  const small = (id: number): Stroke => ({ ...stroke(id), op: "dig", strength: undefined, pattern: undefined, radiusMm: 3000, pointsMm: [[0, 5000, 0]] } as Stroke);
  const clean = ({ strength: _, pattern: __, ...s }: Stroke & { strength?: unknown; pattern?: unknown }) => s as Stroke;
  const edits = Array.from({ length: 20 }, (_, i) => i === 5 ? wide(6, 0, 0) : clean(small(i + 1))), keys = tall.filter((c) => c.cx > -2 && c.cx < 1 && c.cz > -2 && c.cz < 1);
  const cache = new BrushCache(), ask = (list: Stroke[]) => { const was = cache.checkpointHits, read = cache.prepare(high(list)); for (const c of keys) read(c); return cache.checkpointHits - was; };
  ask(edits);
  const more = [...edits, clean(small(21))];
  expect(ask(more)).toBe(keys.length);
  expect(ask([...more, wide(22, 90000, 90000)])).toBe(keys.length);
  expect(ask([...more, wide(22, 0, 0)])).toBe(0);
  // Taken back, the ground from before is still there.
  expect(ask(more)).toBe(keys.length);
  // A small one on top of the large one: worked out once, then found.
  const over = [...more, wide(22, 0, 0), clean(small(23))];
  expect(ask(over)).toBe(0);
  expect(ask([...over, clean(small(24))])).toBe(keys.length);
});

it("cubes made ahead get a third of the room, and those somebody drew on keep the rest", () => {
  const ball = (id: number): Stroke => ({ id, op: "add", radiusMm: 12000, pointsMm: [[0, 0, 0]] }), r = normalize({ ...newRecipe(7), edits: [ball(1), ball(2)] });
  const at = (cx: number, cz: number) => ({ cx, cy: 0, cz }), one = new BrushCache();
  one.prepare(r)(at(0, 0));
  const cache = new BrushCache(one.kept * 6 + 10), read = cache.prepare(r), drawn = [at(0, 0), at(0, -1), at(-1, 0), at(-1, -1)];
  const fill = (c: ReturnType<typeof at>) => { for (const _ of cache.ahead(r, c)); };
  // Whether a cube is there already, told by the counter.
  const there = (c: ReturnType<typeof at>) => { const was = cache.checkpointHits; read(c); return cache.checkpointHits > was; };
  for (const c of drawn) read(c);
  for (const c of [at(1, 0), at(0, 1), at(1, -1)]) fill(c);
  expect(cache.kept).toBeLessThanOrEqual(one.kept * 6 + 10);
  expect([...drawn, at(0, 1), at(1, -1)].map(there)).toEqual([true, true, true, true, true, true]);
  expect(there(at(1, 0))).toBe(false);
});

it("a cube half made ahead is taken over where it stands, whatever was drawn or taken back since, and Undo costs nothing", () => {
  const ball = (id: number, x = id * 300): Stroke => ({ id, op: id % 3 ? "add" : "dig", radiusMm: 6000, pointsMm: [[x, 2000 + id * 90, 0]] });
  const broad = (id: number, x = 0) => wide(id, x, 0), tall = (edits: Stroke[]) => high(structuredClone(edits));
  const here = { cx: 0, cy: 0, cz: 0 }, plain = Array.from({ length: 30 }, (_, i) => ball(i + 1)), far = wide(1, 90000, 90000),
    // One far away keeps the map tall when the near one is taken back.
    hills = plain.map((s, i) => (i === 14 ? broad(15) : i ? s : far));
  for (const edits of [plain, hills]) for (const parts of [1, 2, 3, 5, 9]) {
    const after = (list: Stroke[], more = 0) => {
      const cache = new BrushCache(), making = cache.ahead(tall(edits), here);
      for (let i = 0; i < parts; i++) making.next();
      const was = cache.checkpointHits;
      same(cache.prepare(tall(list)), tall(list), [here], `${parts} parts, ${list.length} strokes`);
      const found = cache.checkpointHits - was;
      // What was begun goes on, or ends because somebody took it over: either way the ground stays right.
      while (!making.next().done);
      same(cache.prepare(tall(edits)), tall(edits), [here], "finished late");
      if (more) same(cache.prepare(tall([...edits, ball(77)])), tall([...edits, ball(77)]), [here], "the next one");
      return found;
    };
    expect(after([...edits, ball(31)], 1)).toBe(edits === plain || parts > 3 ? 1 : 0);
    after(edits.slice(0, -1)); after([...edits, broad(31)]); after(edits.filter((s) => !s.profile || s === far)); after([...edits.slice(0, 14), broad(15, 9000), ...edits.slice(15)]);
  }
  const cache = new BrushCache(), found = (list: Stroke[]) => { const was = cache.checkpointHits; same(cache.prepare(tall(list)), tall(list), [here], "found"); return cache.checkpointHits - was; };
  for (const _ of cache.ahead(tall(plain), here));
  expect(found([...plain.slice(0, -1), ball(30, 5000)])).toBe(1);
  expect(found([...plain, ball(31)])).toBe(1);
}, 60000);

it("a quick tunnel preview leaves the history needed by the older commit in the same cache slot", () => {
  const keys = [{ cx:-1, cy:0, cz:0 }, { cx:0, cy:0, cz:0 }];
  const old: Stroke[] = Array.from({length: 20}, (_, i) => ({
    id: i+1, op: i%2 ? "add" : "dig", radiusMm:5000,
    pointsMm:[[-2000,4000,2000],[2000,5000,2000]],
    profile:{curve:"round",core:35,height:500,noise:30,scale:i%5 ? 4000 : 2000},
  }));
  const cuts: Stroke[] = Array.from({length: 5}, (_, i) => ({
    id:old.length+i+1, op:"dig", radiusMm:2500, pointsMm:[[i*100,4000,1500],[i*200,4000,2200]],
  }));
  const cache = new BrushCache(), shown=world(old), soon=world([...old,cuts[0]!]), later=world([...old,...cuts]);
  for (const c of keys) for (const _ of cache.ahead(shown,c)) { /* finish warming */ }
  same(cache.prepare(later,true,old.length),later,keys,"new preview");
  const hits=cache.checkpointHits, bytes=cache.kept;
  same(cache.prepare(soon),soon,keys,"late commit");
  expect(cache.checkpointHits-hits).toBe(keys.length);
  expect(cache.kept).toBe(bytes);
  same(cache.prepare(later),later,keys,"last commit");
  same(cache.prepare(shown),shown,keys,"undo");
});

it("a first tunnel shares surface history only in the exact requested layers and survives Undo", () => {
  const profile: Stroke["profile"] = {curve:"round",core:35,height:570,noise:30,scale:4000};
  const old:Stroke[] = Array.from({length:24},(_,i)=>({
    id:i+1, op:i%3===0?"smooth":i%3===1?"dig":"add", ...(i%3===0?{strength:2 as const}:{}),
    pointsMm:[[-1000,i*500-2000,1000],[5000,8000,6000]],radiusMm:9200,profile
  }));
  const cut:Stroke = {id:25,op:"dig",radiusMm:4100,pointsMm:[[2400,5900,1200]]};
  const before=high(old), after=high([...old,cut],{studio:river});
  const stack=[1,-1,0].map(cy=>({cx:0,cy,cz:0}));
  const cache=new BrushCache();
  const read=cache.prepare(after,true,old.length,stack);
  same(read,after,[stack[0]!],"first layer");
  expect(cache.kept).toBe(3*35**3*2);
  same(read,after,stack.slice(1),"other layers");
  same(cache.prepare(before),before,stack,"undo");
  const lift=high([...old,wide(25,0,0),{...cut,id:26}]);
  same(new BrushCache().prepare(lift,true,old.length,stack),lift,stack,"later broad lift");
  const tiny=new BrushCache(90000);
  same(tiny.prepare(after,true,old.length,stack),after,stack,"too little room");
  expect(tiny.kept).toBeLessThanOrEqual(90000);
});

it("an idle replay stops after a reader takes over the same partial buffer", () => {
  const edits:Stroke[]=Array.from({length:14},(_,i)=>({id:i+1,op:"dig",radiusMm:1000,pointsMm:[[i*400,4000,0]]}));
  const here={cx:0,cy:0,cz:0}, cache=new BrushCache(), task=cache.ahead(world(edits),here);
  task.next(); task.next();
  const early=world(edits.slice(0,9));
  same(cache.prepare(early),early,[here],"uses eight strokes");
  expect(task.next().done).toBe(true);
  same(cache.prepare(early),early,[here],"still eight strokes");
  same(cache.prepare(world(edits)),world(edits),[here],"later");
});

it("keeps the highest shore and root sample across a sloping profile and a tunnel roof", () => {
  const r=high([
    {id:1,op:"add",radiusMm:5000,pointsMm:[[-8000,1000,0],[8000,9000,0]],
      profile:{curve:"round",core:35,height:1800,noise:30,scale:4000}},
    {id:2,op:"dig",radiusMm:1700,pointsMm:[[-6000,2400,0],[4000,3300,0]]}
  ]);
  const reader=fieldReader(r);
  for(let x=-8000;x<=8000;x+=500){
    const column=reader.column(x,0);
    let y=14000;
    while(y>r.boundsMm[1] && column(y)>0)y-=125;
    let hi=y+125;
    while(hi-y>1){
      const mid=Math.floor((hi+y)/2);
      if(column(mid)<=0)y=mid;else hi=mid;
    }
    expect(reader.top(x,0)).toBe(y);
  }
});
