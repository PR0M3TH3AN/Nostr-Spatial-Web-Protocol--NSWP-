# Trials

Scripts that try the real things together on one machine: the local sites, a
sign-in address's local copy, a selling service's sandbox. They are not unit
tests (`npm test` is) and they are not part of `npm run gate`: each needs
something running that the gate doesn't start. They are kept here so they
outlive whichever session wrote them.

Every one uses throwaway keys and pretend sats, signs in nowhere, and sends
nothing to a real relay or a real service unless its first lines say otherwise.
None names a machine: the address is this machine's own on its network
(`LOCAL_HOST` to override).

## What has to be running

| Needed by | What | How |
|---|---|---|
| nearly all | The local sites, over https on the network address | On the owner's machine: a service, always up (below). Anywhere else: `node scripts/serve-local.mjs --lan --https` (docs/local-server.md) |
| anything with a relay | The stand-in relay: `ws://127.0.0.1:4313` and `wss://<this machine>:4314` | On the owner's machine: a service, always up. Anywhere else: `npm run relay` |
| `sandbox-*`, `buy-screen*`, `front-room` | BitUnlock's sandbox at `https://<this machine>:4312` | Its own repository's session runs it |
| `buy-screen*`, `panel` | BitLogin's local copy at port 4311 | The local sites serve its built folder |

**The two services** (on the owner's machine since 2026-11-21, at their
word, so that neither stops with a session or a restart):
`scripts/services/nswp-local-sites.service` and
`nswp-stand-in-relay.service`, copied into `~/.config/systemd/user/` and
turned on with `systemctl --user enable --now <name>`. They run from this
repository's main folder, so they serve what is on `main` and built there.
`systemctl --user status nswp-local-sites` says how one is;
`systemctl --user restart nswp-local-sites` picks up a site's changed
headers; `journalctl --user -u nswp-local-sites -n 50` shows what it said.
Don't start a second copy of either by hand: the ports are taken. The
relay keeps nothing across a restart, so a test listing put on it is gone
after one: run `sandbox-buy.mjs` again to put a fresh one up.

Node's own requests need this machine's certificate: run a trial with
`npm run trial -- trials/<name>.mjs`, which sets it.

## The trials

