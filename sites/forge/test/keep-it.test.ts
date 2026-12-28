import { expect, it, vi } from "vitest";
import { KeepIt, OWN_ANSWER_MS } from "../src/keep-it.js";

/** One browser over several visits, that gives `answer` after `ms`. */
function browser(answer: boolean | "never" | "throws", ms = 5) {
  const kept = new Map<string, string>();
  let time = 0;
  const shelf = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const persist = vi.fn(async () => { time += ms; if (answer === "throws") throw new TypeError(); if (answer === "never") return new Promise<boolean>(() => {}); return answer; });
  return { persist, visit: () => new KeepIt({ persist, persisted: async () => false }, shelf, () => time) };
}
const settle = () => new Promise((r) => setTimeout(r));

it("asks at the first press once something is kept, and once a visit", async () => {
  const b = browser(true), page = b.visit();
  await page.press(false);
  expect(b.persist).toHaveBeenCalledTimes(0);
  await page.press(true); await page.press(true);
  expect(b.persist).toHaveBeenCalledTimes(1);
  await b.visit().press(true);
  expect(b.persist).toHaveBeenCalledTimes(1);
});

it("asks in the press itself, before anything is waited for", () => {
  const b = browser(true);
  void b.visit().press(true);
  expect(b.persist).toHaveBeenCalledTimes(1);
});

it("never asks a person twice: after their no, or with the question left standing", async () => {
  for (const b of [browser(false, OWN_ANSWER_MS), browser(false, 4000), browser("never")]) {
    void b.visit().press(true); await settle();
    void b.visit().press(true); await settle();
    expect(b.persist).toHaveBeenCalledTimes(1);
  }
});

it("asks a browser that answers by itself again at the next visit, not in this one", async () => {
  const b = browser(false, OWN_ANSWER_MS - 1), page = b.visit();
  await page.press(true); await page.press(true);
  expect(b.persist).toHaveBeenCalledTimes(1);
  await b.visit().press(true);
  expect(b.persist).toHaveBeenCalledTimes(2);
});

it("passes over a browser without it, one that throws, and a full shelf", async () => {
  const none = { getItem: () => null, setItem: () => { throw new DOMException("", "QuotaExceededError"); }, removeItem() {} };
  await new KeepIt(undefined, none).press(true);
  await new KeepIt({ persist: async () => true, persisted: async () => false }, none).press(true);
  await browser("throws").visit().press(true);
});
