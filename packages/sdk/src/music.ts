/**
 * `nswp-sdk/music`: agents performing from a work's data (NSWP-18, protocol/18-performances.md). It comes into the kit a
 * piece at a time: the words being sung, on the visitor's screen and in a headset; and how a performer moves by its
 * own line (its face, its breath, its sway, what the music asks of its chin, lean and hands, how it waits, and where
 * its hands go, outside its body); and the choir that puts them on a stage, on the kit's own Docents.
 */
export type { Doing, Note, Part, Performance, Performer, Syllable, Timeline } from "./music-performance.js";
export { BREATH_S, beatAt, doingAt, lastAtOrBefore, soundingAt } from "./music-performance.js";
export * from "./audio-latency.js";
export * from "./music-sing.js";
export * from "./music-idle.js";
export * from "./music-hands.js";
export * from "./music-acoustics.js";
export { LoudnessMeter, partLoudness, playerLevel, PLAYER_LEVEL_MOST, PLAYER_LOUDNESS, SINGER_LEVEL, singerLevel, type PartLoudness } from "./music-loudness.js";
export * from "./music-instruments.js";
export { choirFront, ORCHESTRA, orchestraLayout, type PlayerPlace } from "./music-orchestra.js";
export { bowThrough, HELD_BREATH, HELD_PHRASE_GAP, HELD_REST, HELD_SHAPE, heldMoment, heldPose, stopAlong, stringFor, type HeldBody, type HeldPlace, type HeldPose } from "./music-held.js";
export { FORMANT_SCALE, StandInVoice, sungNotes } from "./music-stand-in-voice.js";
export { Choir, LONG_REST, performerLook, SATB_LAYOUT, type StageLayout } from "./music-choir.js";
export { CAPTION_BOX, CAPTION_FULL_DB, CAPTION_GONE_DB, Captions, captionAt, captionedPerformer, captionLines, captionStrength, captionStrengthOfLevel, InSceneCaption, IN_SCENE, LEAD_IN, LINGER, type CaptionLine, type CaptionNow, type CaptionWord, type WordState } from "./music-captions.js";
export * from "./music-keep.js";
export { askServedList, fetchServedParts, leadFor, servedBytes, SERVED_AT_ONCE, type OnPartSamples, type ServedResult } from "./music-served.js";
export { InStep, IN_STEP_SAMPLES, IN_STEP_WITHIN_S } from "./music-in-step.js";
export { decodeAt, EARLY_S, heldFromKept, holdMade, MOVE_DIP_S, PartPlayer, PLAY_AHEAD_S, SAMPLES_WINDOW_S, SamplesPart, SWITCH_AHEAD_S, SWITCH_FADE_S, WebmPart, WINDOW_POST_MS, WINDOW_PRE_MS, WINDOW_RATE, type DecodedWindow, type HeldPart, type PartTaker, type PartWindow } from "./music-windows.js";
export { inOrder, makeParts, makeSingerParts, sectionsFirst, WORKERS_DEFAULT, WORKERS_MOST, type MakeFrom, type MakePartsFrom, type MakePartsProgress, type MakeProgress } from "./music-make-parts.js";
export { makeInstrumentParts, toMono, type MakeInstrumentsFrom } from "./music-make-instruments.js";
export { BOARD_READS, boardLayout, boardLetterHeight, fitWords, pixelsAt, type BoardLine, Jukebox, JUKE, jukeboxBoard, jukeboxHost, jukeboxChoices, jukeboxMenu, jukeboxPick, jukeboxQueue, jukeHere, jukeNow, jukePing, jukePong, readJukeWord, roomJukeboxChannel, type JukeAsk, type JukeboxBoard, type JukeboxChannel, type JukeboxControls, type JukeboxOptions, type JukeQueued, type JukeWord } from "./music-jukebox.js";
export { hostProgramme, HOST_LINES, MUSIC_CALLS, MUSIC_EVENTS, ProgrammeRunner, type MusicEvent, type MusicEventName, type Programme, type ProgrammeHost } from "./music-programme.js";
