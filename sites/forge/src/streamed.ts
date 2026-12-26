/**
 * Saves in parts, with the edits after them. This Forge reads them all; what writes them is finished and tested, and stays
 * off until every Forge people have open can read it: one release later.
 */
export const streamed = { open: false };
/** Newer changes in a form this Forge doesn't know. Nothing may be saved over them. */
export class NewerForm extends Error {
  constructor(words = "This world has newer changes that this Forge can't read yet. Reload to get the newest Forge.") { super(words); }
}
/**
 * This world may have a table, and nobody could say so. It opens, that is said, and Save keeps the drawing on this device.
 * Only the way to the account waits, until the version before it could be read (`withTable` in stream-open.ts).
 */
export const UNREACHED = "Your account can't be reached just now, and it may have more of this world. Save keeps yours on this device and sends it later. Save As makes it a world of its own.";
/** It has one: the version says so, and a part of it is missing. */
export const BROKEN = "A part of this world's last version is missing in your account. Save keeps yours on this device. Save As makes it a world of its own, and sends it.";
/** This browser's large store failed, and a table may stand there. */
export const UNREAD = "This browser can't read all it keeps just now, so the names of who built what may be missing in this version. The one before is kept.";
export const isUnsure = (lacks?: string) => lacks === UNREACHED || lacks === BROKEN || lacks === UNREAD;
/** The world is here with its table, and the edits after it couldn't be asked for. */
export const UNASKED = "This browser can't read all it keeps just now, so the latest changes may be missing. Open the world again to look for them.";
/** Changes that are damaged, or that this device couldn't give out just now. */
export class Unreadable extends NewerForm {
  constructor() { super("This world has newer changes that can't be read. They are kept as they are. Save As keeps yours as a world of its own."); }
}
/** An edit in the middle isn't here, and those after it may stand on it. Nothing may be saved over them. */
export class Gap extends NewerForm {
  constructor() { super("This world has newer changes, and some of them are missing here. They are kept as they are. Save As keeps yours as a world of its own."); }
}
/** Changes this Forge can read, but not put onto this version: they were made on another one. Nothing may be saved over them. */
export class Apart extends NewerForm {
  constructor(words = "This world has newer changes, made on a version that isn't here. They are kept as they are. Save As keeps yours as a world of its own.") { super(words); }
}
/** Each device's changes make a world, and all of them together don't: what one may hold is more than used up. */
export class Crowded extends Apart {
  constructor() { super("This world was changed on two devices, and both together are more than one world holds. All of it is kept. Save As keeps yours as a world of its own."); }
}
/** Both sides are here (`otherSide` in stream-open.ts), and nobody has said yet which one goes on. */
export const TWO_SIDES = "This world was changed in two places. Both are kept. Choose which one goes on.";
