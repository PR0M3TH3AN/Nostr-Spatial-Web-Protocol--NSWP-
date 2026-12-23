# BitBrowser on Windows and Linux, for PC headsets

- **Asked:** 2026-12-23, by the owner, to BitBrowser: can it be ported to the Linux and Windows desktop, built together with the
  Quest version, so that the Index and other PC headsets can play too, with their controllers and the owner's own tools for finger
  placement and the wrist menu.
- **When:** "after the speed tests, lets get quest right first". Nothing starts before the Quest speed tests are done.
- **Who:** BitBrowser; the NSWP builder for the controllers' models, finger poses and wrist menu in the kit.
- **State:** asked, waits.

## What is known (read from the code by BitBrowser, nothing built or tried)

- **Windows is closest.** The engine supports PC headsets there and knows the Index and Vive controllers.
- **Linux needs new engine code.** This Chromium has headset support for Windows and Android only.
- **BitBrowser's own VR menus, windows, keyboard and settings are Android code,** about 100,000 lines. A desktop version needs its own.
- **Hands and finger poses belong to the kit,** so they work in any browser. Today the kit draws a hand on the controller for Quest
  controllers only (`packages/sdk/src/held-hands.ts`). Each new controller needs its own model, poses and wrist menu place.

## The order BitBrowser suggested

The owner has heard it, and hasn't confirmed it step by step.

1. A trial on Windows: a plain desktop window, worlds in a PC headset, without the floating VR menus.
2. The Index controllers.
3. Linux, then the full VR menus on both.

Before step 1, one look that needs no build: open one of our worlds in Chrome on Windows with a PC headset. It shows what the kit
still lacks there, for everybody who comes with such a browser.

## Open

- Does the owner have an Index, or a Windows PC that runs a headset, to try it on? Asked when its turn comes.

## Done looks like

One build run makes the Quest, Windows and, later, Linux versions. Somebody with an Index opens BitPortal in it, walks through a door,
sees their hands on their own controllers with the fingers where they lie, and finds the menu on the wrist. The Quest version is no
slower for it.
