// Account-only NSWP-12 slots. Neither a world save nor a message to another person.
import { isHex64, fitsInSave } from "@nswp/core";
import { Cloud } from "./cloud.js";
import { feedback, fromFeedback, type Comment } from "./comments.js";
import { id, validId, pack, unpack } from "./library.js";
import { sha256Hex } from "./voxel/canonical.js";

const index = "forge-reviews-v1";
const limit = 128,
  partSize = 30500,
  maxParts = 3;
const part = (key: string, n: number) => "fg-r-" + key + "-" + n;
const encode = (text: string) => pack(new TextEncoder().encode(text));
const decode = async (packed: string) => new TextDecoder("utf-8", { fatal: true }).decode(await unpack(packed));

export interface ReviewEntry extends Pick<Comment, "id" | "root" | "world" | "created"> {
  resolved: boolean;
  key: string;
  parts: number;
  digest: string;
}

function valid(row: ReviewEntry) {
  return (
    row &&
    validId(row.id) &&
    validId(row.key) &&
    isHex64(row.digest) &&
    (row.world === null || validId(row.world)) &&
    isHex64(row.root) &&
    Number.isSafeInteger(row.created) &&
    row.created > 0 &&
    typeof row.resolved === "boolean" &&
    Number.isInteger(row.parts) &&
    row.parts > 0 &&
    row.parts <= maxParts
  );
}

export class ReviewSync {
  private cloud: Cloud;
  constructor(...args: ConstructorParameters<typeof Cloud>) {
    this.cloud = new Cloud(...args);
  }

  private async head() {
    const latest = await this.cloud.reviewRead(index);
    if (!latest) return { event: null, rows: [] as ReviewEntry[] };
    const rows: ReviewEntry[] = JSON.parse(await decode(latest.data));
    if (
      !Array.isArray(rows) ||
      rows.length > limit ||
      !rows.every(valid) ||
      new Set(rows.map((r) => r.id)).size !== rows.length
    )
      throw Error("Could not read the private review inbox.");
    return { event: latest.id, rows };
  }

  async list(): Promise<ReviewEntry[]> {
    return (await this.head()).rows.sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));
  }

  async get(entry: ReviewEntry): Promise<Comment> {
    if (!valid(entry)) throw Error("Invalid review.");
    const chunks = await Promise.all(
      Array.from({ length: entry.parts }, (_, n) => this.cloud.reviewRead(part(entry.key, n))),
    );
    if (chunks.some((c) => !c)) throw Error("A drawing part is unavailable. Refresh and retry.");
    const text = await decode(chunks.map((c) => c!.data).join(""));
    const note = fromFeedback(text);
    if (
      (await sha256Hex(text)) !== entry.digest ||
      note.id !== entry.id ||
      note.root !== entry.root ||
      note.world !== entry.world ||
      note.created !== entry.created
    )
      throw Error("Review does not match its inbox entry.");
    return note;
  }

  private async update(event: string | null, rows: ReviewEntry[]) {
    const data = await encode(JSON.stringify(rows));
    if (rows.length > limit || !fitsInSave(data)) throw Error("Private review inbox full. Keep your local copy.");
    await this.cloud.reviewWrite(index, data, event);
  }

  async put(comment: Comment): Promise<void> {
    // Freeze before yielding. The wire format includes only one validated, finished note.
    const text = feedback(comment);
    const note = fromFeedback(text);
    const digest = await sha256Hex(text);
    const known = await this.list();
    const prior = known.find((r) => r.id === note.id);
    if (prior) {
      if (prior.digest !== digest) throw Error("A different synced comment has this ID.");
      await this.get(prior);
      return;
    }
    if (known.length >= limit) throw Error("Private review inbox full. Keep your local copy.");
    const data = await encode(text);
    const parts = Math.ceil(data.length / partSize);
    if (parts > maxParts) throw Error("Drawing too large to sync. Export it from this device.");
    const key = id();
    for (let n = 0; n < parts; n++)
      await this.cloud.reviewWrite(part(key, n), data.slice(n * partSize, (n + 1) * partSize), null);
    // Publish the index last. Include any other reviews that arrived while uploading.
    const { event, rows } = await this.head();
    if (
      rows.some((r) => r.id === note.id) ||
      known.some((old) => !rows.some((r) => r.id === old.id && r.digest === old.digest))
    )
      throw Error("Reviews changed. Refresh and retry.");
    const { id: commentId, world, root, created } = note;
    await this.update(event, [{ id: commentId, world, root, created, digest, key, parts, resolved: false }, ...rows]);
  }

  async resolve(entry: ReviewEntry, resolved: boolean): Promise<void> {
    const { event, rows } = await this.head();
    const row = rows.find((r) => r.id === entry.id);
    if (!row || row.digest !== entry.digest || row.resolved !== entry.resolved)
      throw Error("Review changed. Refresh and retry.");
    if (row.resolved === resolved) return;
    row.resolved = resolved;
    await this.update(event, rows);
  }
}
