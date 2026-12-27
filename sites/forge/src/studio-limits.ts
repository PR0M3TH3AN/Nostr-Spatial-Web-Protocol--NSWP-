// Local --fittings build and offline authoring only, until older world readers
// can distinguish these recipes. The shipping build defines this flag false.
declare const __roomFittings: boolean;
export const furniture = typeof __roomFittings === "undefined" || __roomFittings;
export const maxSide = furniture ? 4000 : 600;
export const maxFaces = furniture ? 192 : 96;
// Keep point indices below 256 for the edge pair encoding in solids and cages.
export const maxPoints = furniture ? 240 : 128;
export const maxDraft = furniture ? 48000 : 12000;
