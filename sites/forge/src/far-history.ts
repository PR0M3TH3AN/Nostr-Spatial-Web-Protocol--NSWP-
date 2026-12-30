import type { Recipe } from "./voxel/recipe.js";
import type { Backdrop, Studio } from "./voxel/studio.js";
import type { Content } from "./workshop-names.js";
import type { EditRecord, RecordStep } from "./workshop-records.js";

// Private rehearsal memory only. World files and replay records always
// carry real sources. The immutable JSON is both the lookup key and value.
export type Snapshots = [number, Recipe][];
const bytes = (text: string) => new TextEncoder().encode(text).length;
const limit = 4 * 1024 * 1024;

function mapSteps(steps: RecordStep[], change: (v: Content) => Content): RecordStep[] {
  return steps.map(step => {
    if (step[1] !== "rest" || step[2] !== "backdrop") return step;
    const copy: RecordStep = [...step];
    copy[3] = change(step[3]);
    if (step[0] === "set" && copy[0] === "set") copy[4] = change(step[4]);
    return copy;
  });
}

export class FarHistory {
  // Only descendants of the layout created by this record can restore absence.
  // Undo can revisit an earlier layout even after a new one has been created.
  readonly origins = new WeakMap<Studio, string>();
  private ids = new Map<string, number>();
  private pool = new Map<number, {json: string; size: number; uses: number}>();
  private last = 0;
  private held = 0;
  get full() { return this.held > limit; }

  pack(steps: RecordStep[]) {
    const small = mapSteps(steps, value => {
      const {source,...pose} = value.is as Backdrop;
      const json = JSON.stringify(source);
      let id = this.ids.get(json);
      if (id === undefined) {
        id = ++this.last;
        const size = bytes(json);
        this.held += size;
        this.ids.set(json,id);
        this.pool.set(id,{json,size,uses:0});
      }
      this.pool.get(id)!.uses++;
      return {is:pose,snapshot:id};
    });
    this.held += bytes(JSON.stringify(small));
    return small;
  }

  // Match the current piece against compact versions. Rehydrate only
  // the one selected for take-back. Zero can never match a recorded id.
  lookup(value: Content) {
    const {source,...pose} = value.is as Backdrop;
    return {is:pose, snapshot:this.ids.get(JSON.stringify(source)) ?? 0};
  }
  restore(value: Content) {
    const item = this.pool.get(value.snapshot as number)!;
    return {is:{...(value.is as object),source:JSON.parse(item.json)}};
  }

  release(record: EditRecord) {
    this.held -= bytes(JSON.stringify(record.steps));
    mapSteps(record.steps, value => {
      const id = value.snapshot as number, item = this.pool.get(id)!;
      if (!--item.uses) {
        this.held -= item.size;
        this.ids.delete(item.json);
        this.pool.delete(id);
      }
      return value;
    });
  }

  snapshots(): Snapshots {
    return Array.from(this.pool, ([id,item]) => [id,JSON.parse(item.json)]);
  }

  // Only expand referenced snapshots, once per read, even for a long drag history.
  expand(log: EditRecord[]) {
    const sources = new Map<number,Recipe>();
    return expand(log, id => {
      if (!sources.has(id)) sources.set(id,JSON.parse(this.pool.get(id)!.json));
      return sources.get(id)!;
    });
  }
}

export function expand(log: EditRecord[], get: (id: number) => Recipe): EditRecord[] {
  return log.map(r => ({...r, steps:mapSteps(r.steps, v => {
    if (v.snapshot === undefined) return v;
    const source = get(v.snapshot as number);
    if (!source) throw Error("Missing scenery snapshot.");
    return {is:{...(v.is as object),source}};
  })}));
}
