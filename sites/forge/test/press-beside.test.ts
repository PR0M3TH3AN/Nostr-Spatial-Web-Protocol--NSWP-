import { expect, it } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { markBeside, pressBeside } from "../src/press-beside.js";

const beside = (ids: string) => ids.trim().split(/\s+/).filter((id) => !pressBeside(id));
const exact = (ids: string) => ids.trim().split(/\s+/).filter(pressBeside);

it("gives tools, tabs, views and settings a press just beside them", () => {
  expect(beside(`arm-raise arm-clear arm-preview-wire arm-properties fg-tab-build fg-quick-water fg-wrist-back fg-back fg-tile-3 forge-undo
    forge-add forge-view fg-build-wall fg-room-roof fg-buildx-minus fg-plant-oak fg-land-river fg-water-mode-rock fg-mat-pick-grass
    fg-mat-l-opacity fg-day-weather-Clear fg-day-preset-dusk fg-sign-font fg-fx-tab-Rigging fg-zone-kind fg-studio-mesh-Extrude
    fg-kit-2 fg-hud-rule-toggle fg-terrain-alpine fg-comment-pen fg-access-sun-shadows fg-sky fg-tune-height fg-explore`)).toEqual([]);
});

it("takes only a press on the row itself where something is saved, sent, taken away or opened in place of this world", () => {
  expect(exact(`fg-save fg-as fg-keep fg-keep-not fg-open fg-copy fg-new fg-blank fg-continue fg-draft fg-seed fg-import fg-link fg-reference
    fg-delete fg-delete-yes fg-drop-yes fg-gone-1 fg-gone-end-0 fg-gone-end-3 fg-gone-yes-0 fg-gone-yes-3 fg-loose-1 fg-loose-delete-1 fg-room fg-room-yes fg-login fg-secure fg-share fg-publish
    fg-upload fg-post fg-listing fg-use-files fg-door fg-door-file fg-travel fg-atlas-post fg-atlas-visit-east fg-district-east
    fg-build-delete fg-room-wall-delete fg-room-wall-remove fg-mat-save fg-mat-forget fg-mat-l-remove fg-mat-clear fg-water-delete-layer
    fg-elevation-apply fg-elevation-clear fg-zone-delete fg-sign-delete fg-fx-remove fg-hud-off fg-hud-replace fg-hud-delete-row
    fg-hud-radio-record fg-hud-talk-dictate fg-hud-talk-prune fg-studio-save fg-studio-sync fg-studio-public fg-studio-delete fg-spawn-test
    fg-comment-send fg-comment-to-agent fg-comment-delete fg-comment-runner-access fg-comment-confirm fg-test-stress640 fg-test-out-send fg-test-out-forget
    fg-access-share-issues fg-access-test-map-share-send fg-sculpt-laggy forge-delete forge-route forge-pulse-send team-host team-allow-1
    team-leave back-to-forge open-in-forge fg-open-comparison forge-something-new`)).toEqual([]);
});

it("gives both step arrows of any slider one", () => {
  expect(beside("fg-anything-step-down fg-anything-step-up")).toEqual([]);
});

it("marks the row itself, keeps what a row says, and leaves a warning alone", () => {
  const added: UiAction[] = [], controls = { add: (...rows: UiAction[]) => void added.push(...rows) };
  markBeside(controls);
  const row = (id: string, more: Partial<UiAction> = {}): UiAction => ({ id, section: "forge", label: id, act() {}, ...more });
  let read = 0;
  const live = Object.defineProperty(row("fg-tab-build"), "label", { get: () => ++read, enumerable: true });
  controls.add(live, row("arm-raise", { careful: true }), row("fg-sky", { tone: "warn" }), row("fg-water", { tone: () => "warn" }), row("fg-save"), row("wallet-pay"));
  expect(added.map((a) => a.careful)).toEqual([false, true, undefined, undefined, undefined, undefined]);
  expect(added[0]).toBe(live);
  expect(read).toBe(0);
});
