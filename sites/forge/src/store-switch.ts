// The experiment exists only in a local --fittings --store build.
declare const __store: boolean;
export const storeEnabled = typeof __store !== "undefined" && __store;
