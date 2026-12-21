// One press publishes a whole release: every public file in turn, then the post.
// The owner's complaint (2026-12-21): a door took about 23 presses in Forge and as many BitLogin questions. Forge now
// asks once (the review) and walks the list itself. BitLogin still asks for each file through `saveFile` until its
// one-approval batch (`saveFiles`) is in the kit; `inOneAsk` below is ready for it and is not wired yet.
//
// Two phases, in a fixed order, because region directories carry their leaves' confirmed URLs:
//   A. leaves (scene, models, systems, tiles, horizon), then door previews and gallery items;
//   B. region directories, then the post.
// Each phase hands its files to one `SaveMany`. The post is only signed after every file is confirmed, so stopping
// at any point leaves no post. A stop keeps what was confirmed: the next run skips it.
import type { WorldSigner } from "nswp-sdk/three";
import { confirmPublic, publicFileName, stillPublic } from "./release.js";
import type { Pending, Pin } from "./release-codec.js";
import { branches } from "./manifest-tree.js";

// `already`: BitLogin's Drive held the file before; it is still checked like any other.
export type SavedFile = { url?: string | null; size: number; private?: boolean; sha256?: string; already?: true };
export type FileRequest = { name: string; type: string; size: number; read: () => Uint8Array | Promise<Uint8Array> };
// `files` follow the input order and stop at the first file not saved; `partial` says some were not.
export type Saves = { files: (SavedFile | null | undefined)[]; partial?: true; error?: unknown };
export type SaveMany = (
  files: FileRequest[],
  progress: (done: number, total: number) => void,
  last: boolean,
) => Promise<Saves>;

export type Upload = FileRequest & {
  label: string;
  // Confirmed in an earlier run of this review: counted, never sent again.
  done?: boolean;
  // Confirmed earlier in this visit at a known URL: read back by hash instead of saved again.
  reuse?: () => Promise<boolean>;
  // Verifies what the signer saved and records it. Throws to stop the run.
  accept: (saved: SavedFile) => Promise<void>;
};

export type Progress = { stage: "upload" | "post"; done: number; total: number; sent: number; bytes: number };

export type PublishPlan = {
  first: () => Upload[] | Promise<Upload[]>;
  // Built only once every file of the first phase is confirmed.
  second: () => Upload[] | Promise<Upload[]>;
  // What the second phase is expected to add, for the totals shown before it is built.
  expect?: { files: number; bytes: number };
  post: () => Promise<void>;
  // Throws when the world, the review or the account changed. Never turned into a Continue.
  check: () => void;
};

export class Stopped extends Error {
  constructor(message: string, readonly at: number, readonly total: number) {
    super(message);
  }
}

const sum = (files: { size: number }[]) => files.reduce((n, f) => n + f.size, 0);
const reason = (error: unknown) =>
  error instanceof Error && error.message ? error.message : error ? "The file could not be saved." : "BitLogin did not save it.";

export async function publishRun(plan: PublishPlan, saveMany: SaveMany, report: (p: Progress) => void) {
  plan.check();
  const first = await plan.first();
  plan.check();
  let second: Upload[] | undefined;
  let done = 0, sent = 0;
  const total = () => first.length + (second ? second.length : plan.expect?.files ?? 0);
  const bytes = () => sum(first) + (second ? sum(second) : plan.expect?.bytes ?? 0);
  const show = (stage: Progress["stage"] = "upload") => report({ stage, done, total: total(), sent, bytes: bytes() });
  const phase = async (list: Upload[], offset: number, last: boolean) => {
    const waiting: { file: Upload; at: number }[] = [];
    for (const [i, file] of list.entries()) {
      let ready = !!file.done;
      if (!ready && file.reuse) {
        show();
        ready = await file.reuse();
        plan.check();
      }
      if (ready) {
        done++;
        sent += file.size;
      } else waiting.push({ file, at: offset + i });
    }
    show();
    if (!waiting.length) return;
    const start = done, startSent = sent, files = waiting.map((w) => w.file);
    const saved = await saveMany(files, (n) => {
      n = Math.max(0, Math.min(n, files.length));
      done = start + n;
      sent = startSent + sum(files.slice(0, n));
      show();
    }, last);
    done = start;
    sent = startSent;
    plan.check();
    // Accept every file the signer did save, even past a bad one, so a Continue never asks for it again.
    let problem: Stopped | undefined;
    for (const [i, { file, at }] of waiting.entries()) {
      const result = saved.files[i];
      const stop = (error: unknown) =>
        new Stopped(
          ("Stopped at file " + (at + 1) + " of " + total() + " (" + file.label + "). " + reason(error) +
            " Continue picks up there.").slice(0, 180),
          at,
          total(),
        );
      if (!result) {
        problem ??= stop(saved.error);
        break;
      }
      try {
        await file.accept(result);
        done++;
        sent += file.size;
      } catch (error) {
        plan.check();
        problem ??= stop(error);
      }
      plan.check();
    }
    show();
    if (problem) throw problem;
  };
  await phase(first, 0, false);
  plan.check();
  second = await plan.second();
  plan.check();
  await phase(second, first.length, true);
  plan.check();
  show("post");
  await plan.post();
}

