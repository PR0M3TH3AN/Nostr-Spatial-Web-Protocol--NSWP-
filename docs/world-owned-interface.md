# Game-owned interfaces in BitPortal

This is the standard for games that bring their own interface. COMBATRIG is the reference design. Ordinary worlds that use the kit as their whole interface keep the default console behavior. No new door field, permission, event kind or signing authority is required.

## One game, several entrances

A player should be able to bookmark a game, discover it through a door or follow an invitation and still recognize every control. The game owns presentation. The kit provides shared services and a distinct visitor interface. Signing in and opening that interface are independent choices.

1. Serve one web build on one canonical origin. Initialize the same service adapter for a bare URL, a door, a refresh and a direct mission link. Resolve the destination separately. An invitation can select a room and a checkpoint can select a mission. Neither chooses a menu skin or grants authority.
2. Without a specific destination show the game's front page. Preserve explicit destinations and the return path through deployment, results and re-entry. Distinguish a real trip home from a direct visitor exploring Travel. Never fabricate a referring door.
3. Adapt layout to usable space, input and the active XR session. On each device compare the two routes at the same destination. A headset-capable browser starts flat on a direct visit. Place Enter VR next to Fullscreen where supported. Start XR from a user gesture. Only a requested immersive crossing should offer immediate re-entry. Declining or ending XR keeps the same session.
4. A missing signer, unavailable network or slow optional service must leave local play usable. Keep any native platform save adapter behind a host capability. A URL flag must never select a privileged bridge.

## Who owns the screen

Keep a single interface owner and remember the exact game panel, selection, scroll, pause reason and focus separately. One scene, one simulation, one set of input listeners. The Arch is the only control that enters BitPortal's interface. Make it reachable by keyboard, touch and a tracked pointer. Give it an accessible name and a generous hit area clear of game buttons and safe areas. Use the real client mark. In XR expose it on the forearm. Turning a wrist alone only reveals the choice.

| Player action | Visible result | Input and lifetime |
| --- | --- | --- |
| Arrive or start play | Game menu or HUD plus a quiet Arch | No visitor bar, chat, tabs or launch sheet over ordinary play |
| Press the physical key left of 1, or hold two fingers still | The game's menu or pause screen, with the Arch reachable in one action | Handle the summons once. Repeating it backs out or resumes. Keep Shift with that key for the game console |
| Press Escape or use game pause on touch or in XR | Game back or pause, subject to browser fullscreen and pointer lock | Never trap a browser exit or open the visitor sheet as a side effect |
| Activate the Arch | Full visitor interface with its normal tabs, and the game's mark in the Arch's own spot | Hide game panels, HUD, touch controls and interactive XR layers. Release gameplay input, clear held actions and suspend single-player play |
| Use the game mark, close, Escape or back from the visitor interface | Restore the previous game view, including an already paused game, with the Arch back in its spot | Consume dismissal. Restore focus. Require a fresh gesture for pointer capture where necessary |
| Finish a mission, disconnect, receive a message or complete sign-in | Game handles its result or status | No unsolicited switch. If a mission ends under the visitor sheet, return to results instead of stale play |

### The Arch is a toggle

One spot, one press, either way (the owner, 2026-12-14: "I see the arch icon as a toggle"). While the game's interface is up, the Arch shows in its place and look, and opens BitPortal's interface. While BitPortal's interface is up, that same spot shows the game's own mark, and pressing it goes back to the game. The same on the desk, on a phone and on the forearm in a headset. COMBATRIG works this way: its CR mark on desk and phone, its return tile in the headset.

The game's mark takes the Arch's spot only while BitPortal's interface is open, and only to go back: it is never drawn over the Arch or in its look, and never opens anything else. A world without its own interface (the kit's own worlds) keeps the Arch alone. The kit gives this as one call, on the desk, the phone and the arm alike: `controls.worldMenu({ name, icon, press, toggle: true })`, where `press` shows the game's interface again (docs/controls-kit.md, "The world's tile"; in Godot `Nswp.world_menu(name, icon, [], {"press": true, "toggle": true})`). A game on an older kit draws its mark in that spot itself while BitPortal's interface is open, as COMBATRIG does.

Keep the host simulation, network and other players running while one participant has a menu open. Neutralize only that participant's controls. Do not hide the environment or stop headset tracking. Avoid rendering a second active HUD behind the first. Keep a way out even during a loading or error state.

### Two ways to give the game's menu

- **Drawn by the kit (start here).** The game's own tab and rows (`controls.addSection`, `add`), opened by its tile: `controls.worldMenu({ name, icon, tabs })`. The kit draws it the same at a desk, on a phone and on the forearm, so it works in a headset from the first second. The template's example game does this (`src/scenes/game.ts`: Pause, Start over, Sign in; play stops on `menuOpen`). The orchestrator's choice for the example, 2026-12-14: "VR is the point, and the example a builder copies first must work in a headset from the first second."
- **Drawn by the game.** `press` with `toggle: true`, above, for a game with an interface of its own (COMBATRIG). A page the game draws over the view isn't shown in a headset: such a game must still be playable there, by its own panels in the scene or by falling back to tabs the kit draws.

