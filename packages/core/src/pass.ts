/**
 * Passes (protocol/10-identity.md): how a visitor is known by name in a world
 * that never holds their key.
 *
 * The visitor's own client makes a throwaway session key for one trip and
 * signs a pass with their identity key: "at this site, until this time, this
 * session key speaks for me". The world is handed the pass and the session
 * key. Anyone who checks the pass knows which identity is behind the session
 * key, and the identity key itself never leaves the client.
 */
import { cleanLine } from "./chat.js";
import { getTags, isHex64, nowSeconds, verifyEvent, type EventTemplate } from "./event.js";
import { Collector, type Result } from "./result.js";
import { ROOM_PASS_KIND } from "./room.js";

export const PASS_LIMITS = {
  defaultTtlSec: 4 * 3600,
  maxTtlSec: 12 * 3600,
  /** How far a reader's clock and a signer's may disagree. */
  skewSec: 120,
  nameChars: 48,
  /** The longest address a picture may have. */
  pictureChars: 300,
  /** The most a pass says about its holder, in their own words. */
  aboutChars: 280,
  /** A pass as JSON, as it travels between the members of a room. */
  chars: 4000,
} as const;

/**
 * A name as it may be shown: one line, no control or formatting characters,
 * no doubled spaces, at most 48 characters. Returns "" when nothing is left.
 */
export function cleanName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    // Control characters, and the invisible ones that reorder or hide text.
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...cleaned].slice(0, PASS_LIMITS.nameChars).join("").trim();
}

/**
 * Where a picture is, as it may be fetched: an `https` address with no
 * credentials in it, at most 300 characters. Returns "" for anything else.
 * A picture is fetched from wherever its owner keeps it, so whoever shows one
 * tells that place their address: a reader shows pictures only to someone
 * who hasn't said not to (protocol/10-identity.md, "Pictures").
 */
export function cleanPicture(url: unknown): string {
  if (typeof url !== "string" || url.length > PASS_LIMITS.pictureChars) return "";
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return "";
    return u.href.length <= PASS_LIMITS.pictureChars ? u.href : "";
  } catch {
    return "";
  }
}

/**
 * A few words someone wrote about themselves, as they may be shown: one line
 * of plain text, nothing invisible that reorders or hides it, at most 280
 * characters. Returns "" when nothing is left. It is their own say about
 * themselves and nothing more: a reader shows it as theirs, never as a fact.
 */
export const cleanAbout = (about: unknown): string => cleanLine(about, PASS_LIMITS.aboutChars);

/** A seed that is a public key is a claim to that key. Only a pass makes the claim good. */
export function claimsKey(seed: string): boolean {
  return /^[0-9a-f]{64}$/i.test(seed);
}

export interface RoomPassInput {
  /** The session public key the pass speaks for. */
  session: string;
  /** The world's address, or its origin. The pass is good at that origin and nowhere else. */
  origin: string;
  /** The name to be known by. Cleaned; left out when nothing is left. */
  name?: string;
  /** Where their picture is: the one in their Nostr profile. Left out unless it is an https address. */
  picture?: string;
  /** Where their banner is: the one in their Nostr profile. By the rules of `picture`. */
  banner?: string;
  /** A few words about themselves, from their Nostr profile. Cleaned and cut short; left out when nothing is left. */
  about?: string;
  createdAt?: number;
  ttlSec?: number;
}

/** A pass, ready for the identity key to sign. */
export function buildRoomPass(input: RoomPassInput): EventTemplate {
  const created = input.createdAt ?? nowSeconds();
  const ttl = Math.max(60, Math.min(input.ttlSec ?? PASS_LIMITS.defaultTtlSec, PASS_LIMITS.maxTtlSec));
  const tags: string[][] = [
    ["nswp:session", input.session],
    ["nswp:origin", new URL(input.origin).origin],
    ["expiration", String(created + ttl)],
  ];
  const name = input.name ? cleanName(input.name) : "";
  if (name) tags.push(["name", name]);
  const picture = cleanPicture(input.picture);
  if (picture) tags.push(["picture", picture]);
  const banner = cleanPicture(input.banner);
  if (banner) tags.push(["banner", banner]);
  const about = cleanAbout(input.about);
  if (about) tags.push(["about", about]);
  return { kind: ROOM_PASS_KIND, created_at: created, tags, content: "" };
}