// What ships now: the kit's `saveFile`, one file at a time, so BitLogin asks once per file.
// Files are read one at a time too: a door's clips can be tens of MB each on a Quest.
export function oneAtATime(
  saveFile: (file: { name: string; type: string; bytes: Uint8Array; private: false }) => Promise<SavedFile | null>,
  check: () => void,
): SaveMany {
  return async (files, progress) => {
    const out: SavedFile[] = [];
    for (const file of files) {
      try {
        check();
        const saved = await saveFile({ name: file.name, type: file.type, bytes: await file.read(), private: false });
        if (!saved) return { files: out, partial: true };
        out.push(saved);
        progress(out.length, files.length);
      } catch (error) {
        return { files: out, partial: true, error };
      }
    }
    return { files: out };
  };
}

// BitLogin's agreed one-press call (2026-12-21), not in the kit yet. Once the kit's `supportsFileBatch` says a
// signer has it, each phase uses this in place of `oneAtATime`; `last` lets the phase B grant cover the post too.
// BitLogin's limits: public files only, at most 200 files and 200 MB a batch, 25 MB a file, and one bad file refuses
// the whole batch. So a file over 25 MB (a long door clip) is saved on its own, and longer lists go in several
// batches, always in order. Adjust the progress hook to the kit's when it lands.
export const BATCH_FILES = 200, BATCH_BYTES = 200e6, BATCH_FILE_BYTES = 25e6;
export type BatchReason = "server-refused" | "payment-needed" | "full" | "too-big" | "no-server" | "window-closed";
const REASONS: Record<BatchReason, string> = {
  "server-refused": "The file server refused it.",
  "payment-needed": "The file server needs payment.",
  full: "Your file space is full.",
  "too-big": "The file is too big for the file server.",
  "no-server": "No file server is set up in BitLogin.",
  "window-closed": "BitLogin was closed.",
};
export type SaveFiles = (
  ask: { title: string; files: { name: string; type: string; bytes: Uint8Array; private: false }[]; post?: true },
  progress?: (p: { done: number; total: number }) => void,
) => Promise<{
  files: { sha256?: string; url?: string | null; size: number; private?: boolean; already?: true }[];
  partial?: true;
  reason?: BatchReason;
} | null>;
export function inOneAsk(saveFiles: SaveFiles, saveOne: Parameters<typeof oneAtATime>[0], title: string): SaveMany {
  return async (files, progress, last) => {
    // Runs of small files, each within the batch limits; a file over 25 MB is a run of its own.
    const runs: FileRequest[][] = [];
    for (const file of files) {
      const run = runs.at(-1);
      if (file.size > BATCH_FILE_BYTES || !run || run[0].size > BATCH_FILE_BYTES ||
          run.length >= BATCH_FILES || sum(run) + file.size > BATCH_BYTES) runs.push([file]);
      else run.push(file);
    }
    const out: SavedFile[] = [];
    for (const [i, run] of runs.entries()) {
      const before = out.length;
      try {
        if (run[0].size > BATCH_FILE_BYTES) {
          const saved = await saveOne({ name: run[0].name, type: run[0].type, bytes: await run[0].read(), private: false });
          if (!saved) return { files: out, partial: true };
          out.push(saved);
        } else {
          const bytes: Uint8Array[] = [];
          for (const file of run) bytes.push(await file.read());
          const result = await saveFiles(
            {
              title,
              files: run.map((f, n) => ({ name: f.name, type: f.type, bytes: bytes[n], private: false })),
              ...(last && i === runs.length - 1 ? { post: true as const } : {}),
            },
            (p) => progress(before + Math.min(p.done, run.length), files.length),
          );
          if (!result) return { files: out, partial: true };
          out.push(...result.files.slice(0, run.length));
          if (result.files.length < run.length)
            return { files: out, partial: true, error: result.reason && Error(REASONS[result.reason] ?? "BitLogin stopped.") };
        }
      } catch (error) {
        return { files: out, partial: true, error };
      }
      progress(out.length, files.length);
    }
    return { files: out };
  };
}