A world with a permanent toolbar and kit-drawn tabs can combine `controls.setPresence("quiet")`, `controls.setPlaying(true)` and `controls.worldMenu({ name, icon, tabs })`. Forge uses this combination with `deskArch: true`. An editor like it, which nobody plays, leaves out the line about where the menu went: `controls.setPlaying(true, { say: false })`. It has direct buttons for its tools and game actions instead of a separate desktop pause screen. The unmodified desktop shortcut acts as the Arch, swapping the workspace for BitPortal. Keep game-first behavior for games with a pause menu. In VR the wrist keeps the world tile beside the arch until BitPortal opens. Hide the workspace and block editing while the sheet covers it. Closing the sheet restores the previous tool.

## Adapter contract

Use the kit's quiet presence and world menu support. Register the game's identity and its own menu action (the SDK calls this worldMenu with press). Route the shared summons to this action, without binding a second gameplay action. Give explicit Arch activation a distinct path to the visitor interface. Close and focus signals must have one owner even when a parent client draws the interface. Test a framed client separately. An engine that only exposes the default console must report this gap before claiming game parity.

Keep the game's own settings, loadout, briefing, pause, results and navigation. Route common controls to the same underlying kit actions where applicable. Avoid duplicate home links, false client chrome, pop-up game pages and parallel login or backup systems. A shortcut for a visitor tab may point out the Arch. It must never open that tab on its own.

## Identity and progress

Offer local guest play immediately. Put a small sign-in or sync action where the player already manages progress: a game's own save or progress screen may carry a Sign in press (the owner, 2026-12-14: "Yes sure. Why not?"; COMBATRIG's Pilot / Saves panel has one). It opens the kit's own sign-in, the same as the You row's, never a form of the game's own, and once they are signed in it goes. It invokes the same trusted signer as the visitor account controls. A direct web visit can use BitLogin as the configured default. Honor a permitted client's signer on arrival. Use only the signer's own authorization surface. The world never draws credential fields, receives secrets or treats arrival metadata as proof of identity.

Read the signed identity before attaching saves. Scope local and encrypted world saves by world and account. Display local, checking, synchronized, conflict or unavailable truthfully. Pull before replacing data. On divergent saves let the player choose, keeping both intact until then. Cancellation leaves the guest in place. Re-check identity on account changes and reject stale callbacks. A direct player must be able to return through a door with the same account and recover the same progress.

## Checks

`trials/game-standard.mjs` in the NSWP repository runs the rows below that a browser can: at a desk, on a phone and in a made-up headset, by real clicks, keys, taps and triggers. By default it checks the reference game, `trials/game-example/game.js` (written as a world writes one, over the Gallery). Give it a world's own build to check that world:

```sh
GAME_DIST=<the world's dist> GAME_ORIGIN=https://<its address> npm run trial -- trials/game-standard.mjs
```

For that, mark the game's interface: `data-nswp-game` on its root and `data-nswp-game-panel="<name>"` on each panel (its front page `front`, its play HUD `play`). A world's own build gets the kit's rows (the arch, the sheet, the tile, the reload) and says which rows read the reference game's own state and were left out. A real headset still needs a person: the last row of the matrix.

A game whose menu the kit draws (its own tabs, `worldMenu({ tabs })`, as the template's example game) needs no marks: a build with no `data-nswp-game` whose world menu has tabs is found by them, and checked by rows of their own. The arrival (the arch quiet, the game's tile beside it, no sheet); the summons opening the game's tab, never BitPortal's, and again putting it away; Escape; the arch opening BitPortal's menu, never the game's tab; the game's tile opening its tab; its Sign in row, if it has one, opening the kit's own sign-in with no password field anywhere; a reload; and on the forearm, the arch and the tile, each opening its own menu there. For the template's example: in a template checkout set `src/scene.ts` to the game, `npm run build`, and give its `dist` as `GAME_DIST`.

With the reference game it is a step of the release gate (`npm run gate`, `trial:game-standard`): a kit change that breaks it stops the release.

## Acceptance matrix

Run each row for a fresh URL and through the client. Record build, device, entry, expected and observed result. Report emulation and hardware separately.

- Desktop, phone portrait and landscape, headset in flat mode and immersive. Compare the same menu options and functionality, then test a deep link, a reload and a return home.
- Open the Arch over a selected contract, gameplay, pause and results. The game's mark is in the Arch's spot while the visitor interface is up, and the Arch is back once it goes. Return by each dismissal method, the game's mark among them. Check focus, pointer lock, held input, hidden layers, no click-through and no duplicate audio or timers.
- Try guest offline, canceled login, a successful sign-in from game UI (the save screen's Sign in press among them), a second device via a door, conflicting progress and account change. Check persistence after restart.
- In a two-player room, have the host open the Arch. Confirm the peer continues to move and the host receives the updated state after closing.
- On a physical headset verify wrist access, controller focus, readable UI and stable frame pacing during repeated switches. A desktop test cannot certify these.