export interface VerifyPassOptions {
  /** The origin of the world doing the checking. */
  origin: string;
  /** The session key the pass must speak for: the key the member is using. */
  session?: string;
  now?: number;
  /**
   * The device grant that came with the pass (kind 27305, "A device's own key"), where one did: then the pass is
   * believed as the identity's that signed the grant, made by its device key, or not at all.
   */
  device?: unknown;
  /**
   * The identity's devices signed out (`parseDevicesOut`, kind 37312): each device key, with the time before which its
   * grants are refused. Read from that identity's own list; left out where none was had.
   */
  devicesOut?: ReadonlyMap<string, number>;
}

export interface VerifiedPass {
  /** The identity behind the session key. */
  pubkey: string;
  session: string;
  /** The name they chose to be known by, cleaned, or "" for none. */
  name: string;
  /** Where their picture is, or "" for none. It is theirs because their own key signed it; what is there is not checked. */
  picture: string;
  /** Where their banner is, or "" for none: by the rules of `picture`, and shown on the Docent's chest. */
  banner: string;
  /** What they wrote about themselves, cleaned, or "" for none. Their own words, not a fact. */
  about: string;
  expiresAt: number;
  id: string;
  /**
   * The pass is a guest account's (`["nswp:guest", "1"]`, protocol/10-identity.md, "A guest"): a key its sign-in
   * address made for a visitor nobody was signed in as, not yet secured. The same key in every world of its family.
   */
  guest: boolean;
  /**
   * The device key that made the pass, where a device grant came with it (`VerifyPassOptions.device`): the headset's
   * own key, which speaks for `pubkey` because the identity's grant says so. "" for a pass the identity signed itself.
   */
  device: string;
}

/** Check a pass. Nothing about it is believed until this says so. */
export function verifyRoomPass(event: unknown, opts: VerifyPassOptions): Result<VerifiedPass> {
  const c = new Collector();
  if (!verifyEvent(event)) {
    c.error("bad_signature", "", "The pass is not a validly signed Nostr event.");
    return c.result(null as never);
  }
  const now = opts.now ?? nowSeconds();
  if (event.kind !== ROOM_PASS_KIND) c.error("wrong_kind", "kind", `Expected kind ${ROOM_PASS_KIND}.`);
  const one = (name: string) => {
    const t = getTags(event, name);
    if (t.length !== 1 || !t[0]![1]) {
      c.error(t.length > 1 ? "duplicate_tag" : "missing_tag", `tags.${name}`, `Exactly one "${name}" tag is required.`);
      return undefined;
    }
    return t[0]![1];
  };
  const session = one("nswp:session");
  const origin = one("nswp:origin");
  const exp = one("expiration");
  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(opts.origin).origin;
  } catch {
    c.error("invalid_option", "origin", "opts.origin is not a URL.");
    return c.result(null as never);
  }
  if (session !== undefined) {
    if (!isHex64(session)) c.error("invalid_session", "tags.nswp:session", "The session key must be 64 lowercase hex characters.");
    else if (session === event.pubkey) c.error("invalid_session", "tags.nswp:session", "A pass can't name the identity key as its own session key.");
    else if (opts.session !== undefined && session !== opts.session) c.error("session_mismatch", "tags.nswp:session", "The pass speaks for a different session key.");
  }
  if (origin !== undefined && origin !== expectedOrigin) c.error("origin_mismatch", "tags.nswp:origin", "The pass was made for a different site.");
  const expiresAt = exp !== undefined ? Number(exp) : NaN;
  if (exp !== undefined) {
    if (!/^\d+$/.test(exp) || !Number.isSafeInteger(expiresAt)) c.error("invalid_expiration", "tags.expiration", "expiration must be an integer timestamp.");
    else {
      if (expiresAt <= now) c.error("pass_expired", "tags.expiration", "The pass has expired.");
      if (expiresAt - event.created_at > PASS_LIMITS.maxTtlSec) c.error("ttl_too_long", "tags.expiration", `A pass may live at most ${PASS_LIMITS.maxTtlSec / 3600} hours.`);
    }
  }
  if (event.created_at > now + PASS_LIMITS.skewSec) c.error("created_in_future", "created_at", "The pass is dated in the future.");
  const names = getTags(event, "name");
  if (names.length > 1) c.warn("duplicate_tag", "tags.name", "Only the first name is used.");
  const raw = names[0]?.[1] ?? "";
  const name = cleanName(raw);
  if (raw !== name) c.warn("name_cleaned", "tags.name", "The name was tidied before being shown.");
  const shown = getTags(event, "picture")[0]?.[1] ?? "";
  const picture = cleanPicture(shown);
  if (shown && !picture) c.warn("picture_ignored", "tags.picture", "The picture's address isn't one that can be fetched, so none is shown.");
  const hung = getTags(event, "banner")[0]?.[1] ?? "";
  const banner = cleanPicture(hung);
  if (hung && !banner) c.warn("banner_ignored", "tags.banner", "The banner's address isn't one that can be fetched, so none is shown.");
  const told = getTags(event, "about")[0]?.[1] ?? "";
  const about = cleanAbout(told);
  if (told !== about) c.warn("about_cleaned", "tags.about", "What they wrote about themselves was tidied or cut short before being shown.");
  // Made by a device key: believed as the identity's that granted it, and only as theirs.
  let pubkey = event.pubkey;
  let device = "";
  let until = expiresAt;
  if (opts.device !== undefined) {
    const granted = checkDeviceGrant(opts.device, { origin: expectedOrigin, now, maker: event.pubkey, devicesOut: opts.devicesOut }, c);
    if (granted) {
      pubkey = granted.identity;
      device = event.pubkey;
      // A pass never outlives the grant behind it.
      until = Math.min(expiresAt, granted.until);
      if (session === granted.identity) c.error("invalid_session", "tags.nswp:session", "A pass can't name the identity key as its own session key.");
    }
  }
  return c.result({ pubkey, session: session ?? "", name, picture, banner, about, expiresAt: until, id: event.id, guest: getTags(event, "nswp:guest")[0]?.[1] === "1", device });
}

