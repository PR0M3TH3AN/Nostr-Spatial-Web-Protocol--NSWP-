/**
 * A site's own folder among its visitor's files, the site's side (`WorldSigner.own`; protocol/10-identity.md, "A site's own
 * folder"; the messages are core's own-files.ts).
 *
 *   const own = worldSigner().own;                  // null: not here. Save as today
 *   if (own && !own.allowed) await own.ask();       // from a press
 *   const kept = await own?.put({ key, name, bytes, type, uses, base });
 *
 * Nothing here throws, and "I don't know" is an answer of its own: a version whose bytes went out may be saved, whatever
 * came back. Look for its `sha256` in `list(key)` before saying it isn't.
 */
import { cleanFileBytes, cleanFileName, cleanOwnPut, FILE_LIMITS, fileHash, isOwnFile, isOwnKey, OWN_FILES, type OwnFilesRefusal, type OwnFilesRequest, type OwnFileStep, type OwnRefusalSays, type OwnRoom, type OwnSaved, type OwnToday, type OwnVersion, type OwnWorld, type SignerReply } from "@nswp/core";
import { pageInVr, windowsShownInVr } from "./in-vr.js";

export const OWN_FILES_WAIT = {
  /** With nothing heard at all of a save, it isn't known how it ended. */
  firstMs: 10_000,
  /** Between one word of a save and the next, and for a file to come. The signer says its step again every 20 s. */
  wordMs: 120_000,
  /** For a list. */
  askMs: 30_000,
  /** For a name, or putting one in the bin: another page of theirs may be changing the folder first. */
  changeMs: 60_000,
  /** For their yes, as long as the sign-in address keeps the question. */
  yesMs: 5 * 60_000,
  /** After its page has gone, for the signer to say how it stands. */
  graceMs: 3000,
  /**
   * When the signer is asked again how it stands, after a sign-in whose Allow had the line, or a page that has gone: their
   * yes is written beside the sign-in, and it may be a few seconds before the signer reads it.
   */
  looksMs: [4000, 10_000, 20_000, 40_000, 60_000],
  /** For a press in VR once they were told to allow it on their phone, and when in that time the signer is asked again: it may keep a no for 5 s. */
  phoneMs: 8000,
  againMs: 5200,
} as const;

/** What a site is told it may do about a no in VR, where no page of the sign-in address can be shown. */
export const allowOwnFilesWords = (site: string, saves = ""): string => `Allow ${site || "this world"} to save ${saves || "its work"} in your files, on your phone or outside VR. It sees only the files it made.`;

/** A file's sha256, worked out beside the page's own thread where the browser can, so that a large one costs no frame. The bytes are taken as they are now. */
async function hashAside(bytes: Uint8Array): Promise<string> {
  try {
    const hash = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return fileHash(bytes);
  }
}

/**
 * The kit's own reasons, beside the signer's. `in-headset`: the question can't be shown in VR here; `no-window`: the browser
 * let no window open (it wants a press); `open`: a payment is open and goes first; `not-sound`: a part of what was handed
 * over can't be sent as it is; `not-these-bytes`: the file that came isn't the one the list named; `unanswered`: they were
 * asked, and it ended without a yes or a no of theirs (its page went first, say). Nothing was sent, and the next press asks again.
 */
export type OwnFilesNo = OwnFilesRefusal | "in-headset" | "no-window" | "open" | "not-sound" | "not-these-bytes" | "unanswered";
export type OwnRefused = { readonly is: "refused"; readonly why?: OwnFilesNo; readonly words?: string } & OwnRefusalSays;
/** Nothing was heard that says how it ended. After a `put`, it may be saved. */
export type OwnUnknown = { readonly is: "unknown" };
type Own<T> = Promise<({ readonly is: "done" } & T) | OwnRefused | OwnUnknown>;

export interface OwnFilePut {
  /** The site's own id for this world, which never changes: 24 hex characters, small letters. */
  key: string;
  /** What the person sees it called. */
  name: string;
  /** Or a promise of them, for `ask`: the question has to open in the press itself, and packing a world may take longer. */
  bytes: Uint8Array | Promise<Uint8Array>;
  type: string;
  /** The version that is open now: never cleared away to make room. */
  open?: string;
  /** A name, for one that is to stay until it is taken away by hand. */
  checkpoint?: string;
  /** Every earlier file this version needs, each named directly: 40 at most. */
  uses?: readonly string[];
  /** The version this one was made from. Left out for a world's first alone: without it nothing guards against a second branch. */
  base?: string;
  /** From a press alone: where their yes is missing, ask for it, and go on with this save. After a no to that, not again in this visit. */
  ask?: boolean;
  onStep?: (step: OwnFileStep) => void;
}

