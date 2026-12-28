// Local --fittings build and offline authoring only, until older world readers
// can distinguish these recipes. The shipping build defines this flag false.
declare const __roomFittings: boolean;
// This display-only allowance follows the same exact routes as the read-only tour.
// No artist tools, account saves or message-provided route names are involved.
declare const __questTour: boolean;
export const roomDisplay = typeof __questTour !== "undefined" && __questTour &&
  typeof location !== "undefined" && location.pathname === "/" && /^\?tour=(lantern|cabin|guard|furniture)$/.test(location.search);
export const furniture = typeof __roomFittings === "undefined" || __roomFittings || roomDisplay;
export const maxSide = furniture ? 4000 : 600;
export const maxFaces = furniture ? 192 : 96;
// Keep point indices below 256 for the edge pair encoding in solids and cages.
export const maxPoints = furniture ? 240 : 128;
export const maxDraft = furniture ? 48000 : 12000;
/** The longest text of a model with full meshes, moving parts or points (version 2). A shape-only one keeps `maxDraft`. */
export const maxFull = 400000;
