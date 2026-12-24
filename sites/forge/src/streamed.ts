/**
 * Saves in parts, with the edits after them. This Forge reads them all; what writes them is finished and tested, and stays
 * off until every Forge people have open can read it: one release later.
 */
export const streamed = { open: false };
/** Newer changes in a form this Forge doesn't know. Nothing may be saved over them. */
export class NewerForm extends Error {
  constructor(words = "This world has newer changes that this Forge can't read yet. Reload to get the newest Forge.") { super(words); }
}
/** The account may have a table of this world, and didn't answer. Not wrong: it is said when somebody saves. */
export const UNREACHED = "Your account can't be reached just now, and it may have more of this world. Save tries again. Save As keeps yours as a world of its own.";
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
  constructor() { super("This world has newer changes, made on a version that isn't here. They are kept as they are. Save As keeps yours as a world of its own."); }
}
