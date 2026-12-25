/**
 * Generates vectors/*.json.
 *
 * Every vector carries a hand-written expectation. The generator runs the
 * reference implementation (@nswp/core) against each one and refuses to write
 * anything if the two disagree, so the vectors and the library can't drift.
 *
 *   npm run vectors          write vectors/
 *   npm run vectors:check    fail if vectors/ is stale or core disagrees
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { platformRateFor, readPlatforms, readShares, splitPrice, type PlatformRate, type Share } from "../packages/core/src/shares.js";
import { cleanStock, stocks } from "../packages/core/src/stock.js";
import { readReceipt, type ReceiptIssuer } from "../packages/core/src/receipt.js";
import { cancelledAnswer, cancelledMark, readCancelled, type CancelledRead } from "../packages/core/src/cancelled.js";
import { proofMessage, readProof, signProof, type ProofCheck } from "../packages/core/src/proof.js";
import { chargeOn, leastSalePrice, readPlatformTerms, readServiceCharge, saleFromTerms, saleWords, thingForSaleTags, type ItemSale } from "../packages/core/src/selling-terms.js";
import { LEAST_PRICE_SATS, readListing, readThingForSale, termWords } from "../packages/core/src/listing.js";
import { changeOwnerList, listD, OWNER_LIST_LIMITS, ownerListTemplate, readOwnerList, resolveOwnerList, worldSubject, type ListScope, type OwnerListChange } from "../packages/core/src/owner-lists.js";
import { createHash } from "node:crypto";
import { buildSize, parseSize, SIZE_LIMITS } from "../packages/core/src/size.js";
import { buildHands, parseHands } from "../packages/core/src/hands.js";
import { readVrConfirm, VR_CONFIRM } from "../packages/core/src/vr-way.js";
import { cleanUi, UI_SKIN, UI_TYPE_STACKS, uiHudNow, uiLookOf, uiProblems } from "../packages/core/src/ui-skin.js";
import { decodeSettings as decodeTravel, encodeSettings as encodeTravel } from "../packages/core/src/settings.js";
import { cleanMenuSettings, cleanMenuWorld, LEAVE_MS, MENU_CARD_PICTURE, MENU_FILE_KINDS, MENU_TURNING_HZ, MENU_KEYS, MENU_MAKING_MS, MENU_SAVE_MS, MENU_SAVE_TYPES, MENU_SHOW_KEEP_MS, MENU_SIGN_IN, MENU_LIMITS, MENU_REPORTED, MENU_VERSION, MENU_VISITOR_TABS, MENU_WAIT_MS, MENU_WORLD_TABS, menuBytes, menuVersionOf, readMenuWordDown, readMenuWordUp, reportedSettings, type MenuReadOptions } from "../packages/core/src/menu.js";
import { accessFor } from "../packages/core/src/manifest.js";
import { COMMENT_LIMITS, COMMENT_REFUSALS, COMMENTS_ADDRESS, COMMENTS_LABEL, COMMENTS_PHRASE, commentKept, commentRefused, commentsFilter, commentWrapTags, commentWord, joinCommentParts, readCommentAnswer, readCommentWord, readSpatialComment, type SpatialComment } from "../packages/core/src/spatial-comment.js";
import { cleanItemLists, itemAllowed, ITEM_REFUSED_WORDS, ITEMS_LISTED_MOST, itemsWords } from "../packages/core/src/item-lists.js";
import { checkItemPicture, ITEM_PICTURE_SIDE, ITEM_THUMB_MOST, itemPictureAddresses } from "../packages/core/src/item-picture.js";
import { LOOK_BUDGET, LOOK_HEIGHT, lookHeight, readLookModel } from "../packages/core/src/look-model.js";
import {
  buildAvatarEvent,
  docentScreens,
  LOOK_EYES,
  LOOK_CHESTS,
  buildEntryAssertion,
  buildListEvent,
  buildRoomPass,
  buildDeviceGrant,
  buildDevicesOut,
  parseDevicesOut,
  buildWorldEvent,
  checkDestination,
  decodeArrival,
  decodeLook,
  decodeNaddr,
  encodeLook,
  encodeArrival,
  encodeNaddr,
  finalizeEvent,
  generatedLook,
  getPublicKey,
  markFor,
  markGrid,
  parseAirlockFragment,
  parseAvatarEvent,
  parseListEvent,
  resolveList,
  parseManifest,
  parsePortal,
  parseWorldEvent,
  verifyEntryAssertion,
  verifyEvent,
  verifyOrigin,
  verifyRoomPass,
  audienceOf,
  discoveryOf,
  findable,
  type FoundThrough,
  buildBridgeGrant,
  buildWorldGrant,
  verifyWorldGrant,
  verifyBridgeGrant,
  grantCode,
  bridgeTopic,
  CURATION_SET_KIND,
  WORLD_KIND,
  BAG_KIND,
  bagIn,
  buildHit,
  buildShot,
  cleanAsk,
  parseDid,
  parseHit,
  parseShot,
  parseState,
  PLAY_LIMITS,
  shotAt,
  struck,
  changeBag,
  buildItem,
  itemProblems,
  parseItem,
  howHeld,
  achievementForWorld,
  achievementsIn,
  parseAchievement,
  buildRating,
  parseRating,
  parseScore,
  rankScores,
  scoreForWorld,
  tallyRatings,
  getConversationKey,
  openSave,
  saveAddress,
  sealSave,
  buildMessage,
  changeFollows,
  followForWorld,
  followsIn,
  sealMessage,
  SESSION_LIMITS,
  getEventHash,
  nip44Encrypt,
  openWrap,
  sealTemplate,
  wrapSeal,
  AGENTS_KIND,
  AGENTS_LIMITS,
  AGENTS_VERSION,
  buildAgentsRumor,
  isAgentsFresh,
  openAgentsWrap,
  readAgentsRumor,
  wrapAgentsRumor,
  FOLLOWS_KIND,
  lobbyName,
  ROOM_LIMITS,
  ROOM_RELAYS,
  roomTopic,
  type EventTemplate,
  type ItemInput,
  type NostrEvent,
} from "../packages/core/src/index.js";
import { parsePerformance, PERFORMANCE_FORMAT, PERFORMANCE_FORMAT_FIRST } from "../packages/core/src/performance.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "vectors");
const check = process.argv.includes("--check");

const KEY1 = sha256(utf8ToBytes("nswp test vector key 1"));
const KEY2 = sha256(utf8ToBytes("nswp test vector key 2"));
/** A session key: the throwaway a pass speaks for. */
const KEY3 = sha256(utf8ToBytes("nswp test vector session key"));
const PK3 = getPublicKey(KEY3);
const PK1 = getPublicKey(KEY1);
const PK2 = getPublicKey(KEY2);
const AUX = new Uint8Array(32);
const T0 = 1794430800;
const sign = (t: EventTemplate, key = KEY1): NostrEvent => finalizeEvent(t, key, AUX);

const testKeys = {
  note: "TEST-ONLY keys derived from public strings: sha256(utf8(label)). Anyone can sign as them. Signatures use 32 zero bytes of BIP-340 aux randomness so they are reproducible.",
  key1: { label: "nswp test vector key 1", secretKey: bytesToHex(KEY1), pubkey: PK1 },
  key2: { label: "nswp test vector key 2", secretKey: bytesToHex(KEY2), pubkey: PK2 },
  session: { label: "nswp test vector session key", secretKey: bytesToHex(KEY3), pubkey: PK3 },
};

const failures: string[] = [];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function expectEqual(where: string, got: unknown, want: unknown) {
  if (!same(got, want)) failures.push(`${where}\n  expected ${JSON.stringify(want)}\n  got      ${JSON.stringify(got)}`);
}
const codes = (xs: { code: string }[]) => xs.map((x) => x.code).sort();

// ---------------------------------------------------------------- world events
const baseWorld = {
  d: "example-museum",
  title: "Example Virtual Museum",
  url: "https://museum.example/world",
  summary: "An immersive art gallery with three wings.",
  image: { url: "https://blossom.example/0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0.webp", dimensions: "1920x1080" },
  modes: ["immersive-vr", "inline-3d"],
  capabilities: ["webxr", "spatial-portals", "entry-assertion"],
  comfort: { locomotion: "teleport", intensity: "low", seated: "supported" },
  inputs: ["controllers", "hands"],
  perf: "standalone",
  topics: ["museum", "art"],
  languages: ["en"],
  createdAt: T0,
  description: "Walk through three wings of rotating exhibitions.",
};
const withTags = (f: (tags: string[][]) => string[][]): EventTemplate => {
  const t = buildWorldEvent(baseWorld);
  return { ...t, tags: f(t.tags) };
};

type WorldVector = { name: string; description: string; event: unknown; expect: { valid: boolean; signatureValid: boolean | null; errors: string[]; warnings: string[]; audience?: string; category?: string | null; items?: string | null; items_only?: string[] | null; items_refused?: string[] | null; access?: string[]; byInvitation?: boolean; discovery?: "open" | "doors"; shownThrough?: Record<string, boolean>; logo?: unknown; logoModel?: unknown; media?: unknown[] } };
/** Each way a world could be come to, and whether a world found as `discovery` says is shown that way. */
const SHOWN_THROUGH: Record<string, FoundThrough> = { search: "search", feed: "feed", ranked: "ranked", starter: "starter", shop: "shop", door: "door", saved: "saved", history: "history", address: "address", "list by its own key": { list: PK1 }, "list by another key": { list: PK2 } };
const shownThroughFor = (discovery: "open" | "doors"): Record<string, boolean> => Object.fromEntries(Object.keys(SHOWN_THROUGH).map((k) => [k, discovery === "open" || !["search", "feed", "ranked", "starter", "shop", "list by another key"].includes(k)]));
const worldCases: Omit<WorldVector, "event"> & { event: unknown }[] = [];
const goodWorld = sign(buildWorldEvent(baseWorld));
const tampered = { ...goodWorld, content: "edited after signing" };
const worldVectors: WorldVector[] = [
  { name: "valid_full", description: "A complete, signed announcement.", event: goodWorld, expect: { valid: true, signatureValid: true, errors: [], warnings: [] } },
  {
    name: "valid_minimal",
    description: "Only the required tags.",
    event: sign({ kind: WORLD_KIND, created_at: T0, content: "", tags: [["d", "tiny"], ["title", "Tiny"], ["r", "https://tiny.example/"], ["alt", "Spatial world listing: Tiny"]] }),
    expect: { valid: true, signatureValid: true, errors: [], warnings: [] },
  },
  // Who a world is for. `audience` in `expect` is how a careful reader takes its word: see `audienceOf`.
  { name: "for_kids", description: "Made for children, as its maker says.", event: sign(buildWorldEvent({ ...baseWorld, audience: "kids" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "kids" } },
  { name: "not_for_kids", description: "Not made for children, and nothing an adult would need warning about.", event: sign(buildWorldEvent({ ...baseWorld, audience: "general" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "general" } },
  { name: "adult", description: "An adult world. It is built with the content warning other clients already read.", event: sign(buildWorldEvent({ ...baseWorld, audience: "adult" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "adult" } },
  { name: "adult_without_a_warning", description: "Says adult and carries no content warning: read as adult, with a note to its maker.", event: withTags((t) => [...t, ["audience", "adult"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["adult_without_warning"], audience: "adult" } },
  { name: "warned_and_not_rated", description: "A content warning, and nothing about who it is for. A careful reader takes it as adult: a warning is not a promise that it suits everyone.", event: sign(buildWorldEvent({ ...baseWorld, contentWarning: "flashing lights" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "adult" } },
  { name: "warned_and_for_everyone", description: "A content warning from a maker who also says who it is for: their word stands, and the warning is shown.", event: sign(buildWorldEvent({ ...baseWorld, contentWarning: "flashing lights", audience: "general" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "general" } },
  { name: "not_rated", description: "Says nothing about who it is for.", event: goodWorld, expect: { valid: true, signatureValid: true, errors: [], warnings: [], audience: "unrated" } },
  { name: "an_audience_nobody_knows", description: "An audience that isn't one of the three is treated as not stated.", event: withTags((t) => [...t, ["audience", "teens"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_audience"], audience: "unrated" } },
  { name: "for_kids_with_a_warning", description: "For kids, with a content warning. One of the two is wrong; the maker is told, and their word about the audience stands.", event: withTags((t) => [...t, ["audience", "kids"], ["content-warning", "loud"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["kids_with_warning"], audience: "kids" } },
  // What kind of place a world is. `category` in `expect` is what a reader takes from it; null is "didn't say".
  { name: "a_game", description: "Says what kind of place it is, from the closed list.", event: sign(buildWorldEvent({ ...baseWorld, category: "game" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], category: "game" } },
  { name: "a_category_nobody_knows", description: "A category that isn't on the list is treated as not stated.", event: withTags((t) => [...t, ["category", "casino"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_category"], category: null } },
  // What a world does with the things visitors carry. `items` in `expect` is what a reader takes from it; null is a world that said nothing, where items are allowed.
  { name: "items_are_the_game", description: "Says items are part of play: a door and the Airlock say so before a visitor goes in.", event: sign(buildWorldEvent({ ...baseWorld, items: "play" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], items: "play" } },
  { name: "items_turned_off", description: "Says it has no items. A world that says nothing has them, so this is how one turns them off.", event: sign(buildWorldEvent({ ...baseWorld, items: "none" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], items: "none" } },
  // A world's own lists of the items it takes (protocol/17-items.md, "A world's lists"): `items_only` and
  // `items_refused` in `expect` are what a reader takes from it; null where it named none.
  {
    name: "items_only_some",
    description: "Only these items work here: one item by its coordinate, and every item one maker makes, by their key. A malformed entry is skipped and counted, never read as every item.",
    event: sign(buildWorldEvent({ ...baseWorld, items_only: [`37303:${PK2}:brass-lantern`, PK3, "37303:not-a-key:x"] })),
    expect: { valid: true, signatureValid: true, errors: [], warnings: ["items_list_entry_skipped"], items: null, items_only: [`37303:${PK2}:brass-lantern`, PK3], items_refused: null },
  },
  {
    name: "items_refused_some",
    description: "Every item works here but these. With both lists, a refusal beats an allowing.",
    event: sign(buildWorldEvent({ ...baseWorld, items_only: [PK2], items_refused: [`37303:${PK2}:dart-blaster`] })),
    expect: { valid: true, signatureValid: true, errors: [], warnings: [], items: null, items_only: [PK2], items_refused: [`37303:${PK2}:dart-blaster`] },
  },
  {
    name: "items_only_nothing_usable",
    description: "Only-these with nothing usable in it: present and empty, so no item works here. Never read as every item.",
    event: sign(buildWorldEvent({ ...baseWorld, items_only: ["every-item", `37303:${PK2.toUpperCase()}:lantern`] })),
    expect: { valid: true, signatureValid: true, errors: [], warnings: ["items_list_entry_skipped"], items: null, items_only: [], items_refused: null },
  },
  {
    name: "items_list_too_long",
    description: `More than ${ITEMS_LISTED_MOST} entries in a list: the rest are left out, and said. \`nswp sign-world\` won't sign one.`,
    event: withTags((t) => [...t, ...Array.from({ length: ITEMS_LISTED_MOST + 2 }, (_, i) => ["items-refused", `37303:${PK2}:thing-${i}`])]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["items_list_too_long"], items: null, items_only: null, items_refused: Array.from({ length: ITEMS_LISTED_MOST }, (_, i) => `37303:${PK2}:thing-${i}`) },
  },
  { name: "an_items_rule_nobody_knows", description: "A rule for items that isn't on the list is treated as none: never as the ordinary rule, which is allowed.", event: withTags((t) => [...t, ["items", "anything-goes"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_items_rule"], items: "none" } },
  // What a world is entered by, where it is paid. `access` in `expect` is the listings a reader takes from it; none is a free world.
  { name: "paid_by_two_listings", description: "A paid world names the listings it is entered by: here a day and for good, both sold by the key that signs the announcement.", event: sign(buildWorldEvent({ ...baseWorld, access: [`30078:${PK1}:museum day pass`, `30078:${PK1}:museum-for-good`] })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], access: [`30078:${PK1}:museum day pass`, `30078:${PK1}:museum-for-good`] } },
  { name: "free_says_nothing", description: "A world that names no listing is free, as every world was before.", event: goodWorld, expect: { valid: true, signatureValid: true, errors: [], warnings: [], access: [] } },
  { name: "priced_by_someone_else", description: "A listing sold by another key is left out: nobody puts a price on a world that isn't theirs. With none left, the world is free.", event: sign(buildWorldEvent({ ...baseWorld, access: `30078:${PK2}:museum day pass` })), expect: { valid: true, signatureValid: true, errors: [], warnings: ["access_not_own"], access: [] } },
  { name: "access_that_is_no_listing", description: "An access tag that isn't a listing's coordinate is left out.", event: withTags((t) => [...t, ["a", `37303:${PK1}:a-lantern`, "", "access"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["invalid_coordinate"], access: [] } },
  { name: "one_listing_named_twice", description: "The same listing twice is one listing.", event: withTags((t) => [...t, ["a", `30078:${PK1}:museum-for-good`, "", "access"], ["a", `30078:${PK1}:museum-for-good`, "", "access"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: [], access: [`30078:${PK1}:museum-for-good`] } },
  // Whether a world is by invitation, as its announcement says it for a door. `byInvitation` in `expect` is what a reader takes from it.
  { name: "by_invitation", description: "Says it is by invitation: one tag, with nothing after it. A door shows it.", event: sign(buildWorldEvent({ ...baseWorld, byInvitation: true })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], byInvitation: true } },
  { name: "by_invitation_with_a_value", description: "The tag takes no value: what follows is ignored with a warning, and the tag still says it.", event: withTags((t) => [...t, ["by-invitation", "friends only"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["ignored_value"], byInvitation: true } },
  { name: "not_by_invitation", description: "Says nothing of it: a door doesn't say it is by invitation.", event: goodWorld, expect: { valid: true, signatureValid: true, errors: [], warnings: [], byInvitation: false } },
  // Where a world may be found (protocol/01-worlds.md, "Found only through doors"). `discovery` in `expect` is
  // `discoveryOf`; `shownThrough` is `findable` for each way it could be come to (a list "by its own key" is signed by
  // the world's key, PK1; "by another key" by PK2).
  { name: "found_only_through_doors", description: "Says it is found only through doors: left out of search, feeds, ranked halls, starter sets, shops and other people's lists; shown through a door, a list by its own key, Saved Doors, history and its exact address.", event: sign(buildWorldEvent({ ...baseWorld, discovery: "doors" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], discovery: "doors", shownThrough: shownThroughFor("doors") } },
  { name: "found_everywhere_said", description: "Says it is found everywhere: the same as saying nothing.", event: sign(buildWorldEvent({ ...baseWorld, discovery: "open" })), expect: { valid: true, signatureValid: true, errors: [], warnings: [], discovery: "open", shownThrough: shownThroughFor("open") } },
  { name: "found_everywhere_unsaid", description: "Says nothing of it: found everywhere, as every world was before the tag.", event: goodWorld, expect: { valid: true, signatureValid: true, errors: [], warnings: [], discovery: "open", shownThrough: shownThroughFor("open") } },
  { name: "a_discovery_nobody_knows", description: "A word that isn't one of the two is read as doors, with a warning: a world is never shown in more places than its maker asked.", event: withTags((t) => [...t, ["discovery", "hidden"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_discovery"], discovery: "doors", shownThrough: shownThroughFor("doors") } },
  { name: "discovery_with_no_value", description: "The tag with nothing after it says nothing: found everywhere, with a warning.", event: withTags((t) => [...t, ["discovery"]]), expect: { valid: true, signatureValid: null, errors: [], warnings: ["empty_tag"], discovery: "open", shownThrough: shownThroughFor("open") } },
  { name: "tampered_content", description: "Content changed after signing: the structure is valid but the signature is not.", event: tampered, expect: { valid: true, signatureValid: false, errors: [], warnings: [] } },
  {
    name: "missing_required",
    description: "No d, title, r or alt.",
    event: { kind: WORLD_KIND, created_at: T0, content: "", tags: [["t", "art"]] },
    expect: { valid: false, signatureValid: null, errors: ["missing_tag", "missing_tag", "missing_tag", "missing_tag"], warnings: [] },
  },
  {
    name: "entry_not_https",
    description: "A javascript: entry URL must be rejected.",
    event: withTags((t) => t.map((x) => (x[0] === "r" ? ["r", "javascript:alert(1)"] : x))),
    expect: { valid: false, signatureValid: null, errors: ["url_not_https"], warnings: [] },
  },
  {
    name: "duplicate_r",
    description: "Two entry URLs are ambiguous.",
    event: withTags((t) => [...t, ["r", "https://other.example/"]]),
    expect: { valid: false, signatureValid: null, errors: ["duplicate_tag"], warnings: [] },
  },
  {
    name: "wrong_kind",
    description: "kind 30078 is not a world announcement.",
    event: { ...buildWorldEvent(baseWorld), kind: 30078 },
    expect: { valid: false, signatureValid: null, errors: ["wrong_kind"], warnings: [] },
  },
  {
    name: "unknown_values_are_warnings",
    description: "Unknown modes, capabilities and perf tiers must not break older clients.",
    event: withTags((t) => [...t.filter((x) => x[0] !== "perf"), ["mode", "holodeck"], ["capability", "time-travel"], ["perf", "supercomputer"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_value", "unknown_value", "unknown_value"] },
  },
  {
    name: "says_what_it_offers",
    description: "Saves, scores, achievements and tips are capabilities a world may say: a door shows them (NSWP-01, \"What a world offers\").",
    event: withTags((t) => [...t, ["capability", "saves"], ["capability", "scores"], ["capability", "achievements"], ["capability", "tips"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: [] },
  },
  {
    name: "label_without_namespace",
    description: "An l tag needs its L namespace (NIP-32).",
    event: withTags((t) => t.filter((x) => x[0] !== "L")),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["label_namespace_missing"] },
  },
  {
    name: "duplicate_comfort_key",
    description: "Two locomotion values contradict each other.",
    event: withTags((t) => [...t, ["comfort", "locomotion", "smooth"]]),
    expect: { valid: false, signatureValid: null, errors: ["duplicate_tag"], warnings: [] },
  },
  {
    name: "preview_valid",
    description: "A pano preview with its hash and dimensions (spec §5.8).",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano.webp", "pano", "ab".repeat(32), "4096x2048"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: [] },
  },
  {
    name: "preview_without_hash",
    description: "A preview with no hash can't be checked, so it is ignored. The world stays valid.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano.webp", "pano"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["preview_hash_missing"] },
  },
  {
    name: "preview_over_ceiling",
    description: "A pano larger than 4096x2048 is ignored.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano.webp", "pano", "ab".repeat(32), "8192x4096"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["preview_too_large"] },
  },
  {
    name: "preview_soft_beside_pano",
    description: "A world's 360° picture and its small, soft copy from the same capture (`pano-soft`, protocol/04-previews.md), each with its own hash. A reader that doesn't know `pano-soft` drops it with `unknown_value` and keeps the `pano`, as preview_unknown_type shows.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano.webp", "pano", "ab".repeat(32), "2048x1024"], ["preview", "https://blossom.example/pano-soft.webp", "pano-soft", "cd".repeat(32), "256x128"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: [] },
  },
  {
    name: "preview_soft_over_ceiling",
    description: "A soft picture larger than 256x128 is no soft picture: it is ignored, and the pano beside it kept.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano.webp", "pano", "ab".repeat(32), "2048x1024"], ["preview", "https://blossom.example/pano-soft.webp", "pano-soft", "cd".repeat(32), "512x256"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["preview_too_large"] },
  },
  {
    name: "preview_soft_not_panorama",
    description: "A soft picture is a 360° picture too, twice as wide as it is tall; one that isn't is ignored.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/pano-soft.webp", "pano-soft", "cd".repeat(32), "200x128"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["preview_not_panorama"] },
  },
  {
    name: "preview_unknown_type",
    description: "A preview type this version doesn't know is ignored, so newer types don't break older clients.",
    event: withTags((t) => [...t, ["preview", "https://blossom.example/scene.glb", "diorama", "ab".repeat(32)]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_value"] },
  },
  // A world's logo, pictures and clips (protocol/01-worlds.md, "Its logo, pictures and clips"; world-media.ts).
  {
    name: "logo_and_media_valid",
    description: "A 2D logo, a 3D logo, a wide picture, a tall picture and a clip with no words, each with its hash. Media keep their order.",
    event: withTags((t) => [
      ...t,
      ["logo", "https://museum.example/logo.webp", "webp", "1a".repeat(32), "1024x512"],
      ["logo", "https://museum.example/logo.glb", "glb", "1b".repeat(32)],
      ["media", "https://museum.example/hall.webp", "webp", "2a".repeat(32), "1920x1080", "The east wing at night"],
      ["media", "https://museum.example/phone.jpeg", "jpeg", "2b".repeat(32), "1080x1920", "The lift, seen on a phone"],
      ["media", "https://museum.example/walk.mp4", "mp4", "2c".repeat(32), "1920x1080"],
    ]),
    expect: {
      valid: true,
      signatureValid: null,
      errors: [],
      warnings: [],
      logo: { url: "https://museum.example/logo.webp", type: "webp", sha256: "1a".repeat(32), width: 1024, height: 512 },
      logoModel: { url: "https://museum.example/logo.glb", type: "glb", sha256: "1b".repeat(32) },
      media: [
        { url: "https://museum.example/hall.webp", type: "webp", sha256: "2a".repeat(32), width: 1920, height: 1080, alt: "The east wing at night" },
        { url: "https://museum.example/phone.jpeg", type: "jpeg", sha256: "2b".repeat(32), width: 1080, height: 1920, alt: "The lift, seen on a phone" },
        { url: "https://museum.example/walk.mp4", type: "mp4", sha256: "2c".repeat(32), width: 1920, height: 1080, alt: "" },
      ],
    },
  },
  {
    name: "logo_over_ceiling",
    description: "A 2D logo larger than 1024x512 is left out, and the world's name is shown instead. The world stays valid.",
    event: withTags((t) => [...t, ["logo", "https://museum.example/logo.png", "png", "1a".repeat(32), "2048x512"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["logo_too_large"], logo: null },
  },
  {
    name: "logo_without_size",
    description: "A 2D logo needs its size, to be checked before it is fetched.",
    event: withTags((t) => [...t, ["logo", "https://museum.example/logo.png", "png", "1a".repeat(32)]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["logo_dimensions_invalid"], logo: null },
  },
  {
    name: "logo_second_2d_ignored",
    description: "Only the first 2D logo is used; a 3D one beside it is its own.",
    event: withTags((t) => [...t, ["logo", "https://museum.example/a.png", "png", "1a".repeat(32), "512x256"], ["logo", "https://museum.example/b.png", "png", "1c".repeat(32), "512x256"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["duplicate_tag"], logo: { url: "https://museum.example/a.png", type: "png", sha256: "1a".repeat(32), width: 512, height: 256 } },
  },
  {
    name: "media_clip_over_1080p",
    description: "A clip larger than 1080p is left out; the picture beside it stays.",
    event: withTags((t) => [...t, ["media", "https://museum.example/big.webm", "webm", "2d".repeat(32), "3840x2160"], ["media", "https://museum.example/hall.png", "png", "2a".repeat(32), "1280x720", "The hall"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["media_too_large"], media: [{ url: "https://museum.example/hall.png", type: "png", sha256: "2a".repeat(32), width: 1280, height: 720, alt: "The hall" }] },
  },
  {
    name: "media_unknown_type",
    description: "A media type this version doesn't know (a GIF) is left out, so newer types don't break older clients.",
    event: withTags((t) => [...t, ["media", "https://museum.example/spin.gif", "gif", "2e".repeat(32), "640x480"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["unknown_value"], media: [] },
  },
  {
    name: "media_past_twelve",
    description: "At most 12 pictures and clips are shown, in order; the rest are left out with one warning.",
    event: withTags((t) => [...t, ...Array.from({ length: 14 }, (_, i) => ["media", `https://museum.example/${i}.webp`, "webp", i.toString(16).padStart(2, "0").repeat(32), "1920x1080"])]),
    expect: {
      valid: true,
      signatureValid: null,
      errors: [],
      warnings: ["media_too_many"],
      media: Array.from({ length: 12 }, (_, i) => ({ url: `https://museum.example/${i}.webp`, type: "webp", sha256: i.toString(16).padStart(2, "0").repeat(32), width: 1920, height: 1080, alt: "" })),
    },
  },
  {
    name: "media_not_https",
    description: "A picture at an http address is left out.",
    event: withTags((t) => [...t, ["media", "http://museum.example/hall.webp", "webp", "2a".repeat(32), "1920x1080"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["url_not_https"], media: [] },
  },
  {
    name: "manifest_not_well_known",
    description: "A manifest elsewhere is allowed but can never verify the publisher.",
    event: withTags((t) => [...t, ["manifest", "https://museum.example/nswp.json"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["manifest_not_well_known"] },
  },
];
for (const v of worldVectors) {
  const r = parseWorldEvent(v.event);
  expectEqual(`world/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`world/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  expectEqual(`world/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
  const sigProvided = typeof v.event === "object" && v.event !== null && "sig" in v.event;
  expectEqual(`world/${v.name} signature`, sigProvided ? verifyEvent(v.event) : null, v.expect.signatureValid);
  if (v.expect.audience !== undefined && r.ok) expectEqual(`world/${v.name} audience`, audienceOf(r.value), v.expect.audience);
  if (v.expect.category !== undefined && r.ok) expectEqual(`world/${v.name} category`, r.value.category ?? null, v.expect.category);
  if (v.expect.items !== undefined && r.ok) expectEqual(`world/${v.name} items`, r.value.items ?? null, v.expect.items);
  if (v.expect.items_only !== undefined && r.ok) expectEqual(`world/${v.name} items_only`, r.value.items_only ?? null, v.expect.items_only);
  if (v.expect.items_refused !== undefined && r.ok) expectEqual(`world/${v.name} items_refused`, r.value.items_refused ?? null, v.expect.items_refused);
  if (v.expect.access !== undefined && r.ok) expectEqual(`world/${v.name} access`, r.value.access ?? [], v.expect.access);
  if (v.expect.logo !== undefined && r.ok) expectEqual(`world/${v.name} logo`, r.value.logo ?? null, v.expect.logo);
  if (v.expect.logoModel !== undefined && r.ok) expectEqual(`world/${v.name} logoModel`, r.value.logoModel ?? null, v.expect.logoModel);
  if (v.expect.media !== undefined && r.ok) expectEqual(`world/${v.name} media`, r.value.media ?? [], v.expect.media);
  if (v.expect.byInvitation !== undefined && r.ok) expectEqual(`world/${v.name} byInvitation`, r.value.byInvitation === true, v.expect.byInvitation);
  if (v.expect.discovery !== undefined && r.ok) {
    expectEqual(`world/${v.name} discovery`, discoveryOf(r.value), v.expect.discovery);
    // Read from the announcement's own tags as a feed holds it, by the same rule.
    expectEqual(`world/${v.name} discovery of the event`, discoveryOf(v.event as { tags: string[][] }), v.expect.discovery);
  }
  if (v.expect.shownThrough !== undefined && r.ok) {
    const world = { ...r.value, pubkey: r.value.pubkey ?? PK1 };
    expectEqual(`world/${v.name} shownThrough`, Object.fromEntries(Object.entries(SHOWN_THROUGH).map(([k, through]) => [k, findable(world, through)])), v.expect.shownThrough);
  }
}
void worldCases;

// ------------------------------------------------------------------ manifests
const manifest = (over: Record<string, unknown> = {}) => ({
  schema: "nswp/manifest/0.3",
  publishers: { [PK1]: { worlds: ["example-museum"] } },
  worlds: {
    "example-museum": {
      entry: { url: "https://museum.example/world", modes: ["immersive-vr", "inline-3d"] },
      entry_points: ["main-entrance", "north-wing"],
      capabilities: ["webxr", "spatial-portals"],
      multiplayer: { endpoint: "wss://museum.example/session", auth: "entry-assertion" },
    },
  },
  relays: ["wss://relay.example"],
  ...over,
});
const manifestVectors = [
  { name: "valid", description: "A complete manifest.", manifest: manifest(), expect: { valid: true, errors: [], warnings: [] } },
  { name: "listing_deny", description: "The origin opts out of third-party listing.", manifest: manifest({ listing: "deny" }), expect: { valid: true, errors: [], warnings: [] } },
  { name: "too_large", description: "Bodies over 64 KB are rejected.", manifest: manifest(), byteLength: 70000, expect: { valid: false, errors: ["manifest_too_large"], warnings: [] } },
  { name: "bad_publisher_key", description: "Publisher keys must be lowercase hex.", manifest: manifest({ publishers: { [PK1.toUpperCase()]: { worlds: ["example-museum"] } } }), expect: { valid: false, errors: ["invalid_pubkey"], warnings: [] } },
  { name: "wrong_schema", description: "Not an NSWP manifest.", manifest: manifest({ schema: "something/else" }), expect: { valid: false, errors: ["schema_mismatch"], warnings: [] } },
  {
    name: "insecure_entry",
    description: "World entry URLs must be https.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "http://museum.example/world" } } } }),
    expect: { valid: false, errors: ["invalid_entry"], warnings: [] },
  },
  {
    name: "bad_multiplayer_endpoint_is_ignored",
    description: "A non-wss multiplayer endpoint is dropped with a warning.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, multiplayer: { endpoint: "ws://museum.example/session" } } } }),
    expect: { valid: true, errors: [], warnings: ["invalid_field"] },
  },
  // What a world is entered by, where it is paid. `access` in `expect` is what `accessFor` gives for the world's address.
  {
    name: "paid_world",
    description: "A paid world names its listings, each sold by a key the file lets announce that world.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, access: [`30078:${PK1}:museum day pass`, `30078:${PK1}:museum-for-good`] } } }),
    expect: { valid: true, errors: [], warnings: [], access: [`30078:${PK1}:museum day pass`, `30078:${PK1}:museum-for-good`] },
  },
  {
    name: "priced_by_someone_else",
    description: "A listing sold by a key that isn't a publisher of that world is left out, and so is anything that isn't a listing. With none left, the world is free.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, access: [`30078:${PK2}:museum day pass`, "paid", `37303:${PK1}:a-lantern`] } } }),
    expect: { valid: true, errors: [], warnings: ["access_not_own", "invalid_listing", "invalid_listing"], access: [] },
  },
  { name: "free_world", description: "A world that names no listing is free.", manifest: manifest(), expect: { valid: true, errors: [], warnings: [], access: [] } },
  // Whose lists count for a world, and whether its rooms show only named people (protocol/10-identity.md, "A world's own lists"). `rules` in `expect` is `keepers` and `namedOnly` as `accessFor` gives them.
  {
    name: "keepers_and_named_only",
    description: "A world names the keys whose lists count for it, and says its rooms show only people whose pass checks out.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, keepers: [PK2, PK1], named_only: true } } }),
    expect: { valid: true, errors: [], warnings: [], access: [], rules: { keepers: [PK2, PK1], namedOnly: true, byInvitation: false } },
  },
  {
    name: "by_invitation",
    description: "A world that is by invitation: only people a keeper's allow list names may go in. With no keepers named, its publishers' lists count.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, by_invitation: true } } }),
    expect: { valid: true, errors: [], warnings: [], access: [], rules: { keepers: null, namedOnly: false, byInvitation: true } },
  },
  {
    name: "by_invitation_not_true",
    description: "Only exactly true makes a world by invitation: anything else is ignored with a warning.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, by_invitation: "yes" } } }),
    expect: { valid: true, errors: [], warnings: ["invalid_field"], access: [], rules: { keepers: null, namedOnly: false, byInvitation: false } },
  },
  {
    name: "keepers_that_are_not_keys",
    description: "Anything in keepers that isn't a 64-character lowercase hex key is left out, and only exactly true turns named_only on.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, keepers: [PK1, PK1.toUpperCase(), "npub1example"], named_only: "yes" } } }),
    expect: { valid: true, errors: [], warnings: ["invalid_field", "invalid_keeper"], access: [], rules: { keepers: [PK1], namedOnly: false, byInvitation: false } },
  },
  {
    name: "too_many_keepers",
    description: "Four keepers at most: the rest are ignored.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, keepers: ["1", "2", "3", "4", "5"].map((n) => n.repeat(64)) } } }),
    expect: { valid: true, errors: [], warnings: ["too_many_keepers"], access: [], rules: { keepers: ["1", "2", "3", "4"].map((n) => n.repeat(64)), namedOnly: false, byInvitation: false } },
  },
  {
    name: "no_guests",
    description: "A world that takes no guest accounts (protocol/10-identity.md, \"A guest\"): someone whose pass says nswp:guest is not let into its rooms.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, guests: false } } }),
    expect: { valid: true, errors: [], warnings: [], access: [], rules: { keepers: null, namedOnly: false, byInvitation: false }, takesGuests: false },
  },
  {
    name: "no_items_for_guests",
    description: "A world whose items guest accounts may not use (protocol/17-items.md, \"Guests\"). Guests may still come in.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, guest_items: false } } }),
    expect: { valid: true, errors: [], warnings: [], access: [], rules: { keepers: null, namedOnly: false, byInvitation: false }, takesGuests: true, guestItems: false },
  },
  {
    name: "guests_not_false",
    description: "Only exactly false keeps guests out: anything else is ignored with a warning, and guests may come.",
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/world" }, guests: "no" } } }),
    expect: { valid: true, errors: [], warnings: ["invalid_field"], access: [], rules: { keepers: null, namedOnly: false, byInvitation: false }, takesGuests: true },
  },
  { name: "no_rules", description: "A world that says neither keeps no list, and its rooms are as they always were.", manifest: manifest(), expect: { valid: true, errors: [], warnings: [], access: [], rules: { keepers: null, namedOnly: false, byInvitation: false } } },
] as { name: string; description: string; manifest: unknown; byteLength?: number; expect: { valid: boolean; errors: string[]; warnings: string[]; access?: string[]; rules?: { keepers: string[] | null; namedOnly: boolean; byInvitation: boolean }; takesGuests?: boolean; guestItems?: boolean } }[];
for (const v of manifestVectors) {
  const r = parseManifest(v.manifest, v.byteLength === undefined ? {} : { byteLength: v.byteLength });
  if (v.expect.access !== undefined && r.ok) expectEqual(`manifest/${v.name} access`, accessFor(r.value, "https://museum.example/world")?.listings ?? null, v.expect.access);
  if (v.expect.rules !== undefined && r.ok) {
    const got = accessFor(r.value, "https://museum.example/world");
    expectEqual(`manifest/${v.name} rules`, got ? { keepers: got.keepers, namedOnly: got.namedOnly, byInvitation: got.byInvitation } : null, v.expect.rules);
    if (v.expect.takesGuests !== undefined) expectEqual(`manifest/${v.name} takesGuests`, got?.takesGuests ?? null, v.expect.takesGuests);
    if (v.expect.guestItems !== undefined) expectEqual(`manifest/${v.name} guestItems`, got?.guestItems ?? null, v.expect.guestItems);
  }
  expectEqual(`manifest/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`manifest/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  expectEqual(`manifest/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
}

const WK = "https://museum.example/.well-known/nswp.json";
const verificationVectors = [
  { name: "verified", description: "All four rules hold.", event: goodWorld, manifest: manifest(), manifestUrl: WK, expect: { verified: true, failed: [] as string[] } },
  { name: "publisher_not_listed", description: "Signed by a key the origin doesn't list.", event: sign(buildWorldEvent(baseWorld), KEY2), manifest: manifest(), manifestUrl: WK, expect: { verified: false, failed: ["publisher_listed", "world_listed"] } },
  { name: "world_not_listed", description: "The publisher is listed but not for this world ID.", event: goodWorld, manifest: manifest({ publishers: { [PK1]: { worlds: ["another-world"] } } }), manifestUrl: WK, expect: { verified: false, failed: ["world_listed"] } },
  { name: "wrong_origin", description: "Manifest fetched from a different origin than the entry URL.", event: goodWorld, manifest: manifest(), manifestUrl: "https://evil.example/.well-known/nswp.json", expect: { verified: false, failed: ["same_origin"] } },
  { name: "not_well_known_path", description: "Only the well-known path counts.", event: goodWorld, manifest: manifest(), manifestUrl: "https://museum.example/nswp.json", expect: { verified: false, failed: ["same_origin"] } },
  {
    name: "entry_url_mismatch",
    description: "The announcement points somewhere the manifest doesn't.",
    event: goodWorld,
    manifest: manifest({ worlds: { "example-museum": { entry: { url: "https://museum.example/other" } } } }),
    manifestUrl: WK,
    expect: { verified: false, failed: ["entry_url_matches"] },
  },
];
for (const v of verificationVectors) {
  const w = parseWorldEvent(v.event);
  const m = parseManifest(v.manifest);
  if (!w.ok || !m.ok) {
    failures.push(`verification/${v.name}: fixture invalid`);
    continue;
  }
  const res = verifyOrigin(w.value, m.value, v.manifestUrl);
  expectEqual(`verification/${v.name} verified`, res.verified, v.expect.verified);
  expectEqual(`verification/${v.name} failed`, res.checks.filter((c) => !c.ok).map((c) => c.name).sort(), [...v.expect.failed].sort());
}

// --------------------------------------------------------------- destinations
const destinationVectors = [
  { input: "https://museum.example.com/world", expect: { ok: true, registrableDomain: "example.com", hostPrefix: "museum.", warnings: [] as string[] } },
  { input: "https://museum.example/world", expect: { ok: true, registrableDomain: "museum.example", hostPrefix: "", warnings: ["unknown_suffix"] } },
  { input: "https://wing.museum.example.co.uk/world", expect: { ok: true, registrableDomain: "example.co.uk", hostPrefix: "wing.museum.", warnings: [] } },
  { input: "https://nswp-world-a.vercel.app/", expect: { ok: true, registrableDomain: "nswp-world-a.vercel.app", hostPrefix: "", warnings: [] } },
  { input: "https://someone.github.io/world/", expect: { ok: true, registrableDomain: "someone.github.io", hostPrefix: "", warnings: [] } },
  { input: "https://xn--pple-43d.com/", expect: { ok: true, registrableDomain: "xn--pple-43d.com", hostPrefix: "", warnings: ["punycode_hostname"] } },
  { input: "https://203.0.113.9/", expect: { ok: true, registrableDomain: null, hostPrefix: "", warnings: ["ip_address_host"] } },
  { input: "https://museum.example.com:8443/", expect: { ok: true, registrableDomain: "example.com", hostPrefix: "museum.", warnings: ["non_default_port"] } },
  { input: "http://museum.example/", expect: { ok: false, error: "url_not_https" } },
  { input: "javascript:alert(document.cookie)", expect: { ok: false, error: "url_not_https" } },
  { input: "data:text/html,<script>alert(1)</script>", expect: { ok: false, error: "url_not_https" } },
  { input: "file:///etc/passwd", expect: { ok: false, error: "url_not_https" } },
  { input: "https://user:hunter2@museum.example/", expect: { ok: false, error: "url_has_credentials" } },
  { input: "not a url", expect: { ok: false, error: "url_invalid" } },
  { input: "", expect: { ok: false, error: "destination_missing" } },
];
for (const v of destinationVectors) {
  const r = checkDestination(v.input);
  if (v.expect.ok) {
    expectEqual(`destination/${v.input} ok`, r.ok, true);
    if (r.ok) {
      expectEqual(`destination/${v.input} domain`, r.value.registrableDomain, v.expect.registrableDomain);
      expectEqual(`destination/${v.input} prefix`, r.value.hostPrefix, v.expect.hostPrefix);
      expectEqual(`destination/${v.input} warnings`, codes(r.warnings), [...(v.expect.warnings ?? [])].sort());
    }
  } else expectEqual(`destination/${v.input} error`, r.ok ? null : r.error.code, v.expect.error);
}

// ------------------------------------------------------- arrivals + assertions
const ORIGIN = "https://museum.example";
const assertion = (over: { url?: string; createdAt?: number; nonce?: string; ttlSec?: number } = {}) =>
  sign(buildEntryAssertion({ url: over.url ?? `${ORIGIN}/world`, createdAt: over.createdAt ?? T0, nonce: over.nonce ?? "AAECAwQFBgcICQoLDA0ODw", ttlSec: over.ttlSec ?? 60 }));
const goodAssertion = assertion();
const assertionVectors = [
  { name: "valid", description: "Fresh and bound to this origin.", event: goodAssertion, origin: ORIGIN, now: T0 + 5, seen: [] as string[], expect: { valid: true, errors: [] as string[] } },
  { name: "other_origin", description: "Made for a different site.", event: assertion({ url: "https://evil.example/world" }), origin: ORIGIN, now: T0 + 5, seen: [], expect: { valid: false, errors: ["origin_mismatch", "origin_mismatch"] } },
  { name: "expired", description: "Past its expiration.", event: goodAssertion, origin: ORIGIN, now: T0 + 61, seen: [], expect: { valid: false, errors: ["assertion_expired", "assertion_expired"] } },
  { name: "future_dated", description: "created_at more than 10 s ahead.", event: assertion({ createdAt: T0 + 30 }), origin: ORIGIN, now: T0, seen: [], expect: { valid: false, errors: ["created_in_future"] } },
  { name: "replayed", description: "Event ID already used.", event: goodAssertion, origin: ORIGIN, now: T0 + 5, seen: [goodAssertion.id], expect: { valid: false, errors: ["assertion_replayed"] } },
  { name: "short_nonce", description: "Nonce under 16 characters.", event: assertion({ nonce: "abc" }), origin: ORIGIN, now: T0 + 5, seen: [], expect: { valid: false, errors: ["nonce_too_short"] } },
  { name: "tampered", description: "Tag added after signing.", event: { ...goodAssertion, tags: [...goodAssertion.tags, ["nswp:mutes", "shared"]] }, origin: ORIGIN, now: T0 + 5, seen: [], expect: { valid: false, errors: ["bad_signature"] } },
];
for (const v of assertionVectors) {
  const r = verifyEntryAssertion(v.event, { origin: v.origin, now: v.now, seen: new Set(v.seen) });
  expectEqual(`assertion/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`assertion/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
}

const arrivalPass = sign(buildRoomPass({ session: PK3, origin: "https://museum.example", name: "Alice", createdAt: T0 }));
const arrivalDevicePass = sign(buildRoomPass({ session: PK3, origin: "https://museum.example", name: "Alice", createdAt: T0 }), KEY2);
const arrivalGrant = sign(buildDeviceGrant({ device: PK2, origin: "https://museum.example", createdAt: T0 - 3600 }));
const arrivalVectors = [
  { name: "entry_and_return_airlock", value: encodeArrival({ entry: "main-entrance", airlock: "https://airlock.example/go" }), expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", airlock: "https://airlock.example/go" }, warnings: [] as string[] } },
  {
    name: "with_an_item_in_reach",
    description: "One item the visitor followed a link to see, by its coordinate.",
    value: encodeArrival({ entry: "main-entrance", item: `37303:${PK1}:tin-mug` }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", item: `37303:${PK1}:tin-mug` }, warnings: [] as string[] },
  },
  {
    name: "an_item_that_isnt_one_dropped",
    description: "A world's coordinate where an item's should be is dropped, and the visit goes on.",
    value: encodeArrival({ entry: "main-entrance", item: `37300:${PK1}:tin-mug` }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_item"] },
  },
  {
    name: "with_a_main_place",
    description: "The client's main place, on its Airlock's own site: the first row of every Travel tab.",
    value: encodeArrival({ airlock: "https://portal.example/go/", main: { title: "Cyberspace", url: "https://portal.example/walk/cyberspace/" } }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", airlock: "https://portal.example/go/", main: { title: "Cyberspace", url: "https://portal.example/walk/cyberspace/" } }, warnings: [] as string[] },
  },
  {
    name: "main_place_on_another_site_dropped",
    description: "A main place not on its Airlock's site is dropped whole: a link can't point a world's first row elsewhere.",
    value: encodeArrival({ airlock: "https://portal.example/go/", main: { title: "Cyberspace", url: "https://elsewhere.example/walk/" } }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", airlock: "https://portal.example/go/" }, warnings: ["invalid_main_place"] },
  },
  {
    name: "main_place_without_an_airlock_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", main: { title: "Cyberspace", url: "https://portal.example/walk/cyberspace/" } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3" }, warnings: ["invalid_main_place"] },
  },
  {
    name: "main_place_title_with_bidi_dropped",
    description: "A title that would reorder or hide text is refused, never cleaned to fit.",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", airlock: "https://portal.example/go/", main: { title: "Cyber\u202espace", url: "https://portal.example/walk/cyberspace/" } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", airlock: "https://portal.example/go/" }, warnings: ["invalid_main_place"] },
  },
  {
    name: "main_place_title_too_long_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", airlock: "https://portal.example/go/", main: { title: "C".repeat(81), url: "https://portal.example/walk/cyberspace/" } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", airlock: "https://portal.example/go/" }, warnings: ["invalid_main_place"] },
  },
  { name: "with_assertion", value: encodeArrival({ entry: "main-entrance", assertion: goodAssertion }), expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", assertion: goodAssertion }, warnings: [] } },
  {
    name: "hostile_fields_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", airlock: "javascript:alert(1)", entry: "../../admin" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3" }, warnings: ["invalid_entry_point", "url_not_https"] },
  },
  {
    name: "with_look",
    value: encodeArrival({ entry: "main-entrance", look: '{"s":"guest-7f3a91c2","head":"tall","light":"#47f561"}' }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", look: '{"s":"guest-7f3a91c2","head":"tall","light":"#47f561"}' }, warnings: [] },
  },
  {
    name: "unreadable_look_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", look: '{"head":"tall"}' })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_look"] },
  },
  {
    name: "with_pass",
    value: encodeArrival({ entry: "main-entrance", pass: arrivalPass, sessionKey: bytesToHex(KEY3) }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", pass: arrivalPass, sessionKey: bytesToHex(KEY3) }, warnings: [] },
  },
  {
    name: "pass_without_its_key_dropped",
    value: encodeArrival({ entry: "main-entrance", pass: arrivalPass }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_pass"] },
  },
  {
    name: "with_a_device_grant",
    description: "A pass made by a headset's own key, with the identity's device grant beside it.",
    value: encodeArrival({ entry: "main-entrance", pass: arrivalDevicePass, sessionKey: bytesToHex(KEY3), device: arrivalGrant }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", pass: arrivalDevicePass, sessionKey: bytesToHex(KEY3), device: arrivalGrant }, warnings: [] },
  },
  {
    name: "a_device_grant_without_a_pass_dropped",
    description: "A device grant is about a pass: without one, it is dropped.",
    value: encodeArrival({ entry: "main-entrance", device: arrivalGrant }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_device"] },
  },
  {
    name: "pass_with_another_key_dropped",
    value: encodeArrival({ entry: "main-entrance", pass: arrivalPass, sessionKey: bytesToHex(KEY2) }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_pass"] },
  },
  {
    name: "came_from_a_headset",
    value: encodeArrival({ entry: "main-entrance", immersive: true }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", immersive: true }, warnings: [] },
  },
  {
    name: "brought_home",
    value: encodeArrival({ entry: "main-entrance", airlock: "https://portal.bitblocks.network/go/", home: true }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", airlock: "https://portal.bitblocks.network/go/", home: true }, warnings: [] },
  },
  {
    name: "home_must_be_a_boolean",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", home: "mine" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_home"] },
  },
  {
    name: "moving_the_intense_way",
    value: encodeArrival({ entry: "main-entrance", moving: "intense" }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", moving: "intense" }, warnings: [] },
  },
  {
    name: "how_they_move_in_a_headset_is_said_both_ways",
    value: encodeArrival({ entry: "main-entrance", settings: { headset: "casual", intense: false } }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { intense: false, headset: "casual" } }, warnings: [] },
  },
  {
    name: "a_way_of_moving_in_a_headset_nobody_knows_is_left_out",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { headset: "smooth", turn: 45 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { turn: 45 } }, warnings: [] },
  },
  {
    name: "with_settings_that_travel",
    value: encodeArrival({ entry: "main-entrance", settings: { sound: { off: false, effects: 0.7, music: 0, voices: 1, hum: true, echo: false }, text: 1.15, motion: false, wrist: "right", turn: 45, hand: "right", narrow: true, fade: false, full: true } }),
    expect: {
      valid: true,
      decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { off: false, effects: 0.7, music: 0, voices: 1, hum: true, echo: false }, text: 1.15, motion: false, wrist: "right", turn: 45, hand: "right", narrow: true, fade: false, full: true } },
      warnings: [],
    },
  },
  {
    name: "sound_nudge_travels",
    description: "\"Sound comes late? Nudge\" (protocol/11-the-visitors-console.md, \"Settings that travel\"): milliseconds on top of what the visitor's browser says its sound takes, from -100 to 400 in steps of 50. A nudge off its step is taken to the nearest one, past the most to the most, and one that isn't a number is left out.",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { music: 0.35, nudge: 163 } } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { music: 0.35, nudge: 150 } } }, warnings: [] },
  },
  {
    name: "sound_nudge_past_the_most",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { nudge: 900 }, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { nudge: 400 }, text: 1.1 } }, warnings: [] },
  },
  {
    name: "sound_nudge_not_a_number_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { nudge: "200" }, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1 } }, warnings: [] },
  },
  {
    name: "arrive_unseen_from_a_link",
    description: "\"Arrive unseen\" (protocol/06-rooms.md, \"Arriving in the room\") from an arrival: only on. A link can make a visitor more private, never less; off comes only from their own client's word.",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { unseen: true, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1, unseen: true } }, warnings: [] },
  },
  {
    name: "fault_log_on_from_a_link_dropped",
    description: "\"Keep a fault log\" (protocol/11-the-visitors-console.md) from an arrival: only off. A link can stop a log, never start one the visitor turned off.",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { faultLog: true, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1 } }, warnings: [] },
  },
  {
    name: "fault_log_off_from_a_link",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { faultLog: false, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1, faultLog: false } }, warnings: [] },
  },
  {
    name: "arrive_unseen_off_from_a_link_dropped",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { unseen: false, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1 } }, warnings: [] },
  },
  {
    name: "doors_setting_travels",
    description: "Doors straight through (protocol/02-doors.md): \"Ask at each door\" (`doors`), and that the note on the first card was shown (`doorsNoted`, only true).",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { doors: "ask", doorsNoted: true, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1, doors: "ask", doorsNoted: true } }, warnings: [] },
  },
  {
    name: "doors_setting_keeps_only_its_two_words",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { doors: "never", doorsNoted: false, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1 } }, warnings: [] },
  },
  {
    name: "mouse_note_travels",
    description: "That a visitor was told once that the mouse looks round and which keys bring the menu (protocol/11-the-visitors-console.md): `mouseNoted`, only true.",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { mouseNoted: true, text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1, mouseNoted: true } }, warnings: [] },
  },
  {
    name: "mouse_note_only_as_true",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { mouseNoted: "yes", text: 1.1 } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { text: 1.1 } }, warnings: [] },
  },
  {
    name: "settings_keep_what_is_known_and_in_range",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { music: 7, effects: -2, voices: "loud", bass: 1 }, text: 9, wrist: "ankle", turn: 60, full: "yes", theme: "dark" } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", settings: { sound: { effects: 0, music: 1 }, text: 1.5 } }, warnings: [] },
  },
  {
    name: "settings_with_nothing_readable_are_ignored",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", settings: { theme: "dark" } })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_settings"] },
  },
  {
    name: "on_a_touch_screen",
    value: encodeArrival({ entry: "main-entrance", form: "touch" }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", form: "touch" }, warnings: [] },
  },
  {
    name: "at_a_desk_and_moving_the_intense_way",
    value: encodeArrival({ entry: "main-entrance", form: "desk", moving: "intense" }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", moving: "intense", form: "desk" }, warnings: [] },
  },
  {
    name: "a_form_nobody_knows_is_ignored",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", form: "hologram" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_form"] },
  },
  {
    name: "moving_the_casual_way_is_the_same_as_saying_nothing",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", moving: "casual" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: [] },
  },
  {
    name: "a_way_of_moving_nobody_knows_is_ignored",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", moving: "flying" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_moving"] },
  },
  {
    name: "blocked_people_come_along",
    value: encodeArrival({ entry: "main-entrance", blocked: ["abababababababababababababababababababababababababababababababab", "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd"] }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", blocked: ["abababababababababababababababababababababababababababababababab", "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd"] }, warnings: [] },
  },
  {
    name: "a_block_list_with_anything_but_keys_is_ignored_whole",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", blocked: ["abababababababababababababababababababababababababababababababab", "everyone"] })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_blocked"] },
  },
  {
    name: "a_block_list_too_long_is_ignored_whole",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", blocked: Array.from({ length: 65 }, (_, i) => i.toString(16).padStart(64, "0")) })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_blocked"] },
  },
  {
    name: "joined_with_the_microphone_on",
    value: encodeArrival({ entry: "main-entrance", joined: true, mic: true }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", joined: true, mic: true }, warnings: [] },
  },
  {
    name: "joined_alone",
    value: encodeArrival({ entry: "main-entrance", joined: true }),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance", joined: true }, warnings: [] },
  },
  {
    name: "a_microphone_without_joined_is_ignored",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", mic: true })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_mic"] },
  },
  {
    name: "joined_must_be_a_boolean",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", joined: "yes", mic: true })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_joined", "invalid_mic"] },
  },
  {
    name: "immersive_must_be_a_boolean",
    value: Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", entry: "main-entrance", immersive: "yes" })).toString("base64url"),
    expect: { valid: true, decoded: { v: "nswp/arrival/0.3", entry: "main-entrance" }, warnings: ["invalid_immersive"] },
  },
  { name: "not_base64_json", value: "this-is-not-json", expect: { valid: false, decoded: null, warnings: [] } },
];
for (const v of arrivalVectors) {
  const r = decodeArrival(v.value);
  expectEqual(`arrival/${v.name} valid`, r.ok, v.expect.valid);
  if (r.ok) expectEqual(`arrival/${v.name} decoded`, r.value, v.expect.decoded);
  expectEqual(`arrival/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
}

// ------------------------------------------------- the item a link names
const itemNaddr = (kind: number, identifier: string, relays?: string[]) => encodeNaddr({ kind, pubkey: PK1, identifier, ...(relays ? { relays } : {}) });
const toMuseum = `#to=${encodeNaddr({ kind: WORLD_KIND, pubkey: PK2, identifier: "example-museum" })}`;
const itemLinkVectors = [
  { name: "an_item", fragment: `${toMuseum}&item=${itemNaddr(37303, "tin-mug")}`, item: `37303:${PK1}:tin-mug` },
  { name: "its_relays_left_out", fragment: `${toMuseum}&item=${itemNaddr(37303, "tin-mug", ["wss://elsewhere.example"])}`, item: `37303:${PK1}:tin-mug` },
  { name: "a_world_is_no_item", fragment: `${toMuseum}&item=${itemNaddr(37300, "tin-mug")}`, item: null },
  { name: "a_name_no_item_has", fragment: `${toMuseum}&item=${itemNaddr(37303, "Tin Mug")}`, item: null },
  { name: "not_an_address", fragment: `${toMuseum}&item=https://shop.example/mug`, item: null },
  { name: "none", fragment: toMuseum, item: null },
];
for (const v of itemLinkVectors) {
  const req = parseAirlockFragment(v.fragment);
  expectEqual(`portals/item on a link/${v.name}`, [req?.item ?? null, !!req?.naddr], [v.item, true]);
}

// ---------------------------------------------------------- portals and naddr
const museumNaddr = encodeNaddr({ kind: WORLD_KIND, pubkey: PK1, identifier: "example-museum", relays: ["wss://relay.example"] });
/** A look and its look note's address, as a client says them in its first word. */
const WORD_LOOK = encodeLook({ ...generatedLook("guest-word-look"), light: "#47f561" }, "guest-word-look");
const WORD_AVATAR = encodeNaddr({ kind: 37301, pubkey: PK1, identifier: "default" });
const naddrVectors = [
  { pointer: { kind: WORLD_KIND, pubkey: PK1, identifier: "example-museum", relays: ["wss://relay.example"] }, naddr: museumNaddr },
  { pointer: { kind: WORLD_KIND, pubkey: PK2, identifier: "tiny" }, naddr: encodeNaddr({ kind: WORLD_KIND, pubkey: PK2, identifier: "tiny" }) },
];
for (const v of naddrVectors) expectEqual(`naddr/${v.naddr}`, decodeNaddr(v.naddr), v.pointer);

const portalVectors = [
  { name: "naddr_and_url", portal: { schema: "nswp/portal/0.3", label: "Enter the museum", destination: { naddr: museumNaddr, url: "https://museum.example/world", entry_point: "main-entrance" } }, expect: { valid: true, errors: [] as string[] } },
  { name: "url_only", portal: { schema: "nswp/portal/0.3", label: "Somewhere", destination: { url: "https://unlisted.example/" } }, expect: { valid: true, errors: [] } },
  { name: "javascript_url", portal: { schema: "nswp/portal/0.3", label: "Free prize", destination: { url: "javascript:alert(1)" } }, expect: { valid: false, errors: ["url_not_https"] } },
  { name: "no_destination", portal: { schema: "nswp/portal/0.3", label: "Nowhere", destination: {} }, expect: { valid: false, errors: ["missing_field"] } },
];
for (const v of portalVectors) {
  const r = parsePortal(v.portal);
  expectEqual(`portal/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`portal/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
}

// ----------------------------------------------------------------------- looks
const lookSeeds = [PK1, "0000000000000000000000000000000000000000000000000000000000000000", "guest-7f3a91c2", "g0123456789abcdef01234567", "Alice", "alice"];
const generatedVectors = lookSeeds.map((seed) => ({ seed, look: generatedLook(seed), grid: markGrid(generatedLook(seed).mark).map((row) => row.map((on) => (on ? "#" : ".")).join("")) }));
// The same seed in another case is the same person.
expectEqual("look/case", generatedLook("Alice"), generatedLook("alice"));
const inlineVectors = [
  { name: "seed_only", text: '{"s":"guest-7f3a91c2"}', expect: { valid: true, look: generatedLook("guest-7f3a91c2"), warnings: [] as string[] } },
  { name: "with_choices", text: '{"s":"guest-7f3a91c2","head":"tall","light":"#47F561"}', expect: { valid: true, look: { ...generatedLook("guest-7f3a91c2"), head: "tall", light: "#47f561" }, warnings: [] } },
  { name: "unknown_values_keep_the_generated_part", text: '{"s":"guest-7f3a91c2","head":"dragon","color":"red","tail":"long"}', expect: { valid: true, look: generatedLook("guest-7f3a91c2"), warnings: ["unknown_value", "unknown_value"] } },
  { name: "a_mark_is_never_a_choice", text: '{"s":"guest-7f3a91c2","mark":"7fff"}', expect: { valid: true, look: generatedLook("guest-7f3a91c2"), warnings: [] } },
  // The eye and the chest (protocol/05-looks.md, "The eye and the chest"): a word from the lists, or one emoji.
  { name: "eye_and_chest_chosen", text: '{"s":"guest-7f3a91c2","eye":"😀","chest":"mark"}', expect: { valid: true, look: { ...generatedLook("guest-7f3a91c2"), eye: "😀", chest: "mark" }, warnings: [] } },
  { name: "eye_and_chest_not_on_the_lists", text: '{"s":"guest-7f3a91c2","eye":"😀😀","chest":"a photo"}', expect: { valid: true, look: generatedLook("guest-7f3a91c2"), warnings: ["unknown_value", "unknown_value"] } },
  { name: "no_seed", text: '{"head":"tall"}', expect: { valid: false, look: null, warnings: [] } },
  { name: "seed_too_short", text: '{"s":"abc"}', expect: { valid: false, look: null, warnings: [] } },
  { name: "not_an_object", text: "[]", expect: { valid: false, look: null, warnings: [] } },
  { name: "too_long", text: `{"s":"guest-7f3a91c2","x":"${"y".repeat(600)}"}`, expect: { valid: false, look: null, warnings: [] } },
];
for (const v of inlineVectors) {
  const r = decodeLook(v.text);
  expectEqual(`look/${v.name} valid`, r.ok, v.expect.valid);
  if (r.ok) {
    expectEqual(`look/${v.name} look`, r.value.look, v.expect.look);
    expectEqual(`look/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
  }
}
// What a Docent's eye and chest show (`docentScreens`): the order is the same everywhere.
const NOW = T0 * 1000;
const someone = { picture: "https://pictures.example/a.webp", banner: "https://pictures.example/b.webp" };
const screenVectors = [
  { name: "as_generated", look: { eye: "picture", chest: "banner" }, member: someone, shown: {} },
  { name: "nothing_to_show_falls_to_the_mark", look: { eye: "picture", chest: "banner" }, member: {}, shown: {} },
  { name: "a_guest_shows_no_pictures", look: { eye: "picture", chest: "picture" }, member: { ...someone, guest: true }, shown: {} },
  { name: "pictures_off_here", look: { eye: "picture", chest: "banner" }, member: someone, shown: { pictures: false } },
  { name: "emoji_chosen", look: { eye: "🦊", chest: "⭐" }, member: someone, shown: {} },
  { name: "emoji_where_the_chat_is_off", look: { eye: "🦊", chest: "⭐" }, member: someone, shown: { chat: false } },
  { name: "slash_face_beats_the_look", look: { eye: "🦊", chest: "mark" }, member: { ...someone, face: "😎" }, shown: {} },
  { name: "written_just_now_beats_slash_face", look: { eye: "picture", chest: "banner" }, member: { ...someone, face: "😎", written: { emoji: "🎉", until: NOW + 1000 } }, shown: {} },
  { name: "written_a_while_ago", look: { eye: "picture", chest: "banner" }, member: { ...someone, written: { emoji: "🎉", until: NOW - 1 } }, shown: {} },
  { name: "the_chest_shows_their_picture", look: { eye: "mark", chest: "picture" }, member: someone, shown: {} },
  { name: "a_bad_value_is_as_left_out", look: { eye: "photo", chest: "🎉🎉" }, member: someone, shown: {} },
].map((v) => ({ ...v, now: NOW, expect: docentScreens(v.look, v.member, NOW, v.shown) }));
const screenOf = (name: string) => screenVectors.find((v) => v.name === name)!.expect;
expectEqual("screens/as_generated", screenOf("as_generated"), { eye: { shows: "picture" }, chest: { shows: "banner" } });
expectEqual("screens/mark", [screenOf("nothing_to_show_falls_to_the_mark"), screenOf("a_guest_shows_no_pictures"), screenOf("pictures_off_here")], Array(3).fill({ eye: { shows: "mark" }, chest: { shows: "mark" } }));
expectEqual("screens/emoji", [screenOf("emoji_chosen"), screenOf("emoji_where_the_chat_is_off")], [{ eye: { shows: "emoji", emoji: "🦊" }, chest: { shows: "emoji", emoji: "⭐" } }, { eye: { shows: "mark" }, chest: { shows: "mark" } }]);
expectEqual("screens/order", [screenOf("slash_face_beats_the_look").eye, screenOf("written_just_now_beats_slash_face").eye, screenOf("written_a_while_ago").eye], [{ shows: "emoji", emoji: "😎" }, { shows: "emoji", emoji: "🎉" }, { shows: "picture" }]);
expectEqual("screens/bad", screenOf("a_bad_value_is_as_left_out"), { eye: { shows: "picture" }, chest: { shows: "banner" } });
// An avatar event is read against its author's key: copied tags come out with the copier's mark.
const avatarTags = buildAvatarEvent({ look: { ...generatedLook(PK1), head: "wedge", accessory: "halo" }, createdAt: T0 }).tags;
const avatarVectors = ["0000000000000000000000000000000000000000000000000000000000000001", PK1].map((pubkey) => {
  const r = parseAvatarEvent({ kind: 37301, tags: avatarTags, pubkey });
  if (!r.ok) throw new Error("avatar vector failed to parse");
  return { pubkey, event: { kind: 37301, created_at: T0, tags: avatarTags, content: "" }, expect: { look: r.value.look } };
});
expectEqual("avatar/copied keeps the copier's mark", avatarVectors[0]!.expect.look.mark, markFor(avatarVectors[0]!.pubkey));
expectEqual("avatar/chosen parts survive", [avatarVectors[0]!.expect.look.head, avatarVectors[0]!.expect.look.accessory], ["wedge", "halo"]);
// The model tier: what a look note's `model` names, and how tall it is drawn, within the kit's limits and a world's.
const LOOK_SHA = "c".repeat(64);
const modelNote = (tags: string[][]) => ({ kind: 37301, tags: [["d", "default"], ...tags] });
const lookModelVectors = [
  { name: "vrm_with_height_and_picture", note: modelNote([["model", "https://files.example/look.vrm", "vrm", LOOK_SHA], ["height", "1.92"], ["thumb", "https://files.example/look.webp", LOOK_SHA]]) },
  { name: "glb_too_tall_held_to_the_most", note: modelNote([["model", "https://files.example/look.glb", "glb", LOOK_SHA], ["height", "3.4"]]) },
  { name: "no_height_is_standard", note: modelNote([["model", "https://files.example/look.vrm", "vrm", LOOK_SHA]]) },
  { name: "a_thumb_without_a_hash_is_dropped", note: modelNote([["model", "https://files.example/look.vrm", "vrm", LOOK_SHA], ["thumb", "https://files.example/look.webp"]]) },
  { name: "simple_look_has_no_model", note: modelNote([["simple", "head", "tall"]]) },
  { name: "plain_http_is_refused", note: modelNote([["model", "http://files.example/look.vrm", "vrm", LOOK_SHA]]) },
  { name: "unknown_format_is_refused", note: modelNote([["model", "https://files.example/look.fbx", "fbx", LOOK_SHA]]) },
  { name: "no_hash_is_refused", note: modelNote([["model", "https://files.example/look.vrm", "vrm"]]) },
].map((v) => ({ ...v, expect: readLookModel(v.note) }));
expectEqual("look-model/too tall", lookModelVectors[1]!.expect?.height, LOOK_HEIGHT.most);
expectEqual("look-model/simple", lookModelVectors[4]!.expect, null);
const lookHeightVectors = [
  { asked: "1.72", world: null, expect: 0 },
  { asked: "0.3", world: null, expect: 0 },
  { asked: "9", world: null, expect: 0 },
  { asked: "tall", world: null, expect: 0 },
  { asked: "2.4", world: [1.5, 2], expect: 0 },
  { asked: "1.1", world: [1.5, 2], expect: 0 },
  { asked: "2.4", world: [0.1, 9], expect: 0 },
  { asked: "2.4", world: [3, 4], expect: 0 },
].map((v) => ({ ...v, expect: lookHeight(v.asked, (v.world ?? undefined) as [number, number] | undefined) }));

// ----------------------------------------------------------------------- lists
const W1 = `37300:${PK1}:example-museum`;
const W2 = `37300:${PK2}:grove`;
const baseList = { d: "quiet-places", title: "Quiet places", description: "Worlds worth sitting down in.", worlds: [W1, W2], createdAt: T0 };
const listWith = (f: (tags: string[][]) => string[][]): EventTemplate => {
  const t = buildListEvent(baseList);
  return { ...t, tags: f(t.tags) };
};
type ListVector = { name: string; description: string; event: unknown; expect: { valid: boolean; signatureValid: boolean | null; errors: string[]; warnings: string[]; title?: string; worlds?: string[] | { count: number; last: string } } };
const manyWorlds = Array.from({ length: 201 }, (_, i) => `37300:${PK1}:w${i}`);
const listVectors: ListVector[] = [
  { name: "valid", description: "A signed list of two worlds.", event: sign(buildListEvent(baseList)), expect: { valid: true, signatureValid: true, errors: [], warnings: [], title: "Quiet places", worlds: [W1, W2] } },
  { name: "empty", description: "A list with no worlds is a list. It shows nothing.", event: buildListEvent({ ...baseList, worlds: [] }), expect: { valid: true, signatureValid: null, errors: [], warnings: [], title: "Quiet places", worlds: [] } },
  { name: "no_title_uses_d", description: "Without a title, the list goes by its d.", event: listWith((t) => t.filter((x) => x[0] !== "title")), expect: { valid: true, signatureValid: null, errors: [], warnings: [], title: "quiet-places", worlds: [W1, W2] } },
  {
    name: "other_things_are_passed_over",
    description: "A curation set can hold articles, notes and anything else. A reader keeps the worlds, in order, and says nothing about the rest.",
    event: listWith((t) => [...t, ["a", `30023:${PK1}:an-article`], ["e", "0".repeat(64)], ["a", "not a coordinate"], ["a", `37300:${PK1}:`], ["a", `37300:${PK2}:arcade`, "wss://relay.example"]]),
    expect: { valid: true, signatureValid: null, errors: [], warnings: [], title: "Quiet places", worlds: [W1, W2, `37300:${PK2}:arcade`] },
  },
  { name: "a_world_counts_once", description: "A world named twice keeps its first place.", event: listWith((t) => [...t, ["a", W1]]), expect: { valid: true, signatureValid: null, errors: [], warnings: [], title: "Quiet places", worlds: [W1, W2] } },
  {
    name: "too_many_worlds",
    description: "A reader stops at 200 worlds and says so.",
    event: buildListEvent({ ...baseList, worlds: manyWorlds }),
    expect: { valid: true, signatureValid: null, errors: [], warnings: ["too_many_worlds"], title: "Quiet places", worlds: { count: 200, last: manyWorlds[199]! } },
  },
  { name: "long_title_is_cut", description: "A title past 200 characters is cut, not refused.", event: listWith((t) => t.map((x) => (x[0] === "title" ? ["title", "T".repeat(260)] : x))), expect: { valid: true, signatureValid: null, errors: [], warnings: ["value_too_long"], title: "T".repeat(200), worlds: [W1, W2] } },
  { name: "missing_d", description: "No d: the list has no name to follow it by.", event: listWith((t) => t.filter((x) => x[0] !== "d")), expect: { valid: false, signatureValid: null, errors: ["missing_tag"], warnings: [] } },
  { name: "wrong_kind", description: "A follow set (kind 30000) is not a list of worlds.", event: { ...buildListEvent(baseList), kind: 30000 }, expect: { valid: false, signatureValid: null, errors: ["wrong_kind"], warnings: [] } },
];
for (const v of listVectors) {
  const r = parseListEvent(v.event);
  expectEqual(`list/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`list/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  expectEqual(`list/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
  expectEqual(`list/${v.name} signature`, (v.event as { sig?: string }).sig ? verifyEvent(v.event) : null, v.expect.signatureValid);
  if (r.ok) {
    expectEqual(`list/${v.name} title`, r.value.title, v.expect.title);
    const w = v.expect.worlds;
    if (Array.isArray(w)) expectEqual(`list/${v.name} worlds`, r.value.worlds, w);
    else expectEqual(`list/${v.name} worlds`, { count: r.value.worlds.length, last: r.value.worlds.at(-1) }, w);
  }
}
// Choosing a list from the copies relays gave (protocol/08-lists.md, "Following one"): the newest from the
// curator's key, after leaving out any dated more than 600 seconds ahead of the reader's clock.
const LIST_NOW = T0 + 86400;
const LIST_AT = `30004:${PK1}:quiet-places`;
const copyAt = (createdAt: number, key = KEY1, title = "Quiet places") => sign(buildListEvent({ ...baseList, title, createdAt }), key);
const listToday = copyAt(LIST_NOW - 100);
const listAhead600 = copyAt(LIST_NOW + 600, KEY1, "Quiet places, ten minutes ahead");
const listAhead601 = copyAt(LIST_NOW + 601, KEY1, "Quiet places, a second too far ahead");
const listNextYear = copyAt(LIST_NOW + 365 * 86400, KEY1, "Quiet places, from next year");
const listYesterday = copyAt(LIST_NOW - 86400, KEY1, "Quiet places, yesterday");
const listOtherKey = copyAt(LIST_NOW, KEY2, "Quiet places, by someone else");
const tiedA = copyAt(LIST_NOW - 50, KEY1, "Tied, one");
const tiedB = copyAt(LIST_NOW - 50, KEY1, "Tied, two");
const tiedFirst = tiedA.id < tiedB.id ? tiedA : tiedB;
const forged = { ...copyAt(LIST_NOW - 10, KEY1, "Quiet places, altered"), tags: [["d", "quiet-places"], ["title", "Altered after signing"]] };
// Signed with two d tags, the first of them the list's own: a reader that takes the first d would choose it.
const twoNames = (() => {
  const t = buildListEvent({ ...baseList, title: "Quiet places, under two names", createdAt: LIST_NOW - 5 });
  const at = t.tags.findIndex((x) => x[0] === "d");
  return sign({ ...t, tags: [...t.tags.slice(0, at + 1), ["d", "loud-places"], ...t.tags.slice(at + 1)] });
})();
type ListChoiceVector = { name: string; description: string; coordinate: string; now: number; events: unknown[]; expect: { chosen: string | null; title?: string; futureDated: string[] } };
const listChoiceVectors: ListChoiceVector[] = [
  { name: "exactly_600_seconds_ahead_is_read", description: "A copy dated exactly 600 seconds ahead of the reader's clock is chosen.", coordinate: LIST_AT, now: LIST_NOW, events: [listToday, listAhead600], expect: { chosen: listAhead600.id, title: "Quiet places, ten minutes ahead", futureDated: [] } },
  { name: "601_seconds_ahead_is_left_out", description: "A copy dated 601 seconds ahead is left out before choosing, and said; the copy before it stands.", coordinate: LIST_AT, now: LIST_NOW, events: [listToday, listAhead601], expect: { chosen: listToday.id, title: "Quiet places", futureDated: [listAhead601.id] } },
  { name: "only_a_future_copy", description: "With nothing but a copy dated too far ahead, there is no list yet, and the reader says why.", coordinate: LIST_AT, now: LIST_NOW, events: [listAhead601], expect: { chosen: null, futureDated: [listAhead601.id] } },
  { name: "a_future_copy_beside_a_current_one", description: "A copy signed with a clock a year fast leaves the honest current copy standing.", coordinate: LIST_AT, now: LIST_NOW, events: [listNextYear, listYesterday, listToday], expect: { chosen: listToday.id, title: "Quiet places", futureDated: [listNextYear.id] } },
  { name: "another_key_is_not_the_list", description: "A newer copy under the same d from another key is passed over: the coordinate fixes the key.", coordinate: LIST_AT, now: LIST_NOW, events: [listToday, listOtherKey], expect: { chosen: listToday.id, title: "Quiet places", futureDated: [] } },
  { name: "a_bad_signature_is_passed_over", description: "A newer copy whose signature doesn't check is passed over.", coordinate: LIST_AT, now: LIST_NOW, events: [listYesterday, forged], expect: { chosen: listYesterday.id, title: "Quiet places, yesterday", futureDated: [] } },
  { name: "two_d_tags_are_passed_over", description: "A newer, signed copy with two d tags (the first of them the list's) is passed over: a copy must have exactly one. The older copy stands.", coordinate: LIST_AT, now: LIST_NOW, events: [listYesterday, twoNames], expect: { chosen: listYesterday.id, title: "Quiet places, yesterday", futureDated: [] } },
  { name: "a_tie_goes_to_the_smallest_id", description: "Two copies with the same created_at: the one with the smaller id (NIP-01).", coordinate: LIST_AT, now: LIST_NOW, events: [tiedA, tiedB], expect: { chosen: tiedFirst.id, title: tiedFirst === tiedA ? "Tied, one" : "Tied, two", futureDated: [] } },
];
for (const v of listChoiceVectors) {
  const r = resolveList(v.events, { coordinate: v.coordinate, now: v.now });
  expectEqual(`list-choice/${v.name} chosen`, r.id, v.expect.chosen);
  expectEqual(`list-choice/${v.name} futureDated`, r.futureDated, v.expect.futureDated);
  if (v.expect.title !== undefined) expectEqual(`list-choice/${v.name} title`, r.list?.title, v.expect.title);
}
expectEqual("list/kind", buildListEvent(baseList).kind, CURATION_SET_KIND);
expectEqual("list/coordinate", parseListEvent(sign(buildListEvent(baseList))).ok && (parseListEvent(sign(buildListEvent(baseList))) as { value: { coordinate?: string } }).value.coordinate, `30004:${PK1}:quiet-places`);

// ---------------------------------------------------------------------- passes
const MUSEUM = "https://museum.example";
const goodPass = sign(buildRoomPass({ session: PK3, origin: `${MUSEUM}/world`, name: "Alice", createdAt: T0 }));
const rawPass = (tags: string[][], kind = 27300): NostrEvent => sign({ kind, created_at: T0, tags, content: "" });
const passTags = (over: Record<string, string | null> = {}): string[][] =>
  Object.entries({ "nswp:session": PK3, "nswp:origin": MUSEUM, expiration: String(T0 + 4 * 3600), ...over }).flatMap(([k, v]) => (v === null ? [] : [[k, v]]));
// A device's own key: key 2 is a headset's, which key 1, the identity on the phone, lets make passes at the museum.
const deviceGrant = sign(buildDeviceGrant({ device: PK2, origin: MUSEUM, label: "Meta Quest Browser", createdAt: T0 - 3600 }));
const devicePass = sign(buildRoomPass({ session: PK3, origin: MUSEUM, name: "Alice", createdAt: T0 }), KEY2);
type PassVector = { name: string; description: string; event: unknown; origin: string; now: number; session?: string; device?: unknown; devicesOut?: [string, number][]; expect: { valid: boolean; errors: string[]; warnings: string[]; pubkey?: string; name?: string; picture?: string; banner?: string; about?: string; guest?: boolean; device?: string } };
const passVectors: PassVector[] = [
  { name: "valid", description: "Key 1 says the session key speaks for it at the museum, for four hours.", event: goodPass, origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice" } },
  { name: "valid_without_a_name", description: "A name is optional. Without one a reader shows the key.", event: sign(buildRoomPass({ session: PK3, origin: MUSEUM, createdAt: T0 })), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "" } },
  {
    name: "name_is_tidied",
    description: "A name with line breaks, a hidden separator and more than 48 characters is tidied, not refused.",
    event: rawPass([...passTags(), ["name", `  Ali\u2028ce\n\n  Smith ${"x".repeat(60)}`]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: ["name_cleaned"], pubkey: PK1, name: `Ali ce Smith ${"x".repeat(35)}` },
  },
  {
    name: "with_a_picture",
    description: "A picture is where the visitor's own profile keeps theirs: an https address, signed with everything else.",
    event: sign(buildRoomPass({ session: PK3, origin: MUSEUM, name: "Alice", picture: "https://pictures.example/alice.webp", createdAt: T0 })),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", picture: "https://pictures.example/alice.webp" },
  },
  {
    name: "a_picture_that_cannot_be_fetched_is_ignored",
    description: "Anything but an https address is no picture at all. The pass still stands.",
    event: rawPass([...passTags(), ["name", "Alice"], ["picture", "javascript:alert(1)"]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: ["picture_ignored"], pubkey: PK1, name: "Alice", picture: "" },
  },
  {
    name: "with_a_banner",
    description: "A banner is where the visitor's own profile keeps theirs, by the rules of a picture: an https address, signed with everything else. The Docent shows it on its chest.",
    event: sign(buildRoomPass({ session: PK3, origin: MUSEUM, name: "Alice", banner: "https://pictures.example/alice-banner.webp", createdAt: T0 })),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", banner: "https://pictures.example/alice-banner.webp" },
  },
  {
    name: "a_banner_that_cannot_be_fetched_is_ignored",
    description: "Anything but an https address is no banner at all. The pass still stands.",
    event: rawPass([...passTags(), ["name", "Alice"], ["banner", "http://pictures.example/plain.webp"]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: ["banner_ignored"], pubkey: PK1, name: "Alice", banner: "" },
  },
  {
    name: "with_a_few_words_about_them",
    description: "What they wrote about themselves in their profile: their own words, signed with everything else.",
    event: sign(buildRoomPass({ session: PK3, origin: MUSEUM, name: "Alice", about: "Keeper of the east wing. Ask me about the clocks.", createdAt: T0 })),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", about: "Keeper of the east wing. Ask me about the clocks." },
  },
  {
    name: "what_they_wrote_is_tidied",
    description: "Line breaks, something that would reverse the text, and more than 280 characters: tidied and cut short, not refused.",
    event: rawPass([...passTags(), ["name", "Alice"], ["about", `Hello\n\nthere ${String.fromCodePoint(0x202e)}friend ${"y".repeat(400)}`]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: ["about_cleaned"], pubkey: PK1, name: "Alice", about: `Hello there friend ${"y".repeat(261)}` },
  },
  {
    name: "a_guest",
    description: "A guest account's pass: its sign-in address made the key, not yet secured. It names nobody; a reader calls them \"Guest\" and four digits of the key.",
    event: rawPass([...passTags(), ["nswp:guest", "1"]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "", guest: true },
  },
  {
    name: "not_a_guest",
    description: "Anything but \"1\" says nothing: an account's pass, as one with no such tag.",
    event: rawPass([...passTags(), ["name", "Alice"], ["nswp:guest", "yes"]]),
    origin: MUSEUM,
    now: T0 + 60,
    session: PK3,
    expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", guest: false },
  },
  { name: "another_site", description: "A pass made for the museum is worth nothing anywhere else.", event: goodPass, origin: "https://other.example", now: T0 + 60, session: PK3, expect: { valid: false, errors: ["origin_mismatch"], warnings: [] } },
  { name: "another_session_key", description: "A member showing someone else's pass: it names a session key they aren't using.", event: goodPass, origin: MUSEUM, now: T0 + 60, session: PK2, expect: { valid: false, errors: ["session_mismatch"], warnings: [] } },
  { name: "expired", description: "Five hours on.", event: goodPass, origin: MUSEUM, now: T0 + 5 * 3600, session: PK3, expect: { valid: false, errors: ["pass_expired"], warnings: [] } },
  { name: "lives_too_long", description: "Thirteen hours is more than a pass may claim.", event: rawPass(passTags({ expiration: String(T0 + 13 * 3600) })), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["ttl_too_long"], warnings: [] } },
  { name: "dated_in_the_future", description: "Read ten minutes before it says it was signed.", event: goodPass, origin: MUSEUM, now: T0 - 600, session: PK3, expect: { valid: false, errors: ["created_in_future"], warnings: [] } },
  { name: "changed_after_signing", description: "The name was edited, so the signature no longer holds.", event: { ...goodPass, tags: goodPass.tags.map((t) => (t[0] === "name" ? ["name", "Mallory"] : t)) }, origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["bad_signature"], warnings: [] } },
  { name: "wrong_kind", description: "An entry assertion's kind is not a pass.", event: rawPass(passTags(), 27235), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["wrong_kind"], warnings: [] } },
  { name: "names_itself", description: "The session key must be a throwaway, never the identity key.", event: rawPass(passTags({ "nswp:session": PK1 })), origin: MUSEUM, now: T0 + 60, expect: { valid: false, errors: ["invalid_session"], warnings: [] } },
  { name: "no_session_key", description: "A pass that speaks for no key.", event: rawPass(passTags({ "nswp:session": null })), origin: MUSEUM, now: T0 + 60, expect: { valid: false, errors: ["missing_tag"], warnings: [] } },
  // A device's own key ("A device's own key"): key 2 is the headset's, key 1 the identity on the phone.
  { name: "made_by_a_device", description: "Key 2, a headset's own key, made the pass; key 1's grant says key 2 may make passes at the museum. It is key 1's pass, made by key 2.", event: devicePass, device: deviceGrant, origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", device: PK2 } },
  { name: "a_device_for_a_family", description: "The grant is for a family of sites, https://*.museum.example: a world on one of its sites takes it.", event: sign(buildRoomPass({ session: PK3, origin: "https://east.museum.example", name: "Alice", createdAt: T0 }), KEY2), device: sign(buildDeviceGrant({ device: PK2, origin: "https://*.museum.example", createdAt: T0 - 3600 })), origin: "https://east.museum.example", now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", device: PK2 } },
  { name: "a_device_without_its_grant", description: "The same pass with no grant beside it: it is key 2's own pass, a stranger's. A reader that doesn't know device grants reads every device pass so.", event: devicePass, origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK2, name: "Alice", device: "" } },
  { name: "a_device_for_another_site", description: "Key 1 let key 2 make passes at another site, not here.", event: devicePass, device: sign(buildDeviceGrant({ device: PK2, origin: "https://other.example", createdAt: T0 - 3600 })), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["device_origin_mismatch"], warnings: [] } },
  { name: "a_family_doesnt_reach_its_neighbour", description: "A grant for https://*.museum.example says nothing at https://notmuseum.example.", event: sign(buildRoomPass({ session: PK3, origin: "https://notmuseum.example", createdAt: T0 }), KEY2), device: sign(buildDeviceGrant({ device: PK2, origin: "https://*.museum.example", createdAt: T0 - 3600 })), origin: "https://notmuseum.example", now: T0 + 60, session: PK3, expect: { valid: false, errors: ["device_origin_mismatch"], warnings: [] } },
  { name: "a_grant_for_another_device", description: "Key 1 granted some other device: the key that made this pass isn't the one the grant names.", event: devicePass, device: sign(buildDeviceGrant({ device: PK3, origin: MUSEUM, createdAt: T0 - 3600 })), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["device_mismatch"], warnings: [] } },
  { name: "a_grant_run_out", description: "Thirty-one days after it was made: the grant has run out, so the pass speaks for nobody.", event: sign(buildRoomPass({ session: PK3, origin: MUSEUM, createdAt: T0 + 31 * 86400 }), KEY2), device: deviceGrant, origin: MUSEUM, now: T0 + 31 * 86400 + 60, session: PK3, expect: { valid: false, errors: ["device_grant_expired"], warnings: [] } },
  { name: "a_grant_too_long", description: "A grant may last thirty days at most; this one claims sixty.", event: devicePass, device: sign({ kind: 27305, created_at: T0 - 3600, tags: [["nswp:device", PK2], ["nswp:origin", MUSEUM], ["expiration", String(T0 - 3600 + 60 * 86400)]], content: "" }), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["device_ttl_too_long"], warnings: [] } },
  { name: "a_grant_naming_the_identity", description: "A grant can't name the identity key as the device.", event: goodPass, device: sign({ kind: 27305, created_at: T0 - 3600, tags: [["nswp:device", PK1], ["nswp:origin", MUSEUM], ["expiration", String(T0 + 86400)]], content: "" }), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["bad_device_grant"], warnings: [] } },
  { name: "a_pass_is_not_a_grant", description: "What came as the grant is a pass, of kind 27300.", event: devicePass, device: goodPass, origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["bad_device_grant"], warnings: [] } },
  { name: "a_device_signed_out", description: "Key 1's list of devices signed out names key 2, before a time after the grant was made: its passes speak for nobody.", event: devicePass, device: deviceGrant, devicesOut: [[PK2, T0]], origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: false, errors: ["device_signed_out"], warnings: [] } },
  { name: "a_pass_outliving_its_grant", description: "Key 1's grant runs out two hours after the pass was made, and the pass would last four: the pass holds until the grant runs out, and no longer.", event: devicePass, device: sign(buildDeviceGrant({ device: PK2, origin: MUSEUM, createdAt: T0 - 3600, ttlSec: 3 * 3600 })), origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", device: PK2, expiresAt: T0 + 2 * 3600 } },
  { name: "a_device_granted_again", description: "Key 2 was signed out before a time, and granted again after it: the new grant holds.", event: devicePass, device: deviceGrant, devicesOut: [[PK2, T0 - 7200]], origin: MUSEUM, now: T0 + 60, session: PK3, expect: { valid: true, errors: [], warnings: [], pubkey: PK1, name: "Alice", device: PK2 } },
];
for (const v of passVectors) {
  const r = verifyRoomPass(v.event, { origin: v.origin, now: v.now, ...(v.session ? { session: v.session } : {}), ...(v.device !== undefined ? { device: v.device } : {}), ...(v.devicesOut ? { devicesOut: new Map(v.devicesOut) } : {}) });
  expectEqual(`pass/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`pass/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  expectEqual(`pass/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
  if (r.ok) expectEqual(`pass/${v.name} who`, [r.value.pubkey, r.value.name], [v.expect.pubkey, v.expect.name]);
  if (r.ok && v.expect.picture !== undefined) expectEqual(`pass/${v.name} picture`, r.value.picture, v.expect.picture);
  if (r.ok && v.expect.banner !== undefined) expectEqual(`pass/${v.name} banner`, r.value.banner, v.expect.banner);
  if (r.ok && v.expect.about !== undefined) expectEqual(`pass/${v.name} about`, r.value.about, v.expect.about);
  if (r.ok && v.expect.guest !== undefined) expectEqual(`pass/${v.name} guest`, r.value.guest, v.expect.guest);
  if (r.ok && v.expect.device !== undefined) expectEqual(`pass/${v.name} device`, r.value.device, v.expect.device);
  if (r.ok && v.expect.expiresAt !== undefined) expectEqual(`pass/${v.name} expiresAt`, r.value.expiresAt, v.expect.expiresAt);
}

// ---------------------------------------------------------------------- devices signed out
const outList = (devices: { device: string; before: number }[], key = KEY1) => sign(buildDevicesOut({ devices, createdAt: T0 }), key);
type DevicesOutVector = { name: string; description: string; event: unknown; identity: string; expect: { valid: boolean; errors: string[]; warnings: string[]; out?: [string, number][] } };
const devicesOutVectors: DevicesOutVector[] = [
  { name: "one_device_out", description: "Key 1 signs out key 2: its grants made before T0 are refused.", event: outList([{ device: PK2, before: T0 }]), identity: PK1, expect: { valid: true, errors: [], warnings: [], out: [[PK2, T0]] } },
  { name: "the_latest_time_for_a_device", description: "A device named twice is out before the later of its times.", event: outList([{ device: PK2, before: T0 - 100 }, { device: PK2, before: T0 }]), identity: PK1, expect: { valid: true, errors: [], warnings: [], out: [[PK2, T0]] } },
  { name: "an_entry_that_cant_be_read", description: "An entry that isn't a key and a time is passed over; the rest stand.", event: sign({ kind: 37312, created_at: T0, tags: [["d", "nswp-devices-out"], ["nswp:device", "not-a-key", "1"], ["nswp:device", PK2, "soon"], ["nswp:device", PK3, String(T0)]], content: "" }), identity: PK1, expect: { valid: true, errors: [], warnings: ["entry_ignored"], out: [[PK3, T0]] } },
  { name: "someone_elses_list", description: "Key 2's list says nothing about key 1's devices.", event: outList([{ device: PK3, before: T0 }], KEY2), identity: PK1, expect: { valid: false, errors: ["not_theirs"], warnings: [] } },
  { name: "another_d", description: "A list under another d is not the devices signed out.", event: sign({ kind: 37312, created_at: T0, tags: [["d", "something-else"], ["nswp:device", PK2, String(T0)]], content: "" }), identity: PK1, expect: { valid: false, errors: ["wrong_d"], warnings: [] } },
];
for (const v of devicesOutVectors) {
  const r = parseDevicesOut(v.event, v.identity);
  expectEqual(`devices-out/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`devices-out/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  expectEqual(`devices-out/${v.name} warnings`, codes(r.warnings), [...v.expect.warnings].sort());
  if (r.ok && v.expect.out) expectEqual(`devices-out/${v.name} out`, [...r.value.entries()].sort(), [...v.expect.out].sort());
}

// ---------------------------------------------------------------------- grants
// Key 1 owns a Bridge whose key is key 2; the session key is the throwaway.
const goodGrant = sign(buildBridgeGrant({ session: PK3, bridge: PK2, createdAt: T0 }));
const rawGrant = (tags: string[][], kind = 27302, key = KEY1): NostrEvent => sign({ kind, created_at: T0, tags, content: "" }, key);
const grantTags = (over: Record<string, string | null> = {}): string[][] =>
  Object.entries({ "nswp:session": PK3, "nswp:bridge": PK2, expiration: String(T0 + 300), ...over }).flatMap(([k, v]) => (v === null ? [] : [[k, v]]));
type GrantVector = { name: string; description: string; event: unknown; owner: string; bridge: string; session: string; now: number; seen?: string[]; expect: { valid: boolean; errors: string[]; code?: string } };
const grantAt = { owner: PK1, bridge: PK2, session: PK3, now: T0 + 30 };
const grantVectors: GrantVector[] = [
  { name: "valid", description: "Key 1 says the session key may open a terminal on its Bridge (key 2), for five minutes.", event: goodGrant, ...grantAt, expect: { valid: true, errors: [], code: grantCode(goodGrant.id) } },
  { name: "not_the_owner", description: "Signed correctly, by somebody who isn't this Bridge's owner. This is the second key that is refused.", event: rawGrant(grantTags({ "nswp:session": PK3 }), 27302, KEY2), ...grantAt, bridge: PK2, expect: { valid: false, errors: ["not_owner"] } },
  { name: "another_bridge", description: "A grant for a different computer.", event: rawGrant(grantTags({ "nswp:bridge": PK1.replace(/^../, "ff") })), ...grantAt, expect: { valid: false, errors: ["bridge_mismatch"] } },
  { name: "another_session_key", description: "Sent by a key the grant doesn't name: someone replaying a grant they overheard.", event: goodGrant, ...grantAt, session: PK1.replace(/^../, "ee"), expect: { valid: false, errors: ["session_mismatch"] } },
  { name: "expired", description: "Six minutes on.", event: goodGrant, ...grantAt, now: T0 + 360, expect: { valid: false, errors: ["grant_expired"] } },
  { name: "lives_too_long", description: "An hour is more than a grant may claim.", event: rawGrant(grantTags({ expiration: String(T0 + 3600) })), ...grantAt, expect: { valid: false, errors: ["ttl_too_long"] } },
  { name: "dated_in_the_future", description: "Read ten minutes before it says it was signed.", event: goodGrant, ...grantAt, now: T0 - 600, expect: { valid: false, errors: ["created_in_future"] } },
  { name: "used_before", description: "The same grant, a second time.", event: goodGrant, ...grantAt, seen: [goodGrant.id], expect: { valid: false, errors: ["grant_reused"] } },
  { name: "changed_after_signing", description: "The Bridge's key was swapped, so the signature no longer holds.", event: { ...goodGrant, tags: goodGrant.tags.map((t) => (t[0] === "nswp:bridge" ? ["nswp:bridge", PK1] : t)) }, ...grantAt, expect: { valid: false, errors: ["bad_signature"] } },
  { name: "a_pass_is_not_a_grant", description: "The pass a world is handed, signed by the owner for this very session key. It opens nothing.", event: sign(buildRoomPass({ session: PK3, origin: "https://museum.example", createdAt: T0, ttlSec: 300 })), ...grantAt, expect: { valid: false, errors: ["missing_tag", "names_a_site", "wrong_kind"] } },
  { name: "names_a_site", description: "A grant's kind and tags with a site added: something made to pass as both.", event: rawGrant([...grantTags(), ["nswp:origin", "https://museum.example"]]), ...grantAt, expect: { valid: false, errors: ["names_a_site"] } },
  { name: "names_the_owner", description: "The session key must be a throwaway, never the owner's key.", event: rawGrant(grantTags({ "nswp:session": PK1 })), ...grantAt, session: PK1, expect: { valid: false, errors: ["invalid_session"] } },
  { name: "no_bridge", description: "A grant that names no computer.", event: rawGrant(grantTags({ "nswp:bridge": null })), ...grantAt, expect: { valid: false, errors: ["missing_tag"] } },
];
for (const v of grantVectors) {
  const r = verifyBridgeGrant(v.event, { owner: v.owner, bridge: v.bridge, session: v.session, now: v.now, ...(v.seen ? { seen: new Set(v.seen) } : {}) });
  expectEqual(`grant/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`grant/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
}
// And the other way: a grant is worth nothing to a world.
expectEqual("grant/as a pass", verifyRoomPass(goodGrant, { origin: "https://museum.example", session: PK3, now: T0 + 30 }).ok, false);
const grantTopic = { bridge: PK2, topic: bridgeTopic(PK2) };

// A world of the owner's own: key 1 is building the world at WORLD, and told its Bridge (key 2) so.
const WORLD = "https://my-world.example";
const DEV = "http://127.0.0.1:5173";
const goodWorldGrant = sign(buildWorldGrant({ session: PK3, bridge: PK2, world: `${WORLD}/rooms/one?x=1`, createdAt: T0 }));
const rawWorldGrant = (tags: string[][], kind = 27303, key = KEY1): NostrEvent => sign({ kind, created_at: T0, tags, content: "" }, key);
const worldTags = (over: Record<string, string | null> = {}): string[][] =>
  Object.entries({ "nswp:session": PK3, "nswp:bridge": PK2, "nswp:world": WORLD, expiration: String(T0 + 8 * 3600), ...over }).flatMap(([k, v]) => (v === null ? [] : [[k, v]]));
type WorldGrantVector = { name: string; description: string; event: unknown; owner: string; bridge: string; session: string; worlds: string[]; now: number; expect: { valid: boolean; errors: string[]; world?: string } };
const worldAt = { owner: PK1, bridge: PK2, session: PK3, worlds: [WORLD, DEV], now: T0 + 30 };
const worldGrantVectors: WorldGrantVector[] = [
  { name: "valid", description: "Key 1 says the session key may open terminals on its Bridge from the world it is building, for eight hours. The world is named by its origin, whatever page was given.", event: goodWorldGrant, ...worldAt, expect: { valid: true, errors: [], world: WORLD } },
  { name: "valid_again", description: "The same grant, an hour on: it is good until it expires, so a refresh doesn't end the work.", event: goodWorldGrant, ...worldAt, now: T0 + 3600, expect: { valid: true, errors: [], world: WORLD } },
  { name: "valid_on_this_computer", description: "A world still being built, served from the owner's own machine.", event: sign(buildWorldGrant({ session: PK3, bridge: PK2, world: DEV, createdAt: T0 })), ...worldAt, expect: { valid: true, errors: [], world: DEV } },
  { name: "a_world_it_was_not_told_about", description: "Signed by the owner, for a world this Bridge was never started with. The owner's signature is not enough: the computer has to have been told too.", event: goodWorldGrant, ...worldAt, worlds: [DEV], expect: { valid: false, errors: ["world_not_allowed"] } },
  { name: "told_about_no_worlds", description: "A Bridge started without any world honours none.", event: goodWorldGrant, ...worldAt, worlds: [], expect: { valid: false, errors: ["world_not_allowed"] } },
  { name: "not_the_owner", description: "Somebody else's key, for a world the Bridge does know.", event: rawWorldGrant(worldTags(), 27303, KEY2), ...worldAt, expect: { valid: false, errors: ["not_owner"] } },
  { name: "another_session_key", description: "Sent by a key the grant doesn't name.", event: goodWorldGrant, ...worldAt, session: PK1.replace(/^../, "ee"), expect: { valid: false, errors: ["session_mismatch"] } },
  { name: "expired", description: "Nine hours on.", event: goodWorldGrant, ...worldAt, now: T0 + 9 * 3600, expect: { valid: false, errors: ["grant_expired"] } },
  { name: "lives_too_long", description: "A day is more than a world grant may claim.", event: rawWorldGrant(worldTags({ expiration: String(T0 + 24 * 3600) })), ...worldAt, expect: { valid: false, errors: ["ttl_too_long"] } },
  { name: "not_an_origin", description: "The world is named by its origin and nothing more.", event: rawWorldGrant(worldTags({ "nswp:world": `${WORLD}/rooms` })), ...worldAt, expect: { valid: false, errors: ["invalid_world"] } },
  { name: "a_plain_site", description: "An unencrypted site that isn't this computer can't be a world to bring a terminal to.", event: rawWorldGrant(worldTags({ "nswp:world": "http://my-world.example" })), ...worldAt, worlds: ["http://my-world.example"], expect: { valid: false, errors: ["invalid_world"] } },
  { name: "a_home_grant_is_not_a_world_grant", description: "The five-minute grant a home uses, sent as if it were one of these.", event: goodGrant, ...worldAt, expect: { valid: false, errors: ["missing_tag", "wrong_kind"] } },
  { name: "a_pass_is_not_a_world_grant", description: "The pass a world is handed when its visitor goes by name.", event: sign(buildRoomPass({ session: PK3, origin: WORLD, createdAt: T0 })), ...worldAt, expect: { valid: false, errors: ["missing_tag", "missing_tag", "names_a_site", "wrong_kind"] } },
];
for (const v of worldGrantVectors) {
  const r = verifyWorldGrant(v.event, { owner: v.owner, bridge: v.bridge, session: v.session, worlds: v.worlds, now: v.now });
  expectEqual(`world-grant/${v.name} valid`, r.ok, v.expect.valid);
  expectEqual(`world-grant/${v.name} errors`, r.ok ? [] : codes(r.errors), [...v.expect.errors].sort());
  if (r.ok) expectEqual(`world-grant/${v.name} world`, r.value.world, v.expect.world);
}
// And each way round: a world grant opens nothing as a home's grant, and is worth nothing as a pass.
expectEqual("world-grant/as a home grant", verifyBridgeGrant(goodWorldGrant, { owner: PK1, bridge: PK2, session: PK3, now: T0 + 30 }).ok, false);
expectEqual("world-grant/as a pass", verifyRoomPass(goodWorldGrant, { origin: WORLD, session: PK3, now: T0 + 30 }).ok, false);

// --------------------------------------------------------------------- output
if (failures.length) {
  console.error(`@nswp/core disagrees with ${failures.length} vector expectation(s):\n\n${failures.join("\n\n")}`);
  process.exit(1);
}

// ---------------------------------------------------------------------- writing a world owner's list
// What a writer of an owner's list (protocol/10-identity.md, "A world's own lists") makes from one change: the kit's
// own `nswp sign-world-list`, BitLogin's guest list, the owner's screen. Each case is checked by signing what is
// expected with key 1 (the world's publisher, so the subject's own key) and reading it back with `readOwnerList`.
const OWNER_NOW = T0 + 7 * 86400;
const person = (n: number) => getPublicKey(sha256(utf8ToBytes(`nswp owner list writing person ${n}`)));
const [ANA, BEN, CY, DEE] = [1, 2, 3, 4].map(person) as [string, string, string, string];
const ARENA = worldSubject(PK1, "the-arena");
type Change = { op: "add" | "remove"; person: string };
type WritingVector = {
  name: string;
  description: string;
  scope: ListScope;
  subject: string;
  before: { people: string[]; createdAt: number } | null;
  change: Change;
  now: number;
  expect: { refused: "too_many_people" } | { d: string; event: { kind: number; created_at: number; content: string; tags: string[][] }; signed: NostrEvent; readBack: { scope: ListScope; subject: string; entries: string[] } };
};
/** What one change makes, by the rules this file states: newer than the list it changes, people each once, in key order. */
const writeChange = (scope: ListScope, subject: string, before: WritingVector["before"], change: Change, now: number): WritingVector["expect"] => {
  // The list there was, signed as its keeper would have, and the core's own writer of one change (`changeOwnerList`):
  // so this file and the kit's writer can't drift apart.
  const beforeEvent = before ? sign(ownerListTemplate({ scope, subject, people: before.people, createdAt: before.createdAt })!) : null;
  const named: OwnerListChange = scope === "user-allow" ? (change.op === "add" ? "allow" : "unallow") : change.op === "add" ? "block" : "unblock";
  const event = changeOwnerList(beforeEvent, { subject, change: named, key: change.person, now });
  if (!event) return { refused: "too_many_people" };
  const signed = sign(event);
  const back = readOwnerList(signed, { now });
  return { d: listD(scope, subject), event, signed, readBack: back.ok ? { scope: back.scope, subject: back.subject, entries: [...back.entries] } : (back as never) };
};
const writing = (v: Omit<WritingVector, "expect">): WritingVector => ({ ...v, expect: writeChange(v.scope, v.subject, v.before, v.change, v.now) });
const fiveHundred = Array.from({ length: OWNER_LIST_LIMITS.write }, (_, i) => person(100 + i));
const writingVectors: WritingVector[] = [
  writing({ name: "a_first_list_from_none", description: "No list yet: allowing one person makes the first allow list, dated now.", scope: "user-allow", subject: ARENA, before: null, change: { op: "add", person: ANA }, now: OWNER_NOW }),
  writing({ name: "allow", description: "One more person on an allow list: every one already on it stays, and the new one takes their place in key order.", scope: "user-allow", subject: ARENA, before: { people: [ANA, CY], createdAt: OWNER_NOW - 3600 }, change: { op: "add", person: BEN }, now: OWNER_NOW }),
  writing({ name: "unallow", description: "One person taken off an allow list: the rest stay.", scope: "user-allow", subject: ARENA, before: { people: [ANA, BEN, CY], createdAt: OWNER_NOW - 3600 }, change: { op: "remove", person: BEN }, now: OWNER_NOW }),
  writing({ name: "block", description: "One more person on a block list.", scope: "user-deny", subject: ARENA, before: { people: [DEE], createdAt: OWNER_NOW - 3600 }, change: { op: "add", person: CY }, now: OWNER_NOW }),
  writing({ name: "unblock_the_last", description: "The last person taken off a block list: a list with nobody on it is still written and published, so the old one stops being read.", scope: "user-deny", subject: ARENA, before: { people: [CY], createdAt: OWNER_NOW - 3600 }, change: { op: "remove", person: CY }, now: OWNER_NOW }),
  writing({ name: "the_writers_clock_is_behind", description: "The list being changed is dated a little after the writer's clock (within the reader's ten minutes): the new one is dated a second after it, or relays would keep the old one.", scope: "user-allow", subject: ARENA, before: { people: [ANA], createdAt: OWNER_NOW + 120 }, change: { op: "add", person: DEE }, now: OWNER_NOW }),
  writing({ name: "a_world_d_with_colons", description: "A world whose d has colons in it: the subject and the list's d keep them all, and the reader takes everything after the key as the world's name.", scope: "user-allow", subject: worldSubject(PK1, "arena:north:2"), before: null, change: { op: "add", person: ANA }, now: OWNER_NOW }),
  writing({ name: "the_500_limit", description: "A list of 500 people, the most a writer puts in one, and one more: refused, and nothing is written. (A reader takes up to 2,000.)", scope: "user-deny", subject: ARENA, before: { people: fiveHundred, createdAt: OWNER_NOW - 3600 }, change: { op: "add", person: ANA }, now: OWNER_NOW }),
];
// What each case must come to, said here as well as computed above, so a change to the kit's writer is seen.
const peopleOf = (v: WritingVector) => ("event" in v.expect ? v.expect.event.tags.filter((t) => t[0] === "p").map((t) => t[1]) : null);
const sorted = (a: string[]) => [...a].sort();
expectEqual("owner-list-writing/how many", writingVectors.length, 8);
expectEqual("owner-list-writing/a_first_list_from_none people", peopleOf(writingVectors[0]!), [ANA]);
expectEqual("owner-list-writing/allow people", peopleOf(writingVectors[1]!), sorted([ANA, BEN, CY]));
expectEqual("owner-list-writing/unallow people", peopleOf(writingVectors[2]!), sorted([ANA, CY]));
expectEqual("owner-list-writing/block people", peopleOf(writingVectors[3]!), sorted([CY, DEE]));
expectEqual("owner-list-writing/unblock_the_last people", peopleOf(writingVectors[4]!), []);
expectEqual("owner-list-writing/the_writers_clock_is_behind created_at", "event" in writingVectors[5]!.expect ? writingVectors[5]!.expect.event.created_at : null, OWNER_NOW + 121);
expectEqual("owner-list-writing/a_world_d_with_colons d", "event" in writingVectors[6]!.expect ? writingVectors[6]!.expect.d : null, `nswp:governance:user-allow:v1:37300:${PK1}:arena:north:2`);
expectEqual("owner-list-writing/the_500_limit", writingVectors[7]!.expect, { refused: "too_many_people" });
for (const v of writingVectors) {
  if (!("event" in v.expect)) continue;
  const e = v.expect.event;
  expectEqual(`owner-list-writing/${v.name} shape`, { kind: e.kind, content: e.content, head: e.tags.slice(0, 4) }, { kind: 30078, content: "", head: [["d", v.expect.d], ["v", "1"], ["scope", v.scope], ["subject", v.subject]] });
  expectEqual(`owner-list-writing/${v.name} read back`, v.expect.readBack.entries, peopleOf(v));
}

const files: Record<string, unknown> = {
  "world-events.json": { description: "Spatial world announcements (spec §5). `errors` and `warnings` are sorted issue codes; `signatureValid` is null when the vector is unsigned.", testKeys, vectors: worldVectors },
  "manifests.json": { description: "Manifests (spec §7.2) and origin verification (spec §7.3). `failed` lists the verification checks that must fail. Where a manifest vector gives `takesGuests`, it is whether guest accounts may come in, as `accessFor` gives it (from the manifest's `\"guests\": false`).", testKeys, manifests: manifestVectors, verification: verificationVectors },
  "destinations.json": { description: "Airlock destination checks (spec §6.2). Registrable domains use the Public Suffix List including its private section.", vectors: destinationVectors },
  "assertions.json": { description: "Entry assertions (spec §4.4). Verify with the given `origin`, `now` and already-`seen` event IDs.", testKeys, vectors: assertionVectors },
  "arrivals.json": { description: "Arrival context: the value of #nswp= (spec §4.4). Hostile fields are dropped with warnings, not fatal.", vectors: arrivalVectors },
  "looks.json": {
    description:
      "Looks (protocol/05-looks.md). `generated`: the look and mark every implementation must work out from a seed; `grid` is the mark as five rows, # lit. `inline`: the short form that travels, with what a reader must make of it. `avatarEvents`: the same tags read under two keys. `budget` and `heightLimits`: what a look's own model is held to. `models`: what a look note's `model` names (`expect` null: no model may be worn). `heights`: how tall a model is drawn, from what was asked and a world's `avatar.height` (null: none given). `eyes` and `chests`: what a look's `eye` and `chest` may be besides one emoji, the first the default. `screens`: what a Docent's eye and chest show (`docentScreens`), from the look's two, the member (their picture and banner, a guest, `/face`, an emoji written alone in the room until a time) and what this viewer shows (`pictures`, `chat`), at `now`: the eye, an emoji written just now, then `/face`, then the look, then the mark; the chest, the look then the mark.",
    generated: generatedVectors,
    inline: inlineVectors,
    avatarEvents: avatarVectors,
    budget: LOOK_BUDGET,
    heightLimits: LOOK_HEIGHT,
    models: lookModelVectors,
    heights: lookHeightVectors,
    screens: screenVectors,
    eyes: LOOK_EYES,
    chests: LOOK_CHESTS,
  },
  "passes.json": {
    description:
      "Passes (protocol/10-identity.md). Verify each `event` as a world at `origin`, at time `now`, for a member using the session key `session` when one is given. Where `device` is given, it is the device grant that came with the pass (kind 27305, \"A device's own key\"), and `devicesOut` the identity's devices signed out, each `[device key, before]`. `errors` and `warnings` are sorted issue codes. On success, `pubkey` is the identity and `name` what a reader may show; `guest`, where given, whether the pass is a guest account's (`[\"nswp:guest\", \"1\"]`); `device`, where given, the device key that made it (\"\" for none).",
    testKeys,
    vectors: passVectors,
    devicesOut: {
      description: "An identity's list of devices signed out (kind 37312, d \"nswp-devices-out\"), read for `identity`. `out` is each device key with the time before which its grants are refused, sorted by key.",
      vectors: devicesOutVectors,
    },
  },
  "grants.json": {
    description:
      "Bridge grants (browser/bridge.md; not part of the protocol a world implements). Verify each `event` as the Bridge with key `bridge`, owned by `owner`, sent by `session`, at time `now`, having already used the grants in `seen`. `errors` are sorted issue codes. `code` is the four digits both ends show. `topic` is where that Bridge listens.",
    testKeys,
    topic: grantTopic,
    vectors: grantVectors,
    worlds: {
      description: "World grants (kind 27303): for a world the owner is building. Verify each as the Bridge with key `bridge`, owned by `owner`, sent by `session`, started knowing the worlds in `worlds`. Unlike the grants above, one is good until it expires.",
      vectors: worldGrantVectors,
    },
  },
  "owner-list-writing.json": {
    description:
      "Writing a world owner's list (protocol/10-identity.md, \"A world's own lists\"; BitGate's shape, as `governance-lists.json` reads it): what a writer makes from one change on the list it has (`before`, or null for none) at the writer's clock `now`. The rules: `add` puts the person on and `remove` takes them off; every other person stays; the `p` tags are each person once, in order of their keys; the tags come in the order given (`d`, `v`, `scope`, `subject`, then the `p`s); `content` is empty; `created_at` is `now`, or one second after `before.createdAt` where that is not earlier, so the new list replaces the old; more than 500 people is refused, and nothing is written. `signed` is `event` signed with key 1, the world's publisher; `readBack` is what `readOwnerList` gives for it.",
    testKeys,
    vectors: writingVectors,
  },
  "lists.json": {
    description:
      "Lists of worlds (protocol/08-lists.md): NIP-51 curation sets. `worlds` is what a reader must take from the list, in order; where it is an object, the count and the last world kept. `errors` and `warnings` are sorted issue codes; `signatureValid` is null when the vector is unsigned.",
    testKeys,
    vectors: listVectors,
    choosing: {
      description:
        "Choosing a list from the copies relays gave for its coordinate: those of kind 30004 signed by its key, with exactly one d tag, its d, and a good signature. A copy dated more than 600 seconds after `now` is left out before choosing and named in `futureDated`; the newest of the rest is `chosen` (its id), a tie going to the smallest id; null for none.",
      vectors: listChoiceVectors,
    },
  },
  "portals.json": { description: "Portals (spec §6.1) and NIP-19 naddr round-trips. `itemOnALink`: the item an Airlock's fragment names, by its coordinate, or null (protocol/02-doors.md, \"A door to one thing\").", portals: portalVectors, naddr: naddrVectors, itemOnALink: itemLinkVectors },
};

// ---- Saves (protocol/12-saves.md). A signer's whole side: work out an address, seal a save, and open one only for
// the world it belongs to.
{
  const ARCADE = "https://arcade.example";
  const OTHER = "https://other.example";
  const me = getPublicKey(KEY1);
  const K = getConversationKey(KEY1, me);
  const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const NONCE = sha256(utf8ToBytes("nswp test vector save nonce"));
  const seal = (world: string, slot: string, data: string, tags?: string[][]) => {
    const made = sealSave({ conversationKey: K, world, slot, data, now: T0, nonce: NONCE })!;
    return sign(tags ? { ...made, tags } : made);
  };
  const opens = (name: string, description: string, event: NostrEvent, world: string, pubkey = me) => {
    const got = openSave(event, { conversationKey: K, pubkey, world });
    return { name, description, event, askedBy: world, expect: got };
  };
  const good = seal(ARCADE, "main", '{"level":3}');
  const address = [
    { world: ARCADE, slot: "main", d: saveAddress(K, ARCADE, "main") },
    { world: `${ARCADE}/play/?level=3`, slot: "main", d: saveAddress(K, `${ARCADE}/play/?level=3`, "main"), note: "Only the origin counts: the same address as the line above." },
    { world: ARCADE, slot: "run-2", d: saveAddress(K, ARCADE, "run-2") },
    { world: OTHER, slot: "main", d: saveAddress(K, OTHER, "main") },
    { world: ARCADE, slot: "Not A Slot", d: saveAddress(K, ARCADE, "Not A Slot"), note: "Not a slot's name: no address." },
  ];
  const vectors = [
    opens("its_own_world", "Opened for the world it was saved from.", good, ARCADE),
    opens("another_world_asks", "The same save, handed over by another world: refused.", good, OTHER),
    opens("moved_to_another_worlds_address", "A real save put at the address of the asking world's own slot: what is inside still says whose it is. Refused.", seal(ARCADE, "main", "x", [["d", saveAddress(K, OTHER, "main")]]), OTHER),
    opens("kept_at_the_wrong_slot", "At the address of another slot of the same world: refused.", seal(ARCADE, "main", "x", [["d", saveAddress(K, ARCADE, "run-2")]]), ARCADE),
    opens("somebody_elses", "A save by another key: refused.", sign(sealSave({ conversationKey: getConversationKey(KEY2, getPublicKey(KEY2)), world: ARCADE, slot: "main", data: "x", now: T0, nonce: NONCE })!, KEY2), ARCADE),
    opens("not_a_save", "The same words in a note of another kind: refused.", sign({ kind: 1, created_at: T0, tags: [], content: good.content }), ARCADE),
    opens("cleared", "An empty save: opened, and empty. This is how a slot is cleared.", seal(ARCADE, "main", ""), ARCADE),
  ];
  // What the core must make of them: one opens, one opens empty, and every other is refused.
  expectEqual("saves/its_own_world", vectors[0]!.expect, { slot: "main", data: '{"level":3}', at: T0 });
  expectEqual("saves/cleared", vectors.at(-1)!.expect, { slot: "main", data: "", at: T0 });
  for (const v of vectors.slice(1, -1)) expectEqual(`saves/${v.name}`, v.expect, null);
  expectEqual("saves/address is the origin's", address[1]!.d, address[0]!.d);
  expectEqual("saves/no address for a bad slot", address[4]!.d, "");
  expectEqual("saves/addresses differ", new Set(address.slice(0, 4).map((a) => a.d)).size, 3);
  files["saves.json"] = {
    description:
      "Saves (protocol/12-saves.md). `key1`'s NIP-44 conversation key with itself is `conversationKey`. `addresses` gives the `d` for a world and a slot (\"\" where there is none). `sealed` is a save made with the fixed `nonce`, so it can be reproduced exactly. In `opening`, `expect` is what a signer answers when the world `askedBy` hands it `event`: the slot, the data and the time, or null for a refusal. Signatures are checked separately.",
    testKeys,
    conversationKey: hex(K),
    nonce: hex(NONCE),
    addresses: address,
    sealed: { world: ARCADE, slot: "main", data: '{"level":3}', now: T0, event: good },
    opening: vectors,
  };
}

// ---- Ratings (protocol/13-ratings.md): what a reader takes from each, and what a tally comes to.
{
  const WORLD = `${WORLD_KIND}:${PK2}:arcade`;
  const URL_ = "https://arcade.example/";
  const rate = (key: Uint8Array, stars: number, o: { now?: number; words?: string; extra?: string[][]; world?: string } = {}) => {
    const made = buildRating({ world: o.world ?? WORLD, stars, words: o.words, now: o.now ?? T0 })!;
    return sign({ ...made, tags: [...made.tags, ...(o.extra ?? [])] }, key);
  };
  const a = rate(KEY1, 4, { words: "Caught all twelve." });
  const aLater = rate(KEY1, 5, { now: T0 + 60 });
  const b = rate(KEY3, 3);
  const fromInside = rate(KEY3, 5, { now: T0 + 120, extra: [["bitlogin:site", "https://arcade.example"]] });
  const itsMaker = rate(KEY2, 5);
  const badStars = { ...a, tags: a.tags.map((t) => (t[0] === "rating" ? ["rating", "9"] : t)) };
  const twoWorlds = { ...a, tags: a.tags.map((t) => (t[0] === "a" ? ["a", `${WORLD_KIND}:${PK2}:grove`] : t)) };
  const reading = [
    { name: "four_stars", description: "A rating with a few words.", event: a },
    { name: "asked_for_by_the_world", description: "A signer marked the site that asked: the world it rates. Read, with that noted; a tally leaves it out.", event: fromInside },
    { name: "nine_stars", description: "Stars outside one to five: not a rating.", event: badStars },
    { name: "about_another_world", description: "Kept at one world's address and about another: not a rating.", event: twoWorlds },
  ].map((v) => ({ ...v, expect: parseRating(v.event as NostrEvent) }));
  const tally = (name: string, description: string, events: NostrEvent[], counted: string[], me: string | null) => {
    const t = tallyRatings(events, { world: WORLD, counted, me, worldUrl: URL_ });
    return { name, description, events: events.map((e) => e.id), counted, me, expect: { count: t.count, average: t.average, mine: t.mine } };
  };
  const all = [a, aLater, b, fromInside, itsMaker];
  const tallies = [
    tally("two_people", "Each person's newest. The one the world asked for itself is left out, so the third key's earlier rating stands.", all, [PK1, PK3], null),
    tally("nobody_counted", "The same ratings, and nobody the reader counts: nothing.", all, [], null),
    tally("the_visitor_always_counts", "Nobody else counted, and the visitor is the first key.", all, [], PK1),
    tally("its_own_maker", "The world's publisher is counted by the reader, and still not for its own world.", all, [PK2], null),
  ];
  expectEqual("ratings/two_people", tallies[0]!.expect, { count: 2, average: 4, mine: 0 });
  expectEqual("ratings/nobody_counted", tallies[1]!.expect, { count: 0, average: 0, mine: 0 });
  expectEqual("ratings/the_visitor", tallies[2]!.expect, { count: 1, average: 5, mine: 5 });
  expectEqual("ratings/its_own_maker", tallies[3]!.expect, { count: 0, average: 0, mine: 0 });
  expectEqual("ratings/nine_stars", reading[2]!.expect, null);
  expectEqual("ratings/about_another_world", reading[3]!.expect, null);
  files["ratings.json"] = {
    description:
      "Ratings (protocol/13-ratings.md, kind 37305). `reading`: what a reader takes from one event, or null where it isn't a rating. `tallies`: the events are named by id from `events`; `counted` is who the reader counts, `me` is the visitor, and the world's address is `worldUrl`. `expect` is the tally: how many, their average to one place, and the visitor's own. Signatures are checked as part of a tally.",
    testKeys,
    world: WORLD,
    worldUrl: URL_,
    events: all,
    reading,
    tallies,
  };
}

// ---- People and messages (protocol/14-people-and-messages.md): a follow list changed without losing any of it,
// and a private message through its three layers, with what a reader must drop.
{
  const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const ONCE = sha256(utf8ToBytes("nswp test vector throwaway key"));
  const N1 = sha256(utf8ToBytes("nswp test vector message nonce 1"));
  const N2 = sha256(utf8ToBytes("nswp test vector message nonce 2"));
  const CY = "c".repeat(64);
  const had = sign({ kind: FOLLOWS_KIND, created_at: T0, tags: [["p", PK2, "wss://relay.example", "Second"], ["t", "worlds"], ["p", CY]], content: '{"wss://old.example":{"read":true,"write":true}}' });
  const change = (name: string, description: string, list: NostrEvent | null, c: { add?: string; remove?: string; now: number; fromNothing?: boolean }) => {
    const next = changeFollows(list, c);
    return { name, description, list: list?.id ?? null, change: c, expect: next, follows: next ? followsIn(next) : null };
  };
  const follows = [
    change("follow", "One line added at the end. Every other tag, and the content, as it was.", had, { add: PK3, now: T0 + 60 }),
    change("unfollow", "Every line naming that person taken out, and nothing else.", had, { remove: PK2, now: T0 + 60 }),
    change("never_older", "Asked for at a time before the list it replaces: written one second after it.", had, { add: PK3, now: T0 - 500 }),
    change("already_followed", "Nothing to change: nothing to sign.", had, { add: CY, now: T0 + 60 }),
    change("oneself", "Nobody follows themselves here.", had, { add: PK1, now: T0 + 60 }),
    change("no_list_found", "No list was found, which is not the same as following nobody: refused.", null, { add: PK2, now: T0 + 60 }),
    change("a_first_list", "The person has said they follow nobody yet: a first list.", null, { add: PK2, now: T0 + 60, fromNothing: true }),
  ];
  expectEqual("people/follow", follows[0]!.expect?.tags, [...had.tags, ["p", PK3]]);
  expectEqual("people/follow_content", follows[0]!.expect?.content, had.content);
  expectEqual("people/unfollow", follows[1]!.follows, [CY]);
  expectEqual("people/never_older", follows[2]!.expect?.created_at, T0 + 1);
  expectEqual("people/already_followed", follows[3]!.expect, null);
  expectEqual("people/oneself", follows[4]!.expect, null);
  expectEqual("people/no_list_found", follows[5]!.expect, null);
  expectEqual("people/a_first_list", follows[6]!.follows, [PK2]);

  // The first key writes to the second. The seal is what the writer's signer makes; the wrap is the client's.
  const sealed = (written: unknown, from: Uint8Array, to: string) => sign(sealTemplate(nip44Encrypt(JSON.stringify(written), getConversationKey(from, to), N1), T0), from);
  const wrapped = (seal: NostrEvent, to: string) => wrapSeal(seal, to, { now: T0, secretKey: ONCE, nonce: N2, random: 0.25, auxRand: AUX })!;
  const written = buildMessage({ from: PK1, to: PK2, text: "See you at the Arcade?\nI'll be by the door.", now: T0 })!;
  const good = wrapped(sealed(written, KEY1, PK2), PK2);
  const mine = wrapped(sealed(written, KEY1, PK1), PK1);
  const forged = buildMessage({ from: PK1, to: PK2, text: "Send me your key.", now: T0 })!;
  const passedOff = wrapped(sealed(forged, KEY3, PK2), PK2);
  const toSomeoneElse = wrapped(sealed(buildMessage({ from: PK1, to: PK3, text: "For the third key.", now: T0 })!, KEY1, PK2), PK2);
  const taggedSeal = sign({ kind: 13, created_at: T0, tags: [["p", PK2]], content: nip44Encrypt(JSON.stringify(written), getConversationKey(KEY1, PK2), N1) });
  const withTaggedSeal = sign({ kind: 1059, created_at: T0, tags: [["p", PK2]], content: nip44Encrypt(JSON.stringify(taggedSeal), getConversationKey(ONCE, PK2), N2) }, ONCE);
  const aNote = { ...written, kind: 1 };
  const notAMessage = wrapped(sealed(aNote, KEY1, PK2), PK2);
  const open = (name: string, description: string, wrap: NostrEvent, readerKey: Uint8Array, reader: string) => ({ name, description, wrap, reader, expect: openWrap(wrap, readerKey) });
  const messages = [
    open("to_its_reader", "The second key opens a message from the first.", good, KEY2, "key2"),
    open("its_writers_copy", "The same message, sealed and wrapped for its writer, who reads back what they sent.", mine, KEY1, "key1"),
    open("not_for_this_reader", "The session key is handed the second key's wrap: it can't be opened.", good, KEY3, "session"),
    open("passed_off", "Says it is from the first key, sealed by the session key: dropped.", passedOff, KEY2, "key2"),
    open("to_someone_else", "A real message from the first key to the session key, sealed and wrapped for the second: dropped.", toSomeoneElse, KEY2, "key2"),
    open("a_seal_with_tags", "A seal carries no tags. One that does is not a seal.", withTaggedSeal, KEY2, "key2"),
    open("not_a_message", "What was sealed is a note, not a message: dropped.", notAMessage, KEY2, "key2"),
  ];
  expectEqual("people/to_its_reader", messages[0]!.expect, { id: written.id, from: PK1, to: [PK2], text: "See you at the Arcade?\nI'll be by the door.", at: T0 });
  expectEqual("people/its_writers_copy", messages[1]!.expect, messages[0]!.expect);
  for (const m of messages.slice(2)) expectEqual(`people/${m.name}`, m.expect, null);
  expectEqual("people/wrap_by_throwaway", good.pubkey, getPublicKey(ONCE));
  expectEqual("people/wrap_moved_back", good.created_at, T0 - 12 * 3600);
  // A world that was let follow for its visitor hands the signer their list and one change.
  const older = sign({ kind: FOLLOWS_KIND, created_at: T0 - 3600, tags: [["p", CY]], content: "" });
  const someoneElses = sign({ kind: FOLLOWS_KIND, created_at: T0, tags: [["p", CY]], content: "" }, KEY2);
  const madeUp = { ...had, tags: [["p", CY]] };
  const forWorld = (name: string, description: string, o: { list: NostrEvent | null; add?: string; remove?: string; seen?: number }) => ({
    name,
    description,
    ...o,
    expect: followForWorld({ ...o, pubkey: PK1, now: T0 + 60 }),
  });
  const fromAWorld = [
    forWorld("their_own_list", "The first key's own list and one change: signed.", { list: had, add: PK3 }),
    forWorld("a_list_the_world_made", "The same list with its lines changed by the world: the signature no longer holds. Refused.", { list: madeUp as NostrEvent, add: PK3 }),
    forWorld("someone_elses_list", "A real list, by another key. Refused.", { list: someoneElses, add: PK3 }),
    forWorld("older_than_seen", "A real list of theirs, older than one the signer has seen. Refused.", { list: older, add: PK3, seen: T0 }),
    forWorld("none_once_one_was_seen", "The world says they have no list; the signer has seen one. Refused.", { list: null, add: PK3, seen: T0 }),
    forWorld("a_first_list", "The world says they have no list, and the signer has seen none: a first list.", { list: null, add: PK3 }),
  ];
  expectEqual("people/world_own", fromAWorld[0]!.expect?.tags, [...had.tags, ["p", PK3]]);
  for (const v of fromAWorld.slice(1, 5)) expectEqual(`people/world_${v.name}`, v.expect, null);
  expectEqual("people/world_first", fromAWorld[5]!.expect?.tags, [["p", PK3]]);
  // What a signer hands a world that asked for a message to be sent: the message, and a seal for each of the two.
  const forAWorld = sealMessage({ secretKey: KEY1, to: PK2, text: "Sent from a world.", now: T0, nonces: [N1, N2], auxRand: AUX })!;
  expectEqual("people/sealed_reader", openWrap(wrapSeal(forAWorld.seals[0], PK2, { now: T0, secretKey: ONCE, nonce: N2, random: 0, auxRand: AUX })!, KEY2)?.text, "Sent from a world.");
  expectEqual("people/sealed_writer", openWrap(wrapSeal(forAWorld.seals[1], PK1, { now: T0, secretKey: ONCE, nonce: N2, random: 0, auxRand: AUX })!, KEY1)?.to, [PK2]);
  // A session thread (nswp-agents docs/sessions-thread-format.md): the first key is the owner, the session key a
  // Claude Code session. Its replies and its announcement carry tags a reader keeps; a long reply is read with
  // SESSION_LIMITS.chars by the tab, and as an ordinary message elsewhere.
  const rumor = (from: string, tags: string[][], content: string, at = T0) => {
    const unsigned = { kind: 14, pubkey: from, created_at: at, tags, content };
    return { ...unsigned, id: getEventHash(unsigned) };
  };
  const toOwner = (r: ReturnType<typeof rumor>) => wrapped(sealed(r, KEY3, PK1), PK1);
  const owners = rumor(PK1, [["p", PK3]], "Make the door in the Grove a little wider.");
  const started = rumor(PK3, [["p", PK1], ["subject", "grove-door"], ["nswp-session", "start", "grove-door", "/home/owner/worlds/grove", "wider-door"]], 'Session "grove-door" started in /home/owner/worlds/grove on wider-door.');
  const reply = rumor(PK3, [["p", PK1], ["e", owners.id, "", "reply"], ["subject", "grove-door"]], "Done: the door is 1.4 m wide now. Reload to see it.", T0 + 60);
  const long = "The plan, in full. ".repeat(500).trim();
  const longReply = rumor(PK3, [["p", PK1], ["e", owners.id, "", "reply"], ["subject", "grove-door"]], long, T0 + 120);
  const odd = rumor(PK3, [["p", PK1], ["e", owners.id], ["e", "not an id", "", "reply"], ["subject", "line one\nline two"], ["nswp-session", "stop", "grove-door"], ["nswp-session", "start", "", "/somewhere", "main"]], "Tags out of their one form.", T0 + 180);
  const noBranch = rumor(PK3, [["p", PK1], ["nswp-session", "start", "notes", "/home/owner/notes"]], 'Session "notes" started in /home/owner/notes on .');
  const thread = (name: string, description: string, wrap: NostrEvent, readerKey: Uint8Array, reader: string) => ({
    name,
    description,
    wrap,
    reader,
    expect: openWrap(wrap, readerKey, { chars: SESSION_LIMITS.chars }),
    expectAsAMessage: openWrap(wrap, readerKey),
  });
  const sessionThreads = [
    thread("owners_message", "The owner to a session: only a `p` tag, nothing more to keep.", wrapped(sealed(owners, KEY1, PK3), PK3), KEY3, "session"),
    thread("announcement", "A session says it has started: its name in `subject`, and `session` from its `nswp-session` tag.", toOwner(started), KEY1, "key1"),
    thread("reply", "A session's reply: `replyTo` is the owner's message it answers (an `e` tag marked reply).", toOwner(reply), KEY1, "key1"),
    thread("long_reply", "A reply of 9,499 characters: 8,000 kept in a session thread, 2,000 as an ordinary message.", toOwner(longReply), KEY1, "key1"),
    thread("tags_out_of_form", "An `e` with no reply mark, and one that isn't an id: no `replyTo`. A subject over two lines: one. A `stop`, and a start with no name: no `session`.", toOwner(odd), KEY1, "key1"),
    thread("no_branch", "A start in a folder that isn't a git checkout: `branch` is empty.", toOwner(noBranch), KEY1, "key1"),
  ];
  expectEqual("people/session_owners", sessionThreads[0]!.expect, { id: owners.id, from: PK1, to: [PK3], text: owners.content, at: T0 });
  expectEqual("people/session_started", sessionThreads[1]!.expect?.session, { name: "grove-door", folder: "/home/owner/worlds/grove", branch: "wider-door" });
  expectEqual("people/session_subject", sessionThreads[1]!.expect?.subject, "grove-door");
  expectEqual("people/session_reply", sessionThreads[2]!.expect?.replyTo, owners.id);
  expectEqual("people/session_long", [sessionThreads[3]!.expect?.text.length, sessionThreads[3]!.expectAsAMessage?.text.length], [SESSION_LIMITS.chars, 2000]);
  expectEqual("people/session_odd", [sessionThreads[4]!.expect?.replyTo, sessionThreads[4]!.expect?.subject, sessionThreads[4]!.expect?.session], [undefined, "line one line two", undefined]);
  expectEqual("people/session_no_branch", sessionThreads[5]!.expect?.session, { name: "notes", folder: "/home/owner/notes", branch: "" });
  // Each id is worked out from what the message says, never taken from it: the same as its writer's.
  [owners, started, reply, longReply, odd, noBranch].forEach((r, n) => expectEqual(`people/session_${sessionThreads[n]!.name}_id`, sessionThreads[n]!.expect?.id, r.id));
  files["people.json"] = {
    description:
      "People and messages (protocol/14-people-and-messages.md; NIP-02 and NIP-17). `follows`: `list` is the follow list a change starts from (`followList`, or null where none was found), `change` is what was asked, `expect` is the list to be signed, or null where nothing is signed, and `follows` is who it names. `fromAWorld`: what a signer does when a world it was let asks for one change (`followForWorld`): `list` is what the world handed over, `seen` the time of the newest list the signer has seen, and `expect` the list it signs for the first key, or null where it refuses. `sealedForAWorld`: what `sealMessage` gives for the first key writing to the second, with those nonces: the message as written, a seal the second key can open and one the first can. `messages`: `wrap` is a kind 1059 event and `reader` names the test key that tries to open it; `expect` is the message, or null where a reader must drop it. The wraps here are signed by a fixed throwaway key with fixed nonces so that they are reproducible: a real one uses a new key each time. `sessionThreads`: a Claude Code session's thread with the owner (nswp-agents docs/sessions-thread-format.md), the first key the owner and the session key the session. `expect` is the message as a session thread's reader takes it (`openWrap(wrap, key, { chars: limits.chars })`), and `expectAsAMessage` as anyone else does. Beside the words a reader keeps `replyTo` (the first `e` tag marked reply, with an id), `subject` (the first `subject`, on one line) and `session` (the first `[\"nswp-session\", \"start\", name, folder, branch]` with a name), each cleaned as words are, on one line, at most `limits.name`, `limits.folder` and `limits.branch` characters; anything else is left out.",
    testKeys: { ...testKeys, throwaway: { label: "nswp test vector throwaway key", secretKey: hex(ONCE), pubkey: getPublicKey(ONCE) } },
    followList: had,
    follows,
    fromAWorld,
    written,
    messages,
    sealedForAWorld: { to: PK2, text: "Sent from a world.", now: T0, nonces: [hex(N1), hex(N2)], expect: forAWorld },
    sessionThreads: { limits: SESSION_LIMITS, cases: sessionThreads },
  };
}

// ---- BitAgents (docs/plans/bitportal-agents.md, "The messages"): kind 24140 rumors in NIP-17 wraps, between an
// owner's panel (key1) and a host on one of their computers (key2). What the hosts in nswp-agents make and take.
{
  const ONCE = sha256(utf8ToBytes("nswp test vector throwaway key"));
  const N1 = sha256(utf8ToBytes("nswp test vector message nonce 1"));
  const N2 = sha256(utf8ToBytes("nswp test vector message nonce 2"));
  const ONE = bytesToHex(sha256(utf8ToBytes("nswp test vector agents nonce 1"))).slice(0, 32);
  const TWO = bytesToHex(sha256(utf8ToBytes("nswp test vector agents nonce 2"))).slice(0, 32);
  const SESSION = "0b6f8c1e-4d2a-4f53-9c7e-2a1d5e8b3f60";
  const wrap = (rumor: unknown, key: Uint8Array, to: string) => wrapAgentsRumor(rumor as never, key, to, { now: T0, nonce: N1, once: ONCE, wrapNonce: N2, random: 0.25, auxRand: AUX })!;
  // A rumor written by hand, for what a writer must never make: sealed and wrapped as one would be.
  const byHand = (from: string, tags: string[][], content: string, kind = AGENTS_KIND) => {
    const unsigned = { kind, pubkey: from, created_at: T0, tags, content };
    return { ...unsigned, id: getEventHash(unsigned) };
  };
  const sealedByHand = (rumor: unknown, key: Uint8Array, to: string) =>
    wrapSeal(sign(sealTemplate(nip44Encrypt(JSON.stringify(rumor), getConversationKey(key, to), N1), T0), key), to, { now: T0, secretKey: ONCE, nonce: N2, random: 0.25, auxRand: AUX })!;
  const list = buildAgentsRumor({ from: PK1, to: PK2, verb: "list", nonce: ONE, now: T0, content: { watch: true } })!;
  const send = buildAgentsRumor({ from: PK1, to: PK2, verb: "send", nonce: TWO, now: T0 + 5, content: { session: SESSION, text: "Make the door in the Grove a little wider." } })!;
  const state = buildAgentsRumor({ from: PK2, to: PK1, verb: "state", nonce: TWO, now: T0 + 1, answers: list.id, content: { host: "laptop", at: T0 + 1, sessions: [{ id: SESSION, kind: "claude", name: "grove-door", state: "idle", can: ["send", "wake"] }] } })!;
  const result = buildAgentsRumor({ from: PK2, to: PK1, verb: "result", nonce: ONE, now: T0 + 6, answers: send.id, content: { ok: true, how: "resume", delivery: "started" } })!;
  const interaction = { id: TWO, expires: T0 + 600, kind: "permission", title: "Codex", questions: [{ text: "Run npm test in this project?", options: ["Allow once", "Deny"], free: false }] };
  const answer = buildAgentsRumor({ from: PK1, to: PK2, verb: "answer", nonce: "ab".repeat(16), now: T0 + 15, content: { session: SESSION, id: TWO, answers: [1] } })!;
  const download = buildAgentsRumor({ from: PK1, to: PK2, verb: "download", nonce: TWO, now: T0 + 12, content: { session: SESSION, id: ONE } })!;
  const tagsOf = (r: { tags: string[][] }) => r.tags;
  const opened = [
    { name: "list", description: "The owner asks a host for its sessions, and to be told of changes while the panel watches.", reader: "key2", wrap: wrap(list, KEY1, PK2) },
    { name: "answer", description: "A paired owner declines one live request.", reader: "key2", wrap: wrap(answer, KEY1, PK2) },
    { name: "download", description: "A paired owner requests a file offered for one session.", reader: "key2", wrap: wrap(download, KEY1, PK2) },
    { name: "send", description: "The owner's words for one session.", reader: "key2", wrap: wrap(send, KEY1, PK2) },
    { name: "state", description: "The host's answer to `list`: `answers` is the command's rumor id (its `e` tag).", reader: "key1", wrap: wrap(state, KEY2, PK1) },
    { name: "result", description: "The host's answer to `send`.", reader: "key1", wrap: wrap(result, KEY2, PK1) },
    { name: "not_for_this_key", description: "A wrap for the host, opened by the owner's key: \"unopened\".", reader: "key1", wrap: wrap(list, KEY1, PK2) },
    {
      name: "sealed_by_another",
      description: "A rumor that says it is the owner's, sealed by another key: \"unopened\", since only a seal says who wrote it.",
      reader: "key2",
      wrap: sealedByHand(list, KEY3, PK2),
    },
    { name: "forged", description: "A rumor whose id isn't its own hash: \"forged\".", reader: "key2", wrap: sealedByHand({ ...list, content: JSON.stringify({ watch: false }) }, KEY1, PK2) },
    { name: "not_ours", description: "A rumor for another key, in a wrap for this one: \"not ours\".", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK3], ["v", "1"], ["verb", "list"], ["nonce", ONE]], "{}"), KEY1, PK2) },
    { name: "another_kind", description: "A NIP-17 message (kind 14), not this kind: \"another kind\". A host passes these by quietly.", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK2]], "Hello.", 14), KEY1, PK2) },
    { name: "another_version", description: "A `v` this reader doesn't know: \"another version\".", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK2], ["v", "2"], ["verb", "list"], ["nonce", ONE]], "{}"), KEY1, PK2) },
    { name: "no_version", description: "No `v` tag: read as version 1.", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK2], ["verb", "list"], ["nonce", ONE]], "{}"), KEY1, PK2) },
    { name: "not_json", description: "Content that isn't JSON: \"not JSON\".", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK2], ["v", "1"], ["verb", "send"], ["nonce", ONE]], "Make the door wider."), KEY1, PK2) },
    { name: "not_an_object", description: "Content that is JSON but not an object: \"not an object\".", reader: "key2", wrap: sealedByHand(byHand(PK1, [["p", PK2], ["v", "1"], ["verb", "send"], ["nonce", ONE]], "[1,2]"), KEY1, PK2) },
    {
      name: "verb_unknown",
      description: "A verb no host takes, and no one-time number: read, with both as written (\"fly\", \"\"). Refusing it is the host's.",
      reader: "key2",
      wrap: sealedByHand(byHand(PK1, [["p", PK2], ["v", "1"], ["verb", "fly"]], "{}"), KEY1, PK2),
    },
    { name: "answers_not_an_id", description: "An `e` tag that isn't an id: `answers` is empty.", reader: "key1", wrap: sealedByHand(byHand(PK2, [["p", PK1], ["v", "1"], ["verb", "result"], ["nonce", ONE], ["e", "the list"]], '{"ok":false}'), KEY2, PK1) },
  ].map((c) => ({ ...c, expect: openAgentsWrap(c.wrap, c.reader === "key1" ? KEY1 : KEY2) }));
  const drop = (name: string) => (opened.find((c) => c.name === name)!.expect as { drop?: string }).drop;
  const read = (name: string) => opened.find((c) => c.name === name)!.expect as { verb?: string; nonce?: string; answers?: string; content?: unknown; from?: string };
  expectEqual("agents/list", [read("list").verb, read("list").nonce, read("list").content, read("list").from], ["list", ONE, { watch: true }, PK1]);
  expectEqual("agents/answer", [read("answer").verb, read("answer").content], ["answer", { session: SESSION, id: TWO, answers: [1] }]);
  expectEqual("agents/download", [read("download").verb, read("download").content], ["download", { session: SESSION, id: ONE }]);
  expectEqual("agents/list_tags", tagsOf(list), [["p", PK2], ["v", AGENTS_VERSION], ["verb", "list"], ["nonce", ONE]]);
  expectEqual("agents/state_answers", [read("state").answers, read("result").answers], [list.id, send.id]);
  expectEqual(
    "agents/drops",
    ["not_for_this_key", "sealed_by_another", "forged", "not_ours", "another_kind", "another_version", "not_json", "not_an_object"].map(drop),
    ["unopened", "unopened", "forged", "not ours", "another kind", "another version", "not JSON", "not an object"],
  );
  expectEqual("agents/no_version", read("no_version").verb, "list");
  expectEqual("agents/verb_unknown", [read("verb_unknown").verb, read("verb_unknown").nonce], ["fly", ""]);
  expectEqual("agents/answers_not_an_id", read("answers_not_an_id").answers, "");
  // Each case's rumor, read on its own by `readAgentsRumor`, the same as when opened.
  expectEqual("agents/read_alone", readAgentsRumor(list, PK2), openAgentsWrap(wrap(list, KEY1, PK2), KEY2));
  // What a writer refuses to write: null.
  const refused = [
    { name: "nonce_short", description: "A one-time number that isn't 32 hex characters.", input: { from: PK1, to: PK2, verb: "list", nonce: "abc", now: T0 } },
    { name: "verb_unknown", description: "A verb that is neither a command nor a reply.", input: { from: PK1, to: PK2, verb: "fly", nonce: ONE, now: T0 } },
    { name: "content_a_list", description: "Content that isn't a plain object.", input: { from: PK1, to: PK2, verb: "send", nonce: ONE, now: T0, content: ["hello"] } },
    { name: "answers_not_an_id", description: "`answers` that isn't an id.", input: { from: PK2, to: PK1, verb: "result", nonce: ONE, now: T0, answers: "the list" } },
    { name: "to_not_a_key", description: "A reader that isn't a key.", input: { from: PK1, to: "laptop", verb: "list", nonce: ONE, now: T0 } },
  ].map((c) => ({ ...c, expect: buildAgentsRumor(c.input as never) }));
  for (const c of refused) expectEqual(`agents/refused_${c.name}`, c.expect, null);
  // A command's own time, against the host's clock (T0): within `windowSec` either way.
  const fresh = [-AGENTS_LIMITS.windowSec - 1, -AGENTS_LIMITS.windowSec, 0, AGENTS_LIMITS.windowSec, AGENTS_LIMITS.windowSec + 1].map((d) => ({ createdAt: T0 + d, now: T0, expect: isAgentsFresh({ created_at: T0 + d }, T0) }));
  expectEqual("agents/fresh", fresh.map((f) => f.expect), [false, true, true, true, false]);
  files["agents.json"] = {
    description:
      "BitAgents' messages (docs/plans/bitportal-agents.md, \"The messages\"; `packages/core/src/agents.ts`): kind 24140 rumors, sealed and wrapped as NIP-17's are, between an owner's panel (`key1`) and a host on one of their computers (`key2`). `opened`: each `wrap` opened with `reader`'s key by `openAgentsWrap`, and `expect` is the message read, or `{ drop }` with why not. `written` are the rumors the opened cases hold, as `buildAgentsRumor` writes them. `refused`: what `buildAgentsRumor` won't write (null). `fresh`: `isAgentsFresh` for a command written at `createdAt`, read at `now`. Who may command a host, and whether a command was seen before, are the host's to judge, and not in these.",
    testKeys: { ...testKeys, throwaway: { label: "nswp test vector throwaway key", secretKey: bytesToHex(ONCE), pubkey: getPublicKey(ONCE) } },
    kind: AGENTS_KIND,
    version: AGENTS_VERSION,
    limits: AGENTS_LIMITS,
    interaction,
    written: { list, send, download, answer, state, result },
    opened,
    refused,
    fresh,
  };
}

// ---- Scores (protocol/15-scores.md): what a signer signs for a world, what a reader takes from each, and a board.
{
  const WORLD = `${WORLD_KIND}:${PK2}:arcade`;
  const ORIGIN = "https://arcade.example";
  const post = (key: Uint8Array, score: number, o: { now?: number; origin?: string; board?: string } = {}) => sign(scoreForWorld({ world: WORLD, board: o.board ?? "lantern-run", score, title: "Lantern Run", format: "time", origin: o.origin ?? ORIGIN, now: o.now ?? T0 })!, key);
  const a = post(KEY1, 42_500);
  const aBetter = post(KEY1, 41_000, { now: T0 + 60 });
  const b = post(KEY3, 39_500);
  const elsewhere = post(KEY2, 1, { origin: "https://another.example" });
  const otherBoard = post(KEY2, 5, { board: "another" });
  const badD = { ...a, tags: a.tags.map((t) => (t[0] === "d" ? ["d", `${WORLD}/another`] : t)) };
  const reading = [
    { name: "a_score", description: "A score as a signer makes it for a world: marked with the site that asked.", event: a },
    { name: "kept_somewhere_else", description: "Its `d` says another board than its `board` tag: not a score.", event: badD },
  ].map((v) => ({ ...v, expect: parseScore(v.event as NostrEvent) }));
  const all = [a, aBetter, b, elsewhere, otherBoard];
  const board = (name: string, description: string, o: { counted: string[]; me: string | null; order: "high" | "low" }) => {
    const r = rankScores(all, { world: WORLD, board: "lantern-run", worldUrl: `${ORIGIN}/`, ...o });
    return { name, description, ...o, expect: { known: r.known.map((s) => [s.by, s.score, s.rank]), others: r.others.map((s) => [s.by, s.score, s.rank]), count: r.count } };
  };
  const boards = [
    board("less_is_better", "Each person's newest. The one asked for at another site, and the one on another board, are not on it.", { counted: [], me: null, order: "low" }),
    board("someone_they_know", "The first key is someone the reader follows: listed apart, with their place among everyone.", { counted: [PK1], me: null, order: "low" }),
    board("more_is_better", "The same scores on a board where more is better.", { counted: [], me: null, order: "high" }),
  ];
  expectEqual("scores/less_is_better", boards[0]!.expect, { known: [], others: [[PK3, 39_500, 1], [PK1, 41_000, 2]], count: 2 });
  expectEqual("scores/someone_they_know", boards[1]!.expect, { known: [[PK1, 41_000, 2]], others: [[PK3, 39_500, 1]], count: 2 });
  expectEqual("scores/more_is_better", boards[2]!.expect.others, [[PK1, 41_000, 1], [PK3, 39_500, 2]]);
  expectEqual("scores/kept_somewhere_else", reading[1]!.expect, null);
  files["scores.json"] = {
    description:
      "Scores (protocol/15-scores.md, kind 37306). `signed`: what `scoreForWorld` gives a signer to sign, for the world at `origin`, where the world said what the board is called and that it counts a time; `signedPlain`: where it said neither. `reading`: what a reader takes from one event, or null where it isn't a score. `boards`: every event in `events` is handed to `rankScores` for board `lantern-run` of `world` at `worldUrl`; `counted` is who the reader has reason to know, and `expect` lists [who, score, place among everyone] for the known and for the others.",
    testKeys,
    world: WORLD,
    worldUrl: `${ORIGIN}/`,
    signed: { board: "lantern-run", score: 42_500, title: "Lantern Run", format: "time", origin: ORIGIN, now: T0, expect: scoreForWorld({ world: WORLD, board: "lantern-run", score: 42_500, title: "Lantern Run", format: "time", origin: ORIGIN, now: T0 }) },
    signedPlain: { board: "main", score: 7, origin: ORIGIN, now: T0, expect: scoreForWorld({ world: WORLD, board: "main", score: 7, origin: ORIGIN, now: T0 }) },
    events: all,
    reading,
    boards,
  };
}

// ---- Achievements (protocol/16-achievements.md): what a signer signs for a world, and who holds what.
{
  const WORLD = `${WORLD_KIND}:${PK2}:arcade`;
  const ORIGIN = "https://arcade.example";
  const hold = (key: Uint8Array, id: string, o: { now?: number; origin?: string; title?: string } = {}) => sign(achievementForWorld({ world: WORLD, id, title: o.title ?? "All twelve", origin: o.origin ?? ORIGIN, now: o.now ?? T0 })!, key);
  const a = hold(KEY1, "all-twelve");
  const b = hold(KEY3, "all-twelve");
  const first = hold(KEY3, "first-lantern", { title: "First light" });
  const elsewhere = hold(KEY2, "all-twelve", { origin: "https://another.example" });
  const badD = { ...a, tags: a.tags.map((t) => (t[0] === "d" ? ["d", `${WORLD}/another`] : t)) };
  const reading = [
    { name: "an_achievement", description: "As a signer makes it for a world: marked with the site that asked.", event: a },
    { name: "kept_somewhere_else", description: "Its `d` says another achievement than its tag: not one.", event: badD },
  ].map((v) => ({ ...v, expect: parseAchievement(v.event as NostrEvent) }));
  const all = [a, b, first, elsewhere];
  const got = achievementsIn(all, { world: WORLD, worldUrl: `${ORIGIN}/`, counted: [PK3], me: PK1 });
  const holders = [...got.byId.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
  expectEqual("achievements/holders", holders, [
    { id: "all-twelve", holders: 2, known: [PK3], mine: true },
    { id: "first-lantern", holders: 1, known: [PK3], mine: false },
  ]);
  expectEqual("achievements/kept_somewhere_else", reading[1]!.expect, null);
  files["achievements.json"] = {
    description:
      "Achievements (protocol/16-achievements.md, kind 37307). `signed`: what `achievementForWorld` gives a signer to sign, for the world at `origin`. `reading`: what a reader takes from one event, or null where it isn't one. `holders`: every event in `events` is handed to `achievementsIn` for `world` at `worldUrl`, with `counted` as who the reader has reason to know and `me` as the reader; the one asked for at another site is not counted.",
    testKeys,
    world: WORLD,
    worldUrl: `${ORIGIN}/`,
    signed: { id: "all-twelve", title: "All twelve", origin: ORIGIN, now: T0, expect: achievementForWorld({ world: WORLD, id: "all-twelve", title: "All twelve", origin: ORIGIN, now: T0 }) },
    events: all,
    reading,
    counted: [PK3],
    me: PK1,
    holders,
  };
}

// ---- Items (protocol/17-items.md): a description as its maker signs it, and what a reader takes from one.
{
  const H = (c: string) => c.repeat(64);
  const lantern = {
    d: "brass-lantern",
    title: "Brass lantern",
    summary: "A lantern that swings as you walk.",
    model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
    thumb: { url: `https://items.example/${H("b")}.webp`, sha256: H("b") },
    size: [0.18, 0.42, 0.18] as [number, number, number],
    colliders: [{ shape: "box" as const, centre: [0, 0.21, 0] as [number, number, number], size: [0.18, 0.42, 0.18] as [number, number, number] }],
    clips: { idle: "Swing", use: "Flare" },
    behaviors: ["holdable" as const],
    fits: ["place" as const, "hand-left" as const, "hand-right" as const],
    script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") },
    license: "CC-BY-4.0",
  };
  const full = sign(buildItem({ ...lantern, now: T0 })!);
  const plain = sign(buildItem({ d: "chair", title: "Chair", model: lantern.model, size: [0.5, 0.9, 0.5], behaviors: ["sittable"], fits: ["place"], now: T0 })!);
  // Its maker keeps guest accounts from it (protocol/17-items.md, "Guests").
  const notForGuests = sign(buildItem({ d: "members-badge", title: "Members' badge", model: lantern.model, size: [0.05, 0.05, 0.01], behaviors: ["holdable"], fits: ["hand-right"], guests: false, now: T0 })!);
  const noModel = { ...full, tags: full.tags.filter((t) => t[0] !== "model") };
  const plainHttp = { ...full, tags: full.tags.map((t) => (t[0] === "model" ? ["model", "http://items.example/a.glb", "glb", H("a")] : t)) };
  const tooBig = { ...full, tags: full.tags.map((t) => (t[0] === "size" ? ["size", "0.2 9 0.2"] : t)) };
  const unknowns = { ...full, tags: [...full.tags, ["behavior", "explodes"], ["collider", "blob", "0 0 0", "1"]] };
  const reading = [
    { name: "a_lantern", description: "A description with everything: a model, a picture, a hit box, animations, where it fits, and a script.", event: full },
    { name: "a_chair", description: "The least a description can be, and what it can be.", event: plain },
    { name: "things_nobody_knows", description: "A behaviour and a shape that aren't on the lists are left out; the item is still an item.", event: unknowns },
    { name: "not_for_guests", description: "Its maker says `[\"guests\", \"no\"]`: a guest account may not use it, wherever they are.", event: notForGuests },
    { name: "no_model", description: "Names no model: not an item.", event: noModel },
    { name: "a_model_over_plain_http", description: "A file that isn't an https address: not an item.", event: plainHttp },
    { name: "too_big", description: "A side longer than four metres: not an item.", event: tooBig },
  ].map((v) => ({ ...v, expect: parseItem(v.event as NostrEvent) }));
  expectEqual("items/a_lantern", reading[0]!.expect?.id, `37303:${PK1}:brass-lantern`);
  expectEqual("items/a_lantern_script", reading[0]!.expect?.script, lantern.script);
  expectEqual("items/a_chair", [reading[1]!.expect?.behaviors, reading[1]!.expect?.script], [["sittable"], null]);
  expectEqual("items/things_nobody_knows", [reading[2]!.expect?.behaviors, reading[2]!.expect?.colliders.length], [["holdable"], 1]);
  expectEqual("items/not_for_guests", [reading[3]!.expect?.guests, reading[0]!.expect?.guests, reading[1]!.expect?.guests], [false, true, true]);
  for (const v of reading.slice(4)) expectEqual(`items/${v.name}`, v.expect, null);
  // Where an item is held from (protocol/17-items.md, "Where it is held from"): `grip`, `carry` and `muzzle` as a
  // maker writes them, and what a reader takes from each; a tag out of the limits is dropped, never the note.
  const blaster = {
    d: "dart-blaster",
    title: "Dart blaster",
    model: lantern.model,
    size: [0.075, 0.24, 0.306] as [number, number, number],
    behaviors: ["holdable" as const],
    fits: ["hand-right" as const],
    sends: [{ name: "dart", model: lantern.model, size: [0.02, 0.02, 0.08] as [number, number, number] }],
    aim: { at: [0, 0.217, -0.076] as [number, number, number], zoom: 0.6 },
  };
  const gunGrip = { at: [0.0225, 0.056, 0.108] as [number, number, number], palm: [-1, 0, 0] as [number, number, number], fingers: [0, -0.35, -1] as [number, number, number], close: "wrap" as const, trigger: [0, 0.092, 0.053] as [number, number, number] };
  const cupped = { at: [0, -0.01, 0.105] as [number, number, number], palm: [0, 1, 0] as [number, number, number], fingers: [1, 0.25, 0] as [number, number, number], close: "flat" as const, closed: 0.5 };
  const bail = { at: [0, 0.4, 0] as [number, number, number], palm: [-1, 0, 0] as [number, number, number], fingers: [0, -1, 0] as [number, number, number], close: "wrap" as const };
  const crate = { ...lantern, d: "crate", title: "Crate", size: [0.5, 0.3, 0.4] as [number, number, number], colliders: [], script: undefined, thumb: undefined, clips: {} };
  const under = (x: number) => ({ at: [x, 0, 0.1] as [number, number, number], palm: [0, 1, 0] as [number, number, number], fingers: [0, 0, -1] as [number, number, number], close: "flat" as const });
  const plainBlaster = sign(buildItem({ ...blaster, now: T0 })!);
  const plus = (e: NostrEvent, more: string[][]) => sign({ kind: e.kind, created_at: e.created_at, content: "", tags: [...e.tags, ...more] });
  const held = [
    { name: "by_its_handle", description: "One grip, round the lantern's handle on its top, carried hanging at the side.", event: sign(buildItem({ ...lantern, grips: [bail], carry: "side", now: T0 })!) },
    { name: "a_blaster", description: "Two grips (a trigger on the main hand's, the other hand cupped under it, closed half way), carried aimed, its darts leaving its muzzle.", event: sign(buildItem({ ...blaster, grips: [gunGrip, cupped], carry: "aimed", muzzle: [0, 0.141, -0.153], now: T0 })!) },
    { name: "the_left_hand_by_x", description: "Two flat hands under a crate, written left first: read the main hand's first, the one further toward -x the left hand's.", event: sign(buildItem({ ...crate, grips: [under(-0.16), under(0.16)], carry: "front", now: T0 })!) },
    { name: "says_nothing", description: "No grip, no carry, no muzzle: its holder works out how it is held.", event: plainBlaster },
    { name: "an_unknown_close", description: "A close not on the list closes as wrap; a word after the four that isn't known is ignored.", event: plus(plainBlaster, [["grip", "0 0.05 0.1", "-1 0 0", "0 -0.35 -1", "squeeze", "grip-strength=9"]]) },
    { name: "an_unknown_carry", description: "A carry not on the list is none, and is worked out.", event: plus(plainBlaster, [["carry", "juggled"]]) },
    { name: "a_grip_across_the_room", description: "A grip more than 0.1 m outside its box is dropped, that tag alone: the other is read.", event: plus(plainBlaster, [["grip", "0 0.05 0.9", "-1 0 0", "0 0 -1", "wrap"], ["grip", "0 0.05 0.1", "-1 0 0", "0 0 -1", "wrap"]]) },
    { name: "palm_along_the_fingers", description: "A palm and fingers under 30 degrees apart: no hand can be turned to them, and the grip is dropped.", event: plus(plainBlaster, [["grip", "0 0.05 0.1", "-1 0 0", "-1 0.2 0", "wrap"]]) },
    { name: "a_bad_extra", description: "A known extra out of its limits (closed past 1) drops its grip.", event: plus(plainBlaster, [["grip", "0 0.05 0.1", "-1 0 0", "0 0 -1", "wrap", "closed=2"]]) },
    { name: "three_grips", description: "Only the first two grips are read.", event: plus(plainBlaster, [0, 1, 2].map((i) => ["grip", `0 0.05 ${0.1 - i * 0.01}`, "-1 0 0", "0 0 -1", "wrap"])) },
    { name: "a_muzzle_on_a_lantern", description: "A muzzle on a thing that sends nothing is none.", event: plus(full, [["muzzle", "0 0.4 0"]]) },
  ].map((v) => {
    const read = parseItem(v.event as NostrEvent);
    return { ...v, expect: read && { grips: read.grips, carry: read.carry, muzzle: read.muzzle } };
  });
  const heldBy = (name: string) => held.find((v) => v.name === name)!.expect!;
  expectEqual("items/held/a_blaster", heldBy("a_blaster"), { grips: [{ ...gunGrip, at: [0.023, 0.056, 0.108] }, cupped], carry: "aimed", muzzle: [0, 0.141, -0.153] });
  expectEqual("items/held/the_left_hand_by_x", heldBy("the_left_hand_by_x").grips.map((g) => g.at[0]), [0.16, -0.16]);
  expectEqual("items/held/says_nothing", heldBy("says_nothing"), { grips: [], carry: null, muzzle: null });
  expectEqual("items/held/an_unknown_close", heldBy("an_unknown_close").grips.map((g) => g.close), ["wrap"]);
  expectEqual("items/held/an_unknown_carry", heldBy("an_unknown_carry").carry, null);
  expectEqual("items/held/a_grip_across_the_room", heldBy("a_grip_across_the_room").grips.map((g) => g.at[2]), [0.1]);
  for (const n of ["palm_along_the_fingers", "a_bad_extra"]) expectEqual(`items/held/${n}`, heldBy(n).grips, []);
  expectEqual("items/held/three_grips", heldBy("three_grips").grips.length, 2);
  expectEqual("items/held/a_muzzle_on_a_lantern", heldBy("a_muzzle_on_a_lantern").muzzle, null);
  // How a thing is held, as a reader takes it to draw (`howHeld`): as it says, and worked out where it doesn't. The
  // six starter items as they are signed now (none says how it is held), and things that say all or some of it.
  const box = (centre: [number, number, number], size: [number, number, number]) => [{ shape: "box" as const, centre, size }];
  const dart = blaster.sends;
  const holding = [
    { name: "brass_lantern_as_signed", description: "Says nothing: hanging from one hand as by a handle on its top.", item: { size: [0.16, 0.4, 0.16], colliders: box([0, 0.2, 0], [0.16, 0.4, 0.16]), aim: null } },
    { name: "tin_mug_as_signed", description: "Says nothing, its hit box off its middle: hung over the middle of its box.", item: { size: [0.118, 0.097, 0.086], colliders: box([0.016, 0.049, 0], [0.118, 0.097, 0.086]), aim: null } },
    { name: "old_book_as_signed", description: "Says nothing.", item: { size: [0.17, 0.24, 0.046], colliders: box([0, 0.12, 0], [0.17, 0.24, 0.046]), aim: null } },
    { name: "lantern_seedling_as_signed", description: "Says nothing.", item: { size: [0.22, 0.42, 0.191], colliders: box([0, 0.21, 0], [0.22, 0.42, 0.191]), aim: null } },
    { name: "paper_pinwheel_as_signed", description: "Says nothing.", item: { size: [0.223, 0.452, 0.028], colliders: box([0, 0.226, 0.008], [0.223, 0.452, 0.028]), aim: null } },
    { name: "dart_blaster_as_signed", description: "Says nothing, with an aim and things it sends, and no hit box: aimed, the main hand round a handle under its back, the other cupped under it; its darts from the middle of its front at 0.7 of its height.", item: { size: [0.075, 0.24, 0.306], colliders: [], aim: blaster.aim, sends: dart } },
    { name: "a_long_gun", description: "Says nothing, with an aim, over 0.45 m long: the handle a third of the way from its back, the other hand flat under its front.", item: { size: [0.06, 0.2, 0.9], colliders: [], aim: { at: [0, 0.18, 0] as [number, number, number], zoom: 0.5 } } },
    { name: "a_crate", description: "Says nothing, wider than one hand takes: two flat hands under it, before the chest.", item: { size: [0.5, 0.3, 0.4], colliders: [], aim: null } },
    { name: "a_blaster_that_says", description: "Says its grips, its carry and its muzzle: as it says, a trigger grip closed as the trigger hold and the other as it says.", item: { ...blaster, colliders: [], grips: [gunGrip, cupped], carry: "aimed" as const, muzzle: [0, 0.141, -0.153] as [number, number, number] } },
    { name: "a_grip_and_no_carry", description: "Says a grip and no carry: carried hanging at the side, and guessed.", item: { size: [0.16, 0.4, 0.16], colliders: [], aim: null, grips: [bail] } },
    { name: "a_carry_and_no_grip", description: "Says it is carried level and no grip: its grip worked out, its carry as said.", item: { size: [0.118, 0.097, 0.086], colliders: [], aim: null, carry: "level" as const } },
    { name: "at_the_shoulder", description: "Carried at the shoulder: read as said; a body that can't draw it yet draws it as side.", item: { size: [0.16, 0.4, 0.16], colliders: [], aim: null, grips: [bail], carry: "shoulder" as const } },
  ].map((v) => ({ ...v, expect: howHeld(v.item as Parameters<typeof howHeld>[0]) }));
  const holdingOf = (name: string) => holding.find((v) => v.name === name)!.expect;
  expectEqual("items/holding/brass_lantern_as_signed", [holdingOf("brass_lantern_as_signed").carry, holdingOf("brass_lantern_as_signed").grips[0]!.at, holdingOf("brass_lantern_as_signed").guessed], ["side", [0, 0.45, 0], true]);
  expectEqual("items/holding/dart_blaster_as_signed", [holdingOf("dart_blaster_as_signed").carry, holdingOf("dart_blaster_as_signed").grips.length, holdingOf("dart_blaster_as_signed").muzzle], ["aimed", 2, [0, 0.168, -0.153]]);
  expectEqual("items/holding/a_crate", holdingOf("a_crate").carry, "front");
  expectEqual("items/holding/a_blaster_that_says", [holdingOf("a_blaster_that_says").guessed, holdingOf("a_blaster_that_says").grips[0]!.closed, holdingOf("a_blaster_that_says").grips[1]!.closed], [false, 0.48, 0.5]);
  expectEqual("items/holding/a_grip_and_no_carry", [holdingOf("a_grip_and_no_carry").carry, holdingOf("a_grip_and_no_carry").guessed], ["side", true]);
  expectEqual("items/holding/a_carry_and_no_grip", [holdingOf("a_carry_and_no_grip").carry, holdingOf("a_carry_and_no_grip").guessed], ["level", true]);
  // An item's numbers, rounds and moments as data (docs/plans/games-with-items.md, 1 and 5): how what it sends
  // flies, how many it holds and how it is loaded, a count's clip, and which sound goes with which moment.
  const ogg = (c: string) => ({ url: `https://items.example/${H(c)}.ogg`, sha256: H(c) });
  const loaded = {
    ...blaster,
    sounds: { fire: ogg("1"), reload: ogg("2"), equip: ogg("3"), unequip: ogg("4") },
    sends: [{ ...blaster.sends[0]!, speed: 40, stick: 3, spread: 0.015 }],
    rounds: [{ of: "dart", count: 5, reload: 1.4, every: 0.3 }],
    clips: { use: "fire", reload: "reload", rounds: "pose#" },
    plays: { use: "fire", reload: "reload", held: "equip", away: "unequip" },
  };
  const loadedEvent = sign(buildItem({ ...loaded, now: T0 })!);
  const sendTag = loadedEvent.tags.find((t) => t[0] === "sends")!;
  const swap = (more: string[][], drop: string[]) => sign({ kind: loadedEvent.kind, created_at: loadedEvent.created_at, content: "", tags: [...loadedEvent.tags.filter((t) => !drop.includes(t[0]!)), ...more] });
  const numbers = [
    { name: "a_blaster_says_it_all", description: "How its dart flies (speed, stick, spread), five to a load with a 1.4 s reload and 0.3 s between, a count's clip, and its sounds by moment.", event: loadedEvent },
    { name: "says_none_of_it", description: "No numbers, no rounds, no moments of these: what it sends flies as its script asks, and its script counts.", event: plainBlaster },
    { name: "a_number_out_of_limits", description: "A flight number past what anything may (speed 900) or not a number is left out, that word alone; the rest are read.", event: swap([[...sendTag.slice(0, 6), "speed=900", "stick=3", "spread=x", "lift=0.2"]], ["sends"]) },
    { name: "rounds_out_of_limits", description: "A `rounds` of 500, or for a thing it doesn't send, is left out, that tag alone.", event: swap([["rounds", "dart", "500"], ["rounds", "ball", "5"]], ["rounds"]) },
    { name: "two_rounds_for_one_thing", description: "Only the first `rounds` for a thing is read.", event: swap([["rounds", "dart", "6"]], []) },
    { name: "plays_a_sound_it_lacks", description: "A `plays` naming a sound it doesn't have, at a count's moment, or at a moment not on the list, is left out.", event: swap([["plays", "use", "bang"], ["plays", "rounds", "fire"], ["plays", "juggle", "fire"]], ["plays"]) },
    { name: "a_count_clip_with_no_hash", description: "A count's clip must have one `#` for how many are left; without it, it is left out.", event: swap([["clip", "rounds", "pose"]], ["clip"]) },
  ].map((v) => {
    const read = parseItem(v.event as NostrEvent);
    return { ...v, expect: read && { sends: read.sends.map((x) => ({ name: x.name, speed: x.speed ?? null, stick: x.stick ?? null, spread: x.spread ?? null, lift: x.lift ?? null })), rounds: read.rounds, clips: read.clips, plays: read.plays } };
  });
  const numbersOf = (name: string) => numbers.find((v) => v.name === name)!.expect!;
  expectEqual("items/numbers/a_blaster_says_it_all", [numbersOf("a_blaster_says_it_all").rounds, numbersOf("a_blaster_says_it_all").sends[0]!.speed, numbersOf("a_blaster_says_it_all").clips.rounds], [[{ of: "dart", count: 5, reload: 1.4, every: 0.3 }], 40, "pose#"]);
  expectEqual("items/numbers/says_none_of_it", [numbersOf("says_none_of_it").rounds, numbersOf("says_none_of_it").plays, numbersOf("says_none_of_it").sends[0]!.speed], [[], {}, null]);
  expectEqual("items/numbers/a_number_out_of_limits", numbersOf("a_number_out_of_limits").sends[0], { name: "dart", speed: null, stick: 3, spread: null, lift: 0.2 });
  expectEqual("items/numbers/rounds_out_of_limits", numbersOf("rounds_out_of_limits").rounds, []);
  expectEqual("items/numbers/two_rounds_for_one_thing", numbersOf("two_rounds_for_one_thing").rounds.map((r) => r.count), [5]);
  expectEqual("items/numbers/plays_a_sound_it_lacks", numbersOf("plays_a_sound_it_lacks").plays, {});
  expectEqual("items/numbers/a_count_clip_with_no_hash", numbersOf("a_count_clip_with_no_hash").clips, {});
  // A bag (kind 37308): what is read from one, and what a change to one gives its owner to sign.
  const LANTERN = `37303:${PK1}:brass-lantern`;
  const BOOK = `37303:${PK1}:old-book`;
  const had = { kind: BAG_KIND, created_at: T0, tags: [["d", "bag"], ["a", LANTERN], ["t", "kept"], ["a", "37300:" + PK1 + ":not-an-item"], ["bitlogin:site", "https://somewhere.example"], ["alt", "A bag: the items this person has"]], content: "" };
  const bagReading = { description: "Only items are read from it, each once, in order.", event: had, expect: bagIn(had) };
  expectEqual("bag/reading", bagReading.expect, [LANTERN]);
  const changing = [
    { name: "put_one_in", description: "Everything else is kept; a signer's own mark on the last one isn't carried along; the time moves on.", newest: had, change: { add: BOOK, now: T0 } },
    { name: "take_one_out", description: "Only that item goes.", newest: had, change: { remove: LANTERN, now: T0 + 50 } },
    { name: "already_there", description: "Nothing to sign.", newest: had, change: { add: LANTERN, now: T0 + 50 } },
    { name: "not_an_item", description: "A coordinate of another kind: nothing to sign.", newest: had, change: { add: "37300:" + PK1 + ":a-world", now: T0 + 50 } },
    { name: "no_bag_found", description: "No bag could be found, and the person hasn't said they have none: nothing to sign.", newest: null, change: { add: BOOK, now: T0 } },
    { name: "a_first_bag", description: "The person has said they have none: a first one.", newest: null, change: { add: BOOK, now: T0, fromNothing: true } },
  ].map((v) => ({ ...v, expect: changeBag(v.newest, v.change) }));
  expectEqual("bag/put_one_in", [bagIn(changing[0]!.expect), changing[0]!.expect?.created_at, changing[0]!.expect?.tags.some((t) => t[0] === "bitlogin:site"), changing[0]!.expect?.tags.some((t) => t[0] === "t")], [[LANTERN, BOOK], T0 + 1, false, true]);
  expectEqual("bag/take_one_out", bagIn(changing[1]!.expect), []);
  for (const v of changing.slice(2, 5)) expectEqual(`bag/${v.name}`, v.expect, null);
  expectEqual("bag/a_first_bag", bagIn(changing[5]!.expect), [BOOK]);
  // Items in play: what is said in a room, the arc, and what a script may ask for.
  const shotSaid = buildShot({ id: 7, name: "dart", from: [1, 1.4, -2], velocity: [0, 3, -12], stick: 3 })!;
  const play = {
    said: [
      { name: "a_thing_sent_out", text: shotSaid },
      { name: "too_fast", description: "Slowed to the fastest anything may go, and stuck no longer than anything may.", text: "shot:1,dart,0,1,0,0,0,-900,99" },
      { name: "going_nowhere", text: "shot:1,dart,0,1,0,0,0,0,3" },
      { name: "a_name_that_isnt_one", text: "shot:1,DART,0,1,0,0,0,-9,3" },
      { name: "a_hit", text: buildHit({ by: PK1, id: 7, at: [0.1, 1.2, -0.05] })! },
      { name: "a_hit_nowhere_on_a_person", text: `hit:${PK1},7,0,99,0` },
      { name: "a_sound", text: "did:sound,fire" },
      { name: "an_animation", text: "did:clip,reload" },
      { name: "a_sound_that_is_a_path", text: "did:sound,../etc" },
      { name: "health", text: "st:health,3,5" },
      { name: "more_than_full", text: "st:health,6,5" },
    ].map((v) => ({ ...v, expect: { shot: parseShot(v.text), hit: parseHit(v.text), did: parseDid(v.text), state: parseState(v.text) } })),
    arc: [0, 0.25, 0.5, 1].map((t) => ({ shot: shotSaid, t, expect: shotAt(parseShot(shotSaid)!, t).map((n) => Math.round(n * 1e6) / 1e6) })),
    asks: (
      [
        ["play", ["fire"]],
        ["send", ["dart", { speed: 14, stick: 3 }]],
        ["send", ["dart", { speed: 9999, stick: 9999 }]],
        ["show", ["5 / 5 <b>"]],
        ["fetch", ["https://items.example/"]],
        ["play", ["../x"]],
      ] as const
    ).map(([name, args]) => ({ name, args, expect: cleanAsk(name, args) })),
    health: [[5, 1], [1, 3], [5, 99]].map(([value, by]) => ({ value, by, expect: struck(value!, by!) })),
  };
  expectEqual("play/a_thing_sent_out", play.said[0]!.expect.shot?.velocity, [0, 3, -12]);
  expectEqual("play/too_fast", [Math.round(Math.hypot(...play.said[1]!.expect.shot!.velocity)), play.said[1]!.expect.shot!.stick], [PLAY_LIMITS.speed, PLAY_LIMITS.stick]);
  for (const i of [2, 3]) expectEqual(`play/${play.said[i]!.name}`, play.said[i]!.expect.shot, null);
  expectEqual("play/a_hit", play.said[4]!.expect.hit?.id, 7);
  expectEqual("play/a_hit_nowhere", play.said[5]!.expect.hit, null);
  expectEqual("play/a_sound_that_is_a_path", play.said[8]!.expect.did, null);
  expectEqual("play/more_than_full", play.said[10]!.expect.state, null);
  expectEqual("play/asks", play.asks.map((a) => a.expect?.ask ?? null), ["play", "send", "send", "show", null, null]);
  // A world's own lists (protocol/17-items.md, "A world's lists"): whether a world takes an item (`itemAllowed`),
  // and the words its door says (`itemsWords`).
  const L_LANTERN = `37303:${PK2}:brass-lantern`;
  const L_BLASTER = `37303:${PK2}:dart-blaster`;
  const L_STRANGERS = `37303:${PK3}:pinwheel`;
  const worldsFor: { name: string; world: Record<string, unknown> }[] = [
    { name: "says_nothing", world: {} },
    { name: "none", world: { items: "none", items_only: [L_LANTERN] } },
    { name: "play", world: { items: "play" } },
    { name: "only_a_lantern", world: { items_only: [L_LANTERN] } },
    { name: "only_one_maker", world: { items: "allowed", items_only: [PK2] } },
    { name: "all_but_the_blaster", world: { items_refused: [L_BLASTER] } },
    { name: "a_maker_but_not_their_blaster", world: { items_only: [PK2], items_refused: [L_BLASTER] } },
    { name: "refuses_a_maker_it_also_allows", world: { items_only: [L_LANTERN], items_refused: [PK2] } },
    { name: "only_nothing_usable", world: { items_only: ["every-item"] } },
    { name: "refuses_nothing_usable", world: { items_refused: ["every-item"] } },
    { name: "play_with_a_list", world: { items: "play", items_refused: [L_BLASTER] } },
  ];
  const itemLists = {
    most: ITEMS_LISTED_MOST,
    refusedWords: ITEM_REFUSED_WORDS,
    items: { lantern: L_LANTERN, blaster: L_BLASTER, strangers: L_STRANGERS, notAnItem: "37303:nobody:x" },
    worlds: worldsFor.map((w) => ({
      ...w,
      expect: {
        lists: cleanItemLists(w.world).lists,
        allowed: Object.fromEntries(Object.entries({ lantern: L_LANTERN, blaster: L_BLASTER, strangers: L_STRANGERS, notAnItem: "37303:nobody:x" }).map(([k, item]) => [k, itemAllowed(w.world, item)])),
        words: itemsWords(w.world),
      },
    })),
  };
  const allowedOf = (name: string) => itemLists.worlds.find((w) => w.name === name)!.expect.allowed;
  expectEqual("items/lists_says_nothing", allowedOf("says_nothing"), { lantern: true, blaster: true, strangers: true, notAnItem: false });
  expectEqual("items/lists_none", allowedOf("none"), { lantern: false, blaster: false, strangers: false, notAnItem: false });
  expectEqual("items/lists_only_a_lantern", allowedOf("only_a_lantern"), { lantern: true, blaster: false, strangers: false, notAnItem: false });
  expectEqual("items/lists_only_one_maker", allowedOf("only_one_maker"), { lantern: true, blaster: true, strangers: false, notAnItem: false });
  expectEqual("items/lists_all_but", allowedOf("all_but_the_blaster"), { lantern: true, blaster: false, strangers: true, notAnItem: false });
  expectEqual("items/lists_block_beats_allow", [allowedOf("a_maker_but_not_their_blaster"), allowedOf("refuses_a_maker_it_also_allows")], [{ lantern: true, blaster: false, strangers: false, notAnItem: false }, { lantern: false, blaster: false, strangers: false, notAnItem: false }]);
  expectEqual("items/lists_unusable", [allowedOf("only_nothing_usable").lantern, allowedOf("refuses_nothing_usable").lantern], [false, true]);
  expectEqual(
    "items/lists_words",
    itemLists.worlds.map((w) => w.expect.words),
    [null, "No items here", "Items are part of play here", "Only some items here", "Only some items here", "Only some items here", "Only some items here", "Only some items here", "Only some items here", null, "Items are part of play here"],
  );
  // What a maker is told of their description before it is signed (`itemProblems`), and that `buildItem` is null
  // exactly where it finds an error.
  const pathCode = (xs: { path: string; code: string }[]) => xs.map((x) => [x.path, x.code]);
  const good = { d: "tin-mug", title: "Tin mug", model: lantern.model, size: [0.1, 0.1, 0.1] as [number, number, number] };
  const checkingCases: { name: string; why: string; input: unknown; errors: string[][]; warnings: string[][] }[] = [
    { name: "a_plain_item", why: "The least an item may say: a name, a title, a model at an https address with its hash, and a size.", input: good, errors: [], warnings: [] },
    { name: "the_lantern", why: "Everything the lantern says is usable.", input: lantern, errors: [], warnings: [] },
    { name: "not_an_item", why: "Not an object at all.", input: ["tin-mug"], errors: [["item", "not-an-item"]], warnings: [] },
    { name: "every_least_word_wrong", why: "Each of the four words an item needs, wrong, each said by itself.", input: { d: "Tin Mug", title: "  ", model: { url: "http://items.example/m.glb", sha256: "a".repeat(64) }, size: [0.1, 5, 0.1] }, errors: [["d", "name"], ["title", "title"], ["model", "file"], ["size", "size"]], warnings: [] },
    { name: "a_model_with_no_hash", why: "A model must be named by its hash.", input: { ...good, model: { url: "https://items.example/m.glb" } }, errors: [["model", "file"]], warnings: [] },
    { name: "words_left_out", why: "What a reader would leave out alone is a warning, and the item is still signed: an unknown behaviour and fit, a moment that isn't one, a title cut to fit.", input: { ...good, title: "A tin mug ".repeat(8), behaviors: ["holdable", "throwable"], fits: ["pocket"], clips: { dance: "Dance" } }, errors: [], warnings: [["title", "cut"], ["clips.dance", "unknown"], ["behaviors[1]", "unknown"], ["fits[0]", "unknown"]] },
    { name: "sounds_and_sends", why: "A sound named by no plain word, a thing sent with no size, and a moment's sound that isn't one of its own.", input: { ...good, sounds: { Fire: lantern.model }, sends: [{ name: "dart", model: lantern.model }], plays: { use: "bang" } }, errors: [["sounds.Fire", "plain-name"], ["sends[0].size", "size"], ["plays.use", "sound"]], warnings: [] },
    { name: "rounds_for_nothing_sent", why: "Rounds are for a thing it sends, once each.", input: { ...good, sends: [{ name: "dart", model: lantern.model, size: [0.01, 0.01, 0.05] }], rounds: [{ of: "ball", count: 5 }, { of: "dart", count: 0 }] }, errors: [["rounds[0].of", "rounds-of"], ["rounds[1]", "range"]], warnings: [] },
    { name: "held_out_of_its_box", why: "A grip far outside its box, a carry that isn't one, and a muzzle on an item that sends nothing.", input: { ...good, grips: [{ at: [0, 2, 0], palm: [1, 0, 0], fingers: [0, 0, 1], close: "wrap" }], carry: "pocket", muzzle: [0, 0.05, 0] }, errors: [["grips[0]", "grip"], ["carry", "carry"], ["muzzle", "muzzle"]], warnings: [] },
    { name: "lists_that_arent", why: "A list given as anything else is said, not thrown on.", input: { ...good, colliders: "box", sends: {}, tints: 3 }, errors: [["colliders", "not-a-list"], ["sends", "not-a-list"], ["tints", "not-a-list"]], warnings: [] },
  ];
  const checking = checkingCases.map((c) => {
    const got = itemProblems(c.input);
    expectEqual(`items/checking ${c.name} errors`, pathCode(got.errors), c.errors);
    expectEqual(`items/checking ${c.name} warnings`, pathCode(got.warnings), c.warnings);
    const built = !!(c.input && typeof c.input === "object" && !Array.isArray(c.input) && buildItem({ ...(c.input as ItemInput), now: T0 }));
    expectEqual(`items/checking ${c.name} built`, built, c.errors.length === 0);
    return { name: c.name, why: c.why, input: c.input, expect: got, built };
  });
  // What a description's tags are, written from what its maker said (`buildItem`), for a signer that writes them itself
  // (BitLogin's `item` ask, 2026-12-16): every tag in buildItem's order, whatever order the input came in, numbers as
  // `said` writes them, and null where `itemProblems` finds an error. `created_at` is the signer's; the content empty.
  const sound = (c: string) => ({ url: `https://items.example/${H(c)}.ogg`, sha256: H(c) });
  // A thing for sale through a platform (NSWP-10, "A maker's own note as the listing"): the same test platform, service
  // and maker as selling.json's, its sale made from the platform's terms (`saleFromTerms`) and its tags those
  // `thingForSaleTags` writes, the maker's share under the key that signs it (`maker`).
  const SALE_SERVICE: ReceiptIssuer = { name: "A test service", service: "https://unlock.test", pubkey: getPublicKey(sha256(utf8ToBytes("nswp test vector receipt service"))) };
  const SALE_MAKER = getPublicKey(sha256(utf8ToBytes("nswp test vector maker")));
  const saleTerms = { platform: getPublicKey(sha256(utf8ToBytes("nswp test vector platform"))), rate: 800, placeMax: null, service: SALE_SERVICE, policy: `30078:${SALE_SERVICE.pubkey}:bitunlock:service-policy:v1`, eventId: "" };
  const saleOf = (ask: { sats: number; days?: number; placePercent?: number }): ItemSale => {
    const made = saleFromTerms(saleTerms, ask);
    if (!made.ok) throw new Error(`items/building sale: ${made.why}`);
    return made.sale;
  };
  const forSale = saleOf({ sats: 1000, days: 30, shopPercent: 10 });
  const buildingCases: { name: string; why: string; input: Record<string, unknown>; maker?: string }[] = [
    { name: "a_plain_item", why: "The least: its name, title, model and size, then `alt`.", input: good },
    {
      name: "a_hat",
      why: "A worn thing (protocol/17-items.md, \"Worn things\"): wearable, fits the head, with two colours left to whoever wears it.",
      input: {
        d: "horns",
        title: "Horns",
        summary: "Two curved horns, each with a collar at its base.",
        model: lantern.model,
        thumb: lantern.thumb,
        size: [0.32, 0.174, 0.074],
        behaviors: ["wearable"],
        fits: ["head"],
        tints: [
          { slot: "horns", label: "Horns", color: "#c0262e" },
          { slot: "collars", label: "Collars", color: "#1c2532" },
        ],
      },
    },
    { name: "the_lantern", why: "A hit box, animations, where it fits, a script and a licence. (BitLogin's first cut refuses an ask with a script: the tags are NSWP-17's either way.)", input: lantern },
    {
      name: "a_dart_blaster",
      why: "Everything a thing that sends does: sounds, a send with its flight, rounds, moments' sounds, a hit, the presses' words, an aim, two grips, a carry and a muzzle. Numbers to three places: a grip at 0.0225 is written 0.023.",
      input: {
        d: "dart-blaster",
        title: "Dart blaster",
        model: lantern.model,
        size: [0.075, 0.24, 0.306],
        behaviors: ["holdable"],
        fits: ["hand-right"],
        sounds: { fire: sound("1"), reload: sound("2"), equip: sound("3") },
        sends: [{ name: "dart", model: lantern.model, size: [0.02, 0.02, 0.09], lands: "fire", trail: 0.22, speed: 40, stick: 3, spread: 0.015 }],
        rounds: [{ of: "dart", count: 5, reload: 1.4, every: 0.3 }],
        clips: { use: "fire", reload: "reload", rounds: "pose#" },
        plays: { use: "fire", reload: "reload", held: "equip" },
        effects: [{ of: "dart", state: "health", take: 1 }],
        does: { use: "Fire", second: "Look along it" },
        aim: { at: [0, 0.217, -0.076], zoom: 0.6 },
        grips: [
          { at: [0.0225, 0.056, 0.108], palm: [-1, 0, 0], fingers: [0, -0.35, -1], close: "wrap", trigger: [0, 0.092, 0.053] },
          { at: [0, -0.01, 0.105], palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: 0.5 },
        ],
        carry: "aimed",
        muzzle: [0, 0.141, -0.153],
      },
    },
    {
      name: "its_own_order",
      why: "Given in another order, written in the builder's: behaviours, fits and moments each in their list's order, `use` and `guests` after `fits`, the licence last but `alt`.",
      input: {
        license: "CC0-1.0",
        guests: false,
        use: "granted",
        fits: ["hand-right", "place", "head"],
        behaviors: ["wearable", "holdable"],
        clips: { use: "Flare", idle: "Swing" },
        size: [0.2, 0.2, 0.2],
        model: lantern.model,
        title: "Members' badge",
        d: "members-badge",
      },
    },
    { name: "refused", why: "Each word it needs, wrong: no tags at all, and a signer refuses it (`why` `item`).", input: { d: "Tin Mug", title: "  ", model: { url: "http://items.example/m.glb", sha256: H("a") }, size: [0.1, 5, 0.1] } },
    {
      name: "for_sale_through_a_platform",
      why: "For sale through a platform, from its terms: 1,000 sats for 30 days, the world it is bought in offered 10%. The sale's tags come after the licence and before `alt`: the price, the service, the platform and every share, the maker's (82%) under `maker`, the key that signs it.",
      input: { ...good, d: "tin-mug-for-sale", title: "Tin mug for sale", license: "CC-BY-4.0", sale: forSale },
      maker: SALE_MAKER,
    },
    { name: "for_sale_for_good", why: "For sale for good, with no world offered a share: no `nswp:term` and no `place`.", input: { ...good, sale: saleOf({ sats: 2500 }) }, maker: SALE_MAKER },
    {
      name: "a_sale_with_no_platform",
      why: "A sale is always through a platform: one that names none (only a price) is no sale, and the description is refused, never signed without its sale.",
      input: { ...good, sale: { sats: 1000 } },
      maker: SALE_MAKER,
    },
    {
      name: "a_sale_that_leaves_the_maker_nothing",
      why: "The platform's and a world's shares the whole price: refused, as the terms would never make it.",
      input: { ...good, sale: { ...forSale, place: 9200 } },
      maker: SALE_MAKER,
    },
  ];
  const building = buildingCases.map((c) => {
    const made = buildItem({ ...(c.input as unknown as ItemInput), now: T0, ...(c.maker ? { maker: c.maker } : {}) });
    return { name: c.name, why: c.why, input: c.input, ...(c.maker ? { maker: c.maker } : {}), expect: made ? made.tags : null };
  });
  expectEqual("items/building_refused", building.find((b) => b.name === "refused")!.expect, null);
  expectEqual("items/building_built", building.map((b) => b.expect !== null), [true, true, true, true, true, false, true, true, false, false]);
  const saleTagsOf = (name: string) => building.find((b) => b.name === name)!.expect!.filter((x) => !["d", "title", "model", "size", "colliders", "collider", "license", "alt"].includes(x[0]!));
  expectEqual("items/building_for_sale", saleTagsOf("for_sale_through_a_platform"), thingForSaleTags(forSale, SALE_MAKER));
  expectEqual("items/building_for_sale_order", building.find((b) => b.name === "for_sale_through_a_platform")!.expect!.slice(-2).map((x) => x[0]), ["nswp:share", "alt"]);
  expectEqual("items/building_order", building.find((b) => b.name === "its_own_order")!.expect!.map((x) => x[0]), ["d", "title", "model", "size", "clip", "clip", "behavior", "behavior", "fits", "use", "guests", "license", "alt"]);
  files["items.json"] = {
    description:
      "Items (protocol/17-items.md, kinds 37303 and 37308). `reading`: what a reader takes from one event (`parseItem`), or null where it isn't an item. A reader checks the signature besides, and checks every file against the hash it is named with before using it. `held`: where an item is held from, as a reader takes it from one event (`parseItem`'s `grips`, `carry` and `muzzle`): the main hand's grip first, a tag out of the limits dropped alone and never the note, an unknown close read as `wrap` and an unknown carry as none. `holding`: how a thing is held, as a reader takes it to draw (`howHeld`), from what the item says (`item`: its size, colliders, aim, what it sends, and any grips, carry and muzzle it says): its grips (the main hand's first, each with how far it closes), how it is carried, where what it sends leaves it, and whether any of it was worked out rather than said. `numbers`: an item's numbers, rounds and moments as a reader takes them from one event (`parseItem`'s `sends` flight words, `rounds`, `clips` and `plays`), a word or tag out of its limits left out alone. `bag.reading`: the items read from a bag (`bagIn`). `bag.changing`: what `changeBag` gives its owner to sign, from the newest bag found and one change, or null where there is nothing to sign. `play.said`: what each thing said in a room is read as (`parseShot`, `parseHit`, `parseDid`, `parseState`), null where it isn't one. `play.arc`: where a thing is `t` seconds after it was sent out (`shotAt`). `play.asks`: what a script's ask is taken as (`cleanAsk`), or null. `play.health`: what is left after a thing takes `by` (`struck`). `itemLists`: a world's own lists of the items it takes (`items_only`, `items_refused`; at most `most` each): for each world, the lists as a reader takes them (`cleanItemLists`), whether it takes each of `items` (`itemAllowed`: `none` refuses all whatever the lists say, a refusal beats an allowing, a list with nothing usable in it lets nothing in where it is only-these and refuses nothing where it is all-but), and its door's words (`itemsWords`). An item it refuses says `refusedWords` to its holder. `checking`: what a maker is told of a description before it is signed (`itemProblems`): `errors` stop it being signed at all, and `buildItem` is null exactly where there is one (`built`); `warnings` are what a reader leaves out alone, the rest kept. Each is a `code`, a `path` into the description and a `message` for its maker. `building`: the tags a signer that writes them itself puts on a description, from what its maker said (`buildItem`; BitLogin's `item` ask): every tag in this order, whatever order the input came in, numbers to three places as written here, and null where `checking` finds an error. Kind 37303, `created_at` the signer's, content empty. A thing for sale (`sale`, from a platform's terms as selling.json's) also gives `maker`, the key that signs it: its share is written under that key, so a signer puts its own there.",
    testKeys,
    reading,
    held,
    holding,
    numbers,
    bag: { reading: bagReading, changing },
    play,
    itemLists,
    checking,
    building,
  };
}

// ---- Receipts, in both forms (protocol/10-identity.md, "Tips, buying, and receipts"): what a kit believes. The second
// form's three examples are BitUnlock's own, copied as they are from its main a19763e (`test-vectors/entitlement-v2.json`),
// so the kit and the service are checked against the same documents. Signed here by a test service passed in as the
// one believed (`issuers`): nothing here can sign as BitUnlock.
{
  const ISSUER_KEY = sha256(utf8ToBytes("nswp test vector receipt service"));
  const issuer: ReceiptIssuer = { name: "A test service", service: "https://unlock.test", pubkey: getPublicKey(ISSUER_KEY) };
  const NOW = 1796400000;
  const BITUNLOCK = {
    "platformLightningSale": {
      "schemaVersion": 2,
      "protocolVersion": "seller-unlock-service-v1",
      "accessPolicy": "perpetual-v1",
      "status": "active",
      "acquired": "bought",
      "paidBy": "lightning",
      "holderPubkey": "3333333333333333333333333333333333333333333333333333333333333333",
      "tenantId": "tenant_vector_000001",
      "sellerPubkey": "2222222222222222222222222222222222222222222222222222222222222222",
      "makerPubkey": "4444444444444444444444444444444444444444444444444444444444444444",
      "platformTerms": "7777777777777777777777777777777777777777777777777777777777777777",
      "productCoordinate": "37303:4444444444444444444444444444444444444444444444444444444444444444:hat-001",
      "orderId": "order_test_000000002",
      "fulfillmentId": "fulfillment_platform_lightning_0001",
      "claimEpoch": 202612,
      "paymentHashes": [
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
        "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
      ],
      "shareMarks": [
        "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
      ],
      "feeRate": {
        "feeBps": 100,
        "minimumSats": 1,
        "maximumSats": 5000
      },
      "issuedAt": 1796300000
    },
    "ecashGift": {
      "schemaVersion": 2,
      "protocolVersion": "seller-unlock-service-v1",
      "accessPolicy": {
        "kind": "term-v1",
        "expiresAt": 1798892000
      },
      "status": "active",
      "acquired": "bought",
      "paidBy": "ecash",
      "holderPubkey": "3333333333333333333333333333333333333333333333333333333333333333",
      "giftFrom": "5555555555555555555555555555555555555555555555555555555555555555",
      "tenantId": "tenant_vector_000001",
      "sellerPubkey": "2222222222222222222222222222222222222222222222222222222222222222",
      "makerPubkey": "4444444444444444444444444444444444444444444444444444444444444444",
      "platformTerms": "7777777777777777777777777777777777777777777777777777777777777777",
      "productCoordinate": "37303:4444444444444444444444444444444444444444444444444444444444444444:skin-001",
      "orderId": "order_test_000000003",
      "fulfillmentId": "fulfillment_ecash_gift_000001",
      "claimEpoch": 202612,
      "shareMarks": [
        "9331afca867c5e60df9b8b8758e0ef15453ae7a01cdb1d6b25bcc0114be2cf31",
        "fa0f59d2a12beed94b3526544cd87b3510b5f1ecc80bd5d6795efe0efea8625f",
        "2ed17a48d136751c48338942937e7b76c984de21cdd09d8d8d66f129cd5cb20c"
      ],
      "feeRate": {
        "feeBps": 100,
        "minimumSats": 1,
        "maximumSats": 5000
      },
      "issuedAt": 1796300000
    },
    "grant": {
      "schemaVersion": 2,
      "protocolVersion": "seller-unlock-service-v1",
      "accessPolicy": "perpetual-v1",
      "status": "active",
      "acquired": "granted",
      "holderPubkey": "3333333333333333333333333333333333333333333333333333333333333333",
      "grantedBy": "6666666666666666666666666666666666666666666666666666666666666666",
      "tenantId": "tenant_vector_000001",
      "sellerPubkey": "2222222222222222222222222222222222222222222222222222222222222222",
      "productCoordinate": "30078:2222222222222222222222222222222222222222222222222222222222222222:world-invite-001",
      "orderId": "grant_test_000000001",
      "fulfillmentId": "fulfillment_grant_00000001",
      "claimEpoch": 202612,
      "shareMarks": [],
      "issuedAt": 1796300000
    }
  } as const;
  const firstForm = { schemaVersion: 1, protocolVersion: "seller-unlock-service-v1", accessPolicy: "perpetual-v1", status: "active", buyerPubkey: "3".repeat(64), tenantId: "tenant_vector_000001", sellerPubkey: "2".repeat(64), productCoordinate: `30078:${"2".repeat(64)}:museum-day-pass`, orderId: "order_test_000000001", fulfillmentId: "fulfillment_first_form_0001", claimEpoch: 202611, issuedAt: 1796300000 };
  const signed = (doc: Record<string, unknown>, d = `bitunlock:entitlement:v${doc.schemaVersion}:${String(doc.fulfillmentId)}`) => finalizeEvent({ kind: 30078, created_at: 1796300000, tags: [["d", d]], content: JSON.stringify(doc) }, ISSUER_KEY, AUX);
  const without = (doc: Record<string, unknown>, ...keys: string[]) => Object.fromEntries(Object.entries(doc).filter(([k]) => !keys.includes(k)));
  const sale = BITUNLOCK.platformLightningSale as unknown as Record<string, unknown>;
  const byMaker: Record<string, unknown> = { ...sale, sellerPubkey: sale.makerPubkey, shopPubkey: sale.sellerPubkey, listingEventId: "8".repeat(64) };
  const gift = BITUNLOCK.ecashGift as unknown as Record<string, unknown>;
  const grant = BITUNLOCK.grant as unknown as Record<string, unknown>;
  const cases = [
    { name: "first_form", description: "The first form: a thing sold by its seller, whose key is in its coordinate.", event: signed(firstForm) },
    { name: "a_platform_sale_over_lightning", description: "BitUnlock's own example: a hat sold through a platform over Lightning. The seller is the platform; the coordinate is the hat's own (37303) under the maker's key, since the thing's own note is the listing.", event: signed(sale) },
    { name: "sold_by_its_maker_through_a_shop", description: "The same sale as it is signed from now on: the seller is the maker, the platform that sold it stands by itself (`shopPubkey`), and the very note that was bought is named (`listingEventId`).", event: signed(byMaker) },
    { name: "sold_by_its_maker_through_their_own_shop", description: "A maker who is also the platform: one key in all three places.", event: signed({ ...byMaker, shopPubkey: byMaker.makerPubkey }) },
    { name: "a_note_named_on_an_older_sale", description: "The note bought may be named on any receipt of the second form.", event: signed({ ...sale, listingEventId: "8".repeat(64) }) },
    { name: "a_shop_beside_another_seller", description: "Where the shop is named by itself, the maker is the seller: anything else says two things, and is no receipt.", event: signed({ ...sale, shopPubkey: "2".repeat(64) }) },
    { name: "a_shop_with_no_maker", description: "A shop is named only beside a maker.", event: signed({ ...grant, shopPubkey: "2".repeat(64) }) },
    { name: "a_shop_that_is_no_key", description: "Nor by a name.", event: signed({ ...byMaker, shopPubkey: "BitPortal" }) },
    { name: "a_note_that_is_no_event", description: "The note bought is named by its event id.", event: signed({ ...byMaker, listingEventId: "the newest" }) },
    { name: "an_ecash_gift_for_a_time", description: "BitUnlock's own example: a skin given as a gift, paid in ecash, for a time. Its holder is who it was given to, and who gave it is named.", event: signed(gift) },
    { name: "a_grant", description: "BitUnlock's own example: an invitation, granted with no price.", event: signed(grant) },
    { name: "the_gift_run_out", description: "The gift, read after its time is up.", event: signed(gift), now: 1798892000 },
    { name: "the_second_form_under_the_first_name", description: "A receipt filed under another form's name is not that receipt.", event: signed(sale, `bitunlock:entitlement:v1:${String(sale.fulfillmentId)}`) },
    { name: "a_platform_sale_whose_coordinate_is_the_platform", description: "Through a platform, the note sold is the maker's own: a coordinate under any other key is not this receipt.", event: signed({ ...sale, productCoordinate: `30078:${String(sale.sellerPubkey)}:hat-001` }) },
    { name: "a_maker_with_no_terms", description: "A maker and the terms sold under are both named, or neither.", event: signed(without(sale, "platformTerms")) },
    { name: "a_sale_with_no_share_marks", description: "A sale has a mark for each payment.", event: signed({ ...sale, shareMarks: [] }) },
    { name: "lightning_with_no_payment_hashes", description: "A Lightning sale names its payment hashes.", event: signed(without(sale, "paymentHashes")) },
    { name: "a_grant_that_was_paid", description: "A grant says nothing of paying.", event: signed({ ...grant, paidBy: "ecash" }) },
    { name: "a_grant_with_no_granter", description: "A grant names who granted it.", event: signed(without(grant, "grantedBy")) },
    { name: "a_third_form", description: "A form this doesn't know is not read at all.", event: signed({ ...sale, schemaVersion: 3 }, `bitunlock:entitlement:v2:${String(sale.fulfillmentId)}`) },
    { name: "a_thing_of_its_own_kind_with_no_maker", description: "A thing's own kind is taken only through a platform: sold by its seller, the listing is kind 30078.", event: signed({ ...grant, productCoordinate: `37300:${String(grant.sellerPubkey)}:world-invite-001` }) },
    { name: "the_first_form_with_a_things_own_kind", description: "Nor in the first form.", event: signed({ ...firstForm, productCoordinate: `37303:${"2".repeat(64)}:a-hat` }) },
  ].map((v) => ({ ...v, now: v.now ?? NOW, expect: readReceipt(v.event, { issuers: [issuer], now: v.now ?? NOW }) }));
  const by = (name: string) => cases.find((v) => v.name === name)!.expect;
  const good = (name: string) => by(name) as { ok: true; receipt: Record<string, unknown> };
  const sold = (name: string) => { const x = good(name).receipt; return [x.seller, x.maker, x.shop, x.listingEvent]; };
  const [SHOP, HATTER] = ["2".repeat(64), "4".repeat(64)];
  expectEqual("receipts/sold_by_its_maker_through_a_shop", sold("sold_by_its_maker_through_a_shop"), [HATTER, HATTER, SHOP, "8".repeat(64)]);
  expectEqual("receipts/sold_by_its_maker_through_their_own_shop", sold("sold_by_its_maker_through_their_own_shop"), [HATTER, HATTER, HATTER, "8".repeat(64)]);
  expectEqual("receipts/an older sale's shop is its seller", sold("a_platform_sale_over_lightning"), [SHOP, HATTER, SHOP, null]);
  expectEqual("receipts/a_grant has no shop", sold("a_grant"), [SHOP, null, null, null]);
  for (const name of ["a_shop_beside_another_seller", "a_shop_with_no_maker", "a_shop_that_is_no_key", "a_note_that_is_no_event"]) expectEqual(`receipts/${name}`, by(name), { ok: false, why: "not-a-receipt" });
  expectEqual("receipts/first_form", good("first_form").receipt.form, 1);
  expectEqual("receipts/a_platform_sale_over_lightning", [good("a_platform_sale_over_lightning").receipt.seller, good("a_platform_sale_over_lightning").receipt.maker, good("a_platform_sale_over_lightning").receipt.paidBy, good("a_platform_sale_over_lightning").receipt.buyer], ["2".repeat(64), "4".repeat(64), "lightning", "3".repeat(64)]);
  expectEqual("receipts/an_ecash_gift_for_a_time", [good("an_ecash_gift_for_a_time").receipt.giftFrom, good("an_ecash_gift_for_a_time").receipt.expiresAt], ["5".repeat(64), 1798892000]);
  expectEqual("receipts/a_grant", [good("a_grant").receipt.acquired, good("a_grant").receipt.grantedBy, good("a_grant").receipt.paidBy, good("a_grant").receipt.maker], ["granted", "6".repeat(64), null, null]);
  expectEqual("receipts/the_gift_run_out", by("the_gift_run_out"), { ok: false, why: "run-out" });
  expectEqual("receipts/a_platform_sale_names_the_hat", [good("a_platform_sale_over_lightning").receipt.listing, good("an_ecash_gift_for_a_time").receipt.listing], [`37303:${"4".repeat(64)}:hat-001`, `37303:${"4".repeat(64)}:skin-001`]);
  for (const name of ["the_second_form_under_the_first_name", "a_platform_sale_whose_coordinate_is_the_platform", "a_maker_with_no_terms", "a_sale_with_no_share_marks", "lightning_with_no_payment_hashes", "a_grant_that_was_paid", "a_grant_with_no_granter", "a_third_form", "a_thing_of_its_own_kind_with_no_maker", "the_first_form_with_a_things_own_kind"]) expectEqual(`receipts/${name}`, by(name), { ok: false, why: "not-a-receipt" });
  files["receipts.json"] = {
    description:
      "Receipts in both forms (protocol/10-identity.md, \"Tips, buying, and receipts\"; `readReceipt`). Each `event` is signed by a TEST service (`issuer`), passed in as the one believed: nothing here can sign as BitUnlock. The second form's three good examples are BitUnlock's own documents, copied as they are from its main a19763e (test-vectors/entitlement-v2.json). `expect` is what a kit reads at `now` (seconds): the receipt as it believes it, or why it isn't one. `buyer` is who has it: the first form's buyerPubkey, the second's holderPubkey. In a sale through a platform the coordinate is the thing's own (a hat's 37303:<maker>:<d>), its key the maker's, and the seller is the platform; any other receipt names a listing of kind 30078.",
    issuer: { ...issuer, secretKey: bytesToHex(ISSUER_KEY), label: "nswp test vector receipt service" },
    cases,
  };
}

// ---- The list of cancelled receipts (BitUnlock's PLATFORM_SELLING_SHAPES.md, 6a; `readCancelled`, `cancelledMark`,
// `cancelledAnswer`). Built to the settled shape before BitUnlock served one; its own examples are `fromBitUnlock`.
// Signed by the same test service as the receipts, passed in as the one believed.
{
  const ISSUER_KEY = sha256(utf8ToBytes("nswp test vector receipt service"));
  const issuer: ReceiptIssuer = { name: "A test service", service: "https://unlock.test", pubkey: getPublicKey(ISSUER_KEY) };
  const OTHER_KEY = sha256(utf8ToBytes("nswp test vector stranger service"));
  const ISSUED = 1796300000;
  const UNTIL = ISSUED + 86400;
  const fulfillments = ["fulfillment_grant_00000001", "fulfillment_first_form_0001", "fulfillment_6f1c2a4e-8b3d-4f7a-9e21-0c5d7b9a3e18"];
  const marks = fulfillments.map((fulfillment) => ({ fulfillment, mark: cancelledMark(fulfillment) }));
  const [m0, m1, m2] = marks.map((m) => m.mark) as [string, string, string];
  const note = (content: unknown, o: { d?: string; at?: number; key?: Uint8Array } = {}) =>
    finalizeEvent({ kind: 30078, created_at: o.at ?? ISSUED, tags: [["d", o.d ?? "bitunlock:cancelled:v1"]], content: typeof content === "string" ? content : JSON.stringify(content) }, o.key ?? ISSUER_KEY, AUX);
  const body = (cancelled: unknown, more: Record<string, unknown> = {}) => ({ v: 1, issuedAt: ISSUED, validUntil: UNTIL, cancelled, ...more });
  const shown = (r: CancelledRead) => (r.ok ? { ok: true, part: r.list.part, signedAt: r.list.signedAt, issuedAt: r.list.issuedAt, validUntil: r.list.validUntil, marks: [...r.list.marks].map(([m, e]) => (e === null ? [m] : [m, e])) } : r);
  const tampered = (() => {
    const e = note(body([[m0]]));
    return { ...e, content: JSON.stringify(body([])) };
  })();
  const reading = [
    { name: "two_cancelled", description: "One receipt for a time and one for good, both taken back.", event: note(body([[m0, ISSUED + 3600], [m1]])) },
    { name: "none_cancelled", description: "Nothing taken back: an empty list in date still answers \"clear\".", event: note(body([])) },
    { name: "a_part", description: "One part of a split list: every mark on it begins with its digit.", event: note(body([[m2]]), { d: `bitunlock:cancelled:v1:${m2[0]}` }) },
    { name: "the_same_mark_twice", description: "A mark named twice: the later end counts, and \"for good\" beats any end.", event: note(body([[m0, 1798000000], [m0, 1798892000], [m1, 1798000000], [m1]])) },
    { name: "a_part_with_a_stranger", description: "A mark on a part that isn't that part's: the whole copy is refused.", event: note(body([[m2], [m2[0] === "0" ? "1".repeat(32) : "0".repeat(32)]]), { d: `bitunlock:cancelled:v1:${m2[0]}` }) },
    { name: "a_mark_not_hex", description: "One entry it can't read refuses the whole copy: a copy understood in part could leave out the very receipt taken back.", event: note(body([[m0], ["not-a-mark"]])) },
    { name: "a_mark_in_capitals", description: "Marks are lowercase hex.", event: note(body([[m0.toUpperCase()]])) },
    { name: "an_end_not_a_number", description: "An entry's end is whole seconds.", event: note(body([[m0, "1798892000"]])) },
    { name: "three_in_an_entry", description: "An entry is a mark, or a mark and its end.", event: note(body([[m0, 1798892000, 1]])) },
    { name: "another_version", description: "A list in a version this doesn't know is not read.", event: note(body([], { v: 2 })) },
    { name: "valid_before_issued", description: "A list must be good for some time after it is issued.", event: note(body([], { validUntil: ISSUED })) },
    { name: "another_name", description: "A note under any other name is not the list.", event: note(body([]), { d: "bitunlock:cancelled:v2" }) },
    { name: "a_stranger_signed_it", description: "Signed by a service that isn't believed.", event: note(body([]), { key: OTHER_KEY }) },
    { name: "changed_after_signing", description: "Its words changed after it was signed.", event: tampered },
  ].map((v) => ({ ...v, expect: shown(readCancelled(v.event, { issuers: [issuer] })) }));
  const read = (name: string) => readCancelled(reading.find((v) => v.name === name)!.event, { issuers: [issuer] });
  const listOf = (name: string) => {
    const r = read(name);
    if (!r.ok) throw new Error(`cancelled/${name} should read`);
    return r.list;
  };
  const asking = [
    { name: "on_the_list", description: "A receipt taken back, and not yet run out.", list: "two_cancelled", mark: m1, now: ISSUED + 600 },
    { name: "on_the_list_after_its_end", description: "A receipt for a time, cancelled, read after it would have run out: the list no longer says so, and the receipt itself is refused as run out.", list: "two_cancelled", mark: m0, now: ISSUED + 3600 },
    { name: "not_on_the_list", description: "A list in date that doesn't name it.", list: "two_cancelled", mark: m2, now: ISSUED + 600 },
    { name: "past_valid_until", description: "Past the list's validUntil with no newer copy: whether it was taken back can't be told, so nothing paid is drawn on anyone else.", list: "two_cancelled", mark: m2, now: UNTIL },
    { name: "cancelled_past_valid_until", description: "A cancellation already known stays known past the list's date.", list: "two_cancelled", mark: m1, now: UNTIL + 86400 },
    { name: "another_part", description: "A part answers only for marks that begin with its digit.", list: "a_part", mark: m2[0] === "0" ? "1".repeat(32) : "0".repeat(32), now: ISSUED + 600 },
    { name: "its_own_part", description: "A part answers for its own marks: this one is on it.", list: "a_part", mark: m2, now: ISSUED + 600 },
  ].map((v) => ({ ...v, expect: cancelledAnswer(listOf(v.list), v.mark, v.now) }));
  // BitUnlock's own examples, copied as they are from its main 1621471 (`test-vectors/cancelled-list-v1.json`): its
  // marks, the content of its list as of `issuedAt` (the receipt that has run out left off), and that list as its
  // route serves it, the signed note itself, signed by BitUnlock's public test service key (secret key 11).
  const BITUNLOCK = {
    "marks": [
      {
        "fulfillmentId": "fulfillment_0123456789abcdef0123456789abcdef",
        "mark": "0bbe37e302896ea99744bed2dd61ed6c"
      },
      {
        "fulfillmentId": "fulfillment_platform_lightning_0001",
        "mark": "3760f8d8412363ba07ced9b7c6e35d26"
      },
      {
        "fulfillmentId": "fulfillment_ecash_gift_000001",
        "mark": "573ac5e916f4ba0d57789372e5decd0a"
      }
    ],
    "cancelled": [
      {
        "fulfillmentId": "fulfillment_0123456789abcdef0123456789abcdef"
      },
      {
        "fulfillmentId": "fulfillment_platform_lightning_0001",
        "expiresAt": 1798892000
      },
      {
        "fulfillmentId": "fulfillment_ecash_gift_000001",
        "expiresAt": 1796200000
      }
    ],
    "list": {
      "v": 1,
      "issuedAt": 1796300000,
      "validUntil": 1796386400,
      "cancelled": [
        [
          "0bbe37e302896ea99744bed2dd61ed6c"
        ],
        [
          "3760f8d8412363ba07ced9b7c6e35d26",
          1798892000
        ]
      ]
    },
    "servicePubkey": "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb",
    "signedNote": {
      "kind": 30078,
      "created_at": 1796300000,
      "tags": [
        [
          "d",
          "bitunlock:cancelled:v1"
        ]
      ],
      "content": "{\"v\":1,\"issuedAt\":1796300000,\"validUntil\":1796386400,\"cancelled\":[[\"0bbe37e302896ea99744bed2dd61ed6c\"],[\"3760f8d8412363ba07ced9b7c6e35d26\",1798892000]]}",
      "pubkey": "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb",
      "id": "bd290f1851dbfa3ff7ebca15310a42d26fce39f2c0611db2ccb6d51f38e26862",
      "sig": "4753c18fd256f73fd8bf8023469b0fed19673c120118a10fc0c53059f352d0ae5b3b7b832dfa919f0ef5f58dc833b5d8651b6f26d6b34963f044a34cd51d6fc1"
    }
  } as const;
  for (const m of BITUNLOCK.marks) expectEqual(`cancelled/bitunlock_mark_${m.fulfillmentId}`, cancelledMark(m.fulfillmentId), m.mark);
  const theirIssuer: ReceiptIssuer = { name: "BitUnlock's public test service (secret key 11)", service: "https://unlock.test", pubkey: BITUNLOCK.servicePubkey };
  const theirs = BITUNLOCK.signedNote as unknown as NostrEvent;
  expectEqual("cancelled/bitunlock_note_is_its_list", JSON.parse(theirs.content), BITUNLOCK.list);
  const theirsRead = readCancelled(theirs, { issuers: [theirIssuer] });
  if (!theirsRead.ok) throw new Error("cancelled/bitunlock_list should read");
  const fromBitUnlock = {
    source: "BitUnlock main 1621471, test-vectors/cancelled-list-v1.json",
    issuer: theirIssuer,
    marks: BITUNLOCK.marks,
    cancelled: BITUNLOCK.cancelled,
    event: theirs,
    expect: shown(theirsRead),
    asking: BITUNLOCK.marks.map((m) => ({ fulfillmentId: m.fulfillmentId, mark: m.mark, now: BITUNLOCK.list.issuedAt, expect: cancelledAnswer(theirsRead.list, m.mark, BITUNLOCK.list.issuedAt) })),
  };
  expectEqual("cancelled/bitunlock_answers", fromBitUnlock.asking.map((a) => a.expect), ["cancelled", "cancelled", "clear"]);
  expectEqual("cancelled/two_cancelled", (reading[0]!.expect as { marks: unknown }).marks, [[m0, ISSUED + 3600], [m1]]);
  expectEqual("cancelled/the_same_mark_twice", (reading.find((v) => v.name === "the_same_mark_twice")!.expect as { marks: unknown }).marks, [[m0, 1798892000], [m1]]);
  for (const name of ["a_part_with_a_stranger", "a_mark_not_hex", "a_mark_in_capitals", "an_end_not_a_number", "three_in_an_entry", "another_version", "valid_before_issued", "another_name"]) expectEqual(`cancelled/${name}`, read(name), { ok: false, why: "not-a-list" });
  expectEqual("cancelled/a_stranger_signed_it", read("a_stranger_signed_it"), { ok: false, why: "unknown-issuer" });
  expectEqual("cancelled/changed_after_signing", read("changed_after_signing"), { ok: false, why: "not-signed" });
  expectEqual("cancelled/answers", asking.map((v) => v.expect), ["cancelled", "clear", "clear", "unknown", "cancelled", "unknown", "cancelled"]);
  files["cancelled.json"] = {
    description:
      "The list of cancelled receipts (BitUnlock's PLATFORM_SELLING_SHAPES.md, section 6a; `readCancelled`, `cancelledMark`, `cancelledAnswer`). A replaceable note, kind 30078, `d` `bitunlock:cancelled:v1` (or one part, `bitunlock:cancelled:v1:<0-f>`), signed by the service's own key; content `{ v: 1, issuedAt, validUntil, cancelled }`, each entry `[mark, expiresAt]` or `[mark]`. A mark is the first 16 bytes (32 lowercase hex) of sha256 over the UTF-8 of `bitunlock:cancelled:v1:` followed by the receipt's fulfillment id. Each `event` is signed by a TEST service (`issuer`), passed in as the one believed: nothing here can sign as BitUnlock, and BitUnlock's own examples are `fromBitUnlock` (its main 1621471, test-vectors/cancelled-list-v1.json: its marks, and its list as its route serves it, the signed note itself, signed by BitUnlock's public test service key, `fromBitUnlock.issuer`; the receipt that had run out is left off it, so it answers `clear`). `reading` is what a kit makes of a copy (`marks` as entries); `asking` is what one copy says of one mark at `now`: only `clear` lets a paid thing be drawn on someone else.",
    issuer: { ...issuer, secretKey: bytesToHex(ISSUER_KEY), label: "nswp test vector receipt service" },
    marks,
    reading,
    asking,
    fromBitUnlock,
  };
}

// ---- A receipt's proof (BitUnlock's PLATFORM_SELLING_SHAPES.md, 6b; `readProof`): what a room is shown beside a paid
// thing held or worn. BitUnlock's own examples, copied as they are from its main e36db67 (`test-vectors/proof-v1.json`),
// signed by its public test service key (secret key 11); and the kit's own refusals of forms that aren't exact, signed
// by the test receipt service where a signature is needed.
{
  const BITUNLOCK = {
    "description": "A receipt's proof (docs/PLATFORM_SELLING_SHAPES.md section 6b): BIP-340 Schnorr, by the service key, over sha256 of the UTF-8 message `bitunlock:proof:v1` LF thing's coordinate LF holder's key LF end (decimal Unix seconds, or `never`) LF the receipt's cancelled-list mark, with no trailing newline. The word a room carries is `<end>.<mark>.<signature>`; the reader rebuilds the message from the thing and the holder it already knows. Signed by the public test service key (secret key 11), `servicePubkey`. `refused` are cases a reader must turn away, with why. Every field is signed only in its one canonical form: the coordinate with no line feed or carriage return, the holder and the mark in lowercase hex, the end as decimal seconds with no sign, leading zero or fraction, or the word never. The word splits on its first two dots only, with the signature exactly 128 lowercase hex. A reader refuses anything else (`malformed`) and never normalises it. `notSigned` are fields a signer must refuse to sign.",
    "servicePubkey": "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb",
    "proofs": [
      {
        "name": "a_hat_for_good",
        "description": "A hat bought through a platform, held for good.",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "ends": "never",
        "fulfillmentId": "fulfillment_platform_lightning_0001",
        "mark": "3760f8d8412363ba07ced9b7c6e35d26",
        "message": "bitunlock:proof:v1\n37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown\n3333333333333333333333333333333333333333333333333333333333333333\nnever\n3760f8d8412363ba07ced9b7c6e35d26",
        "messageSha256": "3c6c2fbb6afc7a11c3df5b65ca2bdf2bff5ddb99f6ee831c91983eff85a6fa65",
        "signature": "998f48d058df04df27f0d6772275f1e1c054de0da5750ac93dd1b434ab3bef1517d5cc2d66cb03f176e1dd743fdb0d4c43b19ae2f66cd8bb5fdb6fdb89b84479",
        "word": "never.3760f8d8412363ba07ced9b7c6e35d26.998f48d058df04df27f0d6772275f1e1c054de0da5750ac93dd1b434ab3bef1517d5cc2d66cb03f176e1dd743fdb0d4c43b19ae2f66cd8bb5fdb6fdb89b84479",
        "wordLength": 167
      },
      {
        "name": "time_in_a_world",
        "description": "Time in a world, held until it runs out.",
        "thing": "37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "ends": "1798892000",
        "fulfillmentId": "fulfillment_0123456789abcdef0123456789abcdef",
        "mark": "0bbe37e302896ea99744bed2dd61ed6c",
        "message": "bitunlock:proof:v1\n37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world\n3333333333333333333333333333333333333333333333333333333333333333\n1798892000\n0bbe37e302896ea99744bed2dd61ed6c",
        "messageSha256": "f633f7d64f5f0d77e395528f51f357030610e4e4de28ef3597ca09f5ccbd2af6",
        "signature": "013df82b2edf620daf410e8e59dbba3beab3011d5a5b8221b4c96892c56837a3279ffaf47709ab75015f73c1fb02e8105aa22c6ced775976390ca7190e98068d",
        "word": "1798892000.0bbe37e302896ea99744bed2dd61ed6c.013df82b2edf620daf410e8e59dbba3beab3011d5a5b8221b4c96892c56837a3279ffaf47709ab75015f73c1fb02e8105aa22c6ced775976390ca7190e98068d",
        "wordLength": 172
      },
      {
        "name": "a_gift",
        "description": "A skin given: the proof names only who has it, never who paid.",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:skin-001",
        "holder": "5555555555555555555555555555555555555555555555555555555555555555",
        "ends": "never",
        "fulfillmentId": "fulfillment_ecash_gift_000001",
        "mark": "573ac5e916f4ba0d57789372e5decd0a",
        "message": "bitunlock:proof:v1\n37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:skin-001\n5555555555555555555555555555555555555555555555555555555555555555\nnever\n573ac5e916f4ba0d57789372e5decd0a",
        "messageSha256": "40294e49d2627ad9d1834ae2de721213b06d784bb7504ee5f1754e17ab26cd98",
        "signature": "54b30778570e879951a9b72fc736c9ddaebe8e8cceafd35c4e79a16905d3fe5cca2dca6391dfa52080eee27177ea664897469dd6356c48a87b7e2563cc6132c4",
        "word": "never.573ac5e916f4ba0d57789372e5decd0a.54b30778570e879951a9b72fc736c9ddaebe8e8cceafd35c4e79a16905d3fe5cca2dca6391dfa52080eee27177ea664897469dd6356c48a87b7e2563cc6132c4",
        "wordLength": 167
      }
    ],
    "refused": [
      {
        "name": "another_holder",
        "description": "The same proof shown by someone else: the reader rebuilds the message with the holder it checked.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "4444444444444444444444444444444444444444444444444444444444444444",
        "now": 1796300000,
        "expect": "not-signed"
      },
      {
        "name": "another_thing",
        "description": "The same proof shown beside another thing.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:another-hat",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "expect": "not-signed"
      },
      {
        "name": "run_out",
        "description": "A proof shown after its end.",
        "proof": "time_in_a_world",
        "thing": "37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1798892000,
        "expect": "run-out"
      },
      {
        "name": "end_changed",
        "description": "A proof whose end was moved later: the signature no longer holds.",
        "proof": "time_in_a_world",
        "thing": "37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "1898892000.0bbe37e302896ea99744bed2dd61ed6c.013df82b2edf620daf410e8e59dbba3beab3011d5a5b8221b4c96892c56837a3279ffaf47709ab75015f73c1fb02e8105aa22c6ced775976390ca7190e98068d",
        "expect": "not-signed"
      },
      {
        "name": "cancelled",
        "description": "A proof whose mark is on the current cancelled list: refused, though signed and not run out.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "cancelledMarks": [
          "3760f8d8412363ba07ced9b7c6e35d26"
        ],
        "expect": "cancelled"
      },
      {
        "name": "end_with_a_leading_zero",
        "description": "An end written 01798892000: not its one canonical form, so refused, never normalised.",
        "proof": "time_in_a_world",
        "thing": "37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "01798892000.0bbe37e302896ea99744bed2dd61ed6c.013df82b2edf620daf410e8e59dbba3beab3011d5a5b8221b4c96892c56837a3279ffaf47709ab75015f73c1fb02e8105aa22c6ced775976390ca7190e98068d",
        "expect": "malformed"
      },
      {
        "name": "end_in_exponent_form",
        "description": "An end written 1e9.",
        "proof": "time_in_a_world",
        "thing": "37300:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:the-world",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "1e9.0bbe37e302896ea99744bed2dd61ed6c.013df82b2edf620daf410e8e59dbba3beab3011d5a5b8221b4c96892c56837a3279ffaf47709ab75015f73c1fb02e8105aa22c6ced775976390ca7190e98068d",
        "expect": "malformed"
      },
      {
        "name": "never_capitalised",
        "description": "Never, not never.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "Never.3760f8d8412363ba07ced9b7c6e35d26.998f48d058df04df27f0d6772275f1e1c054de0da5750ac93dd1b434ab3bef1517d5cc2d66cb03f176e1dd743fdb0d4c43b19ae2f66cd8bb5fdb6fdb89b84479",
        "expect": "malformed"
      },
      {
        "name": "mark_in_capitals",
        "description": "The mark in upper-case hex.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "never.3760F8D8412363BA07CED9B7C6E35D26.998f48d058df04df27f0d6772275f1e1c054de0da5750ac93dd1b434ab3bef1517d5cc2d66cb03f176e1dd743fdb0d4c43b19ae2f66cd8bb5fdb6fdb89b84479",
        "expect": "malformed"
      },
      {
        "name": "signature_in_capitals",
        "description": "The signature in upper-case hex.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "never.3760f8d8412363ba07ced9b7c6e35d26.998F48D058DF04DF27F0D6772275F1E1C054DE0DA5750AC93DD1B434AB3BEF1517D5CC2D66CB03F176E1DD743FDB0D4C43B19AE2F66CD8BB5FDB6FDB89B84479",
        "expect": "malformed"
      },
      {
        "name": "a_fourth_part",
        "description": "A word split on its first two dots only: anything after the signature makes the signature part more than 128 hex.",
        "proof": "a_hat_for_good",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:sandbox-crown",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "now": 1796300000,
        "word": "never.3760f8d8412363ba07ced9b7c6e35d26.998f48d058df04df27f0d6772275f1e1c054de0da5750ac93dd1b434ab3bef1517d5cc2d66cb03f176e1dd743fdb0d4c43b19ae2f66cd8bb5fdb6fdb89b84479.extra",
        "expect": "malformed"
      }
    ],
    "notSigned": [
      {
        "name": "a_line_feed_in_the_thing",
        "description": "A coordinate holding a line feed is never signed: the message is lines, so it could make one signature mean two things. Issuing is refused.",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:a-hat\nx",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "ends": "never",
        "mark": "3760f8d8412363ba07ced9b7c6e35d26"
      },
      {
        "name": "a_carriage_return_in_the_thing",
        "description": "Nor a carriage return.",
        "thing": "37303:f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8:a-hat\rx",
        "holder": "3333333333333333333333333333333333333333333333333333333333333333",
        "ends": "never",
        "mark": "3760f8d8412363ba07ced9b7c6e35d26"
      }
    ]
  } as const;
  const theirIssuer: ReceiptIssuer = { name: "BitUnlock's public test service (secret key 11)", service: "https://unlock.test", pubkey: BITUNLOCK.servicePubkey };
  const ISSUER_KEY = sha256(utf8ToBytes("nswp test vector receipt service"));
  const ours: ReceiptIssuer = { name: "A test service", service: "https://unlock.test", pubkey: getPublicKey(ISSUER_KEY) };
  /** What a cancelled list in date says, from the marks on it; or no list at all. */
  const listOf = (marks: readonly string[] | null) => (mark: string) => (marks === null ? "unknown" : marks.includes(mark) ? "cancelled" : "clear") as "cancelled" | "clear" | "unknown";
  const shown = (r: ProofCheck) => (r.ok ? { ok: true, ends: r.proof.ends, mark: r.proof.mark, issuer: r.proof.issuer.pubkey } : r);
  const proofs = BITUNLOCK.proofs.map((p) => {
    expectEqual(`proofs/${p.name} message`, proofMessage(p.thing, p.holder, p.ends === "never" ? null : Number(p.ends), p.mark), p.message);
    expectEqual(`proofs/${p.name} sha256`, bytesToHex(sha256(utf8ToBytes(p.message))), p.messageSha256);
    expectEqual(`proofs/${p.name} mark`, cancelledMark(p.fulfillmentId), p.mark);
    expectEqual(`proofs/${p.name} word`, p.word, `${p.ends}.${p.mark}.${p.signature}`);
    expectEqual(`proofs/${p.name} length`, p.word.length, p.wordLength);
    const now = 1796300000;
    return { ...p, now, expect: shown(readProof(p.word, { thing: p.thing, holder: p.holder, now, cancelled: listOf([]), issuers: [theirIssuer] })) };
  });
  const wordOf = (name: string) => BITUNLOCK.proofs.find((p) => p.name === name)!.word;
  const theirRefusals = BITUNLOCK.refused.map((r) => {
    const word = "word" in r ? r.word : wordOf(r.proof);
    const marks = "cancelledMarks" in r ? r.cancelledMarks : [];
    return { ...r, word, cancelledMarks: marks, expect: readProof(word, { thing: r.thing, holder: r.holder, now: r.now, cancelled: listOf(marks), issuers: [theirIssuer] }) };
  });
  // Each refused for the very reason BitUnlock gives. Its `malformed` is the kit's `not-a-proof`: a word not in its one
  // exact form. Every other reason has the same name in both.
  const kitsWord = (why: string) => (why === "malformed" ? "not-a-proof" : why);
  for (const r of theirRefusals) expectEqual(`proofs/bitunlock_${r.name}`, r.expect, { ok: false, why: kitsWord(BITUNLOCK.refused.find((x) => x.name === r.name)!.expect) });
  // What a signer must refuse to sign, the kit's stand-in signer refuses too: a thing with a line break in it.
  const ISSUER_FOR_STANDINS = sha256(utf8ToBytes("nswp test vector receipt service"));
  for (const n of BITUNLOCK.notSigned) expectEqual(`proofs/bitunlock_not_signed_${n.name}`, signProof({ thing: n.thing, holder: n.holder, ends: n.ends === "never" ? null : Number(n.ends), mark: n.mark, secretKey: ISSUER_FOR_STANDINS }), "");
  // The kit's own: forms that aren't exact are refused, never mended.
  const hat = BITUNLOCK.proofs.find((p) => p.name === "a_hat_for_good")!;
  const world = BITUNLOCK.proofs.find((p) => p.name === "time_in_a_world")!;
  const ourWord = signProof({ thing: hat.thing, holder: hat.holder, ends: null, mark: hat.mark, secretKey: ISSUER_KEY, auxRand: AUX });
  const upper = (w: string, from: number) => w.slice(0, from) + w.slice(from).toUpperCase();
  const kits = [
    { name: "an_end_with_a_leading_zero", description: "An end with a leading zero: the same seconds, not the same words.", word: `0${world.word}`, thing: world.thing, holder: world.holder },
    { name: "an_end_with_a_sign", description: "An end with a sign.", word: `+${world.word}`, thing: world.thing, holder: world.holder },
    { name: "an_end_with_a_fraction", description: "An end with a fraction: split on its first two dots, the rest is no mark.", word: world.word.replace(`${world.ends}.`, `${world.ends}.5.`), thing: world.thing, holder: world.holder },
    { name: "never_in_capitals", description: "The end is exactly `never`.", word: `Never${hat.word.slice(5)}`, thing: hat.thing, holder: hat.holder },
    { name: "a_mark_in_capitals", description: "A mark in capitals.", word: hat.word.replace(hat.mark, hat.mark.toUpperCase()), thing: hat.thing, holder: hat.holder },
    { name: "a_signature_in_capitals", description: "A signature in capitals.", word: upper(hat.word, hat.word.lastIndexOf(".") + 1), thing: hat.thing, holder: hat.holder },
    { name: "a_signature_one_short", description: "A signature of 127 hex.", word: hat.word.slice(0, -1), thing: hat.thing, holder: hat.holder },
    { name: "a_third_dot", description: "A dot after the signature makes the signature not one.", word: `${hat.word}.`, thing: hat.thing, holder: hat.holder },
    { name: "a_thing_with_its_key_in_capitals", description: "The thing's coordinate with its key in capitals: not the coordinate as named.", word: hat.word, thing: hat.thing.replace(/:([0-9a-f]{64}):/, (_m, k: string) => `:${k.toUpperCase()}:`), holder: hat.holder },
    { name: "a_thing_with_a_carriage_return", description: "A thing's coordinate with a carriage return in it can't be one line of the message.", word: hat.word, thing: `${hat.thing}\r`, holder: hat.holder },
    { name: "too_long", description: "Longer than any proof.", word: `${"9".repeat(20)}.${hat.mark}.${hat.signature}`, thing: hat.thing, holder: hat.holder },
    { name: "a_service_not_believed", description: "A proof signed by a service the reader doesn't believe.", word: ourWord, thing: hat.thing, holder: hat.holder },
    { name: "no_list_in_date", description: "Good in every way, but no cancelled list in date is held: whether it was taken back can't be told.", word: hat.word, thing: hat.thing, holder: hat.holder, noList: true },
  ].map((v) => ({ ...v, now: 1796300000, expect: readProof(v.word, { thing: v.thing, holder: v.holder, now: 1796300000, cancelled: listOf("noList" in v ? null : []), issuers: [theirIssuer] }) }));
  expectEqual("proofs/kits", kits.map((v) => (v.expect.ok ? "ok" : v.expect.why)), [...Array(11).fill("not-a-proof"), "not-signed", "no-list"]);
  expectEqual("proofs/ours_reads_where_believed", readProof(ourWord, { thing: hat.thing, holder: hat.holder, now: 1796300000, cancelled: listOf([]), issuers: [ours] }).ok, true);
  expectEqual("proofs/bitunlock_reads", proofs.map((p) => p.expect.ok), [true, true, true]);
  files["proofs.json"] = {
    description:
      "A receipt's proof (BitUnlock's PLATFORM_SELLING_SHAPES.md, section 6b; `readProof`, `proofMessage`, `parseProofWord`): a BIP-340 Schnorr signature by the service key over the SHA-256 of the UTF-8 message `bitunlock:proof:v1` LF the thing's coordinate LF the holder's key LF the end (decimal Unix seconds, or `never`) LF the receipt's cancelled-list mark, no trailing newline. A room carries `<end>.<mark>.<signature>`; the reader rebuilds the message from the thing (`hold:` or `wear:`) and the holder (their checked pass). `fromBitUnlock` is BitUnlock's own file, copied as it is from its main e36db67 (test-vectors/proof-v1.json), signed by its public test service key (`issuer`); its refusal `malformed` is the kit's `not-a-proof`, and every other reason has the same name; its `notSigned` are refused by the kit's stand-in signer too; `proofs` and `refused` are read here with only that key believed and, unless a case names `cancelledMarks`, a cancelled list in date that doesn't name the mark. `kits` are the kit's own refusals of forms that aren't exact, which are never mended. Nothing here can sign as BitUnlock.",
    issuer: theirIssuer,
    fromBitUnlock: BITUNLOCK,
    proofs: proofs.map(({ name, thing, holder, word, now, expect }) => ({ name, thing, holder, word, now, expect })),
    refused: theirRefusals.map(({ name, description, thing, holder, word, now, cancelledMarks, expect }) => ({ name, description, thing, holder, word, now, cancelledMarks, expect })),
    kits: kits.map(({ name, description, thing, holder, word, now, expect, ...rest }) => ({ name, description, thing, holder, word, now, list: "noList" in rest ? "none" : "clear", expect })),
  };
}

// ---- Selling a thing through a platform (selling-terms.ts; BitUnlock's PLATFORM_SELLING_SHAPES.md, 2 and 3.1): a
// platform's terms note read, a sale made from it, and the tags a maker's note carries, held to `readThingForSale` both
// ways: the tags written read back as that sale, and the sale read rebuilds the same tags. Signed by test keys: a test
// platform, a test maker, and the test receipt service, passed in as believed.
{
  const SERVICE_KEY = sha256(utf8ToBytes("nswp test vector receipt service"));
  const service: ReceiptIssuer = { name: "A test service", service: "https://unlock.test", pubkey: getPublicKey(SERVICE_KEY) };
  const PLATFORM_KEY = sha256(utf8ToBytes("nswp test vector platform"));
  const MAKER_KEY = sha256(utf8ToBytes("nswp test vector maker"));
  const PLATFORM = getPublicKey(PLATFORM_KEY);
  const MAKER = getPublicKey(MAKER_KEY);
  const POLICY = `30078:${service.pubkey}:bitunlock:service-policy:v1`;
  const SECOND_KEY = sha256(utf8ToBytes("nswp test vector second platform"));
  const SECOND = getPublicKey(SECOND_KEY);
  const termsNote = (more: string[][] = [], key = PLATFORM_KEY, rate = "800") =>
    finalizeEvent({ kind: 30078, created_at: 1796300000, content: `A test platform: makers' things are sold through it at ${Number(rate) / 100}%.`, tags: [["d", "bitunlock:platform-terms:v1"], ["br:platform-rate", rate], ["br:unlock-service-pubkey", service.pubkey], ["br:unlock-policy", POLICY], ["br:makers", "open"], ...more] }, key, AUX);
  const readTerms = [
    { name: "terms", description: "A platform's terms: its rate, its service and the policy it accepted.", event: termsNote() },
    { name: "terms_with_a_most_for_a_world", description: "Terms that let a world be offered 5% at most.", event: termsNote([["br:place-max", "500"]]) },
    { name: "a_second_platform", description: "Another platform's terms, at the same rate.", event: termsNote([], SECOND_KEY) },
    { name: "a_second_platform_at_5_percent", description: "Another platform's terms, at a lower rate.", event: termsNote([], SECOND_KEY, "500") },
    { name: "a_second_platform_at_1_1_percent", description: "Another platform's terms, at little more than the service's charge.", event: termsNote([], SECOND_KEY, "110") },
    { name: "withdrawn", description: "Terms its platform withdrew: no new things.", event: termsNote([["status", "withdrawn"]]) },
    { name: "a_rate_in_percent", description: "A rate is parts in ten thousand, digits only.", event: finalizeEvent({ kind: 30078, created_at: 1796300000, content: "", tags: [["d", "bitunlock:platform-terms:v1"], ["br:platform-rate", "8%"], ["br:unlock-service-pubkey", service.pubkey], ["br:unlock-policy", POLICY]] }, PLATFORM_KEY, AUX) },
    { name: "a_service_not_believed", description: "Terms binding a service the reader doesn't believe.", event: finalizeEvent({ kind: 30078, created_at: 1796300000, content: "", tags: [["d", "bitunlock:platform-terms:v1"], ["br:platform-rate", "800"], ["br:unlock-service-pubkey", "9".repeat(64)], ["br:unlock-policy", POLICY]] }, PLATFORM_KEY, AUX) },
  ].map((v) => {
    const r = readPlatformTerms(v.event, { issuers: [service] });
    return { ...v, expect: r.ok ? { ok: true, platform: r.terms.platform, rate: r.terms.rate, placeMax: r.terms.placeMax, service: r.terms.service.pubkey, policy: r.terms.policy } : r };
  });
  const terms = (name: string) => {
    const r = readPlatformTerms(readTerms.find((v) => v.name === name)!.event, { issuers: [service] });
    if (!r.ok) throw new Error(`selling/${name} should read`);
    return r.terms;
  };
  // What the service charges, from its own signed policy: read, never fixed.
  const policyNote = (fee: unknown, o: { key?: Uint8Array; status?: string; d?: string } = {}) =>
    finalizeEvent({ kind: 30078, created_at: 1796300000, content: JSON.stringify({ schemaVersion: 1, status: "active", policyVersion: "test-1", ...(fee === undefined ? {} : { feePolicy: fee }) }), tags: [["d", o.d ?? "bitunlock:service-policy:v1"], ["br:status", o.status ?? "active"]] }, o.key ?? SERVICE_KEY, AUX);
  const FEE = { policyVersion: "test-1", feeBps: 100, minimumSats: 10, maximumSats: 5000, effectiveAt: 1796300000 };
  const charges = [
    { name: "policy", description: "A service's policy: 1%, 10 sats at least and 5,000 at most.", event: policyNote(FEE) },
    { name: "a_policy_with_no_charge", description: "A policy that says no charge gives none, and none is guessed.", event: policyNote(undefined) },
    { name: "a_charge_in_words", description: "Nor is one read out of words.", event: policyNote({ ...FEE, minimumSats: "10" }) },
    { name: "a_most_under_the_least", description: "Nor one that contradicts itself.", event: policyNote({ ...FEE, maximumSats: 5 }) },
    { name: "a_policy_not_in_force", description: "A policy its service took out of force.", event: policyNote(FEE, { status: "retired" }) },
    { name: "a_policy_of_no_service_believed", description: "A policy signed by anyone else.", event: policyNote(FEE, { key: PLATFORM_KEY }) },
  ].map((v) => {
    const read = readServiceCharge(v.event, { issuers: [service] });
    return { ...v, expect: read.ok ? { ok: true, charge: read.charge } : read };
  });
  const policy = readServiceCharge(charges[0]!.event, { issuers: [service] });
  if (!policy.ok) throw new Error("selling/policy should read");
  const charge = policy.charge;
  const chargedOn = [1, 250, 999, 1000, 1099, 1100, 50_000, 500_000, 9_000_000].map((sats) => ({ sats, expect: chargeOn(sats, charge) }));
  expectEqual("selling/charges", charges.map((v) => (v.expect.ok ? "ok" : (v.expect as { why: string }).why)), ["ok", "not-a-policy", "not-a-policy", "not-a-policy", "not-a-policy", "unknown-service"]);
  expectEqual("selling/charged_on", chargedOn.map((c) => c.expect), [10, 10, 10, 10, 10, 11, 500, 5000, 5000]);
  const making = [
    { name: "for_good", description: "1,000 sats, bought for good.", terms: ["terms"], ask: { sats: 1000 } },
    { name: "for_thirty_days", description: "1,000 sats for 30 days.", terms: ["terms"], ask: { sats: 1000, days: 30 } },
    { name: "with_a_world", description: "The world it is bought in offered 10%: the maker keeps 82%.", terms: ["terms"], ask: { sats: 1000, placePercent: 10 } },
    { name: "through_two", description: "Made once, sold through two platforms at the same rate: each stands with its own rate, and one share is written for the word `platform`.", terms: ["terms", "a_second_platform"], ask: { sats: 1000 } },
    { name: "through_two_at_different_rates", description: "Two at 8% and 5%: the share is written at the highest, 8%, and through the other the maker keeps 95%.", terms: ["terms", "a_second_platform_at_5_percent"], ask: { sats: 1000 } },
    { name: "the_least_at_8_percent", description: "250 sats at 8%: the platform's part is 20, of which the service takes 10.", terms: ["terms"], ask: { sats: 250 } },
    { name: "one_sat_under_the_least", description: "249 is refused, and the least that isn't is said.", terms: ["terms"], ask: { sats: 249 } },
    { name: "the_least_at_5_percent", description: "Every platform named must be able to sell it: with one at 5% among them the least is 400.", terms: ["terms", "a_second_platform_at_5_percent"], ask: { sats: 399 } },
    { name: "a_price_that_rounding_leaves_short", description: "At 1.1% the least is 9,091, and 9,100 can't be sold at all the same: the platform's 100 less a charge of 91 is 9. This very price is asked about, and the next that can be is said.", terms: ["a_second_platform_at_1_1_percent"], ask: { sats: 9100 } },
    { name: "the_next_that_can", description: "And that one can.", terms: ["a_second_platform_at_1_1_percent"], ask: { sats: 9182 } },
    { name: "no_price", description: "A price is a whole number of sats, 1 or more.", terms: ["terms"], ask: { sats: 0 } },
    { name: "a_fraction_of_a_sat", description: "Nor a fraction.", terms: ["terms"], ask: { sats: 300.5 } },
    { name: "a_world_over_the_terms", description: "A world's share over what the terms let it be.", terms: ["terms_with_a_most_for_a_world"], ask: { sats: 1000, placePercent: 10 } },
    { name: "a_world_over_one_of_two", description: "Over what any one of the platforms lets it be.", terms: ["a_second_platform", "terms_with_a_most_for_a_world"], ask: { sats: 1000, placePercent: 10 } },
    { name: "a_world_within_the_terms", description: "A world's share within them.", terms: ["terms_with_a_most_for_a_world"], ask: { sats: 1000, placePercent: 5 } },
    { name: "nothing_left_for_the_maker", description: "A world's share that would leave the maker nothing.", terms: ["terms"], ask: { sats: 1000, placePercent: 92 } },
    { name: "one_platform_twice", description: "A platform is named once.", terms: ["terms", "terms"], ask: { sats: 1000 } },
    { name: "no_platform", description: "And there is one at least.", terms: [], ask: { sats: 1000 } },
  ].map((v) => {
    const made = saleFromTerms(v.terms.map(terms), { ...v.ask, charge });
    if (!made.ok) return { ...v, expect: made };
    const tags = thingForSaleTags(made.sale, MAKER);
    return { ...v, expect: { ok: true, sale: made.sale, tags, words: saleWords(made.sale), leastPrice: leastSalePrice(made.sale, charge) } };
  });
  // Both ways: each sale's tags on a maker's signed note read back as that sale, and the sale read rebuilds the same tags.
  const notes = making.flatMap((v) => {
    if (!v.expect.ok) return [];
    const words = buildItem({ d: `thing-${v.name.replace(/_/g, "-")}`, title: "A thing", model: { url: "https://files.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.2, 0.2], now: 1796300000 })!;
    const sale = (v.expect as { sale: ItemSale }).sale;
    const event = finalizeEvent({ ...words, tags: [...words.tags, ...thingForSaleTags(sale, MAKER)] }, MAKER_KEY, AUX);
    const coordinate = `37303:${MAKER}:thing-${v.name.replace(/_/g, "-")}`;
    const read = readThingForSale(event, coordinate, { issuers: [service] });
    if (!read.ok) throw new Error(`selling/${v.name}: ${read.why}`);
    const t = read.thing;
    const place = t.shares.find((x) => x.to === "place")?.parts;
    const back: ItemSale = { sats: t.sats, ...(t.term !== null ? { term: t.term } : {}), ...(place !== undefined ? { place } : {}), platforms: [...t.platforms], service: t.issuer.service, servicePubkey: t.issuer.pubkey, policy: POLICY };
    expectEqual(`selling/${v.name} reads back as the sale`, back, sale);
    expectEqual(`selling/${v.name} rebuilds the same tags`, thingForSaleTags(back, MAKER), thingForSaleTags(sale, MAKER));
    return [{ name: v.name, coordinate, event, expect: { sats: t.sats, term: t.term, platforms: t.platforms, maker: t.maker, shares: t.shares } }];
  });
  // One note, read by whoever sells through one platform: the first signed for two, the second signed again without one.
  const twoShops = saleFromTerms([terms("terms"), terms("a_second_platform")], { sats: 1000 });
  const oneShop = saleFromTerms(terms("a_second_platform"), { sats: 1000 });
  if (!twoShops.ok || !oneShop.ok) throw new Error("selling/through should make both");
  const hatFor = (tags: string[][], at: number) => {
    const words = buildItem({ d: "a-hat", title: "A hat", model: { url: "https://files.example/a.glb", sha256: "a".repeat(64) }, size: [0.2, 0.2, 0.2], now: at })!;
    return finalizeEvent({ ...words, tags: [...words.tags, ...tags] }, MAKER_KEY, AUX);
  };
  const bothTags = thingForSaleTags(twoShops.sale, MAKER);
  const HAT = `37303:${MAKER}:a-hat`;
  const both = hatFor(bothTags, 1796300000);
  const again = hatFor(thingForSaleTags(oneShop.sale, MAKER), 1796300100);
  const instead = (from: (t: string[]) => boolean, to: (t: string[]) => string[][]) => hatFor(bothTags.flatMap((t) => (from(t) ? to(t) : [t])), 1796300000);
  const isPlatform = (t: string[]) => t[0] === "nswp:platform";
  const isTheirs = (t: string[]) => t[0] === "nswp:share" && t[1] === "platform";
  const through = [
    { name: "through_the_first", description: "A hat for sale through two platforms, read by one that sells through the first.", event: both, platform: PLATFORM },
    { name: "through_the_second", description: "The same note, through the second: the order they stand in says nothing.", event: both, platform: SECOND },
    { name: "through_one_it_does_not_name", description: "Through a third it is for sale, and not there. It is never free.", event: both, platform: service.pubkey },
    { name: "signed_again_without_the_first", description: "Its maker signs it again and no longer names the first: off sale there.", event: again, platform: PLATFORM },
    { name: "signed_again_and_still_in_the_second", description: "And in the second it goes on as it was.", event: again, platform: SECOND },
    { name: "whoever_asks_names_none", description: "Read with no platform named, it says where it is for sale, and none is chosen.", event: both },
    { name: "a_platform_with_no_rate", description: "A platform with no rate beside its key, as notes once were: not read.", event: instead(isPlatform, (t) => [t.slice(0, 2)]), platform: PLATFORM },
    { name: "the_first_way_of_writing_it", description: "The share under the platform's own key, as notes once were: not read, so that nobody is paid who didn't sell it.", event: instead(isTheirs, (t) => [["nswp:share", PLATFORM, "800", "platform"]]), platform: PLATFORM },
    { name: "a_share_under_the_highest_rate", description: "The one share and the highest of the rates differ: not read.", event: instead((t) => isPlatform(t) && t[1] === SECOND, () => [["nswp:platform", SECOND, "900"]]), platform: PLATFORM },
  ].map((v) => {
    const read = readThingForSale(v.event, HAT, { issuers: [service], ...(v.platform ? { platform: v.platform } : {}) });
    return { ...v, coordinate: HAT, expect: read.ok ? { ok: true, sats: read.thing.sats, platform: read.thing.platform, platforms: read.thing.platforms } : read };
  });
  expectEqual("selling/through", through.map((v) => (v.expect.ok ? "ok" : (v.expect as { why: string }).why)), ["ok", "ok", "other-platform", "other-platform", "ok", "ok", "shares", "shares", "shares"]);
  expectEqual("selling/terms", readTerms.map((v) => (v.expect.ok ? "ok" : (v.expect as { why: string }).why)), ["ok", "ok", "ok", "ok", "ok", "withdrawn", "not-terms", "unknown-service"]);
  expectEqual("selling/making", making.map((v) => (v.expect.ok ? "ok" : (v.expect as { why: string }).why)), ["ok", "ok", "ok", "ok", "ok", "ok", "too-small", "too-small", "too-small", "ok", "not-a-price", "not-a-price", "place-over-terms", "place-over-terms", "ok", "no-maker-share", "platform-twice", "no-platform"]);
  const least = (...rates: number[]) => leastSalePrice({ platforms: rates.map((rate, i) => ({ key: [PLATFORM, SECOND][i]!, rate })) }, charge);
  expectEqual("selling/least_prices", [least(800), least(500), least(800, 500)], [250, 400, 400]);
  expectEqual("selling/one_sat_under_the_least", making.find((v) => v.name === "one_sat_under_the_least")!.expect, { ok: false, why: "too-small", least: 250 });
  expectEqual("selling/words_with_a_world", (making.find((v) => v.name === "with_a_world")!.expect as { words: string }).words, `for sale through ${PLATFORM.slice(0, 4)}…, 1,000 sats: you keep 82%, the world it is bought in 10%`);
  files["selling.json"] = {
    description:
      "Selling a thing through platforms (selling-terms.ts, listing.ts; NSWP-10, \"A maker's own note as the listing\"). Made once, sold in every shop its maker allows; the maker is the seller. `terms`: a platform's terms note (kind 30078, `d` `bitunlock:platform-terms:v1`) read by `readPlatformTerms`. `charges`: a selling service's own policy note, and the charge `readServiceCharge` reads from it; `chargedOn`: what that charge comes to on a price (`chargeOn`). `making`: a sale made by `saleFromTerms` from the terms named, a price in whole sats, a term in days, a world's percent and that charge; the tags `thingForSaleTags` writes for the maker, the sale in words, and the least price every platform named can sell it at (`leastSalePrice`); too low a price is refused with that least. `notes`: each sale's tags on a maker's signed note, read by `readThingForSale`; the generator also checks that the sale read rebuilds the same tags. `through`: one hat's note read by whoever sells through `platform` (left out, none asked for): for sale there, or for sale and not there (`other-platform`, with where it is), or not read. Signed by TEST keys (`keys`); the test service is passed in as the one believed. Nothing here can sign as BitUnlock or BitPortal.",
    keys: { platform: { label: "nswp test vector platform", secretKey: bytesToHex(PLATFORM_KEY), pubkey: PLATFORM }, second: { label: "nswp test vector second platform", secretKey: bytesToHex(SECOND_KEY), pubkey: SECOND }, maker: { label: "nswp test vector maker", secretKey: bytesToHex(MAKER_KEY), pubkey: MAKER }, service: { ...service, label: "nswp test vector receipt service", secretKey: bytesToHex(SERVICE_KEY) } },
    terms: readTerms,
    charges,
    chargedOn,
    making,
    notes,
    through,
  };
}

// ---- Shares (docs/plans/paying-for-things.md, section 8): how a listing divides its price. Written down and not
// in force: nothing pays a share yet. These are what the service that sells, the sign-in address that pays, and the
// kit must all agree on before anything does.
{
  const SELLER = PK1;
  const MAKER = PK2;
  const CLIENT = PK3;
  const SHOP = bytesToHex(sha256(utf8ToBytes("share shop")));
  const OTHER_SHOP = bytesToHex(sha256(utf8ToBytes("share other shop")));
  const platform = (key: string, rate?: string) => ["nswp:platform", key, ...(rate === undefined ? [] : [rate])];
  const tag = (to: string, parts: string, label?: string) => ["nswp:share", to, parts, ...(label === undefined ? [] : [label])];
  const reading = [
    { name: "none", description: "A listing with no share at all: the seller is paid everything.", tags: [["d", "a-lantern"], ["price", "500", "SAT"]] as string[][] },
    { name: "seller_maker_client", description: "Three shares, adding up to the whole.", tags: [tag(SELLER, "8500", "world"), tag(MAKER, "1000", "maker"), tag("client", "500")] },
    { name: "words_left_out", description: "A share with no word is called by what it is: seller for the author's, client, or share.", tags: [tag(SELLER, "9000"), tag(MAKER, "500"), tag("client", "500")] },
    { name: "not_whole", description: "Parts that don't add up to ten thousand: no shares at all, and nothing is made to fit.", tags: [tag(SELLER, "8500"), tag(MAKER, "1000")] },
    { name: "author_left_out", description: "The author, whose listing it is, must be among them.", tags: [tag(MAKER, "9500"), tag("client", "500")] },
    { name: "someone_twice", description: "Nobody is named twice.", tags: [tag(SELLER, "8000"), tag(MAKER, "1000"), tag(MAKER, "1000")] },
    { name: "two_clients", description: "Nor the client.", tags: [tag(SELLER, "9000"), tag("client", "500"), tag("client", "500")] },
    { name: "parts_not_digits", description: "Parts are whole numbers in digits, with no leading zero.", tags: [tag(SELLER, "09500"), tag(MAKER, "500")] },
    { name: "parts_with_a_point", description: "No fractions.", tags: [tag(SELLER, "9500.5"), tag(MAKER, "499.5")] },
    { name: "not_a_key", description: "Who is a key, or one of the words.", tags: [tag(SELLER, "9500"), tag("alice@example.com", "500")] },
    { name: "a_word_too_long", description: "A word of at most 32 characters.", tags: [tag(SELLER, "9500"), tag(MAKER, "500", "x".repeat(33))] },
    { name: "a_hidden_mark_in_a_word", description: "Nothing unseen in a word.", tags: [tag(SELLER, "9500"), tag(MAKER, "500", "maker\u202e")] },
    { name: "four", description: "Four at most, the author among them: this many is allowed.", tags: [tag(SELLER, "7000"), ...[1, 2, 3].map((n) => tag(bytesToHex(sha256(utf8ToBytes(`share ${n}`))), "1000"))] },
    { name: "too_many", description: "And one more is too many.", tags: [tag(SELLER, "6000"), ...[1, 2, 3, 4].map((n) => tag(bytesToHex(sha256(utf8ToBytes(`share ${n}`))), "1000"))] },
    { name: "an_extra_piece", description: "A share is three pieces or four, and no more.", tags: [tag(SELLER, "9500"), [...tag(MAKER, "500", "maker"), "more"]] },
    { name: "one_shop", description: "A maker's own note that one platform may sell: its key with its rate, and a share for the word `platform`.", tags: [platform(SHOP, "800"), tag("platform", "800"), tag(SELLER, "9200", "maker")] },
    { name: "two_shops", description: "Two platforms at one rate: still one share.", tags: [platform(SHOP, "800"), platform(OTHER_SHOP, "800"), tag("platform", "800"), tag(SELLER, "9200", "maker")] },
    { name: "two_shops_at_different_rates", description: "Two at 8% and 5%: the share is at the highest.", tags: [platform(OTHER_SHOP, "500"), platform(SHOP, "800"), tag("platform", "800"), tag(SELLER, "9200", "maker")] },
    { name: "a_shop_and_a_place", description: "With a share for the world the buyer stands in.", tags: [platform(SHOP, "800"), tag("platform", "800", "platform"), tag(SELLER, "8200", "maker"), tag("place", "1000", "world")] },
    { name: "place_word_left_out", description: "A platform's or a place's share with no word is called by that word.", tags: [platform(SHOP, "800"), tag("platform", "800"), tag(SELLER, "8200"), tag("place", "1000")] },
    { name: "two_places", description: "Nobody twice: nor the place.", tags: [tag(SELLER, "8000"), tag("place", "1000"), tag("place", "1000")] },
    { name: "a_share_under_the_highest_rate", description: "The share and the highest of the rates say one number twice. Where they differ, none is right.", tags: [platform(SHOP, "800"), platform(OTHER_SHOP, "900"), tag("platform", "800"), tag(SELLER, "9200")] },
    { name: "a_share_over_the_highest_rate", description: "Nor may the share be more.", tags: [platform(SHOP, "500"), tag("platform", "800"), tag(SELLER, "9200")] },
    { name: "shops_and_no_share_for_them", description: "Platforms named, and no share for the one that sells it.", tags: [platform(SHOP, "800"), tag(SELLER, "10000")] },
    { name: "shops_and_no_shares_at_all", description: "Nor with no shares at all: it isn't the author's alone to sell.", tags: [platform(SHOP, "800")] },
    { name: "a_share_for_a_shop_and_none_named", description: "A share for a platform where none is named.", tags: [tag("platform", "800"), tag(SELLER, "9200")] },
    { name: "the_first_way_of_writing_it", description: "The platform's share under its own key and no rate beside it, as notes once were: refused.", tags: [platform(SHOP), tag(SHOP, "800", "platform"), tag(SELLER, "9200", "maker")] },
    { name: "the_first_way_and_this_one_mixed", description: "One platform with a rate, one without: refused whole, so that nobody is paid who didn't sell it.", tags: [platform(SHOP), platform(OTHER_SHOP, "800"), tag(SHOP, "800"), tag(OTHER_SHOP, "800"), tag(SELLER, "8400")] },
  ].map((v) => ({ ...v, author: SELLER, expect: readShares(v.tags, SELLER) }));
  const three: Share[] = [{ to: SELLER, parts: 8500, label: "world" }, { to: MAKER, parts: 1000, label: "maker" }, { to: "client", parts: 500, label: "client" }];
  type SplitAsk = { platforms?: PlatformRate[]; platform?: string; rate?: number; client?: string; place?: string; buyer?: string; author?: string; charge?: number };
  const split = (name: string, description: string, price: number, shares: Share[], { author = SELLER, ...o }: SplitAsk = {}) => ({ name, description, price, shares, author, ...o, expect: splitPrice(price, shares, author, o) });
  // Sold through a platform: the maker is the author and the seller, and the platform that sold it is paid its rate.
  const PLACE = bytesToHex(sha256(utf8ToBytes("share place")));
  const BUYER = bytesToHex(sha256(utf8ToBytes("share buyer")));
  const theirs: Share = { to: "platform", parts: 800, label: "platform" };
  const hat: Share[] = [theirs, { to: MAKER, parts: 9200, label: "maker" }];
  const hatAndPlace: Share[] = [theirs, { to: MAKER, parts: 8200, label: "maker" }, { to: "place", parts: 1000, label: "world" }];
  const hatAndClient: Share[] = [theirs, { to: MAKER, parts: 7700, label: "maker" }, { to: "place", parts: 1000, label: "world" }, { to: "client", parts: 500, label: "client" }];
  const hatOfTwo: Share[] = [theirs, { to: MAKER, parts: 7200, label: "maker" }, { to: CLIENT, parts: 2000, label: "artist" }];
  const one: PlatformRate[] = [{ key: SHOP, rate: 800 }];
  const two: PlatformRate[] = [{ key: SHOP, rate: 800 }, { key: OTHER_SHOP, rate: 800 }];
  const cheaper: PlatformRate[] = [{ key: SHOP, rate: 800 }, { key: OTHER_SHOP, rate: 500 }];
  const inShop = { platforms: one, platform: SHOP, buyer: BUYER, author: MAKER, charge: 10 };
  const splitting = [
    split("no_shares", "No shares, sold by its author alone: they are paid the price, less the service's charge.", 1000, [], { charge: 10 }),
    split("three_with_a_client", "A client brought the buyer: three payments, smallest first, the author last. With no platform the charge comes out of the author's part.", 2100, three, { client: CLIENT, charge: 21 }),
    split("three_and_no_client", "Nobody brought the buyer: the client's share is the author's.", 2100, three, { charge: 21 }),
    split("the_client_is_the_author", "An author who is their own client is paid once.", 2100, three, { client: SELLER, charge: 21 }),
    split("the_client_is_the_maker", "A client who is also named in the listing is one person, paid once.", 2100, three, { client: MAKER, charge: 21 }),
    split("the_client_is_the_buyer", "A buyer who is their own client is not paid a share of what they buy: it is the author's.", 2100, three, { client: CLIENT, buyer: CLIENT, charge: 21 }),
    split("rounded_down", "Each other part is rounded down to a whole sat, and what is left over is the author's.", 999, three, { client: CLIENT, charge: 10 }),
    split("a_part_too_small", "At 150 sats the client's 5% is 7 sats, under the least a payment may be: this can't be sold with shares.", 150, three, { client: CLIENT, charge: 10 }),
    split("the_same_and_no_client", "The same listing sells where nobody brought the buyer, since that part is then the author's.", 150, three, { charge: 10 }),
    split("the_charge_eats_the_author", "An author whose part doesn't cover the service's charge and the least payment: refused.", 200, [{ to: SELLER, parts: 1000, label: "seller" }, { to: MAKER, parts: 9000, label: "maker" }], { charge: 15 }),
    split("two_the_same", "Two parts of the same size go in the order of their keys, so everyone computes one order.", 1000, [{ to: SELLER, parts: 8000, label: "seller" }, { to: MAKER, parts: 1000, label: "maker" }, { to: CLIENT, parts: 1000, label: "host" }], { charge: 10 }),
    split("sold_in_a_shop", "A 1,000-sat hat sold through a platform at 8%: the platform's 80, less the service's charge of 10, and the maker the rest, 920.", 1000, hat, inShop),
    split("sold_in_the_first_of_two", "The same hat, for sale in two shops: the one that sold it is paid, and the other nothing.", 1000, hat, { ...inShop, platforms: two }),
    split("sold_in_the_second_of_two", "And in the second the same, the other way round. The maker has 920 wherever it is bought.", 1000, hat, { ...inShop, platforms: two, platform: OTHER_SHOP }),
    split("sold_in_a_shop_signed_at_a_lower_rate", "Two shops signed at 8% and 5%, sold in the second: 50 less the charge, and what the share doesn't take is the maker's, 950.", 1000, hat, { ...inShop, platforms: cheaper, platform: OTHER_SHOP }),
    split("a_shop_that_became_cheaper", "Signed at 8%, and the shop takes 5% now (`rate`, as the purchase names it): the difference is the maker's.", 1000, hat, { ...inShop, rate: 500 }),
    split("a_rate_over_the_signed_one", "A shop that became dearer is never paid more than its maker signed for: refused.", 1000, hat, { ...inShop, rate: 900 }),
    split("a_rate_over_its_own", "Nor more than was signed for that very shop, though another in the note has a higher rate.", 1000, hat, { ...inShop, platforms: cheaper, platform: OTHER_SHOP, rate: 800 }),
    split("sold_in_a_shop_not_named", "Through a platform the note doesn't name, it isn't sold.", 1000, hat, { ...inShop, platform: OTHER_SHOP }),
    split("sold_in_no_shop", "Nor through none: such a note is sold only through a platform it names.", 1000, hat, { platforms: one, buyer: BUYER, author: MAKER, charge: 10 }),
    split("a_shop_on_a_listing_with_none", "And a listing that names no platform is not sold through one.", 1000, [], { platforms: [], platform: SHOP, charge: 10 }),
    split("the_least_at_8_percent", "250 sats: the shop's 8% is 20, of which the service takes 10. The least that can be sold at 8%.", 250, hat, inShop),
    split("one_sat_under_the_least", "249 sats: the shop's 8% is 19, and 9 would be left. Refused before anything is paid.", 249, hat, inShop),
    split("the_least_and_the_lower_rate", "At 250 sats a shop that takes 5% now would have 2 left after the charge: refused at that rate, so the signed one counts (`rates`).", 250, hat, { ...inShop, rate: 500 }),
    split("the_maker_is_the_shop", "A maker who sells through their own platform is one person, paid once, with the charge out of that.", 1000, hat, { ...inShop, platforms: [{ key: MAKER, rate: 800 }], platform: MAKER }),
    split("a_second_maker", "A hat two people made: the second is paid their own share whichever shop sold it.", 1000, hatOfTwo, { ...inShop, platforms: two, platform: OTHER_SHOP }),
    split("a_second_maker_is_the_shop", "And where the second is the platform that sold it, they are one person, paid once.", 1000, hatOfTwo, { ...inShop, platforms: [{ key: CLIENT, rate: 800 }], platform: CLIENT }),
    split("bought_in_a_world", "Bought in a world that stocks it, offered 10%: the shop 70, the world 100, the maker 820, last.", 1000, hatAndPlace, { ...inShop, place: PLACE }),
    split("bought_in_no_world_that_stocks_it", "Bought where no world can be paid: that share is the maker's, and not the shop's.", 1000, hatAndPlace, inShop),
    split("the_place_is_the_buyer", "A buyer standing in a world of their own is not paid a share of what they buy: it is the maker's.", 1000, hatAndPlace, { ...inShop, place: BUYER }),
    split("the_place_is_the_maker", "A maker selling in their own world is paid once, as the maker.", 1000, hatAndPlace, { ...inShop, place: MAKER }),
    split("the_place_is_the_shop", "A shop is paid no second share in its own worlds: that one is the maker's.", 1000, hatAndPlace, { ...inShop, place: SHOP }),
    split("the_place_is_the_other_shop", "A world of a platform that didn't sell it is a world like any other.", 1000, hatAndPlace, { ...inShop, platforms: two, place: OTHER_SHOP }),
    split("a_hat_rounded", "At 999 sats everyone but the maker is paid exactly their parts rounded down, the shop too (79, less the charge); the maker is paid what is left.", 999, hatAndPlace, { ...inShop, place: PLACE }),
    split("a_client_and_a_place", "A client that brought the buyer and the world they stood in: both paid.", 1000, hatAndClient, { ...inShop, client: CLIENT, place: PLACE }),
    split("the_client_is_the_shop", "The shop as the client that brought the buyer is paid as the shop alone.", 1000, hatAndClient, { ...inShop, client: SHOP, place: PLACE }),
    split("a_client_and_a_place_unpaid", "Neither paid: both shares are the maker's.", 1000, hatAndClient, inShop),
    split("an_author_with_no_share", "The author must have a share of their own: refused.", 1000, [theirs, { to: CLIENT, parts: 9200, label: "share" }], inShop),
  ];
  const by = (name: string) => splitting.find((v) => v.name === name)!.expect;
  const who = new Map([[SELLER, "seller"], [MAKER, "maker"], [CLIENT, "client"], [SHOP, "shop"], [OTHER_SHOP, "other"], [PLACE, "place"], [BUYER, "buyer"]]);
  /** What a split comes to, said short: who and how much, in order, `*` for the one the charge came out of; or why not. */
  const said = (name: string) => { const x = by(name); return x.ok ? x.parts.map((p) => `${who.get(p.to)}${p.charged ? "*" : ""} ${p.sats}`).join(", ") : x.why; };
  for (const [name, want] of Object.entries({
    no_shares: "seller* 990", three_with_a_client: "client 105, maker 210, seller* 1764", three_and_no_client: "maker 210, seller* 1869", the_client_is_the_author: "maker 210, seller* 1869",
    the_client_is_the_maker: "maker 315, seller* 1764", the_client_is_the_buyer: "maker 210, seller* 1869", rounded_down: "client 49, maker 99, seller* 841", a_part_too_small: "too-small", the_charge_eats_the_author: "too-small",
    sold_in_a_shop: "shop* 70, maker 920", sold_in_the_first_of_two: "shop* 70, maker 920", sold_in_the_second_of_two: "other* 70, maker 920", sold_in_a_shop_signed_at_a_lower_rate: "other* 40, maker 950",
    a_shop_that_became_cheaper: "shop* 40, maker 950", a_rate_over_the_signed_one: "not-the-rate", a_rate_over_its_own: "not-the-rate", sold_in_a_shop_not_named: "no-platform", sold_in_no_shop: "no-platform", a_shop_on_a_listing_with_none: "no-platform",
    the_least_at_8_percent: "shop* 10, maker 230", one_sat_under_the_least: "too-small", the_least_and_the_lower_rate: "too-small", the_maker_is_the_shop: "maker* 990",
    a_second_maker: "other* 70, client 200, maker 720", a_second_maker_is_the_shop: "client* 270, maker 720",
    bought_in_a_world: "shop* 70, place 100, maker 820", bought_in_no_world_that_stocks_it: "shop* 70, maker 920", the_place_is_the_buyer: "shop* 70, maker 920", the_place_is_the_maker: "shop* 70, maker 920", the_place_is_the_shop: "shop* 70, maker 920",
    the_place_is_the_other_shop: "shop* 70, other 100, maker 820", a_hat_rounded: "shop* 69, place 99, maker 821", a_client_and_a_place: "client 50, shop* 70, place 100, maker 770", the_client_is_the_shop: "shop* 70, place 100, maker 820",
    a_client_and_a_place_unpaid: "shop* 70, maker 920", an_author_with_no_share: "no-author",
  })) expectEqual(`shares/${name}`, said(name), want);
  // The rate a shop sells at: its present one where that is lower, never over the signed one, and the signed one where the lower leaves too little.
  const rates = [
    { name: "the_same", description: "Signed at 8%, and still 8%.", price: 1000, signed: 800, now: 800, charge: 10 },
    { name: "cheaper", description: "A shop that takes 5% now takes 5%, at once.", price: 1000, signed: 800, now: 500, charge: 10 },
    { name: "dearer", description: "One that takes 10% now goes on at the 8% the maker signed for.", price: 1000, signed: 800, now: 1000, charge: 10 },
    { name: "cheaper_and_too_little", description: "At 250 sats 5% is 12, which leaves 2 after the charge: the signed 8% counts, so that nothing drops out of a shop because it became cheaper.", price: 250, signed: 800, now: 500, charge: 10 },
    { name: "cheaper_and_just_enough", description: "At 400 sats 5% is 20: just enough, and the lower rate counts.", price: 400, signed: 800, now: 500, charge: 10 },
  ].map((v) => ({ ...v, expect: platformRateFor(v.price, v) }));
  expectEqual("shares/rates", rates.map((v) => v.expect), [800, 500, 800, 800, 500]);
  // Which platforms a maker's own note names (`nswp:platform`): each a key and its rate, in order. All right, or none read.
  const platforms = [
    { name: "one", description: "One platform that may sell it, and the most it may take.", tags: [platform(SHOP, "800")] },
    { name: "two", description: "Two, in the order given.", tags: [platform(OTHER_SHOP, "500"), platform(SHOP, "800")] },
    { name: "none", description: "None at all: sold by nobody but its author.", tags: [["d", "a-hat"]] },
    { name: "one_twice", description: "Nobody twice, at one rate or two.", tags: [platform(SHOP, "800"), platform(SHOP, "800")] },
    { name: "no_rate", description: "A platform with no rate, as notes once were: none is read, and nothing guessed.", tags: [platform(SHOP), platform(OTHER_SHOP, "800")] },
    { name: "a_name", description: "A platform is a key, never a name.", tags: [platform("BitPortal", "800")] },
    { name: "an_uppercase_key", description: "In lowercase.", tags: [platform(SHOP.toUpperCase(), "800")] },
    { name: "a_piece_more", description: "Three pieces, and no more.", tags: [[...platform(SHOP, "800"), "more"]] },
    ...["0", "10000", "0800", "8%", "8.5", "-1", ""].map((rate) => ({ name: `a_rate_of_${JSON.stringify(rate)}`, description: "A rate is 1 to 9999, in digits, with no leading zero.", tags: [platform(SHOP, rate)] })),
    { name: "sixteen", description: "Sixteen at most: this many is allowed.", tags: Array.from({ length: 16 }, (_, n) => platform(bytesToHex(sha256(utf8ToBytes(`shop ${n}`))), "800")) },
    { name: "too_many", description: "And one more is too many.", tags: Array.from({ length: 17 }, (_, n) => platform(bytesToHex(sha256(utf8ToBytes(`shop ${n}`))), "800")) },
  ].map((v) => ({ ...v, expect: readPlatforms(v.tags) }));
  expectEqual("shares/platforms", platforms.map((v) => (v.expect.ok ? v.expect.platforms.length : v.expect.why)), [1, 2, 0, "platform-twice", ...Array<string>(4).fill("not-a-platform"), ...Array<string>(7).fill("not-a-platform"), 16, "too-many-platforms"]);
  // What a world stocks as a shop (stock.ts): whether it does, for one thing.
  const HAT = `37303:${MAKER}:a-hat`;
  const OTHER_HAT = `37303:${MAKER}:another-hat`;
  const STRANGERS_HAT = `37303:${CLIENT}:a-hat`;
  const LATER = `31337:${MAKER}:a-thing-of-a-kind-to-come`;
  const stocking = [
    { name: "one_thing", description: "A world that takes every item and stocks one: that one, and no other.", world: { stock: [HAT] }, things: [HAT, OTHER_HAT, STRANGERS_HAT] },
    { name: "a_maker", description: "A maker's key: everything that maker sells, of any kind, and nobody else's.", world: { stock: [MAKER] }, things: [HAT, OTHER_HAT, LATER, STRANGERS_HAT] },
    { name: "stocked_and_refused", description: "A world stocks only what it takes: a refusal beats the stock.", world: { items_refused: [HAT], stock: [MAKER] }, things: [HAT, OTHER_HAT] },
    { name: "no_items_here", description: "A world with no items stocks none, whatever it says: things of other kinds it may.", world: { items: "none", stock: [MAKER] }, things: [HAT, LATER] },
    { name: "taking_is_not_stocking", description: "A world's list of the items it takes is not what it stocks: nothing is stocked.", world: { items_only: [HAT] }, things: [HAT] },
    { name: "a_malformed_entry", description: "A malformed entry is skipped and counted, never read as everything.", world: { stock: ["a-hat", "37303:not-a-key:a-hat", MAKER] }, things: [HAT, STRANGERS_HAT] },
  ].map((v) => ({ ...v, read: cleanStock(v.world), expect: Object.fromEntries(v.things.map((t) => [t, stocks(v.world, t)])) }));
  // The same, from a world's own signed announcement (kind 37300), as a selling service reads it ahead of a sale: the
  // `stock` tags beside its lists, read by a reader that requires the signature, and only then asked of.
  const shop = sign(buildWorldEvent({ d: "a-shop", title: "A shop", url: "https://shop.example/", previews: [{ url: "https://shop.example/p.webp", type: "pano", sha256: "c".repeat(64) }], items_refused: [OTHER_HAT], stock: [HAT, MAKER], createdAt: T0 }));
  const shopRead = parseWorldEvent(shop, { requireSigned: true });
  if (!shopRead.ok) throw new Error(`the shop's announcement doesn't read: ${JSON.stringify(shopRead.errors)}`);
  const announced = { name: "from_a_signed_announcement", description: "A world's own signed announcement (kind 37300) stocking a hat and a whole maker, and refusing one of that maker's items: read as any reader reads it, then asked of. The announcement's key is the one the place is paid at.", event: shop, world: shopRead.value, things: [HAT, OTHER_HAT, STRANGERS_HAT, LATER] };
  stocking.push({ ...announced, read: cleanStock(announced.world), expect: Object.fromEntries(announced.things.map((t) => [t, stocks(announced.world, t)])) } as never);
  expectEqual("shares/stocking/from_a_signed_announcement", stocking.at(-1)!.expect, { [HAT]: true, [OTHER_HAT]: false, [STRANGERS_HAT]: false, [LATER]: true });
  expectEqual("shares/stocking/from_a_signed_announcement/tags", shop.tags.filter((t) => t[0] === "stock"), [["stock", HAT], ["stock", MAKER]]);
  expectEqual("shares/stocking/one_thing", stocking[0]!.expect, { [HAT]: true, [OTHER_HAT]: false, [STRANGERS_HAT]: false });
  expectEqual("shares/stocking/stocked_and_refused", stocking[2]!.expect, { [HAT]: false, [OTHER_HAT]: true });
  expectEqual("shares/stocking/no_items_here", stocking[3]!.expect, { [HAT]: false, [LATER]: true });
  expectEqual("shares/stocking/a_malformed_entry", stocking[5]!.read, { stock: [MAKER], skipped: 2, over: 0 });
  expectEqual("shares/not_whole", reading.find((v) => v.name === "not_whole")!.expect, { ok: false, why: "not-whole" });
  expectEqual("shares/none", reading.find((v) => v.name === "none")!.expect, { ok: true, shares: [], platforms: [] });
  expectEqual("shares/reading/platforms", reading.slice(reading.findIndex((v) => v.name === "one_shop")).map((v) => (v.expect.ok ? v.expect.platforms.length : v.expect.why)), [1, 2, 2, 1, 1, "twice", "platform-rate", "platform-rate", "platform-rate", "platform-rate", "platform-rate", "not-a-platform", "not-a-platform"]);
  expectEqual("shares/four", (reading.find((v) => v.name === "four")!.expect as { ok: boolean }).ok, true);
  expectEqual("shares/too_many", reading.find((v) => v.name === "too_many")!.expect, { ok: false, why: "too-many" });
  for (const v of splitting) if (v.expect.ok) expectEqual(`shares/${v.name} adds up`, v.expect.parts.reduce((sum, p) => sum + p.sats, 0), v.price - (v.charge ?? 0));
  // BitUnlock's own example of a maker's note sold through a platform, and the split it makes of it (its main bfd3ae2,
  // test-vectors/platform-selling-v1.json, which names the split's author), copied as they are: the kit's rule must make the same split from the note.
  const BU = {
    "keys": {
      "service": "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb",
      "platform": "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a",
      "maker": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
      "coMaker": "499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
      "bitgateRoot": "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
    },
    "makerNote": {
      "kind": 37303,
      "created_at": 1796300100,
      "content": "{\"title\":\"A hat\"}",
      "tags": [
        [
          "d",
          "hat-001"
        ],
        [
          "price",
          "1000",
          "SAT"
        ],
        [
          "br:status",
          "active"
        ],
        [
          "br:delivery",
          "seller-unlock-service-v1"
        ],
        [
          "br:delivery-mode",
          "access"
        ],
        [
          "br:unlock-service",
          "https://api.bitunlock.example"
        ],
        [
          "br:unlock-service-pubkey",
          "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb"
        ],
        [
          "br:unlock-policy",
          "30078:774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb:bitunlock:service-policy:v1"
        ],
        [
          "br:claim-epoch",
          "1"
        ],
        [
          "nswp:platform",
          "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a"
        ],
        [
          "nswp:share",
          "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a",
          "800",
          "platform"
        ],
        [
          "nswp:share",
          "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
          "7200",
          "maker"
        ],
        [
          "nswp:share",
          "499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
          "2000",
          "artist"
        ]
      ],
      "pubkey": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
      "id": "4127e697bf1466287ec1a211241a7e13012fd0d6f54d93488aaa253013baa07b",
      "sig": "76d29e5f21f593400278c0c109086ea6005139073997b87bf864e707538320fa8ea377084ba19e0c2467116605dc8938ab8f6a01a746ee48ef5c4703b20773da"
    },
    "split": {
      "priceSats": 1000,
      "feeSats": 10,
      "author": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
      "parts": [
        {
          "to": "499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
          "sats": 200,
          "label": "artist"
        },
        {
          "to": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
          "sats": 720,
          "label": "maker"
        },
        {
          "to": "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a",
          "sats": 70,
          "label": "platform",
          "seller": true
        }
      ]
    }
  } as const;
  // BitUnlock's own note in the first way of writing it, and the split it made of it. Kept as what is refused now, and
  // the same hat written this way, split as BitUnlock's own example is but for its order: the author is paid last.
  const buNew = BU.makerNote.tags.flatMap((x): string[][] => (x[0] === "nswp:platform" ? [["nswp:platform", BU.keys.platform, "800"]] : x[0] === "nswp:share" && x[1] === BU.keys.platform ? [["nswp:share", "platform", "800", "platform"]] : [[...x]]));
  const buRead = readShares(buNew, BU.makerNote.pubkey);
  const buSplit = buRead.ok ? splitPrice(BU.split.priceSats, buRead.shares, BU.makerNote.pubkey, { platforms: buRead.platforms, platform: BU.keys.platform, charge: BU.split.feeSats }) : buRead;
  const fromBitUnlock = {
    name: "a_hat_with_a_co_maker",
    description: "BitUnlock's own maker's note (a hat, kind 37303, with a co-maker's share), signed in the first way of writing it: no longer read (`first`). `tags` are the same note's written this way, and `expect` their split at its price with its fee: everyone has what BitUnlock gave them (`split`), and the maker is paid last.",
    note: BU.makerNote,
    first: readShares(BU.makerNote.tags, BU.makerNote.pubkey),
    tags: buNew,
    split: BU.split,
    expect: buSplit,
  };
  expectEqual("shares/from_bitunlock/first", fromBitUnlock.first, { ok: false, why: "not-a-platform" });
  expectEqual("shares/from_bitunlock/split", buSplit.ok ? buSplit.parts.map((x) => [x.to, x.sats, x.label]).sort() : buSplit, BU.split.parts.map((x) => [x.to, x.sats, x.label]).sort());
  files["shares.json"] = {
    description:
      "Shares (protocol/10-identity.md, \"Shares\"). WRITTEN DOWN AND NOT IN FORCE: nothing pays a share yet. `reading`: what a listing's tags give for a listing signed by `author` (`readShares`): its shares and the platforms it names, none, or why it has none it can be sold with. `platforms`: which platforms a maker's own note names as ones that may sell it (`nswp:platform`, `readPlatforms`), each with its rate, the most it may ever take. `splitting`: what a `price` in sats comes to (`splitPrice`): the payments in the order they are made, smallest first and the author last, or why it can't be sold this way. The author signed the listing and is its seller; they are paid what is left, and everyone else exactly their parts rounded down. `platform` is the one that sold it, among `platforms`, and `rate` the rate it took, where the purchase names one (left out, its signed rate). `charge` is what the selling service takes, in sats, out of that platform's part, or out of the author's where no platform sold it (`charged`). `client` is the client that brought the buyer and `place` the world they stood in, each where it can be paid: neither is paid where it is the `buyer`, the author or the platform that sold it. So one listing has several right answers, with and without them. The parts of every split add up to the price less the charge. `rates`: the rate a platform sells at, from the one `signed` and the one it takes `now` (`platformRateFor`). `stocking`: whether a `world` (its world.json, or what its announcement says) stocks each thing (`stock`, `stocks`), with its stock as read (`cleanStock`). `fromBitUnlock`: BitUnlock's own example of a maker's note sold through a platform (its main bfd3ae2, test-vectors/platform-selling-v1.json), copied as it is, which is in the first way of writing it and no longer read; and the same note written this way, whose split gives everyone what BitUnlock gave them.",
    testKeys,
    limits: { most: 4, platforms: 16, whole: 10000, least: 10, label: 32 },
    reading,
    platforms,
    splitting,
    rates,
    stocking,
    fromBitUnlock: [fromBitUnlock],
  };
}

// ---- Listings (docs/plans/paying-for-things.md, section 4; protocol/10-identity.md, "A listing"): a thing for sale,
// as its seller signed it, read so that its name, its price and how long it lasts can be shown before anyone pays.
{
  const SELLER = PK1;
  // A selling service for these examples: a listing is taken only where it names one whose receipts are believed.
  const issuers = [{ name: "Test service", service: "https://unlock.example", pubkey: PK3 }];
  const tagsOf = (name: string, price: string, more: string[][] = []): string[][] => [["d", name], ["price", price, "SAT"], ["status", "active"], ["br:delivery", "seller-unlock-service-v1"], ["br:delivery-mode", "static"], ["br:unlock-service", issuers[0]!.service], ["br:unlock-service-pubkey", issuers[0]!.pubkey], ["br:claim-epoch", "1"], ["nswp:for", `37300:${SELLER}:example-museum`], ...more];
  const made = (name: string, price: string, more: string[][] = [], o: { key?: Uint8Array; content?: string; tags?: (t: string[][]) => string[][] } = {}): NostrEvent =>
    sign({ kind: 30078, created_at: T0, content: o.content ?? JSON.stringify({ title: "A day in the museum", summary: "An example listing. Not for sale." }), tags: (o.tags ?? ((t) => t))(tagsOf(name, price, more)) }, o.key ?? KEY1);
  const DAY = `30078:${SELLER}:museum day pass`;
  const GOOD = `30078:${SELLER}:museum-for-good`;
  const day = made("museum day pass", "500", [["nswp:term", "86400"]]);
  const listing = (name: string, description: string, event: unknown, coordinate: string) => ({ name, description, coordinate, event, expect: readListing(event, coordinate, { issuers }) });
  const reading = [
    listing("for_a_day", "For a day, at the least price. Its name is the seller's own, from the words inside.", day, DAY),
    listing("for_good", "No term said: bought for good. With no words inside, it is called by the name it is filed under.", made("museum-for-good", "2100", [], { content: "" }), GOOD),
    listing("named_by_a_tag", "A `title` tag is the name, before the words inside.", made("museum-for-good", "2100", [["title", "The museum, for good"]]), GOOD),
    listing("signed_by_someone_else", "The coordinate names one seller and another key signed this: nobody prices what isn't theirs.", made("museum day pass", "500", [["nswp:term", "86400"]], { key: KEY2 }), DAY),
    listing("changed_after_signing", "The price was changed after it was signed.", { ...day, tags: day.tags.map((t) => (t[0] === "price" ? ["price", "5", "SAT"] : t)) }, DAY),
    listing("another_listing", "A real listing of the same seller's, and not the one asked for.", day, GOOD),
    listing("under_the_least_price", "499 sats: nothing is shown for sale under 500.", made("museum day pass", "499", [["nswp:term", "86400"]]), DAY),
    listing("not_for_sale_now", "Withdrawn by its seller.", made("museum day pass", "500", [], { tags: (t) => t.map((x) => (x[0] === "status" ? ["status", "withdrawn"] : x)) }), DAY),
    listing("a_service_nobody_knows", "Sold through a service whose receipts are not believed: a purchase there would end in a receipt nothing could take.", made("museum day pass", "500", [], { tags: (t) => t.map((x) => (x[0] === "br:unlock-service-pubkey" ? [x[0], PK2] : x)) }), DAY),
    listing("a_term_that_does_not_read", "A term that isn't whole seconds is never taken as \"for good\".", made("museum day pass", "500", [["nswp:term", "a day"]]), DAY),
    listing("two_prices", "Two prices: neither is believed.", made("museum day pass", "500", [["price", "900", "SAT"]]), DAY),
    listing("with_shares", "Its price is divided between several people. Shares are written down and not in force, so it is not shown for sale.", made("museum day pass", "500", [["nswp:share", SELLER, "9000"], ["nswp:share", PK2, "1000"]]), DAY),
  ];
  const by = (name: string) => reading.find((v) => v.name === name)!.expect;
  expectEqual("listings/for_a_day", by("for_a_day"), { ok: true, listing: { coordinate: DAY, seller: SELLER, name: "A day in the museum", sats: 500, term: 86400, for: `37300:${SELLER}:example-museum`, issuer: issuers[0] } });
  expectEqual("listings/for_good", by("for_good"), { ok: true, listing: { coordinate: GOOD, seller: SELLER, name: "museum-for-good", sats: 2100, term: null, for: `37300:${SELLER}:example-museum`, issuer: issuers[0] } });
  expectEqual("listings/named_by_a_tag", (by("named_by_a_tag") as { listing?: { name: string } }).listing?.name, "The museum, for good");
  for (const [name, why] of [["signed_by_someone_else", "other-seller"], ["changed_after_signing", "not-signed"], ["another_listing", "other-listing"], ["under_the_least_price", "too-cheap"], ["not_for_sale_now", "not-for-sale"], ["a_service_nobody_knows", "unknown-service"], ["a_term_that_does_not_read", "not-a-listing"], ["two_prices", "not-a-listing"], ["with_shares", "shared"]] as const) expectEqual(`listings/${name}`, by(name), { ok: false, why });
  // The kit as shipped believes one service, and these examples name another.
  expectEqual("listings/as shipped", readListing(day, DAY), { ok: false, why: "unknown-service" });
  const words = [null, 60, 3600, 5400, 86400, 2_592_000, 45].map((term) => ({ term, expect: termWords(term) }));
  expectEqual("listings/words", words.map((w) => w.expect), ["once", "for 1 minute", "for 1 hour", "for 90 minutes", "for 1 day", "for 30 days", "for 45 seconds"]);
  // A thing for sale through a platform: the maker's own note is the listing (protocol/10-identity.md, "A maker's own
  // note as the listing"). BitUnlock's own signed example (its main 13cdb11, test-vectors/platform-selling-v1.json),
  // copied as it is, read believing its example service; and the refusals, from the same tags re-signed by a test key.
  const BU_SALE = {
    "serviceEndpoint": "https://api.bitunlock.example",
    "keys": {
      "service": "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb",
      "platform": "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a",
      "maker": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
      "coMaker": "499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
      "bitgateRoot": "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"
    },
    "makerNote": {
      "kind": 37303,
      "created_at": 1796300100,
      "content": "{\"title\":\"A hat\"}",
      "tags": [
        [
          "d",
          "hat-001"
        ],
        [
          "price",
          "1000",
          "SAT"
        ],
        [
          "br:status",
          "active"
        ],
        [
          "br:delivery",
          "seller-unlock-service-v1"
        ],
        [
          "br:delivery-mode",
          "access"
        ],
        [
          "br:unlock-service",
          "https://api.bitunlock.example"
        ],
        [
          "br:unlock-service-pubkey",
          "774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb"
        ],
        [
          "br:unlock-policy",
          "30078:774ae7f858a9411e5ef4246b70c65aac5649980be5c17891bbec17895da008cb:bitunlock:service-policy:v1"
        ],
        [
          "br:claim-epoch",
          "1"
        ],
        [
          "nswp:platform",
          "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a"
        ],
        [
          "nswp:share",
          "d01115d548e7561b15c38f004d734633687cf4419620095bc5b0f47070afe85a",
          "800",
          "platform"
        ],
        [
          "nswp:share",
          "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
          "7200",
          "maker"
        ],
        [
          "nswp:share",
          "499fdf9e895e719cfd64e67f07d38e3226aa7b63678949e6e49b241a60e823e4",
          "2000",
          "artist"
        ]
      ],
      "pubkey": "f28773c2d975288bc7d1d205c3748651b075fbc6610e58cddeeddf8f19405aa8",
      "id": "4127e697bf1466287ec1a211241a7e13012fd0d6f54d93488aaa253013baa07b",
      "sig": "76d29e5f21f593400278c0c109086ea6005139073997b87bf864e707538320fa8ea377084ba19e0c2467116605dc8938ab8f6a01a746ee48ef5c4703b20773da"
    }
  } as const;
  const buIssuer = { name: "BitUnlock's example service", service: BU_SALE.serviceEndpoint, pubkey: BU_SALE.keys.service };
  const HAT_AT = `37303:${BU_SALE.keys.maker}:hat-001`;
  const saleTags = BU_SALE.makerNote.tags as unknown as string[][];
  /**
   * The example's tags as a note is written now (the platform with its rate, and its share for the word `platform`),
   * changed, under a test maker's key: PK1's `37303:<PK1>:hat-001`.
   */
  const written = (t: string[]): string[] =>
    t[0] === "nswp:platform" ? [...t, "800"] : t[0] !== "nswp:share" ? [...t] : [t[0], t[1] === BU_SALE.keys.platform ? "platform" : t[1] === BU_SALE.keys.maker ? PK1 : t[1]!, t[2]!, t[3]!];
  const remade = (change: (tags: string[][]) => string[][] = (t) => t) => sign({ kind: 37303, created_at: T0, tags: change(saleTags.map(written)), content: BU_SALE.makerNote.content });
  const MINE = `37303:${PK1}:hat-001`;
  const thingsForSale = [
    { name: "a_hat", description: "A hat sold through a platform, 1,000 sats: the platform's 8%, the maker's 72% and a co-maker's 20%.", event: remade(), coordinate: MINE, issuers: [buIssuer] },
    { name: "the_platform_asked_for", description: "Asked for the platform its note names: that one, with its rate.", event: remade(), coordinate: MINE, issuers: [buIssuer], platform: BU_SALE.keys.platform },
    { name: "a_service_the_kit_doesnt_believe", description: "The same, read by a kit that believes only the services it ships with.", event: remade(), coordinate: MINE, issuers: undefined },
    { name: "another_platform_asked_for", description: "Asked for a platform its note doesn't name: for sale, and not there. Where it is comes with it.", event: remade(), coordinate: MINE, issuers: [buIssuer], platform: PK2 },
    { name: "another_name", description: "Asked for a coordinate it isn't.", event: remade(), coordinate: `37303:${PK1}:hat-002`, issuers: [buIssuer] },
    { name: "bitunlock_hat_in_the_first_form", description: "BitUnlock's own signed example, in the first way of writing it (the platform named with no rate, its share under its own key): no longer read.", event: BU_SALE.makerNote, coordinate: HAT_AT, issuers: [buIssuer] },
    { name: "the_things_own_status_is_not_for_sale", description: "A thing's own `status` is never BitUnlock's word: without br:status active it isn't for sale.", event: remade((t) => t.map((x) => (x[0] === "br:status" ? ["status", "active"] : x))), coordinate: MINE, issuers: [buIssuer] },
    { name: "br_status_withdrawn", description: "br:status other than active: not for sale.", event: remade((t) => t.map((x) => (x[0] === "br:status" ? ["br:status", "withdrawn"] : x))), coordinate: MINE, issuers: [buIssuer] },
    { name: "no_platform_named", description: "A note that names no platform is sold by nobody but its maker: not through a platform.", event: remade((t) => t.filter((x) => x[0] !== "nswp:platform")), coordinate: MINE, issuers: [buIssuer] },
    { name: "the_maker_has_no_share", description: "The maker must have a share of their own.", event: remade((t) => t.map((x) => (x[0] === "nswp:share" && x[1] === PK1 ? ["nswp:share", PK3, x[2]!, "someone"] : x))), coordinate: MINE, issuers: [buIssuer] },
    { name: "for_a_time", description: "A thing for a time says how long, in seconds.", event: remade((t) => [...t, ["nswp:term", "2592000"]]), coordinate: MINE, issuers: [buIssuer] },
  ].map((v) => ({ ...v, expect: readThingForSale(v.event, v.coordinate, { ...(v.issuers ? { issuers: v.issuers } : {}), ...(v.platform ? { platform: v.platform } : {}) }) }));
  const thingBy = (name: string) => thingsForSale.find((v) => v.name === name)!.expect;
  const hatRead = (name: string) => {
    const read = thingBy(name);
    return read.ok ? [read.thing.sats, read.thing.platform, read.thing.platforms, read.thing.maker, read.thing.name, read.thing.shares.length] : read.why;
  };
  const inShop = { key: BU_SALE.keys.platform, rate: 800 };
  expectEqual("listings/things/a_hat", hatRead("a_hat"), [1000, null, [inShop], PK1, "A hat", 3]);
  expectEqual("listings/things/the_platform_asked_for", hatRead("the_platform_asked_for"), [1000, inShop, [inShop], PK1, "A hat", 3]);
  expectEqual("listings/things/another_platform_asked_for", thingBy("another_platform_asked_for"), { ok: false, why: "other-platform", platforms: [inShop] });
  for (const [name, why] of [["a_service_the_kit_doesnt_believe", "unknown-service"], ["bitunlock_hat_in_the_first_form", "shares"], ["another_name", "other-listing"], ["the_things_own_status_is_not_for_sale", "not-for-sale"], ["br_status_withdrawn", "not-for-sale"], ["no_platform_named", "no-platform"], ["the_maker_has_no_share", "shares"]] as const) expectEqual(`listings/things/${name}`, thingBy(name), { ok: false, why });
  expectEqual("listings/things/for_a_time", (thingBy("for_a_time") as { thing?: { term: number } }).thing?.term, 2592000);
  files["listings.json"] = {
    description:
      "Listings (protocol/10-identity.md, \"A listing\"): a thing for sale, as its seller signed it. `reading`: what `readListing` makes of each `event` when asked for `coordinate`, believing the services in `issuers` (the kit as shipped believes BitUnlock alone, and reads these as `unknown-service`): the listing, or the first reason it is not shown for sale. `words`: how long a `term` in seconds lasts, as it is put after a price (`termWords`); null is something bought for good. `thingsForSale`: what `readThingForSale` makes of a maker's own note sold through a platform (the thing's own note is its listing), asked for `coordinate`, believing `issuers` (left out, the kit's own) and, where given, for `platform`: the thing for sale, or the first reason it isn't. `other-platform` is one that is for sale, and not through the platform asked for. They are the tags of BitUnlock's own signed example (its main 13cdb11), written as notes are now, changed, and signed by a test key; the example itself, in the first way of writing it, is there as one no longer read.",
    testKeys,
    issuers,
    least: LEAST_PRICE_SATS,
    reading,
    words,
    thingsForSale,
  };
}

// ---- A world owner's own lists (protocol/10-identity.md, "A world's own lists"). The shape is BitGate's, and so are
// the examples: `vectors/governance-lists.json` is its file, copied byte for byte, never written here. It is checked
// to be that file, and the core is run against every case in it, so a change on either side is seen.
{
  const BITGATE = { repository: "PR0M3TH3AN/bitgate", commit: "8b98ed9181f0042546d76c3198deedfd6b1eb0b6", path: "vectors/governance-lists/scoped-lists.json", sha256: "a29211c8ec46d51a5b88bf1dafd338d6c5caf776896c91b8aa93cd655600d372" };
  const raw = readFileSync(join(outDir, "governance-lists.json"));
  const hash = createHash("sha256").update(raw).digest("hex");
  if (hash !== BITGATE.sha256) failures.push(`vectors/governance-lists.json is not BitGate's file at ${BITGATE.commit.slice(0, 7)} (sha256 ${hash}, wanted ${BITGATE.sha256}). Copy it again from ${BITGATE.repository}, ${BITGATE.path}, and change the commit and hash here only together.`);
  const v = JSON.parse(raw.toString("utf8")) as { now: number; decode: { name: string; event: unknown; reader?: { root?: string | string[] }; expect: Record<string, unknown> }[]; resolve: { name: string; query: { namespace?: string; scope: "user-allow" | "user-deny"; subject: string; root?: string | string[] }; events: unknown[]; expect: unknown }[] };
  for (const c of v.decode) {
    const got = readOwnerList(c.event, { now: v.now, ...(c.reader?.root !== undefined ? { root: c.reader.root } : {}) });
    // One case gives how many entries there are in place of all 2,000 of them.
    if (typeof c.expect.entryCount === "number") expectEqual(`governance-lists/decode ${c.name}`, got.ok ? { signer: got.signer, entryCount: got.entries.length, skipped: got.skipped } : got, { signer: c.expect.signer, entryCount: c.expect.entryCount, skipped: c.expect.skipped });
    else expectEqual(`governance-lists/decode ${c.name}`, got, c.expect);
  }
  for (const c of v.resolve) expectEqual(`governance-lists/resolve ${c.name}`, resolveOwnerList(c.events, { ...c.query, now: v.now }), c.expect);
  expectEqual("governance-lists/how many", [v.decode.length, v.resolve.length], [43, 12]);
}

// ---- The client has the menu (protocol/02-doors.md): the words between a framed world and the page above it.
{
  const STATE = { room: { has: false, joined: false, mic: null, count: 0 }, headset: { supported: false, presenting: false }, named: false, guest: false, signIn: "none", holding: "", heldSide: "right", items: "allowed", hum: false, echo: false };
  const bare = (over: Record<string, unknown> = {}) => ({ title: "", level: "full", keys: true, state: STATE, target: [], loading: null, sections: [], ...over });
  const row = (id: string, more: Record<string, unknown> = {}) => ({ id, label: `Row ${id}`, ...more });
  const kept = (id: string, more: Record<string, unknown> = {}) => ({ id, label: `Row ${id}`, kind: "button", ...more });
  /** Something in the visitor's hand, as a world says it (`state.holding`). */
  const HELD = "37303:" + "ab".repeat(32) + ":dart-blaster";

  const describing: { name: string; why: string; opts?: MenuReadOptions; world: unknown; expect: unknown }[] = [
    {
      name: "a_whole_description",
      why: "Everything a world may say, kept as said.",
      world: {
        title: "The Gallery",
        level: "quiet",
        corner: "top-right",
        keys: true,
        state: { room: { has: true, joined: true, mic: false, count: 3 }, headset: { supported: true, presenting: false }, named: true, guest: true, signIn: "ready", holding: "37303:" + "ab".repeat(32) + ":lantern", items: "play", hum: true, echo: true },
        target: ["A painting", "Oil on board, 1911"],
        loading: { fraction: 0.4, words: "The east wing" },
        sections: [
          { id: "room", note: "Three people are here.", rows: [row("room-leave", { short: "Leave", icon: "room", on: true, tone: "warn", bar: true }), row("room-link", { kind: "copy", copy: "https://gallery.example/#room=east" })] },
          { id: "shop", label: "The shop", icon: "save", rows: [row("shop-red", { kind: "swatch", color: "#aa2211" }), row("shop-print", { kind: "tile", mark: "check", faint: true }), row("shop-open", { kind: "line", on: false })] },
        ],
      },
      expect: {
        title: "The Gallery",
        level: "quiet",
        keys: true,
        state: { room: { has: true, joined: true, mic: false, count: 3 }, headset: { supported: true, presenting: false }, named: true, guest: true, signIn: "ready", holding: "37303:" + "ab".repeat(32) + ":lantern", heldSide: "right", items: "play", hum: true, echo: true },
        target: ["A painting", "Oil on board, 1911"],
        loading: { fraction: 0.4, words: "The east wing" },
        sections: [
          { id: "room", rows: [kept("room-leave", { short: "Leave", icon: "room", on: true, tone: "warn", bar: true }), kept("room-link", { kind: "copy", copy: "https://gallery.example/#room=east" })], note: "Three people are here." },
          { id: "shop", rows: [kept("shop-red", { kind: "swatch", color: "#aa2211" }), kept("shop-print", { kind: "tile", mark: "check", faint: true }), kept("shop-open", { kind: "line", on: false })], label: "The shop", icon: "save" },
        ],
        corner: "top-right",
      },
    },
    { name: "nothing_said", why: "An empty description is a world with no name and no tabs.", world: {}, expect: bare() },
    { name: "a_fault_log", why: "That a world keeps a fault log its client can work, and whether it is open for reading: nothing else of it.", world: { log: { open: true, lines: ["x"] } }, expect: bare({ log: { open: true } }) },
    { name: "a_fault_log_said_wrongly", why: "`log` is a pair of braces or it is nothing.", world: { log: "open" }, expect: bare() },
    { name: "signs_out", why: "`signOut` is whether the world does anything when the client says `sign: \"out\"`.", world: { state: { signOut: true } }, expect: bare({ state: { ...STATE, signOut: true } }) },
    { name: "cannot_sign_out", why: "An exact `false`: the client shows no Sign out there.", world: { state: { named: true, signOut: false } }, expect: bare({ state: { ...STATE, named: true, signOut: false } }) },
    { name: "sign_out_not_said", why: "Anything but true or false is not said at all, as by an older page, and the client shows its Sign out as before.", world: { state: { named: true, signOut: "no" } }, expect: bare({ state: { ...STATE, named: true } }) },
    { name: "a_guest_nobody_named", why: "`guest` is said of who the world has: where it has nobody (`named` false), it is not taken.", world: { state: { named: false, guest: true } }, expect: bare() },
    { name: "not_a_description", why: "Text, a list or nothing is no description.", world: ["room"], expect: null },
    {
      name: "the_visitors_own_tabs",
      why: "A world never fills the visitor's own tabs: each is left out whole.",
      world: { sections: MENU_VISITOR_TABS.map((id) => ({ id, rows: [row(`${id}-x`)] })) },
      expect: bare(),
    },
    {
      name: "a_tab_the_client_still_takes",
      why: "A client that doesn't yet run Following itself takes it from a world (`also`), and a row may be typed into there.",
      opts: { also: ["following"] },
      world: { sections: [{ id: "following", rows: [row("follow-key", { kind: "field" })] }, { id: "messages", rows: [row("m")] }] },
      expect: bare({ sections: [{ id: "following", rows: [kept("follow-key", { kind: "field" })] }] }),
    },
    {
      name: "the_clients_own_page",
      why: "A page of the client's own origin may fill any tab, and add more than two of its own.",
      opts: { own: true },
      world: { sections: [{ id: "bag", rows: [row("bag-add", { kind: "field" })] }, { id: "desk", label: "Desk", rows: [] }, { id: "shelf", label: "Shelf", rows: [] }, { id: "door", label: "Door", rows: [] }] },
      expect: bare({ sections: [{ id: "bag", rows: [kept("bag-add", { kind: "field" })] }, { id: "desk", rows: [], label: "Desk" }, { id: "shelf", rows: [], label: "Shelf" }, { id: "door", rows: [], label: "Door" }] }),
    },
    {
      name: "sound_and_help",
      why: "Sound and Help are filled by both. A world adds what is its own to them (the piece it is playing; a note about itself), which a client draws below its own rows, under the world's name. Nothing typed goes to a world from either: a `field` row there is left out.",
      world: {
        sections: [
          { id: "sound", rows: [row("sound-piece", { label: "Playing here: Nocturne. Next of 2", icon: "note" }), row("sound-name", { kind: "field" })] },
          { id: "help", note: "Six sculptures, each a few lines of code turned into a shape.", rows: [row("help-ask", { kind: "field" })] },
        ],
      },
      expect: bare({ sections: [{ id: "sound", rows: [{ id: "sound-piece", label: "Playing here: Nocturne. Next of 2", kind: "button", icon: "note" }] }, { id: "help", rows: [], note: "Six sculptures, each a few lines of code turned into a shape." }] }),
    },
    {
      name: "moving",
      why: "Moving is filled by both. How the visitor moves is the client's to switch; a world adds what it does for them, such as a jump, which a client draws below its own rows under the world's name. Nothing typed goes to a world from Moving.",
      world: { sections: [{ id: "moving", rows: [row("jump", { short: "Jump", icon: "step", bar: true }), row("moving-name", { kind: "field" })] }] },
      expect: bare({ sections: [{ id: "moving", rows: [kept("jump", { short: "Jump", icon: "step", bar: true })] }] }),
    },
    {
      name: "a_help_note_too_long",
      why: "A world's words in Help are a note of at most the limit. One that is over is left out, never cut to fit.",
      world: { sections: [{ id: "help", note: "x".repeat(MENU_LIMITS.note + 1), rows: [row("fresh")] }] },
      expect: bare({ sections: [{ id: "help", rows: [kept("fresh")] }] }),
    },
    {
      name: "three_tabs_of_its_own",
      why: "A world may add two tabs. The third is left out, and so is one with no name.",
      world: { sections: [{ id: "nameless", rows: [] }, { id: "one", label: "One", rows: [] }, { id: "two", label: "Two", rows: [] }, { id: "three", label: "Three", rows: [] }] },
      expect: bare({ sections: [{ id: "one", rows: [], label: "One" }, { id: "two", rows: [], label: "Two" }] }),
    },
    {
      name: "the_clients_names_stand",
      why: "A tab every place has is named by the client: a world's name and icon for it are not taken. A tab said twice is the first.",
      world: { sections: [{ id: "room", label: "Your wallet", icon: "wallet", rows: [row("a")] }, { id: "room", rows: [row("b")] }, { id: "Room", rows: [] }, { id: "a-name-that-is-too-long", label: "x", rows: [] }] },
      expect: bare({ sections: [{ id: "room", rows: [kept("a")] }] }),
    },
    {
      name: "where_a_row_may_be_typed_into",
      why: "A `field` row stands only in the keeper's tab and in a world's own tabs. Elsewhere it is left out.",
      world: { sections: [{ id: "room", rows: [row("say", { kind: "field" })] }, { id: "guests", rows: [row("guests-key", { kind: "field", bar: true })] }, { id: "shop", label: "Shop", rows: [row("shop-code", { kind: "field" })] }] },
      expect: bare({ sections: [{ id: "room", rows: [] }, { id: "guests", rows: [kept("guests-key", { kind: "field" })] }, { id: "shop", rows: [kept("shop-code", { kind: "field" })], label: "Shop" }] }),
    },
    {
      name: "where_a_file_may_be_asked_for",
      why: "A `file` row stands only in Panels and in a world's own tabs, and names the kinds of file it takes from the ones there are (`image`, `video`). A kind that isn't one of those is not taken; a row that names none of them is left out. It is never on the bar: where the file goes is written under it.",
      world: {
        sections: [
          { id: "room", rows: [row("room-file", { kind: "file", accept: ["image"] })] },
          { id: "panels", rows: [row("panel-file", { kind: "file", accept: ["video", "audio", "*", "image"], bar: true }), row("panel-sound", { kind: "file", accept: ["audio"] }), row("panel-any", { kind: "file" }), row("panel-all", { kind: "file", accept: "image" })] },
          { id: "shop", label: "Shop", rows: [row("shop-film", { kind: "file", accept: ["video"] })] },
        ],
      },
      expect: bare({ sections: [{ id: "room", rows: [] }, { id: "panels", rows: [kept("panel-file", { kind: "file", accept: ["image", "video"] })] }, { id: "shop", rows: [kept("shop-film", { kind: "file", accept: ["video"] })], label: "Shop" }] }),
    },
    {
      name: "a_row_that_saves",
      why: "A `save` row is a button whose press may be answered by the world handing a picture or a clip up. It stands wherever a button does, the bar too.",
      world: { sections: [{ id: "camera", rows: [row("camera-picture", { kind: "save", bar: true }), row("camera-clip", { kind: "save", on: true, tone: "warn" })] }] },
      expect: bare({ sections: [{ id: "camera", rows: [kept("camera-picture", { kind: "save", bar: true }), kept("camera-clip", { kind: "save", on: true, tone: "warn" })] }] }),
    },
    {
      name: "rows_left_out",
      why: "A row is left out, never mended: with no id or label, a label over the limit, a kind this doesn't know, a `copy` with no text, a swatch with no colour, an id already said, or an id that begins `card:` (which is how the picture of a tab's card is addressed, and never a row).",
      world: {
        sections: [
          {
            id: "view",
            rows: [
              { label: "No id" },
              { id: "no-label" },
              row("long", { label: "x".repeat(MENU_LIMITS.label + 1) }),
              row("just", { label: "x".repeat(MENU_LIMITS.label) }),
              row("new-kind", { kind: "slider" }),
              row("copy-nothing", { kind: "copy" }),
              row("copy-much", { kind: "copy", copy: "y".repeat(MENU_LIMITS.copy + 1) }),
              row("swatch-none", { kind: "swatch", color: "red" }),
              row("just"),
              row("an id"),
              row("card:people"),
              row("fine", { short: "z".repeat(MENU_LIMITS.label + 1), icon: "Not An Icon", tone: "loud", color: "url(x)", on: "yes", faint: 1, bar: "true" }),
            ],
          },
        ],
      },
      expect: bare({ sections: [{ id: "view", rows: [{ id: "just", label: "x".repeat(MENU_LIMITS.label), kind: "button" }, kept("fine")] }] }),
    },
    {
      name: "words_are_text",
      why: "Markup is shown as the letters sent. Anything unseen in a line (a control character, a mark that turns text round) becomes a space, and a line read is trimmed.",
      world: { title: "  <b>Free</b>\u202e sats\u0007 ", target: ["\u200bA\tdoor\n"], sections: [{ id: "room", rows: [{ id: "r", label: "<img src=x onerror=alert(1)>" }] }] },
      expect: bare({ title: "<b>Free</b> sats", target: ["A door"], sections: [{ id: "room", rows: [{ id: "r", label: "<img src=x onerror=alert(1)>", kind: "button" }] }] }),
    },
    {
      name: "text_to_copy_is_whole_or_not_at_all",
      why: "Text to copy is kept exactly as written, lines and all, and refused if anything in it is unseen.",
      world: { sections: [{ id: "room", rows: [row("two-lines", { kind: "copy", copy: "one\ntwo" }), row("hidden", { kind: "copy", copy: "npub1\u200babc" })] }] },
      expect: bare({ sections: [{ id: "room", rows: [kept("two-lines", { kind: "copy", copy: "one\ntwo" })] }] }),
    },
    {
      name: "a_card",
      why: "A card's words are text; the rows it names are that tab's own. Its `proven` mark is dropped: a world's say-so is not the client's to vouch for.",
      world: { sections: [{ id: "people", card: { title: "Ana", tag: "By name", proven: true, sub: "npub1ana…", copy: "npub1ana", text: "Keeper of clocks.", color: "#336699", now: ["Recording", 5], acts: ["mute", "elsewhere"] }, rows: [row("mute")] }, { id: "room", card: { tag: "no title" }, rows: [] }] },
      expect: bare({ sections: [{ id: "people", rows: [kept("mute")], card: { title: "Ana", tag: "By name", sub: "npub1ana…", copy: "npub1ana", text: "Keeper of clocks.", color: "#336699", now: ["Recording"], acts: ["mute"] } }, { id: "room", rows: [] }] }),
    },
    {
      name: "a_turning_card",
      why: "A card about a thing that turns as it is looked at (\"Your look\"'s preview) says `turning`: its pictures follow alone as `card:<tab>`, `MENU_TURNING_HZ` a second while its tab is the one shown. Only `true` is kept.",
      world: { sections: [{ id: "your-look", label: "Your look", card: { title: "Your look", turning: true }, rows: [] }, { id: "people", card: { title: "Ana", turning: "yes" }, rows: [] }] },
      expect: bare({ sections: [{ id: "your-look", rows: [], label: "Your look", card: { title: "Your look", turning: true } }, { id: "people", rows: [], card: { title: "Ana" } }] }),
    },
    {
      name: "a_card_from_the_clients_own_page",
      why: "The proven mark is kept only from a page of the client's own origin, which checked the name itself.",
      opts: { own: true },
      world: { sections: [{ id: "people", card: { title: "Ana", tag: "By name", proven: true }, rows: [] }] },
      expect: bare({ sections: [{ id: "people", rows: [], card: { title: "Ana", tag: "By name", proven: true } }] }),
    },
    {
      name: "state_as_it_can_be",
      why: "What isn't said is not so. With no room nobody is joined; with no headset no session runs; a rule for items this doesn't know is none; and where signing in stands is one of four words, never a world's own sentence.",
      world: { level: "loud", corner: "middle", keys: false, state: { room: { has: false, joined: true, mic: true, count: 4 }, headset: { presenting: true }, named: "yes", signIn: "Sign in at evil.example", holding: 5, items: "everything" }, loading: { fraction: 7, words: 3 }, target: [5, "about nothing"] },
      expect: bare({ keys: false, state: { ...STATE, items: "none" }, loading: { fraction: 1, words: "" } }),
    },
    {
      name: "pictures_need_a_check",
      why: "A picture is kept only by a caller that checks it (its kind and size, in a browser). Here there is none.",
      world: { sections: [{ id: "camera", rows: [row("shot", { kind: "tile", picture: "https://tracker.example/pixel.png" })] }] },
      expect: bare({ sections: [{ id: "camera", rows: [kept("shot", { kind: "tile" })] }] }),
    },
    // What is in the visitor's hand (`hand`, PRs 716 and 718): the rows that lead the client's bar, and the guard on them.
    {
      name: "what_is_in_the_hand",
      why: "What the thing in the visitor's hand does, its first and second press, goes up as `hand`: buttons, two at most, never marked for the bar, since they lead it. A third is not read.",
      world: { state: { holding: HELD }, sections: [{ id: "room", rows: [{ id: "room-join", label: "Join the room", bar: true }] }], hand: [{ id: "item-use", label: "Fire", kind: "button", tone: "primary", bar: true }, { id: "item-second", label: "Reload", icon: "turn" }, { id: "item-third", label: "Third" }] },
      expect: bare({ state: { ...STATE, holding: HELD }, sections: [{ id: "room", rows: [{ id: "room-join", label: "Join the room", kind: "button", bar: true }] }], hand: [{ id: "item-use", label: "Fire", kind: "button", tone: "primary" }, { id: "item-second", label: "Reload", kind: "button", icon: "turn" }] }),
    },
    {
      name: "the_hand_it_is_in",
      why: "`state.heldSide` is \"left\" only where the world says exactly that and something is held: the client's lines then stand on the right, clear of it. Anything else is the right.",
      world: { state: { holding: HELD, heldSide: "left" } },
      expect: bare({ state: { ...STATE, holding: HELD, heldSide: "left" } }),
    },
    {
      name: "the_hand_it_is_in_needs_something_held",
      why: "The left hand with nothing in it is the right: there is nothing on the left of the view to keep clear of.",
      world: { state: { heldSide: "left" } },
      expect: bare(),
    },
    {
      name: "the_hand_it_is_in_is_one_of_two_words",
      why: "A word for the hand but \"left\" (another case, another word) is the right.",
      world: { state: { holding: HELD, heldSide: "LEFT" } },
      expect: bare({ state: { ...STATE, holding: HELD } }),
    },
    {
      name: "what_is_in_the_hand_is_buttons_no_tab_has",
      why: "A row in `hand` with an id a tab already has, or of any kind but a button, is left out.",
      world: { state: { holding: HELD }, sections: [{ id: "room", rows: [{ id: "room-join", label: "Join the room" }] }], hand: [{ id: "room-join", label: "Join again" }, { id: "item-aim", label: "Aim", kind: "field" }] },
      expect: bare({ state: { ...STATE, holding: HELD }, sections: [{ id: "room", rows: [{ id: "room-join", label: "Join the room", kind: "button" }] }] }),
    },
    {
      name: "what_is_in_the_hand_only_while_something_is",
      why: "`hand` is taken only while the world says something is in the hand (`state.holding`): a world holding nothing never leads the client's bar.",
      world: { sections: [], hand: [{ id: "item-use", label: "Fire" }] },
      expect: bare(),
    },
    {
      name: "what_is_in_the_hand_never_passes_for_the_clients_home",
      why: "A row of `hand` stands ahead of the client's own Home on its bar, and a world writes its words: one with the icon of the client's Home or its menu's mark, or the word home in its label or its short label, is left out (`MENU_HAND_REFUSED`). A word that only begins as home is not the word.",
      world: { state: { holding: HELD }, sections: [], hand: [{ id: "item-use", label: "Fire", icon: "home" }, { id: "item-second", label: "Go home" }] },
      expect: bare({ state: { ...STATE, holding: HELD } }),
    },
    {
      name: "what_is_in_the_hand_never_has_the_menus_mark",
      why: "The icon of the menu's own mark is refused like Home's; a row whose words only begin as home is kept.",
      world: { state: { holding: HELD }, sections: [], hand: [{ id: "item-use", label: "Fire", icon: "menu" }, { id: "item-second", label: "Homing dart", short: "Homing" }] },
      expect: bare({ state: { ...STATE, holding: HELD }, hand: [{ id: "item-second", label: "Homing dart", kind: "button", short: "Homing" }] }),
    },
    // The buttons a world draws over its view (`buttons`): the boxes the client's lines keep clear of.
    {
      name: "the_buttons_it_draws",
      why: "The buttons a world draws over its own view (Fire, Reload, the touch pad) go up as boxes of whole pixels of its page, eight at most; a box with a fraction, no width, a number past the limit or not a box at all is left out by itself.",
      world: { sections: [], buttons: [{ x: 298, y: 638, width: 78, height: 78 }, { x: 244.5, y: 594, width: 54, height: 54 }, { x: 0, y: 0, width: 0, height: 10 }, { x: 0, y: 0, width: 10, height: 8193 }, "a box", { x: 244, y: 594, width: 54, height: 54 }] },
      expect: bare({ buttons: [{ x: 298, y: 638, width: 78, height: 78 }, { x: 244, y: 594, width: 54, height: 54 }] }),
    },
    {
      name: "the_buttons_eight_at_most",
      why: "Past eight boxes the rest are not read.",
      world: { sections: [], buttons: Array.from({ length: 10 }, (_, i) => ({ x: i, y: 0, width: 10, height: 10 })) },
      expect: bare({ buttons: Array.from({ length: 8 }, (_, i) => ({ x: i, y: 0, width: 10, height: 10 })) }),
    },
    // The world's own tile beside the client's mark (`tile`): its menu, or a press of its own.
    {
      name: "a_tile_of_its_own_tabs",
      why: "A world's tile names its own labelled tabs, which make its menu; a tab that is the client's own, or one it never described, is left out of the tile, and the rest of the tile stands.",
      world: { sections: [{ id: "loadout", label: "Loadout", rows: [row("rifle")] }, { id: "travel", rows: [row("x")] }], tile: { name: "The Range", icon: "trophy", tabs: ["loadout", "travel", "nowhere"] } },
      expect: bare({ sections: [{ id: "loadout", rows: [kept("rifle")], label: "Loadout" }, { id: "travel", rows: [kept("x")] }], tile: { name: "The Range", icon: "trophy", tabs: ["loadout"] } }),
    },
    {
      name: "a_tile_that_is_a_press",
      why: "A tile can be a press of the world's own, for a menu it draws itself: the client says `{ nswp: \"menu\", tile: true }`.",
      world: { sections: [], tile: { name: "Inventory", icon: "bag", press: true } },
      expect: bare({ tile: { name: "Inventory", icon: "bag", press: true } }),
    },
    {
      name: "a_tile_that_toggles_with_the_arch",
      why: "A press tile may be a toggle (`toggle: true`): drawn in the arch's own spot while the client's menu is open, and going back to the world's own interface; never beside the arch.",
      world: { sections: [], tile: { name: "COMBATRIG", icon: "star", press: true, toggle: true } },
      expect: bare({ tile: { name: "COMBATRIG", icon: "star", press: true, toggle: true } }),
    },
    {
      name: "a_toggle_needs_a_press",
      why: "Only a tile that is a press of the world's own can be a toggle: a tile of tabs stays beside the arch, and its `toggle` is not read.",
      world: { sections: [{ id: "loadout", label: "Loadout", rows: [row("rifle")] }], tile: { name: "The Range", tabs: ["loadout"], toggle: true } },
      expect: bare({ sections: [{ id: "loadout", rows: [kept("rifle")], label: "Loadout" }], tile: { name: "The Range", tabs: ["loadout"] } }),
    },
    {
      name: "a_tile_never_passes_for_the_clients_mark",
      why: "A tile stands beside the client's own way in, so none is taken with the client's names (\"BitPortal\", \"Menu\", any case), and a tile with the icon of the client's mark or its doors keeps its name without the icon.",
      world: { sections: [], tile: { name: "bitPortal", press: true } },
      expect: bare(),
    },
    {
      name: "a_tile_with_the_marks_icon",
      why: "The icon of the client's mark is left off a tile; its name stands.",
      world: { sections: [], tile: { name: "The Range", icon: "menu", press: true } },
      expect: bare({ tile: { name: "The Range", press: true } }),
    },
    {
      name: "a_tile_too_long_or_with_nothing_to_open",
      why: "A name over 24 characters, or a tile with neither tabs nor a press, is no tile; the rest of the description is as it was, as for a client that doesn't know `tile`.",
      world: { sections: [{ id: "loadout", label: "Loadout", rows: [row("rifle")] }], tile: { name: "x".repeat(25), tabs: ["loadout"] } },
      expect: bare({ sections: [{ id: "loadout", rows: [kept("rifle")], label: "Loadout" }] }),
    },
    {
      name: "a_tile_with_no_tabs_left",
      why: "A tile whose tabs are all left out opens nothing, and is no tile.",
      world: { sections: [], tile: { name: "The Range", tabs: ["travel"] } },
      expect: bare(),
    },
  ];
  for (const c of describing) expectEqual(`menu-words/describing ${c.name}`, cleanMenuWorld(c.world, c.opts), c.expect);

  // The limits on how much, where writing each case out would be thousands of lines: what is sent is said in words.
  const many = (n: number, at = "r") => Array.from({ length: n }, (_, i) => row(`${at}${i}`));
  const tabs = ["travel", "room", "people", "camera", "panels", "view", "scores", "achievements", "guests"];
  const counting = [
    { name: "rows_in_one_tab", sent: `one tab of ${MENU_LIMITS.rows + 5} rows`, world: { sections: [{ id: "room", rows: many(MENU_LIMITS.rows + 5) }] } },
    { name: "rows_in_all", sent: `nine tabs of 30 rows each (270)`, world: { sections: tabs.map((id) => ({ id, rows: many(30, id) })) } },
    { name: "tabs", sent: `eighteen tabs: the twelve a world may fill, three of the visitor's own, then three of the world's; ${MENU_LIMITS.sections} are read, so the world's second and third are past the limit`, world: { sections: [...MENU_WORLD_TABS, "bag", "you", "look", "one", "two", "three"].map((id) => ({ id, label: id, rows: [] })) } },
    { name: "too_big", sent: `two hundred rows, each with ${MENU_LIMITS.copy} characters to copy`, world: { sections: tabs.map((id) => ({ id, rows: many(30, id).map((r) => ({ ...r, kind: "copy", copy: "c".repeat(MENU_LIMITS.copy) })) })) } },
  ].map((c) => {
    const got = cleanMenuWorld(c.world);
    return { name: c.name, sent: c.sent, expect: got ? { tabs: got.sections.map((s) => s.id), rows: got.sections.map((s) => s.rows.length), bytes: menuBytes(got) } : null };
  });
  expectEqual("menu-words/counting rows_in_one_tab", counting[0]!.expect && counting[0]!.expect.rows, [MENU_LIMITS.rows]);
  expectEqual("menu-words/counting rows_in_all", counting[1]!.expect && counting[1]!.expect.rows, [30, 30, 30, 30, 30, 30, 20, 0, 0]);
  expectEqual("menu-words/counting tabs", counting[2]!.expect && counting[2]!.expect.tabs, [...MENU_WORLD_TABS, "one"]);
  expectEqual("menu-words/counting too_big", counting[3]!.expect, null);

  const down: { name: string; word: unknown; expect: unknown }[] = [
    { name: "has", word: { nswp: "menu", has: true, v: 1, settings: { text: 1.2, motion: false, pins: ["room"], filesAnywhere: true, admin: true } }, expect: { what: "has", has: true, v: 1, settings: { text: 1.2, motion: false, pins: ["room"] } } },
    { name: "has_a_newer_version", word: { nswp: "menu", has: true, v: 7, settings: {} }, expect: { what: "has", has: true, v: MENU_VERSION, settings: {} } },
    // The client's own word that the visitor was in the room with their microphone on: both or nothing.
    { name: "has_the_room_they_came_from", word: { nswp: "menu", has: true, v: 1, settings: {}, room: { joined: true, mic: true } }, expect: { what: "has", has: true, v: 1, settings: {}, room: { joined: true, mic: true } } },
    { name: "has_half_a_room", word: { nswp: "menu", has: true, v: 1, settings: {}, room: { joined: true, mic: "yes", extra: 1 } }, expect: { what: "has", has: true, v: 1, settings: {} } },
    { name: "has_no_room_without_the_microphone", word: { nswp: "menu", has: true, v: 1, settings: {}, room: { joined: true } }, expect: { what: "has", has: true, v: 1, settings: {} } },
    // How the visitor is seen, from their own client (protocol/05-looks.md, "Your look goes with you"): a look and its
    // note; plain, said on purpose; and nothing for anything unreadable, which changes nothing.
    { name: "has_a_look", word: { nswp: "menu", has: true, v: 1, settings: {}, look: WORD_LOOK, avatar: WORD_AVATAR }, expect: { what: "has", has: true, v: 1, settings: {}, look: WORD_LOOK, avatar: WORD_AVATAR } },
    { name: "has_plain", word: { nswp: "menu", has: true, v: 1, settings: {}, look: null, avatar: null }, expect: { what: "has", has: true, v: 1, settings: {}, look: null, avatar: null } },
    { name: "has_an_unreadable_look", word: { nswp: "menu", has: true, v: 1, settings: {}, look: "not a look", avatar: museumNaddr }, expect: { what: "has", has: true, v: 1, settings: {} } },
    { name: "has_no_version", word: { nswp: "menu", has: true, settings: {} }, expect: null },
    { name: "has_no_longer", word: { nswp: "menu", has: false }, expect: { what: "has", has: false } },
    { name: "settings", word: { nswp: "menu", settings: { sound: { music: 0.25 }, turn: 45 } }, expect: { what: "settings", settings: { sound: { music: 0.25 }, turn: 45 } } },
    { name: "settings_cant_turn_files_from_anywhere_on", word: { nswp: "menu", settings: { filesAnywhere: true, text: 1.1 } }, expect: { what: "settings", settings: { text: 1.1 } } },
    { name: "settings_can_turn_files_from_anywhere_off", word: { nswp: "menu", settings: { filesAnywhere: false } }, expect: { what: "settings", settings: { filesAnywhere: false } } },
    { name: "settings_can_keep_files_to_own_hosts", word: { nswp: "menu", settings: { filesOwnHosts: true } }, expect: { what: "settings", settings: { filesOwnHosts: true } } },
    { name: "settings_cant_loosen_files_to_own_hosts", word: { nswp: "menu", settings: { filesOwnHosts: false, text: 1.1 } }, expect: { what: "settings", settings: { text: 1.1 } } },
    // The visitor's own look in every world (protocol/11-the-visitors-console.md, "A world's skin"): only on travels.
    { name: "settings_can_give_the_visitors_own_look", word: { nswp: "menu", settings: { ownLook: true } }, expect: { what: "settings", settings: { ownLook: true } } },
    { name: "settings_cant_take_the_visitors_own_look", word: { nswp: "menu", settings: { ownLook: false, text: 1.1 } }, expect: { what: "settings", settings: { text: 1.1 } } },
    // "Arrive unseen", from the visitor's own client: both ways.
    { name: "settings_arrive_unseen", word: { nswp: "menu", settings: { unseen: true } }, expect: { what: "settings", settings: { unseen: true } } },
    { name: "settings_arrive_seen_again", word: { nswp: "menu", settings: { unseen: false } }, expect: { what: "settings", settings: { unseen: false } } },
    // "Words of what is sung" (protocol/18-performances.md): with the other sound settings.
    { name: "settings_words_of_what_is_sung_off", word: { nswp: "menu", settings: { sound: { words: false, hum: true } } }, expect: { what: "settings", settings: { sound: { hum: true, words: false } } } },
    { name: "press", word: { nswp: "menu", press: "room-join" }, expect: { what: "press", press: "room-join" } },
    { name: "press_with_what_was_typed", word: { nswp: "menu", press: "guests-key", field: " npub1ana\n" }, expect: { what: "press", press: "guests-key", field: " npub1ana\n" } },
    { name: "press_with_too_much_typed", word: { nswp: "menu", press: "guests-key", field: "k".repeat(MENU_LIMITS.field + 1) }, expect: null },
    { name: "press_with_something_unseen_typed", word: { nswp: "menu", press: "guests-key", field: "npub1\u200bana" }, expect: null },
    { name: "press_nothing", word: { nswp: "menu", press: "" }, expect: null },
    { name: "the_worlds_tile_pressed", word: { nswp: "menu", tile: true }, expect: { what: "tile" } },
    { name: "the_worlds_tile_said_otherwise", word: { nswp: "menu", tile: "yes" }, expect: null },
    { name: "press_with_words_for_a_file", word: { nswp: "menu", press: "panel-file", file: "a picture" }, expect: null },
    { name: "press_with_a_description_of_a_file", word: { nswp: "menu", press: "panel-file", file: { size: 70, type: "image/png", name: "dot.png" } }, expect: null },
    { name: "press_that_carries_something_to_save", word: { nswp: "menu", press: "camera-picture", save: "a picture" }, expect: null },
    { name: "open", word: { nswp: "menu", open: true }, expect: { what: "open", open: true } },
    { name: "closed", word: { nswp: "menu", open: false }, expect: { what: "open", open: false } },
    { name: "open_on_a_tab", word: { nswp: "menu", open: true, tab: "your-look" }, expect: { what: "open", open: true, tab: "your-look" } },
    { name: "open_on_a_tab_that_is_no_id", word: { nswp: "menu", open: true, tab: "your look" }, expect: { what: "open", open: true } },
    { name: "closed_names_no_tab", word: { nswp: "menu", open: false, tab: "your-look" }, expect: { what: "open", open: false } },
    { name: "go_home", word: { nswp: "menu", go: "home" }, expect: { what: "go", go: "home" } },
    { name: "go_elsewhere", word: { nswp: "menu", go: "https://elsewhere.example/" }, expect: null },
    { name: "sign_out", word: { nswp: "menu", sign: "out" }, expect: { what: "sign", sign: "out" } },
    { name: "sign_in_is_no_word", word: { nswp: "menu", sign: "in" }, expect: null },
    { name: "sign_out_carries_nothing", word: { nswp: "menu", sign: "out", as: "npub1ana" }, expect: { what: "sign", sign: "out" } },
    { name: "own_music_playing", word: { nswp: "menu", playing: true }, expect: { what: "playing", playing: true } },
    { name: "own_music_stopped", word: { nswp: "menu", playing: false }, expect: { what: "playing", playing: false } },
    { name: "own_music_carries_nothing_else", word: { nswp: "menu", playing: true, song: "Night drive", at: 31, volume: 0.4 }, expect: { what: "playing", playing: true } },
    { name: "own_music_said_wrongly", word: { nswp: "menu", playing: "Night drive" }, expect: null },
    { name: "a_word_with_making_in_it_is_a_worlds", word: { nswp: "menu", playing: true, making: "camera-picture" }, expect: null },
    { name: "covers_a_bar_and_the_marks", word: { nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } }, expect: { what: "covers", covers: { top: 48, bottom: 64, left: 0, right: 0 } } },
    { name: "covers_nothing", word: { nswp: "menu", covers: { top: 0, bottom: 0, left: 0, right: 0 } }, expect: { what: "covers", covers: { top: 0, bottom: 0, left: 0, right: 0 } } },
    { name: "covers_a_bar_at_a_side", word: { nswp: "menu", covers: { top: 0, bottom: 0, left: 72, right: 0 } }, expect: { what: "covers", covers: { top: 0, bottom: 0, left: 72, right: 0 } } },
    { name: "covers_with_the_sheet_up", word: { nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 160, y: 120, width: 780, height: 440 } } }, expect: { what: "covers", covers: { top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 160, y: 120, width: 780, height: 440 } } } },
    { name: "covers_with_a_sheet_of_no_size", word: { nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 160, y: 120, width: 0, height: 440 } } }, expect: { what: "covers", covers: { top: 48, bottom: 64, left: 0, right: 0 } } },
    { name: "covers_carries_nothing_else", word: { nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0, scale: 2, sheet: { x: 0, y: 0, width: 10, height: 10, tab: "bag" } } }, expect: { what: "covers", covers: { top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 0, y: 0, width: 10, height: 10 } } } },
    { name: "covers_at_the_limit", word: { nswp: "menu", covers: { top: MENU_LIMITS.covers, bottom: 0, left: 0, right: MENU_LIMITS.covers } }, expect: { what: "covers", covers: { top: MENU_LIMITS.covers, bottom: 0, left: 0, right: MENU_LIMITS.covers } } },
    { name: "covers_over_the_limit", word: { nswp: "menu", covers: { top: MENU_LIMITS.covers + 1, bottom: 0, left: 0, right: 0 } }, expect: null },
    { name: "covers_less_than_nothing", word: { nswp: "menu", covers: { top: 48, bottom: -1, left: 0, right: 0 } }, expect: null },
    { name: "covers_part_of_a_pixel", word: { nswp: "menu", covers: { top: 48.5, bottom: 64, left: 0, right: 0 } }, expect: null },
    { name: "covers_with_an_edge_left_out", word: { nswp: "menu", covers: { top: 48, bottom: 64 } }, expect: null },
    { name: "covers_said_in_words", word: { nswp: "menu", covers: { top: "48px", bottom: 64, left: 0, right: 0 } }, expect: null },
    { name: "covers_with_a_sheet_over_the_limit", word: { nswp: "menu", covers: { top: 0, bottom: 0, left: 0, right: 0, sheet: { x: 0, y: 0, width: MENU_LIMITS.covers + 1, height: 10 } } }, expect: null },
    { name: "covers_with_a_sheet_that_is_no_box", word: { nswp: "menu", covers: { top: 0, bottom: 0, left: 0, right: 0, sheet: true } }, expect: null },
    { name: "covers_said_wrongly", word: { nswp: "menu", covers: 64 }, expect: null },
    { name: "a_word_with_covers_in_it_is_a_clients", word: { nswp: "menu", covers: { top: 0, bottom: 0, left: 0, right: 0 }, say: "Hello" }, expect: null },
    { name: "a_word_with_show_in_it_is_a_worlds", word: { nswp: "menu", open: true, show: "figure" }, expect: null },
    // The client's answer when a world asked for the microphone (protocol/02-doors.md, "The client has the menu").
    { name: "mic_yours", word: { nswp: "menu", mic: "yours" }, expect: { what: "mic", mic: "yours" } },
    { name: "mic_again", word: { nswp: "menu", mic: "again" }, expect: { what: "mic", mic: "again" } },
    { name: "mic_no", word: { nswp: "menu", mic: "no" }, expect: { what: "mic", mic: "no" } },
    { name: "mic_carries_nothing_else", word: { nswp: "menu", mic: "again", allow: "microphone", at: "/" }, expect: { what: "mic", mic: "again" } },
    { name: "mic_wanted_is_a_worlds", word: { nswp: "menu", mic: "wanted" }, expect: null },
    { name: "mic_said_wrongly", word: { nswp: "menu", mic: true }, expect: null },
    // The fault log (protocol/02-doors.md, "The fault log"): cleared, or the client's own reports to a world that asked.
    { name: "log_clear", word: { nswp: "menu", log: "clear" }, expect: { what: "log", log: "clear" } },
    { name: "log_answered", word: { nswp: "menu", log: [{ which: "now", words: { app: "shell" }, report: { v: 2 }, sent: true }] }, expect: { what: "log", log: [{ which: "now", words: { app: "shell" }, report: { v: 2 } }] } },
    { name: "log_answered_with_nothing", word: { nswp: "menu", log: [] }, expect: { what: "log", log: [] } },
    { name: "log_with_a_report_of_no_kind", word: { nswp: "menu", log: [{ which: "yesterday", words: {}, report: {} }] }, expect: null },
    { name: "log_with_one_kind_twice", word: { nswp: "menu", log: [{ which: "now", words: {}, report: {} }, { which: "now", words: {}, report: {} }] }, expect: null },
    { name: "log_with_a_report_that_is_text", word: { nswp: "menu", log: [{ which: "now", words: {}, report: "all well" }] }, expect: null },
    { name: "log_over_the_limit", word: { nswp: "menu", log: [{ which: "now", words: {}, report: { said: "x".repeat(MENU_LIMITS.log) } }] }, expect: null },
    { name: "log_wanted_is_a_worlds", word: { nswp: "menu", log: "wanted" }, expect: null },
    { name: "another_topic", word: { nswp: "screen", holds: true, filled: false }, expect: null },
    { name: "not_a_word", word: "menu", expect: null },
    { name: "a_worlds_word", word: { nswp: "menu", settings: { turn: 90 }, say: "Hello" }, expect: null },
    // A tab the client lends the world (protocol/02-doors.md, "A tab the client lends").
    {
      name: "client_tab",
      word: {
        nswp: "menu",
        clientTab: {
          id: "agents",
          label: "Agents",
          icon: "chat",
          rows: [
            { id: "agents-s-1", label: "Fix the build, waiting on you", kind: "button", tone: "warn" },
            { id: "agents-pic", label: "A tile", kind: "tile" },
            { id: "agents-add", label: "Add a computer", kind: "field", bar: true },
          ],
          letters: { id: "agents-letters", with: "Fix the build", title: "Fix the build, on ThinkPad", lead: "", said: "", suggestion: "Run\u200b the tests", limit: 99999, lines: [{ key: "a1", mine: false, who: "Fix the build", text: "Shall I go on?", at: 100.5 }, { key: "a2", mine: true, who: "You", text: "Yes", at: 101, state: "sending" }] },
        },
      },
      expect: {
        what: "clientTab",
        tab: {
          id: "agents",
          label: "Agents",
          rows: [
            { id: "agents-s-1", label: "Fix the build, waiting on you", kind: "button", tone: "warn" },
            { id: "agents-add", label: "Add a computer", kind: "field" },
          ],
          icon: "chat",
          letters: { id: "agents-letters", with: "Fix the build", title: "Fix the build, on ThinkPad", lead: "", said: "", suggestion: "Run the tests", limit: MENU_LIMITS.letter, lines: [{ key: "a1", mine: false, who: "Fix the build", text: "Shall I go on?", at: 100 }, { key: "a2", mine: true, who: "You", text: "Yes", at: 101, state: "sending" }] },
        },
      },
    },
    { name: "client_tab_taken_back", word: { nswp: "menu", clientTab: null }, expect: { what: "clientTab", tab: null } },
    { name: "client_tab_with_no_label", word: { nswp: "menu", clientTab: { id: "agents", rows: [] } }, expect: null },
    { name: "a_client_tab_with_a_press_in_it_is_a_worlds", word: { nswp: "menu", clientTab: null, tabPress: "agents-s-1" }, expect: null },
  ];
  for (const c of down) expectEqual(`menu-words/down ${c.name}`, readMenuWordDown(c.word), c.expect);

  const up: { name: string; word: unknown; expect: unknown }[] = [
    { name: "world", word: { nswp: "menu", world: { title: "The Grove" } }, expect: { what: "world", world: bare({ title: "The Grove" }) } },
    { name: "world_that_is_no_description", word: { nswp: "menu", world: "The Grove" }, expect: null },
    { name: "key_summon", word: { nswp: "menu", key: "summon" }, expect: { what: "key", key: "summon" } },
    { name: "key_escape", word: { nswp: "menu", key: "escape" }, expect: { what: "key", key: "escape" } },
    { name: "key_digit", word: { nswp: "menu", key: "3" }, expect: { what: "key", key: "3" } },
    { name: "key_any_other", word: { nswp: "menu", key: "a" }, expect: null },
    { name: "key_zero", word: { nswp: "menu", key: "0" }, expect: null },
    { name: "key_as_a_number", word: { nswp: "menu", key: 3 }, expect: null },
    { name: "say", word: { nswp: "menu", say: "Saved\nto your bag." }, expect: { what: "say", say: "Saved to your bag." } },
    { name: "say_too_much", word: { nswp: "menu", say: "s".repeat(MENU_LIMITS.say + 1) }, expect: null },
    { name: "say_with_more", word: { nswp: "menu", say: "You are in the room", more: "Others here can see you.\nLeave is where Join was." }, expect: { what: "say", say: "You are in the room", more: "Others here can see you. Leave is where Join was." } },
    { name: "say_more_too_much", word: { nswp: "menu", say: "You are in the room", more: "m".repeat(MENU_LIMITS.sayMore + 1) }, expect: null },
    { name: "say_more_not_words", word: { nswp: "menu", say: "You are in the room", more: 3 }, expect: null },
    { name: "more_without_say", word: { nswp: "menu", more: "Others here can see you." }, expect: null },
    {
      name: "settings_reported",
      word: { nswp: "menu", settings: { turn: 90, hand: "left", sound: { voices: 0.5 }, pins: ["room", "bag"], filesAnywhere: true, pictures: true, models: true, chat: true, items: true, holding: { item: "37303:" + "ab".repeat(32) + ":lantern" }, full: true } },
      expect: { what: "settings", settings: { turn: 90, hand: "left", sound: { voices: 0.5 }, pins: ["room", "bag"] } },
    },
    { name: "picture_with_no_check", word: { nswp: "menu", picture: "a bitmap", id: "shot" }, expect: null },
    { name: "save_with_words_for_a_picture", word: { nswp: "menu", save: "a picture", id: "camera-picture" }, expect: null },
    { name: "save_with_a_description_of_a_picture", word: { nswp: "menu", save: { size: 2561, type: "image/jpeg" }, id: "camera-picture" }, expect: null },
    { name: "save_that_carries_a_file_down", word: { nswp: "menu", save: "a picture", id: "camera-picture", file: "a picture" }, expect: null },
    { name: "a_world_that_says_playing", word: { nswp: "menu", playing: true }, expect: null },
    { name: "a_world_that_says_playing_beside_its_own_words", word: { nswp: "menu", say: "Hello", playing: true }, expect: null },
    { name: "making_what_was_pressed_for", word: { nswp: "menu", making: "camera-picture" }, expect: { what: "making", id: "camera-picture" } },
    { name: "making_for_no_row", word: { nswp: "menu", making: "" }, expect: null },
    { name: "making_with_a_row_that_is_no_id", word: { nswp: "menu", making: "a row" }, expect: null },
    { name: "a_key_with_covers_in_it_is_a_clients", word: { nswp: "menu", key: "summon", covers: { top: 0, bottom: 0, left: 0, right: 0 } }, expect: null },
    { name: "show_a_tab", word: { nswp: "menu", show: "figure" }, expect: { what: "show", show: "figure" } },
    { name: "show_a_tab_of_the_worlds_own", word: { nswp: "menu", show: "shop" }, expect: { what: "show", show: "shop" } },
    { name: "show_a_tab_no_client_has", word: { nswp: "menu", show: "no-such-tab" }, expect: { what: "show", show: "no-such-tab" } },
    { name: "show_with_no_tab_named", word: { nswp: "menu", show: "" }, expect: { what: "show" } },
    { name: "show_that_is_no_id", word: { nswp: "menu", show: "your look" }, expect: { what: "show" } },
    { name: "show_that_is_not_words", word: { nswp: "menu", show: true }, expect: { what: "show" } },
    { name: "show_with_something_unseen_in_it", word: { nswp: "menu", show: "fig\u200bure" }, expect: { what: "show" } },
    { name: "a_show_with_open_in_it_is_a_clients", word: { nswp: "menu", show: "figure", open: true }, expect: null },
    { name: "a_picture_with_a_tab_in_it_is_a_clients", word: { nswp: "menu", picture: "a picture", id: "card:your-look", tab: "your-look" }, expect: null },
    { name: "show_carries_nothing_but_the_id", word: { nswp: "menu", show: "figure", row: "big", again: 5, hold: true }, expect: { what: "show", show: "figure" } },
    { name: "show_is_not_the_summons", word: { nswp: "menu", key: "summon", show: "figure" }, expect: { what: "key", key: "summon" } },
    // The visitor pressed the world's microphone row, and the frame may not have it: the world asks its client.
    { name: "mic_wanted", word: { nswp: "menu", mic: "wanted" }, expect: { what: "mic", mic: "wanted" } },
    { name: "mic_wanted_carries_nothing_else", word: { nswp: "menu", mic: "wanted", pressed: true, at: 12 }, expect: { what: "mic", mic: "wanted" } },
    { name: "mic_answers_are_a_clients", word: { nswp: "menu", mic: "yours" }, expect: null },
    // In a headset, where the world draws the menu: the visitor pressed Read, or Clear.
    { name: "log_wanted", word: { nswp: "menu", log: "wanted" }, expect: { what: "log", log: "wanted" } },
    { name: "log_clear", word: { nswp: "menu", log: "clear" }, expect: { what: "log", log: "clear" } },
    { name: "log_reports_are_a_clients", word: { nswp: "menu", log: [{ which: "now", words: {}, report: {} }] }, expect: null },
    { name: "settings_fault_log", word: { nswp: "menu", settings: { faultLog: false } }, expect: { what: "settings", settings: { faultLog: false } } },
    { name: "a_clients_word", word: { nswp: "menu", has: true, v: 1, settings: {} }, expect: null },
    // A press on a tab the client lent, and a message sent in its conversation: by id, typed carried whole or not at all.
    { name: "tab_press", word: { nswp: "menu", tabPress: "agents-s-1" }, expect: { what: "tabPress", id: "agents-s-1" } },
    { name: "tab_press_typed", word: { nswp: "menu", tabPress: "agents-letters", typed: "Yes.\nThen the tests." }, expect: { what: "tabPress", id: "agents-letters", typed: "Yes.\nThen the tests." } },
    { name: "tab_press_typed_with_something_unseen", word: { nswp: "menu", tabPress: "agents-letters", typed: "Yes\u202e" }, expect: null },
    { name: "tab_press_typed_too_much", word: { nswp: "menu", tabPress: "agents-letters", typed: "x".repeat(MENU_LIMITS.letter + 1) }, expect: null },
    { name: "tab_press_that_is_no_id", word: { nswp: "menu", tabPress: "agents s 1" }, expect: null },
    { name: "a_tab_press_with_a_lent_tab_in_it_is_a_clients", word: { nswp: "menu", tabPress: "agents-s-1", clientTab: null }, expect: null },
  ];
  for (const c of up) expectEqual(`menu-words/up ${c.name}`, readMenuWordUp(c.word), c.expect);

  const here = [
    { name: "speaks_them", here: { nswp: "here", at: "/", menu: 1 }, expect: 1 },
    { name: "speaks_a_newer_version", here: { nswp: "here", at: "/", menu: 4 }, expect: MENU_VERSION },
    { name: "says_nothing_of_it", here: { nswp: "here", at: "/" }, expect: 0 },
    { name: "says_it_wrongly", here: { nswp: "here", at: "/", menu: "1" }, expect: 0 },
  ];
  for (const c of here) expectEqual(`menu-words/here ${c.name}`, menuVersionOf(c.here), c.expect);
  expectEqual("menu-words/nothing above a world turns files from anywhere on", [cleanMenuSettings({ filesAnywhere: true }), cleanMenuSettings({ filesAnywhere: "yes" }), cleanMenuSettings({ filesAnywhere: false })], [{}, {}, { filesAnywhere: false }]);
  expectEqual("menu-words/reported nothing private", reportedSettings({ filesAnywhere: false, pictures: false, models: false, chat: false, items: false, holding: "", full: true, intense: true }), { intense: true });

  files["menu-words.json"] = {
    description:
      "The client has the menu (protocol/02-doors.md, \"The client has the menu\"): the words between a world in a frame and the page above it that draws the visitor's console. `describing`: what a client keeps of each `world` a framed page sends as `{ nswp: \"menu\", world }` (`opts.own`: the page is of the client's own origin; `opts.also`: visitor's tabs this client still takes from a world), or null. `counting`: the limits on how much, with what was sent said in words and what was kept as counts. `down`: what a world makes of each word from the page above. `up`: what a client makes of each word from the page in its frame. `here`: the version spoken with a world, from its `here`: the lower of the two, or 0. The rules: a client's settings are cleaned as a link's are, so `filesAnywhere: true` is dropped from them (that switch is turned on only by the visitor's own press on the world's own row) and `false` is taken; one word says one thing, and a word with anything in it that only the other side says is not read; a client may tell a world to sign the visitor out (`sign: \"out\"`), which carries nothing and can only take away, and there is no word for signing in; `state.signIn` is one of `signIn`, a fact the client words its own row from; nothing is run and every word is text; what is unknown, over a limit or not the world's to say is left out, never cut to fit or mended; in a tab both fill (`tabs.world` has them all; Sound, Help and Moving among them) a client draws its own rows first and the world's below, under the world's name; a line has anything unseen made a space and its ends trimmed; text to copy and text typed are carried whole or not at all; characters are counted as code points, and bytes as the UTF-8 of the JSON without pictures. `hand` is what the thing in the visitor's hand does (its first and second press), as buttons that are rows of no tab, two at most: taken only while `state.holding` is set, and never with an icon or a word of the client's own keys (`MENU_HAND_REFUSED`). `cardPicture` is what comes before a tab's id where a picture is for the card at that tab's head, and no row's id may begin with it. A card that says `turning` has its pictures sent `turningHz` times a second, and only while the client's `{ open: true, tab }` names its tab; a `tab` is said only with the menu up. No picture is in these examples: JSON has none, and a reader with no check for them keeps none. A press may carry a file the visitor chose (`file`), and a world may hand a picture or a clip up to be saved (`save`); a file is not something this page can hold, so only what is refused for not being one is here, and the rest is in the core's tests.",
    version: MENU_VERSION,
    limits: MENU_LIMITS,
    waits: { MENU_WAIT_MS, LEAVE_MS, MENU_SAVE_MS, MENU_MAKING_MS, MENU_SHOW_KEEP_MS },
    fileKinds: MENU_FILE_KINDS,
    saveTypes: MENU_SAVE_TYPES,
    tabs: { visitor: MENU_VISITOR_TABS, world: MENU_WORLD_TABS },
    keys: MENU_KEYS,
    cardPicture: MENU_CARD_PICTURE,
    turningHz: MENU_TURNING_HZ,
    signIn: MENU_SIGN_IN,
    reported: MENU_REPORTED,
    describing,
    counting,
    down,
    up,
    here,
  };
}

// ---- A visitor's size (docs/plans/docent-figure.md, phase 2): the room word `size`, and the setting that is never on a link.
{
  const said = [
    { name: "standing", size: { eye: 1.6234, reach: 0.5871, sitting: false }, word: "size:1.62,0.59,0" },
    { name: "seated", size: { eye: 1.7, reach: 0.6, sitting: true }, word: "size:1.70,0.60,1" },
    { name: "none", size: null, word: "size:" },
    { name: "outside_what_any_body_is", size: { eye: 3.1, reach: 0.6, sitting: false }, word: "size:" },
  ];
  for (const c of said) expectEqual(`sizes/build ${c.name}`, buildSize(c.size), c.word);
  const read = [
    { name: "standing", word: "size:1.62,0.59,0", expect: { eye: 1.62, reach: 0.59, sitting: false } },
    { name: "none", word: "size:", expect: "" },
    { name: "not_to_the_centimetre", word: "size:1.6,0.59,0", expect: null },
    { name: "seated_is_0_or_1", word: "size:1.62,0.59,2", expect: null },
    { name: "an_eye_no_body_has", word: "size:9.99,0.59,0", expect: null },
    { name: "a_reach_no_body_has", word: "size:1.62,0.05,0", expect: null },
    { name: "a_fourth_number", word: "size:1.62,0.59,0,4", expect: null },
  ];
  for (const c of read) expectEqual(`sizes/read ${c.name}`, parseSize(c.word), c.expect);
  // Never on a link, and never taken from one.
  const body = { eye: 1.72, reach: 0.61, sitting: false };
  const link = encodeTravel({ text: 1.2, size: body, ownSize: false });
  const forged = Buffer.from(JSON.stringify({ size: body })).toString("base64url");
  const links = [
    { name: "a_link_leaves_it_off", settings: { text: 1.2, size: body, ownSize: false }, link, expect: { text: 1.2, ownSize: false } },
    { name: "a_link_that_says_one_is_not_taken", link: forged, expect: {} },
  ];
  for (const c of links) expectEqual(`sizes/link ${c.name}`, decodeTravel(c.link), c.expect);
  const reported = [
    { name: "a_world_reports_a_size_read_in_a_headset", settings: { size: body, text: 1.1 }, expect: { text: 1.1, size: body } },
    { name: "and_drawn_at_my_own_size_only_as_off", settings: { ownSize: true }, expect: {} },
    { name: "off", settings: { ownSize: false }, expect: { ownSize: false } },
  ];
  for (const c of reported) expectEqual(`sizes/reported ${c.name}`, reportedSettings(c.settings), c.expect);
  files["sizes.json"] = {
    description:
      "A visitor's size (docs/plans/docent-figure.md, phase 2): their standing eye height and reach in metres, and whether they are seated, read by their headset and said to a room as `size:<eye>,<reach>,<0|1>` to the centimetre; `size:` alone is none. `limits`: what any body may be, whatever draws it: a size outside them is not read; each figure fits itself within what it can draw. `said`: a size as it is said. `read`: a word as a receiver reads it: the size, \"\" for none, or null for anything else. As a setting (`size`) it is never on a link and never taken from one: only the visitor's own client says it to the next world, in its first word (`links`). A world may report it to its client, and \"Drawn at my own size\" (`ownSize`) only as off (`reported`).",
    limits: SIZE_LIMITS,
    said,
    read,
    links,
    reported,
  };
}

// ---- How closed a visitor's hands are (docs/plans/docent-figure.md, phase 2, slice 3): the room word `hands`.
{
  const said = [
    { name: "the_right_grip_squeezed", hands: { left: { trigger: 0, squeeze: 0 }, right: { trigger: 0, squeeze: 0.9 } }, word: "hands:0009" },
    { name: "to_the_tenth", hands: { left: { trigger: 0.34, squeeze: 0.06 }, right: { trigger: 0.55, squeeze: 0.14 } }, word: "hands:3161" },
    { name: "fully_closed_is_said_as_9", hands: { left: { trigger: 1, squeeze: 1 }, right: { trigger: 0.96, squeeze: 0.94 } }, word: "hands:9999" },
    { name: "none_is_open", hands: null, word: "hands:0000" },
    { name: "nothing_below_open", hands: { left: { trigger: -1, squeeze: 0 }, right: { trigger: 0, squeeze: 0 } }, word: "hands:0000" },
  ];
  for (const c of said) expectEqual(`hands/build ${c.name}`, buildHands(c.hands), c.word);
  const read = [
    { name: "the_right_grip_squeezed", word: "hands:0009", expect: { left: { trigger: 0, squeeze: 0 }, right: { trigger: 0, squeeze: 0.9 } } },
    { name: "a_pinch_and_a_point", word: "hands:3161", expect: { left: { trigger: 0.3, squeeze: 0.1 }, right: { trigger: 0.6, squeeze: 0.1 } } },
    { name: "three_digits", word: "hands:009", expect: null },
    { name: "a_tenth_past_nine", word: "hands:00910", expect: null },
    { name: "not_a_digit", word: "hands:00a0", expect: null },
    { name: "empty", word: "hands:", expect: null },
  ];
  for (const c of read) expectEqual(`hands/read ${c.name}`, parseHands(c.word), c.expect);
  files["hands.json"] = {
    description:
      "How closed a visitor's hands are (docs/plans/docent-figure.md, phase 2, slice 3), said to a room as `hands:<lt><ls><rt><rs>`: four digits in tenths, the left trigger, the left squeeze, the right trigger and the right squeeze, 0 open to 9 fully closed (anything from 0.95 up is said as 9). From a controller, its trigger and squeeze buttons; from a tracked hand, the trigger is the pinch and the squeeze how far its other three fingers are curled. None tracked is `hands:0000`. `said`: hands as they are said. `read`: a word as a receiver reads it, or null for anything else.",
    said,
    read,
  };
}

// ---- The VR way's Allow (protocol/10-identity.md, "The VR way"; BitLogin's VS2): a `confirm` with `what: "allow"`, as read.
{
  const C = "0f".repeat(12);
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const ada = { n: 1, name: "Ada", short: "npub1ada…" };
  const base = { confirm: C, what: "allow", site: "https://museum.example", accounts: [ada] };
  const confirms: { name: string; description: string; confirm: Record<string, unknown>; read: unknown }[] = [
    {
      name: "an_allow",
      description: "A site, its name, how long, the line on where paying is allowed, two accounts with the second chosen, and lines in BitLogin's order with the sensitive one moved last.",
      confirm: { ...base, siteName: "The Museum", lasts: 2592000, more: "Paying is allowed on BitLogin's own page.", lines: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Private", words: "Read your private messages", sensitive: true }, { group: "Read", words: "Read your follows", sensitive: false }], accounts: [{ ...ada, color: "#AABBCC" }, { n: 2, name: "Ada at work", short: "npub1wrk…" }], chosen: 2 },
      read: { confirm: C, what: "allow", lasts: 2592000, site: "https://museum.example", siteName: "The Museum", more: "Paying is allowed on BitLogin's own page.", allows: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Read", words: "Read your follows", sensitive: false }, { group: "Private", words: "Read your private messages", sensitive: true }], accounts: [{ ...ada, color: "#aabbcc" }, { n: 2, name: "Ada at work", short: "npub1wrk…" }], chosen: 2 },
    },
    { name: "a_picture_sent_whole", description: "A PNG or JPEG sent whole as a data: address, within its bytes, is kept.", confirm: { ...base, accounts: [{ ...ada, picture: png }] }, read: { confirm: C, what: "allow", site: "https://museum.example", allows: [], accounts: [{ ...ada, picture: png }], chosen: 1 } },
    { name: "a_picture_by_address", description: "A picture by address is dropped: the kit fetches nothing. The account's colour is drawn instead, or the kit's own.", confirm: { ...base, accounts: [{ ...ada, picture: "https://museum.example/ada.png" }] }, read: { confirm: C, what: "allow", site: "https://museum.example", allows: [], accounts: [ada], chosen: 1 } },
    { name: "a_picture_of_another_kind", description: "Only PNG and JPEG are kept: an SVG is dropped.", confirm: { ...base, accounts: [{ ...ada, picture: "data:image/svg+xml;base64,PHN2Zz4=" }] }, read: { confirm: C, what: "allow", site: "https://museum.example", allows: [], accounts: [ada], chosen: 1 } },
    { name: "a_picture_too_large", description: `More than ${VR_CONFIRM.pictureBytes} bytes is dropped.`, confirm: { ...base, accounts: [{ ...ada, picture: `data:image/png;base64,${"A".repeat(Math.ceil((VR_CONFIRM.pictureBytes + 3) / 3) * 4)}` }] }, read: { confirm: C, what: "allow", site: "https://museum.example", allows: [], accounts: [ada], chosen: 1 } },
    { name: "accounts_by_number_each_once", description: "An account is its number, each once; one without a number, or with a number already given, is left off. A chosen number not offered is the first.", confirm: { ...base, accounts: [ada, { n: 1, name: "again" }, { n: -1, name: "bad" }, { name: "none" }], chosen: 7 }, read: { confirm: C, what: "allow", site: "https://museum.example", allows: [], accounts: [ada], chosen: 1 } },
    { name: "no_site", description: "An Allow without a site is nothing to draw.", confirm: { confirm: C, what: "allow", accounts: [ada] }, read: null },
    { name: "no_account", description: "An Allow without an account to allow as is nothing to draw.", confirm: { ...base, accounts: [] }, read: null },
  ];
  for (const c of confirms) expectEqual(`vr-way/${c.name}`, readVrConfirm(c.confirm), c.read);
  files["vr-way.json"] = {
    description:
      "BitLogin's Allow drawn by a world, the VR way (protocol/10-identity.md, \"The VR way\"): a `confirm` with `what: \"allow\"`, as a world reads it before drawing it (`read`; null where there is nothing to draw). Its `lines` are read as `allows`: `{ group, words, sensitive }`, BitLogin's order with the sensitive ones last; a heading is drawn wherever `group` changes, and a sensitive line is marked. An account is offered by its number `n`, and the press is `confirmed` with `yes`, `answer` (`\"allow\"` or `\"no\"`) and that `account`, no sooner than `guardMs` after the question was shown and not after `withinMs`; running out is Not now, and nothing is granted. A picture is only ever a PNG or JPEG sent whole, within `pictureBytes`, and drawn only within `picturePx` on a side; the kit fetches nothing.",
    guardMs: VR_CONFIRM.guardMs,
    withinMs: VR_CONFIRM.withinMs,
    pictureBytes: VR_CONFIRM.pictureBytes,
    picturePx: VR_CONFIRM.picturePx,
    confirms,
  };
}

// ---- A world's skin for the visitor's console (protocol/11-the-visitors-console.md, "A world's skin"): `ui` as the kit
// and a client take it, what a builder's check says of it, the HUD drawn while a world means no action, and a piece's look.
{
  const plain = { hud: "full", skin: {}, mark: { corner: "top-right", dim: 1 } };
  const cases: { name: string; description: string; ui: unknown; cleaned: unknown; errors: number; warnings: number }[] = [
    { name: "nothing_said", description: "No `ui`: the client's HUD as it always was.", ui: undefined, cleaned: plain, errors: 0, warnings: 0 },
    { name: "not_an_object", description: "Anything but an object is nothing said, and a fault to the check.", ui: "square", cleaned: plain, errors: 1, warnings: 0 },
    {
      name: "restyled_whole",
      description: "A restyled HUD: colours, square corners, the mono type, bold icons, the bar on top, a little larger, one piece of its own, and the mark faint in its corner.",
      ui: { hud: "restyled", skin: { accent: "#7CF0C8", ink: "#e8fff6", glass: "#04130f", warn: "#ff7566", corners: "square", type: "mono", icons: "bold", bar: "top", size: 1.1, pieces: { bar: { corners: "round" }, meters: { accent: "#ff5a36" } } }, mark: { corner: "bottom-left", dim: 0.6 } },
      cleaned: { hud: "restyled", skin: { accent: "#7cf0c8", ink: "#e8fff6", glass: "#04130f", warn: "#ff7566", corners: "square", type: "mono", icons: "bold", size: 1.1, bar: "top", pieces: { bar: { corners: "round" }, meters: { accent: "#ff5a36" } } }, mark: { corner: "bottom-left", dim: 0.6 } },
      errors: 0,
      warnings: 0,
    },
    { name: "own_hud", description: "A world that draws its own HUD: the client draws only the mark (while it means an action).", ui: { hud: "own", mark: { corner: "top-left" } }, cleaned: { hud: "own", skin: {}, mark: { corner: "top-left", dim: 1 } }, errors: 0, warnings: 0 },
    { name: "unknown_hud", description: "An unknown level is the full HUD.", ui: { hud: "quiet" }, cleaned: plain, errors: 1, warnings: 0 },
    {
      name: "each_field_by_itself",
      description: "A wrong field is left out by itself and costs none of the rest: a colour not six-digit hex, an unknown type (no font files), corners, icons and bar not of the list, an unknown field.",
      ui: { hud: "restyled", skin: { accent: "red", ink: "#fff", glass: "#000000", type: "Comic Sans", corners: "rounded", icons: "emoji", bar: "left", font: "https://fonts.example/x.woff2" } },
      cleaned: { hud: "restyled", skin: { glass: "#000000" }, mark: { corner: "top-right", dim: 1 } },
      errors: 7,
      warnings: 0,
    },
    { name: "bounds_held", description: `A size is held to ${UI_SKIN.size.least} to ${UI_SKIN.size.most}, and the mark's dim to ${UI_SKIN.dim.least} to ${UI_SKIN.dim.most}: faint, never gone.`, ui: { skin: { size: 3 }, mark: { dim: 0 } }, cleaned: { hud: "full", skin: { size: UI_SKIN.size.most }, mark: { corner: "top-right", dim: UI_SKIN.dim.least } }, errors: 2, warnings: 0 },
    { name: "unknown_piece", description: "Only the client's pieces may be styled one by one; a piece that says nothing right is left out.", ui: { skin: { pieces: { sky: { accent: "#ffffff" }, panels: { size: "big" }, prompts: { type: "serif" } } } }, cleaned: { hud: "full", skin: { pieces: { prompts: { type: "serif" } } }, mark: { corner: "top-right", dim: 1 } }, errors: 2, warnings: 0 },
    { name: "faint_colours", description: `Colours too faint on the glass are drawn, moved toward white or black: ink at least ${UI_SKIN.contrast.ink} to 1, the accent and warning ${UI_SKIN.contrast.accent} to 1. The check says so.`, ui: { skin: { ink: "#222222", accent: "#101010", glass: "#000000" } }, cleaned: { hud: "full", skin: { accent: "#101010", ink: "#222222", glass: "#000000" }, mark: { corner: "top-right", dim: 1 } }, errors: 0, warnings: 2 },
  ];
  for (const c of cases) {
    expectEqual(`ui-skin/${c.name}`, cleanUi(c.ui), c.cleaned);
    const p = uiProblems(c.ui);
    expectEqual(`ui-skin/${c.name}/problems`, [p.errors.length, p.warnings.length], [c.errors, c.warnings]);
  }
  const hudNow = [
    { name: "own_with_actions", hud: "own", actions: 2, now: "own" },
    { name: "own_with_none", description: "A world whose HUD is its own but means no action keeps the client's bar, in its skin.", hud: "own", actions: 0, now: "restyled" },
    { name: "full_with_none", hud: "full", actions: 0, now: "full" },
    { name: "restyled_with_none", hud: "restyled", actions: 0, now: "restyled" },
  ];
  for (const h of hudNow) expectEqual(`ui-skin/hud-now/${h.name}`, uiHudNow({ hud: h.hud as "own" }, h.actions), h.now);
  const skinned = cleanUi({ hud: "restyled", skin: { accent: "#7cf0c8", corners: "square", type: "mono", bar: "top", pieces: { meters: { accent: "#ff5a36", corners: "round" } } } });
  const looks = [
    { name: "a_piece_over_the_skin", ui: skinned, piece: "meters", look: { accent: "#ff5a36", corners: "round", type: "mono" } },
    { name: "a_piece_of_no_its_own", ui: skinned, piece: "console", look: { accent: "#7cf0c8", corners: "square", type: "mono" } },
    { name: "full_takes_colours_only", ui: { ...skinned, hud: "full" }, piece: "meters", look: { accent: "#ff5a36" } },
  ];
  for (const l of looks) expectEqual(`ui-skin/look/${l.name}`, uiLookOf(l.ui as ReturnType<typeof cleanUi>, l.piece as "bar"), l.look);
  files["ui-skin.json"] = {
    description:
      "A world's skin for the visitor's console (protocol/11-the-visitors-console.md, \"A world's skin\"). `cases`: a world's `ui` (from its world.json, its page, or the `ui` of its look word to a client above it) as it is `cleaned`, each field kept by itself where right and left out or held to its bounds where not; `errors` and `warnings` are how many a builder's check says. `hudNow`: the HUD drawn, given how many actions the world means now (`controls.means`): a HUD of its own with none keeps the client's bar, restyled. `looks`: one piece's look, the skin's fields with the piece's over them; at the full level, colours only. `typeStacks`: the system font stack each type is drawn in (nothing is fetched).",
    bounds: { size: UI_SKIN.size, dim: UI_SKIN.dim, contrast: UI_SKIN.contrast },
    huds: UI_SKIN.huds,
    pieces: UI_SKIN.pieces,
    typeStacks: UI_TYPE_STACKS,
    cases,
    hudNow,
    looks: looks.map(({ ui, ...l }) => ({ ...l, ui })),
  };
}

// Every expectation above is checked here, last, so that none can be added below a check and never be looked at.
// (Until 2026-11-23 the only check stood partway up this file: everything after it could disagree and still be written.)
// ---- Performances (protocol/18-performances.md, NSWP-18): what a performance file must be read as.
{
  // A line of Thomas Ken's Doxology (1674, in the public domain) on made-up notes: one soprano, and an organ's chords.
  const syl = (text: string, vowel: string, start: number, end: number, more: Record<string, unknown> = {}) => ({ text, vowel, start, end, wordEnd: true, phraseEnd: false, ...more });
  const soprano = { id: "S1", seed: 1101, notes: [[0.5, 0.9, 67], [1.5, 0.9, 69], [2.5, 1.8, 71]], syllables: [syl("Praise", "e", 0.5, 1.4, { stress: 1 }), syl("God", "a", 1.5, 2.4, { stress: 1 }), syl("flow", "o", 2.5, 4.3, { phraseEnd: true })] };
  const organ = { id: "organ", notes: [[0, 2, 43], [0, 2, 55], [0, 2, 62], [2, 2.5, 48], [2, 2.5, 55]], syllables: [] as unknown[] };
  const good = {
    format: PERFORMANCE_FORMAT,
    work: { id: "doxology-line", title: "Doxology", composer: "", credits: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] },
    seconds: 5,
    timeline: { beatsPerBar: 4, barStarts: [0, 3.6], tempo: [[0, 0, 0.9]] },
    parts: [
      { id: "S", label: "Soprano", kind: "singer", sound: "soprano", performers: [soprano], dynamics: [[0, 0.8], [2.5, 1]] },
      { id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [organ] },
    ],
  };
  const withPart = (i: number, over: Record<string, unknown>) => ({ ...good, parts: good.parts.map((p, j) => (j === i ? { ...p, ...over } : p)) });
  const withSoprano = (over: Record<string, unknown>) => withPart(0, { performers: [{ ...soprano, ...over }] });
  const cases: { name: string; description: string; performance: unknown; errors: string[]; warnings: string[] }[] = [
    { name: "a_singer_and_an_organ", description: "One soprano singing three syllables, and an organ holding chords (an instrument's notes may sound together).", performance: good, errors: [], warnings: [] },
    { name: "the_first_name", description: `The agents' playground's first files say "${PERFORMANCE_FORMAT_FIRST}": read as this format, with a warning to rename it.`, performance: { ...good, format: PERFORMANCE_FORMAT_FIRST }, errors: [], warnings: ["format_first_name"] },
    { name: "a_field_this_version_does_not_know", description: "Read as it is, with a warning: a later version may add fields.", performance: { ...good, conductor: "Ken" }, errors: [], warnings: ["field_unknown"] },
    { name: "dynamics_out_of_range", description: "A level past 1 is dropped, with a warning; the rest of the curve is read.", performance: withPart(0, { dynamics: [[0, 0.8], [1, 1.4], [2.5, 1]] }), errors: [], warnings: ["dynamics_invalid"] },
    { name: "a_stress_that_is_not_one", description: "A stress that isn't 0, 1 or 2 is read as none, with a warning.", performance: withSoprano({ syllables: [syl("Praise", "e", 0.5, 1.4, { stress: 5 }), soprano.syllables[1], soprano.syllables[2]] }), errors: [], warnings: ["stress_invalid"] },
    { name: "not_an_object", description: "A performance is a JSON object.", performance: [good], errors: ["performance_not_object"], warnings: [] },
    { name: "another_format", description: "Not this format.", performance: { ...good, format: "midi" }, errors: ["format_unknown"], warnings: [] },
    { name: "longer_than_four_hours", description: "Its length is more than 0 seconds and at most four hours.", performance: { ...good, seconds: 4 * 3600 + 1 }, errors: ["seconds_invalid"], warnings: [] },
    { name: "no_tempo", description: "A timeline with no tempo has no beats to move by.", performance: { ...good, timeline: { beatsPerBar: 4, barStarts: [0], tempo: [] } }, errors: ["timeline_invalid"], warnings: [] },
    { name: "an_unmetered_timeline", description: "No fixed bar length (plainchant's, \"M:none\"): beatsPerBar null, and each bar's own beats, one to each start.", performance: { ...good, timeline: { beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 0.5], tempo: [[0, 0, 0.9]] } }, errors: [], warnings: [] },
    { name: "a_metered_timeline_with_a_short_first_bar", description: "A metered work whose first bar is a single beat's pickup: beatsPerBar, and each bar's own beats.", performance: { ...good, timeline: { beatsPerBar: 4, barStarts: [0, 0.9], barBeats: [1, 4], tempo: [[0, 0, 0.9]] } }, errors: [], warnings: [] },
    { name: "unmetered_with_no_bar_beats", description: "With no beats to a bar, each bar's beats must be given.", performance: { ...good, timeline: { beatsPerBar: null, barStarts: [0, 1.8], tempo: [[0, 0, 0.9]] } }, errors: ["timeline_invalid"], warnings: [] },
    { name: "bar_beats_not_one_to_each_bar", description: "Each bar's beats, one to each bar's start.", performance: { ...good, timeline: { beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3], tempo: [[0, 0, 0.9]] } }, errors: ["timeline_invalid"], warnings: [] },
    { name: "a_bar_of_no_beats", description: "Each bar has more than 0 beats.", performance: { ...good, timeline: { beatsPerBar: null, barStarts: [0, 1.8], barBeats: [2, 0], tempo: [[0, 0, 0.9]] } }, errors: ["timeline_invalid"], warnings: [] },
    { name: "no_parts", description: "Nobody to perform it.", performance: { ...good, parts: [] }, errors: ["parts_missing"], warnings: [] },
    { name: "a_part_of_no_kind", description: "A part is a singer's or an instrument's.", performance: withPart(0, { kind: "dancer" }), errors: ["part_kind_invalid"], warnings: [] },
    { name: "a_performer_twice", description: "Each performer's id is its own in the work.", performance: withPart(1, { performers: [{ ...organ, id: "S1" }] }), errors: ["performer_id_duplicate"], warnings: [] },
    { name: "a_singer_singing_two_notes_at_once", description: "A singer's notes come one after another; only an instrument's may sound together.", performance: withSoprano({ notes: [[0.5, 0.9, 67], [1.0, 0.9, 69], [2.5, 1.8, 71]] }), errors: ["note_invalid"], warnings: [] },
    { name: "a_pitch_past_the_keyboard", description: "A pitch is MIDI, 0 to 127.", performance: withSoprano({ notes: [[0.5, 0.9, 67], [1.5, 0.9, 128], [2.5, 1.8, 71]] }), errors: ["note_invalid"], warnings: [] },
    { name: "an_instrument_with_words", description: "An instrument sings no words.", performance: withPart(1, { performers: [{ ...organ, syllables: [syl("Praise", "e", 0, 1)] }] }), errors: ["instrument_syllables"], warnings: [] },
    { name: "a_singer_resting_the_whole_work", description: "A second soprano who sings nothing in this work, and says so: \"rests\": true, no notes and no words. Read as resting, and nothing missing.", performance: withPart(0, { performers: [soprano, { id: "S2", rests: true, notes: [], syllables: [] }] }), errors: [], warnings: [] },
    { name: "resting_with_notes", description: "A performer that rests the whole work has no notes.", performance: withSoprano({ rests: true }), errors: ["rests_with_notes"], warnings: [] },
    { name: "rests_said_another_way", description: "Resting the whole work is said as true: anything else is read as not resting, with a warning.", performance: withPart(0, { performers: [soprano, { id: "S2", rests: "yes", notes: [], syllables: [] }] }), errors: [], warnings: ["rests_invalid"] },
    { name: "a_syllable_out_of_time", description: "A syllable ends after it starts, and each starts after the last.", performance: withSoprano({ syllables: [soprano.syllables[1], soprano.syllables[0], soprano.syllables[2]] }), errors: ["syllable_invalid"], warnings: [] },
  ];
  const vectors = cases.map((v) => {
    const r = parsePerformance(v.performance);
    const got = { valid: r.ok, errors: r.ok ? [] : codes(r.errors), warnings: codes(r.warnings) };
    expectEqual(`performances/${v.name}`, got, { valid: v.errors.length === 0, errors: [...v.errors].sort(), warnings: [...v.warnings].sort() });
    return { name: v.name, description: v.description, performance: v.performance, expect: { ...got, ...(r.ok ? { read: r.value } : {}) } };
  });
  // What is read is what was given, but for a point dropped: the curve without its 1.4.
  const dropped = parsePerformance(cases.find((v) => v.name === "dynamics_out_of_range")!.performance);
  expectEqual("performances/the dropped point", dropped.ok ? dropped.value.parts[0]!.dynamics : null, [[0, 0.8], [2.5, 1]]);
  files["performances.json"] = {
    description:
      "Performances (protocol/18-performances.md, NSWP-18). Read each `performance`: `expect.valid` is whether it is performed, `errors` and `warnings` its sorted issue codes, and `read` (where valid) what a reader makes of it, the format always this one's name.",
    format: PERFORMANCE_FORMAT,
    vectors,
  };
}

if (failures.length) {
  console.error(`@nswp/core disagrees with ${failures.length} vector expectation(s):\n\n${failures.join("\n\n")}`);
  process.exit(1);
}

// ---- Rooms (protocol/06-rooms.md): the lobbies a world's default room fills, one at a time, and where they meet.
{
  const world = "https://grove.example/";
  const lobbies = [1, 2, 3, 32].map((n) => ({ n, name: lobbyName(n), topic: roomTopic(world, lobbyName(n)!) }));
  expectEqual("rooms/lobby names", lobbies.map((l) => l.name), ["lobby", "lobby-2", "lobby-3", "lobby-32"]);
  expectEqual("rooms/no lobby past the last", [0, 33].map((n) => lobbyName(n)), [null, null]);
  // An open room by name (Cyberspace's) fills the same way, counted from its own name.
  const openLobbies = [1, 2, 32].map((n) => ({ n, name: lobbyName(n, "cyberspace"), topic: roomTopic(world, lobbyName(n, "cyberspace")!) }));
  expectEqual("rooms/open room by name's lobbies", openLobbies.map((l) => l.name), ["cyberspace", "cyberspace-2", "cyberspace-32"]);
  expectEqual("rooms/no open room by a name that can't hold its last lobby", ["", "c".repeat(45), "cyber space"].map((b) => lobbyName(1, b)), [null, null, null]);
  files["rooms.json"] = {
    description:
      "Rooms (protocol/06-rooms.md). `lobbies`: the names a world's default room fills one at a time, \"lobby\" then \"lobby-2\" and on, at most `lobbiesMost`, each with its topic for the world at `world` (the SHA-256 of \"nswp/room/spike-1\", the world's origin and path, and the name, on three lines). `noLobby`: numbers that name none. `openRoom`: an open room by name (Cyberspace's) fills the same way, its lobbies counted from its own name (`base`, then \"<base>-2\" and on), a name being 1 to 44 of `namePattern` so its last lobby's name fits; `notOpenNames` are none. `full`: what a member of a full room sends someone joining it, before it is encrypted to them as any message to one member is. `relays`: where the kit's rooms meet when a world names none.",
    world,
    lobbiesMost: ROOM_LIMITS.lobbies,
    lobbies,
    noLobby: [0, 33],
    openRoom: { base: "cyberspace", namePattern: "^[A-Za-z0-9_-]{1,44}$", lobbies: openLobbies, notOpenNames: ["", "c".repeat(45), "cyber space"] },
    full: { t: "full" },
    relays: [...ROOM_RELAYS],
  };
}

// ---------------------------------------------------------------- items' pictures
{
  // Six real pictures of 8 by 6 pixels, one of each way a header is written, and a GIF.
  const real = {
    png: "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAHUlEQVR4nGPUONHDgA0wYRUlQmJB2CQ0CUaS7QAAjMUEi5MLegYAAAAASUVORK5CYII=",
    jpeg: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCWiiikeUf/2Q==",
    jpegProgressive: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wgARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAVAQEBAAAAAAAAAAAAAAAAAAABBP/aAAwDAQACEAMQAAABoEn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAn//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AX//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AX//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/An//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IX//2gAMAwEAAgADAAAAEP8A/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=",
    webpLossy: "UklGRjQAAABXRUJQVlA4ICgAAABQAQCdASoIAAYABABoJbAABAAAAP7I7fg6mqV//8K1/K1/K1i8AAAA",
    webpLossless: "UklGRioAAABXRUJQVlA4TB4AAAAvB0ABAA9wD9WDId/Dbf5DCwrSNmD8a96JjYj+BwI=",
    webpAlpha: "UklGRmYAAABXRUJQVlA4WAoAAAAQAAAABwAABQAAQUxQSBUAAAABD/Ct/4iIoCBtA8a/5p3YiOh/IAAAVlA4ICoAAABQAQCdASoIAAYABABoJbAABAAAAP7I7fg6mqV//2MR05rvu/1of0YX4AA=",
    gif: "R0lGODdhCAAGAIEAACjIjMgeHgAAAAAAACwAAAAACAAGAAAIDwABCBxIsKDBggEOKjQYEAA7",
  };
  const of = (b64: string) => Uint8Array.from(Buffer.from(b64, "base64"));
  const written = (b: Uint8Array) => Buffer.from(b).toString("base64");
  const text = (x: string) => new Uint8Array(Buffer.from(x, "utf8"));
  /** The PNG with another size written in its header. */
  const pngSaying = (w: number, h: number) => {
    const b = of(real.png);
    const v = new DataView(b.buffer);
    v.setUint32(16, w);
    v.setUint32(20, h);
    return b;
  };
  /** Bytes with nothings after them, to this length. */
  const padded = (b: Uint8Array, n: number) => {
    const out = new Uint8Array(n);
    out.set(b);
    return out;
  };
  const jpeg = of(real.jpeg);
  const shown = (type: string, width = 8, height = 6) => ({ ok: true, type, width, height });
  const no = (why: string) => ({ ok: false, why });
  type Case = { name: string; bytes: Uint8Array; padTo?: number; hash?: string; expect: unknown };
  const cases: Case[] = [
    { name: "a_png", bytes: of(real.png), expect: shown("image/png") },
    { name: "a_jpeg", bytes: jpeg, expect: shown("image/jpeg") },
    { name: "a_progressive_jpeg", bytes: of(real.jpegProgressive), expect: shown("image/jpeg") },
    { name: "a_webp", bytes: of(real.webpLossy), expect: shown("image/webp") },
    { name: "a_lossless_webp", bytes: of(real.webpLossless), expect: shown("image/webp") },
    { name: "a_webp_with_see_through_parts", bytes: of(real.webpAlpha), expect: shown("image/webp") },
    { name: "as_wide_as_may_be", bytes: pngSaying(1024, 768), expect: shown("image/png", 1024, 768) },
    { name: "one_pixel_too_wide", bytes: pngSaying(1025, 768), expect: no("side") },
    { name: "one_pixel_too_tall", bytes: pngSaying(768, 1025), expect: no("side") },
    { name: "a_small_file_of_a_huge_picture", bytes: pngSaying(60000, 60000), expect: no("side") },
    { name: "no_width", bytes: pngSaying(0, 6), expect: no("type") },
    { name: "as_heavy_as_may_be", bytes: of(real.png), padTo: 200_000, expect: shown("image/png") },
    { name: "one_byte_too_heavy", bytes: of(real.png), padTo: 200_001, expect: no("bytes") },
    { name: "not_the_file_its_note_named", bytes: of(real.png), hash: "a".repeat(64), expect: no("hash") },
    { name: "a_gif", bytes: of(real.gif), expect: no("type") },
    { name: "an_svg", bytes: text('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"/>'), expect: no("type") },
    { name: "a_page", bytes: text("<!doctype html><title>Not found</title>"), expect: no("type") },
    { name: "a_png_cut_short", bytes: of(real.png).slice(0, 20), expect: no("type") },
    { name: "a_jpeg_cut_short", bytes: jpeg.slice(0, 40), expect: no("type") },
    { name: "a_webp_cut_short", bytes: of(real.webpLossy).slice(0, 24), expect: no("type") },
    { name: "nothing", bytes: new Uint8Array(0), expect: no("type") },
  ];
  const checking = cases.map((c) => {
    const bytes = c.padTo ? padded(c.bytes, c.padTo) : c.bytes;
    const hash = c.hash ?? bytesToHex(sha256(bytes));
    expectEqual(`item-pictures/checking/${c.name}`, checkItemPicture(bytes, hash), c.expect);
    return { name: c.name, bytes: written(c.bytes), ...(c.padTo ? { padTo: c.padTo } : {}), sha256: hash, expect: c.expect };
  });
  const H = "a".repeat(64);
  const hosts = (ext: string) => [`https://grove.bitblocks.network/items/${H}${ext}`, `https://blossom.bitblocks.network/${H}${ext}`];
  const asked = [
    { name: "a_makers_own_site_last", url: `https://maker.example/files/${H}.webp`, expect: [...hosts(".webp"), `https://maker.example/files/${H}.webp`] },
    { name: "kept_on_ours_asked_once", url: `https://blossom.bitblocks.network/${H}.png`, expect: hosts(".png") },
    { name: "not_named_by_its_hash", url: "https://maker.example/files/mug.webp", expect: hosts(".webp") },
    { name: "with_words_after_it", url: `https://maker.example/${H}.webp?who=me`, expect: hosts(".webp") },
    { name: "on_the_visitors_own_network", url: `https://192.168.1.1/${H}.webp`, expect: hosts(".webp") },
    { name: "at_another_port", url: `https://maker.example:8443/${H}.webp`, expect: hosts(".webp") },
  ];
  for (const a of asked) expectEqual(`item-pictures/asking/${a.name}`, itemPictureAddresses({ url: a.url, sha256: H }), a.expect);
  expectEqual("item-pictures/most", [ITEM_THUMB_MOST, ITEM_PICTURE_SIDE], [200_000, 1024]);
  files["item-pictures.json"] = {
    description:
      "An item's picture (protocol/17-items.md, `thumb`), for whoever shows one. `checking`: whether the bytes that came may be shown, before anything unpacks them (`checkItemPicture`): `bytes` is the file in base64, with zeros after it up to `padTo` bytes where that is given, and `sha256` the hash its note named. `ok` with its type and its size from its own header, or why not, the first of these that holds: `bytes` (more than `most.bytes`), `hash` (not the file the note named), `type` (not a PNG, JPEG or WebP whose size can be read), `side` (more than `most.side` pixels along either side). `asking`: where a picture whose note says `url` and `sha256` is asked for, in order (`itemPictureAddresses`): the kit's file hosts by its hash, then the note's own address, only where it is https, on a public name and the default port, with nothing after a ? or #, and named by the hash.",
    most: { bytes: ITEM_THUMB_MOST, side: ITEM_PICTURE_SIDE },
    checking,
    asking: asked.map((a) => ({ name: a.name, url: a.url, sha256: H, expect: a.expect })),
  };
}

// ---- A comment made in a place (protocol/19-spatial-comments.md): what a reader takes, what it makes of it, how one
// comes together from private messages, and the words between a world and its client.
{
  const good: SpatialComment = {
    type: "spatial-comment",
    version: 1,
    id: "0123456789abcdef01234567",
    created: T0,
    site: "https://forge.bitblocks.network",
    world: { name: "Bellwater", id: "89abcdef0123456789abcdef", revision: "ab".repeat(32) },
    frame: "recipe-mm-y-up",
    anchorMm: [1200, 0, -3400],
    view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], scale: 1, xr: false },
    marks: [{ mode: "surface", pointsMm: [[1200, 0, -3400], [1300, 20, -3400], [1400, 0, -3390]] }],
    color: "#ffbb32",
    weight: 1,
    text: "Make this bank less steep.",
    object: { name: "River bank" },
  };
  const line = (n: number) => Array.from({ length: n }, (_, i): [number, number, number] => [1200 + i, 0, -3400]);
  type Case = { name: string; description: string; comment: unknown; expect: SpatialComment | null };
  const took = (name: string, description: string, change: object = {}, expect: object = change): Case => ({ name, description, comment: { ...good, ...change }, expect: { ...good, ...expect } });
  const no = (name: string, description: string, change: object): Case => ({ name, description, comment: { ...good, ...change }, expect: null });
  const { object: _object, ...plain } = good;
  const cases: Case[] = [
    took("a_line_and_words", "A whole comment, from the Forge."),
    { name: "nothing_pointed_at", description: "`object` is left out where the world doesn't know.", comment: plain, expect: plain },
    took("a_line_and_no_words", "The words may be empty where a line was drawn.", { text: "" }),
    took("a_spot_and_words", "One mark of one point is a spot.", { marks: [{ mode: "tip", pointsMm: [[1200, 0, -3400]] }] }),
    no("a_spot_and_no_words", "A spot alone says nothing.", { marks: [{ mode: "tip", pointsMm: [[1200, 0, -3400]] }], text: " \n " }),
    took("unknown_fields", "What a reader doesn't know is dropped: a comment carries no command.", { thread: "main", send: true, world: { ...good.world, model: "any" } }, {}),
    took("hidden_letters", "Letters that are never drawn, or that reorder what is, are taken out: an agent would read them and a person wouldn't.", { text: "Raise\u200b it\u202e \u{e0061}\u{e0062}here", world: { ...good.world, name: "Bell\u2066water\n" } }, { text: "Raise it here", world: { ...good.world, name: "Bellwater" } }),
    took("an_emoji_of_several", "One emoji made of several is kept whole.", { text: "Here \u{1f469}\u{1f3fd}\u200d\u{1f680} \u2764\ufe0f" }),
    took("a_capital_colour", "A colour is read in small letters.", { color: "#FFBB32" }, { color: "#ffbb32" }),
    took("as_many_words_as_may_be", "500 characters.", { text: "a".repeat(500) }),
    no("too_many_words", "501 characters are refused, never cut.", { text: "a".repeat(501) }),
    took("as_far_as_may_be", "A million metres from zero.", { anchorMm: [1e9, -1e9, 0], marks: [{ mode: "plane", pointsMm: [[1e9, -1e9, 0], [0, 0, 0]] }] }),
    no("too_far", "One millimetre more.", { anchorMm: [1e9 + 1, 0, 0], marks: [{ mode: "plane", pointsMm: [[1e9 + 1, 0, 0], [0, 0, 0]] }] }),
    no("half_a_millimetre", "Coordinates are whole.", { anchorMm: [0.5, 0, 0], marks: [{ mode: "plane", pointsMm: [[0.5, 0, 0], [0, 0, 0]] }] }),
    no("another_anchor", "The anchor is the first point of the first mark.", { anchorMm: [0, 0, 0] }),
    no("no_marks", "At least one mark.", { marks: [] }),
    no("too_many_points", "385 points in one mark.", { marks: [{ mode: "surface", pointsMm: line(385) }] }),
    no("too_many_marks", "13 marks.", { marks: Array.from({ length: 13 }, () => ({ mode: "surface", pointsMm: line(2) })) }),
    no("another_mode", "A mode from the closed list only.", { marks: [{ mode: "beam", pointsMm: line(2) }] }),
    no("milliseconds", "`created` is in seconds.", { created: T0 * 1000 }),
    no("not_a_secure_site", "https only.", { site: "http://forge.bitblocks.network" }),
    no("more_than_an_origin", "An origin, as a browser writes it, with nothing after it.", { site: "https://forge.bitblocks.network/" }),
    no("a_view_that_isnt_turned", "`xyzw` is a turn of length one.", { view: { ...good.view, xyzw: [0, 0, 0, 0] } }),
    no("too_few_numbers", "Sixteen numbers in `projection`.", { view: { ...good.view, projection: [1, 0, 0] } }),
    no("a_name_with_nothing_in_it", "A world has a name that can be seen.", { world: { name: "\u200b" } }),
    no("a_bad_address", "An id, an address or a revision that is there has to be readable.", { world: { ...good.world, address: "two words" } }),
    no("another_version", "Version 1.", { version: 2 }),
    no("another_type", "The Forge's older notes are another format.", { type: "forge-review" }),
  ];
  for (const c of cases) expectEqual(`spatial-comments/reading/${c.name}`, readSpatialComment(c.comment), c.expect);

  // gzip with nothing made smaller (one stored block): written the same by any machine, where a real packer's bytes
  // differ from one version to the next. A reader takes either.
  const parts = (c: SpatialComment): string[] => {
    const bytes = Buffer.from(JSON.stringify(c), "utf8");
    let crc = 0xffffffff;
    for (const b of bytes) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    const block = Buffer.alloc(5);
    block[0] = 1;
    block.writeUInt16LE(bytes.length, 1);
    block.writeUInt16LE(bytes.length ^ 0xffff, 3);
    const end = Buffer.alloc(8);
    end.writeUInt32LE((crc ^ 0xffffffff) >>> 0, 0);
    end.writeUInt32LE(bytes.length, 4);
    const data = Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]), block, bytes, end]).toString("base64");
    const n = Math.ceil(data.length / 1880);
    return Array.from({ length: n }, (_, i) => `Spatial comment v1 ${bytesToHex(sha256(utf8ToBytes(data)))} ${i + 1}/${n} ${data.slice(i * 1880, (i + 1) * 1880)}`);
  };
  const drawn = Array.from({ length: 60 }, (_, i): [number, number, number] => [1200 + 40 * i, (i * i) % 97, -3400 + 25 * i]);
  const long: SpatialComment = { ...good, id: "fedcba9876543210fedcba98", anchorMm: drawn[0]!, marks: [{ mode: "surface", pointsMm: drawn }] };
  const [whole, two] = [parts(good), parts(long)];
  expectEqual("spatial-comments/parts", [whole.length, two.length], [1, 2]);
  const msg = (text: string, at = T0, from = PK1, to = [COMMENTS_ADDRESS]) => ({ from, to, text, at });
  type Join = { name: string; description: string; messages: ReturnType<typeof msg>[]; expect: SpatialComment[] };
  const joins: Join[] = [
    { name: "one_part", description: "A small comment is one message.", messages: [msg(whole[0]!)], expect: [good] },
    { name: "two_parts_in_any_order", description: "Parts come in any order, and twice.", messages: [msg(two[1]!), msg(two[0]!), msg(two[1]!, T0 + 9)], expect: [long] },
    { name: "one_missing", description: "Nothing until all are there.", messages: [msg(two[0]!)], expect: [] },
    { name: "from_two_people", description: "Parts are never put together across senders.", messages: [msg(two[0]!), msg(two[1]!, T0, PK2)], expect: [] },
    { name: "to_someone_else", description: "Only messages to the comments' own address count.", messages: [msg(whole[0]!, T0, PK1, [PK2])], expect: [] },
    { name: "to_the_visitor_too", description: "A stranger can write to the visitor and the address at once. That isn't the visitor's own.", messages: [msg(whole[0]!, T0, PK2, [PK1, COMMENTS_ADDRESS])], expect: [] },
    { name: "another_hash", description: "Data that doesn't fit its hash is no comment.", messages: [msg(whole[0]!.replace(/v1 ./, (m) => `v1 ${m.endsWith("0") ? "1" : "0"}`))], expect: [] },
  ];
  for (const j of joins) expectEqual(`spatial-comments/joining/${j.name}`, await joinCommentParts(j.messages), j.expect);

  const said = commentWord(good);
  const words = [
    { name: "from_its_own_site", data: said, origin: good.site, expect: good },
    { name: "from_another_site", data: said, origin: "https://grove.bitblocks.network", expect: null },
    { name: "another_word", data: { ...said, nswp: "menu" }, origin: good.site, expect: null },
    { name: "written_out", data: { ...said, comment: JSON.stringify(good) }, origin: good.site, expect: null },
  ];
  for (const w of words) expectEqual(`spatial-comments/words/${w.name}`, readCommentWord(w.data, w.origin), w.expect);
  const answers = [
    { name: "kept", data: commentKept(good.id), expect: { nswp: "comment", t: "comment-kept", id: good.id } },
    ...COMMENT_REFUSALS.map((why) => ({ name: `refused_${why}`, data: commentRefused(good.id, why), expect: { nswp: "comment", t: "comment-refused", id: good.id, why } })),
    { name: "refused_for_no_known_reason", data: { nswp: "comment", t: "comment-refused", id: good.id, why: "<b>no</b>" }, expect: null },
    { name: "about_nothing", data: { nswp: "comment", t: "comment-kept" }, expect: null },
  ];
  for (const a of answers) expectEqual(`spatial-comments/answers/${a.name}`, readCommentAnswer(a.data), a.expect);
  const wrapTags = [["L", "nswp.comment"], ["expiration", "1795046400"]];
  expectEqual("spatial-comments/wrap", commentWrapTags(T0), wrapTags);
  const filter = { kinds: [1059], "#p": [PK1], "#L": ["nswp.comment"], since: T0 - 777_600 };
  expectEqual("spatial-comments/filter", commentsFilter(PK1, T0), filter);

  files["spatial-comments.json"] = {
    description:
      "Comments made in a place (protocol/19-spatial-comments.md). `reading`: a comment as it came, and what a reader makes of it (`readSpatialComment`), or null where it is refused whole. `joining`: private messages as they were opened (`from`, `to`, `text`, `at`), and the comments in them (`joinCommentParts`). `address`: who such a message is to, the SHA-256 of `phrase` and \":0\", which nobody holds the key of. `words`: what a page in a client's frame says to it, with the origin the browser gave, and what the client reads. `answers`: what a world makes of the client's answer. `wrap`: the tags of the outer wrap, beside `p`, of a comment sent at `now`; `filter`: what its reader asks relays for at `now`.",
    limits: COMMENT_LIMITS,
    address: COMMENTS_ADDRESS,
    phrase: COMMENTS_PHRASE,
    label: COMMENTS_LABEL,
    now: T0,
    reading: cases,
    joining: joins,
    words,
    answers,
    wrap: wrapTags,
    filter,
  };
}

mkdirSync(outDir, { recursive: true });
let stale = 0;
for (const [name, body] of Object.entries(files)) {
  const path = join(outDir, name);
  // Invisible characters are written as escapes, so nothing in a vector file is hidden from a reader.
  const text = `${JSON.stringify(body, null, 2)}\n`.replace(/[\u2000-\u206f\ufeff]|\udb40[\udc00-\udfff]/g, (ch) => [...Array(ch.length).keys()].map((i) => `\\u${ch.charCodeAt(i).toString(16).padStart(4, "0")}`).join(""));
  if (check) {
    let current = "";
    try {
      current = readFileSync(path, "utf8");
    } catch {
      /* missing counts as stale */
    }
    if (current !== text) {
      console.error(`stale: vectors/${name}`);
      stale++;
    }
  } else writeFileSync(path, text);
}
if (stale) {
  console.error("Run `npm run vectors` and commit the result.");
  process.exit(1);
}
console.log(check ? "vectors up to date; core agrees with every expectation" : `wrote ${Object.keys(files).length} files to vectors/`);
