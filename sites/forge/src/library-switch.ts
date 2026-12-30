/**
 * One place for everything that can go into a level, behind these flags of build.mjs until it is let out:
 * `--library` is the Library itself, and also reads models up to 4 m and more than eight kinds in a level.
 * `--library-destination` adds the row that leads to Dev Worlds.
 * `--library-furniture` puts our forty pieces of furniture in it. Only after a release with `--library` is out everywhere:
 * they need world format 35, and a Forge from before it can't open a level that has one.
 */
declare const __forgeLibrary: boolean;
declare const __libraryDestination: boolean;

export const libraryEnabled = typeof __forgeLibrary !== "undefined" && __forgeLibrary;
export const showDestination = typeof __libraryDestination !== "undefined" && __libraryDestination;
declare const __myModels: boolean;
export const writingModels = typeof __myModels !== "undefined" && __myModels;
