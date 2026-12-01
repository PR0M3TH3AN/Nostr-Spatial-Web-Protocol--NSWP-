// The stand-in client with the renderer, for trials/bag-timing.mjs: its Bag's things drawn as themselves, from their
// own models, as a client that loads the renderer would. A separate entry, so that the stand-in client itself
// (main.ts) still names no renderer (packages/sdk/test/entries.test.ts) and menu-cost measures it without one.
import { createItemPreviews, createItems } from "nswp-sdk/three";

(globalThis as { standInPictures?: unknown }).standInPictures = { createItems, createItemPreviews };
await import("./main.js");
