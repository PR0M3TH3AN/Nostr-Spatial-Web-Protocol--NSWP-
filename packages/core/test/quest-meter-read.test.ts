import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { visitLine } from "../../../scripts/quest-meter-read.mjs";
import { METER_VISIT_FORMAT, meterVisitLine, type MeterReport, type MeterVisit } from "../src/index.js";

/** BitBrowser's own log line for a visit the kit metered unasked (`perfmeter`, its time first), as the reader takes it. */
describe("quest-meter-read: a metered visit in BitBrowser's log", () => {
  const visit: MeterVisit = {
    format: METER_VISIT_FORMAT,
    label: "Grove",
    kit: "0.160.1",
    browser: "BitBrowser",
    page: "https://grove.bitblocks.network/",
    atS: 74,
    startup: [{ name: "page start", by: "kit", atMs: 0, longTasks: 2, longTaskMs: 410 }],
    runs: [{ run: "a1b2c3d4e5f60718", endReason: "left", parts: [], phases: [] } as unknown as MeterReport],
  };

  it("reads the visit and its time from the line the browser writes", () => {
    const line = `E 21:04:05.250 perfmeter ${meterVisitLine(visit)}`;
    expect(visitLine(line)).toEqual({ clock: ((21 * 60 + 4) * 60 + 5) * 1000 + 250, visit });
  });

  it("says a line it can't read is unreadable, and takes no other line", () => {
    expect(visitLine("E 21:04:05.250 perfmeter {not json")).toMatchObject({ visit: { unreadable: "{not json", runs: [] } });
    expect(visitLine('E 21:04:05.250 perfmeter {"format":"other/1","runs":[]}')).toMatchObject({ visit: { unreadable: expect.any(String) } });
    expect(visitLine(`E 21:04:05.250 perfworld {"url":"https://x/"}`)).toBeNull();
    expect(visitLine(`  21:04:05.250 perfmeter ${JSON.stringify(visit)}`)).toBeNull();
  });
});