| File | What it tries |
|---|---|
| `stand-in-relay.mjs` | Not a trial: the relay itself. Checks signatures, keeps the newest of a replaceable event, memory only |
| `stand-in-relay-try.mjs` | That the relay takes an event by one address and gives it back by the other |
| `sandbox-buy.mjs` | A whole purchase against the sandbox: seller, listing, quote, half paid, paid, the receipt read by the kit, a renewal |
| `sandbox-shares.mjs` | The same with shares, every payment held to the kit's own rule. `KEEP=1` leaves the listing registered |
| `buy-screen.mjs`, `buy-screen-run.mjs` | A world built on the kit asking BitLogin's real screen to buy from the sandbox. Sealed: nothing but this machine is reached. Signing in is not done here: give `SIGN_IN=<a module>` whose default export does it, under the rules of whoever may |
| the same, with shares | `LISTING=<a listing with shares>` `CLIENT_SHARE=<a key registered to be paid>` `WANT_ON_SCREEN="for the maker\|for the client"`: the local page that keeps the screen names that key as the client's, in the scripted browser only, and every share must be on the screen before the press |
| `owner-lists.mjs` | A world owner keeps someone out: this checkout's own Gallery (`npm run build` first) with a keeper and `named_only` named in the scripted browsers only, the owner's block list on the stand-in relay, three visitors by name. The one blocked is stopped at the gate and refused at Join; with a kit told nothing of the list he joins, and the others' rooms let him go; a guest is refused where only named people are shown, and one whose kit ignores that is never shown; and a world by invitation, where the invited are let in, a guest is asked to sign in, and someone not invited is kept out at the gate and from the room. No sandbox needed |
| `front-room.mjs` | The front room of a paid world: this checkout's own Gallery (`npm run build` first) with its gate switched on in the scripted browser only, a visitor who holds nothing, a purchase from the sandbox, the gate opening on the receipt, the kit as shipped refusing it, another visitor kept out, and the pass running out with the visitor inside. The sign-in address is a stand-in, and so are relays: BitLogin's own screen is not tried here |
| `room-tip.mjs` | A tip to a person in BitPortal's room, two throwaway visitors, a stand-in for BitLogin's client |
| `panel.mjs` | BitLogin's real panel opening over a local world and closing, desk and phone sizes, signed out |
| `xr-test-look.mjs` | The headset test page loads and sends nothing by itself |
| `xr-test-guided.mjs` | A whole guided run of the headset test with a made-up headset and made-up relays: each step lands, asks, and is sent; the notes are signed and whole. Needs only `npm run build`, nothing running. `LIVE_SHELL=1` also takes the two steps inside BitPortal's page, through the live one, read only |
| `live.mjs` | After a deploy, read-only: every public site is on this kit, the shell is the way in, the real panel opens and closes. The shell keeps the panel's box between openings (`data-kept`): kept is closed, and it is checked that a kept box can't be seen and takes no press |
| `menu-above.mjs` | A framed world stepping its menu aside for a client that has it: this checkout's own Gallery (`npm run build` first) in a frame of a stand-in client on another site, which draws nothing and only speaks the words. A client that answers (the world draws no menu and never fetches it, describes itself, takes a setting, a press and the menu coming and going, and forwards the visitor's few keys), one that never does (the world's own menu), and one that answers late (the world's own is put away). Needs nothing running |
| `menu-client.mjs`, `stand-in-client/` | The client has the menu, both ends together: a stand-in client (a page that frames a world and mounts the menu from this checkout's kit, loaded only by the kit's entries as a client with a copy of the kit would, never by a path into it; no sign-in, no bag, a way home) over this checkout's own Gallery (`npm run build` first). One menu, the client's; the world's tabs in it; who has the keys; a row typed into, a row that copies; a setting changed above; a page that doesn't speak the words; Home with a world that never answers; BitLogin inside VR in a client (the visit `vrway`: only BitLogin's question goes up, first, answered by a real press in the client's menu; in a made-up headset the world's own menu has Wallet, Files and the question, each used, and nothing leaves VR); and the visitor's own music, chosen at the browser's chooser from the client's own row, played by the client's page, who has the keys a moment after the sheet closes (by Escape, by its Close, by its mark) with the menu brought up from its mark as a visitor brings it up; a press outside the sheet closing the menu and reaching nothing in the world; and still playing when the next world comes into the frame, with its playback controls (what is playing on a bar that is moved along, the time running, the song before and after, back and forward, shuffle and repeat, play and pause on the bar, and the same rows in the world's own menu); and a file handed down and a picture handed up (the client's page opens the browser's chooser for the world's "Hang a picture or video" and hands the chosen file down, a file of another kind is refused, and "Take a picture" in the client's menu is saved by the client's page under a name of its own, with every chooser and every save counted in the page that made it). A real mouse and keyboard at places on the screen. Needs nothing running **Six visits, each of which can be run alone:** `node trials/menu-client.mjs` runs them all (about two minutes on a busy laptop, with Chrome drawing on the graphics card, and it says what in fact drew the pages; `--software` draws without the card, in about three and a half, and is wanted too before a kit version), `node trials/menu-client.mjs music file` only those, `--list` names them with what each takes, `--times` says how long each check waited. Each visit's beginning and end are said as it goes. A run stopped from outside says STOPPED, with what ran to its end and the command for the rest, and reports no failed check for it (exit 143, or 3 for a browser that went away; 1 is only ever a failed check). **NOT JUDGED** is a third thing a check can be, counted and printed by name with why: the music visit's "controls/on the world's own page" is a whole world drawn by itself, and drawn without a graphics card on a busy machine it can be too slow for a press to be made at all. That page's own pace is measured (frames in two seconds, time to answer once) and printed; a step that is not so on a page drawing under two frames a second, or taking over three seconds to answer, or a page that never comes up, is not judged, and is neither a pass nor a failure. `--slow-own-page=N` slows that one page N times, to show what it reads as. The visit `covers`: the world is told what of its view the client's marks, bar and sheet cover, measured on both pages at a desk's width and a phone's, with nothing crossing while nothing changes. The visit `show`: the client's menu comes up on a tab at the world's asking, goes to a tab at a real press of the world's own row in it, is moved by nothing else while it is up, is never put away by the asking, and stays down for two seconds after the visitor puts it away. The visit `often`: with the world's description changing four and then ten times a second, twenty presses with a real mouse on a row in the client's menu are twenty presses heard by the world, and the very description said again ten times a second for two seconds makes no row of the client's anew. |
| `menu-above-engine.mjs` | The same as `menu-above.mjs`, for a world made with another engine: a bare page that loads only this checkout's engine script (`npm run build:engine` first), in a frame of a stand-in client. A client that answers (no menu from the first moment; the world's own words in Help and nothing of the visitor's; the menu coming and going told to the engine; the summons forwarded), one that never does, and one that answers late. Needs nothing running |
| `godot-pixels.mjs` | What it costs to bring a picture the page drew into a Godot world, before the console in a headset there is settled: this checkout's export of the Godot example (`npm run build:godot` first, and the local sites service up for Godot's audio worklets), a page's canvas of the console's size drawn afresh and brought in thirty times each of five ways (its pixels as they are, the canvas told it will be read often, two smaller sizes, a PNG). Each step is timed where it happens. A measurement, with no checks: it prints the figures. Not a headset's |
| `menu-soon.mjs` | How soon a world's own menu is there, by how the world is opened: this checkout's Grove (`npm run build` first), seven loads each by itself, under a page that has the menu and says so at once, under a page that says nothing, and under one that says it hasn't. Says the middle of each and what the wait (`MENU_WAIT_MS`) costs. Holds only to what is the kit's doing: an answer heard inside the wait means no menu of the world's own at any moment; silence means the world's own, and no sooner than the wait. The cost itself is compared only on a quiet machine, and on a busy one is printed as "not judged". Needs nothing running |
| `menu-cost.mjs` | What the client's menu costs: the Gallery, the Grove (`npm run build` first) and the Godot example (`npm run build:godot` first), each in a frame of a page that says nothing (the world draws its own menu) and of the stand-in client (the client draws it). Frames a second in the world's page, each page's main-thread work, the words that cross and their size, how soon the menu is there, what each page holds, and every file the world asked for, with the menu down and up. Draws with this machine's own graphics card; `--uncapped` for as many frames as it can, `--once`, `--only=gallery`, `--out=file.json`. It measures and judges nothing: it fails only if a visit never came up. The result of 2026-11-23 is `docs/plans/the-clients-menu-cost.md` |
| `presses-handed-over.mjs` | Four more presses, and whether the page above can do the browser's part and hand the result over: choosing a file (the frame's own chooser, then a file chosen above and handed down, 64 MB too), saving a picture (the frame's own save, then a picture handed up and saved above), and sharing the screen (the frame asking, as the shell allows it and with `display-capture`, then the page above sharing and handing the picture down over a connection). Two made-up sites served by the script; nothing is run inside either page. `xvfb-run -a -s "-screen 0 1280x900x24" node trials/presses-handed-over.mjs --shown` photographs the browser's own screen chooser, which is part of no page. The result of 2026-11-23 is `docs/plans/the-clients-menu-handed-over.md` |
| `godot-hands.mjs` | Moving in a headset in a Godot world, on the flat page: the Godot example (`npm run build:godot` first) is handed hands this script makes up (where each stick is, where the hand is, the way it points), since no scripted browser can be in a headset in a Godot world. From there on it is the same code as in a headset: the kit says what the hands mean (`NSWP.hands`) and the add-on's visitor does it. Casual: notch turns, the ring where a hand points, the step, no step at the sky, a step back, a step's reach and its pace, a door lit. Intense: a smooth walk and turn. It can't show a real controller, the fade, or the hands drawn. Needs the local sites service, for Godot's two worklets |
| `move-note.mjs` | Intense by default in a headset (the owner, 2026-12-11), in the made-up headset in the Gallery (`node scripts/build-sites.mjs gallery` first): a new visitor walks and turns smoothly; the first time, the menu comes up at the note with "Move in steps instead" and "Keep moving smoothly"; left alone it goes after about 15 s and intense is kept; the next visit shows no note; the steps press gives steps, notched turns and the fade, kept; a visitor who chose casual before stays casual with no note. Sealed. Rows pressed through the test hook. | 12 checks, 1 picture (`move-note.png`) |
| `godot-leave-vr.mjs` | A headset session in a Godot world, with a made-up headset put in the page (`npm run build:godot` first): the example comes up, is offered "Enter VR" and asks the headset for a session. **No session starts** (Godot needs WebXR Layers, which the made-up headset lacks), and the trial says so; where one does, the menu button brings the console up and the visitor stays in the session. Written for the stopgap, when that button left the session |
| `godot-menu-sheet.mjs` | The headset's menu in a Godot world, on the flat page with hands this script makes up (`npm run build:godot` first, and the local sites service at the Foundry's port for Godot's audio worklets): the engine script's one picture, 1.0 m wide with the bar, its rows lit as the flat menu's hover, a tab pointed at and pressed, a stick pushed while pointing that doesn't move the visitor, Close. |
| `headset-menu-same.mjs` | The headset's menu is the flat menu, drawn again: every tab of the Gallery, the Grove and the Arcade (`npm run build` first), at a desk, at a phone's width (the wrist's layout) and with larger text, each box of the flat menu as the browser lays it out held to its twin in the kit's own layout (`menu-drawing.ts`) within 2 px. `--pictures` saves every desk tab both ways, in SHOTS. |
| `menu-in-headset.mjs` | The headset's menu in the Gallery (`npm run build` first), in a made-up Quest 3, every press a real controller's trigger through the world's own select: the flat menu's tabs, 1.0 m wide with the bar, a tab pointed at coming forward 3.5 cm and pressed, a row pressed, a key on the bar, a stick scrolling a long tab without moving the visitor, nothing coming forward with movement turned down, a typed row on the kit's keyboard, a song's bar pressed along, the chat panel beside the sheet, a file row out of VR and back, Close. |
| `hands-over-menu.mjs` | The visitor's own hands are never under the menu in a headset: this checkout's Gallery (`npm run build` first) in a made-up headset, each hand as a controller and as a tracked hand held at nine places across the console at three distances, reached past it, over the wrist's console and over the Menu button. The view is taken with the menu and with it taken out; one pixel of a hand lost to the menu fails the place. What is drawn of a hand is painted one flat colour for the count, keeping its own place in the order of drawing. Each run turns one hand back to the old way and expects it covered. Also says how much of the lit row shows past the hands. Not a headset |
| `vr-way.mjs` | BitLogin inside VR, the VR way: this checkout's own Grove (`npm run build` first) with a stand-in for BitLogin's signer that says the visitor chose it (`state.vr`). You says "Use BitLogin inside VR: on"; a careful ask (saving a file) comes back as BitLogin's question on its own tab, "BitLogin asks", in its words and amounts, with no window; the yes isn't there for 0.9 s, and a real mouse press on it afterwards reaches the signer no sooner than that; BitLogin's words where it says no are said, and its own page offered; in a made-up Quest 3 the same ask leaves the session as it was, with the question in the headset's menu; the wallet's tab with what it holds, Receive drawn as a code to scan (its finder read back from the canvas) and claimed, and a file opened on the Files tab; and "Use BitLogin inside VR: on" pressed sends `vrOff`. Needs nothing running |
| `allow-in-vr.mjs` | BitLogin's Allow answered in VR, from a world's press (docs/backlog/allow-in-vr.md): this checkout's own Grove (`npm run build` first), in a made-up Quest 3 entered by a real mouse press, signed in as an account that hasn't let the world `items`; the press is the dart blaster's tile in the Bag. Three runs against a stand-in signer: no `allowInVr` (the window, out of VR, no `allow` sent); `allowInVr` and `refused` (the window at once, out of VR); `allowInVr` and `confirm` (the card in the headset's menu, once, no window, the session going on; Allow after the guard sends `confirmed` as account 1, the next `state` is taken, and the blaster is in their bag, still in VR). Nothing goes to the frame for the Allow before the press. Sealed (`SEALED`, `NO_ICE`). |
| `press-pose.mjs` | A held thing stays held through every press of the menu (docs/backlog/hand-stuck-pointing.md): this checkout's own Grove (`npm run build` first), in a made-up Quest 3 entered by a real mouse press, the dart blaster in the right hand. Every tab, the Sound tab's Effects row and each key on the bar that stays in VR pressed with a controller's trigger through the world's own select, first with the free left hand, then with the right; after each, the right hand closed round the blaster by its grip, its controller not drawn. Then a Quest's own prompt over the session (blurred, the controllers taken) and given back, the second time the left first: the blaster back in the right hand, closed round it. Sealed; the relays are the script. |
| `arm-place.mjs` | Where the arch and the menu on the arm sit, aligned with the arm (docs/backlog/headset-menu-on-the-arm.md, "Built (2026-12-11): aligned with the arm"): this checkout's Gallery (`node scripts/build-sites.mjs gallery` first) in the made-up Quest 3, the grip worked out from the ray and Meta's Touch Plus offset here. Held as a controller is: nothing; palm up and thumb up with the back seen: the arch flat on the face seen; the menu opened, palm up, turned across the body to read, and a watch checked: its normal within 3° of the forearm's, its lower edge along the forearm 11 to 17 cm from the wrist, beside it, at 0.3 size, words upright. Sealed. | 5 pictures (`arm-place-*.png`) |
| `portal-water.mjs` | A portal window's water: this checkout's own Grove (`npm run build` first), standing in front of a door whose preview is shown. The water moves where glass (the same window, its water off) doesn't; a ripple changes it most near where it was asked, against the water's own change over the same time; with Motion off the water is still, and a ripple is a brightening near its point that fades; and what it costs, as frames drawn in four seconds with the door filling much of the view, water against glass. Pictures to SHOTS. Needs nothing running |
| `panel-pointer.mjs` | The client's panel over a world that holds the pointer: this checkout's Gallery (`npm run build` first) framed by a stand-in client that draws a box for the sign-in address's panel and says it is up, with a real mouse and real keys. Moving the intense way the world holds the pointer; M brings its menu up; a row asks for the panel; the menu steps aside. With no Escape pressed the world must not hold the pointer, the visitor must not walk or turn with W held and the mouse moved, and a press beside the panel must take no pointer; with the panel away one press on the view gives the world the pointer again. The same with the panel coming up while the menu is down and the pointer held; and under a client that has the menu, with its two words (the menu gone, the panel up) said in each order. A last round of each makes the browser slow to give the pointer on purpose (every asking held back 150 ms), so the pointer is given with the panel, or the world's own menu, already up: it must be let go at once. The asking is said by the trial's own row (the sign-in address is refused here); everything after it is the kit's. Can't show full screen, nor that a press at the panel reaches the panel: a scripted mouse goes to a place on the screen whoever holds the pointer |
| `bag-asks-nothing.mjs` | A thing's model is fetched on looking in a bag, and not before: this checkout's Gallery (`npm run build` first) opened by itself, a made-up visitor whose bag holds one real thing (the dart blaster), this script as the relay, and a file host that counts every request. No request of the thing's host, and no asking for any tile's or card's picture, on arriving with the menu down for ten seconds, nor with the menu brought up by its key and gone round other tabs with the mouse; on the Bag tab the thing's file is asked for and it is drawn on its tile. A second tab of the world's own counts each asking of a tile's picture and each drawing of a card, and shows the counting counts. Fails on kit 0.88.0, where a tab laid out only to be measured asked for its tiles' pictures |
| `arcade-bar.mjs` | The Arcade's bar on a phone: this checkout's Arcade (`npm run build` first), which asks for the kit's quiet form, opened as a phone (a touch screen, real taps) and at a desk. On the phone the bar is there with every key on top at its middle, a tap on a key is a press of it, the corner mark stays and the world's card and Menu button are away, what the menu covers counts the bar, the sheet's foot stands above the bar, and "Keep this tab on your bar" is offered; at a desk quiet is as it was, with no bar and no pin row. Fails on kit 0.89.0. Needs nothing running |
| `menu-rows.mjs` | The row typed into and the row that copies, and a press outside the sheet closing the menu and reaching nothing of the world's view, as the kit's own menu draws them: this checkout's own Gallery (`npm run build` first), two rows added through its test hook, a real keyboard. What is half typed stays while the menu is drawn again; nothing is given before the press; nothing is kept after. Needs nothing running Words said for a moment with the menu up are in a strip of the sheet's own, between its rows and its foot, at a desk's width and a phone's: always there, one line high, one line showing, over nothing that can be pressed, with every row where it was (checked by where things are, with one, two and three lines said). Words too long for one line are shown whole, on up to four, with the sheet kept its size and the room taken from the foot of the rows' own scrolling area: checked for three of the kit's long lines and for its longest, found from the code as the trial runs. With the menu down they are at the lower left, and a line moved with the menu doesn't come in a second time The sheet is one size on every tab: every tab is gone to in turn, at a desk's width and a phone's, and the sheet, its strip of tabs and its foot must be in the same place to the pixel; a tab longer than the screen makes the sheet all it is let be and scrolls inside it; a tab added while the menu is up makes it grow once. Its tabs are measured ahead, with the menu down: a tab added then, or a change of the window's width, is measured in an idle moment with nothing pressed, the menu comes up with nothing left to measure, and nothing is measured while a key is held. The sheet never lies over the row at the top: at seven sizes of window, wide short ones and a phone on its side among them, on every tab the sheet's box and the box of each thing at the top (the world's card, the Menu button, Full screen, who you are signed in as, the quiet mark) must not meet, the strip must still be in the same place on every tab, and where the window is too short for both, what the sheet would lie over is out of sight while it is up and back when it goes. A press made while the menu is told to draw again is still a press; what changed is drawn once the press is over; a press that never ends, is cancelled, or loses the keys is not waited for; and a bar moved along meanwhile goes where it is put. The same with the space bar on a row that has the keys, from a real keyboard: the press is one press, what changed is drawn once the bar is up, and a bar never let up is not waited for, put down once or held as a keyboard holds a key (saying so again and again). With the menu changing four and then ten times a second, twenty presses with the mouse on one of its rows are twenty presses. Drawn with the graphics card (`--software` draws without) |
| `presses-from-above.mjs` | Which things a framed world can do from a press on the page above it, and which need a press in its own page: a headset session, the pointer, the microphone, sound, copying and reading what was copied, filling the screen, a window (in a second Chrome with its window blocker on), and a pointer the world holds as the menu comes up and goes. Two made-up sites served by the script; needs nothing running. The result is `docs/plans/the-clients-menu-presses.md` |

