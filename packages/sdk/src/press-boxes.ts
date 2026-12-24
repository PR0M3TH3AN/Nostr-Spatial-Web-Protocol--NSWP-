/**
 * What each of the kit's menus says of itself, for pointing at it in a headset (menu-aim.ts): the plane it is painted
 * on and where on it the pressable things are.
 */
import type * as THREE from "three";

/** A thing that can be pressed, in its board's own units from the board's top left. */
export interface PressBox {
  /** What the board's own `pick` says for it. */
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** It leaves, deletes, pays or the like: only a press on the thing itself is one, never a press beside it. */
  careful?: boolean;
  /** It is there, and does nothing now: a press on it isn't given to the one beside it. */
  off?: boolean;
}

/** One flat thing with buttons on it: a menu's sheet, its bar, a keyboard, a card. */
export interface PressBoard {
  /** The plane it is painted on, in its own x and y. */
  surface: THREE.Mesh;
  width: number;
  height: number;
  boxes: PressBox[];
  /** Where it takes a ray, where that isn't all of it. */
  areas?: readonly { x: number; y: number; w: number; h: number }[];
  /** A menu, a keyboard or a card that is up to be used: the way to it shows. False for what only hangs or lies there. */
  menu: boolean;
  /** The hand that wears it: the way to it is never shown from that one. */
  worn?: "left" | "right";
}

/**
 * The kit's own rows a press just beside them may set off: each only opens, shows or changes something here, for the
 * visitor alone, that the same press or the one beside it puts back. What is filled in: "#" a number, "&" a key's hex, "*"
 * anything; as narrow as it can be, so no row of a world's own is taken for one.
 */
const PRESS_BESIDE = `
  achievements-* bag-again bag-look bag-more bag-nohold bag-taking door-back door-detail:# files-# files-back files-refresh wallet-back
  wallet-copy-invoice wallet-refresh figure following-& following-again following-more messages-& messages-look messages-requests
  scores-*-& scores-look-* scores-others-* sessions-* sessions-again person-& room-chat log-copy log-read refresh-later
  desk-casual desk-intense how-casual how-intense fov fps jump turn turn-mode vr-performance look-* look-motion look-own look-size
  look-speed look-wrist move-fade move-hand move-mode move-narrow move-style item-swap-hands item-thumbs seat-sit seat-stand
  your-look-*-* your-look-*-emoji-# your-look-*-type your-look-back your-look-done your-look-finish-* your-look-part-*
  your-look-part-hat your-look-top-* panel-hide panel-library panel-note
  sound-all sound-delay sound-echo sound-effects sound-hear sound-hum sound-music sound-nudge sound-piece sound-shared sound-voices
  sound-words song-* juke-back juke-bar juke-forward juke-next juke-play juke-previous juke-repeat juke-shuffle
  wavlake-after wavlake-all wavlake-back wavlake-next wavlake-playing wavlake-release-# wavlake-search wavlake-track-#`;
/**
 * And those only a press on the row itself sets off, whatever they say: they pay, sign, send, allow, hand something over,
 * let others see or hear, take away, block, change who one is, or go somewhere. Read first: a row that fits both is one.
 */
const PRESS_EXACT = `
  bitlogin-asks-* bitlogin-asks-yes bitlogin-asks-no bitlogin-own-page vr-way *-tip *-tip-* gate-buy gate-buy-* bag-buy your-look-hat-buy
  wallet-receive wallet-send wallet-take following-let following-key following-toggle following-write person-follow person-write
  messages-let messages-setup scores-post-* achievements-show feed *-ask-* camera-picture camera-selfie camera-clip camera-save
  room-mic room-screen room-invite room-join sound-share juke-add juke-place juke-remove wavlake-whole panel-file
  person-block person-mute person-mute-items person-music person-simple person-watch unblock-* guests-allow-* guests-block-* guests-copied
  bag-items bag-items-on bag-shows-bought bag-files-makers files-own-hosts people-models people-pictures room-chat-show room-arrive-unseen
  bag-*-* bag-kept-*-* bag-try-* bag-offer-*-* bag-tint-* bag-add bag-away bag-hold bag-keep bag-off bag-remove bag-take bag-wear
  your-look-hat-* your-look-hat-offered-* your-look-hat-none your-look-keep look-reset log-clear log-on item-use item-second
  identity signer sign-in-* sign-in-other sessions-sign-in keep-guest switch-account other-save-* world-sign-in world-sign-out world-secure
  account agents files library wallet fresh refresh-world fullscreen home main vr door-travel hall-see-* hall-check-* brought-terminal
  offer-*-show offer-*-not-now lent:*`;
/** The two lists, for the test that every row of the kit is in one of them. */
export const pressRows = () => ({ beside: PRESS_BESIDE.trim().split(/\s+/), exact: PRESS_EXACT.trim().split(/\s+/) });
const pressFits = (ids: readonly string[], filled: boolean) => {
  const some = ids.filter((id) => /[#&*]/.test(id) === filled).map((id) => id.replace(/[#&*]/g, (c) => (c === "#" ? "\\d+" : c === "&" ? "[0-9a-f]{8,}" : ".+")));
  return new RegExp(`^(?:${some.join("|")})$`);
};
const pressListsNow = () => {
  const { beside, exact } = pressRows();
  return { exact: [pressFits(exact, false), pressFits(exact, true)], beside: [pressFits(beside, false), pressFits(beside, true)] } as const;
};
let pressLists: ReturnType<typeof pressListsNow> | null = null;
/** Whether a row of the kit's takes only a press on itself, by its id; null for a row the kit doesn't know. */
function exactById(id: string): boolean | null {
  const L = (pressLists ??= pressListsNow());
  // One named whole first, then what is filled in; the exact ones ahead of the others in each.
  for (const n of [0, 1] as const) {
    if (L.exact[n].test(id)) return true;
    if (L.beside[n].test(id)) return false;
  }
  return null;
}

/**
 * Words that say a row of a world's own is one nobody should press by a near miss: how it begins, or a price in it. It is
 * a guess, in English: a world says `careful` of its own rows.
 */
const CAREFUL_WORDS = /^\W*(leave|exit|quit|travel|go to|go home|delete|remove|erase|clear|discard|empty|reset|forget|block|unblock|sign out|log out|pay|buy|send|withdraw|allow|approve|accept|agree|confirm|yes|stop|end|cancel|unpublish|publish)\b|\d\s*sats?\b/i;
/**
 * Whether only a press on the row itself is one. What the row says of itself (`UiAction.careful`) comes first, then its
 * warning tone, then which row of the kit's it is, never by its words: those are translated, and begin with people's
 * names. A row the kit doesn't know goes by its words.
 */
export function carefulRow(item: { id?: string; label: string; short?: string; tone?: string; careful?: boolean } | null | undefined): boolean {
  if (!item) return false;
  if (item.careful !== undefined) return item.careful;
  if (item.tone === "warn") return true;
  return (item.id ? exactById(item.id) : null) ?? (CAREFUL_WORDS.test(item.label) || CAREFUL_WORDS.test(item.short ?? ""));
}
