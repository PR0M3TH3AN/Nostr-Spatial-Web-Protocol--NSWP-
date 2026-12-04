/**
 * `nswp-sdk/music`: agents performing from a work's data (NSWP-18, protocol/18-performances.md). It comes into the kit a
 * piece at a time; this is the first: the words being sung, on the visitor's screen and in a headset.
 */
export type { Note, Part, Performance, Performer, Syllable, Timeline } from "./music-performance.js";
export { Captions, captionAt, captionedPerformer, captionLines, captionStrength, InSceneCaption, IN_SCENE, LEAD_IN, LINGER, type CaptionLine, type CaptionNow, type CaptionWord, type WordState } from "./music-captions.js";