## Pages for a real device (`trials/pages/`)

Some things can't be asked of a scripted browser on this machine: what a
headset's own browser does, say. For those there is a page, for a person to
open on the device and read out.

- **Where they are:** `trials/pages/<name>/`, an `index.html` with its own
  files beside it. No script is written into the page (a world's content
  rules refuse one). It fetches nothing from another site, sends nothing and
  keeps nothing.
- **How one is reached:** the local service
  (`node scripts/serve-local.mjs --lan --https`) answers it under the
  Gallery's local copy, at `/trial-pages/<name>/`, with the Gallery's own
  headers. So the page runs under the rules a world's page runs under. No
  other site's local copy answers, and the service prints each page's
  address as it starts.
- **Never deployed.** A page is read from `trials/pages/` as it is asked for
  and never copied into a `dist/`: a file in a served build could go out
  with the next deploy. A test the gate runs
  (`packages/core/test/trial-pages.test.ts`) fails if any site's build
  carries one, or if what builds or deploys names the trials.

| Page | What it asks |
|---|---|
| `quest-picture/` | Whether this browser can turn a page's own elements into a picture a headset's scene could show: makes one of a stand-in menu, checks the page may read it and the graphics card takes it, and says "Yes." or "No." with the step that failed and how long it took. For the owner's Quest (`docs/plans/headset-menu.md`). In Chrome on this machine: yes |

