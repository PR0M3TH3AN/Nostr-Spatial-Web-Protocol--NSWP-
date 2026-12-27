// "Send to an agent": a comment of the Forge in the form every world uses (protocol/19-spatial-comments.md), handed to the kit's
// sender. It only lays the comment ready in BitAgents; the words go to an agent by a press there.
import type { SpatialComment } from "@nswp/core";
import { sendCommentToAgents, type CommentSent, type CommentToSend } from "nswp-sdk/comments";
import { worldSigner } from "nswp-sdk/three";
import { DRAWING_ONLY, inks, type Comment } from "./comments.js";
import { brushName } from "./delete-chosen.js";
import type { Forge } from "./forge.js";

/** Where it was made. `id`: the world's own, if it was ever saved. */
export interface About { name: string; id: string | null }

export const drawn = (c: Pick<Comment, "marks">) => c.marks.some((m) => m.pointsMm.length > 1);

export function spatialComment(c: Comment, about: About, site: string): SpatialComment {
  const { positionMm, xyzw, projection, scale, xr } = c.view, [x, y, z, w] = xyzw, id = about.id ?? c.world;
  return {
    type: "spatial-comment", version: 1, id: c.id, created: Math.floor(c.created / 1000), site,
    // The version it was made on, which need not be the one that is open.
    world: { name: about.name, ...(id ? { id } : {}), revision: c.root },
    frame: "recipe-mm-y-up",
    anchorMm: [...c.marks[0].pointsMm[0]],
    view: { positionMm: [...positionMm], xyzw: [x, y, z, w], projection: [...projection], scale, xr },
    marks: c.marks.map(({ mode, pointsMm }) => ({ mode, pointsMm: pointsMm.map((p) => [...p] as typeof p) })),
    color: "#" + inks[c.ink].toString(16).padStart(6, "0"),
    weight: c.weight === 2 ? 2 : 1,
    // Lines may speak for themselves. A spot alone goes with the words it has in the list.
    text: c.text === DRAWING_ONLY && drawn(c) ? "" : c.text,
    ...(c.object ? { object: { ...c.object } } : {}),
  };
}

/** What the Forge knows was pointed at: a sign, or a built piece by its place in this version. The ground and plants have no name. */
export function pointedAt(f: Forge): Comment["object"] {
  const sign = f.displays?.hit, hover = f.blockout?.hover;
  if (sign) return { name: "sign", id: sign };
  const piece = hover && !hover.light ? f.blockout.state.blocks[hover.index] : undefined;
  return piece && { name: brushName(piece), id: "studio.blocks[" + hover!.index + "]" };
}

type Way = (o: CommentToSend) => Promise<CommentSent>;
/** What became of each comment that was sent from this page. The sender's sentence is kept as it is. */
export class Sends {
  private readonly told = new Map<string, { ok: boolean; said: string; busy?: true }>();
  /** Set by the panel: the kit's own asking for messages, once, inside VR where that is offered. */
  ask?: CommentToSend["ask"];
  constructor(
    private readonly changed: (said?: string) => void,
    private readonly way: Way = sendCommentToAgents,
    private readonly signer: () => CommentToSend["signer"] = worldSigner,
  ) {}
  said(c?: Comment) { return (c && this.told.get(c.id)?.said) ?? ""; }
  busy(c?: Comment) { return !!c && !!this.told.get(c.id)?.busy; }
  /** It is in BitAgents: another press would only lay the same one there again. */
  done(c?: Comment) { return !!c && !!this.told.get(c.id)?.ok; }
  async send(c: Comment, about: About, site = location.origin): Promise<void> {
    if (this.busy(c)) return;
    const tell = (sent: CommentSent) => {
      this.told.set(c.id, { ok: sent.ok, said: sent.said });
      this.changed(sent.said);
    };
    this.told.set(c.id, { ok: false, said: "Sending…", busy: true });
    // Called at once, in the press itself: a window for the sign-in address opens only from there.
    const going = this.way({ signer: this.signer(), comment: spatialComment(c, about, site), ...(this.ask ? { ask: this.ask } : {}), later: tell });
    this.changed();
    try {
      tell(await going);
    } catch {
      tell({ ok: false, said: "This didn't go. Try again in a moment." });
    }
  }
}