export interface OwnFiles {
  /** Whether they allowed it. It may turn true a moment after they sign in (`WorldSigner.onChange`). */
  readonly allowed: boolean;
  /** Whether `ask` can show its question here and now: false in VR, but in a browser that shows windows there. */
  readonly canAsk: boolean;
  /** Ask for their yes, from a press, on the sign-in address's own page. */
  ask(): Own<object>;
  /** Keep a version. One at a time: the next waits its turn. The same bytes from the same `base` are never sent twice. */
  put(version: OwnFilePut): Promise<({ readonly is: "saved" } & OwnSaved) | OwnRefused | OwnUnknown>;
  /** This site's worlds; or, with a key, that world's versions. */
  list(): Own<{ worlds: OwnWorld[]; room?: OwnRoom; today?: OwnToday }>;
  list(key: string): Own<{ key: string; name: string; versions: OwnVersion[]; newest?: string; room?: OwnRoom; today?: OwnToday }>;
  /** One file. Held to the hash a list gave for it: a file that stands in no list any more, only in some `uses`, can't be. */
  get(file: string): Own<{ name: string; type: string; bytes: Uint8Array }>;
  /** Make a version a checkpoint of that name; with "", an ordinary version again, which may make room at the very next save. */
  rename(file: string, name: string): Own<{ file: string }>;
  /** Off the list and into the person's bin. Its bytes stay for as long as another version needs them. */
  remove(file: string): Own<{ file: string }>;
}

/** What the signer's side of the page lends this. */
export interface OwnFilesLine {
  post(request: OwnFilesRequest): void;
  nextId(): string;
  /** Whose files, or null while nobody is signed in. */
  who(): string | null;
  allowed(): boolean;
  /** Told whenever the signer's state may have changed. */
  onChange(fn: () => void): () => void;
  /** Say that this site would like the folder, under `id`, and show the sign-in address's page: up while `still`. Null where it can't be shown. */
  show(id: string): { still(): boolean } | null;
  /** What to say where a payment or another question is open on the sign-in address's page, which is brought to the front. */
  busy(): string | null;
  /** Ask the signer how it stands. */
  look(): void;
  /** What the site is called in a sentence, and what it saves ("worlds"). */
  site(): { name: string; saves: string };
}

/**
 * `heard`: whether that reply was one of these. `lost`: the signer's frame is another, or gone. `lookForYes`: they were
 * asked, and their yes may still be on its way.
 */
