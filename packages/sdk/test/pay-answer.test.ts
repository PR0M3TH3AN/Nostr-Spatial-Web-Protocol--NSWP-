import { describe, expect, it } from "vitest";
import { tipEnded } from "../src/pay-answer.js";

describe("what a tip's row says once it has ended", () => {
  it("says it went or didn't only where that is certain", () => {
    expect(tipEnded({ is: "paid", preimage: null, proven: false }, 21, "Ada")).toBe("21 sats went to Ada.");
    expect(tipEnded({ is: "declined" }, 21, "Ada")).toBe("The tip to Ada didn't go.");
    expect(tipEnded({ is: "unanswered" }, 21, "Ada")).toBe("We didn't hear whether your tip to Ada was paid. Check your wallet before you send it again.");
    expect(tipEnded({ is: "unanswered", later: new Promise(() => {}) }, 21, "Ada")).toBe(`We don't know yet. If you pressed Pay, your 21 sats may have gone. If you didn't, nothing was paid. Press "Look again".`);
    expect(tipEnded({ is: "refused", words: null }, 21, "Ada")).toBe("The tip to Ada wasn't finished.");
    expect(tipEnded({ is: "refused", words: "Add sats, then ask again." }, 21, "Ada")).toBe("Add sats, then ask again.");
  });
  it("takes a client's own tipper, whose false doesn't say why", () => {
    expect(tipEnded(true, 100, "this world")).toBe("100 sats went to this world.");
    expect(tipEnded(false, 100, "this world")).toBe("The tip to this world wasn't finished.");
  });
});