## Rules

- **A trial routes every request and every WebSocket, and lists what was asked for.** Routing pages and files
  is not enough: a world opens relays by WebSocket, which a route for requests doesn't see. A trial that says
  nothing else is reached answers every socket itself (`ctx.routeWebSocket`), with the relay's "nothing more"
  to each request and nothing else, and prints which addresses were asked for. (`menu-above.mjs` and
  `menu-rows.mjs` went onto `main` on 2026-11-23 with their sockets unrouted. Nothing was asked for in any
  run, but nothing would have stopped it.)
- **A trial answers a routed request with `fulfill(route, …)` from `lib.mjs`, never `route.fulfill` itself.**
  A host answers a HEAD with headers alone; Playwright's `route.fulfill` hands the page whatever body it is given,
  HEAD or not, and the kit's freshness check asks for the page and its script with HEAD a moment after a world
  starts. A server of a trial's own that throttles what it sends (a slow link) answers a HEAD with headers alone
  too, before anything goes down its pipe. (On 2026-12-09 the Cathedral's slow-link trial sent a second whole
  `app.js` to the freshness check, holding its link from about 4 s to 8 s.)
- **A trial about presses or keys never runs anything inside the page it is
  asking about.** A scripted call into a page counts there as the visitor's own
  press, and so does the call a scripting tool makes to find a button
  (Playwright's `evaluate`, and every `locator` action or wait). Such a trial
  then passes wrongly: everything looks allowed. Learnt on 2026-11-23, when the
  first two runs of `presses-from-above.mjs` said a framed world could start a
  headset session from a press above it. So:
  - press with a mouse at a place on the screen (`page.mouse.click(x, y)`) and
    with keys (`page.keyboard`), as a person does;
  - have each page read what to try from its own address, and say what
    happened on its console; read only that (`page.on("console")`);
  - have the page say whether the browser counts it as pressed
    (`navigator.userActivation.hasBeenActive`) before anything is pressed, and
    fail the run if it already does;
  - know what a scripted browser can't show at all: its window blocker is off
    unless turned back on (`ignoreDefaultArgs: ["--disable-popup-blocking"]`),
    a scripted Escape doesn't reach the browser's own handling (leaving
    fullscreen, ending a held pointer), and a scripted mouse goes to a place on
    the screen whatever holds the pointer. Those need a person.
- A trial that would make an account, type a password, or publish anything
  says so in its first lines, and is not run without the owner's word.
- **A check on a page too slow to judge says so, and is counted.** Where a
  check can be false only because the page it asks about was too slow (a
  whole world drawn without a graphics card, on a busy machine), the trial
  measures how fast that page is, and prints the check as NOT JUDGED with
  those numbers: never as a pass, and never as a failure that a reader has
  to explain away from the trial's comments. A reader at a load of 16
  should know from the output what a red line means. `menu-client.mjs` and
  `menu-rows.mjs` do this.
- **A sealed trial resolves nothing but what it serves.** Launch with `SEALED(...hosts)` from `lib.mjs`: every
  name refused but the hosts given, the ones the trial serves for real (`SEALED(HOST)`, `SEALED("127.0.0.1")`).
  A trial that routes its page gives none. Without its own host there, a page served on `127.0.0.1` doesn't load
  (nswp-agents D286). `ctx.addInitScript(NO_ICE)` tells the page's rooms to ask nowhere for TURN servers (only on
  a local address), so such a trial can check that nothing was asked of anywhere: `room-heads.mjs` does.
  Every launch is sealed, in the call itself: `npm test` runs `scripts/check-trials-sealed.mjs`, which fails on
  one that isn't. A trial that launches Firefox or WebKit too uses `SEALED_LAUNCH(type, opts, ...hosts)`, the
  same for any engine. A trial with `--disable-features` of its own names `WebRtcHideLocalIpsWithMdns` in it.
  Importing `lib.mjs` also watches every context a trial's browser makes (`sealContext`): a WebSocket off this
  machine that carries a frame (one opened in a worker, which `routeWebSocket` doesn't see, among them) stops the
  trial at once, exit 3, and those the seal refused are listed at the end. It answers no socket itself, because:
- **A routed socket presses its page.** Any `routeWebSocket` on a context, even one that only closes the socket,
  makes the page that opened it count as pressed (`navigator.userActivation.isActive`), with no input at all, for
  as long as its sockets are answered. A trial about presses routes no socket of the page it presses in: the seal
  keeps them off the network. menu-client's launch visit failed this way from 2026-12-04, when the room began
  joining on arrival.
- **A trial with two or more pages that judges motion runs on the GPU or says its frame rate.** In software two
  pages draw 4 to 5 frames a second (nswp-agents D286), too few to judge how anything moves. Measure each page with
  `drawRate(page)` from `lib.mjs`, print it with the results, and below `MOTION_FPS` say NOT JUDGED rather than
  failed: `others-steps.mjs` does.
- A trial found failing is fixed or deleted, not left: a folder of scripts
  nobody trusts is worse than none.
- What a trial proved goes in the plan it belongs to, with the date and who
  ran it. "Passes here" is not "works live".