export function createOwnFiles(line: OwnFilesLine): OwnFiles & { heard(reply: SignerReply): boolean; lost(): void; lookForYes(): void } {
  const W = OWN_FILES_WAIT;
  type Waiting = { answer: (reply: SignerReply | null) => void; step: (reply: SignerReply) => void };
  const waiting = new Map<string, Waiting>();
  /** What a list said a file holds, to hold the file to. */
  const named = new Map<string, string>();
  let whose = line.who();
  const refused = (why: OwnFilesNo, more: Omit<OwnRefused, "is" | "why"> = {}): OwnRefused => ({ is: "refused", why, ...more });
  const UNKNOWN: OwnUnknown = { is: "unknown" };

  const send = (request: OwnFilesRequest, firstMs: number, nextMs: number, onStep?: (step: OwnFileStep) => void): Promise<SignerReply | null> =>
    new Promise((done) => {
      const answer = (reply: SignerReply | null) => {
        clearTimeout(timer);
        waiting.delete(request.id);
        done(reply);
      };
      let timer = setTimeout(() => answer(null), firstMs);
      waiting.set(request.id, {
        answer,
        step(reply) {
          clearTimeout(timer);
          timer = setTimeout(() => answer(null), nextMs);
          try {
            if (reply.t === "own-saving") onStep?.(reply.step);
          } catch {
            /* the site's own: nothing of the save's */
          }
        },
      });
      line.post(request);
    });
  /** The signer's no, as the site is told it; or, for any other answer than the one asked for, that nothing is known. */
  const noFrom = (reply: SignerReply | null): OwnRefused | OwnUnknown => {
    if (reply?.t !== "refused" || reply.why === "unclear") return UNKNOWN;
    // Taken back elsewhere, perhaps: the state that says so is asked for, not guessed.
    if (reply.why === "not-allowed") line.look();
    const { t: _t, id: _id, why, ...says } = reply;
    return { is: "refused", ...(why ? { why: why as OwnFilesNo } : {}), ...says };
  };
  /** What stands in the way before anything is sent. */
  const barred = (): OwnRefused | null => (!line.who() ? refused("signed-out") : line.allowed() ? null : refused("not-allowed"));

  // ---- Their yes.
  let looks: ReturnType<typeof setTimeout>[] = [];
  const stopLooking = () => {
    for (const t of looks) clearTimeout(t);
    looks = [];
  };
  const lookForYes = () => {
    stopLooking();
    if (!line.allowed()) looks = W.looksMs.map((ms) => setTimeout(() => line.look(), ms));
  };
  let asking: Own<object> | null = null;
  /** The question that is waited for, for what the signer says of it. */
  let stands: { id: string; end(no: OwnRefused | OwnUnknown): void; nobody(): void } | null = null;
  /**
   * Every asking the signer hasn't ended. It keeps a question after its window went, and shows that one at the next
   * asking, under its first id: its end is this one's, whichever id it names.
   */
  const open = new Set<string>();
  let askedInPut = false;
  let toldInVr = false;
  const wordsInVr = () => allowOwnFilesWords(line.site().name, line.site().saves);
  const canAsk = () => !pageInVr() || windowsShownInVr();
  let finding: Own<object> | null = null;
  let wayToldOf = false;
  /**
   * In VR, where no page of the sign-in address can be shown: whether they have allowed it since, on their phone say. A
   * moment for the signer to say so, and then the way is said, and the yes looked for while they may be on it.
   */
  const findInVr = (): Own<object> =>
    (finding ??= new Promise<{ is: "done" } | OwnRefused>((done) => {
      const end = (yes: boolean) => {
        clearTimeout(moment);
        clearTimeout(again);
        off();
        finding = null;
        wayToldOf = !yes;
        if (!yes) lookForYes();
        done(yes ? { is: "done" } : refused("in-headset"));
      };
      stopLooking();
      const moment = setTimeout(() => end(false), wayToldOf ? W.phoneMs : W.graceMs);
      const again = wayToldOf ? setTimeout(() => line.look(), W.againMs) : undefined;
      const off = line.onChange(() => {
        if (line.allowed()) end(true);
      });
      line.look();
    }));
  const ask = (inPut = false): Own<object> => {
    if (line.allowed()) return Promise.resolve({ is: "done" });
    if (asking) return asking;
    if (!canAsk())
      return findInVr().then((how) => {
        if (how.is === "done" || (inPut && toldInVr)) return how;
        if (inPut) toldInVr = true;
        return { ...how, words: wordsInVr() };
      });
    // Showing the page loads it again: the question that stands there would be lost, or this one never seen.
    const first = line.busy();
    if (first) return Promise.resolve(refused("open", { words: first }));
    const id = line.nextId();
    // Said to the signer before the page is shown: it stands there, shown or not.
    open.add(id);
    const page = line.show(id);
    if (!page) return Promise.resolve(refused("no-window"));
    asking = new Promise<{ is: "done" } | OwnRefused | OwnUnknown>((done) => {
      /** Neither a yes nor a no: whatever is pressed next may ask, and a yes may still be on its way. */
      const nobody = () => {
        askedInPut = false;
        end(refused("unanswered"));
        lookForYes();
      };
      const end = (how: { is: "done" } | OwnRefused | OwnUnknown) => {
        clearInterval(look);
        clearTimeout(cap);
        clearTimeout(grace);
        off();
        asking = stands = null;
        done(how);
      };
      let grace: ReturnType<typeof setTimeout> | undefined;
      stands = { id, end, nobody };
      const cap = setTimeout(nobody, W.yesMs);
      const look = setInterval(() => {
        if (grace !== undefined || page.still()) return;
        line.look();
        grace = setTimeout(nobody, W.graceMs);
      }, 400);
      const off = line.onChange(() => {
        if (line.allowed()) end({ is: "done" });
      });
    });
    return asking;
  };

  // ---- One save at a time, and a few files at once.
  let saving: Promise<unknown> = Promise.resolve();
  let fetching = 0;
  const turns: (() => void)[] = [];
  const turn = async <T>(run: () => Promise<T>): Promise<T> => {
    if (fetching < OWN_FILES.gets) fetching++;
    // Whoever is done hands its place on.
    else await new Promise<void>((go) => turns.push(go));
    try {
      return await run();
    } finally {
      const next = turns.shift();
      if (next) next();
      else fetching--;
    }
  };

  const put: OwnFiles["put"] = async (v) => {
    let yes: Own<object> | null = null;
    if (v.ask === true && !line.allowed()) {
      if (!canAsk()) yes = ask(true);
      // After a no, not by itself again in this visit: a button of the site's own asks (`ask`).
      else if (!askedInPut || asking) {
        askedInPut = true;
        yes = ask();
      }
    }
    if (yes) {
      const said = await yes;
      // Never "unknown" of a save that wasn't sent.
      if (said.is !== "done") return said.is === "unknown" ? refused("unanswered") : said;
    }
    const no = barred();
    if (no) return no;
    const who = line.who();
    const mine = async (): Promise<Awaited<ReturnType<OwnFiles["put"]>>> => {
      let given: unknown;
      try {
        given = await v.bytes;
      } catch {
        given = null;
      }
      // Whoever pressed is whose folder it goes into, and nobody else's, however long it waited its turn.
      if (line.who() !== who) return refused("signed-out");
      const now = barred();
      if (now) return now;
      if (given instanceof Uint8Array && given.length > FILE_LIMITS.bytes) return refused("too-big", { limit: FILE_LIMITS.bytes });
      const { ask: _ask, onStep, ...rest } = v;
      const asked = cleanOwnPut({ ...rest, bytes: cleanFileBytes(given) });
      if (!asked) return refused("not-sound");
      const hash = hashAside(asked.bytes);
      const reply = await send({ t: "own-put", id: line.nextId(), ...asked }, W.firstMs, W.wordMs, onStep);
      if (reply?.t !== "own-saved") return noFrom(reply);
      const sha256 = await hash;
      // Said to be saved, of other bytes than these: nothing is known of these.
      if (reply.sha256 !== sha256 || reply.size !== asked.bytes.length) return UNKNOWN;
      named.set(reply.file, sha256);
      const { t: _t, id: _id, ...saved } = reply;
      return { is: "saved", ...saved };
    };
    const turnOf = saving.then(mine);
    saving = turnOf.catch(() => {});
    return turnOf;
  };

  const list = async (key?: string): Promise<unknown> => {
    const no = barred();
    if (no) return no;
    if (key !== undefined && !isOwnKey(key)) return refused("not-sound");
    const reply = await send({ t: "own-list", id: line.nextId(), ...(key !== undefined ? { key } : {}) }, W.askMs, W.askMs);
    if (key === undefined ? reply?.t !== "own-worlds" : reply?.t !== "own-versions" || reply.key !== key) return noFrom(reply);
    const { t: _t, id: _id, ...said } = reply as Extract<SignerReply, { t: "own-worlds" | "own-versions" }>;
    if ("versions" in said) for (const f of said.versions) named.set(f.file, f.sha256);
    return { is: "done", ...said };
  };
  const done = async (request: OwnFilesRequest & { file: string }): Own<{ file: string }> => {
    const reply = await send(request, W.changeMs, W.changeMs);
    return reply?.t === "own-done" && reply.file === request.file ? { is: "done", file: reply.file } : noFrom(reply);
  };

  const dropAll = () => {
    for (const w of [...waiting.values()]) w.answer(null);
  };
  line.onChange(() => {
    const now = line.who();
    if (looks.length && (line.allowed() || !now)) stopLooking();
    if (line.allowed()) open.clear();
    if (now === whose) return;
    // Another person's files, or nobody's: what was asked before isn't answered to them.
    if (whose && now) askedInPut = false;
    open.clear();
    whose = now;
    named.clear();
    dropAll();
  });

  return {
    get allowed() {
      return line.allowed();
    },
    get canAsk() {
      return canAsk();
    },
    ask: () => ask(),
    put,
    list: list as OwnFiles["list"],
    get: (file) =>
      turn(async () => {
        const no = barred();
        if (no) return no;
        if (!isOwnFile(file)) return refused("not-sound");
        const reply = await send({ t: "own-get", id: line.nextId(), file }, W.wordMs, W.wordMs);
        if (reply?.t !== "file") return noFrom(reply);
        const hash = named.get(file);
        if (hash && (await hashAside(reply.bytes)) !== hash) return refused("not-these-bytes");
        return { is: "done", name: reply.name, type: reply.type, bytes: reply.bytes };
      }),
    async rename(file, name) {
      const no = barred();
      if (no) return no;
      const clean = cleanFileName(name);
      if (!isOwnFile(file) || (name !== "" && !clean)) return refused("not-sound");
      return done({ t: "own-name", id: line.nextId(), file, name: clean });
    },
    async remove(file) {
      const no = barred();
      if (no) return no;
      return isOwnFile(file) ? done({ t: "own-remove", id: line.nextId(), file }) : refused("not-sound");
    },
    heard(reply) {
      // Not taken from the rest of the signer, which keeps the words for it (refused.ts).
      if (reply.t === "refused" && open.has(reply.id)) {
        // Not put to them: another question stands there, or it was asked too often. The next press asks again.
        if (reply.why === "open" || reply.why === "slow") {
          open.delete(reply.id);
          if (stands?.id === reply.id) {
            askedInPut = false;
            stands.end(noFrom(reply));
          }
          return false;
        }
        open.clear();
        // Their own no, and only that: for this visit, also where nobody waits for it any more.
        if (reply.why === "declined") {
          askedInPut = true;
          stands?.end(refused("not-allowed"));
        } else stands?.nobody();
        return false;
      }
      const w = "id" in reply && reply.id ? waiting.get(reply.id) : undefined;
      if (!w) return false;
      if (reply.t === "own-saving") w.step(reply);
      else w.answer(reply);
      return true;
    },
    lost() {
      stopLooking();
      open.clear();
      dropAll();
    },
    lookForYes,
  };
}
