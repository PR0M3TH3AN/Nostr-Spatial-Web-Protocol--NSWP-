# BitBrowser on Windows and Linux, for PC headsets

- **Asked:** 2026-12-23, by the owner, to BitBrowser: can it be ported to the Linux and Windows desktop, built together with the
  Quest version, so that the Index and other PC headsets can play too, with their controllers and the owner's own tools for finger
  placement and the wrist menu.
- **When:** "after the speed tests, lets get quest right first". Nothing starts before the Quest speed tests are done.
- **Who:** BitBrowser; the NSWP builder for the controllers' models, finger poses and wrist menu in the kit.
- **State:** the target since 2026-12-23 (below). The plan is written:
  [every-platform.md](https://github.com/PR0M3TH3AN/BitBrowser/blob/main/docs/plans/every-platform.md). The porting waits for the Quest speed tests.

## The target (2026-12-23)

The owner, after hearing what is below about Linux: "Let Bitbrowser know the best new approach and have it make that our target so we
can build each release on each platform. Build releases on our desktop and push them to GitHub. Don't build on GitHub each time."

- **One engine version for the Quest, Windows and Linux,** on a newer Chromium. Recommended: 162, or 161 if it is ready sooner.
- **Every release is built on the owner's desktop computer** from one commit, and goes to GitHub as one release with a file per
  platform. GitHub builds nothing; it only runs a small rules check.
- **The Quest must not get slower:** the new engine replaces the old one there only after a comparison on the headset.
- **Signing keys stay where they are.** Windows needs Microsoft's build tools, their licence, and perhaps a signing certificate:
  the owner's to decide, asked once, together with whatever else the plan needs from them.

## What is known (read from the code by BitBrowser, nothing built or tried)

- **Windows is closest.** The engine supports PC headsets there and knows the Index and Vive controllers.
- **Linux needs a newer engine, not new engine code** (corrected the same day, see below). Our Chromium 150 has headset support for
  Windows and Android only. Chromium 157, out since 3 November 2026, has it for Linux as well.
- **BitBrowser's own VR menus, windows, keyboard and settings are Android code,** about 100,000 lines. A desktop version needs its own.
- **Hands and finger poses belong to the kit,** so they work in any browser. Today the kit draws a hand on the controller for Quest
  controllers only (`packages/sdk/src/held-hands.ts`). Each new controller needs its own model, poses and wrist menu place.

## Easier ways to Linux (looked up 2026-12-23)

The owner asked: "see if Valve or anyone else has any easier ways to get Linux working", "Like proton for instance? Or a better open
Linux engine or something".

- **Chromium itself: the way to take.** An outside developer brought headset support for Linux into Chromium, with Valve following the
  work. Read in Chromium's source: 157 and 159 build it for Linux, switched off unless started with `--enable-features=OpenXR`. It
  goes through OpenXR, so SteamVR and the open Monado both serve. Valve turned it on for the Steam Frame with SteamOS 0.5.
  Known limits by the developer's list: with NVIDIA's own driver only under Wayland, and from Chromium 161 (planned 19 January 2027);
  a SteamVR fix comes with 162 (planned 2 February 2027). An Index with SteamVR is reported to work by one user, not confirmed.
- **Proton: no.** It carries Windows games' OpenXR to Linux. The one report found of Windows Chromium in it says it froze before VR.
- **Other engines: no.** Mozilla closed headset support on Linux as "won't fix". For Servo nothing found says that it works there.
- **The Steam Frame runs Android apps.** Somebody already runs Wolvic, which BitBrowser is made from, on it; it crashes in some worlds
  and some don't see the controllers. So today's Android BitBrowser may get there with the least work.
- **A Quest as the PC's headset.** WiVRn, open source, streams from a Linux PC to a Quest over Wi-Fi, and Chromium 159 lets it through.
  So a first trial on Linux may need no new headset. Not tried.

What this doesn't change: BitBrowser's own VR menus, windows and keyboard have to be made for the desktop.

Sources: [the Linux work in Chromium and its state](https://github.com/utzcoz/chromium-webxr-linux),
[Valve's developer and users in the Steam Frame forum](https://steamcommunity.com/app/4165890/discussions/1/590690402783379841/),
[SteamOS 0.5](https://vr.org/articles/steamos-0-5-steam-frame-all-users-47-changes-webxr-chromium-157-2026),
[Mozilla's closed entry](https://bugzilla.mozilla.org/show_bug.cgi?id=1310655), [WiVRn](https://github.com/WiVRn/WiVRn).

## The first order, before the plan

The plan changed it: the new engine on the Quest first, then Linux, then Windows, then the Index controllers.

1. A trial on Windows: a plain desktop window, worlds in a PC headset, without the floating VR menus.
2. The Index controllers.
3. Linux, then the full VR menus on both.

Before step 1, one look that needs no build: open one of our worlds in Chrome on Windows with a PC headset. It shows what the kit
still lacks there, for everybody who comes with such a browser.

## Open

- Does the owner have an Index, or a Windows PC that runs a headset, to try it on? Asked when its turn comes.
- What only the owner can do is one list, section 6 of the plan. None of it is needed before the Quest speed tests are done.

## Done looks like

One build run makes the Quest, Windows and, later, Linux versions. Somebody with an Index opens BitPortal in it, walks through a door,
sees their hands on their own controllers with the fingers where they lie, and finds the menu on the wrist. The Quest version is no
slower for it.
