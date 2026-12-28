import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKING_PAID } from "../src/pay-answer.js";
import { createControls } from "../src/ui/model.js";
import { rowHere, sayOfWindow } from "../src/ui/row-here.js";
import { askAnswerFirst, askedName, askWindowHeld, askWindowOpened, createListHold, ROW_DONE_MS, ROW_GUARD_MS, type RowHandle, type RowWindow } from "../src/ui/row-now.js";

/**
 * A row that waits (ui/row-now.ts): the row somebody pressed says itself how it stands, in its own place: BitLogin is
 * asking, it is being done, it is done, it failed, or nobody knows. The windows are stand-ins; nothing is asked or paid.
 */
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const page = (o: Partial<RowWindow> = {}) => {
  let gone: () => void = () => {};
  let up = true;
  const front = vi.fn();
  const win: RowWindow = { name: "BitLogin", money: false, front, still: () => up, whenGone: (fn) => ((gone = fn), () => {}), ...o };
  return { win, front, close: () => ((up = false), gone()) };
};
const world = (act: () => void = () => {}) => {
  const c = createControls({ title: "A world" });
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  let label = "Follow Ada";
  const pressed = vi.fn(act);
  c.add({ id: "follow", section: "people", label: () => label, act: pressed }, { id: "other", section: "people", label: "Something else", act: () => {} });
  c.rowsNow!.seenBy((id) => id === "follow");
  const row = () => c.view().sections.flatMap((s) => s.items).find((i) => i.id === "follow")!;
  const press = async (id = "follow") => (c.run(id), pass(0));
  return { c, said, row, press, pressed, rename: (to: string) => (label = to) };
};
beforeEach(() => void vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a row whose press opened BitLogin's window", () => {
  it("says so in its own place, and Show it brings the window back once its moment is over", async () => {
    const p = page();
    const w = world(() => askWindowOpened(p.win));
    await w.press();
    expect(w.row().now).toEqual({ is: "asking", words: "BitLogin is asking", small: "", buttons: [{ label: "Show it", main: true }], ready: false, was: "Follow Ada" });
    // Whoever draws no more than a label shows the same words, and what a press does.
    expect(w.row().label).toBe("BitLogin is asking · Show it");
    w.c.rowsNow!.press("follow", 0);
    await w.press();
    expect([p.front.mock.calls.length, w.pressed.mock.calls.length]).toEqual([0, 1]);
    await pass(ROW_GUARD_MS + 20);
    expect(w.row().now!.ready).toBe(true);
    await w.press();
    expect([p.front.mock.calls.length, w.pressed.mock.calls.length]).toEqual([1, 1]);
  });

  it("offers no Show it where a window can't be brought to the front", async () => {
    const w = world(() => askWindowOpened(page({ front: null }).win));
    await w.press();
    expect(w.row().now!.buttons).toEqual([]);
  });

  it("is as it was once the window has gone, and of a payment says that it is being checked", async () => {
    const p = page();
    const w = world(() => askWindowOpened(p.win));
    await w.press();
    p.close();
    await pass(700);
    expect(w.row()).toMatchObject({ label: "Follow Ada" });
    expect(w.row().now).toBeUndefined();

    const m = page({ money: true });
    const v = world(() => askWindowOpened(m.win));
    await v.press();
    m.close();
    await pass(0);
    expect(v.row().now).toMatchObject({ is: "working", words: CHECKING_PAID, buttons: [] });
    await pass(ROW_GUARD_MS + 100);
    await v.press();
    expect(v.pressed).toHaveBeenCalledTimes(1);
  });

  it("offers to open one the browser held back, by a press that is the row's own again", async () => {
    const w = world(() => void askWindowHeld("BitLogin"));
    await w.press();
    expect(w.row().now).toMatchObject({ is: "held", words: "Follow Ada", small: "The browser held the window back.", buttons: [{ label: "Open BitLogin", main: true }] });
    await pass(ROW_GUARD_MS + 20);
    await w.press();
    expect(w.pressed).toHaveBeenCalledTimes(2);
    // A press on something else, and it is offered no more.
    await w.press("other");
    expect(w.row().now).toBeUndefined();
  });

  it("goes on offering it when whoever asked hears no yes for want of a window, and says no more", async () => {
    for (const [end, left] of [[(row: RowHandle) => row.no("Not paid.", "21 sats"), ""], [(row: RowHandle) => row.clear(), undefined]] as const) {
      let row!: RowHandle;
      const w = world(() => {
        row = w.c.rowsNow!.here();
        row.working("Asking BitLogin…");
        askWindowHeld("BitLogin");
      });
      await w.press();
      expect(end(row)).toBe(left);
      expect(w.row().now).toMatchObject({ is: "held", buttons: [{ label: "Open BitLogin", main: true }] });
      // Opened after all: what comes of it is said as ever.
      await pass(ROW_GUARD_MS + 20);
      w.pressed.mockImplementation(() => void w.c.rowsNow!.here().no("Not paid."));
      await w.press();
      expect(w.row().now).toMatchObject({ is: "no", words: "Not paid." });
    }
  });

  it("answers a press elsewhere for BitLogin with the window that is up", async () => {
    const p = page();
    const w = world(() => askWindowOpened(p.win));
    let first = false;
    w.c.add({ id: "pay", label: "Pay", act: () => void (first = askAnswerFirst()) });
    await w.press();
    await w.press("pay");
    await pass(100);
    expect([first, p.front.mock.calls.length, w.said.at(-1)]).toEqual([true, 1, "Answer BitLogin first."]);
    p.close();
    await w.press("pay");
    expect(first).toBe(false);
  });

  it("speaks for the row, so the line isn't said as well; and it is where nothing asks", async () => {
    const w = world(() => (askWindowOpened(page().win), sayOfWindow(w.c, "A window has opened.")));
    await w.press();
    expect(w.said).toEqual([]);
    const v = world(() => sayOfWindow(v.c, "It is asking, here."));
    await v.press();
    expect(v.said).toEqual(["It is asking, here."]);
  });

  it("calls BitLogin by its name, and any other sign-in address by its own", () => {
    expect([askedName("bitlogin.network"), askedName("signin.example"), askedName("evil.example")]).toEqual(["BitLogin", "signin.example", "evil.example"]);
  });
});

