/** What a visitor is told when a headset's own key can't do something (refused.ts; NSWP-10, "A device's own key"). */
import { afterEach, describe, expect, it } from "vitest";
import { FROM_YOUR_PHONE, refusedWords, tellRefused } from "../src/refused.js";

afterEach(() => tellRefused({ device: false }));

describe("the words for a no", () => {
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
});
