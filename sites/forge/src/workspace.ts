// Desktop and XR use this order, including the grouping of the two-column tool rail.
export const topGroups = [
  ["Project", ["Worlds", "Undo", "Redo"]],
  ["View", ["View", "Tilt", "Walk", "Fit", "XYZ"]],
  ["Workspace", ["Comments", "Team", "HUD", "Editor", "Explore", "Jump", "Bag"]],
] as const;
export const railGroups = [
  ["Tools", ["Select", "Clear"]],
  ["Build", ["Wall", "Room", "Floor", "Path"]],
  ["Terrain", ["Raise", "Dig", "Smooth", "Erode", "Water", "Paint", "Plant", "Nature"]],
  ["Finish", ["Surfaces", "Materials"]],
  ["Scene", ["Sky", "Light", "Entities", "Signs", "Volumes", "Kits", "Studio", "Settings"]],
] as const;
export type Focus = "Water" | "Nature" | "Paint" | "Materials" | "Surfaces" | "Sky" | "Settings";
// Place active stream controls ahead of global sea and wave settings.
// Both surfaces receive the same actions and use the same ordering.
export const riverChoice = (id: string) => /^fg-water-(mode|flow)-/.test(id);
export const riverSetting = (id: string) => /^fg-water-(mode-|flow-|help$|speed$|rocks$|seed$|delete-layer$|update$|scale$|reset$|remove$)/.test(id);
export const riverGroup = "River & falls";
export const palettes: Record<Focus, RegExp> = {
  Settings: /^fg-access-/,
  Sky: /^fg-(day-|tune-|sky$|scene$)/,
  Water: /^fg-(wave-|water-|sea$|land-(pond|river|drain)$|range-land|width-)/,
  Paint: /^fg-(road-|land-(road|unroad|grass|soil|rock|sand|mineral|restore)$|range-land|width-|accent|softness)/,
  Nature: /^fg-wind/,
  Materials: /^fg-(mat-|slope-|natural|rock-type|soil-type|cover-type|snow|damp)/,
  Surfaces: /^fg-(size$|coat-|pin-tint|finish$|surface$)/,
};