describe("what came of a press, said on its row", () => {
  it("done stands four seconds, and a press meanwhile is the row's own", async () => {
    const w = world(() => w.c.say(rowHere(w.c).done("You follow Ada.")));
    await w.press();
    expect([w.row().now, w.said]).toMatchObject([{ is: "done", words: "You follow Ada." }, []]);
    await pass(ROW_GUARD_MS);
    await w.press();
    expect(w.pressed).toHaveBeenCalledTimes(2);
    await pass(ROW_DONE_MS);
    expect(w.row().now).toBeUndefined();
  });

  it("failed stays until they press: OK puts it away, Try again does it once more", async () => {
    const again = vi.fn();
    const w = world(() => void rowHere(w.c).failed("Nothing was changed.", again));
    for (const [n, times] of [[0, 0], [1, 1]] as const) {
      await w.press();
      await pass(60_000);
      expect(w.row().now).toMatchObject({ is: "failed", words: "That didn't work.", small: "Nothing was changed.", buttons: [{ label: "OK" }, { label: "Try again", main: true }], ready: true });
      w.c.rowsNow!.press("follow", n);
      expect([w.row().now, again.mock.calls.length]).toEqual([undefined, times]);
    }
  });

  it("nobody knows: it stays, and offers to look, never to do it again", async () => {
    const look = vi.fn();
    const w = world(() => void rowHere(w.c).unknown("Your 21 sats may have gone.", look));
    await w.press();
    await pass(60_000);
    expect(w.row().now).toMatchObject({ is: "unknown", words: "We don't know yet.", buttons: [{ label: "OK" }, { label: "Look again", main: true }] });
    await w.press();
    expect([look.mock.calls.length, w.pressed.mock.calls.length, w.row().now]).toEqual([1, 1, undefined]);
  });

  it("is said as a line, whole, where the row isn't in sight, and never of somebody else", async () => {
    const w = world();
    let ada = true;
    const row = rowHere(w.c, "elsewhere", () => ada);
    expect(row.done("You follow Ada.", "You follow Ada. Anyone can see who you follow.")).toBe("You follow Ada. Anyone can see who you follow.");
    const mine = rowHere(w.c, "follow", () => ada);
    expect(mine.unknown("Look before you try again.", () => {})).toBe("");
    ada = false;
    expect(w.row().now).toBeUndefined();
  });

  it("belongs to the row they pressed, also where that one presses another", async () => {
    const w = world(() => void w.c.run("sign-in"));
    w.c.add({ id: "sign-in", label: "Sign in", act: () => askWindowOpened(page().win) });
    await w.press();
    await pass(0);
    expect(w.row().now?.is).toBe("asking");
  });
});

it("a list that moved under a finger takes no press for 0.9 seconds", () => {
  const hold = createListHold();
  expect(hold.held).toBe(false);
  hold.moved();
  vi.advanceTimersByTime(ROW_GUARD_MS - 1);
  expect(hold.held).toBe(true);
  vi.advanceTimersByTime(1);
  expect(hold.held).toBe(false);
});
