/**
 * The Sound tab's note, in its parts: what the place plays (the place's to say), and where the visitor's own music is
 * kept (the visitor's, and so the client's where a client has the menu). Small, so the client's menu can take the note
 * apart without loading the sound.
 */

/** What the place plays, by where its music comes from (`Sounds.music`). */
export const SOUND_PLACE_WORDS = {
  none: "This place has no music of its own.",
  world: "This place plays its own music.",
  kit: "This place plays the music every world starts with.",
  made: "This place's music is made by your browser, from its name.",
} as const;

/** Where the visitor's own music is kept: theirs, wherever they are. */
export const SOUND_OWN_WORDS = "Your own music is kept in this browser, for this site, and only you hear it.";

/** Said first while all sound is off. */
export const SOUND_OFF_WORDS = "All sound is off.";

/** The Sound tab's note, as a page with its own menu says it. */
export function soundNote(music: keyof typeof SOUND_PLACE_WORDS, off: boolean): string {
  return `${off ? `${SOUND_OFF_WORDS} ` : ""}${SOUND_PLACE_WORDS[music]} ${SOUND_OWN_WORDS}`;
}

const without = (note: string, words: readonly string[]) =>
  words.reduce((n, w) => n.split(w).join(""), note).replace(/\s+/g, " ").trim();

/**
 * Where a client's menu is over a world, the Sound tab's note is in two parts, each said by the page it is true of.
 * The place is the world in the frame: what it plays is the world's to say, and the client's own page (which plays no
 * place's music, and so would say "no music of its own") leaves it out. Where the visitor's own music is kept, and
 * whether all sound is off, are the visitor's, as their music and their volumes are: the client says them, and they
 * are left out of the world's words (a world of every kit so far says them too).
 */
export function soundNoteAbove(clients: string, worlds: string): { clients: string; worlds: string } {
  return {
    clients: without(clients, Object.values(SOUND_PLACE_WORDS)),
    worlds: without(worlds, [SOUND_OWN_WORDS, SOUND_OFF_WORDS]),
  };
}
