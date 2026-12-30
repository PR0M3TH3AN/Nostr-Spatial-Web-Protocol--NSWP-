import { libraryEnabled } from "./library-switch.js";
import { pageAddress } from "./address.js";

// Local --fittings build and offline authoring only, until older world readers
// can distinguish these recipes. The shipping build defines this flag false.
declare const __roomFittings: boolean;
// This display-only allowance follows the same exact routes as the read-only tour.
// No artist tools, account saves or message-provided route names are involved.
declare const __questTour: boolean;
const page = pageAddress();
export const roomDisplay = typeof __questTour !== "undefined" && __questTour &&
  page?.pathname === "/" && /^\?tour=(lantern|cabin|guard(&light=old|&extras=off|&costs=(1|short))?|furniture)(&outside=all)?$/.test(page.search);
export const furniture = typeof __roomFittings === "undefined" || __roomFittings || roomDisplay;
export const maxSide = furniture ? 4000 : 600;
export const maxFaces = furniture ? 192 : 96;
// Keep point indices below 256 for the edge pair encoding in solids and cages.
export const maxPoints = furniture ? 240 : 128;
export const maxDraft = furniture ? 48000 : 12000;

// Playback rebuilds the checked mesh at each detail level. Editor limits
// above stay unchanged while the new reader rolls out.
export const readFurniture = libraryEnabled || furniture;
export const readVersions = libraryEnabled ? 32 : 8;
/** Our own furniture as the build wrote it down, only with --library-furniture. Nothing else as large can be placed. */
declare const __libraryShelf: { id: string; hash: string; title: string; tags: string }[];
export const onShelf = libraryEnabled && typeof __libraryShelf !== "undefined" ? __libraryShelf : [];
/**
 * How many different models a level can take. With forty pieces on the shelf eight are soon there, so that build writes as many as
 * every Forge with the Library reads. An older one refuses such a level as a whole, by its format (35) or by its own count.
 */
export const writeVersions = onShelf.length ? readVersions : 8;
export const inWords = (n: number) => n === 8 ? "eight" : String(n);
export const playback = { maxFaces: readFurniture ? 192 : 96, maxPoints: readFurniture ? 240 : 128,
  maxSide: readFurniture ? 4000 : 600, maxDraft: readFurniture ? 48000 : 12000 };
