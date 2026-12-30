/**
 * nswp-sdk/ui — the controls kit: one list of what a visitor can do, drawn as
 * a HUD on a flat screen. The headset console that draws the same list is
 * `createConsole` in `nswp-sdk/three`.
 */
export { CLICKED_MEANINGS, MEAN_REACH, MEANT_THINGS_MOST, type Means, type MeaningSaid, type MeantThing, type MeantValue } from "./means.js";
export { OFFER_WORDS, type PlaceOffer, type PlaceOffered } from "./offer.js";
export { createControls, type Controls, type ControlsCover, type ControlsMoving, type ControlsOptions, type UiAction, type UiCard, type UiSection, type UiView, type UiItemView, type UiSectionView, type WorldSheet, type WorldButton, type ConsolePanel, type PanelKit, type PanelAsk, type PanelAnswer, type Presence, type Corner, type UiKeys } from "./ui/model.js";
export { sayWhole } from "./ui/model.js";
export { mountHud, mountMenu, type Hud } from "./ui/hud.js";
// A "Sign in" row for a tab that says to sign in, doing what You's sign-in row does (ui/sign-in-here.ts).
export { signInFirst, signInHere, type SignInWish } from "./ui/sign-in-here.js";
export { rowHere } from "./ui/row-here.js";
export type { RowHandle } from "./ui/row-now.js";
// Whether an address someone else wrote may be fetched with nobody's press (a picture, a site): for a client's own page.
export { mayFetchUnasked } from "./unasked.js";
export { portHere, type WorldPort } from "./ui/port.js";
// A door's details in the menu, with "Travel here" (door-controls.ts).
export { addDoorControls, vouchedWords, type DoorControls, type DoorControlsOptions, type MenuDoor } from "./door-controls.js";
// What the people in a room write to each other, as the controls hold it, and the visitor's switch for it.
export { CHAT_KEY, chatParts, onChatChange, setShowsChat, showsChat, type ChatLine, type ChatPart, type ChatView, type UiChat } from "./ui/chat.js";
export { ago, FEED_LIMITS, type FeedOptions, type FeedPost, type FeedSource, type FeedView, type UiFeed } from "./ui/feed.js";
export { DEFAULT_THEME, UI_PRESETS, cleanTheme, coloursFromLook, contrastRatio, LOOK_CONTRAST, mixHex, resolveTheme, type UiTheme, type WorldColours } from "./ui/theme.js";
export { markSvg } from "./ui/mark.js";
export { ICONS, type IconName } from "./ui/icons.js";
export { createHeldButton, createHoldWatch, isSummons, SUMMON_HOLD, SUMMON_KEY, SUMMON_SLOP } from "./ui/summon.js";
// People's own pictures, for a page that draws them itself: the same loader, limits and switch as a world's.
export { loadPicture, onPicturesChange, PICTURE_LIMITS, PICTURES_KEY, setShowsPictures, showsPictures } from "./picture.js";
// Which relays are working, and a backup when none a person chose is (relay-book.ts): for a page that asks or
// sends for itself. `queryBacked` and `publishBacked` are called as the core's `queryRelays` and `publishEvent` are.
export { askWell, foundRelays, learnFrom, publishBacked, queryBacked, relayBackup, relaysWell, sendWell, surelyNone, type SentWell } from "./relay-book.js";

export * from "./ui/game-layout.js";