// ---------------------------------------------------------------------------------------------- device keys

/** A device grant (protocol/10-identity.md, "A device's own key"): the identity says a device key may make passes. */
export const DEVICE_GRANT_KIND = 27305;
/** The identity's list of devices signed out: replaceable, under the `d` below. */
export const DEVICES_OUT_KIND = 37312;
export const DEVICES_OUT_D = "nswp-devices-out";
export const DEVICE_LIMITS = {
  /** The longest a grant may last: as BitLogin's own grants. */
  maxTtlSec: 30 * 86400,
  /** What a device is called, as the phone showed it. */
  labelChars: 64,
  /** The most devices one list of devices signed out names; more are passed over. */
  listed: 200,
  /** A grant as JSON, as it travels between the members of a room (`device:`, NSWP-06). */
  chars: 2000,
} as const;

/** A site's origin, or a family as `https://*.domain`: where a device grant lets passes be made. */
const FAMILY = /^https:\/\/\*\.([a-z0-9-]+(\.[a-z0-9-]+)+)$/;

/** Whether a grant's `nswp:origin` covers a reader's origin: the very origin, or a family it is in. */
export function deviceOriginCovers(granted: string, reader: string): boolean {
  if (granted === reader) return true;
  const family = FAMILY.exec(granted)?.[1];
  if (!family) return false;
  try {
    const u = new URL(reader);
    return u.protocol === "https:" && (u.hostname === family || u.hostname.endsWith(`.${family}`));
  } catch {
    return false;
  }
}

export interface DeviceGrantInput {
  /** The device's public key: the headset's own, never the identity key. */
  device: string;
  /** The site's address (its origin is used), or a family as `https://*.domain`. */
  origin: string;
  /** What the device is called, as the phone shows it. Cleaned; left out when nothing is left. */
  label?: string;
  createdAt?: number;
  ttlSec?: number;
}

/** A device grant, ready for the identity key to sign (on the person's phone). */
export function buildDeviceGrant(input: DeviceGrantInput): EventTemplate {
  const created = input.createdAt ?? nowSeconds();
  const ttl = Math.max(60, Math.min(input.ttlSec ?? DEVICE_LIMITS.maxTtlSec, DEVICE_LIMITS.maxTtlSec));
  const origin = FAMILY.test(input.origin) ? input.origin : new URL(input.origin).origin;
  const tags: string[][] = [
    ["nswp:device", input.device],
    ["nswp:origin", origin],
    ["expiration", String(created + ttl)],
  ];
  const label = input.label ? [...cleanName(input.label)].slice(0, DEVICE_LIMITS.labelChars).join("").trim() : "";
  if (label) tags.push(["nswp:label", label]);
  return { kind: DEVICE_GRANT_KIND, created_at: created, tags, content: "" };
}

/**
 * Check a device grant for a pass made by `maker`, at `origin`. Says who the identity is, and when the grant runs
 * out, when it holds, and adds its errors to `c` when it doesn't.
 */
