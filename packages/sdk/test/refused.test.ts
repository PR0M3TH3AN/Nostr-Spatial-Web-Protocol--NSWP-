/** What a visitor is told when a headset's own key can't do something (refused.ts; NSWP-10, "A device's own key"). */
import { afterEach, describe, expect, it } from "vitest";
import { NOT_PAID, NOT_PAID_SOON } from "../src/pay-answer.js";
import { BUY_TOO_OFTEN, FROM_YOUR_PHONE, ONE_MOMENT, refusedForNow, refusedWords, tellRefused, tellSlow } from "../src/refused.js";

afterEach(() => {
  tellRefused({ device: false });
  tellSlow(false);
});

describe("the words for a no", () => {
  it("of a Buy pressed too often are the row's two, together", () => {
    expect(BUY_TOO_OFTEN).toBe(`${NOT_PAID} ${NOT_PAID_SOON}`);
  });

  it("are the kit's own anywhere but a headset's own session", () => {
    expect(refusedWords("It couldn't be signed.")).toBe("It couldn't be signed.");
  });

  it("are 'Do this from your phone.' where the signer holds only a device key, or what it said to do", () => {
    tellRefused({ device: true });
    expect(refusedWords("It couldn't be signed.")).toBe(FROM_YOUR_PHONE);
    expect(FROM_YOUR_PHONE).toBe("Do this from your phone.");
    tellRefused({ device: true, words: "Open BitLogin on your phone to post this." });
    expect(refusedWords("It couldn't be signed.")).toBe("Open BitLogin on your phone to post this.");
    // Signed in from the phone itself afterwards: the kit's words again, and nothing of the headset's kept.
    tellRefused({ device: false });
    expect(refusedWords("It couldn't be signed.")).toBe("It couldn't be signed.");
    tellRefused({ device: true });
    expect(refusedWords("x")).toBe(FROM_YOUR_PHONE);
  });

  it("are 'One moment, then try again.' where this site was only asked to slow down, in a headset too", () => {
    expect(ONE_MOMENT).toBe("One moment, then try again.");
    for (const device of [false, true]) {
      tellRefused({ device });
      tellSlow(true);
      expect(refusedWords("It couldn't be signed.")).toBe(ONE_MOMENT);
      expect(refusedForNow()).toBe(true);
      tellSlow(false);
      expect(refusedWords("It couldn't be signed.")).toBe(device ? FROM_YOUR_PHONE : "It couldn't be signed.");
    }
  });
});
