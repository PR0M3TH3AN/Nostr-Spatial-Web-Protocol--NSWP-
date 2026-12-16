/**
 * Publishing an item made on a page (the Forge, docs/backlog/forge-makes-items-and-looks.md): `makeItem`'s
 * description and files, put to the visitor's signer (`signer.item`), which saves the files where they keep theirs,
 * signs the note naming them and publishes it, all at one press. What comes back is checked to be exactly that item.
 *
 * Where saving worked and signing didn't, the files stay in the person's own files, where they can delete them; a
 * note is never signed that names a file nobody saved.
 */
import { ITEM_ASK_PICTURES, type ItemFile, type ItemRefusal, type MadeItem, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "./signer.js";

/** Why an item wasn't published: the signer's (`ItemRefusal`), or one of these. */
export type PublishItemRefusal = ItemRefusal | "thumb" | "signed-out" | "unanswered" | "no";

export type PublishedItem =
  | { ok: true; event: NostrEvent; files: { model: ItemFile; thumb?: ItemFile; script?: ItemFile } }
  | { ok: false; why: PublishItemRefusal; words: string };

const SAID: Record<PublishItemRefusal, string> = {
  guest: "A guest can't publish an item. Secure your account first.",
  item: "Your sign-in address can't publish this item as it is (a sale, or something it doesn't know yet). Nothing was signed.",
  // Until BitLogin says "too-large" on its own (its next release), "files" is the wrong kind of file, or too large.
  files: "Your sign-in address didn't take one of its files (the wrong kind, or too large), so nothing was signed.",
  host: "Your file server didn't keep its files, so nothing was signed.",
  slow: "Too many items were asked for at once. Try again in a minute.",
  thumb: "Its picture must be a PNG or WebP to be published from here.",
  "signed-out": "Sign in to publish an item.",
  unanswered: "Your sign-in address didn't answer. It may not publish items yet. Nothing was saved or signed.",
  no: "Nothing was signed. Anything already saved stays in your files.",
};

/** Publish a made item through the visitor's signer, at their one press. Call it from a press. */
export async function publishItem(signer: Pick<WorldSigner, "state" | "pubkey" | "guest" | "item">, made: Extract<MadeItem, { ok: true }>): Promise<PublishedItem> {
  const no = (why: PublishItemRefusal): PublishedItem => ({ ok: false, why, words: SAID[why] });
  if (signer.state !== "unlocked" || !signer.pubkey) return no("signed-out");
  if (signer.guest === true) return no("guest");
  if (made.files.thumb && !(ITEM_ASK_PICTURES as readonly string[]).includes(made.files.thumb.type)) return no("thumb");
  const got = await signer.item(made);
  if ("event" in got) return { ok: true, event: got.event, files: got.files };
  if (got.unanswered) return no("unanswered");
  return no(got.refused ?? "no");
}
