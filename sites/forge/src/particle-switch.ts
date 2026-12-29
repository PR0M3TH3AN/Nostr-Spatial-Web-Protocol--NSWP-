// The particle editor: its panel, its rows and pages on the wrist, and the agent's commands for effects. Only a build with
// --particles opens it. Every build opens, draws, copies and keeps worlds with effects of their own (world format 48).
declare const __particles: boolean;
export const particleEditor: { open: boolean } = { open: typeof __particles !== "undefined" && __particles };