function checkDeviceGrant(grant: unknown, at: { origin: string; now: number; maker: string; devicesOut?: ReadonlyMap<string, number> | undefined }, c: Collector): { identity: string; until: number } | null {
  if (!verifyEvent(grant)) {
    c.error("bad_device_grant", "device", "The device grant is not a validly signed Nostr event.");
    return null;
  }
  if (grant.kind !== DEVICE_GRANT_KIND) {
    c.error("bad_device_grant", "device.kind", `A device grant is kind ${DEVICE_GRANT_KIND}.`);
    return null;
  }
  const one = (name: string) => {
    const t = getTags(grant, name);
    return t.length === 1 && t[0]![1] ? t[0]![1] : undefined;
  };
  const device = one("nswp:device");
  const origin = one("nswp:origin");
  const exp = one("expiration");
  if (device === undefined || origin === undefined || exp === undefined || !/^\d+$/.test(exp)) {
    c.error("bad_device_grant", "device.tags", "A device grant has exactly one nswp:device, nswp:origin and expiration.");
    return null;
  }
  let ok = true;
  const fail = (code: string, path: string, words: string) => {
    c.error(code, path, words);
    ok = false;
  };
  if (!isHex64(device) || device === grant.pubkey) fail("bad_device_grant", "device.tags.nswp:device", "The device key must be 64 lowercase hex characters, and not the identity key.");
  else if (device !== at.maker) fail("device_mismatch", "device.tags.nswp:device", "The pass was made by a key the grant doesn't name.");
  if (!deviceOriginCovers(origin, at.origin)) fail("device_origin_mismatch", "device.tags.nswp:origin", "The device grant is for another site.");
  const expiresAt = Number(exp);
  if (expiresAt <= at.now) fail("device_grant_expired", "device.tags.expiration", "The device grant has expired.");
  if (expiresAt - grant.created_at > DEVICE_LIMITS.maxTtlSec) fail("device_ttl_too_long", "device.tags.expiration", `A device grant may last at most ${DEVICE_LIMITS.maxTtlSec / 86400} days.`);
  if (grant.created_at > at.now + PASS_LIMITS.skewSec) fail("device_grant_in_future", "device.created_at", "The device grant is dated in the future.");
  const before = at.devicesOut?.get(device);
  if (before !== undefined && grant.created_at < before) fail("device_signed_out", "device", "The identity has signed this device out.");
  return ok ? { identity: grant.pubkey, until: expiresAt } : null;
}

export interface DevicesOutInput {
  /** Each device signed out, with the time before which its grants are refused (now, for one signed out now). */
  devices: { device: string; before: number }[];
  createdAt?: number;
}

/** The identity's list of devices signed out, ready for the identity key to sign. It replaces the one before. */
export function buildDevicesOut(input: DevicesOutInput): EventTemplate {
  return { kind: DEVICES_OUT_KIND, created_at: input.createdAt ?? nowSeconds(), tags: [["d", DEVICES_OUT_D], ...input.devices.map((d) => ["nswp:device", d.device, String(d.before)])], content: "" };
}

/**
 * Read an identity's list of devices signed out: each device key, with the time before which its grants are refused.
 * Only the identity's own list counts; an entry that can't be read is passed over, with a warning.
 */
export function parseDevicesOut(event: unknown, identity: string): Result<Map<string, number>> {
  const c = new Collector();
  const out = new Map<string, number>();
  if (!verifyEvent(event)) {
    c.error("bad_signature", "", "The list is not a validly signed Nostr event.");
    return c.result(out);
  }
  if (event.kind !== DEVICES_OUT_KIND) c.error("wrong_kind", "kind", `Expected kind ${DEVICES_OUT_KIND}.`);
  if (event.pubkey !== identity) c.error("not_theirs", "pubkey", "Only the identity's own list says which of its devices are signed out.");
  const d = getTags(event, "d");
  if (d.length !== 1 || d[0]![1] !== DEVICES_OUT_D) c.error("wrong_d", "tags.d", `Expected one d tag, "${DEVICES_OUT_D}".`);
  let bad = false;
  let over = false;
  for (const t of getTags(event, "nswp:device")) {
    const [, key, before] = t;
    if (!key || !isHex64(key) || !before || !/^\d+$/.test(before) || !Number.isSafeInteger(Number(before))) {
      bad = true;
      continue;
    }
    if (!out.has(key) && out.size >= DEVICE_LIMITS.listed) {
      over = true;
      continue;
    }
    out.set(key, Math.max(out.get(key) ?? 0, Number(before)));
  }
  if (bad) c.warn("entry_ignored", "tags.nswp:device", "An entry that isn't a device key and a time was passed over.");
  if (over) c.warn("too_many", "tags.nswp:device", `Only the first ${DEVICE_LIMITS.listed} devices are read.`);
  return c.result(out);
}