export function partLabel(part: Pick<Pending, "slot" | "system" | "region">) {
  return (part.slot === "branch" ? "region index" : part.system ?? part.region?.layer ?? part.slot) +
    (part.region ? " " + part.region.cell : "");
}

// One release file. Its name, type and bytes are exactly what the old per-file press saved.
export function partUpload(
  part: Pending,
  signer: Pick<WorldSigner, "pubkey" | "vr">,
  check: () => void,
  keep: (pin: Pin) => void,
  options: { done?: boolean; previous?: Pin } = {},
): Upload {
  const { body, ...pin } = part;
  const previous = options.previous;
  return {
    ...publicFileName(pin),
    size: pin.bytes,
    label: partLabel(pin),
    done: options.done,
    read: () => body,
    reuse: previous
      ? async () => {
          if (!(await stillPublic(pin, previous))) return false;
          check();
          keep({ ...pin, url: previous.url });
          return true;
        }
      : undefined,
    accept: async (saved) => keep({ ...pin, url: await confirmPublic(pin, saved, signer, check) }),
  };
}

// The region directories phase B will upload, for the totals shown before the leaves are confirmed. Built with the
// URLs already confirmed this visit, so an unchanged directory has its real hash and counts as already verified;
// a placeholder stands in for each new leaf's URL. Display only: nothing here is saved or published.
export async function expectedIndexes(parts: Pending[], verified: Map<string, Pin>) {
  if (parts[0]?.slot !== "scene" || parts.some((p) => p.slot === "branch")) return { files: 0, bytes: 0 };
  try {
    const list = await branches(parts.map(({ body, ...p }) =>
      ({ ...p, url: verified.get(p.hash)?.url ?? "https://blossom.bitblocks.network/" + p.hash })));
    const fresh = list.filter((b) => !verified.has(b.hash));
    return { files: fresh.length, bytes: fresh.reduce((n, b) => n + b.bytes, 0) };
  } catch {
    return { files: 0, bytes: 0 };
  }
}

// Both figures in one unit, picked by the total: "120 of 380 KB", "1.2 of 3.4 MB".
export function sizes(part: number, whole: number) {
  const mb = whole >= 1e6, unit = mb ? 1e6 : 1e3;
  const show = (n: number) => (mb ? (n / unit).toFixed(1) : String(Math.ceil(n / unit)));
  return show(part) + " of " + show(whole) + (mb ? " MB" : " KB");
}
export function size(bytes: number) {
  return bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + " MB" : Math.max(1, Math.ceil(bytes / 1e3)) + " KB";
}
const files = (n: number) => n + (n === 1 ? " file" : " files");

export function progressLine(p: Progress) {
  if (p.stage === "post") return "Publishing post…";
  return "Uploading " + Math.min(p.done + 1, p.total) + " of " + p.total + " · " + sizes(p.sent, p.bytes);
}

// The one review before the first upload: what, how many, how big, and that it is public.
export function reviewLine(name: string, upload: { files: number; bytes: number }, verified: number) {
  return "“" + name + "” · " + files(upload.files) + " to Blossom (" + size(upload.bytes) + "), then one public post. " +
    (verified ? verified + " already verified. " : "") +
    "One press uploads them in turn; BitLogin still confirms each file. Files stay public if you stop.";
}

export function publishLabel(upload: { files: number; bytes: number }, door: boolean, resumed: boolean) {
  const post = door ? "post for door review" : "publish";
  if (!upload.files) return (resumed ? "Continue · " : "") + (door ? "Publish public post for door review" : "Publish public Nostr post");
  return (resumed ? "Continue · upload " : "Upload ") + files(upload.files) + " (" + size(upload.bytes) + ") and " + post;
}
