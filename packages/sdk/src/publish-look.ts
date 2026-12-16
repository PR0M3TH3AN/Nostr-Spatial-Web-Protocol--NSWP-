/**
 * Wearing a model of one's own, made on a page (the Forge, docs/backlog/forge-makes-items-and-looks.md): the model
 * checked and hashed (`makeLook`), saved in public where the visitor keeps their files (`signer.saveFile`), then a
 * look naming it signed at their press (`signer.look`). The signer builds the note, shows it in words, signs and
 * publishes it; what comes back is checked to be exactly the look asked for.
 *
 * Presses: one to save the model, one for its picture where there is one, and one to sign. BitLogin's `look` with
 * the model's bytes saves and signs at one press (its PR 234); it is used here once it is live at bitlogin.network,
 * where today a look carrying bytes gets no answer at all.
 */
import { lookAskPartsOf, makeLook, type LookAskModel, type LookAskParts, type LookRefusal, type MakeLookOptions, type MakeLookRefusal, type NostrEvent } from "@nswp/core";
import { ownLookNote } from "./look-models.js";
import type { WorldSigner } from "./signer.js";

/** Why a look wasn't worn: the model's own (`makeLook`), the signer's (`LookRefusal`), or one of these. */
export type PublishLookRefusal = MakeLookRefusal | LookRefusal | "signed-out" | "no";

export interface PublishLookOptions extends MakeLookOptions {
  /**
   * The look's parts: its colours and shape, drawn wherever the model isn't. Left out, the visitor's current ones
   * (`current`), so a new model never resets them.
   */
  parts?: LookAskParts;
  /** Their current look note. Left out, the one their arrival named (`ownLookNote`). */
  current?: () => Promise<NostrEvent | null>;
}

/**
 * A look worn, or why not. Where a later step failed, `saved` says which files were already saved, and where: they
 * stay in the visitor's files, for a page to show or offer to delete.
 */
export type PublishedLook = { ok: true; event: NostrEvent } | { ok: false; why: PublishLookRefusal; words: string; saved?: { model?: string; thumb?: string } };

const SAID: Record<LookRefusal | "no", string> = {
  guest: "A guest's look stays on this device. Secure your account to wear a model of your own.",
  parts: "One of the look's parts isn't on its list, so nothing was signed.",
  model: "Your sign-in address didn't take where the model was saved, so nothing was signed.",
  slow: "Too many looks were asked for at once. Try again in a minute.",
  files: "Your sign-in address didn't take the model's file, so nothing was signed.",
  host: "Your file server didn't keep the model, so nothing was signed.",
  no: "Nothing was signed.",
};

/**
 * Make a model into the visitor's look: checked, saved and signed, each at their own press. Call it from a press.
 * Files saved before a later no stay in their files, where they can delete them.
 */
export async function publishLook(signer: Pick<WorldSigner, "state" | "pubkey" | "guest" | "saveFile" | "look">, bytes: Uint8Array, o: PublishLookOptions = {}): Promise<PublishedLook> {
  const made = makeLook(bytes, o);
  if (!made.ok) return made;
  if (signer.state !== "unlocked" || !signer.pubkey) return { ok: false, why: "signed-out", words: "Sign in to wear a model of your own." };
  if (signer.guest === true) return { ok: false, why: "guest", words: SAID.guest };
  // Their colours and shape as they are: only from a note of their own key, only what is on a list.
  let parts = o.parts;
  if (!parts) {
    const note = await (o.current ?? (() => ownLookNote()))().catch(() => null);
    parts = note && note.pubkey === signer.pubkey ? lookAskPartsOf(note) : {};
  }
  const save = async (file: { bytes: Uint8Array; sha256: string; type: string }, ext: string): Promise<string | Extract<PublishedLook, { ok: false }>> => {
    const saved = await signer.saveFile({ name: `look-${file.sha256.slice(0, 8)}.${ext}`, type: file.type, bytes: file.bytes, private: false });
    if (!saved) return { ok: false, why: "no", words: SAID.no };
    // `saveFile` passes an address on only where it names exactly these bytes.
    return saved.url ?? { ok: false, why: "host", words: SAID.host };
  };
  const modelUrl = await save(made.model, made.model.format);
  if (typeof modelUrl !== "string") return modelUrl;
  let thumb: LookAskModel["thumb"];
  if (made.thumb) {
    const at = await save(made.thumb, made.thumb.type.slice("image/".length).replace("jpeg", "jpg"));
    if (typeof at !== "string") return { ...at, saved: { model: modelUrl } };
    thumb = { url: at, sha256: made.thumb.sha256 };
  }
  const model: LookAskModel = { url: modelUrl, format: made.model.format, sha256: made.model.sha256, ...(made.height !== undefined ? { height: made.height } : {}), ...(thumb ? { thumb } : {}) };
  const got = await signer.look(parts, model);
  if ("event" in got) return { ok: true, event: got.event };
  const why = got.refused ?? "no";
  return { ok: false, why, words: SAID[why], saved: { model: modelUrl, ...(thumb ? { thumb: thumb.url } : {}) } };
}
