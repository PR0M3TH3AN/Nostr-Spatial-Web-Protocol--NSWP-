# What changed

Newest first. Version numbers are the spec's. Section numbers (§) are `spec.md`'s.

## Next

- **Other people's footsteps are heard** (SDK `presence.ts`; `sound.ts`, `stepFrom`; `sound-store.ts`, `OTHERS_STEPS`, `stepsHeard`, `stepHeardFrom`; docs/controls-kit.md, Sound; docs/backlog/game-worlds-kit-gaps.md, the seventh ask of 2026-12-04). Before, a visitor heard only their own steps. Now each person walking makes a step each stride, from where they are: quieter and duller the further off, to their side, at the visitor's effects volume, and in the place's room. Only the nearest four walking within 15 metres are heard, so a full hall costs what four people do; none from someone seated or standing still, or whose voice the visitor muted.
- **`mayFetchUnasked` is exported** from `nswp-sdk` and `nswp-sdk/ui`: whether an address someone else wrote (a picture, a site) may be fetched with nobody's press, by the kit's one rule (NSWP 1141), for a client's own page and a maker's code.
- **Keeping up says the template's new update words** (docs/keeping-up.md; the kit's plugin, `keep-up-with-the-kit`; template PR 215). One order ending with the commit, a second update going on over the first one's uncommitted output, the rules `RULES.md` has new or changed named by their headings, `git checkout HEAD -- <path>` to put a staged file back, and `node scripts/update.mjs --check --exit-code` (10 where there is something to take in) for a script.
- **A place can sound like the room it is** (core `acoustics.ts`: `cleanAcoustics`, `acousticsProblems`, `roomImpulse`, `measuredDecay`; SDK `room-echo.ts`, `createRoomBus`; `sound.ts`: `acoustics`, `room`, `setAcoustics`, `DRY_CUES`, the "Room echo" row and `echo` in the visitor's levels; `presence.ts`; settings `sound.echo` and menu state `echo`; `WorldConfig.acoustics` and `kit.acoustics()` in our worlds; `NSWP.menu`'s `acoustics` for engines; docs/controls-kit.md, "The room's echo"; docs/other-engines.md; protocol/02-doors.md, NSWP-03, NSWP-11; trials/room-echo.mjs). A world says `"acoustics": { "reverb": { "decay": 4.5, "wet": 0.35 } }` in its world.json, and its cues, its music and the voices of the people in it are heard with that echo, made in the page from those numbers. The visitor's own music and the kit's own sounds for the menu stay dry. "Room echo", under Sound, is the visitor's to turn off, and goes with them. A world may change it as the visitor walks (`kit.acoustics(…)`), and its own sound rings too: a choir's singers, each through its own panner, connected to `kit.audio.music` (at the visitor's music volume) or `kit.audio.effects`, pass the same echo and the one limiter. Engines: `NSWP.acoustics(json?)` (engine version 26) changes it and gives the numbers, for an engine's own reverb. Two ways: a made answer to a clap ("room"), or four delays feeding each other, cheaper on a headset ("network").

## 0.128.0

- **The kit's plugin, cut for kit 0.128.0** (`plugins/bitportal-kit/`, version 0.128.0): changed since kit 0.127.0: a-game-with-items, bitportal-kit, controls-in-every-mode, make-an-item. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **A box's card says why its file didn't come, and turning the stricter choice off draws it again** (SDK `file-hosts.ts`, `fileFaultLine`, `FileFault`; `item-store.ts`, `fault`; `look-models.ts`, `fault`; `bagging.ts`; `presence.ts`, `lookFault`; `room-controls.ts`; `engine-items.ts` and engine version 25, a frame's `files`; the Godot addon's `NswpItems` and `NswpPeople`; `nswp check`, `item-files.ts`; docs/making-an-item.md, docs/other-engines.md; the kit's plugin, `make-an-item`; docs/plans/item-files-from-their-makers.md, section 6). The Bag card says one of four things: kept where the visitor doesn't load files from, with a press to let it come; named at an address that isn't the file's own; its site didn't answer or doesn't let other worlds read it; or the file isn't the one signed. A person's card says the same where their own model didn't come. Turning "Only load files from hosts I use" off draws again what was a box for it, in a world drawn by the kit, by the engine script and by Godot; turning it on leaves what is drawn as it is. `nswp check` doesn't fetch an address a world wouldn't ask, and says why.
- **The kit's plugin says what a game's code reaches today** (`plugins/bitportal-kit/skills/a-game-with-items`, `controls-in-every-mode`, `bitportal-kit`). The skills said a world couldn't hear where a shot landed, give supply or have its bodies fire, that the template had no scores or achievements, and that the phone's stick, a meaning's `things` and `controls.offer` weren't released. All of those are in the kit (0.111.0 and later) and the template's `ctx.play`, `ctx.scores` and `ctx.achievements`. They now say so, with what is still missing: a world's own rule for a hit, asking what a visitor holds, a meaning pressed in a headset, and the template's page drawing the phone's stick.
- **A door's picture in a hall is asked only on a public name, with no redirect followed** (core `file-hosts.ts`, `publicAddressProblem`; SDK `unasked.ts`, `mayFetchUnasked`, `door-hall.ts`, `follow-hall.ts`, `home.ts`, `picture.ts`; docs/controls-kit.md). An address someone else wrote and fetched with nobody's press is held to the rule the item-file hint has, without the hash: https, no name or password, a public name (no trailing dot) and the default port. A hall door's picture and a home frame's picture also follow no redirect, as the hall's site check already didn't. A picture that can't be had leaves the doorway as it stands. The same name rule covers a hall door's "Check this site" and people's pictures (`loadPicture`, `loadPictureDots`), which still follow redirects. On the builder's own machine local names and ports are asked as before.
- **An item's files come from where its maker keeps them, in any world that allows it** (core `file-hosts.ts`, `hintProblem`, settings `filesOwnHosts`; SDK `file-hosts.ts`, `hintAsked`, `ownHostsOnly`, the People row; protocol/17-items.md, "Where a file is fetched from", NSWP-11, NSWP-02, NSWP-03; docs/making-an-item.md; the kit's plugin, `make-an-item`; docs/plans/item-files-from-their-makers.md). The owner: "Their worlds can host items they make and anyone on anyworld if they are allowed should be able to use them". The address a note gives is asked first where it names the file by its hash, over https, on a public name and port 443; then the visitor's own file hosts and the kit's, by the hash, as before. People's own avatar models the same way. The stricter way is the visitor's own, "Only load files from hosts I use", which a link or a client may turn on and never off; the old switch's off no longer means anything. `filesAnywhere()` and `setFilesAnywhere()` still work, turned round.

## 0.127.0

- **The kit's plugin, cut for kit 0.127.0** (`plugins/bitportal-kit/`, version 0.127.0): changed since kit 0.126.0: make-an-item, write-a-scene. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **Arriving still in the room, the microphone is one press away** (SDK `room-controls.ts`, `ui/model.ts` `BAR_FIRST`; protocol/02-doors.md, "Staying joined"; protocol/03-arrival.md, `mic`). A visitor who comes from another world still joined is in the open room as before, and is told their microphone is off here, with Mic beside Leave to turn it on. Mic now stands beside Leave on the bar whenever the visitor is in the room. A refresh of the page keeps the microphone as it was.

- **`nswp check` fetches each file a world's signed items name, and the walk's small kit stops** (`packages/cli`, `item-files.ts`; docs/start.md step 8; docs/making-an-item.md step 3; the kit's plugin, `write-a-scene` and `make-an-item`; the stranger's walk, stage B, docs/plans/strangers-walk-1-stage-b.md, stops 7, 9 and 10). Run in a world's folder, `npm run check:live` now says, for each file in `signed/items/`, whether it answers, is sent with `Access-Control-Allow-Origin: *` and is the file signed, and fails if one isn't. `write-a-scene` says signing again is the agent's when the owner asked for the world to be made ready, as every page does. The start page says the `naddr` for "See your door" can be had before announcing (`nswp address signed/world.event.json`), and `make-item` names the template's own commands too.

- **`sign-as` passes Tessera's `--topics`, and runs its stack publish** (`scripts/sign-as.mjs`; README, "Deploying the sites"). `tessera-release … --topics <a,b>` (one to eight lower-case topic words) and `tessera-stack-publish <slug>` (a slug and nothing else), each with the checked key in `TESSERA_SEC` alone, for the agents session's first skills. Both publish, only at the owner's word, and both run only a Tessera named by path in `SIGN_AS_TESSERA`, once it has passed a trial with a throwaway key against a stand-in nak (the key must reach nak out of its arguments).

## 0.126.0

- **The kit's plugin, cut for kit 0.126.0** (`plugins/bitportal-kit/`, version 0.126.0): changed since kit 0.125.0: its README, add-the-kit-to-an-existing-site, bitportal-kit, check-in-every-mode, doors-and-announcing, make-an-item, start-a-world. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **A tried item seen in hand without a browser, and tried as a world's gift** (docs/making-an-item.md, step 6; the kit's plugin, `make-an-item` and `check-in-every-mode`; the stranger's walk, docs/plans/strangers-walk-1.md, stops 15 and 16). The template's `npm run look -- --hold <name>` takes the picture with the tried item in hand. A tried item stands in for one the world offers by the same name, on the builder's own machine, so the offer can be pressed before anything is published (template PR 209).

- **The dart blaster's new grip, made and not yet signed** (`scripts/blaster-model.mjs`, `sites/items/`; docs/backlog/dart-blaster-grip-mesh.md). The 3D artist's generator, approved by the owner: a rounded handle with a pad let into each side, a trigger whose faces turn outward, and a guard that is whole when the magazine is away. The model's file is `330892dd…`, served by the Grove at `/items/`. Its description changes only in the model it names: the same size, sight, muzzle, grips and tints. Worlds draw the new grip once its note is signed and published again; until then they draw the old one. The held-place trials sign the description with a stand-in key while the signed note names an older model.

- **The stranger's walk's small kit-docs stops** (docs/plans/strangers-walk-1.md, stops 8, 9, 13, 23, 24, 26, 27 and 28). The key is named after `d`, and `NSWP_KEY_FILE` goes with every command that signs (docs/start.md). One rule, the same in the start page and the kit's plugin: an agent may run `keygen`, `sign` and `sign-item` when its person asked for a world or item to be made ready, and always stops before `announce -- --yes` and `publish`. A tiny model to make an item from, and the script that made it (`docs/examples/held-item/`), with the axes and origin of a held thing. What a good `announce` prints. "Not open yet" on top of "Selling it". The plugin's README brought up to its skills, and the start page says how an agent loads it. `docs/README.md` says which pages are for builders. Three wrong lines put right (the protocol's seventeen documents; items are built; a guest can hold an item).

- **How a world is found in Cyberspace, said once and the same everywhere, and a link that shows your own door** (docs/start.md, "How your world is found in Cyberspace" and step 8, "See your door"; protocol/08-lists.md; the kit's plugin `doors-and-announcing`; the stranger's walk, docs/plans/strangers-walk-1.md, stops 19 to 22). Four pages gave three answers; now one paragraph, from BitPortal's own reading of its code: shown with nobody asked when the world's site vouches, the block lists don't name it, it isn't for adults and it is within BitPortal's limits (today's numbers, pointed at BitPortal's README). `nswp check` prints "See your door: <the manifest's Airlock>#to=<naddr>" under "Verified world.".

- **An item's files have one true place, said the same everywhere** (docs/making-an-item.md; the kit's plugin, `make-an-item`; the stranger's walk, docs/plans/strangers-walk-1.md, stop 14). The guide and the skill said `--host …/items/ --files public/items`, a folder no world made from the template served. Now: `--host https://<your world>/items/ --files items`, which the template's build serves at `/items/` with `Access-Control-Allow-Origin: *` (template PR 200), and `npm run try-item` takes the files from `items/` by itself.

- **The address comes first, and the start page says what kind works** (docs/start.md, the kit's plugin `doors-and-announcing` and `start-a-world`; the stranger's walk, docs/plans/strangers-walk-1.md, stops 3 and 4). Choosing the host and its address is now step 2, before `url` is set: a world needs a whole https site of its own (a free subdomain will do), and on a path under a shared address it can't be verified. GitHub Pages is named with what GitHub's own docs say it needs: an address of its own (`<owner>.github.io` or a custom domain), `.nojekyll` when published from a branch, `include-hidden-files: true` with Actions, and no header files read.

## 0.125.0

- **The kit's plugin, cut for kit 0.125.0** (`plugins/bitportal-kit/`, version 0.125.0): nothing in it changed since kit 0.124.0, so there is nothing new to publish.
- **Who the visitor is here, by one gate** (SDK `ui/identity.ts`, `hereAs`; `engine-presence.ts`; protocol/10-identity.md, "Checking a pass" and "A pass in the arrival is believed only with a signer"). A pass counts as who the visitor is, in the menu, the room, an engine's arrival and an item's credit, only while a signer the page has (one it names, or one handed with `useWorldSigner`) is unlocked for it and holds the pass's own key. With no signer, no pass: the visitor is a guest, and the room joins with a throwaway key. On a page that names a signer this was already so for the room (`byName`), and a test now pins it; what changes is a page that names none, which used to take a kept pass as it stood. A client with no signer of its own that hands a pass by name in the arrival is no longer believed by a world on that alone.

- **Who the visitor is and how they look are offered only towards a client the page names** (SDK `index.ts` `portal.ask`; `ui/identity.ts` `identityHost`, `figureAction`; `engine-menu.ts` `whoRows`; `engine.ts` `signIn`, `changeLook`; protocol/03-arrival.md, "What a page believes of an arrival"). An arrival is part of an address, and anyone can write an address. Since 0.124.0 a page takes an arrival's sign-in address, and its main place's name, only from a site it names itself (its own signer's, its default Airlock's, or `configure({ trustedClients })`). Now the rows that lead away for who they are ("Sign in" where no signer is named) and how they look ("Change how you look") are offered only towards such a client too, in the Three.js menu and the engine menu, and the calls behind them do nothing for any other. Any Airlock may still be a visitor's way home; the page's own sign-in is offered whatever brought them.

- **A world under a client that has the menu leaves out its own main place, as it does its Home** (SDK `menu-above.ts`, `VISITORS_ROWS`; protocol/02-doors.md, "Which tabs"). The client's own row stands first in Travel, once, in the client's order (the main place, then Home). Said by the world as well, "Go to Cyberspace" stood after the client's Home under the world's name, or twice (BitPortal at 0.124.0). A world opened by itself has its main place first, then Home, as before.

## 0.124.0

- **The kit's plugin, cut for kit 0.124.0** (`plugins/bitportal-kit/`, version 0.124.0): changed since kit 0.123.0: add-the-kit-to-an-existing-site. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **A world that offers no signer opens no sign-in frame** (SDK `ui/identity.ts`, `signerPlace`; protocol/10-identity.md, "Someone no client brought"; the stranger's walk, docs/plans/strangers-walk-1.md, stop 12). For someone who opened a world's address themselves, a world with no signer named (`configure({ defaultSigner: null })`, the template's `"signer": ""`) still framed one, beside its own default Airlock: on a clean template under `npm run dev`, `https://portal.bitblocks.network/signer/`, which answers 404 and refuses to be framed. The protocol says such a world has no sign-in for them but the way to a client; now the kit keeps to it. A client that brought the visitor and named none still has its signer beside its own Airlock, as before.

- **The dart blaster on an upright phone under a client's menu: its lines stand above Fire and Reload, and its count and sight are seen** (core `MenuWorld.buttons`; SDK `menu-above.ts`, `ui/port-below.ts`, `ui/model.ts`; protocol/02-doors.md; docs/backlog/one-dart-gun-everywhere.md, "Not so under a shell"). BitPortal's picture at 0.123.0, Cyberspace framed by its shell: three lines said over the view lay over the blaster's count and sight and the left of Fire, though the same world opened by itself kept them clear. The menu's lines kept clear only of buttons in their own page, and a framed world draws its buttons in its own. Now a world says the buttons it draws over its view (`buttons`, eight boxes at most, whole pixels of its page) with the rest of its description, and the client takes them as buttons of its own page, where the frame is, each clipped to the frame: its lines stand above them, never higher than half the view (`SAYS_LIFT_MOST`, ui/says-place.ts, in every page), so a world's word can't put the client's lines out of sight. And a place's own way home (`go-home`) leads the bar as the visitor's Home does (`BAR_FIRST`: main, home, go-home, room-join), where BitPortal's Cyberspace had Join 1, Home 2.

- **The client's main place is the first row of every Travel tab** (`main` in the arrival; protocol/03-arrival.md, protocol/11-the-visitors-console.md). The owner: "lets make the cyberspace the main world. And all travel tab UIs need to have it as the top link." The kit names no client: a client says its main place, a title and an address, beside its Airlock (`main`), and a world opened by its own address offers its home client's (`configure({ defaultMain })`, `main` in sites.json; `o.main` for engines).
  - **The row:** "Go to Cyberspace" (`Go to <title>`), first in Travel and first on the bar, then Home as it was. Where the page is that place already, the same first row is a plain line, "You are in Cyberspace". Going shows where it leads as Home does, its title and host (`portal.main()`).
  - **Held to its client:** the title is plain text, at most 80 characters, with nothing that hides or reorders text, and the address is on the same site as the Airlock it came with. Anything else is dropped whole (`readMainPlace`), since a link can write the arrival.
  - **Engines:** `NSWP.main()` (engine version 24), the menu's row telling the engine `{ type: "main" }`, and Godot's `Nswp.go_main()`.

## 0.123.0

- **The kit's plugin, cut for kit 0.123.0** (`plugins/bitportal-kit/`, version 0.123.0): nothing in it changed since kit 0.122.0, so there is nothing new to publish.
- **The held thing sits in one place, the kit's, in every world; and the bar has one order** (docs/backlog/one-dart-gun-everywhere.md; docs/controls-kit.md). The owner: "Consistency is a big priority for me", and of his two pictures, "like cyberspace for the gun position".
  - **Where it sits:** `HELD_HOLD`, low at the right, turned up towards the middle, the grip running off the foot of the view behind the bar; `HELD_HOLD_TOUCH` on a touch screen held upright. The kit chooses, from the form it knows and this page's own size (a frame's, under a client). Our worlds' page used to pass what covers the view, and the whole thing was lifted above the bar: The Gallery's higher place. BitPortal passed nothing: Cyberspace's. Now no page passes anything.
  - **What matters on it stays clear:** its sight, muzzle and counter are kept 8 px clear of every bar and button (`clearParts`). It is moved up by no more than 0.06 of the view (`HELD_NUDGE_MOST`), then drawn smaller, down to 0.6 (`HELD_SMALLEST`), never carried towards the middle.
  - **What covers the view is the kit's to know:** `viewCovers()`, said by its bar, an item's thumb buttons, the touch pad and a client's menu over the world. A page's own thing over the view says itself with `addViewCover`. `heldClearOf` and `heldHold` are for trials only.
  - **The item's phone buttons and the touch pad stand above every bar at the foot.** They sat at a fixed height (118 px, and the touch pad at 18 px), so a client's taller bar covered them: the owner's "hidden behind the HUB bar".
  - **The bar's order, plainly:** the place's own keys first (the main place, Home, Join), then Fire and Reload, then the rest. **A visitor who had Fire on 1 in one of our worlds now finds Join on 1 there (Home on 1 where they came from a client), and Fire on the next number after the place's own keys**, the same number in every world and under BitPortal's menu.
  - **Engines:** `held.at` (where to draw the held thing and its turn, worked out by the kit), and Godot draws it there; its own placing, and the comment saying it matched a Three.js world, are gone.

- **One rule decides every press: `pressOf(way, hit)`** (@nswp/core; docs/controls-kit.md, "How a door is opened"; docs/backlog/door-presses-and-the-dart-gun.md). The owner: "doors cant be clicked on unless closer. These things need to be really consistent across all worlds."
  - A page hands over what its ray met, and the kit says what the press does, in one order: a panel, a meant thing, the held thing's first press, someone, a door within `PRESS.doorReach`, a shut gate within reach, a door beyond reach (towards it), the floor. "use" is a panel, then someone, then nothing.
  - `PRESS` (`doorReach` 3.05, `meanReach` 2, `tapMs` 320) holds the numbers; `DOOR_REACH`, `MEAN_REACH` and `TAP_MS` are still exported. `floorFar` is the one way to measure, and `doorLit` says when a door lights.
  - A hit the page doesn't name is nothing, so a page that forgets to mark a door fails shut.
  - Our worlds' page asks it for a click, a tap, "use" and a headset's trigger. A headset's trigger on a far door now jumps towards it, landing just inside reach, where it used to step to the floor under the ray. And a shut gate within reach now comes before a far door on a flat screen too.
  - The engine script answers `NSWP.press` (engine VERSION 22), and `NSWP.itemTap` by the same rule. Godot asks it for a tap, for lighting a door, for "use" and for each hand's trigger, and measures nothing itself (`_in_reach` is gone).
  - **A fault fixed:** a press on a hall door beyond reach threw a TypeError in our worlds' page (`gates[any]`, where the number was into every door, a hall's included), so the walk towards it never happened.

## 0.122.0

- **The kit's plugin, cut for kit 0.122.0** (`plugins/bitportal-kit/`, version 0.122.0): nothing in it changed since kit 0.121.0, so there is nothing new to publish.
- **The engine script is built only where its module paths are the repository's own** (`scripts/build-engine.mjs`, `scripts/engine-paths.mjs`). A checkout whose node_modules linked into another checkout wrote that machine's paths into 70 of its comment lines (`// ../../../../home/…/.claude/worktrees/…/node_modules/…`). Now the build refuses to write, and `--check` fails, where any module path reaches above the repository, into a home or temporary folder, onto a drive or into a worktree. A test holds the committed script and its Godot copy to it.
- **A "no answer" from the relays is kept, held and let go slowly: nothing asks again from inside a draw** (`NO_ANSWER_HOLD`; docs/controls-kit.md). The owner's Cyberspace hitched the whole machine after a couple of minutes, with a relay refusing.
  - **Items:** an item not found used to be forgotten at once, so every draw of "Your look" (every 400 ms) asked the relays again for each of twelve hats. Now its "not found" is held: 30 s, doubled each time, at most 10 min (`ITEM_ASK_AGAIN.hold`). Its own two tries after 5 s and 10 s are as before. "Look again" in the Bag asks afresh (`lookAgain`).
  - **Nothing asked from inside a draw:** the Bag's hat lists, its rows and the things on its bar, and a thing someone else holds, are marked and asked once after.
  - **People's names:** a profile asking with no relay answering told Following and Messages, which rebuilt and asked again, as fast as the relays failed. Now no relay answering holds those people the same way, a person being asked isn't asked twice, and a list is told only when a profile arrived or changed. Opening someone asks afresh.
  - **Relays** (BitPortal's ten-minute soak, a guest standing still with nos.lol refusing: about 180 sockets and 660 listeners more every minute):
    - **Discovery is held too:** an empty or failed ask of the relay monitors (NIP-66) was kept nowhere, so every asking no relay answered asked them again, three more sockets each time. Now it is held as any "no answer" is.
    - **A relay that refused is never asked alone:** where no relay is thought to be working, the best few are asked (`RELAY_PICK.least`), never only the best one.
    - **A socket's listeners come off as its asking ends** (`queryRelays`): they were left on every socket the browser kept a while as it closed.

## 0.121.0

- **The kit's plugin, cut for kit 0.121.0** (`plugins/bitportal-kit/`, version 0.121.0): changed since kit 0.120.0: make-an-item. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **`sign-as … bitgate-list new <list>`: a list started with nothing in it** (`scripts/sign-as.mjs`). BitGate's new `bitgate lists new` starts an empty list, as for the owner's empty blocked-people list. sign-as passes it with a list's name and no entry, and only `--yes`, `--namespace` and `--relays`; it refuses an entry, `--new` (add's own flag) and anything else. The same checked key file, and the dry run unless `--yes`. Docs: sign-as's header and `--help`, and the README.

- **The engine script sells as the Three.js kit does** (closed by `SELLING_OPEN`). Its Bag takes `createSelling` on the visitor's own sign-in address, and its presence takes `ownPaid` and `showsBought`. So an engine world's own visitor shows their paid things beside their proofs, and "Show what I bought" turns that off. Before, the script wired no selling, so a paid thing an engine world's visitor held went out without a proof and others drew nothing.

- **Selling a thing of your own: `nswp make-item --price`** (docs/making-an-item.md, "Selling it"; protocol/10-identity.md, "Writing one"; closed by `SELLING_OPEN`).
  - `make-item` takes `--price <sats>` (whole sats, 1 or more), `--days <n>`, `--shop <percent>` and `--terms <file>`, the platform's own signed terms note. The platform, its rate, the selling service and what the maker keeps are read from it, never fixed in the kit. The description gains `sale`; `sign-item` writes its tags with the maker's own share under the signing key.
  - `validate` says the sale as a buyer's kit reads it: "for sale through d011…, 1,000 sats: you keep 82%, a shop that sells it 10%".
  - A price under what the selling service can sell over Lightning today (138 sats at 8%) is said, not refused. A shop's share over the terms' `br:place-max` is refused.
  - Refused while selling is closed, but for a sandbox's service (`--issuer` and `--service`), for trials.
  - Core: `readPlatformTerms`, `saleFromTerms`, `thingForSaleTags`, `leastSalePrice`, `saleWords`; `ItemInput.sale`; `buildItem` takes `maker`. New `vectors/selling.json` holds terms read, sales made and notes read back as a buyer's kit reads them, the tags held to `readThingForSale` both ways.
  - The make-an-item skill says what selling means before the owner signs.

## 0.120.0

- **The kit's plugin, cut for kit 0.120.0** (`plugins/bitportal-kit/`, version 0.120.0): nothing in it changed since kit 0.119.0, so there is nothing new to publish.
- **"Your look" and the Bag say where a paid thing is seen by its owner alone** (decision 14; stage 2, closed by `SELLING_OPEN`). Where "Show what I bought" is off:
  - "Your look": a paid hat of theirs says "only you see it" on its row and in the Hat row's name while worn. Putting it on says why, and a line under the hats says where to turn it on.
  - The Bag: its tile says "yours, only you see it", and its "You have this" line says so.
  - The Bag's `hats()` and `hatsOffered()` mark a paid thing that is theirs `bought`, and `LookHats` takes `showsBought`.

- **Paid things shown to others only beside a proof** (protocol/10-identity.md, "A paid thing held or worn shows its proof"; protocol/06-rooms.md, `proof:`; stage 2, closed by `SELLING_OPEN`).
  - The room word `proof:<end>.<mark>.<signature>`: `RoomSession.setProofs` says a visitor's proofs (two at most) three times when new and to anyone who comes in later; a receiver keeps a member's newest two (`member.proofs`, the `proofs` event), takes only the exact form, two at once and then one every two seconds.
  - `createPaidShown`, handed to `createPresence` as `paid`: a thing whose own note sells it is drawn on someone only beside a proof that checks out for that thing and the key their checked pass names, not run out, with that service's cancelled list in date and not naming it; otherwise they are seen holding or wearing nothing. Checked when the thing is about to be drawn, each signature once, and looked at again within the hour so a cancelled receipt is put away. The engine script makes the same check, so an engine and Godot are handed a thing on someone or nothing.
  - A visitor's own paid things: `proof` beside `receipt` in the sign-in address's `bought` and `receipt` answers, `selling.own(thing)`, and presence's `ownPaid` and `retellPaid`: a paid thing is said to the room only with its proof.
  - "Show what I bought" (decision 14; `showsBought`, `setShowsBought`, a Bag row where things are sold): off, neither the paid thing nor its proof is said, and nobody sees it on them; they still do.
  - `vectors/proofs.json` takes BitUnlock's file at e36db67: eleven refusals (its `malformed` is the kit's `not-a-proof`) and two things a signer must refuse to sign.
  - Tried end to end against BitUnlock's sandbox (`trials/proof-in-a-world.mjs`): the Crown bought, worn beside the sandbox's own proof, drawn by another visitor; this run's own receipt cancelled; its mark on the sandbox's list; a visitor coming in after never draws it.

- **A receipt's proof, read** (protocol/10-identity.md, "A proof's form"; BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md` 6b at e82ccd4; stage 2, closed by `SELLING_OPEN`). Core `readProof` reads a proof as a room carries it, `<end>.<mark>.<signature>`, beside the thing (`hold:` or `wear:`) and the holder (their checked pass). It rebuilds the signed message (`proofMessage`), checks the signature against each believed service, then the end, then the cancelled list: only a list in date that doesn't name its mark lets it be held. Every part is read in its one exact form and never mended (`parseProofWord`). `signProof` makes one for stand-ins in tests and trials only. New `vectors/proofs.json`, made by the generator: BitUnlock's own file verbatim (three proofs and five refusals, signed by its public test service key), each read here as BitUnlock says, and thirteen refusals of the kit's own. Nothing in a room reads it yet.

- **The cancelled list in parts, and BitUnlock's own signed copy** (protocol/10-identity.md, "The receipts taken back"; BitUnlock main 1621471). Once BitUnlock splits its list, `GET /v1/cancelled` answers 409 `cancelled_list_split` (`CANCELLED_SPLIT_CODE`), and `createCancelled` then reads the part for each mark it is asked about at `GET /v1/cancelled/<0-f>`, each part fetched at most once in five minutes. Anything else it can't read is no copy, never "clear". Its last copy of the whole list still answers until its `validUntil`. The source is asked for a part (`CancelledSource` takes `part`), and `refresh` takes the mark. `vectors/cancelled.json`'s `fromBitUnlock` is now BitUnlock's own note, signed by its public test service key, as its route serves it. Read against the sandbox's real route in `trials/cancelled-sandbox.ts`.

- **The cancelled list, fresh within the hour** (protocol/10-identity.md, "How fresh, apart from how long"). `createCancelled` fetches again whenever the copy in hand is more than an hour old by its `issuedAt` (`CANCELLED_FRESH_SECONDS`, 3600; it replaces `CANCELLED_EARLY_SEC`, which fetched only in the hour before a copy's `validUntil`), still at most once in five minutes per service. Where a fetch fails it keeps using the copy in hand until `validUntil`. So a cancel is seen by others within about an hour while the service answers. `vectors/cancelled.json` gains `fromBitUnlock`: BitUnlock's own marks and list from its main 2b8b186, which now serves `GET /v1/cancelled` with the signed note itself.

- **Paid items, step 3: the list of cancelled receipts, read** (protocol/10-identity.md, "The receipts taken back"; BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md`, 6a; stage 2, closed by `SELLING_OPEN`).
  - Core `readCancelled`: a copy of BitUnlock's signed list (kind 30078, `bitunlock:cancelled:v1`, or one part `:<0-f>`), read whole or not at all. `cancelledMark` makes a receipt's mark from its fulfillment id. `cancelledAnswer` says `cancelled`, `clear` or `unknown` of one mark: only `clear` lets a paid thing be drawn on someone else, and a list past its `validUntil` answers `unknown`.
  - Sdk `createCancelled`: keeps the newest copy whose signature it checked for each service, never an older one. It fetches from the service's `GET /v1/cancelled` only when a paid thing on someone else is about to be drawn and it has no copy in date, again within the hour before its copy ends, and never more than once in five minutes per service. A copy from anywhere else is taken the same way.
  - Built to the settled shape against a stand-in, before BitUnlock serves it. New `vectors/cancelled.json`, made by the generator: marks, four copies read, ten refused, and seven answers. BitUnlock's own examples join them when they land. Nothing calls it yet: the proof check beside a held or worn thing will.
  - NSWP-10 and the plan say how a paid thing is shown to others now that it is decided: a short signed **proof** (`proof:` in a room, `bitunlock:proof:v1`, the field `proof`), never the receipt. Its form is BitUnlock's to propose.

- **Paid items, step 2: a paid hat in "Your look"** (docs/plans/selling-a-paid-item-and-skin.md; stage 2, closed by `SELLING_OPEN`).
  - The Bag's `hats()` and `hatsOffered()` give a hat for sale that isn't theirs its `price`, and the Bag gains `buy`.
  - "Your look" shows the price on the Hat row. One press tries the hat on the preview: on their own body, worn for nobody, taken off at a second press, "Done" or the menu closing. "Buy" under it buys on the sign-in address's own panel, and then it is worn through the Bag's `wear`, which wears no paid hat that isn't theirs. `LookHats` gains `price`, `buy` and `modelOf`.
  - Tried in the Grove against BitUnlock's own sandbox (`trials/selling-a-hat.mjs`): the Crown, one of our hats' words, signed with the sandbox's public test maker key and registered there. It was tried on, then bought from the sandbox, the plan holding to the note read (`listingEventId`), the legs as the kit splits them, and worn.
  - The Grove's trial look editor can take the Bag's own hats (`__nswpTrial.lookEditor.fromBag`) and name its stand-in visitor (`__nswpTrial.me`), on a local host only, and has a `wearing` hook.

- **Selling closed until the owner says: `SELLING_OPEN`** (a kit constant, false). While it is false, `createSelling` treats every thing as free: nothing is asked of a sign-in address and nothing bought. A thing whose note says it is for sale is shown, held and worn as any thing is, with no price and no "Buy". The kit's own worlds hand their Bag no selling at all. Only a trial on a local host opens it (`open: true`, `__nswpTrial.selling`). The engine script and Godot never wire selling. Tested closed in `selling.test.ts`. The plan names what must be settled first, the platform a world sells through among them.

- **Paid items, step 1: a thing for sale, in the Bag** (docs/plans/selling-a-paid-item-and-skin.md; stage 2, pretend sats).
  - Core `readThingForSale`: a maker's own note read as its listing, sold through a platform. It needs the coordinate's own kind, the maker's signature, `br:status active`, a believed service, `nswp:platform`, and shares with the platform as seller and a maker's share. It gives price, term, name, shares and event id. Vectors in `listings.json`: BitUnlock's own signed hat and eight refusals.
  - Sdk `createSelling`: what a thing is to a visitor (free, not known yet, for sale, theirs until), asked of their sign-in address once per visit and believed only on a receipt the kit checks. `buy` is on the sign-in address's own panel.
  - The Bag (`selling` to `addBagControls`): a paid thing that isn't theirs shows its price and "Buy" where Hold or Wear would be, and nothing holds or wears it from any press. Once theirs, it says "You have this". The Grove takes it.
  - `buy` and `have` take a thing's own coordinate (NSWP-10). The item store hands out a thing's note (`note`).
  - Tried against BitUnlock's own sandbox (`trials/selling-sandbox.ts`): its test hat bought with four legs settled as the kit splits them (70, 10, 200, 720), and believed only on the second-form receipt the kit checked. And in the Grove (`trials/selling-in-a-world.mjs`): bought, then held.

- **BitUnlock's examples under (A), as vectors** (BitUnlock main a19763e). `vectors/receipts.json` takes its changed second-form examples verbatim: the hat and the gift's skin are now named by their own coordinates (`37303:<maker>:…`), so the kit's stand-in hat case is gone. `vectors/shares.json` gains `fromBitUnlock` (BitUnlock main bfd3ae2): BitUnlock's own signed maker's note for a hat sold through a platform (with `br:status active` and a co-maker's share) and the split BitUnlock makes of it. The kit's `readPlatforms`, `readShares` and `splitPrice` (the maker as author) give the same split: the artist 200, the maker 720, the platform 70 after a 10-sat fee. And `stocking` gains a case from a world's own signed announcement (kind 37300), read with its signature required, as a selling service reads a shop ahead of a sale.

## 0.119.0

- **The kit's plugin, cut for kit 0.119.0** (`plugins/bitportal-kit/`, version 0.119.0): changed since kit 0.118.0: start-a-world. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **A receipt in its second form, read** (protocol/10-identity.md, "Two forms of receipt"; BitUnlock main 60b05ed, `schemas/entitlement-v2.schema.json`). `readReceipt` takes both forms. The second (`bitunlock:entitlement:v2:`) says how a thing was come by (bought or granted), who has it (`holderPubkey`), what paid, a gift's giver and a grant's granter, and, through a platform, the maker and the terms it sold under, its coordinate then the thing's own, of its own kind (a hat's `37303:<maker>:<d>`; `cleanThingSold`), under the maker's key. `Receipt` gains `form`, `acquired`, `paidBy`, `maker`, `platformTerms`, `giftFrom` and `grantedBy`; `buyer` is who has it in either form. New `vectors/receipts.json`, made by the generator, holds BitUnlock's own three examples beside a hat sold through a platform under its own kind, a first-form receipt, and eleven refusals. Nothing issues a second-form receipt yet.

- **Shares under a platform, in NSWP-10** (docs/plans/selling-in-its-final-form.md, section 13; BitUnlock's `docs/PLATFORM_SELLING_SHAPES.md` at 0564df8; names settled by the orchestrator). Still written down and not in force: nothing pays a share.
  - `nswp:platform <key>` on a maker's own note names a platform that may sell it (`readPlatforms`). Under a platform, the platform is the seller and the maker the note's author.
  - A new share word, `place`: the world the buyer stood in. It is paid only where the platform's terms let it be a shop (`br:shops`), it stocks the thing, and it is none of the buyer, the seller and the author.
  - The words a kit writes: `platform`, `maker`, `shop` (`SHARE_WORDS`).
  - `splitPrice` takes the note's `author` (and `place`, `buyer`). An unpaid `client` or `place` share is the author's, and the author keeps what rounding leaves over, so everyone else, the seller too, is paid exactly their parts rounded down. Where the author is the seller, every listing today, nothing changes: no existing vector changed.
  - What a world stocks as a shop: `stock` in its world.json, one `["stock", …]` tag per entry in its signed announcement, beside its item lists and apart from `items_only` (`stock.ts`: `cleanStock`, `stocks`, `stockIssue`). `nswp sign-world` refuses a malformed stock, or one that stocks what the world refuses. protocol/17-items.md, "What a world stocks".
  - `vectors/shares.json` gains 3 reading cases, 11 splitting cases, `platforms` and `stocking`, all made by the generator.

- **WebAssembly, on per world by one line** (docs/backlog/webassembly-per-world.md; the owner, 2026-12-03). In a template world, `"webassembly": true` in `world.json`, beside `world`, adds `'wasm-unsafe-eval'` to the page's `script-src`, and nothing else; off unless it is `true` (template PR 190).
  - `docs/other-engines.md` and `docs/controls-kit.md` say so where they describe a page's rules.
  - The `start-a-world` skill says it is the owner's choice, never to be set for them or written into the rules by hand.
  - The Foundry still writes its own rules, with WebAssembly always: reading the same name there is for later (the backlog entry says why).

- **Two tests that failed only on a busy machine, fixed by their waiting, not their limits** (docs/backlog/tests-that-depend-on-the-clock.md). Both had stopped 0.115.0's deploy.
  - `release-prepare.test.ts`: its stand-ins for `git`, `gh` and `npm` are a shell script, not a Node process started for each of a release's seventy asks. Its slowest test went from 4.7 s of its 5 s to 0.53 s.
  - `door-hall.test.ts`: it waits until the hall has nothing on its way, not six turns of the page, and loads the hall's module before its tests, not inside the first. `hallPicturesInfo()` now also says `coming`, the pictures being fetched, checked and decoded. Its long walk went from 2 s idle to 0.14 s.

## 0.118.0

- **The kit's plugin, cut for kit 0.118.0** (`plugins/bitportal-kit/`, version 0.118.0): changed since kit 0.117.0: make-an-item. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **"Your look": no row under the pointer, and the picture sooner** (BitPortal's live look at kit 0.117.0; docs/backlog/your-look-over-a-world-in-a-headset.md).
  - "Keep this look" and "Back" now appear after every other row, never above the swatches. Before, the first pick put them above the swatches, and the next press, aimed at a swatch, kept the look.
  - "Your own" is offered from the look they keep, so picking a listed colour no longer takes it away and moves every swatch after it.
  - The Docent's file is asked for 3 s after the editor is made (`LOOK_DOCENT_EARLY_MS`), or at once when the menu comes up. Before, it was asked for only when the card first drew, so the card showed its letter until the file came (5 to 8 s live).
  - Tested in `packages/sdk/test/look-editor.test.ts` (2 new tests, both failing on the old code). `docs/controls-kit.md` says so.

- **Making an item: trying and signing it from a world made from the template** (docs/backlog/items-made-by-strangers.md, merged in all four slices).
  - `docs/making-an-item.md`: a new step 6, "Trying it", with the template's `npm run try-item`, and `npm run sign-item` under signing. The "No command hands it one yet" line is gone.
  - The `make-an-item` skill: a new "Which world has what" section, which says how to check a world for the kit 0.117.0 commands and for `npm run try-item` and `npm run sign-item` (from kit 0.118.0). It also has a new step 6 (try it) and a step 8 that signs with the world's own key, saying the key decides the maker everywhere. The "newer than kit 0.116.0" line is gone.
  - The backlog entry says merged.

- **A tried item's own files on a plain-http page** (docs/backlog/items-made-by-strangers.md, slice 4's kit part). `createItems({ trying })` now fetches a file named on the page's own host from the page itself, at that file's path, whatever the page's scheme and port. Before, it fetched the https address as written, which the world template's `npm run dev` (http://127.0.0.1:5173) doesn't serve, so a tried item there was drawn as a marker. Still checked by hash, and still only on a host `isTryingHost` takes. Tested in `packages/sdk/test/item-trying.test.ts`; protocol/17-items.md and docs/controls-kit.md say so.

## 0.117.0

- **The kit's plugin, cut for kit 0.117.0** (`plugins/bitportal-kit/`, version 0.117.0): changed since kit 0.116.0: a-game-with-items, bitportal-kit, check-in-every-mode, controls-in-every-mode, doors-and-announcing, keep-up-with-the-kit, make-an-item, start-a-world, write-a-scene. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **Trying an unsigned item on your own machine** (docs/backlog/items-made-by-strangers.md, slice 3; protocol/17-items.md, "Trying an item before it is published").
  - New in core: `isTryingHost` and `TRYING_MAKER` (64 zeros). Also `isTryingItem` and `tryingItem`.
    - `isTryingHost` takes exactly localhost, 127.0.0.1, ::1, `*.localhost`, `*.test` and a private network address (192.168/16, 10/8, 172.16/12), as `serve-local --lan` uses. The list is pinned in a test.
    - `isLocalHost` is unchanged: the local door maps still use it.
  - `createItems({ trying })` / `createItemStore({ trying })` take unsigned descriptions only on such a host.
    - A tried coordinate is answered from that list alone: never a relay, never the keep.
    - Its files come from the page's own host, checked by hash (`fetchAtByHash`).
    - New: `ItemStore.trying()`.
  - The Bag shows each as "Try: …" (`TRYING_WORDS`: "Not published: seen only by you, on this machine."). One press holds it, and it is never put in a bag.
  - The room never says one (`setHolding` says nothing; its tints and what it does are not told), and takes none from anyone else (`hold:` of that maker is nothing).
  - Our sites take a trial's `__nswpTrial.trying` on this machine.
  - Trial: `trials/item-trying.mjs`.
  - Docs: protocol/17-items.md, `docs/controls-kit.md`, `docs/making-an-item.md`, the make-an-item skill.

- **A stranger's first item: checked word by word, and its address said** (docs/backlog/items-made-by-strangers.md, slice 2; `packages/core/src/item.ts`, `packages/cli/src/index.ts`).
  - New in core: `itemProblems(input)` → `{ errors, warnings }`. Each is an `Issue` (`code`, `path`, a `message` for the maker): every word that stops a description being signed, and every word a reader would leave out alone. `buildItem` is null exactly where it finds an error, and it no longer throws on a malformed list.
  - `nswp validate` takes an item's description, or its signed note. With `--model <file.glb>` it also checks the model: its hash, within the budget, and the size it measures.
  - `nswp sign-item` says each word it refuses, and signs nothing then. Once signed, it says the coordinate and the `naddr1…` the Bag takes, to stderr where the note itself goes to stdout.
  - New: `nswp address <event.json> [--relays …]` gives the same two lines for a signed item, world or list.
  - Vectors: `items.json` `checking` (10 cases).
  - Docs: `docs/making-an-item.md` (steps 5 and 6), the make-an-item skill (newer than 0.116.0, with a command to check the world's kit).

- **`sign-as … tessera-release`: the kit's plugin published by the official key** (docs/backlog/kit-plugin-on-tessera.md; `scripts/sign-as.mjs`, `scripts/release-all.mjs`).
  - `node scripts/sign-as.mjs <npub> tessera-release <plugin-folder> --version <v> [--changelog <text>]` runs `tessera release` with the checked key in Tessera's own `TESSERA_SEC`. Tessera reads that before its configured identity, which is never read or written. A `TESSERA_SEC` or `NOSTR_SECRET_KEY` it was run with is not passed on.
  - It has the same key checks as signing. It takes only `--version` (which must be the folder's `plugin.json`'s) and `--changelog`.
  - It publishes: it is run only at the owner's word.
  - `release:all --go` prints it with the official npub, in place of a bare `tessera release`.
  - Docs: README, `docs/plans/kit-plugin-cut.md`.

- **The kit plugin's skills read `RULES.md`, then `AGENTS.md`** (docs/backlog/rules-carried-by-update.md; template PR 185: the kit's rules moved into the template's `RULES.md`, replaced by every `npm run update`, and `AGENTS.md` is the owner's).
  - The entry skill's "Which file wins" says what each file is, that `RULES.md` wins, and what an older world has. Every skill's "where they differ" line names both.
  - The section pointers ("Writing a scene", "Where things are", "Honesty in `world.json`" and others) name `RULES.md`, and `keep-up-with-the-kit` says what an update does with each.
  - `docs/start.md` links the template's `RULES.md`. `plugin:check` holds the name to the template.

- **The items' test holds each signed note to its own list** (`packages/sdk/test/starter-items.test.ts`). The six starter items are held to `items.json`, and they fill their box to the millimetre. The twelve hats signed since PR 957 are held to `hats.json`: worn on the head, in the file's own tints, and drawn within their box and at most 3 mm short of it. A hat's box is measured from each part's own box turned as its node turns it, so it is a little loose; the cat ears' is the loosest, at 2.3 mm. Until this, the test counted 18 notes against the six, and held the hats to the starter items' millimetre.

- **"Your look"'s preview comes through a client's menu** (protocol/02-doors.md, "Pictures"; `packages/core/src/menu.ts`, `packages/sdk/src/menu-above.ts`, `ui/port-below.ts`, `ui/hud.ts`). In BitPortal's shell the editor's card showed a letter "Y": the preview was drawn only into the world's own menu.
  - New: `MENU_TURNING_HZ` (5); a described card's `turning: true`; `tab` on the client's `{ open: true, tab }` word; `Hud.tab` and the `menuTab` signal.
  - A card with a `draw` is described as `turning`. Its picture goes up alone as `card:<tab>`, five times a second, only while the client says that tab is shown. It stops the moment the visitor changes tab or puts the menu away. In a headset nothing is sent.
  - The client says the tab its menu shows as it comes up, and whenever the visitor changes tab. It draws a turning card large, as a thing, from the newest picture each frame, without laying the menu out again.
  - Vectors: `menu-words.json` (`turningHz`, a turning card, `open` with a tab).
  - Trial: `trials/look-card-above.mjs` (the stand-in client over the Grove).
  - Docs: `docs/controls-kit.md` ("Your look, in the game", "Coming and going").

- **A builder's own world on their phone and headset, before it is online** (docs/backlog/serve-your-own-world-locally.md; `scripts/serve-local.mjs`, new `scripts/served-sites.mjs`, `npm run serve:local`). `serve-local.mjs --site <folder>` serves a world's built `dist/`, with its `world.json` beside it: by its title, its real address mapped to the copy, under its own build's content rules.
  - A folder with no page or no rules of its own is refused, and nothing starts.
  - With `--site`, only those are served (`--all` for ours too). The template's entry now reads its nested `world.url`.
  - Running it with `--lan --https` stays the owner's: its first run makes the certificate.
  - Docs: `docs/local-server.md` ("Your own world, on your phone and headset"), the kit plugin's `check-in-every-mode` skill.

## 0.116.0

- **`npm run template:parity` no longer writes down `decodePanorama`** (`scripts/template-parity.json`): the template's doors decode their pictures with it too (template PR 182, on kit 0.116.0).

## 0.116.0

- **The kit's plugin, cut for kit 0.116.0** (`plugins/bitportal-kit/`, version 0.116.0): changed since kit 0.115.0: its README, add-the-kit-to-an-existing-site, keep-up-with-the-kit, make-an-item, write-a-scene. Its archive is `npm run plugin:pack`'s, from this release's main; publishing it is the owner's word, once the sites are live.
- **Each release cuts the kit's plugin for its kit** (docs/plans/kit-plugin-cut.md, PR 3; `scripts/release-prepare.mjs`, `scripts/release-all.mjs`).
  - `release:prepare` writes, first under the new heading, what changed in the plugin since the last kit. It stamps its version with the kit's number and "Cut for kit <version>" in `plugin.json`, its README and its first skill, and packs it in NSWP's main folder after the merge.
  - `release:all --go`, once every site is on the kit, prints the owner's command to publish it on Tessera and runs nothing.
  - `plugins/bitportal-kit/.tesseraignore` keeps the gate's own list out of what Tessera packs.

- **The kit's plugin packed as a Tessera release carries it** (docs/plans/kit-plugin-cut.md, PR 2; `scripts/plugin-pack.mjs`, `npm run plugin:pack`). It writes `release/plugin/bitportal-kit-<version>.tar.gz` and its sha256, the same bytes from the same files on any machine: sorted, no times, owners or system named. `plugin.json` is at its root, and the gate's own `names-not-kit.json` stays out. Nothing is published: that is the owner's word, after the sites are live.

- **The gate holds the kit's plugin to the kit** (docs/plans/kit-plugin-cut.md, PR 1; `scripts/plugin-check.mjs`, `npm run plugin:check`, a step of the gate). Every name a skill in `plugins/bitportal-kit/` uses is held to the kit and the template, read from their own sources each time:
  - `nswp` commands, `npm run` scripts and `ctx.` members;
  - `NSWP.` and `Nswp.` names, the kit's exports and entries;
  - paths, and the fields of its JSON examples.
  
  A name used on purpose though the kit hasn't it is written down in `plugins/bitportal-kit/names-not-kit.json`, with why. On its first run, all 317 names were found.

- **What the Docent costs in Godot, measured, and the docs for it** (docs/plans/godot-docent.md, slices 3 and 4; the add-on's `nswp_people.gd`: `crowd(n)`, for tests; the example's `window.nswpDocentCrowd`; `trials/godot-docent.mjs`, 17 checks). With 1, 8 and 16 Docents in view, each handed its whole pose every frame, Godot's own work is 1.16 ms a frame for 8 and 2.39 ms for 16 on this laptop, and the frame rate doesn't change. Far people need nothing more: the kit poses them five times a second.
  - Docs: `docs/plans/godot-next.md`, the plugin's `add-the-kit-to-an-existing-site` and `keep-up-with-the-kit` skills (copy the add-on's `web/` beside the export), and the owner's Quest check 31 (the Docent in the Foundry, once live).

- **Godot worlds draw people as the Docent** (docs/plans/godot-docent.md, slice 2; the Godot add-on: new `nswp_docent.gd` (`NswpDocent`), `docent/docent_paint.gdshader`, `docent/docent_screen.gdshader`, and `nswp_people.gd`; `scripts/build-engine.mjs`; `trials/godot-docent.mjs`). The kit poses it, as in every Three.js world, and the add-on draws it: in the look's colours and finish, its accessory or hat, its eye and chest screens, its level of detail, seated on its pedestal.
  - The Docent's files go beside the page with the add-on's `web/` (`web/docent/kit/`), so they come from the world's own site.
  - "Gloss" in Godot's Compatibility renderer is a low roughness and a stronger specular in place of clearcoat; the trial's pictures put Three.js beside Godot for each finish.
  - `people.docent = false` keeps the old figure.
  - Fixed in the kit's half: the root handed over is the Docent's body, not its holder; the stand-in's shape is handed laid out, in its colour; a frame's `paint` says its `accessory`.
  - Docs: the add-on's README, `docs/other-engines.md` ("Godot"), the plan.

- **The Docent for another engine: the kit's half** (docs/plans/godot-docent.md, slice 1; SDK `engine-people.ts`, `engine-presence.ts`, `presence.ts`; `engines/nswp-engine.js`). An add-on that draws the Docent asks with `NSWP.people('{"docent":true}')` and takes its file once with `NSWP.docent()`, from the world's own site. Each frame then hands a Docent person's `root`, `pose` (each bone's turn, the hips, the fitted bones; only where it changed), `paint`, `screens`, `level` and `hat`. The kit poses it; the engine only draws it. An add-on that doesn't ask keeps the simple figure, so no world changes until Godot's add-on asks (slice 2). Also: a hat said by someone in an engine world no longer throws on the page. Docs: `docs/other-engines.md`, the plan.

- **"Your look" offers hats given to everyone** (the follow-up to slice 6; SDK `look-editor.ts`, `bagging.ts`). With `LookHats.offered` (the Bag's new `hatsOffered(coordinates)`), the Hat row lists them after the hats in the bag. One press wears one and puts it in the bag (`Bagging.wear` now adds a hat not yet in it, adding only). Where the bag can't be changed from here, the line says so plainly. The Bag tab doesn't offer them. BitPortal hands the row our twelve once they are published. Docs: `docs/controls-kit.md`, `docs/making-an-item.md`, `docs/backlog/hats.md`, the plan.

- **Hats in "Your look"** (the Docent's phase 3, slice 6; SDK `look-editor.ts`, `bagging.ts`; `trials/look-editor.mjs`). With `hats` (`LookHats`), "Your look" has a "Hat" row after "On top": the hats in their bag, one press to wear, another to take off, and "No hat".
  - A hat is worn, not part of the look: nothing to keep. It shows on the preview, and on the body beside the headset's menu.
  - The Bag gives a page what the row needs: `Bagging.hats()` (the hats in the bag that can be worn here) and `Bagging.wear(item)` (as Wear does).
  - `preview.info()` and `beside.info()` say which hat their Docent wears.
  - Trial: a stand-in bag of one throwaway-signed party hat, at a desk and in a made-up headset. Nothing is signed or published.
  - Docs: `docs/controls-kit.md` ("Your look, in the game"), `docs/making-an-item.md` ("A hat"), `docs/backlog/hats.md`, and the plan's "slice 6, as built".

- **Our worlds' own doors decode their pictures off the page's thread** (`sites/shared/world.ts`, with the kit's `decodePanorama` from the hall fix; `trials/portal-water.mjs` checks the window's picture is a bitmap uploaded as it is). Before, each door's `<img>` was decoded again on the main thread at upload, once per door as the world opened. The template's page takes it once kit 0.115.1 is vendored there (`scripts/template-parity.json` says so till then). `import.createFigure` is out of the parity list: our page no longer uses it since the Docent became the only body.

- **"Your look" in a headset: your whole body beside the menu** (the Docent's phase 3, slice 5; SDK `look-editor.ts`, `console.ts`; `trials/look-editor.mjs`). While "Your look" is the section open in a headset, the visitor's own body stands half a metre past the menu's left edge (`LOOK_BESIDE_GAP`), away from the chat panel, on the floor, facing them. It is the one place they see themselves.
  - It's the Docent in the look being changed, at their size where a headset read it (`LookEditorOptions.size`), or their own model where this world draws one. A colour chosen shows on it at once.
  - The card draws no small view as well. It is gone when another tab is up or the menu is put away.
  - A page adds `editor.beside.group` to the scene and steps it each frame with its console (`LookBeside`). `XrConsole.section` is new: the section the console has open.
  - Docs: "Your look, in the game" in `docs/controls-kit.md`, and the plan's "slice 5, as built".

- **A hall of doors no longer stutters as the visitor walks it** (docs/backlog/cyberspace-stutters-over-time.md; SDK `door-hall.ts`, `door-offers.ts`, `home.ts`, `three.ts`). BitPortal's soak trial found the kit's halls the biggest cause of Cyberspace stuttering after a couple of minutes at a desk.
  - A door's picture is decoded off the page's thread (`decodePanorama`, new: `createImageBitmap`, already the right way up, so three.js uploads it as it is), at `HALL_PICTURE_SIZE` (1024x512, new) whatever size its file is, and checked with the browser's own hashing.
  - Pictures are kept by their hash (`HALL_PICTURES_KEPT`, new: 8 that no doorway shows, besides those shown), shared by every hall on the page. A picture walked past again is not fetched, checked, decoded or uploaded again. `HALL_PICTURES_MOST` is as it was.
  - The last `HALL_GATES_KEPT` (new: 8) doorways taken away are kept to stand again as they were, not built afresh.
  - A door's tiles share their pictures with every door showing the same (`OFFER_TILES_KEPT`, new: 64 kept that none shows), and telling a door the offers it already shows draws nothing.
  - A doorway's sign is drawn once for a kind, an items rule and a rating set together, at the end of what the page is doing.
  - `PortalGate.showThrough(pano, { keepPicture: true })` (new): the picture stays the caller's when the doorway goes.
  - A door the visitor pressed to see where it leads shows its picture first, however many cleared doors stand nearer. Before, it was let go at the next step where eight stood nearer (found by the hall trial's new check).
  - Measured with BitPortal's `trials/cyberspace-soak.mjs`, 3 minutes at a desk, minutes 1, 2 and 3:
    - panorama uploads went from 23, 10 and 9 a minute (1,897, 1,303 and 904 ms of the main thread; worst 425 ms) to none after arriving;
    - new canvases went from 794, 210 and 210 a minute to 90, 0 and 0;
    - both soak checks pass now (no upload over 16 ms after minute 1; no picture uploaded again after minute 2): 10 of 10, from 8.
  - `trials/door-hall.mjs` checks each picture is an ImageBitmap uploaded at 1024x512 in under a frame (worst 2.4 ms at a desk, 4.9 on a phone, 4.1 in a headset, in software WebGL), and each fetched once however many doors show it.

- **"Your look" in the menu, with your own body live** (the Docent's phase 3, slice 4; SDK `look-editor.ts`: `addLookEditor`, `createLookPreview`, `LookEditorOptions`, `LookPreview`; `trials/look-editor.mjs`). A section that draws the visitor's own Docent turning in its card, or their own model where the world draws one.
  - It changes the shell, trim and glow (a dozen named colours each), the finish, what is on top, and what the eye and the chest show (picture, banner, mark, or one emoji, picked or typed).
  - A change shows at once on the preview. "Keep this look" saves it through the page's own store, and "Back" puts it as it was.
  - The preview has its own small view, drawn only while the menu is up, and let go four seconds after.
  - Offered by a client's page (BitPortal's, in slice 8); a world's own page keeps "Change how you look". Our page offers it only to a trial.
- **The menu's turning card stops as soon as the menu is put away** (`ui/hud.ts`). At a desk it drew on for a moment behind a closed menu; now `open` is checked too, so the Bag's turning pictures stop at once.

- **The Docent is the only standard body** (the Docent's phase 3, slice 3; SDK `presence.ts`, `camera.ts`, new `stand-in.ts`; `trials/docent-stand-in.mjs`). Other people are the Docent in every Three.js world.
  - A world's `figureStyle.material` and `.omit` (the old figure's) are read and ignored, with one console line; its `palette` still re-colours the Docent. A world that dresses everyone its own way (`dress: "own"`) gets the Docent in its palette.
  - While the Docent's file is coming, or where it can't be had, a plain stand-in holds each person's place: a dim capsule in their colour under their name, one draw. Never the old figure.
  - The selfie draws the Docent, or nobody if its file can't be had.
  - People's own models still draw where a world allows them.
  - Only a world made with another engine still asks for the old figure's shapes (`figure: "simple"`), until its engine draws the Docent (slice 7).
  - Our page's `figure` trial hook is gone.
  - Docs: `docs/add-your-site.md`, `docs/grid-look.md`, and the kit plugin's `write-a-scene` skill.

- **`npm run template:parity` no longer writes down the item lists** (`scripts/template-parity.json`): the template's page hands its world's own lists to the presence and the Bag now (template PR 180, on the vendored kit 0.115.0).

- **The twelve hats as our own items, ready to sign** (docs/backlog/hats.md; the Docent's phase 3, slice 6; `sites/items/hats.json`, `scripts/make-items.mjs`; `trials/hat-items.mjs`). The 3D artist's twelve (bitportal-art 552b432) are `horns`, `aerial`, `bubbles`, `party`, `propeller`, `sprout`, `crown`, `ears`, `bulb`, `dish`, `flame` and `unihorn`. Their files are in `sites/items/models/` by hash and served from the Grove's `/items/`.
  - `make-items` writes each one's words (`wearable`, fitting the `head`, its `tint:<part>` colours, an `idle` clip for the two that move, a short description) after checking its hash, the hat's limits, its tints and its clip.
  - Offered in no world. Signing them (`sign-as`) and publishing them are the owner's word.
  - Docs: "A hat" in `docs/making-an-item.md`, and the plugin's `make-an-item` skill.

## 0.115.0

- **The Docent's eye and chest show what each person's look chooses** (the Docent's phase 3, slice 2; SDK `presence.ts`, `camera.ts`, `docent-screens.ts`; `trials/docent.mjs`). Presence paints both screens through core's `docentScreens`:
  - the eye: an emoji written just now, then `/face`, then the look's `eye` (picture, mark or an emoji), then the mark's face;
  - the chest: the look's `chest` (banner, picture, mark or an emoji), then the mark.
  
  A chest that shows their picture fetches it at the chest's own dots, and a chest emoji fills the chest (`emojiDots(emoji, CHEST_DOTS)`). The chest is drawn again only when what it shows changes. The selfie shows the same. A look that chose nothing shows as before.

- **A look's `eye` and `chest`: what the Docent's screens show** (the Docent's phase 3, slice 1; protocol/05-looks.md, "The eye and the chest"; core `LOOK_EYES`, `LOOK_CHESTS`, `cleanEye`, `cleanChest`, `docentScreens`, and `Look.eye`/`.chest`). The eye is `picture`, `mark` or one emoji, and the chest `banner`, `picture`, `mark` or one emoji. Each is chosen like any part, written as a `simple` tag or inline, and until chosen they are `picture` and `banner`, so every look ever kept shows as today.
  - `docentScreens` works out what each screen shows, the same everywhere. The eye: an emoji written just now, then `/face`, then the look's `eye`, then the mark's face. The chest: the look's `chest`, then the mark. A picture or banner shows only where pictures are shown and the person isn't a guest; an emoji only where the chat is shown.
  - NSWP-05 now says the standard body is the Docent: the old parts are still read and never refused, and the Docent draws colours, finish, accessory, eye and chest.
  - Vectors: `looks.json` gains `eyes`, `chests`, `screens`, and inline looks with `eye` and `chest`.
  - Nothing draws them yet: presence paints them in slice 2.

## 0.115.0

- **`sign-as … bitgate-list add … --new`: an operator's first list** (`scripts/sign-as.mjs`). BitGate asks for `--new` where no copy of a list is found on the relays, as for the owner's first `worlds-blocked`. sign-as now passes it with `add` only, and refuses it with `remove`. BitGate itself refuses it where a copy exists. Docs: sign-as's header and `--help`, the README, and the plan's step 5.

- **`sign-as … bitgate-list`: an operator's list changed through BitGate's own command, with sign-as's checks** (the block-list test, `docs/backlog/worlds-by-block-list.md` step 5). `node scripts/sign-as.mjs <npub> bitgate-list add|remove <list> <entry> [--namespace] [--relays] [--yes]` runs `bitgate lists` in the checkout `BITGATE_CHECKOUT` names (left out, `~/Documents/GitHub/bitgate-lists`). It hands it the key file keys.json names, once the key derives to that npub. Only `add` and `remove`, one list and one entry, and those three flags are passed. Without `--yes` it is BitGate's dry run; with `--yes` BitGate signs and publishes, so `--yes` is passed only at the owner's word. Docs: sign-as's usage and `--help`, the README, and the plan.

- **`demos/block-test-world/`: a harmless world from the template, to try a portal's block list on** (`docs/backlog/worlds-by-block-list.md`). "Block-list test world" keeps only what changed in a fresh copy of the template at 689b287 (`world.json`, `home.json`), as `sites/template-demo/` does. Its README gives every step: the owner's test key (`save-key --new`), the copy, his `.vercel.app` address and `npm run preview`, `sign-as` on the world, the template's own check and build, his deploy and `nswp publish`. The home layout is left unsigned on purpose, and the README says why. It is never in our sites.json (`packages/core/test/demos-kept-out.test.ts`). Nothing is signed, deployed or published yet.

- **`node scripts/save-key.mjs --new`: the owner makes a fresh key here and saves it** (the block-list test, `docs/backlog/worlds-by-block-list.md`). It asks for nothing and makes the key from this machine's own randomness. It shows only its npub and saves it once he says yes, exactly as a pasted nsec is saved: `~/.config/bitblocks/keys/<npub>.key` (600, in a folder at 700) and its `keys.json` entry, where `sign-as` finds it. The key is never shown. Like the rest of save-key, it runs only in his own terminal, never from a pipe or a script. Docs: the script's header, the README, `sign-as`'s help, and the plan.

- **A world made with another engine holds visitors to its own lists of items** (SDK `engine-items.ts`, `engine-presence.ts`; Godot `NswpItems.items_only` and `items_refused`; `trials/engine-item-lists.mjs`). `NSWP.items` takes `items_only` and `items_refused` beside `rule`, as the world's announcement says them, and hands them to the same presence, play and Bag a Three.js world runs. A refused item is drawn on nobody, does nothing, and says "Not allowed here" in its holder's Bag. Docs: `docs/other-engines.md` and the Godot addon's README.

- **A world's own lists of the items it takes** (protocol/17-items.md, "A world's lists"; the owner, 2026-12-02: "worlds should be able to allow all items, block all items, or have a black list or whitelist as well per world"). Core: `item-lists.ts` (`ItemLists`, `itemAllowed`, `cleanItemLists`, `itemListsIssue`, `ITEMS_LISTED_MOST`, `ITEM_REFUSED_WORDS`); `World` and `WorldInput` `items_only` and `items_refused`; `itemsWords` takes the world. SDK: `itemLists` on `createPresence`, `createPlay` and `addBagControls`, and `lists` on `mayHold` and `mayWear`. Also `trials/item-lists.mjs`.
  - In world.json, `items_only` and `items_refused`. In the announcement, one `["items-only", …]` or `["items-refused", …]` tag for each entry: an item's coordinate, or a maker's key for all of their items.
  - `none` refuses every item whatever the lists say. Only-these lets in only what it names; all-but refuses what it names; with both, a refusal beats an allowing. A malformed entry is skipped and counted, never read as every item. An only-these list with nothing usable in it lets no item in.
  - At most 64 entries in each list (`ITEMS_LISTED_MOST`): two full lists are about 18 KB, well inside what relays take for an announcement every door fetches. A reader ignores the rest.
  - The world decides, never the item. A refused item isn't drawn on anyone (held or worn) and doesn't run its script, and nothing it sends out, sounds or plays is taken. Its holder sees "Not allowed here" on it in the Bag, and it stays in their bag.
  - A door says "Only some items here" for a world with either list. A `play` world keeps "Items are part of play here".
  - A world can't offer what it refuses, and its lists are signed only as a reader takes them. `nswp sign-world` refuses a list over the most, a malformed entry, or an offered item its own rule or lists refuse. The builds (our sites and the Foundry) refuse the same.
  - The template's half (`ctx`, its world.json docs, `npm run doors`) follows on the release that carries this. `createPresence.itemLists` is written down in `scripts/template-parity.json` until then.
  - Kept current (the owner's standing rule, `docs/backlog/docs-kept-current-everywhere.md`): NSWP-17; `docs/making-an-item.md`, `docs/a-game-with-items.md` and `docs/controls-kit.md`; and the kit plugin's `make-an-item`, `a-game-with-items` and `doors-and-announcing` skills, each saying the lists come with the release after 0.114.0.

- **A hall's end says it is the end as soon as the feed has said so** (SDK `door-hall.ts`; BitPortal's finding). With a 13-door hall the state was "done" while the sign at its end still said "More doors are on their way", until the hall was next stepped. That happens only when the visitor moves, on a page that steps its hall only then. The end (and "Couldn't load more. Trying again.") is now drawn the moment a page comes or fails, as well as at each step.

- **`scripts/sign-as.mjs`: signing as one of the owner's keys, named by its npub** (the owner, 2026-12-02: the BitPortal key is to sign all our real worlds). It reads the owner's own `~/.config/bitblocks/keys.json`, which he writes himself. It refuses a keys.json others can change, a key file that isn't the runner's own or that group or others can read, and a key that doesn't derive to the npub asked for. It hands the key file only to the kit's own `sign-world`, `sign-list` or `sign-item`, never prints, copies or moves the key, checks that what it wrote is signed as that npub, and never publishes. Tested with throwaway keys in temporary folders.
  - **`scripts/save-key.mjs`: the owner saves one of his keys from its nsec, where sign-as finds it** (the owner's ask, 2026-12-02). Only he runs it, in his own terminal: it reads the nsec with nothing shown, refuses a pipe, an argument or the environment, shows only the npub and asks before saving. It writes `~/.config/bitblocks/keys/<npub>.key` (600, in a folder at 700) and its entry in `keys.json` (600), never overwrites a different key, has no network, and clears what it held where Node allows. The key is kept unencrypted, readable only by his user.

- **`npm run template:parity` no longer writes down the hall** (`scripts/template-parity.json`): the template's page has `createDoorHall`, `followHall` and `ctx.useHall` now, with `ctx.dropPortals` (template PR 177, on the vendored kit 0.114.0).

## 0.114.0

- **`controls.setTitle(title, sub?)`: a place inside a page says which it is** (SDK `ui/model.ts`; asked by BitPortal). A page with more than one place (Cyberspace, a scene of /walk/) renames itself in the menu's title card and in a client's description of the world. `sub` is the line under the name, the address given at the start until then; left out, it stays. The page used to change the options object the title is read from; it still can.

- **Our worlds' page takes a hall** (the hall of doors, step 3, part 3; `sites/shared/world.ts`: `kit.useHall(hall, { section })`; `trials/world-hall.mjs`). The hall's doorways are the world's own: walked into, pointed at ("World 1, at world-1.example"), listed in "Doors here", taken by the visitor's Airlock like any door, with the world's crossing out. The visitor may stand in its corridor past where the world itself ends, and `hall.update` runs each frame from their head. The page's doors are held by reference now, its own first and then the hall's, so a doorway taken away leaves nothing pointing at it.
  - No live world has a hall. The trial stands one in the Grove by a trial hook (`standHall`, `hall`): eighty doors fed a page at a time, walked 45 m, a held picture and "Check this site" each fetched once at their press, an unsigned door "Not checked" with nothing to check with, and "Travel here" and walking into a door each going to the Airlock.
  - The template's half (`ctx.useHall`) waits for the release that carries the hall: written down in `scripts/template-parity.json` until then.

- **A page takes a hall's doorways as they come** (the hall of doors, step 3, part 1; SDK `follow-hall.ts`: `followHall`, `HallPageHooks`, `FollowedHall`, `HallChecked`, `checkHallDoor`, `HALL_SECTION`, `SITE_CHECK_KEPT_MS`; `door-hall.ts`: `HallDoor.announcement`, `HallDoor.listedBy`, `onPage`, a doorway told gone before it is disposed; `door-controls.ts`: a door's `vouched` may be `unchecked`, "Not checked", or `not-verified`). The page is told of each doorway as it stands and before it goes (`add`, `drop`), sends a visitor through by its own way (`travel`), and the hall's standing doors are listed in a menu section of their own, "Doors here" unless named.
  - **A feeder may not make the kit's claims.** A door's `label` and `why` are drawn as the world's words. The tiles beside it and what kind of place it is come only from its signed announcement, and only where that names where the door leads. "Listed by …" comes only from a signed list naming its world. Whether its site vouches for it is never a feeder's to say: its card says "Not checked", with "Check this site", which asks that site's manifest at the visitor's own press and keeps the answer a day. What people thought is the kit's own tally (`createDoorRatings`), asked once for each page of doors.
  - Not yet in any page: the template and our worlds' page take it next.

- **A hall of doors** (the hall of doors, step 2; SDK `door-hall.ts`: `createDoorHall`, `DoorHall`, `DoorHallOptions`, `HallPage`, `HallDoor`, `HallDevice`, `HALL_DOORS_MOST`, `HALL_PICTURES_MOST`, `HALL_WORDS`; `trials/door-hall.mjs`). A corridor lined on both sides with doorways at `DOOR_SPACING`, taking its doors from whatever feeds it, a page at a time (`feed(cursor)` → `{ doors, next }`). It builds the next stretch as the visitor nears the end and takes away what is far behind (`PortalGate.dispose()`), so it costs the same however far they walk: at most 24 doorways and 8 pictures at once at a desk, 16 and 4 on a phone and in a headset. A door's picture loads as the visitor nears it only where its feeder cleared it (`pictureNow`); a stranger's loads only at that door's own press (`seeWhereItLeads`). A page that is slow or failed never leaves a blank wall: unlit arches and "More doors are on their way" or "Couldn't load more. Trying again.", asked again with growing gaps; a feed with no more ends in a lit arch, "That's all for now". The words are the kit's; a feeder gives only a door's `label` and `why`. `look: "neon"` draws its doorways with `frame: "wire"`. It knows nothing of feeds or search. Not yet in any page: step 3.
- **A wire doorway is lighter:** about 770 triangles (was about 4,000), its posts one tube segment each and its round head twenty, four sides round.

- **A doorway can be taken away for good, and drawn as lit edges** (SDK `home.ts`: `PortalGate.dispose()`, `PortalGateOptions.frame` `"wire"`, `wireFrameGeometry`; the hall of doors, step 1). `dispose()` takes a doorway out of whatever holds it and gives back everything it made: its sign, veil, glow, offers, frame material, and the window and picture `showThrough` was handed. The shapes every doorway shares are kept. `frame: "wire"` draws the arch's edges as thin lit tubes of the doorway's colour, unlit and not tone-mapped, for a neon place (Cyberspace). One shape is shared by every wire doorway, so its frame is one draw. The polished frame stays the default.

- **`npm run template:parity` no longer writes down the bag's adding** (`scripts/template-parity.json`): the template's page has `worldBagAdd`, `offerItemFor` and `ctx.offerItem` now (template PR 175, on the vendored kit 0.113.0).

## 0.113.0

- **The dart blaster is offered in every world** (`items_offered` in each `sites/*/world.json`, with `itemsOffered` in each world's `src/main.ts`; the owner, 2026-12-02: "Ok yes for dart gun everywhere"). In a world opened without BitPortal's shell, its tile in the Bag puts it in the visitor's bag in one press: an account is asked once, a guest isn't. It is in each world's manifest only, never its signed announcement, so nothing is signed again. The Starter Home's `world.json` says it too, for when the template writes `items_offered`. The Foundry offers nothing: its engine's Bag doesn't add by `bagAdd` yet.

- **`kit.offerItem`: one offer for each thing** (SDK `bag-add.ts`, `offerItemFor`). Offering the same thing again puts its last offer away first, and `kit.offerItem(thing, "")` takes it away. A scene that offers things room by room no longer keeps adding sets of meanings (asked at PR 874's review).

- **Whether a world may fill the screen is asked only where it may matter, and once** (SDK `ui/fullscreen.ts`, `pageMayFill`; `client-frame.ts`, `clientScreenSettled`, `SCREEN_WAIT_MS`; `trials/fullscreen-in-frame.mjs`). BitPortal's finding: in WebKit, the Grove's frame under its shell (`fullscreen 'none'`) reported "Permission policy 'Fullscreen' check failed" as page errors, 11 there and 63 in this trial, as the menu's Full screen row read `document.fullscreenEnabled` at every drawing. Now it is read once, in a try; in a frame, never where the page above holds the screen, and not before the page above has spoken or stayed silent for 2 s. Under the shell: none. Under a page above that says nothing: at most one, in WebKit.

- **A world's page under a client refuses the browser's Ctrl shortcuts for the game's keys** (SDK `keep-open.ts`, `refuseShortcuts`; `trials/keep-open-frame.mjs`). BitPortal's finding: with the world's frame focused, Ctrl+R, Ctrl+F, Ctrl+S and Ctrl+D reached the world's page, where nothing refused them, and Ctrl+R reloaded the shell. Now a world's page in a frame runs the refusing part of `keepOpen` alone, by the same rule (Ctrl or Cmd with a game key while the game's keys are in use, never in a box being typed in). Asking before leaving and holding the keys stay the client page's.

- **A world putting one thing it offers in its visitor's bag** (BitLogin's `bagAdd`; core `bag.ts` (`isBagAdded`, `BAG_ADD_REFUSALS`, `ITEMS_OFFERED_MOST`, `itemsOffered`, `offeredItem`, `offeredCoordinate`), `signing.ts` (`SIGNER_MORE` "items", `bagAdd`, `bagAdded`, `refused`'s `why`), `manifest.ts` (`itemsOffered`); SDK `signer.ts` (`signer.bagAdd`, `BagAdded`, `BAG_ADD_WAIT_MS`), `bag.ts` (`BagOptions.addOne`, `mayAdd`, `bag.canAdd()`, `ADD_REFUSED`), `bagging.ts` (`press`), `bag-add.ts` (`worldBagAdd`, `offerItemFor`), `signer-ask.ts`; `kit.offerItem`; spec §7.2 and NSWP-17; `trials/bag-add.mjs`).
  - In a world opened without a client that writes the bag, a press on a thing the world offers holds it and puts it in the bag in the same press: on its tile in the Bag, or on the thing in the world (`kit.offerItem`). An account is asked once to let the world (`items`); a guest isn't.
  - The visitor's sign-in address finds the newest bag, puts the one item last and signs; the world checks what came back is their bag naming the item (`isBagAdded`) and publishes it. Never a removal. Its four refusals are said plainly: "This can't be added." / "Your bag couldn't be read. Try again." / "Your bag is full." / "Try again later."
  - What a world offers is `items_offered` in its world.json and its manifest (60 at most); a scene may offer only what that lists. Every world here has an empty list: none of the live worlds offers anything yet.
  - Under a client that writes the bag (BitPortal's shell), nothing changes.
  - A `Bag` has `canAdd()` beside `canChange()`: a client with a Bag of its own adds it.

## 0.112.0

- **`trials/crouch-view.mjs` measures pace as the world steps it** (the trial only). It counts only the frames in which the visitor moved, from the camera's unrounded place, over 2-second walks; each tap walk starts from the same spot and leaves out its short last step; and a failed check prints what it measured. It had failed 2 runs in 20 at a load of 8 to 9: the trial's measuring, not the kit's pace.

- **A walk a tap begins slows while crouched** (SDK `stroll.ts`, `crouched`). Crouched at a desk or on a phone, a walk a tap began goes at `CROUCH_PACE` of a walk, and a run stops, as the keys' walk already does (keys plan, step 3; the orchestrator, 2026-12-02).

- **A box to type in lets the view's pointer go** (SDK `fps.ts`; `trials/pointer-for-typing.mjs`). A kit panel opened while the view holds the pointer (the Note, from a bar key or a world's code) used to leave the pointer held, so a click meant for its box went to the view. Found in Firefox, which takes the pointer again at any key press. Now, when a box to type in takes the focus while the view holds the pointer, the pointer is let go, as for the menu.

- **The view goes down with crouch at a desk** (keys held while playing, step 3; SDK `crouch.ts` (`createCrouch`, `Crouch`, `CROUCH_DROP`, `CROUCH_PACE`, `CROUCH_EASE_S`), `fps.ts` (`crouched`), `means.ts` (the hub's `held`), `ui/model.ts` (`heldMeaning`); `trials/crouch-view.mjs`). Where a world means crouch and it is held (Ctrl or C, the phone pad's Crouch button, or a world's own code), the eye goes down 0.45 m, eased over 0.15 s, and back up on release. Walking is half a walk's pace, with no run. At a casual and an intense desk and on a phone; never in a headset. The same in every world. A walk a tap began keeps its own pace.

- **`npm run release:prepare` asks BitPortal's list of the kit's entries first** (`scripts/release-prepare.mjs`, `checkPortalEntries`). At step 0, beside `template:parity`, it runs BitPortal's own `sdkEntries` (its `scripts/sdk-entries.mjs`, as fetched) against the kit's `packages/sdk/package.json` exports (as fetched). An entry BitPortal doesn't know stops the release before anything is cut, in BitPortal's own words. Kit 0.112.0 stopped at BitPortal's vendor step for `nswp-sdk/keep-open`, after its version was merged. The kit's guide says to name a new entry in BitPortal's and the template's lists in the same go.

## 0.112.0

- **A game a slip of the fingers can't close** (keys held while playing, step 2; SDK `keep-open.ts` (`keepOpen`, `GAME_KEYS`, `CANT_HOLD_KEYS`, `KeepOpenOptions`, `KeepOpen`), the entry `nswp-sdk/keep-open`; `ui/fullscreen.ts` (`holdKeys`, `keysHeld`, `canHoldKeys`), `means.ts` (`crouchOnCtrl`, `plainPress`), `leaving.ts`; `trials/keep-open.mjs`). The kit's world page runs it, and a client's page can run the same.
  - While a round is played (`setPlaying`), leaving the page asks first, in the browser's own words. Never through the kit's own ways out: a door, home, the doors, the page loaded afresh.
  - In full screen at a desk, the game's keys are held with Escape where the browser lets it (Chromium's), so Ctrl+W there is only W. One lock for the page: Escape and the game's keys are asked for together. Given back out of full screen, in a headset, and while the page is hidden. Where the browser can't hold keys (Firefox, Safari), the kit says so once.
  - While the game's keys are in use, Ctrl (or Cmd) with one of them has its browser shortcut refused, never in a box being typed in. Ctrl+W, Ctrl+T and Ctrl+N no page may refuse.
  - Crouched on Ctrl, the kit's other keys count as themselves, as crouched on C: Space jumps, F uses, R reloads and M is the menu; the bar's number keys and the summons ask the same rule (the orchestrator, 2026-12-02). Step 1's "a key pressed with Ctrl held is never a meaning" holds only while Ctrl isn't crouch.

- **`npm run template:parity` no longer writes down the Help tab's kit words or a doorway's ripple** (`scripts/template-parity.json`): the template's page has both now (template PR 171, `helpWords` and `ripplePortal`, on the vendored kit 0.111.0).

- **Crouch on Ctrl at a desk** (keys held while playing, step 1; core `MeaningBinding.also`, `MEANING_TABLE`, `meaningsOfKey`; SDK `means.ts`). At an intense and a casual desk, crouch is held on the left Ctrl, and on the right Ctrl and C as well; the table says "Ctrl or C". A binding's `also` names the keys that give its meaning beside its `code`.
  - The means hub hears a Ctrl key itself. A key pressed with Ctrl held is still never a meaning: it is the browser's or the page's.
  - A meaning held on two keys at once (Ctrl and C) is let up with the last of them.
  - Ctrl held in a browser still reaches the browser's own shortcuts (Ctrl+W closes the tab). Holding them while playing is step 2 (`keepOpen`).

- **`npm run template:parity` also watches what each page imports from the kit** (`scripts/template-parity.mjs`, `kitImports`). A kit function our worlds' page imports and the template's doesn't fails the check, unless it is written down. The touch pad's `createTouchPad` and `padMeanings` showed only this way. Against the template as it was on 2026-12-02 before its frame guard, it names `createFrameGuard`. Written down today:
  - the pad, until the release that vendors it;
  - our worlds' own building kit, Docents and figures;
  - the paid gate, not wanted in the template now;
  - two gaps not briefed: the Help tab's kit words on moving (`helpWords`), and a doorway's water rippling where someone went through it (`ripplePortal`).

- **The kit's own stick and buttons on a touch screen** (intent in every mode, step 6; SDK `touch-pad.ts` (`createTouchPad`, `TouchPad`, `PadButtons`, `RUN_PAST`, `STICK_REST`, `PAD_SIZES`), `held-view.ts` (`HELD_HOLD_TOUCH`), `offer.ts`, `ui/model.ts` (`controls.pad`, `setPad`; `padMeanings`, the pad's own way to give a meaning), `ui/hud.ts`, `item-controls.ts`, `sites/shared/world.ts`; `trials/phone-pad.mjs`). Where a place's `controls.offer({ pad })` is taken on a touch screen, the kit's own stick and buttons come up until the place is left.
  - The stick under the left thumb walks; pushed right out, it runs.
  - Fire large, with Reload and Crouch small, round the corner on the right: upright, Reload above Fire and Crouch below; on its side, up the right edge.
  - Each button gives its meaning to a world's `means`, as a key does, and Fire and Reload are the held item's own presses too. A button shows only where something means it.
  - The held thing is laid out with them, clear of every part: upright `HELD_HOLD_TOUCH` (across 0.59), on its side the desk's hold.
  - While the pad is up the bar steps aside, upright and on its side (the owner, 2026-12-02); the title and the mark stay. The thumb buttons give way to it, what is said stands over the stick, and the held item's hint says the stick walks (a tap walks again once the pad is put away).

## 0.111.0

- **A check that the world template's page does for a visitor what our worlds' page does: `npm run template:parity`** (`scripts/template-parity.mjs`, `scripts/template-parity.json`).
  - It reads both pages as text: the options each hands the kit's `createXrInput`, `createPresence`, `createConsole` and `createFps` (nested ones too, such as `createPresence.arrival.jump`), every `controls.<call>(`, and what each hands a world's own code (`WorldKit` against `SceneContext`).
  - It fails on anything ours has that the template's doesn't, unless it is written down with its reason and the date it was accepted. An entry no longer needed is said.
  - The gate runs it against the sibling `../nswp-world-template`'s `origin/main` as last fetched, beside NSWP's main folder, and says "skipped" where there is none.
  - `npm run release:prepare` runs it first, against the template's `origin/main` as it fetches it, before anything is cut.

- **Items in play handed to a world's own code: `kit.play`** (SDK `world-play.ts` (`worldPlay`, `WorldPlay`, `WorldLanded`, `WorldBody`, `WORLD_BODIES_MOST`), from `nswp-sdk/three` with `Landed` and `PlayBody`; `sites/shared/world.ts`; `trials/world-play.mjs`). Where a world's items rule is `play`, its code has six calls of the kit's own play:
  - `onLanded`: where a thing sent came to rest, on what (`on`: world, person or body; `who`), by whom, and whether it was this visitor's own (`mine`);
  - `supply` and `refill`;
  - `sentBy`;
  - `bodyHolds` and `sendFor`: the world's own bodies holding an item, checked as anyone's held item is, with no script, at most 32 at once, and firing it by its own words.
  - On a person, a landing is handed only as that person's own say. This page's guess about someone else never is, and `object` is never a person's figure.
  - Nothing new is said to the room. Nothing fires, reloads, gives or takes what a visitor holds.
  - The game guide's worked example now counts a shot in every way of playing. The template takes it with the next release.
  - `WORLD_PART_STOPPED` (the words a visitor is told when part of a world's frame stops) is now given by `nswp-sdk/three`, so the template takes the same words at its next vendor.

- **Fixed: `docs/start.md` said what `check:live` ends with wrongly.** A site that is up and not yet announced ends `Reachable, but not verified.`, and it can't say `Verified world.` before the first announcement. Found while the kit's plugin was written (NSWP 840).

- **Three guides for strangers: controls in every way of playing, making an item, a game with items** (`docs/controls-in-every-mode.md`, `docs/making-an-item.md`, `docs/a-game-with-items.md`, each from `docs/start.md`). Each is written from the kit as it is, names the backlog entry wherever the kit stops, and has a worked example the gate checks, so it can't go stale silently:
  - the controls guide has a range in a world (`docs/examples/controls-in-every-mode.ts`), run against the kit's controls; its table is checked against the kit's table, cell by cell;
  - the item guide has the kit's own dart blaster: its words, script and file hashes checked against `items.json`, built and read back by the core; its limits checked against the core's;
  - the game guide has a round of target practice (`docs/examples/a-round.ts`), run against the kit's controls; the words it says go to the room are checked against the room's.
  - Two backlog entries for what the guides found missing: `items-made-by-strangers` and `play-from-a-worlds-code`.

- **An offer turned down stays turned down for the visit, by kind; the pad's words; a most for `things`; the click hover looked for every third frame** (SDK `offer.ts` (`OFFER_WORDS.pad` "Show game controls", `padShort` "Controls"), `means.ts` (`MEANT_THINGS_MOST`), `sites/shared/world.ts`; `trials/place-offer.mjs`).
  - After a "Not now", a later offer of the same kind in that visit, whatever its words, comes up already turned down: its row in Moving only, nothing on the bar, nothing said, and the world told `taken: false` at once. Asked for from its row, it is taken, and the kind is the visitor's again.
  - The pad's offer is "Show game controls" in Moving and "Controls" on the bar.
  - A meaning is taken on at most 200 things: past it, the rest give nothing, and the console says so once.
  - At a desk, the thing under the pointer is looked for every third frame, as the floor's ring is.

- **A place offers more than walking about, and the visitor takes it or not** (intent in every mode, step 5; SDK `offer.ts` (`PlaceOffer`, `PlaceOffered`, `OFFER_WORDS`, `OFFER_ROW`, `OFFER_WAITS_MS`, `OFFER_AFTER_TABS`), `ui/model.ts` (`controls.offer`), `menu-above.ts`; `trials/place-offer.mjs`). `controls.offer({ pad, intense, says })`: a stick and buttons on a touch screen, the intense way at a casual desk.
  - The world's one line is said once a visit. The rows are the kit's own words: "Show them" or "Play the intense way", with "Not now" beside it, in Moving. In the kit's own menu the first also leads the bar. Under a client only the rows go up, never the bar's.
  - Taken at a casual desk, it is the visitor's own intense switch. On a phone the world is told taken; the kit's own stick and buttons come with step 6.
  - Turned down, the world is told no, and it is not put to them again that visit. Its row stays in Moving, for them to ask for it.
  - In a headset nothing is shown or said, and the world is told no at once.
  - One offer at a time, behind the kit's own questions (how they move, BitLogin's asks), and never sooner than 2 s after the page is up.
  - Nothing live offers yet.

- **Fixed: in a headset, the row pointed at in the menu kept its old words after a press** (SDK `console-sheet.ts`; `trials/forward-repaint.mjs`). What is pointed at comes forward as a piece of its own, cut from the menu's picture when the ray first rests on it. A switch row pressed with the ray still on it ("Profile pictures: on", then "off") kept showing the old words until the ray moved off. Now, while the same thing stays pointed at, the piece is cut again whenever the menu is drawn anew, and stays as far forward. Seen in PR 830's picture.

- **A click or a tap on a thing means what the world said of it** (intent in every mode, step 5's second half; SDK `means.ts` (`MeaningSaid.things`, `MeantThing`, `CLICKED_MEANINGS`, `MEAN_REACH`; a listener is told the thing), `ui/model.ts` (`controls.meantThings`, `controls.meanOn`), `sites/shared/world.ts`; `trials/clicks-by-meaning.mjs`). A world names the things a meaning is meant on (`controls.means([{ meaning: "take", says: "Take the ball", things: [ball] }])`). At a casual desk and on a phone, a click or a tap on one tells the world that meaning, with that thing. Further than 2 m along the floor, the visitor walks there first, stopping just inside the reach, clear of the bar at the foot of the view, and it is meant if they got there. `fire` reaches anything in view. A hold such as `fire` is given and let go at once. The pointer over such a thing shows the world's words beside the controls, and a hand. It is given by a click for `use`, `interact`, `take`, `let-go`, `fire`, `strike` and `choose`. Nothing live says any things yet.

## 0.110.0

- **What the kit says is seen in a headset** (SDK `said-line.ts` (`createSaidLine`, `SAID_LINE`, `SaidLine`, `SaidBeside`), `console.ts` (`XrConsole.saying`); `trials/headset-said.mjs`). In a headset the flat controls aren't drawn, so what the kit says (`controls.say`: what is held or put away, a refusal's reason, a part of a world that stopped) was a sound at most. Now it is one line, low in view: 0.8 m ahead and 0.36 m below the eyes, just above the Menu button while the menu is put away, and under the open menu's bar while it is open (over it on the wrist). The newest replaces the last, and it is gone after as long as the desk's strip keeps it (4.2 s, a little more past sixty letters, 10 s at most), timed by the clock. It stays where it came up and follows only once the visitor has turned or walked well away, and it takes no ray. The console owns it, so every world with the kit's console has it. Not yet in an engine's headset console.

- **Every step of a world's frame under a guard: a world's own `update` that throws can't stop the drawing, the menu or the way out** (`sites/shared/world.ts`, `WORLD_PART_STOPPED`; SDK `three.ts` now gives `createFrameGuard`, `FRAME_GUARD_SAYS`, `FrameGuard`; `trials/world-frame-guard.mjs`). The kit's worlds run each step of a frame (how they play, hands and the menu button, panels, the crossing, walking, people, the place, the world's own update, pointing at the menu, pointing at doors and the floor, marks and doorways, the menu, what is pointed at, the doors, drawing) under one guard: a step that throws is said once in the console and left out of that frame, and the rest goes on. The visitor is told once a visit, in the kit's words: "Part of this world stopped working. The menu and the way out still work." At a desk and on a phone it is on the screen; in a headset it is the notice sound only, for now. Not changed: the world template's own plumbing (`src/plumbing/boot.ts`, the template's, with a loop of its own), and the Godot bridge (Godot runs its own frames).

- **A part of the headset's frame that throws takes only itself, and is said** (SDK `frame-guard.ts` (`createFrameGuard`), `input.ts`). A headset's input each frame is five parts: getting about and the menu (first), hands for a throw, strikes and blocks, things thrown, things carried. One that throws is said once in the console, with its stack, and left out of that frame; the others go on. Before, one throw there stopped the rest of the world's frame (its drawing, the menu, the way out of VR) every frame, and showed nowhere a page error would: the made-up headset said it raw in the console, and a Quest's browser as an uncaught error. Found by step 4's trial. The headset trials now count such a line as a failure.

- **A headset's strike and block** (intent in every mode, step 4; SDK `swing.ts` (`isBlocking`, `strikeOf`, `STRIKE_LEAST`, `STRIKE_AGAIN`), `input.ts` (`GrabOptions.strikes`, `onStrike`, `blocks`, `onBlock`; `XrInput.lastStrike`, `blocking`); `trials/strike-block.mjs`). A grabbable thing set `strikes`, swung into a shape of the world at 1 m/s or more, is told it struck: what, where, and how hard. A slower push is nothing, and a swing through is one strike. Set `blocks`, held across the front of the body, it is told a block begins and ends. By the body, no help. Opt-in: nothing live strikes or blocks yet.

## 0.109.1

- **A ball to throw in the Grove** (the owner, 2026-12-01: "Yes, add the ball"; `sites/grove/src/main.ts`; `trials/grove-ball.mjs`). A small ball on a low stand in front of the hearth, made in code. In a headset it is taken with the grip and thrown with the hand's own speed and way (`release: "throw"`); it rests on the floor, and is back on its stand 10 s after it came to rest, or at once if it is ever off the Grove's ground (15 m from the hearth) or below it. At a desk and on a phone it is a ball on a stand. It is each visitor's own: nobody else sees it thrown.
- **A headset's throw timed by the clock** (SDK `input.ts`): the hand's samples were timed by the world's steps, each no more than a tenth of a second however long a frame took, so on a page that stalled mid-swing a throw read too fast. Found by the ball's trial, on a page drawing four frames a second.

## 0.109.0

- **Reload in a headset: B or Y on the hand that holds it** (the owner's choice; intent in every mode; SDK `actions.ts` (`Intent.second`, `Locomotion.frame`'s `holding`), `input.ts` (`holding`, `onSecond`, `menuOpen`); core `MEANING_TABLE` (the headset's `second` and `reload` bound); `trials/second-press.mjs`). While a hand holds something with a second press, its B or Y is that press, and the menu and the summons are the free hand's. With nothing held, and while the console is open, B or Y on either hand is the menu, as before. A and X stay jump. Before, an item's second press had no button in a headset; it was only on the console.

## 0.108.0

- **The kept menu never throws on its cover timer** (SDK `menu-keeper.ts`): what the menu covers is told 60 ms after a change (step 6's `controls.cover()`); a menu that can't say (made without `cover`) now covers nothing as far as anyone can tell, instead of throwing on the timer, and a keeper put away has its timer cleared. Found by the release's full gate: the menu-keeper tests' stand-in menus had no `cover`, and the throws landed after the tests ended. Nothing a visitor sees was wrong: every menu the kit mounts has `cover`.

- **A throw in a headset, the hand's own** (intent in every mode, step 3; SDK `throw.ts` (`handThrow`, `THROW_WINDOW`, `THROW_MOST`), `input.ts` (`release: "throw"`, `onRelease`'s `thrown`, `lastThrow`); `trials/headset-throw.mjs`). A thing let go leaves with the speed and way the hand had over its last tenth of a second, spinning as the wrist turned, no faster than anything sent out (40 m/s), and with no help at all. With `release: "throw"` the kit flies it, falling, until it rests on the floor; every release tells `onRelease` how it was thrown, so a game can fly it itself. A still hand's let go is nought, and the thing drops.

- **An item's desk presses read from the one table** (intent in every mode, step 2b; SDK `item-controls.ts`): which mouse button fires, which raises the sight and which key is the second press come from core `MEANING_TABLE`, as every world's meanings do. The same presses as before: the left mouse fires, the right raises the sight, R reloads. The thumb buttons keep the item's own words (NSWP-17's `does`).

- **What a player means, as data, and the one table of inputs** (intent in every mode, step 2; core `MEANINGS`, `MEANING_KINDS`, `PLAYING_WAYS`, `MEANING_TABLE`, `meaningBindings`, `meaningsOfKey`, `meaningSaid`; SDK `controls.means` with `on`, `is`, `mean`, `done`; `trials/means.mjs`). A world says what a player can mean, from one list and in its own words, and hears it from every way of playing by one table in core, the same in every world; its own code and its agents mean the same things through the same call. The intense desk's keys come from the table (F use, C crouch held, R reload, Q swap, G let go, the number row while choosing). A headset's second press is in the table as not bound, until the owner chooses its button.

- **A world told how the visitor plays** (intent in every mode, step 1; `controls.moving()`, `controls.onMoving`, `controls.setMoving`; `trials/moving.mjs`): `"headset"`, `"intense"`, `"casual"` or `"touch"`, told by the world's page as it changes, so a world's own code lays out for how they play. Read on the visitor's own page only; nothing is said to a room.

- **What a visitor holds, on every flat screen alike** (games-with-items, step 6; SDK `held-view.ts`, `presence.ts` `placeMine`, `heldClearOf`, `heldOnView`; `trials/held-view.mjs`). Placed by shares of the view, the same rule at a desk and on a phone either way up: low to the right and near, seen from behind, turned in 0.07 rad, its grip off the foot of the view (the playground's D178 hold, `HELD_HOLD`), sized by its near end, and moved the least it can to keep clear of the bar and the thumb buttons. On a phone it was hidden behind Reload and Fire; now it is above them, and on its side low to the right as at a desk.
- **What the menu covers, for any world's own code** (`controls.cover()`, `controls.onCover`, `controls.setCover`; the CSS variables `--nswp-cover-top`, `-bottom`, `-left`, `-right`): told by the kept menu, whoever draws it, a moment after the bars change, never each frame. Zeros where no menu is drawn, and in a headset.

- **The Docent trial's stand-in hands are turned as held** (`trials/docent-entry.ts`): held out to each side, palm down, then a straight wrist, each turned along its forearm as drawn. Since a tracked hand's palm follows the hand's own turn, unturned stand-ins had turned the palms off the forearms (98° to 137°); now 0° to 2.5°, and `trials/docent.mjs` passes all 39 of its checks.
- **A maker's item with a picture in its model, checked under the rules** (`trials/blob-under-rules.mjs`): a model made in the trial (one triangle, a 2 by 2 picture in its file), taken in hand as any item is. As built, its picture is had; under the rules before 0.107.0 it was refused, as every maker's model's pictures were.

- **A live fault mended: one or two honest hits a round went untaken** on the page of whoever sent the thing (SDK `presence.ts`; the play test view's `hits`; `trials/hits-landed.mjs`). While someone is out (no health left), their figure blinks, and the blink was taken for their leaving: the list of people play reads left out anyone whose figure wasn't drawn that frame. Every hit they said at such a moment came to nobody, and was let go without a count. The list is now everyone in the room this page has placed (unless the crossing hides them all), whatever their figure is doing.
  - **Every way a hit word goes untaken is now counted** (`info().hits`): `again` (each is said twice), `away` (this page not in play), `muted`, `unknown` (not among the people this page knows), with `kept`, `dropped` and `late` as before.

- **A live fault mended: a Godot world's console was blank in a headset** since the add-on began drawing it (b9c261b, 2026-11-23). The add-on took its picture with `JavaScriptBridge.eval`, which runs a string as code, and a world's own rules refuse that (`script-src` with no `'unsafe-eval'`, which stays refused). It now reads the kit's interface (`consolePixels()`) and copies the bytes with `JavaScriptBridge.js_buffer_to_packed_byte_array` (Godot 4.3 or later; in an older Godot the add-on still runs, and the console isn't shown in a headset). The Godot example does the same for its own measurement. Found by `trials/godot-menu-sheet.mjs`, once it met the Foundry's own rules (below).
- **The kit's own trials meet each site's live content rules** (`scripts/site-headers.mjs`, `trials/lib.mjs` `siteRules`; 31 trials; `trials/blob-under-rules.mjs`; docs/controls-kit.md). The Docent fault mended in 0.107.0 passed every trial, because no trial served a page with a rule.
  - **One reading of what a build wrote** (`headersOf`, moved out of `scripts/serve-local.mjs` into `scripts/site-headers.mjs`): the local server and every trial that serves a site itself send the same headers the live site does.
  - **The trials that copied a rule by hand** (the guided headset test, the hands page) now read the built one: both copies had drifted from it.
  - **A stand-in client is named beside the real one** (`siteRules(dist, { "https://portal.bitblocks.network": CLIENT })`, as the local server names its local copies, by `withLocal`, now in `scripts/site-headers.mjs` too): a world lets only the real client frame it (`frame-ancestors`). Only trials and the local server name one: nothing built for the live sites changes.
  - **`trials/docent-under-rules.mjs` now looks for the body itself:** Ada's view with Ben there and after he has left must differ where his body stood. On the kit before 0.107.0 under the rules live then, it fails: 275 of 20,400 pixels differ, against 11,044 now.
  - **`trials/arcade-bar.mjs` mended:** "Start the run again" brings every lantern back, and the visitor still stood where they had caught one, so the next round began at once and the bar rightly stayed aside. They now step back to where they arrived first (0 caught after starting again; the bar back).
  - **`trials/hits-landed.mjs` counts the hit words** each page sent and heard, so a hit that goes missing can be placed.
  - **New, `trials/blob-under-rules.mjs`:** each way the kit reads a `blob:` address (fetched, drawn, played, a worker in the item box), under the rules as built and as they were before 0.107.0.

## 0.107.0

- **A world's own bodies holding and firing the same items, each page running them itself** (games-with-items, step 5; core `PLAY_LIMITS.flownEach` and `flownTop`; SDK `play.ts` (`play.bodyHolds`, `play.sendFor`, `PlayBody`, `PlayOptions.flownMost`, `info().bodies`); the test hooks `body` and `sendFor`; protocol/17-items.md; `trials/body-fires.mjs`, `trials/flown-cost.ts`).
  - **`play.bodyHolds(body, item)` and `play.sendFor(id, { at })`:** a figure the world draws fires by the item's note, from the muzzle in its hand, counting its rounds and reloading by itself, drawing on what the world gave it (`supply` and `refill` with its id), playing the moments where it stands. No script runs for it, and nothing is said to the room.
  - **Reached as people are:** a capsule under its eyes, decided on this page (`flown`), its head by where its head is; told as `Landed` with its id. Things stuck on it stay their time.
  - **How many fly at once:** no one sender more than 12 (`flownEach`); a world may raise the 48 by `flownMost`, never past 192 (`flownTop`).
  - **Flight costs less with many about:** someone beyond a step's reach is passed by without the whole test. With 100 people and 50 bodies on this machine, 48 in flight went from 2.8 to about 1 ms a frame, and 192 from 11.3 to about 4.
- **A live fault mended: a Docent's body wasn't drawn in Chromium browsers** (Chrome, Brave, the Quest's browser), in every world built by the kit; only what it held showed (`scripts/build-sites.mjs`, `scripts/build-godot-example.mjs`, SDK `docent-paint.ts` and `docent-screens.ts`; `trials/docent-under-rules.mjs`).
  - **Why:** three's loader takes a model's own pictures out of its file through `blob:` addresses, and in Chromium it fetches them. A world's `connect-src` didn't let `blob:`, so the Docent's five pictures were refused. Its paint and its eye read where on their picture each point is, and with no picture those shaders failed to compile.
  - **Now:** every page built here lets `blob:` in `connect-src`, so every model's pictures load. And a Docent material whose picture wasn't had is given one plain dot in its place (`docentPlainPicture`), so under any page's stricter rules the Docent is still drawn, in its paint.
  - The docs that tell a world's maker which content rules to set say so too (docs/controls-kit.md, docs/other-engines.md, the Godot add-on's README).

- **A world's say over what a visitor carries** (games-with-items, step 4; SDK `play.ts` (`play.supply`, `play.refill`, `play.sentBy`); the test hooks `supply` and `refill`; protocol/17-items.md; `trials/blaster-rounds.mjs`).
  - **`play.supply(name, { carried, most })`:** how many of a thing a visitor carries beyond what is loaded, kept on their device only; **`play.refill(name, n)`** when they pick some up. Left unsaid, no end of them.
  - **A reload draws on what is carried;** a dry one with none can't reload; an item that holds no count takes one a send. Its script is told `empty`, never run differently. The counter shows it: "3 / 5 · 20".
  - **`play.sentBy(pubkey)`:** what each member sent, for a world that checks it against what it gave.

- **A world told where each thing landed, and on whom; a head where the head is; a check on hits that drops no honest one** (games-with-items, step 3; SDK `play.ts` (`Landed`, `PlayOptions.onLanded`, `play.on("landed")`, `HEAD_BALL`, `HIT_MARGIN`, `PlayPerson.turn`), `presence.ts`; protocol/17-items.md; `trials/hits-landed.mjs`).
  - **`onLanded`:** every thing that comes to rest, by anyone, on the world, a person or (soon) a world's own body: where, `head` or `body` on a person, and whether worked out from the flight or said by the person. `onStruck` is kept.
  - **A head is a ball the size of a head** where the person's pose puts it (0.14 m radius), so a seated or short visitor's head is where it is.
  - **Someone's `hit` is taken only if the thing's flight passed within a metre of them** (up to 0.5 s on). Between two real browsers with lag and a slowed page: no honest hit refused.
  - **A live fault mended, found by the trial:** on the live kit (0.106.0), a hit said after the thing had dropped off the person (the kit waited only 0.6 s for their word) was ignored, so under lag about 4 in 20 honest hits were lost with the one hit running. Now a person's word is taken for 10 s, checked against the thing's flight.

- **The kit counts and flies by an item's note** (games-with-items, step 2; core `play.ts` (`ITEM_EVENTS` with `sent`, `empty`, `reloading`, `reloaded`; `ITEM_ASKS.reload`; `cleanAsk`), `item-box.ts` (`item.reload()`); SDK `play.ts`; `scripts/make-items.mjs`, `sites/items/items.json`; protocol/17-items.md; `trials/blaster-rounds.mjs`).
  - **What it sends flies by its note's numbers** where the note says them, whatever its script asks.
  - **Where the note says `rounds`, the kit keeps the count:** none sent while it reloads or closer than `every`; `empty` and a reload with none left; a reload by itself after the last, on the second press, or when the script asks; the count shown on it ("3 / 5", "Reloading"). The script is told `sent`, `empty`, `reloading`, `reloaded`.
  - **The moments its note ties to sounds and clips are played by the kit** and said to the room as a script's asks are: the blaster's pose for the darts left, its fire and reload sounds, equip and unequip.
  - **The starter blaster's new note** (the numbers, five rounds, its moments) and a script that only says a press fires, ready for the owner to sign. Its model is unchanged; a visitor who let the old script run is asked again for the new one.

- **An item's numbers, rounds and moments as data** (games-with-items, step 1; core `item.ts` (`ItemSend.speed`, `.stick`, `.spread`, `.lift`, `ItemRounds`, `Item.rounds`, `Item.plays`, `ItemSoundMoment`, `ROUNDS_LIMITS`, `ITEM_MOMENTS` with `reload`, `reloaded`, `empty`, `away`, `rounds`, `ITEM_LIMITS.clips` 16); protocol/17-items.md; vectors `items.json` `numbers`).
  - **On `sends`:** `speed=`, `stick=`, `spread=`, `lift=`, each within what anything may.
  - **`rounds`:** how many of a thing it holds, its reload and the least time between sends (`["rounds", "dart", "5", "reload=1.4", "every=0.3"]`).
  - **`plays`** ties a moment to one of its own sounds; **`clip`** gains the moments `reload`, `reloaded`, `empty`, `away`, and `rounds` for a count's own clip (`pose#`).
  - **Written only within their limits;** read without the one word or tag out of them, never refusing the note. **Not acted on yet:** the kit counts and flies by them in the next step.

- **A plan: games played with the items visitors hold** (`docs/plans/games-with-items.md`, approved with five changes and named; nothing built yet). On the owner's pick ("Game needs from kit"): an item's numbers as data in its note, a world told where a sent thing landed, a world's say over an item's supply, a world's own bodies holding and firing the same item with no script run, and which moving part goes with which moment; with a look at whether the blaster shows its clip to its holder (at a desk yes, on a phone no) and one way for a world to ask what the kit's bars cover.

- **protocol/17 says which way a sent thing faces** (`sends`): drawn turned along its flight, its model's +z the way it goes, the other way round from a held item (-z). The agents playground's darts flew tail first for want of it (D175).

## 0.106.0

- **In a headset, what you hold is in your own hand by its grip** (piece B, step 3a; SDK `presence.ts` (`Presence.ownHeld`), `held.ts` (`heldTurn`, `heldInPalm`, `mirroredGrip`, `palmOnGrip`), `held-hands.ts` (`HeldModel.hold`, `.palm`, `.holding`, `heldModelOn`); `packages/sdk/assets/hands/hand-left.glb`, `hand-right.glb`; the test hook `ownHeld`; `trials/docent-headset.mjs`).
  - **By its grip** (as the item says, else worked out), on a palm on your hand's grip, as a Docent's palm goes. Before, it was drawn on the controller's ray, 6 cm under it, unturned.
  - **A thing with an aim points along your hand's ray,** where its darts go (from its muzzle, 3b). **Anything else hangs upright** from the palm, facing the way your hand points. In your left hand, a grip said for the right is turned over.
  - **Your hand closes round it** by the artist's clip for its grip (the trigger hold for the blaster, a fist round the lantern's handle, a pinch on the mug's), and **its controller isn't drawn** while something is held. Where a world serves older hands with no such clip, the hand closes by its own squeeze.
  - **The artist's newer visitor hands** (bitportal-art 195af75, on the owner's word: "Yes, ship them"): the same hands with the grip clips (`hand-relaxed`, `-wrap`, `-pinch`, `-flat`, `-point`, `-trigger`) and a `palm` node, 143 to 212 KB each, fetched only on a Quest's controllers as before. `packages/sdk/assets/hands/PROVENANCE.md` says where they come from, and now says that their mesh and joints are WebXR Input Profiles' generic hand (MIT), as the older ones' were too.

- **What an item sends leaves from its muzzle** (piece B, step 3b; SDK `play.ts`; `trials/item-presses.mjs`; protocol/17-items.md).
  - **From the muzzle the item says,** else the worked-out one (the middle of its front, at 0.7 of its height), on the thing as the holder sees it drawn: low and to the right of the view at a desk, or in the hand in a headset.
  - **Still toward where they aim:** the middle of the view (where the ring is), a tap, or the hand's ray. So a dart comes out of the barrel and lands where it did before.
  - **Others see it the same,** since where a thing leaves from is what the room is told.
  - **Unchanged:** where nothing held is drawn (another engine's world), it leaves from beside the view or the ray as before.

- **Things are held by the grip they say** (piece B, step 2; core `held.ts` (`howHeld`, `HowHeld`, `HeldGrip`, `HeldCarry`, `HeldClose`, `HELD_CLOSED`, `HELD_ONE_HAND`, now core's), SDK `docent.ts`, `held.ts`; CLI `make-item`, `sign-item`; `scripts/make-items.mjs`, `sites/items/items.json`; vectors `items.json` `holding`; `trials/docent-headset.mjs`).
  - **`howHeld` reads what an item says** (its grips, carry and muzzle), and works out the rest as before. Moved into core, so every engine works it out the same, with vectors.
  - **Others' Docents hold a thing by its said grip;** `shoulder` is drawn as `side`.
  - **`nswp make-item` and `nswp sign-item` warn** where a thing that can be held is held by a guess, and say how. They never refuse for it.
  - **The six starter items' descriptions say how each is held,** ready for their publisher to sign again (not signed or published): the mug pinched by its handle and carried level, the lantern by its handle, the blaster by its grip with its darts from its muzzle, and so on. Their models are unchanged; their hit boxes are now said from the middle of their base, as the kit draws them.

## 0.105.0

- **Items may say where they are held from** (NSWP-17, piece B step 1; core `item.ts` (`ItemGrip`, `ItemClose`, `ItemCarry`, `ITEM_CLOSES`, `ITEM_CARRIES`, `Item.grips`, `.carry`, `.muzzle`, `itemBox`, `ITEM_LIMITS.grips`, `.gripReach`, `.gripApart`); protocol/17-items.md, "Where it is held from"; vectors `items.json` `held`).
  - **`grip`:** where a hand takes it (the palm's point, the way it faces, the way the fingers run), how it closes (`wrap`, `pinch`, `flat`), and as words after those, how far (`closed=`) and where a trigger finger lies (`trigger=`). One grip, or two; the one further toward -x is the left hand's. **`carry`:** `side`, `level`, `front`, `aimed` or `shoulder` (drawn as `side` where a body can't draw it yet). **`muzzle`:** where what it sends leaves it.
  - **Written only within the limits** (two grips, points within 0.1 m of its box, palm and fingers 30° apart); **read without refusing the note:** a tag out of them is dropped alone, an unknown close is `wrap`, an unknown carry is worked out.
  - **Not drawn by yet:** the kit still holds every thing by the worked-out grip (piece A). Reading a said grip is the next step.

- **What someone holds is in their Docent's palm** (the kit's turn at things held, piece A; SDK `held.ts` (`howHeld`, `heldBox`, `HowHeld`, `HeldGrip`, `HeldCarry`, `HeldClose`, `HELD_CLOSED`, `HELD_ONE_HAND`), `docent.ts` (`DocentFigure.hold`, `.held`, `.palmNodes`, `docentStance().held`), `presence.ts`; `trials/docent-headset.mjs`; the test hook `xrHands` says where each ray points). Nothing new is said to a room or signed.
  - **The grip is worked out from what the item already says:** its box (its colliders, else its size) and its `aim`. A thing with an `aim` is held round a handle under its back, the index along the frame, the other hand cupped under it, carried before the body; one wider than 0.35 m in two flat hands under it; anything else hangs from the right hand as by a handle on its top.
  - **At a desk the Docent's arm carries it,** bent to the grip by the two-bone solve; **in a headset it is where the visitor's right hand grips:** a thing with an `aim` pointing along their ray, where their own copy points, anything else hanging upright from the palm. The hand closes round it by the artist's clip (`wrap`, the trigger hold, `flat` for the cupping hand), unless the visitor presses something else. It stays its own size whatever size the Docent is drawn to.
  - **By level of detail:** near, in the palm with the fingers closed and the second hand on it; far (level 2), in the palm with no finger pose and no second hand; gliding, where the hand was last posed.
  - **Unchanged:** the visitor's own held thing (on the target ray), the simple figure and a model of their own (at the right side, as before), hats.
  - **Fixed on the way:** a controller held level before the body put the Docent's palm 0.4 m off its grip (since slice 3): its elbow was bent up above its shoulder, toward where WebXR's grip says the forearm runs, and the arm's limits put it back by moving the hand. The elbow no longer bends above the shoulder.
  - **Not yet:** items saying where they are held (`grip`, `carry`, `muzzle`: docs/plans/held-things.md, for the orchestrator's answer). Four of the six starter items look wrong by the guess alone until then.

## 0.104.0

- **A seated visitor's Docent sits, never on nothing** (phase 2, slice 4; SDK `docent.ts` (`DocentFigure.setFloor`, `.seatUnder`, `docentStance().seat`), `presence.ts`, `room.ts` (`hands:0000` said twice); protocol/06; `trials/docent-headset.mjs`).
  - **Taken as seated** (their size says `sitting`), others see their Docent sitting at their height: its eye at their head, its legs folded down onto the floor they last stood on (or the viewer's own), on `seatUnder`, a plain low pedestal in their look's glow colour from the floor to just under its hips. It goes when they stand.
  - **An opening is said twice:** `hands:0000` once more 2 seconds on, so that one lost word can't leave a fist drawn until the next change.
  - **Not yet:** sitting in a world's own seat, which waits for `xrInput.sit` (docs/plans/seated-mode.md, step 2).

- **A Bag tile's picture is no longer lost in a client's own room** (SDK `menu-above.ts`). On the live portal (0.103.1), in one look of three, one tile of six stayed a letter for good while the other five were pictured; bag-timing's own page under its client did the same in 4 first visits of 10.
  - **The cause:** a page described itself to the page above in the middle of a change. The Bag draws its tiles again by taking them all away and putting them back; each step says it changed, and the description ran between them (here, for 1.4 s, while the next tile's first still was drawn). The page above was told of tiles half gone and let their pictures go with their rows; this page counted them as said, and never said them again.
  - **Now** a page describes itself only once what is changing has finished; a picture counts as said only once it has gone up, and one not said is made again the next time its row is described; and one whose row went out of the description is said again when it comes back.

- **The Docent's hands close as the visitor's do** (phase 2, slice 3, part two; core `hands.ts` (`HandsClosed`, `HandClosed`, `buildHands`, `parseHands`, `cleanHands`, `handsClosedAny`, `HANDS_OPEN`); SDK `room.ts` (the word `hands`, `setHands`, `Member.hands`, the event `hands`, `HANDS_SAID`), `own-grips.ts` (`OwnGrips.closed`, `HAND_READING`), `docent.ts` (`DocentFigure.setHands`, `.closing`, `docentHandPose`, `DocentHandPose`); protocol/06; vectors `hands`; `trials/docent-headset.mjs`, `trials/bag-timing.mjs`'s held thing).
  - **Said** as `hands:<lt><ls><rt><rs>`, four digits in tenths: from a controller its trigger and squeeze, from a tracked hand its pinch and the curl of its other three fingers. On a change, ten times a second at most, again every 2 seconds while either is closed, and to anyone who comes in later.
  - **Others' Docents close their hands to it,** each toward the artist's clip for what it is doing, sampled at how far: pointing for a squeeze, a fist for both, a pinch for the trigger, the trigger pulled where they hold a thing that is fired; relaxed at rest. Never at a jump.

- **The Docent's hands from where the visitor grips** (phase 2, slice 3, part one; SDK `presence.ts` (`PresenceOptions.grips`), `own-grips.ts` (`createOwnGrips`, `OwnGrips`), `docent.ts` (the palm on the grip, `Body.palms`), `size-reader.ts` (`SIZE_READING.shoulder`, `.legs`, `.body`, `.wrist`, `sizeBody`); protocol/06; `trials/docent-headset.mjs`, the test hook `xrHands`).
  - **The room is told where each hand grips** (WebXR's grip space), not where it points: the same 88 bytes, each hand now the middle of the curled fingers, turned as the hand is. Held or tracked: three.js leaves its own grip hidden for a tracked hand, so its grip space is read from the frame (`own-grips.ts`, `createOwnGrips`). Which hand is which comes from the input itself, not its slot. Aiming, and the visitor's own held thing, stay on the target ray.
  - **Others see the Docent's palm on that grip,** its hand turned as the visitor's is, its elbow bent toward the forearm the grip implies.
  - **A reach is read from the grips, from where the Docent's own shoulder is:** out, down and back of its eye (its eye is a screen on the front of its head), scaled as its body is, back to the wrist. Read from beside the head as before, a Docent's palms fell 5 cm short of the grips.
  - **Found on the way:** the made-up headset draws one eye's view, its camera 3.15 cm to the left of the head's middle, and the headset trial's Ada had a reach under the 0.635 m a reader takes until it sees a longer one. Those, not the controllers, were slice 2's long reaches and its 6.9 cm short wrist.

## 0.103.1

- **A Bag tile no longer stays unnamed when its only relay with the note opens late** (core `queryRelays`, `RELAY_ANSWER_MS`; SDK `item-store.ts`, `ITEM_ASK_AGAIN`). On the live portal (0.103.0), one tile in two first visits stayed its raw name for 45 s.
  - **The cause:** a relay's time to answer was counted from when its connection was made, not from when it was asked. A page opening many connections at once (six items, each asked of three relays) asked the last item's relays 0.2 s before the bound; the one with the note answered just after, onto a closed connection. With no relay having said it was done, the backup relays were asked, had nothing, and the item settled as not found; nothing asked again.
  - **Now** a relay whose connection opened late has 1.5 s from being asked, at least. And an item not found is asked for again on its own, 5 and 10 seconds later, and the Bag is told when it comes.

- **A client's own room shows its Bag's pictures** (SDK `menu-above.ts`, `leftOutAbove`; the world's trial hook `__nswpTrial.own`; `trials/bag-timing.mjs`, "an own page under its client"). On the live portal (0.103.0) every tile in the room's Bag was a letter, for good.
  - **The cause:** a page of its client's own origin (`portAbove`'s `own`, as BitPortal's room is) said the visitor's own tabs upward in words, but its pictures went by the older rule that leaves those tabs out, so none of the Bag's was ever asked for: no model fetched, no still drawn or kept. The same held for every picture in the room's You and Your look.
  - **Now** one rule says which tabs are left out, for words and pictures alike, so they can't part again.

## 0.103.0

- **Item files kept on the device** (item pictures, PR C; SDK `item-keep.ts` (`ItemKeep.mayHaveFiles`, an index to trim by), `item-store.ts` (`KEPT_FILE_GRACE_MS`), `kept-stills.ts` (`KEPT_THUMB_MS`, `KeptStillsOptions.refused` and `thumbMs`), `item-preview.ts` (`ItemPreviews.gaveUp`); protocol/17).
  - **A model's file is kept** once its bytes matched its hash and the kit's reader took it, and checked against its hash again each time it is read: a thing held, worn or pinned, or turning in the Bag, is read from the device on the next visit. 32 MB at most, the least recently used first; a first visit never waits for the keep.
  - **A `thumb` stands in only while its model may yet be drawn:** where drawing it was given up on, the model was refused, or 20 seconds have passed, the tile shows the item's letters.

- **The Bag's pictures kept on the device** (item pictures, PR B; SDK `kept-stills.ts` (`keptStills`, `KeptStillsOptions`, `KEPT_STILL_GRACE_MS`), `item-keep.ts` (`ItemKeep.mayHaveStills`), `bagging.ts` (`BaggingOptions.keep`), `item-store.ts` (`ItemStore.thumb`, `ITEM_BUDGET.thumb`, `pageItemKeep`), `nswp-sdk/bag` (`createItemKeep`, `ItemKeep`, `ITEM_KEEP_LIMITS`, `pageItemKeep`, `keptStills`); protocol/17).
  - **A still the Bag drew is kept,** by the model's hash and the tints, and shown on the next visit before anything is fetched or drawn: whatever draws pictures (a world's own view, a client's frame) is asked only for stills not kept. A first visit never waits for the keep (`ItemKeep.mayHaveStills`, said at once from the device); a second waits for its read, up to 1.5 s (`KEPT_STILL_GRACE_MS`).
  - **Only for the model the item's current note names:** a newer note naming another model shows the item's own small picture (`thumb`) where its maker gave one, else its letters, until the new still is drawn. A `thumb` is fetched and checked by its hash (200 KB at most) and never kept.

- **An item's note kept on the device, and the first answer taken at once** (item pictures, PR A; SDK `item-keep.ts` (`createItemKeep`, `ItemKeep`, `ITEM_KEEP_LIMITS`, `noteFor`), `item-store.ts` (`ItemStoreOptions.keep`, `ItemStore.onChange`), `bagging.ts`, `relay-book.ts`; core `queryRelays`'s `onEvent`; protocol/17; `trials/bag-timing.mjs`). The owner, on 0.102.0: the items in the menu load in very slowly.
  - **Measured first** (bag-timing): a Bag tile waited for every relay asked, until the slowest finished or 4 s, though the fastest had its note in a quarter of a second; and nothing was kept, so every visit paid it again.
  - **Now** a kept note (IndexedDB, `nswp-items`, checked again as it is read) shows the item at once, the relays asked again beside the read and never after it; with none kept, the first valid note is taken the moment it comes. A newer note replaces it and the tile is drawn again; never an older over a newer; a maker's deletion drops it. Nothing kept or read with items off, which clears it; a private window keeps nothing and works as before.

- **A visitor's size, read in a headset and said to the room** (phase 2, slice 2; core `buildSize`, `parseSize`, `cleanPlayerSize`, `SIZE_LIMITS`, settings `size` and `ownSize`, `MENU_REPORTED`'s `size`; SDK `size-reader.ts` (`createSizeReader`, `SizeReader`, `SIZE_READING`), `own-size.ts` (`drawnAtOwnSize`, `sizeSwitch`, `keptSize`, `nswp:size`), `room.ts` (the word `size`, `setSize`, `Member.size`, the event `size`), `presence.ts` (`sizeRead`), `docent.ts` (`setSize`'s `ease`), `camera.ts`; protocol/02, 06 and 11; vectors `sizes`; `trials/docent-headset.mjs`).
  - **Read without posing:** the eye height, the 90th percentile of a minute of upright, steady head heights; the reach, the 95th percentile of shoulder to wrist; seated, where the reach is long for how low the head is. The first reading after 5 seconds; a change said only past 3 cm and no oftener than every 5 seconds.
  - **Said** as `size:<eye>,<reach>,<0|1>`; others' Docents grow or shrink to it at 2 cm a second, never at a jump. A receiver ignores a size no body has, and takes a change at most once a second.
  - **"Drawn at my own size"** in the visitor's look tab, on to start with, with one line on what is told; off, nothing is measured, said or kept.
  - **Kept** on the device under `nswp:size` for a world with no client; **carried** by the visitor's own client in its first word to the next world, and never on a link, nor taken from one.

- **The Docent drawn to a player's size: the fit** (phase 2, slice 1; core `PlayerSize`; SDK `docent.ts` (`docentFit`, `DocentFigure.setSize`, `size`, `fit`, `DOCENT_BODY_SCALE`), `docentStance`'s `eye`; `trials/docent-headset.mjs`). By the artist's rule: the legs from the eye height, each segment set by its slide joints within the file's own ranges (`extras.bitportal.limbs`), the hips raised with them, the remainder as the whole body up to eight percent either way, then the arms from the reach. Set by hand in this slice; read from a headset in the next. Mended on the way: measuring the Docent's file twice lowered its hips twice (only tests measure it twice).

## 0.102.0

- **A guard on what leads a client's bar** (core `MENU_HAND_REFUSED`, `cleanMenuWorld`; SDK `ui/port-below.ts`; protocol/02; vectors `menu-words`). A world's `hand` rows stand ahead of the client's own Home, and a world writes their words. So a client takes them only while the world says something is in the hand (`state.holding`), and never one with the icon of its Home or its menu's mark, the word "home", the client's own name, or the icon or words of a key of the client's own. Taken, they stand under the world's name in the client's Bag tab. On the bar itself nothing tells a world's key from the client's: that is the owner's question for the same HUD.

- **A round being played, in a world made with another engine** (engine script `playing()`, engine VERSION 21; Godot addon `set_playing()`; `docs/other-engines.md`, the addon's README; `trials/engine-playing.mjs`). As the Arcade's `controls.setPlaying`: while a round is played the bar and the world's name step aside, one mark in the corner opens everything else, and they are back the moment it ends; under a client the world says `playing: true`. The words for `presence("quiet")` say what it is since quiet became the same HUD: the keyboard the world's.

- **Fire and Reload on a client's bar** (core `MenuWorld.hand`, `MENU_LIMITS.hand`; SDK `menu-above.ts`, `ui/port-below.ts` (`mergeView`), `ui/model.ts` (`UiItemView.lead`); protocol/02 and 17; vectors `menu-words`)
  - **A fault, found by BitPortal's trials:** above a client, a held thing's Fire and Reload were on no bar at a desk. They stand in the visitor's Bag, which a world never describes, so they never went up. A click on the view still fired, and R still reloaded.
  - **Now the world says them up as `hand`,** at most two buttons that are rows of no tab, and they lead the client's bar as they lead the world's own. They also head the client's Bag tab.
  - **The merged bar's order:** what is in the hand; the client's own keys (Home); the world's keys while the place has fewer than six; then what the visitor keeps there. When full, the world's keys are left off, last first; nothing in the hand, of the client's or kept is left off, and the bar scrolls instead.
  - **On a phone,** nothing changes: the world draws them under the thumb, and a client covers none of it.

- **Hats: worn on the Docent's head** (core `canBeWorn`, `HAT_BUDGET`, `buildWear`, `parseWear`, settings `wearing`; SDK `items.ts` (`worn`, `overHatLimits`), `docent.ts` (`wear`, `worn`), `presence.ts` (`setWearing`, `wearing`), `room.ts` (the word `wear`, `setWearing`, `Member.wearing`), `bagging.ts`, `hold.ts` (`mayWear`), `camera.ts`; protocol/02, 06, 11 and 17; tests and the `hats` trial)
  - **A hat is an item that is `wearable` and fits the `head`,** worn one at a time. In the Bag one press puts it on and a press on the one worn takes it off; its card says "Wear" and "Take off". It can be kept on the bar and worn, and worn with something in hand.
  - **Drawn on the Docent's head** at `headTop`, as its file has it, in place of the look's accessory, in the colours its wearer chose (a glowing part glows in them), its `idle` clip looping but for a visitor who wants no motion. A far Docent draws none; the simple figure and a person's own model, none. Their selfie wears it.
  - **A hat's limits:** 100 KB, 800 triangles, 8 parts, a material to each colour (4), no picture, skeleton, morphs or script. Over them it isn't worn, and a plain line says why.
  - **Said in a room** as `wear:<coordinate> tint:…`, and **carried through a door** as `wearing`, put on in the next world only where it is in their own bag.

- **The visitor's own Docent in a selfie, and the tell between an agent and a person** (SDK `camera.ts` (`SelfieOptions.docent`, `CameraOptions.docent`), `presence.ts` (`selfDocent`), `docent.ts`, `docent-screens.ts`; tests `docent`; `trials/docent.mjs`). The fourth slice of `docs/plans/docent-figure.md`.
  - **A selfie shows them as the others see them:** their own Docent, standing, its eye their picture (or the emoji they set with `/face`), its chest their banner with their mark in its corner, where the world draws people as the Docent. Elsewhere, the simple figure as before. Nobody sees their own body otherwise.
  - **The tell:** a Docent a world draws for one of its agents, made with a `designation`, shows the designation's emoji on its chest and never a banner or a mark. A person's chest always carries their mark, and never a designation; a member of a room is always drawn as a person.

- **An emoji on the Docent's face** (core `emojiOnly`, `FACE_EMOJI_MS`; SDK `room.ts` (the word `face`, `setFace`, `Member.face`), `presence.ts`, `room-controls.ts` (`/face`), `docent-screens.ts`; protocol/06 and 17; tests `chat`, `room-face`; `trials/docent.mjs`). The third slice of `docs/plans/docent-figure.md`; the owner: "we could allow them to use a chat command to display any emojis they pick in chat in their face".
  - **A chat line that is only emoji** (eight at most: joined sequences, skin tones, flags and keycaps kept whole) shows its first on the writer's face for five seconds. Nothing more is sent for it: it is read from the line everyone already gets.
  - **`/face 😀`** shows one until they change it, to everyone in the room, and to anyone who comes in later; `/face` alone clears it. A change is taken at most once in two seconds from a member.
  - **What the face shows, first that applies:** an emoji written just now; the one set with `/face`; their picture; the face their mark chooses. An emoji only for a visitor who shows the room's words, never from someone blocked, and drawn by each viewer's own emoji font.

- **The Docent's face and chest** (SDK `docent-screens.ts`, `docent.ts`, `presence.ts`, `picture.ts` (`loadPictureDots`); core pass `banner`; the face atlas in `packages/sdk/assets/docent/`; protocol/10; vectors `passes`; tests `docent`; `trials/docent.mjs`). The second slice of `docs/plans/docent-figure.md`.
  - **Its eye** shows their profile picture as lit dots, 24 by 24, in a ring that glows their look's light; with none, a face from the artist's set, chosen by their mark (`PERSON_FACES`), the same for them everywhere.
  - **Its chest** shows their banner, cropped from its middle to 3:2, 36 by 24 dots, with their mark small in its corner; with none, their mark, large.
  - **Pictures come from the pass, under the picture rules,** and only for a viewer who sees pictures: a guest has none, a blocked person is never drawn, and a world may turn pictures on faces and chests off for everyone in it (`PresenceOptions.pictures`). The pass gains `banner`, by the rules of `picture`, which the visitor's own client fills from their Nostr profile.

- **The same console in every world; the bar steps aside only while a round is played** (SDK `ui/model.ts` (`setPlaying`, a view's `level` and `playing`), `ui/port-below.ts`, `menu-above.ts`; core `MenuWorld.playing`; the Arcade; spec §21.3, protocol/11 §1 and 02; `docs/controls-kit.md`; tests `playing`, `port-below`, `world-port`; `trials/arcade-bar.mjs`). The owner: "all worlds should have the same HUD with user pinned items traveling across worlds seamlessly".
  - **`quiet` is drawn as `full`:** the title card, the bar with the visitor's pins, "Keep this tab on your bar". It means only that the keyboard is the world's (the bar's number keys, M and T are off; the summons stays) and that the world picks the corner of the mark. `hidden` is as it was.
  - **While a round is played** (`controls.setPlaying(true)`, `playing: true` in the world's description), the bar and the title step aside, one mark in the world's corner, a line says "Playing: the bar comes back when the round ends.", and it is back the moment the round ends. On a phone the bar stays; in a headset, the wrist. The Arcade plays a round from its first lantern to its last, or to "Start the run again".

- **Things from the bag kept on the bar, in every world** (core `pinnedItems`, `PINNED_ITEMS_MOST`; SDK `bagging.ts`, `ui/model.ts` (`kept`), `ui/hud.ts`, `ui/port-below.ts`; protocol/11 and 03; tests `settings`, `bag`; `trials/menu-client.mjs`, the visit `bag`). The owner: "all worlds should have the same HUD with user pinned items traveling across worlds seamlessly".
  - **"Keep this on your bar"** on a thing's card in the Bag, as on a tab: six at most. Each is a key on the bar after every key of the place's own (a client's and its world's), its picture its face. One press holds it; a press on the one in hand puts it away. Where things can't be held, it is dimmed, never dropped.
  - **It travels as the pinned tabs do** (`pinnedItems`, the items' addresses): through a client in its first word to the next world, whole; on a link, if it fits, and left off first when the link would be too long (each address is long: with every other setting, about two fit).

- **What is in their hand is in their hand in the next world, through a client** (SDK `ui/port-below.ts`, `bagging.ts`, `sites/shared/world.ts`; tests `port-below`, `bag`; `trials/menu-client.mjs`, the visit `bag`). The owner: "why dont items stay in my hand when i move from world to world?"
  - **The fault:** a client's menu never said what was held to the next world. It left `holding` out of everything it said down, so as not to hand a world its own report back, and so the next page was never told. Now its first word to the next page says what was in their hand in the world they left, once. That page takes it up only where it is in their own bag, as ever (protocol/17-items.md).
  - **A thing held but not in their bag isn't carried** (it was put on the link, and the next world quietly refused it), and the door says so as they go: "… stays here: it isn't in your bag, so it isn't carried through a door." (`Bagging.leftBehind()`.)

## 0.101.0

- **One press to take a thing and hold it** (SDK `bagging.ts`; tests `bag`; `trials/menu-client.mjs`, the visit `bag`). From the owner's live faults (`docs/backlog/items-quick-and-for-guests.md`): "There are too many steps to equip an item."
  - **A press on a thing's tile does it:** the thing held is put away; a thing in the bag is held; a thing offered here is held, and put in the bag in the same press wherever the page can write the bag (a client, which holds the key that signs it), a first bag too. Its card opens with it, with everything else there is to do with it.
  - **Where the bag can't be written** (a world with no client), a thing offered is still held with one press, and one plain line says the bag is unchanged. A visitor with no key here sees what is offered and can hold it too.
  - **From the menu closed to the dart blaster in hand:** three presses, the yes its own logic asks for among them (it was four). A thing with no logic of its own: two (it was three).

- **A first bag in one press, holding turns items on, and no "sign in" for a bag** (SDK `bag.ts`, `bagging.ts`; tests `bag`). From the owner's live faults as a guest (`docs/backlog/items-quick-and-for-guests.md`).
  - **A first bag is started in the same press** that puts a thing in it, where there is surely none yet (enough of their relays answered, none has one, nor this device). "No bag of yours was found… press again to start one" is gone. Where too few relays answered to be sure, nothing is changed and it says so.
  - **Holding a thing with items switched off** turns items on in the same press, and says so. It was a second press on "Turn items on".
  - **"Off" can't be missed:** while a visitor's items are off, the Bag's first row is a plain "Turn items on", its note says so first, and each thing says it is shown by its letter while items are off. Their choice stays theirs: nothing turns it on but their press.
  - **Nobody is told to sign in to keep a bag.** Where no key of theirs is here, it says that no bag is kept on this visit.

- **Other people are drawn as the Docent** (SDK `docent.ts`, `docent-walk.ts`, `docent-paint.ts`, `presence.ts`; the file `packages/sdk/assets/docent/`, served by every world at `docent/kit/`; tests `docent`; `trials/docent.mjs`). The first slice of `docs/plans/docent-figure.md`: the 3D artist's robot becomes the standard figure for everyone who wears no model of their own.
  - **In their own look's colours:** `color` is its shell, `accent` its trim (the neck, the joints' cups, the collars), `light` everything that glows, and `finish` how the shell takes the light: matte, gloss, or a soft sheen. Its look's `accessory` too: the file's own antenna, halo, hat, crest or fins, painted with it, and none on a far Docent. The 3D artist's player Docent (bitportal-art 552b432), shipped on the owner's "Yes, ship it", with where it comes from beside it. A world's palette still applies; a world with a material of its own, or one that dresses everyone itself, keeps the simple figure, as does an engine that isn't JavaScript's.
  - **Walked from where their head is:** the legs step and the feet stay planted as the head moves, the arms swing, the body turns to follow a head turned well round, and the neck and head take the rest. In a headset, an arm reaches for each tracked hand at the Docent's own size, and a hand past reach is drawn at full reach. Their mark is over its head, as over a model of their own.
  - **Many at once:** one file for everyone, fetched once from the world itself; three levels of detail; the nearest 16 within 12 m move fully, the rest have their limbs set five times a second, and beyond 30 m they glide (`DOCENT_LIMITS`, read afresh every frame, so a headset may lower `rigs` while it runs). Until the file has arrived, or where it can't be had, people are drawn as before.
  - **It stands up straight, and never in the bind pose.** Standing still, its knees are nearly straight (they were bent 26 degrees, a crouch), its hips over its feet and its soles on the floor, whatever its head's pitch; and a Docent first seen far off or past the cap is posed once before it rests, so it never stands with its arms out.
  - **For a world's own figures:** `createDocent(look, options?)` and `DOCENT_LIMITS` from `nswp-sdk/three`. Its limbs' lengths are read from its own bones on every step, and its limbs' slides are never turned, so drawing it to a player's size (phase 2) is setting lengths; a place on its head (`headSocket`, on the file's `headTop`) is kept for something worn there.

## 0.100.0

- **BitLogin inside VR above a world: its question always reaches the client's menu, and the visitor's Wallet and Files stay the visitor's** (SDK `menu-above.ts`; tests `kit-tab-ids`; `trials/menu-client.mjs`, the visit `vrway`). A client takes only two tabs of a world's own (`MENU_LIMITS.ownTabs`), so the VR way's three couldn't all arrive above a world.
  - **Wallet and Files (`bl-wallet`, `bl-files`) are never sent up**, from a world or from a page of the client's own. They are the visitor's, as the client's own Wallet and Files already are. In a headset the world draws its own menu, and they are in it there.
  - **"BitLogin asks" (`bl-asks`) is said first of all a world's tabs,** so a client's limits (its sixteen tabs, a world's two of its own) always keep it. A question is never put where it can't be answered. While one is up, a world's last tab of its own gives way to it.
  - **On a flat screen in a client,** someone who chose the VR way sees the client's own Wallet and Files as before, and BitLogin's question as a tab of the client's menu, answered there.
  - **No change to the core,** and no limit raised.

- **The VR way's tabs arrive in a client's menu** (SDK `ui/vr-way.ts`, `ui/vr-wallet.ts`, `ui/identity.ts`, `three.ts`; tests `kit-tab-ids`, `vr-way`, `vr-way-controls`; `trials/vr-way.mjs`). Live since 0.99.0, found by BitPortal's headset trial: in BitPortal's shell a flat screen never showed Wallet, Files or "BitLogin asks". Their ids were longer than the twelve letters a client takes for a tab, and a client's menu dropped them with their rows.
  - **Their ids are now `bl-asks`, `bl-wallet` and `bl-files`** (`VR_ASKS_TAB`, `VR_WALLET_TAB`, `VR_FILES_TAB`). The limit is unchanged. Nothing a visitor keeps names the old ids: a pinned tab is kept only if its id is a client's, so those were never kept.
  - **A test now reads the kit's own source for every tab it can make** (a section added or handed out, the model's own, and every row's `section`) and puts each to the client's own reading (`cleanMenuWorld`). The kit's one-time questions on moving are left out of it, since they are never said to a client. Another case shows the VR way's three tabs arriving in a client's menu from a page of its own, as BitPortal's room is.
  - **`OWN_PAGE_WORDS`** ("Do this on BitLogin's own page.") is exported from `nswp-sdk/three`.

- **The VR way in a place of its own, such as BitPortal's room** (SDK `ui/identity.ts`, `ui/vr-way-controls.ts`, `three.ts`, `engine-menu.ts`; test `vr-way-controls`). The owner, 2026-11-30: "Yes, build it".
  - **`useWorldSigner(signer)`:** a place with no Airlock above it and no signer named in an arrival hands the kit's menu its signer outright, one it made with `createWorldSigner({ at })`. `worldSigner()` then returns it: the VR way's screens, saves, people and the rest use it. It doesn't make the signer "named" (`signerNamed`), so the place's own sign-in stays its own.
  - **Handed over late, it is still safe:** `worldSigner()` is now one face that is always the signer in use. A part that already holds it uses the new one from then on, its listeners move across and are told of the change. A signer the kit had made for itself is disposed; one handed over before is left to whoever made it.
  - **`addVrWayControls(controls, { presenting?, section? })`:** the VR way's tabs ("BitLogin asks", Wallet, Files) and its rows under the place's own identity tab (`section`, "you" by default), each shown only where the signer's state has `vr` with that part. `addViewControls` and the engine menu add them through it too, so there is one way.

- **Other people's crossings ripple a door's water** (SDK `presence.ts`, `gone.ts`; `sites/shared/world.ts`; test `gone`). The owner's "a ripple from where a person walks through it", for everyone in the room and not only the visitor.
  - **`presence.onGone(fn)`:** someone has gone from the room (their goodbye, or they dropped out), and where they last were in the world: their head, from the place they had already sent. Null where no place was heard in the last 3 s, so a stale place makes no ripple, and null while the visitor sees nobody (the crossing's room). Not for someone the visitor blocked, nor for everyone at once when the visitor leaves the room themselves. No new room message: nothing the leaver says about leaving is taken.
  - **The kit's own worlds** ripple a door's window when someone goes within 1.5 m of it (`ripplePortal`). It happens only in the room, as `onGone` does.

- **Portal windows of water, with a ripple where someone crosses** (SDK `three.ts`, `home.ts`; `sites/shared/world.ts`; test `portal-water`; `trials/portal-water.mjs`; `docs/backlog/portal-water.md`). The owner, 2026-11-30: "can the portals have a water like shader over the 360 photo? ... Almost like a stargate or something? And have it do like a ripple from where a person walks through it?"
  - **`createPortalWindow` is water by default** (`PortalWindowOptions.surface`, `"water"` or `"glass"`). What is behind is bent by a slow swell, with a faint shimmer and a soft glow just inside the arch: calm until touched. `"glass"` is the window as it was. A window made with no options keeps working, and only its look changes.
  - **`ripplePortal(window, at, strength = 1)`:** rings that spread from the point of the window nearest `at` and fade over `PORTAL_WATER.rippleS` (2.5 s). A window holds the latest `PORTAL_WATER.ripples` (8).
  - **A flat picture as well as a panorama** (`picture`, `"pano"` or `"flat"`), for a world with no 360 behind its door.
  - **Under reduced motion** (the kit's Motion setting where a world hands it, `motion`, else the browser's), the water is still, and a ripple is a gentle brightening where it touched, which fades.
  - **One material, one pass:** the mesh keeps its own time as it is drawn, so no world ticks it. The ripples' sums are worked out only while one is spreading.
  - **The kit's own doors** (`gate.showThrough`) are water, still where the visitor turned Motion off, and ripple where the visitor crosses.

## 0.99.0

- **BitLogin inside VR, the VR way, part 2: the wallet and Files, drawn in the menu** (core `qr.ts`, `vr-way.ts`, `signing.ts`; SDK `signer.ts`, `ui/vr-wallet.ts`, `save-file.ts`, `camera.ts`, `ui/identity.ts`, `three.ts`, `engine-menu.ts`; NSWP-10, "The VR way"; tests core `qr`, `vr-way`, `signer-vr-way`, `vr-wallet`; `trials/vr-way.mjs`; `docs/owner-quest-checks.md`, check 13). Off until BitLogin releases its half, as part 1.
  - **Wallet**, a tab there only where the visitor chose it. Its card shows what the wallet holds, as BitLogin read it, at each mint.
    - **Receive:** type an amount, and the invoice is drawn as a code to scan with the paying phone, with "Waiting for the payment.", Copy invoice and Back. The claim is asked every 3 s for ten minutes, and the sats arriving is said.
    - **Pay a lightning invoice** and **Take a token you were given:** each is put as BitLogin's question first.
  - **Files**, a tab likewise: a row for each file. One opened is on the card: a picture as itself, words as words, anything else by its name and size. You's "Your files" opens it.
  - **A picture or clip taken in a headset** can be saved to the visitor's BitLogin files from the Camera menu, without leaving VR, each asked first as BitLogin's question (`keepElsewhere`). Elsewhere it is saved as before.
  - **The signer:** `walletState`, `walletReceive`, `walletClaim`, `walletSend`, `walletTake`, `filesList`, `fileOpen` and `fileSave`, BitLogin's own names. Each asks nothing where the visitor didn't choose that part.
  - **A QR code, written in core** (`qrModules`: byte mode, level M, versions 1 to 40, the standard's masks), since nothing is added to the kit. It was checked square for square against the qrcode-generator package for six texts, versions 1 to 29.

- **BitLogin inside VR, the VR way: BitLogin's questions drawn in the menu** (core `vr-way.ts`, `signing.ts`; SDK `signer.ts`, `ui/vr-way.ts`, `three.ts`, `engine-menu.ts`, `front-room.ts`, `room-controls.ts`, `menu-press.ts`; NSWP-10, "The VR way"; tests core `vr-way`, `signer-vr-way`, `vr-way`, `vr-aside`; `trials/vr-way.mjs`; `docs/owner-quest-checks.md`, check 13). Off until BitLogin releases its half (`VR_WAY`), and changes nothing a visitor sees before then. The owner, 2026-11-25: "the only thing that should force us out of VR is the initial phone pairing and the browsers immersive VR site to site limitation".
  - **The signer knows what the visitor chose,** at the pairing on their phone: `signer.vr`, the parts of `["wallet", "files", "buy", "post", "lists"]` it may draw.
  - **A careful ask of one of those parts comes back as BitLogin's question** (`confirm`) in place of BitLogin's page: a purchase, a payment, saving or picking a file, a proposed profile, relay list or deletion, a world owner's list. `signer.confirming` holds it, and `signer.confirm(yes, file?)` answers it (`confirmed`). A yes isn't sent sooner than 0.9 s after it was shown, and nothing after a minute. What comes back is checked as before.
  - **"BitLogin asks":** a tab of its own, flat and in a headset, there only while a question is up, and the menu comes up on it. A card shows BitLogin's heading and amounts, with "Don't pay" or "No" and the press that says yes, which appears after 0.9 s. BitLogin's words follow as lines, and a pick's files as presses.
  - **Nothing leaves VR for those parts:** buying in a front room, deleting a post and a row that takes a file stay in the headset where the visitor chose it (`vrOrAside`; a file comes from their BitLogin Files). Otherwise they go out of VR for a moment, as before.
  - **BitLogin's words where it says no** are said, and where it says "Do this on BitLogin's own page." that page is offered under You for a minute.
  - **"Use BitLogin inside VR: on"** under You turns it off for that world at once (`signer.vrOff`, `vrOff`). On again only at a pairing.
  - **"Create an account using Phone"** for the guest a headset is using: BitLogin's `/headset/#create` (`signer.createFromPhone()`, shaped as `signInFromPhone()`).
  - **Still to come:** the wallet and Files screens (`walletState`, `walletReceive`, `walletClaim`, `walletSend`, `walletTake`, `filesList`, `fileOpen`, `fileSave`).

- **Device keys: a pass never outlives its grant, and an unreached sign-out list is tried again after an hour** (core `pass.ts`; SDK `devices-out.ts`; `scripts/generate-vectors.ts`, `vectors/passes.json`; NSWP-10; tests `devices-out`). The orchestrator's two follow-ups to part 3.
  - **`VerifiedPass.expiresAt` for a headset's pass is the earlier of the pass's own expiry and its grant's.** A room lets them go, or makes them a guest, when the grant runs out, as for any pass that runs out. New vector `a_pass_outliving_its_grant`.
  - **Only a read of the list of devices signed out that some relay answered counts for the day.** One that reached no relay, or failed, is tried again after an hour (`DEVICES_OUT_RETRY_MS`), so one bad moment doesn't leave a signed-out headset trusted for a second day.

- **Device keys, part 3: a device signed out from the phone, and "Do this from your phone."** (SDK `devices-out.ts`, `refused.ts`, `room.ts`, `presence.ts`, `index.ts`, `signer.ts`, and the refusals in `scores.ts`, `achievements.ts`, `messages.ts`, `room-controls.ts`, `people.ts`, `bag.ts`, `front-room.ts`; core `signing.ts`; NSWP-10; tests `devices-out`, `room-device`, `refused`, core `signing`). This completes the kit's side of device keys.
  - **The list of devices signed out (37312) is read** for an identity when someone arrives by its headset's pass, at most once a day for each identity, and kept on the device (`createDevicesOut`, `devicesOut()`; at most 200 identities kept). Where no relay answers, the grant's own expiry is the backstop.
  - **A room checks a headset's pass against the list known**, and asks for a newer one (`JoinOptions.devicesOut`; the kit's rooms pass `devicesOut()`). If the list names that device from after its grant was made, the pass no longer counts. In a room that shows only named people, they are let go. Anywhere else, they are a guest, and that pass isn't read again this visit. `arrival.identity()` checks against the list known, too.
  - **"Do this from your phone."** BitLogin's refusal `{ t: "refused", id, words }` is read (one line, at most 160 characters). Where the signer holds only a device key, the kit's refusals say those words, or "Do this from your phone.", in place of "It couldn't be signed": a score, an achievement, a message, a post, a deletion, a follow, the Bag, and a world's guest list (`refusedWords`, `FROM_YOUR_PHONE`, from `nswp-sdk/three`).
  - **A pass that runs out now forgets the device too** (`Member.device`), a slip in part 2.
  - **NSWP-10 says** `device: true` in the signer's state, `device` beside a pass the signer made, a refusal's `words`, and what a world does on finding a device signed out.

- **Device keys, part 2: a headset's pass in the kit's arrivals and rooms** (core `signing.ts`, `pass.ts`; SDK `index.ts`, `signer.ts`, `room.ts`, `presence.ts`, `ui/identity.ts`; tests `room-device`, `arrival-device`, `room-rules`, core `signing`). Someone whose headset holds a key of its own, with a grant from their phone, is themselves in a world and in its rooms.
  - **Arriving:** `arrival.identity()` keeps the grant that came with the pass (`device`), and `pubkey` is the identity's while it holds. `arrival.keepIdentity(pass, sessionKey, device?)` keeps one from the signer the same way.
  - **The signer:** its state's `device: true` is `signer.device`. `signer.passWithGrant(session)` hands back the pass and the grant behind it, both checked for this site. `pass(session)` is as it was; for a signer holding only a device key it gives none, since that pass alone is a stranger's.
  - **In a room:** a visitor going by a headset's pass says `device:<grant>` just before each `id:`. A receiver checks the next pass with it, and also the pass already shown, since the channel keeps no order. `Member.device` names the device key, and `identity` is the identity.
  - **A world by invitation, or one that keeps people out, judges the identity, not the device key.** That holds in the room and before joining. Someone not invited, with no grant said yet, is no longer let go at once: they stay unshown and unheard for all of it, as anyone there is before a name, and the 7-second wait for a name lets them go, so that a grant still on its way counts.
  - **`PASS_LIMITS` is unchanged:** a pass made by a device key is the size of any other, and the grant travels in its own message, at most 2,000 characters (`DEVICE_LIMITS.chars`; the longest grant made is about 700). In the arrival context the grant adds about 1 KB of the 16 KiB.
  - **Still to come:** part 3 reads the list of devices signed out, once a day, and the menus' "do this from your phone".

- **Device keys, part 1: the protocol, the vectors and the core's checks** (NSWP-10, "A device's own key"; NSWP-03's `device`; NSWP-06's `device:` message; core `pass.ts` and `arrival.ts`; `schemas/device-grant.schema.json`, `schemas/arrival.schema.json`; `scripts/generate-vectors.ts`, `vectors/passes.json`, `vectors/arrivals.json`; `docs/plans/headset-device-keys.md`). The owner, 2026-11-25: "Yes, build the core". A headset signed in from a phone holds a key of its own, never the account's.
  - **The device grant, kind 27305:** the identity, on the phone, says a device key may make passes for it at one site or a family (`https://*.domain`), for 30 days at most, with an optional label. It travels beside the pass: `device` in the arrival context, `device:<grant>` before `id:` in a room. Never from a relay.
  - **`verifyRoomPass(..., { device, devicesOut })`:** a pass signed by the device key, with a grant that checks out, is the identity's. `VerifiedPass.device` says which device made it ("" where the identity signed it). A pass whose grant fails is the device key's own: a stranger's. Each refusal has its code and a vector.
  - **The list of devices signed out, kind 37312** (`d` = `nswp-devices-out`): `buildDevicesOut` and `parseDevicesOut`. A grant made before a device's time there is refused; a later one holds. The kit reads it in part 3.
  - **NSWP-10 says the old-kit catch:** a world on a kit from before device keys sees a device pass as a stranger, so a world by invitation refuses them there. And a device key can't touch the Bag, scores, saves, public notes, messages, the wallet or Files: "do this from your phone".
  - **Nothing in a world changes yet.** Part 2 wires the kit's arrivals and rooms.

## 0.98.0

- **The headset's menu, step 5: the flat menu's own drawing is the headset's menu, in every world** (SDK `console.ts`; `engine-console.ts`; `room-controls.ts`; `messaging.ts`; `console-drawing.ts`, `ui/sheet-asked.ts` and their tests removed; `sites/shared/world.ts`; `trials/xr-console.mjs` and `trials/godot-console.mjs` removed; `trials/README.md`; `docs/owner-quest-checks.md`, check 12; `docs/other-engines.md`; `docs/plans/headset-menu.md`). The owner, 2026-11-25: "the menus in VR should look the same or better than the flat screens"; and, by the orchestrator, step 5 doesn't wait for his Quest.
  - **No switch any more:** what `?menu=sheet` showed in 0.96.0 and 0.97.0 is the headset's menu now, in the kit's own worlds and in an engine's (`NSWP.console()`, the Godot add-on). It is the flat menu's sheet, 1.0 m wide, the bar under it, what is pointed at come forward, the chat panel beside it, the narrow layout on the wrist. The floating Menu button, the summons and the wrist are as they were.
  - **Today's console is gone:** `console-drawing.ts` (its sections down the side, its pages of lines), its two tests, and the trials of it. A world that asks `XrConsole` the same things gets the same answers: `describe()`, `pressLabelled()`, `pick`/`aim`/`press`/`update`.
  - **Room chat, posts and a conversation in a headset** are in the one panel beside the menu, as on a flat screen. The three floating panels each had of its own in a headset are gone. `MessagingOptions.panels` and `presenting` are no longer used, and kept so callers needn't change.
  - **After the keyboard,** the menu comes back on the same tab, now in every world.

- **Leaner checks, as fleet rule 16 asks** (`scripts/check-changed.mjs`, `npm run check:changed`; `scripts/release-gated.mjs`; `scripts/release-prepare.mjs`; `scripts/release-all.mjs`; `packages/core/test/release-gated.test.ts`).
  - **`npm run check:changed`:** what a pull request runs. The type check, then `vitest related` on the code files changed against `origin/main` (committed on the branch, changed and not committed, and new). It takes no lock and exits with the first failure's code. `npm run check:changed -- <ref>` checks against another.
  - **`release:all` doesn't run the tests again that `release:prepare`'s full gate just passed.** release:prepare records the tree its gate passed on, outside the repository (`~/.cache/nswp/release-gated.json`). release:all skips its own test step where NSWP's main folder holds that very tree with nothing uncommitted, and says so.
    - It compares the tree, not the commit: release:all runs at the merge of the version's pull request, a commit of its own that holds the same files when nothing else merged meanwhile.
    - Where anything differs, it runs them as before.
    - Its builds, the engine check and the Godot export still run: they make what is deployed.

- **The headset's menu, step 4: the flat menu's own drawing in an engine's world, behind `?menu=sheet`** (SDK `engine-console.ts`: `SHEET_IN_ENGINES`; `menu-press.ts`: `pressMenu`, `pickFile`; `console-sheet.ts`; the Godot add-on's `nswp_visitor.gd`; `test/engine.test.ts`; `trials/godot-menu-sheet.mjs`). The owner, 2026-11-25: "Yes, build it" (`docs/plans/headset-menu.md`).
  - **What an engine is handed:** with `?menu=sheet`, `NSWP.console()` hands the same menu as the kit's own worlds draw (`createMenuDrawing`), as one picture: the sheet, with the bar 5 cm under it, 1.0 m wide.
    - Its `rows` are the sheet's pressable things and the bar's keys (`bar:act:…`, `bar:tab:…`), each lit as the flat menu lights what is under the mouse.
    - It answers `scrolls: true`.
    - It takes two new optional inputs: `scroll` (how far to move the list, in the flat menu's pixels) and `at` (where on the picture a press landed, for a song's bar).
    - An engine that shows today's console shows this unchanged: the picture's size, where it floats and its rows all come from the answer.
  - **One place for what a press does** (`menu-press.ts`), asked by the kit's scene and the engine script alike: tabs, the strip's arrows, rows, Keep this tab on your bar, Close, the bar's keys, copying, typed rows, a song's bar, and rows that take a file (`outOfVr`, `"file"`; `vr-aside.test.ts` lists its place there now).
  - **The Godot add-on:**
    - a press says where it landed;
    - where the kit says the menu scrolls, a stick pushed while a hand points at it scrolls it;
    - the kit's hands are told the sticks are at rest meanwhile, so they don't walk or turn the visitor.

    With today's console nothing changes: it says no `scrolls`.
  - **The engine script:** +1139/−21 lines against main. Sorted, it is +1130/−12, so 9 lines moved; the rest is the drawing and the press logic, which it now carries, about 52 KB more (2667 to 2719 KB).
  - **Tried:**
    - `trials/godot-menu-sheet.mjs` (new), in the Godot example with stand-in hands: its 9 checks of the menu passed. They cover the menu button bringing it up; 1.0 m wide, as tall as its picture, and saying it scrolls; the flat menu's rows with the bar's keys; every tab lit as the flat menu's hover; a tab pointed at lit over its own place; a trigger bringing a tab up; a stick pushed while pointing that doesn't move the visitor; and Close putting it away. Its tenth check failed only on Godot's two audio worklets, which it loads from the local sites service, and that service wasn't running.
    - `trials/menu-in-headset.mjs`, 23 of 23, after the press logic moved.

## 0.97.0

- **The headset's menu, step 3 (second part): typed rows, a song's bar, rows that take a file, and the chat panel, behind `?menu=sheet`** (SDK `console-sheet.ts`; `menu-drawing.ts`: `layChat`, `drawChat`, `chatAt`, `chatSides`, `CHAT_LOOK`, `sliderTrack`; `ui/vr-aside.ts`: `VR_ASIDE` gains `"file"`, given 2026-11-25; `ui/sheet-asked.ts`; `console.ts`: `createConsole({ ask })`; `room-controls.ts`; `messaging.ts`; `sites/shared/world.ts`; `trials/menu-in-headset.mjs`; `docs/owner-quest-checks.md`, check 12).
  - **A row to type in:** pressed, the kit's keyboard comes up, saying what it is for, and what is typed goes where the flat menu's box sends it.
  - **A song's bar:** pressed along, it is moved to there.
  - **A row that takes a file:** no browser lets a page pick a file from the headset's own storage inside immersive VR, the same kind of limit as going from site to site. So it goes out of VR for a moment (`outOfVr`, the given seventh reason `"file"`). The browser's chooser comes up, the file chosen is handed to the row, and Back into VR goes back in. For a visitor who chose BitLogin's VR way, their BitLogin Files will be offered in VR instead, once BitLogin's half is released. Picking a device file inside VR is on BitBrowser's list.
  - **Chat, posts and letters in one panel beside the menu,** drawn as the flat panel at the side of a screen. It has the sides as tabs, the newest lines (the feed's under where to write), and a box to write in that asks the kit's keyboard. It stands to the right of the sheet, turned 20° to the eyes, as tall as the sheet. The world opens it as it opens the flat one (`toggle:chat`, `toggle:feed`, `open:letters`), so the bar's Chat key, Send out a post and a conversation open it here. Room chat and posts used to be two floating panels of their own in a headset, and letters weren't shown in one at all.
  - **The menu comes back after the keyboard:** the keyboard still comes up where the menu is, and the menu still steps aside for it. With `?menu=sheet` it now comes back when the keyboard has gone, on the same tab and with the chat panel beside it. Today's console is unchanged.
  - **Tried: `trials/menu-in-headset.mjs`, 23 of 23,** every press a real controller's trigger. To part one's 15 it adds:
    - a typed row brings up the keyboard, and keys pressed with the trigger send "Hi";
    - a song's bar pressed three quarters along is moved to 150 of 200;
    - in a room, the bar's Chat key brings the panel up on the sheet's right, and its box sends "Yo" to the room;
    - a file row goes out of VR with the chooser up, the file is handed to the row, and Back into VR goes back in.

    The kit's TURN service is answered in the trial, as it answers a page not of bitblocks.network; nothing goes to it.

- **The kit's way out of VR for a moment, handed on from `nswp-sdk/three`** (SDK `three.ts`; `ui/vr-aside.ts`; `test/entries.test.ts`). BitPortal's room needs it for its own headset presses, one press out and back as the kit's are. Names given 2026-11-25.
  - **What is exported:** `outOfVr(controls, open, why)`, `whenWindowGone(win)`, and the types `Opened` (`{ shown, gone }`) and `VrAsideWhy`.
  - **It needs a host:** `addViewControls` hosts it, as it does for the kit's own presses. With no host, or out of a headset, it just opens.
  - **What a caller hands back, `{ shown, gone }`:**
    - `shown` says whether BitLogin's screen really came up. False (a window the browser refused from inside VR) has the flat page offer one "Open BitLogin" press, then Back into VR.
    - `gone` must settle when that screen has gone, signed in or not. Until it does, Back into VR stays dimmed (at most ten minutes).
    - For a window, `whenWindowGone(win)` watches it close.

## 0.96.0

- **The headset's menu, step 3 (first part): the flat menu's own drawing in a headset, behind `?menu=sheet`** (SDK `console-sheet.ts`: `createSheetMenu`, `SHEET_M`, `SHEET_MOST`, `FORWARD`; `console.ts`: `sheetAsked`, `XrConsole.scrolling`; `input.ts`: `sticksTaken`; `menu-drawing.ts`: `boxAt`, the bar's own `barAimed`/`barHollow`; `sites/shared/world.ts`; `trials/menu-in-headset.mjs`; `trials/hands-over-menu.mjs --sheet`; `docs/owner-quest-checks.md`, check 12). The owner, 2026-11-25: "Yes, build it". Today's console stays the default until the rest is in (`docs/plans/headset-menu.md`).
  - **What a visitor sees, with `?menu=sheet` after a world's address:** the flat menu's sheet, 1.0 m wide, where the console opens, drawn by `createMenuDrawing` from the same `controls.view()` as the flat menu, every tab. The bar floats 5 cm under it, leaning back 28° to face the eyes, where the world shows its bar. On the wrist it is the narrow layout, one column, 0.36 m, with no bar. The floating Menu button and the summons are as they were.
  - **Pointing:** what a ray rests on comes forward 3.5 cm, eased over 120 ms. It is its own piece of the same picture, lifted off the sheet or the bar, and where it was is left an empty slot, so its words aren't seen twice. It stays forward until the ray is a centimetre clear of it, so a shaking hand doesn't make it flicker. With movement turned down it only lights, as on a flat screen.
  - **Pressing:** a tab, the strip's arrows, a row, a key on the bar (a tab kept on the bar opens the menu there, or puts it away), Keep this tab on your bar, and Close. A row that copies copies. Typed rows, a song's bar and rows that take a file still do what they do today in a headset; they get their own drawing in the next part.
  - **Scrolling:** while a ray rests on the sheet, a thumbstick scrolls the list (or slides the strip, over the tabs), and doesn't also walk or turn the visitor: `createXrInput({ sticksTaken: () => xrConsole.scrolling })`. The sheet is at most 520 of the flat menu's pixels tall (0.67 m) floating, and 640 on the wrist; a longer tab scrolls.
  - **Hands are drawn over every part of it**, as over today's console: the sheet and the bar are drawn at `MENU_ORDER`, what comes forward one after, and the hands at `HANDS_ORDER`, after all of them.
  - **Tried:**
    - `trials/menu-in-headset.mjs`, 15 of 15, in the Gallery in a made-up Quest 3, with every press a real controller's trigger through the world's own select. It checks: the flat menu's tabs, in order; 1.0 m with the bar; a tab pointed at comes forward 3.5 cm and, pressed, is up; a row pressed does what it does; a bar key comes forward off the bar; a stick scrolls a long tab and doesn't move the visitor; nothing comes forward with movement turned down; Close puts it away.
    - `trials/hands-over-menu.mjs --sheet`, 16 of 16: at nine places across the sheet, at three distances, past it, over the wrist's and over the Menu button, no pixel of a hand is covered; and a hand drawn the old way is caught as covered.

- **The headset's menu, step 1 of the build: the flat menu drawn on a canvas, the same to 2 px** (SDK `ui/sheet-look.ts`: `SHEET_LOOK`; `menu-drawing.ts`: `createMenuDrawing`, `laySheet`, `layBar`, `drawSheet`, `drawBar`, `kindLaid`; `ui/hud.ts`; `test/menu-drawing.test.ts`; `trials/headset-menu-same.mjs`). The owner, 2026-11-25, of the design: "Yes, build it" (`docs/plans/headset-menu.md`). Names given 2026-11-25. Nothing is shown in a headset yet: that is the next step.
  - **`SHEET_LOOK`, one table of the menu's measures:** every size, gap, corner and alpha of the sheet, its rows and the bar. The flat menu's styles are now written from it. **They are the same as before, character for character** (39,681 of them, compiled from main and from this branch and compared), so nothing on a flat screen changes.
  - **`createMenuDrawing(controls)`:** the menu on two canvases, the sheet and the bar, from `controls.view()`. It lays out as the flat menu does:
    - the tabs, slid along to bring the open one into sight, with their arrows;
    - rows in two columns at a desk and one on the wrist, side by side as tall as the taller;
    - wide presses, lines, boxes to type in, a song's bar, rows that take a file, colours, tiles, a person's or a thing's card;
    - the note, the said line's strip, the foot (Keep this tab on your bar, where the bar is shown, and Close), and one size on every tab, the tallest's;
    - the bar's keys, and the tabs kept on it after a line.

    Where every pressable thing is comes with it (`sheetAt`, `barAt`). Laying out is apart from drawing, and takes a way to measure words, so it is tested without a browser.
  - **A new kind of row can't be missed:** the flat menu and the drawing each choose by a switch on the row's kind with no default (`kindLaid`). A kind added to `ui/model.ts` fails the type check until both draw it. Today's console drops kinds it doesn't know without a word (a song's bar, for one).
  - **`trials/headset-menu-same.mjs`:** every tab of the Gallery, the Grove and the Arcade, with stand-in rows so that every kind appears. Each box of the flat menu, as the browser lays it out, is held to its twin in the drawing: every tab, row, line, box, bar, colour, tile and card, the note, the foot, the sheet's height and the bar's keys. It runs at a desk, at a phone's width (the wrist's layout) and with larger text. **Each must be within 2 px; the worst is 1 px**, over 73 tabs. Where the strip of tabs is slid to is checked apart: the drawing's always has the open tab wholly in sight.
  - **`test/menu-drawing.test.ts`:** the layout held to numbers worked out by hand from the flat menu's styles, in the gate.

## 0.95.0

- **Rooms ask the owner's TURN service, now live: two visitors who can't reach each other directly still meet** (SDK `room.ts`: `ICE_FROM`; `services/ice/README.md`; `trials/turn-live.mjs`). On the owner's "Can you set up the turn server with the API keys and the connector?", `bitblocks-ice` was deployed on 2026-11-25 at `https://bitblocks-ice.bitunlock.workers.dev/`, with its four secrets.
  - **`ICE_FROM` names it.** A room asks it once as it is joined, waits at most 3 seconds, and uses the TURN servers it hands out beside the room's own STUN. It asks again before they run out (an hour). This was all built in 0.93.0 behind an address that was still empty.
  - **It answers pages of bitblocks.network only.** Any other page gets a refusal at once, and its rooms go on with STUN alone, as before. A world with a TURN service of its own names it in `iceFrom`, and `iceFrom: null` asks nowhere.
  - **The engine script carries the same address** (one line of it changes).
  - **Tried against the live Worker** (`trials/turn-live.mjs`): two Chromes, each a guest in the Grove at its own address, both held to relayed paths only, so no direct path could be used. Both pressed Join the room, each was answered by the Worker with TURN credentials, and they met, over a path relayed at both ends. The Nostr relays were the trial's own; nothing went to a real relay.
- **A room test steadied for a busy machine** (SDK `test/room-fill.test.ts`). "Stays in a room by name, and at the last lobby" timed out at the usual 5 s in 0.94.0's release tests, at a load of about 18; alone it passes in about a second. Its timers are already made up, so it waits on nothing: the time is the signing and opening of 64 real events, walking a newcomer through all 32 lobbies. It is given 30 s; nothing else changes.

## 0.94.0

- **BitLogin from a headset: out of VR for a moment, in one press, and back in one press: `outOfVr`** (SDK `ui/vr-aside.ts`, `ui/headset.ts`, `three.ts`, `engine-menu.ts`, `signer.ts`, `ui/identity.ts`, `room-controls.ts`, `front-room.ts`; `trials/out-of-vr.mjs`; `docs/owner-quest-checks.md`, check 11). The owner, 2026-11-25: "just make it as rare and a seemless as possible", and "the only thing that should force us out of VR is the initial phone pairing and the browsers immurrsive VR site to site limitation". Names given 2026-11-25.
  - **In a headset, Sign in is "Sign In using Phone"** (the owner's words). One press opens BitLogin's own page, `/headset/`, as a window of its own (BitLogin's "Way 1": the code and QR are never drawn in a world). It ends the session, and puts up **"Back into VR"**, dimmed while that page is open. Once the page has closed, the signer is asked how it stands, once, and one press on Back into VR goes back in, where they were. Ending a session moves nothing.
  - **`outOfVr(controls, open, why)`**, the kit's own. It opens BitLogin's screen first, in the press, then ends the session, then offers Back into VR. Where the browser refuses a window from inside VR, the flat page offers one **"Open BitLogin"** press instead, then Back into VR. Before the first time on a device it says: "This opens BitLogin outside VR for a moment. Press Back into VR when you're done." (kept as `nswp:vr-aside-told`).
  - **Only for the few reasons in `VR_ASIDE`:** sign-in, secure, wallet (your account and your purchases), files, buy (the front room and tips), and allow (an Allow for more, and deleting a post).
  - **Kept rare by a check:** `vr-aside.test.ts` reads the kit's own source. It fails on any line still telling a visitor to leave the headset view, on any way out but `outOfVr`, on a reason not in `VR_ASIDE`, and on any place not on its list. The no-press kinds (notes, reactions, the bag, the family's sign-in, a guest) never reach it. Once BitLogin's screens are drawn in VR for whoever chose it, the wallet's, Files', buying's and Allow's ways out go.
  - **The engine script** hosts it too: the engine is told to end its session, and Back into VR reaches it as Enter VR does.
  - **`signer.signInFromPhone()`** opens `<sign-in address>/headset/` from the press (no "noopener": the page finds the signer through its opener), watches it close, then asks the state once. It answers whether they are signed in.
  - **Tried:**
    - `trials/out-of-vr.mjs`, in the Grove with a made-up Quest 3 and real mouse presses: Sign In using Phone; the phone page opened and the session ended; the line said once; Back into VR dimmed, then pressable; the state asked; one press back in, the rig unmoved. And with the window refused: Open BitLogin, a press, then Back into VR.
    - `vr-aside.test.ts`: the source check, and `outOfVr`'s order.
    - `front-room.test.ts`: buying in a headset goes out and back.
  - **Not tried:** whether a real controller press inside a Quest counts as a press for a window. A scripted call does here, so the refused case is made by refusing the window. That is the owner's check 11.
- **A place's menu may have 16 tabs, not 12, and tabs past it are said, not lost without a word** (core `menu.ts`: `MENU_LIMITS.sections`; `protocol/02-doors.md`; `vectors/menu-words.json`). A live fault BitPortal found on 0.93.0: with a guest's tabs, its room had 14, and Doors and Your computers vanished, since the client read only the first 12. BitPortal fitted its room into 12 as the live fix; this is the kit's half. The limit was given 2026-11-25.
  - **`MENU_LIMITS.sections` is 16.**
  - **A description with more:** the tabs past the sixteenth are still left out, as anything over a limit is. The reader now says so in the console, naming them: "nswp: this place's menu has more than 16 tabs; these are left out: …". It says it once for each set, since a world sends its description again on every change.
  - **On a phone:** the strip of tabs already scrolls sideways, with an arrow at each end, so 16 tabs fit as 14 did; nothing in the layout changes. The Gallery's own menu has 14 tabs, and `trials/menu-rows.mjs` already holds its strip in place at a phone's width.
  - **What it costs:** two more tabs are laid out ahead to keep the menu one size, about a seventh more of that idle-time measuring. None of it falls on a press.
  - **Tried:**
    - `menu.test.ts`: sixteen kept; the seventeenth said, by its id, once; the same description again says nothing more; sixteen or fewer say nothing.
    - `vectors/menu-words.json` "tabs": eighteen sent, sixteen read.
- **What a guest is told: "Secure this account first"** (SDK `ui/sign-in-here.ts`, `ui/identity.ts`, `client-frame.ts`, `achieving.ts`, `scoring.ts`, `following.ts`, `messaging.ts`, `front-room.ts`). Part 5, the last, of the kit's half of guest accounts. BitLogin signs only notes, reactions and the bag for a guest (its `prepareForGuest`); the rest wants the account secured, which keeps the same key and everything it has.
  - **`ClientPanelMode` gains `"secure"`** (given): the client opens the sign-in address's panel on "Secure this account" (BitLogin's mode). BitPortal's cast for it can go.
  - **Under You, a guest is told who they are** as they are signed in: "You're a guest. Every world in BitPortal knows it's the same guest. This account lives in this browser only: secure it, under You, to keep it." The row says "You're a guest on this device. Secure this account", and opens it.
  - **Where a tab needs more than a guest may do,** its row says "Secure this account" and opens it: Achievements ("Secure this account to show the 3 you have earned"), Scores, Following and Messages (shown to a guest account now, with that row and a line saying why). A press that needs more (Follow, Write, Show, Post, Buy) says "Secure this account first." and opens it, in the same press.
  - **Where no client frames the world,** only BitLogin's page inside BitPortal can see this browser's guest, so it says to secure it from BitPortal's menu. In a headset, it says to leave the headset view for a moment.
  - What a guest is is decided in one place, the sign-in offer, beside whether a sign-in is wanted.
  - **Tried:** `sign-in-here.test.ts`, with a stand-in signer unlocked as a guest:
    - the row offers Secure and opens it, never signing in or out;
    - a press that needs more asks to secure first;
    - You says what they are;
    - Achievements and Scores ask to secure, and show nothing and post nothing;
    - an account is no guest.
  - **The world says `guest` to its client** (core `menu.ts`: `state.guest`, only where `named`; `sites/shared/world.ts`; `protocol/02-doors.md`; `vectors/menu-words.json`). The shell's "Secure this account" row then shows over a world, even in a fresh browser that went straight there.
  - **The client's own You rows for the world in its frame** (`signInRows`) word a guest account as one: "You're a guest. Every world in BitPortal knows it's the same guest. This account lives in this browser only.", then "Secure this account" (the client's new `secure`) and "Sign in to an account". Before, a guest read "Signed in to The Grove. Sign out here", the words for an account (BitPortal's live check of 0.92.0).
  - **`trials/live.mjs`:** the room inside the shell draws no menu of its own now, so its Sign in is pressed in the shell's own menu in the top page (`.shell-menu`: Menu, then You, then "Sign in, at bitlogin.network"), with BitLogin's panel expected in the top page and no window. It passes once BitPortal 251 is live.
  - **Tried as well:** `sign-in-rows.test.ts`:
    - to a guest: who they are, Secure, and Sign in to an account, with no Sign out;
    - to an account and to nobody: as before;
    - no Secure where the client has none.
    `vectors/menu-words.json`: a guest named, and `guest` with nobody named, not taken.
  - **Not tried:** BitLogin's real panel on "Secure this account" through BitPortal; `trials/live.mjs` itself, which reads the live sites and waits for BitPortal 251.

## 0.93.0

- **Items for guests: a world's `"guest_items": false`, and an item's `["guests", "no"]`** (core `item.ts`, `manifest.ts`; SDK `hold.ts`, `presence.ts`, `front-room.ts`, `ui/identity.ts`; `protocol/17-items.md`, "Guests"; `protocol/01-worlds.md`; `vectors/items.json`, `vectors/manifests.json`). The owner, 2026-11-25: a guest should "have access to a bag with the free items that the worlds allow". Part 4 of the kit's half of guest accounts; the two words given 2026-11-25.
  - **A guest account holds and uses an item where both the world and its maker let it,** as anyone does otherwise. Its bag is started with BitPortal's starter set.
  - **The world:** `"guest_items": false` in its own entry of its announcement keeps guests from its items, though they may come in. Only exactly `false` is kept. It is carried as `guestItems` (from `accessFor`, on the world gate, and in `pageRules`).
  - **The item's maker:** `["guests", "no"]` in its description keeps guests from it, wherever they are. Core reads it as `Item.guests`, and `buildItem` writes it from `guests: false`.
  - **Told when they reach for it:** "Guests can't use items in this world. Secure your account to use them here.", or "Lantern isn't for guests. Secure your account to use it." (`mayHold`, which gains `guest` and `guestItems`).
  - **Not drawn for anyone** where a guest account holds what nobody there may use.
  - A guest has no wallet, so what they have is what was given free.
  - **Tried:**
    - `hold-guests.test.ts`: as anyone where nothing is said; nothing in a world that keeps guests from items; not an item its maker keeps from guests; no change for an account.
    - `vectors/items.json`: an item not for guests, and others for anyone.
    - `vectors/manifests.json`: `guest_items` false, guests still let in.
  - **Not tried:** a guest in a real page reaching for an item; another visitor's view of a guest's item.
- **The 3D artist's hands are the kit's own, for a Quest's controllers** (SDK `held-hands.ts`, `input.ts`; `packages/sdk/assets/hands/`; `scripts/build-sites.mjs`; `sites/shared/world.ts`; `docs/controls-kit.md`; `docs/owner-quest-checks.md`, check 9; `trials/kit-hands.mjs`). The owner, 2026-11-25: "dont wait for me to test the local controler and hands. Use the live game as the testing ground. Ill let you know if they feel off".
  - **In a headset, a Quest's controllers** are drawn as a see-through blue hand holding a see-through controller, each side: bitportal-art c30f660, with the smaller trigger pull. A Quest's controllers are those whose profile ids start `meta-quest-` or `oculus-touch`.
  - **They move with the controller:** the trigger pulls the index finger, the grip closes the others, and the thumb goes to A/X, B/Y, the stick, the thumb rest, or up. The controller's own trigger, grip, buttons and stick move too. The look is the artist's rim-lit glass. They are drawn last, over the menu, as hands are.
  - **Carried with the kit, served by the world itself:** the four models are in `packages/sdk/assets/hands/`, with the WebXR Input Profiles licence (MIT, for the controllers) and `PROVENANCE.md`. The site build copies them to each world's `hands/kit/`, as the kit's sounds are copied. A world names where with `createXrInput({ handsAt })`, and the reference worlds pass `"/hands/kit/"`. Nothing is fetched from anyone else.
  - **What it costs a world:** 6.9 KB more script (the Grove's and the Arcade's, against main's build), since the loader is already the kit's. Plus 492 KB of files, fetched only on the first Quest controller in a headset session: a visitor on a flat screen fetches none of it.
  - **Left out, or for any other controller,** the kit's own drawing is kept. Tracked bare hands are drawn as before.
  - **Tried:**
    - `trials/kit-hands.mjs`, 10 of 10, in the Grove in a made-up Quest 3 (iwer) with a real mouse press on Enter VR: nothing of the hands fetched before a session; each controller with the artist's hand and controller on its grip, both seen; the four models fetched once each from the world's own `hands/kit/`; a pull of the trigger to 0.6 and a squeeze moving the controller's parts that far and the index finger with them, on that side only; no page errors.
    - `held-hands.test.ts`: which profiles get them; the thumb's control; the four models, the licence and the provenance; each built world serving them byte for byte.
  - **Not tried:** the owner's Quest. That is now the live site, by his word (check 9).
- **A world may take no guests: `"guests": false`** (core `manifest.ts`; SDK `front-room.ts`, `ui/identity.ts`, `presence.ts`, `room.ts`; `protocol/01-worlds.md`, `protocol/06-rooms.md`; `vectors/manifests.json`; the engine script). The owner, 2026-11-25, of BitLogin's guest accounts: "a world may refuse guests". Part 3 of the kit's half; names given 2026-11-25.
  - **In a world's own entry of its announcement,** `"guests": false`: only exactly `false` is kept, and anything else is ignored with a warning. Left out, guests may come in. `accessFor` gives `takesGuests`.
  - **Its rooms let a guest account go** (`JoinOptions.takesGuests: false`): someone whose pass says `nswp:guest` is turned away once it checks out, as someone not invited is.
  - **A guest pressing Join there is told,** and not joined: "Couldn't join: this world doesn't take guests. Secure your account to come in."
  - **One word for it in the kit, `takesGuests`:** on the world gate (whose `guests` is the invitation list), from `accessFor`, and on `JoinOptions` (absent or true, guests come in). The announcement's own word stays `"guests": false`.
  - `named_only` is unchanged: a guest's pass checks out. A world that wants secured accounts only says `"guests": false`.
  - The visitor's client still asks for the family's guest everywhere: the guest is the family's, made once, and refusing it in one world makes nobody else.
  - **Tried:**
    - `room-guest.test.ts`: a guest account let go, and an account kept, where a world takes no guests; a guest let in where it says nothing.
    - `vectors/manifests.json`: `"guests": false`, and `"no"` ignored with a warning.
  - **Not tried:** the Join refusal in a real page.

## 0.92.0

- **A guest is the same guest in every world** (core `signing.ts`, `pass.ts`; SDK `signer.ts`, `room.ts`, `room-controls.ts`, `index.ts`; `protocol/10-identity.md`, "A guest"; `vectors/passes.json`; the engine script). The owner, 2026-11-25: "a guest should be the same guest in every world and they should have access to a bag with the free items that the worlds allow". BitLogin's guest accounts are live (a76ff51): a key it makes for a visitor nobody is signed in as, the same for the whole family. Parts 1 and 2 of the kit's half; names given 2026-11-25.
  - **Asked for with the family:** before the first sign-in, a world now sends `{ t: "want", id, family, guest: true }` (BitLogin's word). Where nobody is signed in, the signer unlocks it as the family's guest, the same in every world of it.
  - **The signer says so:** `signer.guest` is true for a guest account, false for an account, and null where locked or not said. Core reads the state's `guest` only as a boolean, and a want's `guest` only as true and only with `family`.
  - **The pass says so:** `["nswp:guest", "1"]`, read into `VerifiedPass.guest`. Anything but "1" says nothing.
  - **In a room, a guest account is proven by its pass.** It is drawn by its own key's mark and look, can be blocked by that key, and is marked `Member.guestAccount`. `guest` keeps meaning a guest of this visit only. Its pass names nobody, so it is called by core's `guestName` of its own key, the same in every world. The People tab tags it "Guest".
  - **`guestName` is exported from `nswp-sdk`,** for a page that names people itself (BitPortal).
  - **Tried:**
    - `signer-family.test.ts`: the guest asked once with the family, the answer kept, and core's reading of both words.
    - `room-guest.test.ts`: a guest's pass proven, named by its own key and marked; an account's not marked; a guest of the visit again once the pass runs out; `guestName` in the main entry.
    - `vectors/passes.json`: a guest's pass, and a pass with "yes" that says nothing.
  - **Not tried:** BitLogin's real signer making a guest; two worlds seeing the same guest.
- **A trial page for the 3D artist's hands, in the owner's headset** (`trials/pages/quest-hands/`, `trials/quest-hands/main.ts`, `scripts/quest-hands.mjs`, `trials/quest-hands.mjs`; `docs/owner-quest-checks.md`, check 9). Nothing of the kit changed, and nothing of it goes into the kit until the owner says yes to the look.
  - **The page** draws bitportal-art's controllers and hands (c30f660, the smaller trigger pull) on each controller's grip, in the artist's reference look. The hand's clips are moved as the kit would move them: the trigger and grip from 0 to 1, and the thumb on A/X, B/Y, the stick, the thumb rest, or none. The controller's own trigger, grip, buttons and stick move too.
  - **It writes down, a line each,** each input's profile ids (whether the headset is `meta-quest-touch-plus` or a v2), the features the session was given, and whether hands and controllers are ever tracked at once. On the page, and on a panel in the headset.
  - **Answered only by the local service,** at /trial-pages/quest-hands/ under the Gallery, on the network address. Its bundle and the four models are made beside it by `node scripts/quest-hands.mjs`, read from the art repository at one commit with `git show`. Neither is in this repository (`.gitignore`), so the art stays the art repository's.
  - **Tried:** `trials/quest-hands.mjs`, 12 of 12, in a made-up Quest 3 (iwer) with a real press on Enter VR. Both sides load with every clip the artist named. Each controller has its own hand and controller on its grip. Going in and each input's profiles are written down. A trigger pulled to 0.6, a squeeze and a thumb on A move the right hand that far and leave the left; let go, it rests. Nothing was asked of anywhere else. **Not tried:** the owner's Quest; whether it reports touch-plus; hands with controllers at once, which iwer can't show.
- **TURN for rooms, within the free tier: the `bitblocks-ice` Worker (`services/ice/`) and the kit's `iceFrom`** (new `services/ice/`; SDK `room.ts`; `protocol/06-rooms.md`, "The connection"; the engine script). The owner's two computers found each other in the Grove's room and never connected: the kit had STUN only. He chose Cloudflare Realtime TURN and asked that the free tier is never left. Names given 2026-11-25. **Nothing is deployed:** the Worker is the owner's to put in, with the commands in its README.
  - **`services/ice/`, a Cloudflare Worker named `bitblocks-ice`:** `GET /` answers `{ iceServers, ttl }` to pages of bitblocks.network only. Each address may ask 10 times a minute (Cloudflare's rate limiting binding, or a count per isolate). It asks Cloudflare for credentials that last an hour, and leaves out URLs on port 53, which browsers block.
  - **It never leaves the free tier:** it reads this month's TURN traffic from Cloudflare's analytics (GraphQL `callsTurnUsageAdaptiveGroups`), at most every 10 minutes. It counts traffic in and out, more than Cloudflare bills, so it stops early. **Past 800 GB it hands out STUN only** until the month turns. **If the analytics can't be read, it hands out no TURN at all.**
  - **Its secrets** are `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, `CF_ANALYTICS_TOKEN` (read-only) and `CF_ACCOUNT_ID`, which the analytics query needs. They are set by the owner with `wrangler secret put` and written nowhere else. `wrangler.toml` holds the name and no account id.
  - **The kit's `iceFrom`** on `JoinOptions`, defaulting to `ICE_FROM`, which is null until the Worker is live. A room asks it once as it is joined, waits at most 3 seconds, and goes on with STUN alone where it doesn't answer. It takes only well-formed entries (a TURN entry needs its username and credential), and asks again at four fifths of the time they are good for. The new credentials go to connections already made too (`setConfiguration`).
  - **Tried:** `packages/sdk/test/ice-service.test.ts`, the Worker against stand-ins for Cloudflare: TURN for an hour with nothing on port 53, each token where it belongs; STUN only past the stop, without asking for credentials; no TURN where the analytics can't be read or aren't set; the traffic read at most every 10 minutes; STUN alone where Cloudflare gives none; only bitblocks.network's pages; 10 a minute per address, and Cloudflare's binding used where it is there; the preflight, and nothing but `GET /`. `packages/sdk/test/room-ice.test.ts`, the kit: asks nowhere by default; once at joining, beside STUN; malformed entries left out; at most 3 seconds waited; asked again before they run out and handed to connections made. **Not tried:** Cloudflare itself (the owner's key), and two real computers that can't connect.
- **A visitor's first bag, started with a client's starter things in one note: `bag.start(items)`** (SDK `bag.ts`). For BitPortal's guest starter set: BitLogin signs a guest's bag with no press (guests are live), and allows three signatures a minute, so six things put in one at a time would be seven signatures. Name given 2026-11-25.
  - **One note, one signature,** with every item given (no repeats, at most the Bag's limit).
  - **Only where there is surely none:** enough relays answered and none of them had a bag, every relay on their own list was asked, and this device keeps none. That is the same bar the Bag uses to say "empty" (`askOwn`'s `none`).
  - **Never over a bag found anywhere,** on any of their relays or on this device ("You have a bag already. Nothing was put in it."). **Never on a partial answer or none at all** ("Too few of your relays answered to be sure you have no bag, so none was started.").
  - Two asked at once are one start: the second waits, then finds the bag the first made.
  - **Tried:** `packages/sdk/test/bag-start.test.ts`, with stand-in relays one by one and a visitor whose own list names six. Surely none: one note with all six things, signed once, and asked again it writes nothing. A bag on one of their six relays: no write. No relay answering: no write. The usual relays answering and their own six silent: no write. A bag kept on this device: no write. Two at once: one signature. **Not tried:** BitLogin's real signer for a guest; BitPortal's starter set, which is BitPortal's to call.
- **A world's rooms fill one at a time: a full lobby says so, and the next visitor goes on to the next** (core `room.ts`: the signal message `full`, `ROOM_LIMITS.lobbies` (32), `lobbyName(n)`; SDK `room.ts`, `room-controls.ts`; `protocol/06-rooms.md`, "Lobbies that fill"; new `vectors/rooms.json`; the engine script). The owner, 2026-11-25: "Are the lobbies working correctly where we join everyone into the same room so long as there are spots avalable?" They weren't: a ninth visitor joined the one lobby and silently saw nobody. Part 3 of `docs/backlog/rooms-that-fill-and-always-connect.md`; names given 2026-11-25.
  - **The default room is a row of lobbies:** "lobby", then "lobby-2", "lobby-3" and on, to 32 (256 people at 8 to a room). Everyone joins at "lobby", so the first fills back up first. The room's line says "Open room, Lobby 2". A room by name is one room, as before.
  - **A full room says so, once:** to someone joining, the member with the lowest session key of those it is connected to answers `{ t: "full" }`; nobody else does.
  - **Who joined first stays:** where that member holds someone who joined after the newcomer (their joining hello signed later, then the higher key), under 15 seconds ago, that one is told `full` instead, and the newcomer takes their place.
  - **Told `full`,** a visitor says goodbye to anyone there and joins the next lobby on the same sockets: the subscription is asked again for the next lobby's topic, with a joining hello. At the last lobby it stays.
  - **`full` is taken only while it may be:** within 15 seconds of joining that lobby, and only from someone whose hello was heard there (the member who tells sends a hello first). Past that it is ignored, so nobody settled in a lobby can be sent on by anyone. What is still possible: someone who means harm can send a newcomer on, at most to the 32nd lobby.
  - **What a lobby costs a visitor:** the same as one room: one subscription on each of the room's relays (eight sockets), a hello every 20 seconds, and the handshake with each member. Passing a full lobby costs a hello and one encrypted `full` in answer, about a relay's round trip; a visitor sent to the 32nd passes 31, so it can take some seconds. A member of a full lobby answers each joining newcomer once at most, and only one member does.
  - **Tried:** `packages/sdk/test/room-fill.test.ts`, with stand-in sockets and connections: the lobby rule and its limits; a full lobby tells a joining newcomer, once, from the lowest key only, and not for a repeated hello; someone who joined later is sent on in the newcomer's place; told `full`, a visitor drops everyone, asks the next lobby's topic and says a joining hello there; a room by name stays, and so does the 32nd lobby; someone settled past 15 seconds stays, told by a member or a stranger; a `full` before its sender's hello is taken only when the hello comes within the window, and never from someone never heard. `vectors/rooms.json`: each lobby's name and topic, and the `full` message. **Not tried:** nine real visitors in one world.
- **A room's handshake goes through eight relays, not four: `ROOM_RELAYS`** (core `relay.ts`; SDK `room.ts`, `room-controls.ts`; `protocol/06-rooms.md`, "Finding each other"; the engine script). The owner's two computers met in the Grove's room on one relay only: one of them reached nothing but relay.primal.net. Part 4 of `docs/backlog/rooms-that-fill-and-always-connect.md`; the name and the four relays given 2026-11-25.
  - **`ROOM_RELAYS`:** the usual four (nos.lol, relay.primal.net, relay.snort.social, nostr.mom), then wss://offchain.pub, wss://relay.nostr.net, wss://nostr.bitcoiner.social and wss://nostr.oxtr.dev, each run by someone else. A room asks all eight. A world that names its own `relays` uses those instead.
  - **How the four were chosen:** the relay monitors' reports (NIP-66), each relay's own document (NIP-11: no sign-in, payment or proof of work asked), and an answer from here. Read only; nothing was sent to them. All four run strfry, which passes room handshakes on to whoever listens, as three of the usual four do.
  - **Fewer than two reached is said:** ten seconds after joining, a room that reached fewer than two of its relays says "Only 1 of 8 room relays answered here; people may not find you.", once, and keeps it in the room's line while it lasts.
  - A visitor now keeps eight sockets open in a room, not four. Each carries the room's hello every 20 seconds and the handshake with each newcomer; nothing else.
  - **Tried:** `packages/sdk/test/room-relays.test.ts`, with stand-in sockets: eight, the usual four first, each its own; all eight asked by a room that names none; a world's own given way to. **Not tried:** that the four new relays carry room handshakes. That is seen after the deploy, by listening (read only) while the owner's own visits are the traffic. Also not tried: the "Only 1 of 8" words in a real page.
- **Said when someone in a room couldn't be connected to; a first try made again once, afresh** (SDK `room.ts`, `room-controls.ts`; the room event `unreached`; `protocol/06-rooms.md`, "The connection"; the engine script). The owner, 2026-11-25: "I cant seem to join the grove with a guest computer. they are both in a "room"." Listening on the room's relays, the orchestrator saw his two computers find each other and hand over their offers for over a minute, and never connect; each was "in the room" alone, and nothing said why. Part 2 of `docs/backlog/rooms-that-fill-and-always-connect.md`; the name given 2026-11-25.
  - **A first try that hasn't opened after 15 seconds, or has failed, is made again at once** by the one who offers: a fresh offer, with new candidates. Nothing changes on the wire.
  - **A later try that fails, or hasn't opened in 25 seconds, is given up and said:** the room's new event `unreached(pubkey)`, with their session key (nothing else of them is known before a connection). It is said again after each later failed try while they are still here; the room goes on trying at each hello.
  - **The room's tab says it once for each person:** "Someone else is here (Guest ab12), but your computers couldn't connect directly. Trying again." Its line then reads "Open room: nobody else connected, and 1 person couldn't be reached.", for as long as they are being tried.
  - This doesn't make them connect. That takes a relay for connections (TURN), part 1, which waits on the owner's choice of service.
  - **Tried:** `packages/sdk/test/room-unreached.test.ts`, with stand-in connections that never open: retried afresh at 15 s by the one who offers, said once the second try runs out its 25 s; retried at once when a first try fails outright; the one who answers never offers and says it when a later try fails; counting starts again once they have connected. **Not tried:** two real computers that can't connect (the owner's); the tab's words in a real page.
- **A "Sign in" press wherever the menu says to sign in: `signInHere`** (SDK `ui/sign-in-here.ts`, `ui/identity.ts`, `achieving.ts`, `scoring.ts`, `following.ts`, `messaging.ts`, `room-controls.ts`, the engine script; `signInHere` in `nswp-sdk/ui`; `trials/sign-in-here.mjs`). The owner, 2026-11-25: "can we have a "sign in" button anywhere in the menus that we say something like "sign into bitlogin to use this feature"". Names given 2026-11-25.
  - **`signInHere(controls, section)`** gives a "Sign in, at bitlogin.network" row (id `sign-in-<section>`) for the top of a tab that says to sign in. It does what You's sign-in row does, in one press: the client's sign-in under a client that has one, the sign-in window otherwise. It isn't there once signed in, or where no sign-in address was named. A world's own tab adds it with `controls.add(signInHere(controls, "my-tab"))`.
  - **The kit's tabs:** Achievements has it while something earned waits to be shown, and Scores while a best waits to be posted.
  - **A press that needs signing in, made signed out, starts the sign-in there and then,** as "Sign in to buy" already did: Follow and following by key, Write, Show, Post, and joining a room only for people who are signed in. Each says why first ("Sign in to follow people.").
  - **"It is under You" is gone** from every line that said it.
  - Bag, Following and Messages aren't shown to a guest, as before: no tab holds only a Sign in row. Whether the row is wanted is decided in one place, for guest accounts to change.
  - **Tried:** `packages/sdk/test/sign-in-here.test.ts`, against a stand-in signer: the row's id, place and words, one press signing in, its words while asked again or unanswered, gone once signed in and never signing out, absent with no signer; both tabs; and Show and Post starting the sign-in. `trials/sign-in-here.mjs`, in this checkout's Arcade with a stand-in sign-in address, pressed with the mouse: signed out, Achievements and Scores each have the row at the top; a press of it opens the sign-in window and says so; a press of Show does too; nothing says "under You"; signed in, no Sign in row anywhere. **Not tried:** BitPortal's own menu, which takes this by vendoring; a press of Follow or Write in a real page (the unit tests cover them).
- **The menu opens as fine lines that fill in, and its rows come in** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`). The owner, 2026-11-24: "it would be nice if menu elements kinda animated in a bit rather than poped in really fast. And it would be cool if the menu animated open and closed as well. Some sort of digital wireframe that filled in with its content." His word on how it looks, 2026-11-25, on a served copy: "yeah looks good".
  - **Opening:** the sheet's outline is drawn out from the top as fine lines in the world's accent (0.14 s), then its glass and what it holds fill in (0.16 s), and the lines fade. **Closing:** the sheet goes at once, as before, and its outline draws back where it was (0.16 s), never pressed.
  - **Rows come in** a few at a time (0.16 s, 18 ms apart, at most eight steps), only when a tab is chosen or the menu comes up. Rows drawn again for any other reason (a world saying something changed) are simply there, so a world that speaks often doesn't make them come in again.
  - **Nothing that can be pressed moves:** the motion is in how things are seen (opacity, a clip, an outline), never in where they are, and every row can be pressed from the first frame. The strip of tabs stays where it is.
  - **Less motion:** a visitor whose device asks for less motion gets none of it, since that setting turns the kit's `motion` off as a world starts, and then the menu appears at once as before. A world or a visitor can also turn it off.
  - **In a headset, none:** the headset's menu is a picture on one panel, and none of this reaches it.
  - **Tried:** `trials/menu-rows.mjs`, five new checks. A row is coming in as its tab is chosen, is on top where it will be from the first frame, and a press at that moment is heard. It doesn't move while it comes in, and the strip of tabs stays put. Rows drawn again for another reason don't come in. With reduced motion emulated, nothing animates when the menu comes up. **Not tried:** a real phone; BitPortal's own menu, which takes this by vendoring.
- **A world asks its signer that one sign-in be for its whole family** (core `signing.ts`: `want` with `family`, `state` with `familyTaken`; SDK `signer.ts`: the world signer's `family`; NSWP-10). The owner, 2026-11-25: "the logged in users signing doesent seem to be working across worlds. I was logged in on the main portal world then went to arcade and it was signed out again. These logins should carry. especialy when on the same domain." With BitLogin, whose release carries the other half.
  - **Before the first sign-in, a world asks for every world under its own registrable domain:** `{ t: "want", id, family: "https://*.<domain>" }` to the embedded signer, once, as it is ready. The domain is its own origin's, by the public suffix list (so `arcade.bitblocks.network` asks for `https://*.bitblocks.network`); a page with no domain of its own (an address, a local name) or not on https asks nothing.
  - **The signer says whether it took it,** in its state: `familyTaken` true or false, read only as that. An older signer says nothing of it, which is "not offered". The world signer keeps it as `family` (true, false, or null).
  - BitLogin takes it only for a family it knows, judged by the browser's own origin, so a world can always ask for its own and never for another's.
  - **Tried:** `packages/sdk/test/signer-family.test.ts`, against a stand-in signer: asked once, before the state, with exactly its family and nothing else; taken, not taken, and nothing said (an older signer); not asked from an address or from plain http; and core reading the word in its exact form and the answer only as true or false. **Not tried:** BitLogin's real signer (its release live since 2026-11-25, 3da5cb7); two real worlds under one domain.
- **A framed world waits 100 ms for its client to say it has the menu, not 300** (core `MENU_WAIT_MS`; the engine script; `vectors/menu-words.json`; `trials/menu-soon.mjs`). Decided by the orchestrator on 2026-11-24 from BitPortal's timing of its own shell with the processor slowed six times (`docs/plans/the-clients-menu.md`, section 6).
  - **What was so:** a world in a frame waited 300 ms for the page above to say it has the menu, before drawing its own; so a world under a page that says nothing was that much late with its menu, for every visitor. A client that has the menu answers from its first script, well inside 100 ms.
  - **Now 100 ms.** The world still waits, and doesn't draw its own menu at once and step it aside: a world that gave up too soon would show its own menu under its client's. Not less without timing a real client on a real phone.
  - **Tried:** `trials/menu-soon.mjs` (new): this checkout's Grove opened seven times each way (under a page that has the menu and says so at once, under one that says nothing, and by itself), and says how soon its own menu is there in each, holding only to what is the kit's own doing; what it can't judge on a busy machine it prints as not judged. Through `npm run trial`: 7 of 7, and 1 not judged (the machine at a load of 15): under a client that answers, no menu of the world's own in any of 7 loads; under silence, never before 100 ms, and 75 ms later than by itself.
- **An engine can ask what the kit's menu covers: `NSWP.cover()` and `NSWP.bounds()`** (SDK `engine-menu.ts`, `engine.ts`; the engine script, **VERSION 20**; the Godot add-on's `cover()` and `bounds()`; `docs/other-engines.md`). Names given 2026-11-24, with the covers word (NSWP-02).
  - **`NSWP.cover()`**: what of the view the menu covers just now, as JSON, `{ top, bottom, left, right }` in CSS pixels from each edge of the page: the world's own menu where it draws one, and what its client says it covers where a client has the menu. The same answer a world made with the kit has from `cover()`, for an engine with an interface of its own to keep clear of it.
  - **`NSWP.bounds()`**: the boxes the menu draws over the view just now, a list of `{ x, y, width, height }`: finer than `cover()`.
  - **In Godot,** `Nswp.cover()` gives a Dictionary and `Nswp.bounds()` an Array, and both answer outside a browser (nothing covered).
  - Engine VERSION 20, as given; seated mode, which is parked, takes the next one free when it lands (the names table says so).
  - **Tried:** in `engine.test.ts`, both exported, both answering before there is a menu, VERSION 20, and the Godot add-on taking both from the kit's script. **Not tried:** a Godot world in a browser asking them; they hand on what the kit's kept menu answers, which `trials/menu-client.mjs`'s `covers` visit checks for a world made with the kit.

## 0.91.0

- **While the Bag goes on looking through a visitor's relays, it says how far it has got** (SDK `bag.ts`, `bagging.ts`, `relay-book.ts`). From BitPortal's count on 0.90.0: with half of 23 relays never answering, "Looking for your bag." stood for 37 seconds before "empty".
  - **Now, once the look goes on in waves past its first answers,** the Bag tab says "Still looking: 14 of your 23 relays asked.", and once every relay of theirs has been asked and the slow ones are asked again, "Still looking: waiting for your slowest relays." `bag.looking()` (given) gives how many of their own relays have been asked, of how many, while it goes on, and null otherwise; `askOwn`'s `onWave` is now told those two numbers beside the wave's.
  - **And "Your bag couldn't be looked for just now." is said only once a look is over** and found nothing to say. The tab marked a look as done when it began, so that line could show while the look was still going.
  - Who the visitor follows shows no line while it looks, and nothing else that reads through `askOwn` does, so the Bag is the only one with this.
  - **Tried:** a test on stand-in relays by the test's clock (23 of theirs, half never answering, the bag on the 20th): `looking()` reports the count rising, always of 23, while the waves go, and null once it is found; and a test of the tab's words (looking, how far, the slowest), which fails on 0.90.0's code at its first line ("couldn't be looked for" while a look goes on). With the card: `bag-asks-nothing` 12 of 12, `menu-client bag` 10 of 10.
- **The mark's pictures, made once, and each site's page icon** (`scripts/make-mark.mjs`; `packages/sdk/assets/mark/`; `scripts/build-sites.mjs`; `sites/airlock/index.html`; `docs/controls-kit.md`). The owner, of the mark: "i think it would make for a nice app icon too".
  - **The kit's pictures of the mark** (names given 2026-11-24), in `packages/sdk/assets/mark/`: `mark.svg` (the doorway on its line), `mark-tile.svg` (in its glass tile), and the tile as `mark-tile-180.png` (a phone's home screen, Apple), `mark-tile-192.png` and `mark-tile-512.png` (Android), and `mark-tile-512-maskable.png` (full-bleed glass, the doorway well inside the circle a mask keeps). Made from `markSvg` by `scripts/make-mark.mjs`, through the heavy lock (it starts Chrome); `--accent` and `--out` make another place's set, so nobody draws their own copy.
  - **Each reference site's page has the mark as its icon,** in its own accent (read from its own code; the kit's where it gives none), made at build from the kit's own `markSvg`, and the kit's 180 tile for a phone's home screen. No web app manifest: how a page installs and opens on a phone is the owner's to say, and the 192, 512 and maskable pictures are kept for when he does.
  - **Tried:** `packages/sdk/test/mark-files.test.ts`: the kit's two SVGs are exactly what `markSvg` makes now (so a change to the mark fails until the pictures are made again), the four PNGs are the sizes asked for, and every built site's page links its icon and home-screen tile, with its `mark.svg` in its own accent. The gate builds the sites before its tests, so the last is checked on every gate.
  - **Not tried:** a phone keeping a page on its home screen; BitPortal, whose own icons are its to make from `make-mark.mjs --accent` (and whether its vendoring takes `packages/sdk/assets/` is its own choice).
- **The menu's button is the mark, with no words, everywhere** (SDK `ui/hud.ts`, `ui/mark.ts`, `console.ts`; `markSvg` in `nswp-sdk/ui`; the engine script; `trials/menu-rows.mjs`, `trials/arcade-bar.mjs`; `docs/owner-quest-checks.md`). The owner, 2026-11-24, with a picture of the quiet corner button: "can we use this menu icon everywhere? With no text? Still have the color changes of course. But i love how clean it is."
  - **The full form's pill** ("Menu", with its M) **is the quiet form's tile**: a rounded glass tile, a doorway lit in the world's accent standing on a short light line, no words. In its own place at the top right; tinted by the world's colours; its edge lit on hover and while the menu is up.
  - **Its name is still "Menu"**, read aloud, and **M still opens it**. With a mouse, a hint says both on hover ("Menu, M", or "Menu" where the world turned the key off; the owner: "Yes, hover hint"). None on touch or in a headset. The quiet tile has the same hint.
  - **In a headset the floating Menu button is the same mark**, painted on its canvas from the same numbers, with no words. The wrist has no button of its own and is unchanged. A check for the owner's Quest is on his page.
  - **One shape, from one place** (`ui/mark.ts`): the menu's styles, the headset's canvas and `markSvg()` all take the mark's numbers from there. `markSvg(o?)` gives it as an SVG, in the kit's colours or a place's own (`accent`, `ink`, `glass`, and `tile` for the doorway alone), taking nothing but a colour into the picture. The files made from it, and the sites' icons, are the next pull request.
  - **Tried:** five new checks in `trials/menu-rows.mjs` (the button shows the mark and no words; it is found by its name; on mouse hover the hint says "Menu, M"; it goes with the mouse; M still opens and closes the menu) and one in `trials/arcade-bar.mjs` (on a phone, no words and no hint after a tap); `markSvg` in `packages/sdk/test/mark.test.ts`. With the graphics card: `menu-rows` 175 of 175, `menu-client` 208 of 208, `arcade-bar` 14 of 14, `xr-console` 9 of 9, `hands-over-menu` 16 of 16 (the hands still drawn over the new button), `panel-pointer` 35 of 35.
  - **Not tried:** a real Quest (the owner's check 8); a phone by hand; BitPortal's shell, whose own menu draws its own button.

## 0.90.0

- **Every reader and sender of a visitor's own notes is on the relay book's rules, and a relay that never answers holds nothing up** (core `RELAY_PICK.graceMs`; SDK `relay-book.ts`: `askOwn`, `relaysOf`; `people.ts`, `saves.ts`, `scores.ts`, `achievements.ts`, `room-controls.ts`, `look-models.ts`, `messages.ts`; `docs/controls-kit.md`). The second of the two relay pull requests (#531 did the Bag), with the orchestrator's three points first. The owner: "Yes please do the fix so its more consistent across all worlds and all users."
  - **A look held up by one relay.** A person's relay list was asked of every usual relay and waited for all of them, up to six seconds: one that connected and never answered held every look of every person's note for six, with the note in hand at 0.3 s. Now the list is asked of the best of the usual relays (one known not to answer isn't chosen) and taken once one has given it and the rest have had a second (`RELAY_PICK.graceMs`), or once all have answered; six stays the most. Each step of a look is done the same way once something is found. **Measured** by the test's clock, the note and the list on a usual relay at 300 ms: with another usual relay never answering, 6050 ms on 0.89.0's code and under 1.5 s now; with the dead one among those asked, 6050 ms and about 1.3 s.
  - **A wrapped private message is never put back,** whoever asks: it goes only where its reader said. On 0.89.0's code it was put back on two relays in the test.
  - **Putting back reaches usual relays too,** up to six a look, theirs first: said now in `docs/controls-kit.md` beside the least count.
  - **Moved onto the relay book's rules:** who the visitor follows and their saves, looked for with `askOwn` (on all their relays, in waves where nothing is found, put back where missing, "none" only when enough answered); their own look (`ownLookNote`), looked for on their own relays too, where it asked only the usual ones and the address's hints; where their messages reach them (`messages.ts`), looked for as their own note on their own relays too, where it asked only the usual ones. Their posts in the room's feed get the first look only (a feed is opened often). Every sender of their own note (follows, saves, scores, achievements, the room's posts) finds their relays with `relaysOf`, by the same rules: no more 2.5 seconds with a miss kept ten minutes, six copies of which are gone.
  - **A newer note from a slower relay is still taken** (the condition on `graceMs`): every asking goes on to the end of its own wait after a step is done; where one answers with a newer note than was shown, the caller is told (`onNewer`), and the Bag and who they follow take it, keep it and draw it. Nothing is put back until every asking has ended, and then only the newest, so an older note is never put back over a newer. It keeps open what it did before: the sockets of relays that hadn't answered when a step was done, each to the end of its own wait.
  - **`RELAY_PICK.graceMs`, `relaysOf` and `onNewer` were given by the orchestrator.**
  - **Tried:** `packages/sdk/test/relays-own.test.ts`, three more tests (the two timings, the wrap), each failing on 0.89.0's code; `packages/sdk/test/relays-everyone.test.ts`, three tests (who they follow, on the 20th of 23 relays; a score sent to their own relays though their list comes at three seconds; their own look on their own relays), each failing on 0.89.0's code; and a newer bag on a slower relay (an older one on a usual relay at 300 ms, a newer on one of theirs at 2.5 s): shown at once with the older, then the newer when it comes, and only the newer put back. RESULTS
  - **Not moved:** the front room's listings (many sellers in one asking, not one person's note) and the boards of scores and achievements (a world's, by its address), which stay on `askWell`. `messages.ts` asks for the relay list twice (once for its read relays, once inside `askOwn`): at most three sockets more.
- **One heavy run at a time on this machine** (`scripts/heavy.sh`; `npm run gate` and `npm run trial` take it; `docs/fleet.md` rule 14). Several sessions share one laptop, and runs made at once slowed each other until browser tests timed out and everything ran again (2026-11-24). Each heavy run now takes one machine-wide lock (`$HOME/.cache/bitblocks-heavy.lock`, by `flock`) and waits its turn, at most an hour; a run started inside one that holds it goes straight on. Nothing a world or a visitor sees changes.
- **On a phone, a world that asks for quiet keeps its bar** (SDK `ui/hud.ts`, `ui/model.ts`; `docs/controls-kit.md`; `trials/arcade-bar.mjs`). The owner, 2026-11-24, of kit 0.89.0 on his phone: "On mobile I can't see the menu bar in the arcade." Decided in the kit, for every world that asks for quiet, as the orchestrator recommended.
  - **What was so:** the Arcade asks for the quiet form (one mark in a corner, nothing else), because "the keyboard is for playing". On a phone there is no keyboard to keep, and with no bar a visitor had nothing to press for what it carries; the menu even offered "Keep this tab on your bar" with no bar to keep it on.
  - **Now, where the visit started by touch** (the form a visit starts in, from how they arrived or the device's main pointer; it doesn't change during the visit, so the bar never comes and goes as a hand moves to a mouse), **quiet keeps the bar** as full has it: its keys, the sheet standing above it, what the menu covers counting it. The corner mark, the world's card and the top row stay as quiet has them. At a desk and in a headset nothing changes; `"hidden"` is unchanged.
  - **For a world with an interface of its own:** on a phone the bar takes the bottom edge it takes in full. What the menu says it covers (`cover()`, and `covers` to a client) counts it, so a world that reads that moves clear by itself. A world that wants nothing of the kit's on screen keeps `"hidden"`.
  - **"Keep this tab on your bar" is offered only where there is a bar.** It could not be hidden at all before: its own style overrode `hidden`, which is mended too, with Close kept at the right.
  - **Tried:** `trials/arcade-bar.mjs`, 13 checks, this checkout's Arcade as a phone with real taps and at a desk; **on 0.89.0's code 5 fail** (no bar, no key to press, nothing covered, no bar for the sheet to stand above, the pin row offered at a desk); mended, 13 of 13 with the graphics card and without it. And with it, `menu-rows` 170 of 170, `menu-client` 208 of 208, `xr-console` 9 of 9, `bag-asks-nothing` 12 of 12.
  - **Not tried:** a real phone; BitPortal's shell; a world of the reference worlds other than the Arcade (none other asks for quiet).
- **A browser telling twice that the pointer was let go no longer brings the menu up** (SDK `fps.ts`; `trials/panel-pointer.mjs`). **A fault in what is live.** Found by the orchestrator's runs of `trials/panel-pointer.mjs` on a quiet machine, 2026-11-24, failing three runs in four on main; a busy machine had hidden it.
  - **What happened**, recorded in the world's own page: the menu comes up and the world lets the pointer go, which takes the browser a moment; the menu is put away before that has finished; then the browser says "let go" twice. The first is the one the world asked for. Mouse-look read the second as the visitor's own Escape, and Escape is the menu: it brought up the menu the visitor had just put away, and their next press of the key put it away again. No press was lost; a menu came up that nobody asked for. The browser told of the pointer being given three times over in the same run.
  - **Now mouse-look acts only on a change from what was:** a "let go" while already let go, or a "given" while already held, is passed over. The browser's own letting go at the visitor's Escape is still the first change, and still brings the menu up.
  - **Tried:** a new check in `trials/panel-pointer.mjs` with no timing in it: with the menu down and the pointer already let go, the page tells again that it was let go, and no menu comes up. **On 0.89.0's code it fails every time** (two runs of two), with the slow round after it; mended, `panel-pointer` 35 of 35 in ten runs of ten, at a load of 1 to 3.
  - **Not tried:** a real Escape with the pointer held, which a scripted browser here doesn't let go of the pointer for; full screen; a headset; BitPortal's shell.
- **The menu is held one size again after the window changes size with it up** (SDK `ui/hud.ts`; `trials/menu-rows.mjs`). **A fault live since kit 0.88.0** (one size). Found 2026-11-24 from the orchestrator's run of `trials/menu-rows.mjs` without the graphics card, where at a phone's width the sheet grew 9 px with a long line said and stayed so.
  - **What a visitor met:** turning a phone, or resizing a window, with the menu up: the sheet went back to each tab's own height, so the strip of tabs moved from tab to tab again, and it grew with a long line said, the thing one size was for. Until something else in the menu changed.
  - **Why:** a change of the window's size lets go of the size held and asks for a drawing a moment later, once the window has stopped changing; but a drawing stops early where nothing in the view has changed, before it sets the one size, and the window's size is not in the view. So the sheet was left unheld.
  - **Now** the sheet is sized again directly once the window has stopped changing, not by a drawing, so the rows are not made anew for it.
  - **Tried:** two new checks in `trials/menu-rows.mjs`: after the window changed width with the menu up, the sheet is held one size again; and put away and brought up again at the new width, it is held at the same size. **On 0.89.0's code both fail** (the second only because the first left it unheld); mended, `menu-rows` 170 of 170 with the card, and without it 165 passed and 5 NOT JUDGED (the five known), nothing failed.
  - **Not tried:** a real phone turned, BitPortal's shell.
- **The trial's "drawn once" checks count only what a press owes** (`trials/menu-rows.mjs`; no kit code). Two failed in the orchestrator's runs of 2026-11-24 ("and drawn once", "the space bar: and drawn once"), with the card and without. Made to happen on demand with the caller recorded: the second drawing came 730 ms after the press, from the Gallery's music crossfading to its next song (its `onTurn` calls `changed()`), not from the press; nothing from 523 on had touched it. No press is lost by it: drawing is held while a press is being made, and this one came after. The checks now keep a timeline of drawings and of changes asked for by anything but the trial, and hold that a press gets one drawing, and at most one more for each change that came after it. A second drawing with nothing asking still fails.
- **The menu's trials say NOT JUDGED where a page was too slow for a check to mean anything** (`trials/menu-client.mjs`, `trials/menu-rows.mjs`; no kit code). Asked by the orchestrator, 2026-11-24, after runs without the graphics card on a busy machine failed checks that could not act: a press never made, an idle moment never come, a line read after its time. NOT JUDGED is a third thing a check can be, counted and printed by name with why; never a pass, and never a red line a reader has to explain away.
  - **The client's `show` visit, the six askings:** judged on the claim, that the menu stays down after every asking made inside the two seconds, however long the trial took to make them. Where they ran past the two seconds, the check after it ("after two seconds it is heard again") is NOT JUDGED, and the menu is set back for the steps after.
  - **`often`, the same description said again:** taken once the world has been silent for a second (NOT JUDGED where it never is), and drawings counted against the descriptions that differed from the one before them, whoever said them; a description of the world's own inside the twenty is a change, and drawn. Its presses, and those of `menu-rows` with the menu changing four and ten times a second, are judged on the presses made: each made is heard once; none made is NOT JUDGED.
  - **`menu-rows`, said lines:** judged only where the places were read while the lines are surely up (3.6 s after saying, from `SAY_STAYS.least`).
  - **`menu-rows`, one size measured ahead:** the page's own idle moments with room in them are counted; where none came while a check waited, the three measuring-ahead checks are NOT JUDGED.
  - **`menu-rows`, a tab asked for early:** the tab's coming timed by the page's own clock, since the two seconds are the page's (NOT JUDGED where it came past them); the visitor's choice judged only once their click was taken, and the step after it with it.
  - **Tried:** with the card, `menu-rows` 166 of 166 and `menu-client` 208 of 208. Without it at a load of about 15, `menu-rows`: in the first run, 5 NOT JUDGED (the three measuring-ahead checks: no idle moment came; the presses at both speeds: no press could be made in 80 tries, the rows drawn about 250 times) and 5 failed, three of a tab asked for early (mended here as above) and two of a bar moved while the menu is told something changed; in the second run, 161 passed and the same 5 NOT JUDGED, nothing failed. `menu-client show often` without the card 21 of 21.
  - **Not explained:** the bar's two failures in the first run without the card (the bar stayed where the mouse took hold of it, at 58, while the rows were not drawn again). It passed in the second run and with the card; it is a failure, said as one.
  - **And the music visit's own page** (from before, kept): **What that section is:** a whole world drawn by itself, to see that a world's own menu has the same music rows. Without a graphics card on a busy machine a press there can take longer than it is given, and was reported as failed.
  - **Now the page's own pace is measured and printed:** frames drawn in two seconds, and the time one answer takes. A step that is not so on a page drawing under two frames a second or taking over three seconds to answer is NOT JUDGED, with those numbers. So is a page that never comes up, or whose world is not ready in a minute. On a page faster than that, a step that is not so has FAILED, as before. Not judged is counted for each visit and listed by name at the end; it is never a pass, and it does not change the exit code.
  - **That page tried,** with its processor slowed (`--slow-own-page=N`): as it is, 119 frames in two seconds and 36 of 36; at 60 times slower, 7 frames in two seconds and still 36 of 36, since every step was made; at 130, "the two songs chosen were kept" not judged (6 frames in two seconds, 8.8 seconds to answer) and the two steps after it not tried; at 220, the world not ready in a minute; at 600, the page not up in a minute. Before this, the last of those stopped the visit with a plain failure.
  - **That page not tried** without the graphics card, where this first showed: the slowing is the scripted browser's own.
- **A visitor's own bag is looked for until it is found, and sent until three relays took it** (core `relay.ts`: `RELAY_PICK.listed`, `.wave`, `.waveMs`, `.lateMs`, `.took`, `.mend`, `.usual`, `.listWaitMs`, `closed`; SDK `relay-book.ts`: `askOwn`, `sendWell`; `bag.ts`). **A fault in kit 0.89.0, which is live.** The owner, 2026-11-24, of his phone: "I'm logged in but items in the bag are not listed." His bag note was on one of his 23 relays and on none of the usual four.
  - **What was so.** A person's relay list was read to eight relays; a look asked at most six of them and took one relay's "that is all" as "there is none", and with nobody answering at all the Bag still said "Your bag is empty". A note was sent once, to six, and counted sent if one took it; with three of their own working, no usual relay had it, so a world without their list never found it. Their list was waited for 2.5 seconds, and a miss was kept ten minutes.
  - **A look for the visitor's own note, on their own device (`askOwn` with `mine`):** their list is asked for while the usual relays are asked for the note, waited for up to six seconds and used as it comes; once known it is kept on the device and used at once next time. A list not found is never kept. Where nothing was found, the rest of their relays, up to 24, are asked four at a time, three seconds each, and each that ran out of time once more, for six. Their newest note is put back on up to six relays that answered without it, theirs first, each once a day, and their list on a usual relay that lacks it. Nothing new is signed.
  - **"Empty" only when it is so:** once every relay there was to ask was asked and at least half of them, never fewer than three, answered to the end. Otherwise "Your bag couldn't be looked for just now", and "Looking for your bag." while it is being looked for.
  - **Sent, for every sender of a person's own note (`sendWell`):** once three relays said they took it. Always to at least one usual relay too, however many of their own took it; never for a wrapped private message. The Bag says "Only 1 relay has it so far; it is sent again the next time your bag is looked at", keeps it marked and sends it again at every look until three have it.
  - **A relay that refuses for a sign-in or a payment takes no place:** CLOSED to a question, or OK false to a note, with "auth-required:" or "restricted:", or a monitor's finding (taken as closed to writing). Closed to reading and to writing are kept apart and forgotten after a week. A challenge to sign in followed by an answer to the end is an answer.
  - **Someone else's note gets the first look only:** no waves, nothing put back.
  - **Measured, on stand-in relays shaped as the owner's 23** (four never answering, two closed, the note on the 20th): found; 29 sockets to ask (the list's 4, a first look of 9, then 4 waves of 4), at most 7 open at once by how they are asked (the list's 4 beside the usual 3), not measured; about 16 seconds where the slowest relay in each step ran out of time; 9 put back (6 the bag, 3 the list).
  - **Tried:** `packages/sdk/test/relays-own.test.ts`, 12 tests on stand-in relays, every one failing on 0.89.0's code: nobody answering, the list at three seconds, the 20th of 23, a holder at four and a half seconds, "empty" only when so, one relay of six taking it, a usual relay always, put back, the list put back, closed to reading, a paid relay, someone else's note. Two more in `relay-book.test.ts` (closed kept apart; a challenge then an answer). Nothing reaches a real relay.
  - **Not yet:** the other readers and senders of a person's own note (follows, saves, scores, achievements, the room's notes, the front room, a person's look), in the next pull request. Not tried in a browser, on a phone, or in BitPortal's shell.
- **A world that says again what it said before has nothing drawn again** (SDK `ui/port-below.ts`; `trials/menu-rows.mjs`, `trials/menu-client.mjs`). Found by BitPortal, 2026-11-24: "the menu replaces its buttons whenever the world speaks, changed or not. A world speaking often could take a button from under a press."
  - **What was so.** Under a client every description a world said was drawn again, whether or not anything in it had changed: every row of the client's menu made anew. The kit's own world never says the same thing twice; another may, and several times a second.
  - **Now the same description said again changes nothing in the client.** A changed one is drawn once, and a new page in the frame saying the very same thing is a new world and is drawn. A description with a picture inside it (a row's or a card's, which the protocol allows) is always taken as changed, since a picture crossed between pages reads as `{}` as text and is never the same object twice: such a world is drawn again each time it speaks, as before. The kit's own world sends each picture alone, by id.
  - **And a press is still a press while the menu changes.** Twenty presses with a real mouse on a row, with the description changing four and then ten times a second: all twenty arrive. In the world's own menu and in the client's.
  - **Not now, and in the backlog with what it would cost:** rows that have not changed kept as they are when a description does change (`docs/backlog/menu-one-size-and-motion.md`). It waits for the menu's motion.
  - **Tried:** a test in `port-below.test.ts` (ten times the same: one drawing; a changed word: one more; back again: one more; a new page: drawn); `trials/menu-client.mjs`'s new visit `often`, under a stand-in client with the Gallery framed and a real mouse: twenty presses of twenty heard with the description changing four times a second (22 said, 22 drawings) and ten (44 said, 41 drawings), and the same description said twenty more times with the row the very one that was there; `trials/menu-rows.mjs`, twenty of twenty at four and at ten times a second in the world's own menu.
- **A tab whose id a client won't take is said, once, in the console** (SDK `ui/model.ts`; `docs/controls-kit.md`). Asked by the orchestrator, 2026-11-24, after my own trial's tab id of fourteen letters was left out of the client's menu and nothing said why.
  - A tab's id must be a lowercase word of letters, digits and hyphens, beginning with a letter, twelve at most, for a client to take it. A tab with any other id is in the world's own menu and in no client's, with its rows. **Now `addSection` says so in the console the first time it meets each such id**, with the rule.
  - Asked of the client's own reading (core's `cleanMenuWorld`), so the rule is written once. The kit's two questions on how a visitor moves, which are never described to a client, are never warned of; the list of them now lives in one place (`ui/model.ts`) and `menu-above.ts` takes it from there.
  - **Tried:** a test in `pins.test.ts`. The whole of the tests prints no such warning, so no tab of the kit's or of the reference worlds' has such an id.
- **A tab asked for a moment before the menu has it is gone to when it arrives** (core `MENU_SHOW_KEEP_MS`; SDK `ui/hud.ts`, `ui/port-below.ts`; NSWP-02; `vectors/menu-words.json`; `trials/menu-rows.mjs`, `trials/menu-client.mjs`). Found by `trials/menu-client.mjs`, whose `file` visit raced it; the mend decided by the orchestrator, 2026-11-24.
  - **What was so.** A world may ask for its menu on a tab of its own a moment before whoever draws the menu has heard of that tab: under a client, the asking (`show`) and the world's description of the tab are two words, and the description is said no oftener than eight times a second. The asking was forgotten. The menu came up on another tab and stayed there when the tab arrived a moment later.
  - **Now the asking is kept for two seconds.** The menu comes up at once, where it last was; when the tab arrives within two seconds of the asking the menu goes to it, once. **Not if the visitor has chosen a tab meanwhile, and not if they have put the menu away:** either lets the asking go. A tab that arrives later than that moves nothing.
  - **Why two seconds.** A world says a changed description within an eighth of a second of the change, and a slow device takes a few times that, so two seconds has room to spare. It is short enough that a tab turning up later doesn't move a visitor who has settled on another. The length is one number in core, `MENU_SHOW_KEEP_MS`, and is in the vectors' `waits`. The name was given by the orchestrator, 2026-11-24.
  - **The same for a world drawing its own menu:** `setOpen(true, "<tab>")` naming a tab not yet added. One thing differs from before there: such a menu used to come up on its first tab, and now comes up where it last was, which is what NSWP-02 already said of a client.
  - **A client's rules for `show` are unchanged:** with the menu up, only in answer to a press; with it down, the visitor's closing wins. The client now hands the tab's id on as asked, and the menu decides whether it has it.
  - **Tried:** `trials/menu-rows.mjs`, six new checks on a world's own menu (comes up at once where it was; goes to the tab arriving a third of a second later; one arriving after 2.6 seconds moves nothing; a tab chosen meanwhile stands; put away meanwhile it stays away; brought up again it is where they left it); `trials/menu-client.mjs`, two new checks in the `show` visit, under a stand-in client with the Gallery framed: the world asks for a tab of its own and adds it most of a second later (0.8 s).
  - **Not tried:** BitPortal's shell; a headset, whose menu has no asking for a tab by name; a phone.

- **The repo's tests are the repo's own** (`vitest.config.mjs`; `scripts/check-test-files.mjs`, run by `npm test`). Asked by the orchestrator, 2026-11-24.
  - **What was so.** There was no config, so `vitest` took every test file under the folder it ran in. In the main folder that meant each agent's worktree under `.claude/worktrees/` too, with its own copy of every test at whatever state its branch was in: 252 files where the repo has 126. On 2026-11-24 one of mine, in a worktree mid-rebase, failed the release's test step and stopped the first deploy of 0.89.0. Nothing was deployed by it.
  - **Now `vitest` collects only `packages/*/test/**/*.test.ts`,** and never anything under `.claude/`, wherever it is run from.
  - **And `npm test` checks that first.** A worktree has nothing under it to collect, so a check that only looked would always pass there. The check puts a passing test file under `.claude/` and one in a folder outside the packages, asks `vitest` which files it would run, and takes them away again. It fails if either is taken, if anything else outside the packages' test folders is, or if a test file git has there is not taken. A test being written and not yet in git is said, not failed. It takes under a second.
  - **Tried:** with the config, the check passes: 126 files. With the config taken away it fails and names both planted files. Read only, against the main folder with one worktree under it: `vitest list` takes 252 files without this config and 126 with it, none outside the packages.
- **A client's switch for how a visitor moves at a desk keeps the choice under a name the client gives** (SDK `visitor-switches.ts`: `deskMovingSwitch`, `askDeskMoving`, each taking `keep`). Found by BitPortal behind its switch, 2026-11-24: mouse-look turned on in its shell's own menu never reached the world. Its room keeps the choice as `bitportal:fps`, which is where its one reader of settings reads it; the kit's two functions kept it under the kit's own name and took none.
  - **Now both take `keep`,** the option `createFps` already takes for a world: the name the choice is kept under, for this site. A client gives its room's name, and the room and the client's menu hold one choice. Left out, the kit's own name, as before.
  - **One choice for the page.** Whoever shows the switch and whoever asks the question give the same name. A name given later than another is the one the page then keeps to, and the choice is read again from it.
  - **Tried:** four tests. With a name given, the switch and the question keep the choice under it and never under the kit's; said from elsewhere, it is kept under the same name; whether they have chosen is read from the name given; with none given, nothing has changed. **Not tried:** BitPortal's shell passing its name.

## 0.89.0

- **A pointer the browser gives late is let go, where the panel or the menu has come up meanwhile** (SDK `fps.ts`; `trials/panel-pointer.mjs`). **A fault in kit 0.88.0, which is live, and in its panel mend.** Found 2026-11-24 by `trials/panel-pointer.mjs` on a loaded machine, in one run of five.
  - **What happened.** A browser takes a moment to give a page the pointer. Under a client that has the menu, the menu's going makes the world ask for the pointer. Where the client's panel was said up before the browser had given it (30 ms after, in the trial), there was nothing yet to let go as the panel came; the browser then gave the pointer, and the world held it under the panel. The view turned with the mouse. It did not walk: the keys were held off. The way out was Escape, which is the owner's fault of 0.87.0 back again on a slow moment.
  - **Mine.** The mend in 0.88.0 let the pointer go as the panel came up and took none while it was up, and never looked at one already asked for and not yet given. Its trial passed because the browser was quick.
  - **Now a pointer given while the client's panel is up, or the menu is, is let go at once,** in the one place the world hears it has the pointer. And with the panel up the mouse turns nothing, whoever has the pointer.
  - **The same with a world's own menu and no panel:** the menu put away, which asks for the pointer, and brought up again before the browser gave it, left the world holding the pointer under its own menu. Mended by the same line.
  - **Tried** in `trials/panel-pointer.mjs`, now 34 checks. Six are new: a third round under a client that has the menu, and one with the world's own menu, in each of which every asking for the pointer is held back 150 ms on purpose, with a check that the pointer was in truth given after the panel (or the menu) was up. On main's kit three fail every time, and five in the run where the unforced race showed too; with the mend, on main's tree as it now is, 34 of 34 in 20 of 21 runs at a machine load of about 21. The one other failed the two checks of the world's own menu round together; what it saw was not kept, and later runs print it.
  - **Not tried:** a browser other than Chrome; BitLogin's real panel in BitPortal's shell; full screen, which a scripted browser here has none of; a world made with another engine, where the engine holds the pointer and this code is not in play.
- **Measuring the menu's tabs ahead keeps off the world's frames, and stale sizes are measured ahead too** (SDK `ui/hud.ts`; `trials/menu-rows.mjs`). Asked by the orchestrator of the cut that went out in 0.88.0, where the tabs are measured in the page's idle moments so that one size costs nothing as the menu comes up. This is what that cut still owed.
  - **Never at the cost of the world's own frames,** which the same page draws where a world draws its own menu: one tab in a moment, and only in a moment the browser says is idle with room left in it, never forced by a time limit (0.88.0 forced it after two seconds); not while the visitor is doing something (the pointer held by the world, a key or a button down, or within half a second of a key, a press, the wheel or a drag); not while the menu is hidden, as in a headset session. A page that is never idle measures at the press, as before one size was cut.
  - **Whatever makes the kept sizes stale is measured again the same way,** ahead and not at the press: a world's tab arriving or changing and the size of text (already so), and now the window changing width with the menu down, which in 0.88.0 was left to the press.
  - **What it costs the world's frames,** the Gallery with the processor slowed six times from the start, ten seconds from when the world is ready, three loads: all 14 tabs are measured within 1.6 seconds, and the longest frame any of that fell in or beside was 16.8 ms, an ordinary frame. Frames over 33 ms: three or four in ten seconds with this, and four with nothing measured ahead at all; every one of them in the first 0.9 seconds, which is the world's own starting. A frame at the middle, and 99 in a hundred, are 16.7 and 16.8 ms either way. The menu then comes up in 25 ms, against 65 with nothing measured ahead.
  - **Tried** in `trials/menu-rows.mjs` (119 checks, 113 before), six new: a tab added with the menu down is measured ahead with nothing pressed; the menu then comes up with no tab left to measure at the press; the same after the window changes width by enough to change the sheet's; nothing is measured while a key is held, though the sizes kept are stale, and it is once the key is up. `trials/menu-client.mjs` 199 of 199, `trials/xr-console.mjs` 9 of 9, `trials/panel-pointer.mjs` 28 of 28.
  - **Two of the new checks failed first, and both were the checks:** the widths I first chose give the sheet the same width, so nothing was stale; and one looked for the measuring sooner after the key came up than the rule itself allows.
  - **The times, once more:** on a machine at a load of 12 to 25 the three menus were timed in turn, slowed six times, five loads each. The first coming up at the middle: 66 and 71 ms before one size; 95 and 202 as first merged; 74 and 62 with the tabs measured ahead. On a quiet machine (a load of 1) it was 20 ms with them measured ahead. The numbers move with the machine; what holds is that measured ahead it is where it was before one size, and not measured ahead it is not.
  - **The trial no longer throws when a row has no place to press.** A row being made anew has no place for an instant, and drawn without a graphics card at a machine load of 25 that lasted long enough for `menu-rows` to stop with a thrown error (the orchestrator's run of this, 2026-11-24). The press is now asked for again for five seconds; if the row never has a place, the step that wanted it is printed as NOT JUDGED by its name, the rest go on, and the count is said at the end. Shown by a run in which the row never has one: five steps not judged, 110 checks passed, no error.
  - **Not tried:** a real phone, or any device that is never idle.

- **The menu's sheet no longer lies over the row at the top** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`). **In what is live (0.88.0),** brought by one size. The owner, 2026-11-24, with a picture of a wide, short window: "can we make sure the menu on flat screens dont cover the items at the top? Like the full screen or login badge or the world info or menu button."
  - **What happened:** the sheet was allowed a share of the window's height from a fixed place above the bar. Before one size a short tab left the top row alone; with every tab as tall as the largest, on a short window the sheet reached up over the world's card, "Full screen" and the Menu button on every tab.
  - **Now the sheet is no taller than the room under those things.** Its top stops ten pixels below the lowest of the ones it would lie over: the world's card, the Menu button, "Full screen", the mark for who you are signed in as, the quiet mark. That mark's place is kept clear whether or not it is showing: it shows for a moment, and a sheet that left it no room would lie over it then or move as it came. Measured from where they are, not from a share of the window, so a card that grows with a long name moves the limit with it. A thing clear to one side of the sheet doesn't limit it. Its own rule for how tall it may be still holds where that is less.
  - **One size holds:** the sheet is the size of its largest tab or as tall as that room allows, whichever is less, and a tab longer than that scrolls inside it. The strip of tabs is in the same place on every tab.
  - **Where the window is too short for both** (a phone on its side): the sheet gives way first, down to 240 pixels, which is its tabs, a row or two, the strip of said lines and its foot. Under that the top row gives way: what the sheet would lie over is put out of sight while the sheet is up, and comes back as it goes. The Menu button is among what goes out of sight where the sheet reaches it. The sheet's own Close and the menu's key still put the menu away, and the trial presses both. Nothing that can be pressed is ever under something else.
  - **The same in a world's own menu and in a client's:** it is the one menu.
  - **Tried** in `trials/menu-rows.mjs` (37 new checks, 150 in all), at seven sizes of window, every tab gone to at each: 1333 by 729, 1100 by 700, 1300 by 600, 1000 by 560, 1600 by 480, 760 by 390 and 390 by 760. On the menu as it is in 0.88.0, six fail, at four of the seven: the sheet's top at 33 with "Full screen" reaching to 44; at 13.6 with the world's card reaching to 64.8 and the Menu button to 52, the button still on top and pressable through the sheet; and at 760 by 390 the sheet's top fifteen pixels off the top of the window. With this, none: at 1000 by 560 the sheet's top is at 74.8, ten below the card; at 760 by 390 the sheet is 248 tall, from ten below the top, and the card and "Full screen" are out of sight while it is up.
  - **Not tried:** BitPortal's room, whose picture it was; a real phone on its side; a long world name that wraps the card.

- **A thing's model is no longer fetched before its bag is looked in** (SDK `ui/hud.ts`; the engine script; `trials/bag-asks-nothing.mjs`). **A fault in kit 0.88.0, which is live.** Found by BitPortal reading the kit, 2026-11-24.
  - **What happened.** Since 0.88.0 the menu's sheet is one size on every tab, found by laying every tab out in a box nobody sees, and that is done ahead, with the menu down. A card laid out only to be measured left its picture alone; **a tile did not: it asked for its picture whoever laid it out.** A Bag tile's picture is the making of the thing's model, which is fetched from its maker's host. So a signed-in visitor's things were fetched a moment after they arrived in any world, the menu never opened: a cost on every arrival, and a maker's host told of a visit nobody made to its thing. A thing's model is fetched on looking in a bag (protocol/17-items.md).
  - **Mine.** I saw that call when I wrote the measuring, guarded the card's picture and judged the tile's to be cost with no side effect. No check counted requests.
  - **Now nothing laid out only to be measured asks for anything, draws anything, or keeps anything.** One switch, set in the one place a tab is measured: a tile asks for no picture; a card is not painted, has no face copied and no picture fetched; a row that is typed into and a bar that is moved along are their shapes and not their own boxes, so no row's own element is taken from where it is and no watching of a bar is begun. Each is its own shape with nothing in it, which is all a measure needs: the sheet's size is as it was.
  - **Tried** in `trials/bag-asks-nothing.mjs` (12 checks): the Gallery opened by itself, a made-up visitor whose bag holds one real thing, this script as the relay, a file host that counts, a real key and real presses. On 0.88.0 four fail: the thing's model is asked of its host on arriving with the menu down (one request, its `.glb`), and a tile's picture is asked for with no tab of its own up. On the menu as it was in 0.87.0, and with this, all twelve: nothing is asked of the thing's host on arriving in ten seconds, nor with the menu up on other tabs; on the Bag tab its file is asked for, once, and it is drawn on its tile; a counting tile and a counting card of the world's own are asked for nothing until their tab is up, and are then.
  - **Not tried:** BitPortal's shell, whose own trial found it; a bag of many things (one thing gave one request; a page of a bag would have given one for each); a headset.

## 0.88.0

- **The menu's tabs are measured ahead, so one size costs nothing as the menu comes up** (SDK `ui/hud.ts`). Asked by the orchestrator, who wanted what one size costs timed before a kit version carried it.
  - **What it cost as first built:** the thirteen tabs that aren't up were each laid out once, at the moment the menu first came up. Timed in the page's own clock on the Gallery's 14 tabs, the middle of three loads: with a graphics card 18 ms at a desk's width and 11 at a phone's, against 13 and 5 before one size. With the processor slowed six times, 80 ms and 79 (150 at the worst), against 23 and 23. A change of tab and coming up again were within a few ms of before.
  - **Now they are measured while the menu is down,** in the page's idle moments, a tab at a time, at the width the sheet will have. By the time a visitor first brings the menu up their sizes are kept. A tab not yet measured then, or one that changed in the moment between, is measured as the menu comes up, as before. Not "after the first paint": that would bring the menu up at one size and move the strip a frame later.
  - **With it,** the same timing: with a graphics card 12 ms and 6; slowed six times 20 ms and 23 (25 at the worst); drawn without a graphics card 6 and 9. Which is what the menu cost before it was one size.
  - **Tried:** `trials/menu-rows.mjs` 113 of 113, with the strip still in the same place to the pixel on every tab at both widths; `trials/xr-console.mjs` 9 of 9; `trials/menu-client.mjs` 199 of 199 in three runs of four. **The fourth failed seven checks in its `file` visit,** and the cause is the trial's: it brought the menu up on the world's Panels tab before the client had heard the world describe it, and a menu asked for a tab it doesn't have yet falls back to its first tab and stays there, as the kit is today. The trial now waits for the tab. Whether measuring ahead made that more likely I can't show. **Not tried:** a real phone. The slowing is the scripted browser's own, and was put on after the page had been still for six seconds, so the measuring ahead itself ran at the machine's own speed; on a slow device it takes longer, in moments nothing else wants.
- **A world no longer holds the pointer and the keys under its client's sign-in panel** (SDK `fps.ts`, `engine-menu.ts`; the engine script; NSWP-02; `trials/panel-pointer.mjs`). **A fault in what is live (0.87.0).** The owner, 2026-11-24: "im noticing the bitlogin panels force me to hit escape again to use. The game just playes behind them when im trying to use the menus. But when i hit escape the game exits full screen."
  - **What happened,** found on demand by BitPortal in its real shell with BitLogin's real panel, moving the intense way: the world lets the pointer go for its menu; a row asks for the panel; the client draws it and says so; the world's menu steps aside for it; and closing the menu asked for the pointer again, a moment after the visitor's own press, so the browser gave it. The panel came up over a world that held the pointer and took the keys. The only way out was Escape, which in full screen ends full screen.
  - **Now, while the client says its panel is up, mouse-look takes no pointer, no key and no movement of the mouse.** As the panel comes up the pointer is let go and any key held is let go with it, which also covers a panel that comes up with the menu down and the pointer held. When it goes there is nothing new: a menu that stepped aside comes back, and otherwise the next press on the view takes the pointer, as after the menu. No new word: the client already says `{ nswp: "sign-in", open }`, and the kit already kept it (`clientPanelOpen`), with nobody reading it.
  - **A world made with another engine,** where the engine holds the pointer: the engine script now tells it the menu is "open" while either the menu or the panel is up, and "closed" only when neither is. So the menu stepping aside for the panel no longer tells the engine to carry on. Nothing in the add-on changes, and `VERSION` stays 19.
  - **Tried** in `trials/panel-pointer.mjs` (28 checks), a stand-in client over the Gallery, a real mouse and real keys, BitPortal's five steps. On the kit as it was, ten fail of the twenty-five it reaches: with the panel up the world holds the pointer; with W held and the mouse moved the visitor walks and turns (from 3.3 m to 1.6 m along the hall in under a second); a press beside the panel is the world's; and held long enough, W walks them out through a door under the panel, which took the trial's page with it. With this, all 28: none of that; the panel away, one press on the view and the pointer is the world's again; the panel coming up with the menu down and W held, the pointer is let go and the visitor stands still.
  - **Under a client that has the menu, in both orders** (found by BitPortal's second look): the client's own row brings the panel up, so the world is told that the menu has gone and that the panel is up, and the two may come in either order. Where "the menu has gone" comes first the world has taken the pointer back by the time it hears of the panel, and lets go then. The trial says the two words in each order, 30 ms apart: on the kit as it was the world holds the pointer and the visitor walks, both ways; with this, neither.
  - **Not tried:** full screen, which a scripted browser here has none of (nothing in the trial pressed Escape, which is what ended it); BitLogin's real panel in the real shell, which is BitPortal's to run again on this; a world made in Godot, where no scripted browser holds the pointer the way a visitor's does. That a press at the panel reaches the panel can't fail in a scripted browser, whose mouse goes to a place on the screen whoever holds the pointer.
- **The menu is one size on every tab** (SDK `ui/hud.ts`; `trials/menu-rows.mjs`, `trials/xr-console.mjs`). The owner, 2026-11-24: "The menus size should be the same across all tabs. So the tabs always stay at eye level or where ever they are at in the largest view currently." The first of three asks in `docs/backlog/menu-one-size-and-motion.md`; the other two are motion, and come later.
  - **What was so:** the sheet was as tall as the tab that was up, so going from a long tab to a short one moved the strip of tabs and everything else.
  - **Now the sheet is the height it has on its largest tab, on every tab.** The largest is found, not guessed: every tab the visitor has, a world's own among them, is laid out at the sheet's own width and measured, in a box nobody sees, with nothing painted or fetched for it, and again only when what it holds changes. Never taller than the screen allows: a tab longer than that scrolls inside the sheet, as before.
  - **A short tab is not stretched.** The room left over is above the strip of said lines and the foot. The spacing of the rows is as it was.
  - **While the menu is up the sheet only grows.** A tab a world adds while it is up, larger than any before, makes it grow once. Longer words said for a moment take their room from inside the sheet, which is held its size. A window that changes size lets the size go and finds it again.
  - **The same in a world's own menu and in a client's:** it is the one menu. In a headset the console was already one picture of one size, and a check now holds it there.
  - **Tried** in `trials/menu-rows.mjs` (113 checks, 101 before these): at a desk's width and at a phone's, on every one of the Gallery's 14 tabs the sheet, its strip of tabs and its foot are in the same place, to the pixel (780 by 435; 370 by 532, which is all a phone's sheet may be); a tab of forty rows added while the menu is up makes the sheet all it is let be, at once, and scrolls inside it; every tab is then that size; a short tab's rows are not stretched. `trials/menu-client.mjs`, all eight visits, 199 of 199 with it. `trials/xr-console.mjs`: 14 sections, one picture size, one panel.
  - **Two things its first run found, mended before the gate:** a tab with no rows still has its list's own edges, which were counted as nothing, so the sheet grew by them on such a tab; and nothing re-sized the sheet when the window changed size with the menu up.
  - **What it costs:** each tab that isn't up is laid out once to be measured when the menu first comes up, and again only when what it holds changes. Not timed.
  - **Not tried:** BitPortal's own menu, which has other tabs; a real phone; a headset.
- **A world can ask its client for the menu on a tab** (core `menu.ts`: `show`; SDK `menu-above.ts`, `menu-keeper.ts`, `ui/port-below.ts`; the engine script; NSWP-02; `vectors/menu-words.json`). A row that opened a world's own menu on a tab ("Change how you look", on Your look) could only bring its client's menu up on whatever tab it was last on.
  - **The word,** from a world to its client: `{ nswp: "menu", show: "<tab id>" }`. The menu comes up on that tab, or goes to it if it is up. A tab the client doesn't have, or a `show` that is no id, brings it up where it last was. It carries the id and nothing else. The version of the words stays 1; a client that doesn't know the word does nothing.
  - **It is not the visitor's summons, and never puts the menu away.** The summons is the visitor's own key and toggles; read as one, the asking would close a menu at a row pressed inside it.
  - **A world says it by what it already does:** `controls.signal("show:<tab>")`, or the kept menu's `setOpen(true, "<tab>")`. Where the world draws its own menu these do what they did. No new name in the kit.
  - **A world can't hold the menu up with it, or move a visitor about in it.** With the menu up it is honoured only in answer to a press of that world's own row in the client's menu, within a second and once for each press. With the menu down, nothing a world says brings it back for two seconds after the visitor puts it away; where they put away a menu `show` had brought up, pressing nothing in it, that doubles each time in a row, to a minute.
  - **Tried:** 13 tests of both ends, 11 vectors. In `trials/menu-client.mjs`, the new visit `show` (11 checks), with the stand-in client over the Gallery: asked for from the world with the menu down, the client's menu comes up on Sound; with the visitor on Room and nothing pressed, five askings move nothing; at a real mouse press on a row of the world's own in the client's menu, the menu goes to Sound and stays up; asking again, and for a tab nobody has, never puts it away; put away by the visitor, six askings in the next second and a half don't bring it back, and one after two seconds does; a tab nobody has brings it up where it last was. In the tests, a world asking ten times a second for five minutes, each one put away at once, brings the menu up nine times.
  - **Not tried:** BitPortal, whose row "Change how you look" this is for; a real phone.
- **A world is told what of its view its client's menu covers** (core `menu.ts`: `covers`, `MenuCovers`, `MENU_LIMITS.covers`; SDK `ui/port-below.ts`, `menu-above.ts`, `menu-keeper.ts`, `ui/hud.ts`; the engine script; NSWP-02; `vectors/menu-words.json`). Step 3 of the client's menu, a piece of it. Asked from BitPortal's own room, which kept its view clear of its own bar and can't of its client's.
  - **The word,** from a client to the world in its frame: `{ nswp: "menu", covers: { top, bottom, left, right, sheet? } }`. Each edge is how far the menu reaches in from that edge of the world's view, for what is always there (the bar, the marks); all four always, 0 where nothing is covered. `sheet` is the sheet's box while it is up. Whole CSS pixels of the world's own page, 0 to 8192. The version of the words stays 1: an older world ignores it.
  - **A world asks the two calls its own menu has, whoever draws:** `cover()` and `bounds()` on the kept menu (`keepMenu`). From the world's own menu where the world draws it; from the client's word where the client does. `cover()` now answers all four edges (`left` and `right` are 0 for a world's own menu; a world that reads only top and bottom is as it was). Nothing is covered in a headset session.
  - **The sheet is a box and never an edge,** so a view moved clear of the edges stays still as the sheet comes and goes.
  - **A client has nothing to say or call.** The kit's end of the port in the client's page works the word out from the menu it was handed (`below.attach(menu)`), where its sheet is, and where the frame is in the page; a frame shown scaled is measured as the world measures itself.
  - **Said only when it changes:** with the client's answer that it has the menu, then when a number changes, no oftener than eight times a second. A sheet on its way up or down is said once, where it comes to rest.
  - **Tried:** 23 tests of both ends; 17 vectors for the word (each shape, each number out of range, an edge left out, a world's word with it in). In `trials/menu-client.mjs`, the new visit `covers` (17 checks), with the stand-in client over the Gallery at a desk's width and a phone's: what the world says is covered is where the client's marks and bar in fact are over the frame, to the pixel (65 and 113 at a desk's width, 61 and 100 at a phone's); with the sheet up the world is told its box, and the edges don't move; a caption put just above what the world is told is clear of the bar as measured; with the sheet down it is told so; nothing crosses in three seconds of nothing changing; the world was told five times in the whole visit.
  - **Found by that visit and mended before this was handed over:** the client's marks grow by a line as the world's name arrives, and the world wasn't told (it said 54 where 65 was covered).
  - **Not built:** the hand-over to a world made with another engine (its names are asked); a client that draws a menu of its own, not the kit's, has no way to say the word yet. **No reference world reads it yet:** none kept its view clear of its own menu.
  - **Not tried:** BitPortal, a real phone, a frame shown scaled in a real page (a test only).
- **`nswp-sdk/three` hands on what makes an item's picture: `createItemPreviews`** (SDK `three.ts`; with its types `ItemPreviews` and `ItemPreviewsOptions`). Asked by the orchestrator for BitPortal, 2026-11-24: its shell draws the Bag's things in a small page of its own, and with the kit's own code a thing looks the same there as in a world's Bag. Until now no entry handed it on: `nswp-sdk/three` had `addBagControls` and `createItems`, and `nswp-sdk/bag` only the type.
  - **Nothing about what it does is changed.** The names are the ones in the source. It stays out of `nswp-sdk/bag`, which names no renderer.
  - **Tried:** a test that the entry hands it on, that it is the function the Bag's own pictures are made with, and that the Bag's entry still hands on only the type. **Not tried:** BitPortal's page using it.
- **In a headset, the visitor's own hands are drawn last: the menu is never over them** (SDK `input.ts`, `console.ts`; the Godot add-on's `nswp_visitor.gd`; `trials/hands-over-menu.mjs`). The owner, 2026-11-24: "we need to make sure that the menu is not drawn above the hands in VR", then "ok lets draw the hands last".
  - **What was wrong, and is live in 0.87.0:** the console and the Menu button are drawn over the room whatever is nearer, so that a wall can't hide them. A hand was drawn first and the console over it. A visitor reaching for a row lost sight of the hand they were reaching with.
  - **Now what is drawn of a hand is drawn after the menu, and over it,** wherever the hand is held: nearer than the console, reached past it, over the wrist's console, over the Menu button. The menu is still drawn over the room. A wall still hides a hand put through it: a hand keeps its place in depth, and the menu has none.
  - **One way in for anything drawn of a hand** (`drawnLast`, input.ts; not a public name): the kit's controller and a tracked hand's joints today, and a better model or a world's own when there is one.
  - **A thing held in the hand is drawn as before,** and so is still under the menu: with the menu up, a held thing in front of it is hidden where the hand that holds it is not. Not changed here; it is the owner's to look at in the Quest.
  - **The Godot add-on has the same fault and the same mend:** its hands' paint is put in the pass its console is drawn in, after it. **Not tried:** no scripted browser can be in a headset in a Godot world. The export builds.
  - **Tried** in `trials/hands-over-menu.mjs` (16 checks), in a made-up headset, in the Gallery: each hand, as a controller and as a tracked hand, held at nine places across the console at 0.3 m, 0.5 m and 0.7 m from the eyes, and once reached 0.2 m past it; over the wrist's console; over the Menu button with the console closed. The view is taken with the menu and with it taken out, and one pixel of a hand that is not a hand's with the menu in fails the place. None is. On the drawing as it was, every one of those fails: at the first place 7,989 of a controller's 37,183 pixels are under the console. Each run also turns one hand back to the old way and expects to find it covered (7,560 of 9,975 pixels), so a run that passes has shown it can see the fault.
  - **Where a press will land is still seen:** the row a hand points at is lit on the console, and at every place some of what is lit shows past the hands. The least is 24 parts in a hundred, with a controller held 0.3 m from the eyes in the middle of the view; with a tracked hand, 62.
  - **A test in the gate** holds the order itself: hands after the menu, and before what darkens the whole view.
  - **Not tried:** any headset. The made-up one has one eye and no lenses, and its hands are put where the script says.
- **A page for a real device to try, served by the local service and never deployed** (`scripts/trial-pages.mjs`, `scripts/serve-local.mjs`, `trials/pages/`, `packages/core/test/trial-pages.test.ts`). No kit code.
  - **`/trial-pages/`, under the Gallery's local copy only.** The local service answers a page in `trials/pages/<name>/` at `/trial-pages/<name>/` of the Gallery's local copy, with the Gallery's own headers, so it runs under the rules a world's page runs under. Every other site's local copy answers as it always did. Nothing outside `trials/pages/` is named however the path is written, a folder is never listed, and the service prints each page's address as it starts.
  - **Never in a build.** A page is read from `trials/pages/` as it is asked for. A test the gate runs fails if any site's build carries a trial's page, if what builds or deploys names the trials, or if a page has a script written into it.
  - **The first page, `quest-picture/`:** whether a browser can turn a page's own elements into a picture a headset's scene could show, for the owner's Quest (`docs/plans/headset-menu.md`, "The five minutes on the Quest"). It says "Yes." or "No." with the step that failed, and how long it took.
  - **Tried** on a copy of the service on another port, in Chrome: the page says "Yes." (32 ms the first time, 1 ms after) under the Gallery's own content rules, asking for nothing but itself and its one script; the Grove, the Library and the Foundry answer 404 at the same path; two ways of writing a path up and out of the folder answer 404. The test fails with a `trial-pages` folder put into the Grove's build, and with the page's script put into the Library's.
  - **Not tried:** the Quest. That is what the page is for.
- **A space bar held down no longer holds the menu still** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`). Found by the space bar's check, which the entry below had built and not tried.
  - **What was wrong:** a key that is held down is told to the page again and again, and each telling began the press anew. So with a row holding the keys and the space bar held, the menu was never drawn again until the bar came up, however long that was. "It is never held still for long" (below) was untrue for a held key.
  - **Now only the bar's going down begins a press.** Held for longer than a press is (1.2 seconds), it is not waited for, as a mouse button is not. One line.
  - **A press with the space bar is otherwise as the entry below says, and is now tried** (101 checks, 92 before), with a real keyboard: a row is given the keys, the bar goes down, the menu is told something changed, and the bar comes up. The press is heard, and once, whether another row's words changed or its own; what changed is not drawn while the bar is down, is drawn as soon as it is up, and once; a bar put down once and never let up is not waited for; nor is one held as a keyboard holds a key, which is the check that failed before this (the menu still not drawn again after nine seconds and 186 tellings; 1.4 seconds now, after 29). Both are timed by the page's own clock from when it hears the bar go down, since a page drawn slowly hears a key late. With the menu not listening for the space bar at all, six of the nine new checks fail.
  - **Not tried:** a real keyboard under a real hand. The held key is this script's keyboard putting down a key that is already down, which the browser tells the page as a held key's repeat.
- **A press in the menu is no longer lost when the menu is drawn again while it is being made** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`). A fault as old as the menu, found from a press that came to nothing in a trial. A press is the pointer going down on a thing and coming up on the same thing. Drawing the menu again makes every row, tab and key anew, so a drawing between the two took the thing from under the pointer, and the browser delivered no press at all: nothing happened, and nothing said so.
  - **When it happened:** whenever anything the menu shows changed during a press. A recording's counter, a picture arriving in the Bag, a world saying what it is to its client, a row's words changing. A person's press lasts long enough for that; a scripted one hardly ever, which is why no trial met it until a page was drawing slowly.
  - **Now the menu is not drawn again while something in it is being pressed,** and is drawn as soon as the press is over, once, with whatever changed meanwhile. The same for a key pressed with the space bar.
  - **It is never held still for long.** A press is over when the pointer comes up anywhere, is cancelled (a finger that began to scroll), or the page loses the keys or goes out of sight. A thing held for longer than a press is (1.2 seconds) is not waited for at all: a finger resting, a pointer that left the page with its button down.
  - **A bar being moved along is waited for too, for up to eight seconds.** Drawn again under the pointer, a bar (a song's place) was let go of by the browser and stayed where it had got to. Its own movement was never the menu's drawing, so nothing of it is held up.
  - **Tried** in `trials/menu-rows.mjs` (92 checks, 79 before), with a real mouse: the mouse goes down on a row, the menu is told something changed, and the mouse comes up. The press is heard, whether another row's words changed or its own; what changed is not drawn during the press, is drawn as soon as it is over, and once; held down for good, the menu is drawn again after 1.4 to 1.5 seconds; it is let go at once at a cancelled press and at the page losing the keys; a bar moved along while the menu is told something changed goes where it is put, and what changed is drawn when it is let go. On the menu as it was, both presses are lost, the change is drawn under the press, and the bar is let go of.
  - **The rows trial now draws with the graphics card,** as the client's-menu trial does, says what in fact drew it, and takes `--software` to draw without. Its checks of places wait two frames after everything has ended, and for the Room tab's late row: drawn faster, it was reading the sheet before the tab strip had settled and before that row had come.

## 0.87.0

- **A line said with the menu up has a strip of the sheet's own, never lies over anything that can be pressed, and is shown whole however long it is** (SDK `ui/hud.ts`, `ui/model.ts`; the engine script; `packages/sdk/test/say-stays.test.ts`, new; `trials/menu-rows.mjs`, `trials/menu-client.mjs`). Decided by the orchestrator, before the kit version that would otherwise have shipped a line lying over the bottom of the sheet's rows. Lying there, a press on it reached a row the visitor couldn't see (Leave, Sign out, a row that saves); made to take the press itself, it took a visitor's first press on whatever row they wanted next, and at the moment its four seconds ended the press fell through.
  - **The rule: a said line never lies over anything that can be pressed.** Not a row, not a tab, not the foot's own buttons.
  - **The strip is between the rows and the foot, always there while the menu is up, one line high when nothing is said or what is said fits.** Nothing in the sheet moves as a line comes or goes. One line shows at a time, the newest. With the menu down, lines are at the lower left as before, up to three, taking no press.
  - **Words too long for one line are shown whole, on up to four.** What a visitor most needs to read is often long: that others in the room can see they are recording, that their whole screen may show, that pressing Buy again charges nothing. A strip of one line showed about 120 letters of such a line at a desk's width and about 55 at a phone's. Now the strip grows for it and the sheet is kept the size it was, so the room comes from the bottom of the rows' own scrolling area: no row moves, nothing that can be pressed is under the words, and the last rows are out of sight while they show. The longest line the kit can say (155 letters with a host's name in it, found from the code) takes two lines at a desk's width and four at a phone's.
  - **A row keeps its own height whatever room the list is given** (`grid-auto-rows: max-content`). Given less, a row with small words under it was squeezed by seven pixels and every row below it moved up.
  - **Longer words stay longer** (`sayStays`, `SAY_STAYS`, in `ui/model.ts`, **proposed**). Every line stayed 4.2 seconds, whatever its length. Now a line of sixty letters or fewer stays that long, and a longer one 70 ms more for each letter past sixty, up to ten seconds: the recording notice 6.1 s, the kit's longest ten.
  - **A press on a line puts it away.** Where long words have grown over the place a row was a moment ago, that row is out of sight and is not what is pressed.
  - **Tried by where things are, not by pressing** (`trials/menu-rows.mjs`, 79 checks, 30 before): at a desk's width and a phone's, with one, two and three lines said, the line's box meets no row, no tab and no button, and every row, tab and button is where it was with the strip blank. Each of the three long lines named above, and the kit's longest, is shown whole with no ellipsis; what is on top at thirty-five places across it is the line itself; no row has moved and the sheet is the size it was. At a phone's width a press at a place that was a row's, now out of sight, doesn't press the row.
  - **`trials/menu-client.mjs`** (171 checks, 168 before) presses a row once, through one helper for every visit, and fails by name if a said line is ever found over what it went to press. In its `launch` visit the world's page now says for itself, on its console, that the word from the press above reached it and that it had not been pressed; the trial reads nothing from that page until then. It used to read it straight after the press, a scripted reading counts there as a press, and on a busy machine the reading got in first: the world went straight into a session, and the check that no session starts from the press above failed by the trial's own hand.

- **A line said with the menu up no longer moves the rows under the pointer** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`, `trials/menu-client.mjs`). A fault of the change before last, which put said lines inside the menu's sheet: a line took room of its own there, so every row in the sheet went up by the line's height as it came (51 pixels) and came down again four seconds later as it went. A visitor pressing the same row twice ("Take a picture", then again) pressed something else the second time, or nothing.
  - **Now a line lies over the sheet, just above its foot, and takes no room.** Nothing in the sheet moves as it comes or goes, and the sheet doesn't grow. It is solid, so that what it lies on doesn't show through, and it takes no press: a press where a line lies goes to what is under it, which is where it was.
  - **Found by the orchestrator's run of the client's-menu trial,** where a second press on "Take a picture" did nothing and two checks then failed with times that weren't times. A probe measured the row at 386, then 335 with a line up, then 386.
  - **`trials/menu-rows.mjs`** (30 checks, 28 before) reads every row's place before a line, with it up and after it has gone, and wants them the same; that fails on the menu as it was. Its check that nothing lay over a line is now that the line takes no press and what is under it is the sheet's own.
  - **`trials/menu-client.mjs`** (168 checks, 166 before): the press on "Take a picture" for the lengthened drawing is a check of its own by name, and where it isn't made the two checks that depend on it say "not looked at" with its name. A mark never made says "never marked", never a number. And that visit's press is now made only once the row is what the mouse would land on, as the music visit's are; a fixed wait of four and a half seconds before it is gone.

- **The console in a headset in a Godot world: the kit draws it, the add-on shows it and lights the row pointed at** (SDK `console-drawing.ts`, `engine-console.ts`, both new; `console.ts`, `engine.ts`, `engine-hands.ts`, `engine-menu.ts`; the engine script, **version 19**; the Godot add-on's `nswp_visitor.gd` and `nswp.gd`, the example's `main.gd`; `trials/godot-console.mjs` and `trials/xr-console.mjs`, new; `trials/godot-leave-vr.mjs`; `docs/other-engines.md`, `docs/plans/godot-headset-controls.md`). Until now a visitor in a headset in a Godot world could move but had no console: the menu button left the session to reach the page's menu. Not tried in a headset.
  - **The console is drawn once.** Its 2D drawing is moved, word for word, out of the file that puts it on a Three.js panel into `console-drawing.ts`, which has no Three.js in it. A Three.js world's panel and the engine script both draw with it. `console.ts` gives the same things from outside as before.
  - **`NSWP.console(input)` and `NSWP.consolePixels()`, new, and why the version is 19.** The first says what the console is, where it floats, and each row that can be pressed with its rectangle; it takes `open`, and a `press` by a row's id. The second gives the picture, 1024 by 640 as its pixels, to be taken only when `stamp` has changed. A new event, `console`, says the kit brought it up itself. Seated mode takes the next number, 20.
  - **Pointing never changes the picture.** For an engine it is drawn plain. With each row the kit gives how to light it (`lit`: a fill, an edge and its width, four corners, in the console's own units), and the engine draws that box over the row's own rectangle. So the pixels cross only at a press, a tab or a page: in the trial, once to bring it up, never in a sweep over every row and back, and once for each press that changes it. A row the kit gives no light for (the tab that is up) is not lit. The same list of rows says what is lit and what a press lands on.
  - **In the Godot add-on's visitor:** B or Y brings the console up about a metre in front of them and puts it away, it stays where it opened, a hand pointed at it lights the row and that hand's trigger presses it, a hand pointing at it points at nothing behind it, and walking off puts it away. The button no longer leaves the session: the way out is a row of the console, as in every world. A world made with the add-on gets it by updating the add-on.
  - **The one-time question, casual or intense, is asked in a Godot world now,** in the console, the first time they are in a headset. It is asked only once an engine shows it draws the console: a world whose engine draws none would have asked where nobody could answer.
  - **The Quest's own number, for the owner to read out:** opened with `#pixels` on the end of its address, the example brings the real console's picture across twenty times and says in its menu how long it took, and again whenever the menu is opened. On the laptop: 5.9 ms, 25 at most. An ordinary visit measures nothing.
  - **Tried on a flat page with made-up hands, not in a headset** (`trials/godot-console.mjs`, 23 checks): no scripted browser can be in a headset in a Godot world. And the Three.js worlds' own console, whose drawing moved, in a made-up headset (`trials/xr-console.mjs`, 8 checks). Not shown: a real controller's menu button, how the panel reads in a headset, the question itself (asked only in a session), and how a tab change feels on a Quest. The owner's steps are in the plan.
  - Not in this: the console on a raised wrist, and what is in a visitor's hand.

- **What it costs to bring the console's picture into a Godot world, measured before the console in a headset there is built** (`trials/godot-pixels.mjs`, new; the Godot example's `main.gd`; `docs/plans/godot-headset-controls.md`). No change to the kit, the add-on or the engine script.
  - **About 4 to 6 ms a change, on a laptop,** for the console's own 1024 by 640 as its pixels (2.6 MB). Three quarters of it is the page reading its own canvas back; the crossing to Godot is 0.3 ms. Packed as a PNG it is thirty times smaller and six times slower. Not a Quest's number: nothing was measured on a headset.
  - **The example has a hook for it,** inert unless a test asks (`window.nswpMeasurePixels`), beside the one for made-up hands.
  - **The plan has the figures and the question they leave:** the kit's console draws itself again whenever the row pointed at changes, so who lights that row decides how often the pixels cross.

- **The client's-menu trial draws with the graphics card, names every press on the world's own page, and asks the two faults of the Camera directly** (`trials/menu-client.mjs`, `trials/README.md`). No fault in the kit. Two checks in the `music` visit had failed in three of the orchestrator's full runs, and passed when run alone.
  - **Where the time went, and the press that was never made.** The world's own page is a world drawing itself, and without a graphics card it draws about two frames a second, with everything else on the page waiting behind each frame. The scripting tool's own click waits for several frames first, so each of four presses took 6 to 12 seconds; past its limit of 15 the press was never made, and the trial said nothing of it. Two checks later it read as a row that wasn't there.
  - **Chrome now draws with the graphics card,** as `menu-cost.mjs` does: all six visits in 111 seconds at a load of 17 to 22. The trial asks the browser what in fact drew the pages, says it at the top of the run and in the result, and says plainly, without failing, if the card was asked for and the machine gave none. `--software` draws without it, in about three and a half minutes: the stand-in for a slow device, and wanted beside the ordinary run before a kit version is cut.
  - **Every press on the world's own page is a check of its own, by name** ("the press on "Add music from this device" was made"), made with the trial's own mouse press once the thing has stopped moving and is what the mouse would land on. The first that isn't so stops the rest, which say "not tried" with its name.
  - **The Camera's two faults are asked directly,** so that neither needs a slow page to be seen. New: while a picture's file is being made, the world's draws are counted, to the screen and elsewhere. On the Camera of 0.86.0, drawn with the card: none to the screen and 31,563 into the picture, and the `making` word 61 ms after the drawing was done; both checks fail there by name.
  - **Four weaknesses of the trial's own, found by drawing without the card on a busy machine,** each of which read as a fault it wasn't. In `main`, a press sent while the sheet was still sliding up landed outside it and closed the menu; the press now waits until the thing is still, and waits for a thing that is gone for a moment while the menu is drawn again. Words were typed 300 ms after the frame was given the keys, before the world's slow page had put them in its box; the trial now asks the box, as a check of its own. In `bag`, a press was made again after six seconds with nothing to show for it, and choosing a thing un-chooses it when pressed twice; it now waits twenty-five.
  - 166 checks, 158 before.

- **Words said for a moment can be read with the menu up** (SDK `ui/hud.ts`; the engine script; `trials/menu-rows.mjs`). A fault: a line said for a moment ("Copied.", "A picture from The Gallery was saved to this device.") stands at the lower left, and on any screen narrower than about 1500 pixels the menu's sheet lay over half of it or more. Most such lines answer a press in the menu, so they were said where they couldn't be read.
  - **While the menu is up the lines are in its sheet, above its foot,** under the tab's rows and its note. With the menu down they are at the lower left as before. A line still up as the menu comes or goes moves with it, and goes when its four seconds are over.
  - **A line that is moved is simply there: only a newly said line comes in.** Put into the page again, a line would slide and fade in a second time, and words a visitor was already reading would flicker. (Found by the orchestrator, whose run saw a moved line eight pixels to the left, still on the first frame of coming in again.)
  - The same in a world's own menu and in a client's above a world: it is the one menu.
  - **Tried** in `trials/menu-rows.mjs` (28 checks, 16 before): with the menu up the line is inside the sheet, above its foot and below its rows, with nothing over it, at a desk's width and a phone's; with the menu down it is at the lower left; a line still up as the menu goes, or comes, is moved with nothing running on it; and it goes after its moment. The trial waits for a line's own animations to end before it reads a place, never a fixed time, and says by name if they don't end. Not tried: a headset, whose console is drawn another way and is not changed; a screen reader.

- **The live trial reads BitPortal's kept panel as closed** (`trials/live.mjs`, `trials/README.md`). Not a fault in any site. After the deploy of 0.86.0 the trial exited 1 on three checks, "closed, and the menu is back".
  - **Why:** BitPortal's shell now keeps BitLogin's panel between openings, so that the next one is up at once. Closed, its box stays, marked `data-kept`. The trial counted any box as an open panel, never saw it close, pressed outside to close it, and that press put the menu away (as a press outside has done since 0.85.0). So the menu it then looked for was gone.
  - **Now a kept box is a closed panel,** and the trial checks what a kept box must be: unseen, and taking no press, read from what the browser says of it and from what is on top at its middle. It also counts how often the panel's own Close didn't close it and a press outside had to; that was never, in this run.
  - **Run against the live sites, read-only** (nobody signs in, every WebSocket refused): exit 0, every check as wanted, at a desk's size and a phone's. The room's panel, a world's and "Your files" were each "kept, unseen, taking no press" once closed.

- **A world's word that it is making a picture now reaches the client before the picture is drawn** (SDK `camera.ts`, `client-frame.ts`, `menu-above.ts`; the engine script; `packages/sdk/test/camera-picture.test.ts`; `trials/menu-client.mjs`; NSWP-02). A fault in 0.86.0's wait for a slow device's picture, found by the orchestrator when a check on a busy machine saw nothing said five seconds after the press.
  - **The word was said first and sent last.** The Camera said `making` and went straight on to draw. A page's word to the page above leaves only when the script that said it has finished, and drawing a picture (a full-size render and reading it back) is one long piece of script. So the client heard only once the drawing was done. On a slow device that is the opposite of "at once": nothing for as long as the drawing takes.
  - **Now the Camera lets the word go before it draws:** where a press above is waiting, it says the word, gives the page a turn, and then draws. Where nobody above is waiting (a world's own menu, a headset) it draws at once, as before.
  - **Measured, with the drawing made to take three seconds more:** the word reached the client 4.9 s after the press, after the drawing ended at 4.5 s; now 29 ms after the press, with the drawing done at 4.7 s. The visitor is now told while it is still being drawn.
  - **`making()` in `client-frame.ts` now answers whether the word was said,** and `sent()`, new there, is the turn after which it has gone (**both proposed**). A world of someone else's making that calls `making()` should do the same before anything long.
  - **Tests:** the Camera says, then lets go, then draws, for a picture and a selfie, and draws at once where nobody is waiting; two of the three fail on the kit as it was. In `trials/menu-client.mjs` the `file` visit times the word against the drawing's end by the clock the two pages share (158 checks in all, 156 before). The check that asked for the visitor to be told within six seconds by the wall clock now asks for it within the ten; how soon the word goes is the new check's, which a busy machine can't fail.

- **Taking a picture no longer holds the world while its file is made; and the client's-menu trial is six visits that can be run alone** (SDK `camera.ts`; `packages/sdk/test/camera-picture.test.ts`, new; `trials/menu-client.mjs`, `trials/README.md`). The trial had come to take 16 minutes on a busy machine. Nearly all of it was one wait, and the wait was a fault in the kit.
  - **A fault: while a picture's file was being made, every frame the world drew went into the picture, and none to the screen.** `takePicture` set the picture's own target on the renderer, hid what a picture hides, turned the headset's drawing off, and put all three back only once the JPEG was made. Making it is the slow part, seconds on a slow device, and the world's own loop goes on meanwhile. So the view stood still for as long as the file took, and for a selfie the visitor's own figure stood in the world for as long. Now the scene is drawn and read back in one go and the renderer is as it was before anything is waited for; a selfie's figure is gone again before the file is made.
  - **What it cost, measured.** In the trial's Chrome, which draws without a graphics card, a picture whose file took twelve seconds left the world's page answering nothing for 13 minutes afterwards (800 s before one read of it came back; 0.2 s now), and an ordinary picture left it so for 5 s. Why it outlasted the making by so much there was not looked into. Nothing was measured on a real device.
  - **A test that fails on the kit as it was:** with a file that is slow to make, the renderer's target, the hidden things and the headset's drawing are as they were while it is being made, a frame drawn then goes to the screen with everything in it, and a selfie's figure is out of the scene. Two of its five fail before this change.
  - **The trial is six visits:** `main`, `launch`, `bag`, `question`, `music`, `file`. `node trials/menu-client.mjs` still runs them all, now in about three minutes on the same busy machine (66, 16, 9, 23, 57 and 28 seconds; the last was 763). `node trials/menu-client.mjs music file` runs only those, `--list` names them with what each takes, and `--times` says how long each check waited, which is how the fault above was found. Each visit's beginning and end are said as it goes, so a log that simply ends shows where it was cut.
  - **A run stopped from outside says it was stopped, and reports no failed check for it.** Stopped by a time limit, its last visit used to end "FAILED: 1, the visit ran to its end", which read as the kit failing. It now says STOPPED, which visits ran to their end with their counts, which didn't, and the command that runs those alone. Its exit code is the signal's (143), or 3 for a browser that went away; 1 is only ever a failed check. Tried three ways: a time limit, the whole process group ended at once, and the browser alone killed.
  - No check was added to the trial or taken out of it: 156, as before.

## 0.86.0

- **A world's music steps back for the visitor's own; a slow device's picture is waited for; the Bag's item store comes from `nswp-sdk/bag`** (core `menu.ts`; SDK `ui/port-below.ts`, `menu-above.ts`, `client-frame.ts`, `sound.ts`, `camera.ts`, `bag-entry.ts`, `engine-menu.ts`; the engine script; `sites/shared/world.ts`; `trials/stand-in-client/main.ts`, `trials/menu-client.mjs`; NSWP-02; `vectors/menu-words.json`). Three things for a client that draws the menu above a world. The version of the menu's words stays 1: a world or a client that knows neither new word leaves it unread, and everything is as it was.
  - **A new word down, `{ nswp: "menu", playing: true }` (and `false`).** A visitor's own music plays in their client's page, so that it doesn't stop at a door, and the world under it went on playing its own at full volume. The client now says when theirs starts and stops, and the world steps its own music back to a tenth meanwhile, as it already did for a song played in its own page. It carries nothing else: not what is playing, nor where it is from. Said at each change, and once after the client says it has the menu if something is already playing. A world brings its music up again at `false`, when the client no longer has the menu, and when its end of the port is put away. The hum, and music shared by people nearby, are left alone. Said upward by a world, it is not read (a vector).
  - **In the kit:** `MenuBelowOptions.playing` (the client says whether theirs is playing; read whenever the controls change), `MenuAboveOptions.playing` (the world is told a change) and `Sounds.stepBack(on)`. The reference worlds and the engine script wire the two together, so a world made with either gets it by updating. `Sounds.steppedBack` says whether it is, for tests (**proposed**).
  - **A fault: on a slow device, "Take a picture" in a client's menu could save nothing and say nothing.** A client takes something to save only within ten seconds of the press, and a busy machine took over eight to make one picture. **A new word up, `{ nswp: "menu", making: "<the row's id>" }` (proposed, with `MENU_MAKING_MS`, 60 000):** the world says at once that it has begun making what the press asked for. The client then holds that one press open for sixty seconds, counted from the press; says "<the world> is making it. It will be saved when it is ready." if it hasn't come in a second and a half (most pictures have, and then only the saving is said); and if nothing has come by the end, "Nothing came from <the world> to save. Press again to try once more."
  - **A world still can't put a file on the device unasked, or hold a press open.** The word is taken only for the press that is waiting, for that row, within the first ten seconds, before anything has come for it, and once; said again it changes nothing, and the sixty seconds are counted from the press, not from the word. A press that never hears it keeps the ten seconds. The kit's Camera says it as a picture or a selfie is begun and as a clip is stopped, and not for "Record a clip", which saves nothing until it is stopped (`making()` in `client-frame.ts`, **proposed**).
  - **`nswp-sdk/bag` hands on `createItemStore`,** with `ItemStore` and `ItemStoreOptions`. The Bag's controls need something that looks an item up, and the kit's own store, which draws nothing, could be had only from an entry that loads the renderer. Found by BitPortal building its Bag on 0.85.0.
  - **The stand-in client's Bag now has a real store, and nothing about any item built in.** It is given only an item's address; the store asks a stand-in relay (the trial answers for it) and checks the description as really signed. So the entry is shown to be enough by itself: the stand-in client now imports `nswp-sdk/menu`, `nswp-sdk/bag` and `nswp-sdk/ui` and nothing else, and the check that nothing it reaches names the renderer still holds.
  - **Tried** in `trials/menu-client.mjs`: the world is told once that their music is playing and steps back, comes up again at a pause and steps back again at play, and the next world through a door is told once as it comes up; a picture whose file takes twelve seconds to make is said to be being made, is not given up on at ten seconds, and is saved when it comes. **Not tried:** the music by ear, a device that is slow in fact, and nothing coming at all in a browser (unit tests only).

- **Moving in a headset in a Godot world, the same as in every world** (SDK `engine-hands.ts`, `comfort-controls.ts`, both new; `input.ts`, `actions.ts`, `engine-menu.ts`; the engine script, **version 18**; the Godot add-on's `nswp_visitor.gd` and `nswp.gd`; `trials/godot-hands.mjs`, new; `docs/plans/godot-headset-controls.md`). The owner's ask of 2026-11-23: in a Godot world a visitor in a headset could look round and nothing moved them.
  - **`NSWP.hands(input)`, new, and why the version is 18.** An engine reads its controllers and hands them over each frame; the kit answers with what they mean, by the visitor's own settings: turn by so much, walk so far, which hand is choosing where to step and which let go, the menu button, how much to darken the edge, whether to fade. It is the kit's own `Locomotion` that answers, so a world made with another engine decides nothing and can't drift: a test feeds both the same frames and compares.
  - **`NSWP.kit()` gains three numbers for a headset:** `fadeSeconds` (0.12, each way), `stepReach` (5 metres) and `backStep` (1 metre). A Three.js world's fade now reads the same number.
  - **An engine world's menu has the same rows in Moving as every world's:** casual or intense in a headset, the turn, which hand moves them, narrowing, the fade. They were made inside the Three.js hands, which draw; they are moved word for word into `comfort-controls.ts`, which doesn't, and both keep them there. A Three.js world is as it was.
  - **In the Godot add-on's visitor:** the two hands are read each frame; a notch turn is made about the head; a stick held forward shows a ring on the floor where that hand points, and letting go steps there with the fade; a stick pulled back steps back; the intense way walks and turns smoothly, with the edge darkened while walking for someone who chose that. A step lands only on something they could stand on, with room for a body and nothing between, no further than a step reaches, and no sooner than the last has been paid for. A walk goes through Godot's own `move_and_slide`, so a world's walls and floors say where a visitor may stand and nothing new is declared. A hand pointed at a door within reach lights it, and the trigger goes through.
  - **Tried on a flat page with made-up hands, not in a headset** (`trials/godot-hands.mjs`, 26 checks). No scripted browser can be in a headset in a Godot world, so the example is told where each stick is, where the hand is and the way it points; from there on it is the same code. It can't show a real controller's names for its stick and buttons, which way a real stick reads as forward (one number, `STICK_FORWARD`), the fade, or the hands drawn. The plan has the owner's steps for a Quest.
  - Not in this: the console in a headset there (the menu button still leaves the session to reach the page's), and what is in a visitor's hand.

## 0.85.0

- **The keys stay with the world when a client's menu closes; a press outside the menu closes it; a client's own page may describe every tab** (SDK `ui/hud.ts`, `menu-above.ts`; the engine script; `trials/menu-client.mjs`, `trials/menu-rows.mjs`; NSWP-02, NSWP-11). Three things BitPortal's real shell turned up on kit 0.84.0. The engine script is rebuilt; its version is not changed.
  - **A fault: closing a client's sheet stranded the world's keys.** Brought up from the menu's own mark, the menu gave the keys to the world's frame as it closed (the client's port does that) and then took them back to its mark two milliseconds later. W, A, S, D were dead until a press on the view. Now, where whoever is told the menu went has given the keys away, the menu leaves them there. A world's own menu closes as before.
  - **The trial was passing wrongly, and now isn't.** It brought the menu up by script, with the frame holding the keys, so they went back to the frame. It now brings it up by a press on the mark, closes it three ways (Escape, its Close, its mark), looks a moment later and presses a key. With the fix taken out all three fail, with the keys at the menu.
  - **A press outside the sheet closes the menu, and is nothing else,** in a world's own page and in a client's above one. It is not a step, a shot or a door: no part of the press reaches the view. Before, in a client's page that press went to the frame, the menu stayed up, and the world heard keys with it up.
  - **`portAbove` takes `own`,** for a page of its client's own origin (a client's own room, in its own frame), which fills the visitor's tabs itself: it then describes those too, and its own rows under Travel. It only changes what a page says. The client's end takes the visitor's tabs by the frame's origin exactly, so a page of any other origin gains nothing by setting it, and a test checks that. Still not said by any page, because the client's page makes them itself from the same kit and they would be there twice: the switches that change a setting, Display's own rows, and the one-time questions on moving.

- **A way out of a headset in a Godot world** (the Godot add-on's `nswp_visitor.gd`; `trials/godot-leave-vr.mjs`, new; `docs/plans/godot-headset-controls.md`). A fault that is live in The Foundry: in a headset a visitor there can't move, can't open the console and can't go home, so the only way out was to take the headset off. This is the stopgap; moving and the console follow.
  - **The menu button leaves the session:** B on the right hand, Y on the left, the button every world's console comes up on (the kit's `Intent.menu`). The page's menu comes up with Home on it, and says "You left VR. Home is in this menu."
  - The visitor node now has two hands (`XRController3D`), which it had none of. They are not drawn yet, and nothing else is read from them.
  - A world made with the add-on gets it by updating the add-on. The engine script is not changed, and nor is its version.
  - **Not shown working, and said so:** a made-up headset can't start a session in Godot, which needs WebXR Layers that the emulator (iwer 2.8.0) doesn't have. The trial shows the example still comes up, is offered "Enter VR" and asks the headset for a session, then says what it could not show. A test checks the script's own text: two hands, Godot's name for that button, and what the press does. The button itself is the owner's to press on a Quest; the steps are in the plan.

- **A client's page can run the Bag, and draw the menu, without loading the renderer** (SDK `bag-entry.ts`, `hold.ts`, `file-store.ts`, `bag-pictures.ts`, all new; `bagging.ts`, `play.ts`, `library.ts`, `sound.ts`, `menu.ts`, `three.ts`; `trials/stand-in-client/main.ts`). Found by BitPortal building its shell on kit 0.84.0. The engine script is rebuilt; its version is not changed.
  - **A new entry, `nswp-sdk/bag`:** `createBag`, `addBagControls`, `mayHold`, `scriptAllowed` (and `allowScript`, `itemIn`), with no Three.js anywhere it reaches. Before, the Bag's parts could be had only from `nswp-sdk/three`. It is 177 KB, 62 KB as brotli, of which 101 KB is the list of public suffixes the kit shows a site's name by.
  - `mayHold`, `scriptAllowed` and `allowScript` are moved word for word out of `play.ts`, which draws, into `hold.ts`, which doesn't. `play.ts` and `nswp-sdk/three` hand them on as before.
  - **The Bag's own code no longer loads the renderer.** Drawing a thing from its model needs one, so that is now done by `addBagControls` as `nswp-sdk/three` hands it on (`bag-pictures.ts`): a world gets each thing drawn as itself exactly as before. From `nswp-sdk/bag` the things are shown by their first letters unless the page passes `previews` of its own.
  - **`nswp-sdk/menu` named the renderer** through one small function: `sound.ts` took `fileStore` from `library.ts`, which draws. A page that loads the kit's files as they are loaded all of Three.js to keep a song. `fileStore` is moved word for word into `file-store.ts`; `library.ts` hands it on as before. The menu entry is 232 KB, 76 KB as brotli.
  - **`nswp-sdk/menu` hands on what a client's page needs beside the menu:** `arriveWith`, `currentSettings`, `changeSettings` (to keep a headset's report across a reload of its page), and `watchEscape`, `fullscreenAction` (to hold Escape while its page fills the screen).
  - **The stand-in client loads the kit only by its entries,** never by a path into it. It reached four things by path, which is how a real client came to find they could be had from no entry. It is now 267 KB (87 KB as brotli) where it was 804 KB with the renderer in it.
  - **A test keeps it so** (`packages/sdk/test/entries.test.ts`): for `nswp-sdk`, `/ui`, `/menu`, `/menu-above`, `/bag` and the stand-in client, no file reached imports Three.js, used or not. It checks that it can see one, too: `nswp-sdk/three` does.

## 0.84.0


- **Playback controls for a visitor's own music** (SDK `sound.ts`, `sound-store.ts`, `ui/hud.ts`, `ui/model.ts`, `ui/icons.ts`, `console.ts`, `menu-above.ts`, `visitor-switches.ts`; the engine script; `trials/menu-client.mjs`; `docs/backlog/own-music-everywhere.md`, the owner's ask of 2026-11-23). The names are proposed, for the orchestrator to give. The engine script's version is not changed.
  - The jukebox could play, pause and go to the next song. It now also goes to the song before, moves within a song, and says how far in it is and how long the song is.
  - **In Sound, the menu's own rows,** the same in a client's page and in a world's own menu: what is playing with a bar to move along and the time ("1:23 of 3:45"), "Previous song", play and pause, "Next song", "Back 15 seconds" and "Forward 15 seconds", then adding, taking out, and the songs.
  - **Proposed, each one row:** "Shuffle", "Repeat" (all your songs, this song, off; it starts as all, which is how it always went), and "Play and pause on your bar", which puts a key on the bar with the song's name under it.
  - **A new kind of row, a bar that is moved along (`slider`).** Where it is and its words are asked for as it is drawn and twice a second while it is in sight, so a song is seen to run without the menu being drawn again. It is the menu's own: no word of the menu's port carries one, and a world's row of this kind is not described to a client. A headset's console draws no bar, and has the two buttons.
  - **A world never names a visitor's songs to its client.** A world whose own site held songs of the visitor's would have described a row for each, by name, to a client above it. Now nothing of their music is in what a world describes: every row whose id begins `juke-` or `song-` is the visitor's own (`visitorsOwnRow`).
  - Tried in the stand-in client with two songs (`trials/menu-client.mjs`): the time runs on the same bar, a press along the bar goes to that place, back and forward move 15 seconds, previous restarts the song or goes to the one before, next, shuffle and repeat do as they say, the key on the bar pauses and plays, the world is told none of it, and the world's own menu has the same rows.
  - Not checked: by ear, a headset, a phone, a song longer than a minute.

## 0.84.0

- **A file handed down and a picture handed up: the last of step 1 of the client's menu** (core `menu.ts`; SDK `ui/port-below.ts`, `menu-above.ts`, `ui/hud.ts`, `save-file.ts` (new), `camera.ts`, `panels.ts`, `room-controls.ts`, `client-frame.ts`; the engine script; `trials/menu-client.mjs`; NSWP-02, "A file going down, and something to save going up"). The words were given by the orchestrator on 2026-11-23. The version of the menu's words stays 1, and the engine script's version is not changed.
  - A press on the client's menu is no press in the world's page, and a browser shows its chooser of files, and may keep its save, for the page that was pressed. So the client's page does the browser's part and the result is handed across. Each stays one press.
  - **A row of the kind `file`.** A world describes it with the kinds it takes (`accept`: `image`, `video`, and no others, ever). Whoever draws the menu opens the browser's chooser at the press and gives the row the file. Where that is a client, the file goes down with the press, `{ nswp: "menu", press, file }`, as the file it is and to the one world that described the row; under the row the client says "The file you choose goes to" that world. 64 MB at most, one file, never with typed text, its own name up to 255 characters and no path. A file of another kind is refused and the client says why. The world checks again: only for a row that takes one, only a kind it asked for. Only in Panels and a world's own tabs, never on the bar.
  - **A row of the kind `save`.** Its press may end in something to save. A world whose client has the menu hands it up, `{ nswp: "menu", save, id }`, and the client's page saves it: only as the answer to a press it sent on such a row, for that row, within ten seconds, up to 12 to a press, 64 MB, one of five types of picture and clip. The name is the client's own (the world's name, the date and time). The client says what it saved and from which world, so a save is never silent; a client that keeps files somewhere of its own takes it there (`onSave`).
  - **In the kit:** Panels' "Hang a picture or video from this device" is a `file` row, and the Camera's rows are `save` rows. `saveFile` goes up to a client where one has the menu and a press is waiting for it; a clip that runs to its end with no press to answer is kept, and "Save" offers it, as after a headset session. In a world's own menu both work as before, from its own page.
  - **Sharing the screen in a frame that doesn't allow it** (decided: the frame is never allowed `display-capture`, and the client sharing and handing the picture down goes with step 3). "Share your screen" was offered there and answered only "Nothing was shared." Now it is not offered, and two lines say why and that it works at the world's own address. Where a browser doesn't say whether the frame allows it, the row stays and a refusal says what may be why.
  - Tried in the stand-in client over this checkout's Gallery (`trials/menu-client.mjs`): the chooser is opened by the client's page, a text file is refused and never reaches the world, a picture goes down under its own name and the world hangs it; "Take a picture" in the client's menu is saved once, by the client's page, under the client's name for it, and the world's page saves nothing.
  - The same trial's check that pressing the sign-in row asks the client now runs every time: it used to run only where the world's sign-in address had already been waited on, which depended on the machine.
  - Not checked: a person at the browser's chooser, where a person's browser puts the save, a clip, a headset, a phone. They are on the owner's list in the plan.

- **Four tests that could fail by chance now can't, and one of them was asking real relays** (`packages/sdk/src/relay-book.ts`; tests in `bridge`, `core` and `sdk`). Found from two failed gate runs on 2026-11-23.
  - **The relay backup, when sending, is now both or neither.** `sendWell` and `publishBacked` first ask relay monitors where else to go. A caller that handed in its own way to send and no way to ask (a test) had that question go to three real relays, and waited on them. Now the backup is used for sending only where both were handed in, or neither and the page is a browser. Nothing changes in a browser. A new test lists every socket opened and finds none; with the old rule it lists the three.
  - **Three tests looked for a short word of letters in sealed text,** which is letters and digits at random, so the word turns up by chance: "stty" in what the Bridge's relay holds (this failed a run), "main" in a save, "Arcade" in a wrapped message. Each now looks for something with a character sealed text never has, and the Bridge's test checks that of everything it looks for.
  - Every absence check in the tests was read (60), and every test's time (none but the Bridge's and the release script's takes a second).

- **Four more presses, tried: the client can choose a file and hand it down, and save a picture handed up; sharing the screen can't work in a client's frame today** (`trials/presses-handed-over.mjs`, new; `trials/menu-client.mjs`; `docs/plans/the-clients-menu-handed-over.md`, new). No kit code is changed, and no word is added: two are proposed.
  - **Choosing a file.** A framed world can't open the browser's chooser from a press on the client's menu. The client's page can, and the file it hands down in words arrives as the file it is: 64 MB in 3 ms or less, read whole by the world.
  - **Saving a picture.** The world hands the picture up and the client's page saves it, under a name of the client's own, even seven seconds after the press.
  - **The visitor's own music** is the client's already. In the stand-in client a press on its own row opens the chooser, the file is kept and played by the client's page, neither world is told, and it is still playing when the next world comes into the frame (`trials/menu-client.mjs`, 99 checks).
  - **Sharing the screen.** In a frame given what BitPortal's shell gives a world, Chrome refuses it whatever is pressed, in the world's own page too: the frame is not allowed `display-capture`. So "Share your screen" is offered there today and fails, saying only "Nothing was shared." Allowed it, Chrome's chooser came up with nothing pressed at all, and it names the client: "Choose what to share with" the client's site. The other way round works: the client's page shares, and hands the picture down over a connection between the two pages.
  - **Proposed, not given:** a row of the kind `file` and a press that carries the file (64 MB, pictures and video, the line "The file you choose goes to" the world); a row of the kind `save` and a word that carries the picture up (64 MB, five kinds, only as the answer to a press, the name the client's own). The screen is a question for the orchestrator, with three ways laid out.
  - A screen chooser is part of no page, so that part was asked of a Chrome with a window on a screen nobody looks at, started without the scripting tool's test switches, and the screen was photographed.

- **What the client's menu costs, measured: nothing in frames, and 18 KB fewer for a reference world** (`trials/menu-cost.mjs`, new; `docs/plans/the-clients-menu-cost.md`, new). Step 1 of the client's menu owed frame times and bytes.
  - The Gallery, the Grove and the Godot example, each in a frame of a page that says nothing (the world draws its own menu) and of the stand-in client (the client draws it), with the menu down and up. Four runs, two at a screen's 60 frames a second and two with Chrome drawing as many as it can, each world visited own, client, client, own.
  - **Frames:** every world drew as many with the client drawing the menu as with its own. The two ways overlap in every row. The page above was busy about 10 ms a second more as the stand-in client.
  - **Bytes:** a reference world doesn't fetch its menu, 67 KB on disk and 18 KB as a host sends it, of 3.3 MB. A world made with another engine fetches the same either way: the engine script is one file.
  - **Words:** four to eight upward in a visit, 4 to 9 KB in all, the biggest 3.2 KB of the 64 KB a description may be. None while nothing changes.
  - **The menu is there** about a third of a second after the page is asked for, where a world's own takes most of a second.
  - **The Godot example in a client's frame** was not tried before this. It comes up both ways, unchanged.
  - Taken on one laptop with a Chromium build running beside it (a load of 13 to 30 on eight threads), in a scripted Chrome drawing with the laptop's own graphics card. It says nothing about a headset, where the world draws the console itself, or a phone.

- **What a visitor changes in a headset is theirs afterwards, and in the next world** (SDK `menu-above.ts`, `ui/port-below.ts`; the engine script; `trials/menu-client.mjs`; NSWP-02, "What a world may say back"). Nothing a visitor can see changes yet: no real client has the menu.
  - Inside a headset only the world can draw the console, so it is there that a visitor changes how they move and turn, the volumes, the size of text. Where the world's client has the menu on the flat screen, the client holds their settings, and until now it never heard of a change made in the headset: the next world got the old value.
  - **A world whose client has the menu now says such a change upward while its headset session runs,** limited by name to comfort and layout (the core's `MENU_REPORTED`). Only a change: not what they had as the session began, and not what the client itself said down. Worlds on the engine script do the same, by the same code.
  - **The client's end takes a report as the visitor's own settings** (`changeSettings`, in its page) unless the client keeps them somewhere of its own (`onReported`), and only while the world says its session is running. They are then said to the next world with the rest.
  - A report can never turn a privacy switch on, say what is held, or fill the screen: those are dropped by name as it is read, as before.
  - Tried in the stand-in client with a made-up headset (`trials/menu-client.mjs`, 91 checks): the fade changed in the headset is the client's afterwards; a forged report with "load from anywhere", something held and a filled screen in it leaves all three as they were; and the next world's first word from the client carries the change.

- **"How you move at a desk", asked once by whoever draws the console** (SDK `visitor-switches.ts`: `askDeskMoving`; `fps.ts`: `mayAsk`; `sites/shared/world.ts`; `menu-above.ts`; NSWP-11, "Asked once"; the owner's ask of 2026-11-21, kept where a client has the menu). Nothing a visitor can see changes: a world that draws its own menu asks as before.
  - Where a client draws the menu above a world, a first-time visitor at a desk was asked by nobody: the world's question had no menu to be shown in, and the client didn't ask. They were casual until they found the switch.
  - **`askDeskMoving(controls)`** is the question in a form a client's page runs: the same tab, rows and words a world asks with ("Casual: click to walk, drag to look", "Intense: the mouse looks, keys walk"). The answer is kept on the client's own site as the visitor's travelling setting and said to every world as it arrives, so it is asked once and never again, in this world or the next. Put away without an answer, it is casual.
  - **A world whose client has the menu doesn't ask** (`createFps`'s `mayAsk`), and its own question's tab is never in what it describes. In a headset the world draws the console, so the headset's question stays the world's.
  - Tried in the stand-in client (`trials/menu-client.mjs`, 87 checks): a first-time visitor is asked by the client and not by the world; answered intense, the world moves them so; not asked again after the client's page is loaded again, nor in the next world, which moves them the intense way from the start. The check that the world doesn't ask was seen to fail without the change.

- **Moving is a tab both fill, the client's part first** (core `MENU_VISITOR_TABS`, `MENU_WORLD_TABS`; SDK `visitor-switches.ts`: `deskMovingSwitch`, `VISITOR_SWITCHES`; `vectors/menu-words.json`; NSWP-02; the orchestrator, 2026-11-23). Nothing a visitor can see changes: where a world draws its own menu, Moving is as it was.
  - Before this, a world could say nothing in Moving, so a client's menu had no "Jump": the only way to jump on a touch screen. And the switch for how a visitor moves at a desk was drawn only by a world, so a client's menu couldn't change it.
  - **The client's own switches come first:** how they move at a desk (casual or intense: `deskMovingSwitch`, the same row and words a world draws) and how fast they look round. The world in the frame takes the change at once and moves them that way. In a headset, how they move and turn, which hand, the narrowing and the fade are theirs too, and a world leaves all of those out of what it describes.
  - **The world's part is what it does for them:** "Jump", below the client's own, under the world's name. Nothing typed goes to a world from Moving.
  - A vector for a world filling Moving, with a `field` row there left out.
  - Tried in the stand-in client (`trials/menu-client.mjs`): switched to intense in the client's menu, the world moves them the intense way at once.
- The plan no longer says the engine script's version goes up for the client's menu: nothing an engine can see changed (the orchestrator, 2026-11-23).

- **A world made with another engine steps its menu aside too; and one piece of code keeps to who draws the menu** (SDK `packages/sdk/src/menu-keeper.ts`: `keepMenu`; `engine-menu.ts`; the engine script and the Godot add-on's copy; `sites/shared/world.ts`; `trials/menu-above-engine.mjs`; NSWP-02). Nothing a visitor can see changes yet: no real client has the menu.
  - **The engine script speaks the menu's words.** A world on it, or on the Godot add-on, says so in its `here`. Where its client has the menu it draws none, from the first moment, and says upward what the engine added: its name, its tabs, its own words for Help (`menu()`'s `help`, where that is at most 400 characters), whether it can start a headset session, whether the place has a hum. Presses, the menu coming and going, the visitor's settings and the summons work as in a Three.js world. With no answer in 300 ms it draws its own menu, as before.
  - **`keepMenu(controls, above, mount)`** is the rule of who draws the menu, in one place: the world's own where nobody above has it; none, but for the chat's pane, where its client has; the other when the answer changes; and asked again each time the world's own menu arrives. The reference worlds and the engine script both use it, where the reference worlds had their own copy. It has unit tests for each case.
  - A setting changed in the client's menu for how a visitor moves at a desk is now taken by an engine world too, and the engine is told.
  - The menu's own sounds are not made twice in an engine world whose client has the menu.
  - Tried: `trials/menu-above-engine.mjs` (17 checks), a bare page with only the engine script, in a frame. `trials/console-first.mjs` still passes: the script's own menu is up from the first moment where no client is above.
- The client's own row for a sign-in address that didn't answer says "Press to try again." (the orchestrator's words, 2026-11-23).

- **You and the Bag in a client's menu: the kit's half** (core `MENU_SIGN_IN`, `MenuState.signIn`, the word `sign: "out"`; SDK `ui/port-below.ts`: `signInRows`, `below.signOut`, `below.hold`; `menu-above.ts`; `sites/shared/world.ts`; `vectors/menu-words.json`; NSWP-02; the orchestrator, 2026-11-23). Nothing a visitor can see changes yet: no real client has the menu.
  - **You stays the client's alone.** A world never puts a row there. It says where its own way of signing in stands as one of four facts (`state.signIn`: `none`, `ready`, `asking`, `unanswered`) beside `state.named`, and the menu words its own rows from them (`signInRows`).
  - **Signing out of a world is one word,** client to world: `{ nswp: "menu", sign: "out" }`. It carries nothing and can only take away. The reference worlds lock what signs for the visitor there, without asking. There is no word for signing in: a client opens its sign-in address's panel itself.
  - **Taking something up in a client's Bag** (`below.hold`): the client says what the visitor took up, with the mark of its own logic only where they let that logic run, and waits for the world to say it is in hand. What is in hand is no longer said with the visitor's other settings: the client knows it only from the world.
  - **A thing that does things of its own is asked about by whoever draws the Bag.** In a client's page that is the kit's own rule, run there (`mayHold`): the first press says so, the second is the visitor's yes, and the world is told which script they let run.
  - **The kit's own Bag runs in a page that isn't a world.** Tried in the stand-in client (`trials/menu-client.mjs`, 74 checks, twice): a made-up visitor whose bag holds the dart blaster takes it up in the client's Bag, is asked about its logic there, and it is in hand in the framed world; put away there, it is out of hand.
  - For that trial only, a reference world on this machine takes a made-up visitor's bag from the page (`__nswpTrial.has`), as it already takes a made-up gate. Nowhere else.
  - Three vectors for the sign-out word, and the sign-in fact in the state's examples.

- **A world takes what is in the visitor's hand from their client, at once** (SDK `packages/sdk/src/bagging.ts`; `docs/plans/the-clients-menu.md`, step 1). Nothing a visitor can see changes yet: no real client has the menu.
  - Where a client draws the menu, the Bag is the client's own tab. When the visitor takes something up or puts it away there, the client says so with their settings (`holding`), and the world acts on it there and then.
  - It is held to the rule a link's word is held to, and no further: taken in hand only if it is in their own bag as they signed it, where the place lets things be carried, and its own logic runs unasked only if it is the very script named. Putting away is always done. What was in hand is put away first.
  - Not yet: a client that has a Bag to say it from. The stand-in client has no sign-in, so no bag.
- The client's own help ends "This menu is the same in every world. Home always takes you home, whatever a world does." (the orchestrator's words, 2026-11-23).

- **Sound and Help are tabs both fill, the client's part first; and a world's part of any tab is under the world's name** (core `MENU_VISITOR_TABS`, `MENU_WORLD_TABS`, `MenuState.hum`; SDK `ui/port-below.ts`, `ui/hud.ts`, `menu-above.ts`, `sound.ts`, `ui/help.ts`; `vectors/menu-words.json`; NSWP-02; the orchestrator, 2026-11-23). Nothing a visitor can see changes: where a world draws its own menu, Sound and Help are as they were.
  - **Sound.** In a client's menu the volumes, "All sound", the switch for a place's hum and the visitor's own music are the client's, and the music is played by the client's page. A world adds what is its own: "Playing here", and the way on to its next piece. The world says whether the place has a hum (`state.hum`), and the client shows its switch only where it does.
  - **Help.** The client's own words on how to move come first (`helpWords`). What a world says of itself is a note after them, under the world's name, of at most 400 characters (`portAbove`'s `help`). The reference worlds say their one sentence on what the place is for.
  - **Under the world's name.** In every tab both fill, the client's own rows come first and the world's stand below a line with the world's name. A world's note is never drawn as the menu's own: it is kept apart (`UiSectionView.said`) and shown after, with the world's name before it. A row carries whose it is (`UiItemView.from`).
  - Nothing typed goes to a world from Sound or Help: a `field` row there is left out, as before.
  - **One sound for one press.** The client's page makes the menu's own sounds (a press, the menu coming and going, words for a moment). A world whose client has the menu doesn't make them too (`addSoundControls`' `quiet`).
  - Two vectors: a world filling Sound and Help, with a `field` row in each left out; and a Help note over the limit left out.
  - Tried in the stand-in client (`trials/menu-client.mjs`, 65 checks).

- **"Enter VR", then "Launch"; and a world says the state of what only it can run** (SDK `packages/sdk/src/three.ts`, `ui/headset.ts`, `menu-above.ts`; `sites/shared/world.ts`; `sites/airlock`; `trials/menu-client.mjs`; NSWP-02; the owner, 2026-11-23: two presses, each with its own name).
  - **A visitor sees one change today:** the large button shown to someone who left a headset to come to a world now says **"Launch"**, not "Enter VR", and the Airlock's line about it says so. The row in the menu still says "Enter VR".
  - **Pressed in a menu drawn above the world,** "Enter VR" is not a press in the world's page, and a browser starts a headset session only at one that is. The world then shows that same screen across its view: "Launch", "Press anywhere, with anything, to start VR." A press there starts the session. The world asks the browser whether the press was its own (`navigator.userActivation`), and also takes the browser's refusal for want of one as the same thing.
  - As the screen comes up the client's menu is asked to go, which gives the world's frame the keys, so that any key is the press.
  - **The world's `state`:** whether there is a room, whether the visitor is joined, their microphone and how many are here; whether this world has their name; what is in their hand; and its rule for items. With the headset's, said before.
  - A world whose client has the menu now looks again at what it says on a slow tick, as its own menu does, and says it only if it differs. Before, a headset session starting changed no row's words in a way the controls were told of, so the page above wasn't told.
  - Tried in the stand-in client with a made-up headset in the world's page (`trials/menu-client.mjs`, 56 checks): "Enter VR" on the client's bar starts no session and brings "Launch" up; a press on the world's view starts it; the world says so upward.
  - Not tried: a real headset. Worlds on the engine script show "Launch" to an arriving visitor too (it is the same screen), and are otherwise unchanged.

- **A world's pictures go up to the client's menu as bitmaps** (SDK `packages/sdk/src/menu-above.ts`, `ui/port-below.ts`, `ui/hud.ts`; `trials/menu-client.mjs`; NSWP-02, "Pictures"). Nothing a visitor can see changes yet: no real client has the menu.
  - A world whose client has the menu sends each picture alone, by the `picture` word: a tile's by its row's id, and the picture at the head of a tab (someone's face, in People) by `card:` and the tab's id. Never in the description, which is text and is said again at every change.
  - They are made only while the menu is up, afresh each time it comes up, at most 256 pixels a side. Someone's picture is fetched by the world, as today, and crosses as a bitmap: the page above is never given an address.
  - The client keeps each by id until the world stops describing the thing it is of, and takes none for something the world hasn't described. The menu draws a card's face from a bitmap (`UiCard.face`), and draws again when a picture is a new one.
  - Tried in the stand-in client (`trials/menu-client.mjs`, 50 checks): a tile's picture crosses at 256 pixels and is drawn by the client. Also tried there, as owed: "Load people's files from anywhere" pressed through the client is on in the world, stays on when the client says its settings again, and is never in any word the client says.
  - A row's id can never be taken for a card's picture: a row whose id begins `card:` is left out as a description is read (core `MENU_CARD_PICTURE`, `cleanMenuWorld`; a case in `vectors/menu-words.json`).
  - Not built: a picture fed as the world runs (a camera's view). Nothing in the kit has one in a tab a world fills.

- **One menu, never two: a client that answers while the world's own menu is on its way** (`sites/shared/world.ts`; `trials/menu-above.mjs`). A fault in the reference worlds' wiring, found by a trial on a busy machine. No visitor met it: no real client says it has the menu yet.
  - A framed world that hears nothing from its client in 300 ms fetches its own menu, which is a file of its own. If the client's answer came while that file was on its way, the world drew its menu when the file arrived, though the client now had one: two menus.
  - Who has the menu is now asked again each time the world's own menu's file arrives, and a menu that arrives for a world whose client has one is put away before it is seen.
  - The trial has the case: a client that answers 600 ms after `here` while the menu's file is held back for two seconds. Seen to fail without the fix, and to pass with it.

- **Nothing above a world can turn "Load people's files from anywhere" on** (core `cleanMenuSettings`, `MenuSettings`; SDK `file-hosts.ts`, `ui/port-below.ts`; `vectors/menu-words.json`; NSWP-02; the orchestrator, 2026-11-23). No change for a visitor: no client has said it yet.
  - The switch is for the one place the visitor is in, and that place keeps it. Where a client draws the menu the row is still the world's, pressed through the client, so a client has no need to say it.
  - `filesAnywhere: true` in a client's settings is now dropped, as a link's always was. `false` is still taken, as from a link. Two examples in the vectors say so.
  - A client never says it down, on or off (`portBelow`): a client that said "off" with everything else would have turned it off in every world it showed.
  - This undoes one line of the entry for the world's end below, which let a client turn it on for the world the visitor was in.

- **The chat's pane says whose it is** (`packages/sdk/src/ui/hud.ts`; the orchestrator, 2026-11-23). Where a world keeps the chat's pane because its client has the menu, the pane has the world's name at its head. It is in the world's colour and the client's menu in the visitor's, so the colour and the name tell the two apart. Nothing changes where a world draws its own menu.
- **A trial routes every WebSocket too, and lists what was asked for** (`trials/README.md`, under Rules): a route for requests doesn't see the relays a world opens.

- **The rows that change a setting the visitor carries are the client's own, where a client has the menu** (SDK `packages/sdk/src/visitor-switches.ts`: `picturesSwitch`, `modelsSwitch`, `chatSwitch`, `VISITOR_SWITCHES`; `models-switch.ts`; `menu-above.ts`; from `nswp-sdk/menu`, with `addDeskControls`; NSWP-02; the orchestrator, 2026-11-23). Nothing a visitor can see changes: where a world draws its own menu the rows are where they were, with the same words.
  - "Profile pictures", "Show people's own models" (People), "Written chat" (Room) and "Field of view" (View) each change a setting the client now holds and says to every world. A world whose client has the menu leaves them out of what it describes, and the client draws them itself inside those tabs. A world that changed one itself would have left the client, and so the next world, with the old value. The first two guard the visitor's privacy.
  - The three switches are rows a client can add without carrying anything that draws a world: the models switch moved out of `look-models.ts` into `models-switch.ts`, and `look-models.ts` hands it on under the names it had.
  - "Load people's files from anywhere" stays the world's row. It is for the one place the visitor is in, and that place keeps it.
  - Tried in the stand-in client (`trials/menu-client.mjs`, 41 checks): pictures turned off in the client's menu are off in the world at once.

- **A world that steps its menu aside keeps the chat's pane** (`packages/sdk/src/ui/hud.ts`: `mountMenu(port, { only: "chat" })`; `sites/shared/world.ts`; `trials/menu-client.mjs`; `docs/plans/the-clients-menu.md`, section 15, "The chat's pane, for steps 1 to 3"). Nothing a visitor can see changes yet: no real client has the menu.
  - Until a client runs the room's chat, messages and posts itself (step 3), a world whose client has the menu draws that one pane in its own frame, and nothing else of a menu: no bar, no mark, no sheet, and no key but the chat's own. It is in the world's colour; the client's menu is in the visitor's.
  - The reference worlds fetch the menu's file for it only once there is something to write to (a room joined, or a visitor signed in). A world with neither still never fetches it.
  - It is opened from the row the world describes ("Chat"). As it comes up the client's menu is asked to go, which gives the frame the keys, and the box to write in takes them.
  - The menu now puts the keys in the chat's box when its page is given them with the chat open and nothing holding them. A page in a frame can't take the keys for itself.
- `trials/menu-above.mjs`, `menu-rows.mjs` and `menu-client.mjs` answer every relay socket themselves, and list which were asked for. None was: the Gallery opens no relay for a guest.

- **The client has the menu: the client's end, and both ends tried together** (SDK `nswp-sdk/menu`: `portBelow`, `mergeView`; `packages/sdk/src/ui/port-below.ts`; the menu's `pressKey`; `trials/stand-in-client/`, `trials/menu-client.mjs`; NSWP-02, "The client has the menu"). Still nothing a visitor can see: no real client uses it yet. BitPortal's shell is step 2.
  - **`portBelow(frame, { controls, home })`** is what a client mounts the menu on: its own controls (the visitor's own tabs, the way home) with the tabs a framed world describes laid in among them. `mountMenu(below.port)` draws it, the same menu a world draws for itself.
  - It answers a world's `here` at once, to that world's origin only, with the visitor's settings; reads everything a world says with the core's reader before the menu sees any of it; and drops a description at the load of the next page.
  - A tab every place has keeps the menu's own name and icon, the client's rows first. A world's own tab stands last and carries the world's name. The bar is the client's keys, then the world's. The look is the visitor's: a world's colour doesn't tint the menu.
  - A press on a world's row goes down as a word, by the world's own id; a row typed into carries what was typed, at the press; a row that copies is copied by the client's page. With the menu down, the frame is given the keys again after every press, so the world goes on hearing them.
  - The keys a world forwards act on the menu (`pressKey`). As the menu comes up the world is told and the client has the keys; as it goes, the frame has them.
  - **Home as a guarantee:** `below.leave()` asks the world, and takes the visitor home itself after a second if the frame hasn't loaded another page, saying what was in hand was left behind.
  - A client draws no menu over a page that doesn't say it speaks the words.
  - Tried in a real Chrome with a real mouse and keyboard (`trials/menu-client.mjs`, 28 checks): a stand-in client over this checkout's Gallery.

- **The menu draws a row you type into, and a row that copies** (`packages/sdk/src/ui/hud.ts`, `ui/model.ts`; `following.ts`, `front-room.ts`; `trials/menu-rows.mjs`; `docs/plans/the-clients-menu.md`, step 1; NSWP-02, "Two kinds of row the client does itself").
  - **A row of the kind `field`** is a box and a button with the row's words. What is typed is given to the row only at the press, the box is never filled in by the menu or the browser, it takes 500 characters, and under it the menu says where what is typed goes. What is half typed stays while the menu is drawn again, and is gone at the press or when the menu is put away.
  - **A row of the kind `copy`** copies its text at the press, in the page that draws the menu, and says so.
  - **"Someone whose key I copied" (Who comes in) and "Follow the key I copied" (Following) are now rows typed into:** "Add someone by key (npub1…)" and "Follow by key (npub1…)". The key is pasted or typed into the box. Both now work in a world shown in its client's frame, where a browser never lets a world read what was copied. In a headset, where the console draws them as buttons, they do as before.
  - Still reading what was copied, and still not working in a frame: the Bag's "Put in the item I copied". It becomes the client's own row with the client's end of the menu.
  - `trials/owners-screen.mjs` types the key into the row.
- **A card's proven mark is taken only from the client's own pages** (core `cleanMenuWorld`; `vectors/menu-words.json`; NSWP-02; the orchestrator, 2026-11-23). A client that drew that mark, in its own style, on a world's say-so would be vouching for what it hasn't checked. So in a framed world nobody in People carries it until the client draws People from passes it checks itself (step 3). A world's own words in a card's `tag` are kept.

- **The client has the menu, second part: a framed world steps its menu aside for a client that has it** (SDK `nswp-sdk/menu-above`: `portAbove`; `packages/sdk/src/menu-above.ts`, `client-frame.ts`, `settings.ts`; `sites/shared/world.ts`; `trials/menu-above.mjs`; NSWP-02, "The client has the menu"). Nothing a visitor can see changes yet: no client says it has the menu, BitPortal's shell included.
  - **The world's end of the menu's port.** `portAbove(controls, { state, home })` asks the page above whether it has the menu. If it does, the world draws none: it says what it is upward (its name, how much room it gives the console, the tabs that are its to fill) whenever that changes and no oftener than eight times a second, and takes back presses on what it described, what was typed into a `field` row, the visitor's settings, and that the menu came up or went. Nothing of the visitor's own tabs is said upward, and not the way home.
  - **The reference worlds use it.** In a frame whose page has the menu they draw no menu and never fetch its file. With no answer in 300 ms of their `here` they draw their own, as before; an answer that comes later still stands, and their own is put away. Not yet: worlds on the engine script and the Godot add-on, which draw their own menu in a frame as before and don't say they speak the words.
  - **A world says it speaks the words in its one `here`** (`menu: 1`), which is now said once the files loaded with the page have all run, not as the first of them loads. Loading `nswp-sdk/menu-above` with the page is what says so, so it is imported plainly, never with `await import()`.
  - **The visitor's few keys go upward by name** while the world has the keyboard: the summons (which the world never hears), Escape, the menu's key and the digits. Never any other key. A world that has taken every key forwards only the summons and Escape.
  - **A setting changed in the client's menu is taken at once** by each part of the kit that holds one (`changeSettings`; `reportSettings` takes a third argument, how a part takes its share): volumes, the size of text, motion, the wrist, pins, how they move at a desk and in a headset, how fast they look and how wide they see, and the switches for items, pictures, people's own models and chat. "Load people's files from anywhere" is turned on this way and no other: by the visitor's own client, for the world they are in. It still never goes on through a door.
  - **Two kinds of row in the kit's own model** (`UiAction.kind`): `copy`, with its text in `copy`, and `field`, whose `act` is given what was typed (`controls.run(id, typed)`). Nothing in the kit is of either kind yet, and the kit's own menu doesn't draw them differently yet: that is the next piece, with the client's end.
  - Tried in a real Chrome against this checkout's Gallery, in a frame of a page on another site (`trials/menu-above.mjs`, 19 checks): a client that answers, one that never does, and one that answers late.

- **The client has the menu, first part: the words, their limits and the reading of them** (core `packages/core/src/menu.ts`; `vectors/menu-words.json`; NSWP-02, "The client has the menu"; NSWP-11, "Who draws it"; `docs/plans/the-clients-menu.md`, step 1). Nothing a visitor can see changes: no world and no client speaks the words yet.
  - What each side may say: a client's `has`, `settings`, `press` (with `field`, what was typed), `open` and `go`; a world's `world` (its description), `key`, `say`, `settings` (reported back from a headset) and `picture`.
  - `cleanMenuWorld` is what a client keeps of a world's description: its name, how much room it gives the console, the state of the things only it can run, and the tabs it may fill, held to `MENU_LIMITS`. A world never fills the visitor's own tabs; it may add two of its own; a row typed into (`field`) stands only in "Who comes in" and a world's own tabs; a `copy` row carries its text. What is over a limit, unknown or not the world's to say is left out, never cut to fit.
  - `readMenuWordDown` and `readMenuWordUp` read a word for a world and for a client. A word with anything in it that only the other side says is not read.
  - `reportedSettings`: what a client takes from a world's report, comfort and layout by name. Nothing that guards the visitor's privacy, says who they are or what they hold.
  - `MENU_LIMITS` gains `copy` (2000), `field` (500), `title` (80) and `note` (400). `MENU_WAIT_MS` (300) and `LEAVE_MS` (1000) are the two waits.
- **The vector check looked at only the first half of its own expectations** (`scripts/generate-vectors.ts`). Its one check for disagreement stood partway up the file, so everything written below it (an owner's list being written, people's own models, listings, BitGate's lists) could disagree with the core and still be written and pass. The check is now the last thing before writing. Nothing below it disagreed; the menu's first example that did is how it was found.
- **A row that reads what you copied says why when it can't, in a world shown inside another page** (`packages/sdk/src/client-frame.ts`, `bagging.ts`, `front-room.ts`, `following.ts`; the engine script; `docs/plans/the-clients-menu-presses.md`).
  - "Put in the item I copied", "Someone whose key I copied" and following someone by a copied key can't work in a world shown in a client's frame: the page above doesn't let a framed world read what was copied, whatever is pressed or allowed. They used to say "allow this site to read what you copy", which there is a switch that doesn't exist. They now say the world is shown inside another page, and to open it by its own address.
  - Nothing changes in a world opened by its own address.
  - This is a known fault for a framed world and not a fix for it. The frame is never allowed to read the clipboard; the fix is the client's own menu, where the visitor pastes into a row of their client's (`docs/plans/the-clients-menu.md`, section 8).
- **The press trial, second part: windows, and a pointer the world holds** (`trials/presses-from-above.mjs`; `docs/plans/the-clients-menu-presses.md`). No feature.
  - A framed world can't open a window from a press on the page above it. Tried in a second Chrome with its window blocker on, since the scripted one starts with it off.
  - A world that holds the pointer lets it go when told the menu is up, and Chrome lets it take the pointer again as the menu goes, with no new press.
  - Not tried, because a scripted browser can't: Escape with the pointer held, and where a press goes while it is held. Both need a person's keyboard and mouse.
- **How a trial about presses is written** (`trials/README.md`, under Rules; `docs/fleet.md`, "What a bigger fleet taught us"): a scripted call into a page counts there as the visitor's own press, so such a trial runs nothing inside the page it asks about.
- **The menu takes a world's port, and nothing else** (`nswp-sdk/menu`: `mountMenu`, `WorldPort`, `portHere`; `docs/plans/the-clients-menu.md`, step 0; names from the orchestrator). The first step towards the menu being the client's. Nothing a visitor can see changes.
  - The flat-screen menu used to be handed a world's controls whole. It is now handed a port: what to draw as data, a press back by its id, and a few signals. `portHere(controls)` is the one carrier so far, the world's own controls, direct; the next step adds words from a page above.
  - `mountHud(controls)` still works and is `mountMenu(portHere(controls))`.
  - In the reference worlds the menu is a file of the build's own (56 KB, minified, in the Gallery), fetched by the world as it starts, so that a world whose client draws the menu need never fetch it. For that the world takes `createControls` from `nswp-sdk/three`, which now exports it; `nswp-sdk/ui` carries the menu with it.
  - The engine script uses the port too. It stays one file.
  - Not yet through the port: the headset's in-world console, which still reads the controls.
  - Tried: the menu's pictures before and after are the same on a phone's width, and within 2 levels of 255 at a desk's; the fullscreen, bar, item, loading, engine-console and owner's-screen trials pass on the new build.
- `trials/bar-scrolls.mjs` was out of date since kit 0.79.0, which put a held item's presses under the thumb on a touch screen: it no longer expects Fire and Reload on a phone's bar.
- **The local sites are served at this machine's own network address, never a VPN's** (`scripts/lan-address.mjs`: `lanAddress`, `anyAddress`, `waitForLanAddress`; `scripts/serve-local.mjs`; `trials/lib.mjs`; the orchestrator, 2026-11-23). At boot the first address the machine listed was Tailscale's, and the sites redirected to an address the certificate doesn't cover.
  - The address is chosen: a private one (192.168, then 10, then 172.16), never a network's only address (a VPN's /32), never on an interface that is a VPN's, a container's or a virtual machine's by its name.
  - `serve-local.mjs --lan` waits up to 30 seconds at start for one (`LAN_WAIT_MS`), then falls back to what it did before and says so. `LOCAL_HOST` says the address outright, as it already did for the trials.
  - The trials' `HOST` is picked the same way.

- **People's own models: the rule for who is drawn, tested; and a limit on look notes in a room** (SDK `chooseLooks`, `worldDrawsModels`, the `WorldLooks` type, `AVATAR_EVERY_MS`; NSWP-06). No change to what a visitor sees.
  - Who is drawn as their own model is now one function, which presence draws by: nobody in a world that names no format or dresses everyone itself, only the formats a world draws, nobody for a viewer who turned models off, not a person they chose to see simple, and at most 8 at once, the nearest. It has tests for each.
  - `trials/own-models-two.mjs` takes `MODE=none` and `MODE=own`: in a world that draws no models, a named visitor's note isn't sent, nothing is fetched and no row offers models.
  - A room takes a new `avatar` note from one member no oftener than every 3 seconds, and checks a note's signature once, not at every redraw. Before, a member could have everyone in a room check signatures as fast as they could send.

- **`npm run release:prepare`: everything of a release up to the deploy** (`scripts/release-prepare.mjs`; `packages/core/test/release-prepare.test.ts`; names from the orchestrator; `docs/backlog/one-command-release.md`). It never deploys: `release:all -- --go` stays a separate command, on the owner's word.
  - It makes the version pull request (the number under `## Next`, `KIT_VERSION`, the build, the engine script), runs the full gate and merges it. It then builds NSWP's main folder at that merge, vendors the kit into BitPortal and the world template (each gated, each merged the same way), fast-forwards the two main folders the deploy reads, and ends on what `release:all` would deploy.
  - Every step is tested by its exit code, and nothing runs after one that failed. A pull request is merged only at the commit that was gated (`--match-head-commit`), and read back merged.
  - A main folder that isn't on `main` and clean stops it before anything is touched. It works in worktrees of its own.
  - `--dry-run` cuts, builds and gates the version, and only prints the rest.
- **A look of your own, step 2: the kit draws people's own models** (SDK `createLookModels`, `lookBudget`, `ownLookNote`, `showsModels()` / `setShowsModels()`, `arrival.avatar()`, `Member.model`, `JoinOptions.avatar`, `PresenceOptions.looks` / `.avatar` / `.lookModels`, `Presence.showSimple` / `isSimple` / `drawsModels` / `lookInfo()`; core `withoutRequired`, `glbJson`, `lookFacing`; the room message `avatar`; console rows `people-models` and `person-simple`; the setting `models`; NSWP-05, -06, -11). A model stands and turns as a whole for now: walking it is the next step. No world here turns models on yet.
  - In a room, a member who came by name hands the others their signed look note (`avatar:`), at most `LOOK_NOTE_LIMIT`. A receiver believes it only once their pass names the key that signed it. The note is the one the arrival named (`avatar`, read from relays by `ownLookNote`); going plain sends none.
  - A model is fetched by its hash from the viewer's own file hosts (`fetchByHash`), read by `readGlb` against `LOOK_BUDGET` or the world's lower `avatar` limits, and only then handed to Three.js, with VRM's required extensions taken off its list (`withoutRequired`). Off-list, refused or unreadable, the person is drawn as their simple look.
  - It is fitted to its wearer's height (held within the world's `avatar.height`), feet on their floor (1.6 m below their eyes), facing -z (a VRM 0.x is turned the other way, `lookFacing`). Each wearer gets their own copy; the file is fetched once.
  - The kit draws the wearer's mark on a small plate over the model, and their name and picture over its head.
  - A model's materials are drawn without metal, in their own colour and picture: a world has nothing for a metal to mirror, so glTF's default (all metal) would be drawn black.
  - `trials/own-models-two.mjs` is the two-visitor trial: Ada by name with a tiny VRM made in code, Ben a guest, in the Grove as built.
  - At most `LOOK_MODELS_AT_ONCE` are drawn, the nearest first, chosen twice a second.
  - A world draws them where its `looks` (its manifest's `avatar`) names the format and doesn't say `dress: "own"`. A reference world can say it in its config (`avatar`), or on a local address a trial can (`__nswpTrial.looks`).
  - "Show people's own models" (`people-models`, under People, on by default, travels as `models`), and on a person's card "Show as simple look" (`person-simple`), for this visitor alone.

- **A look of your own, first step: the model tier written, and its reader** (core `LOOK_BUDGET`, `LOOK_HEIGHT`, `LOOK_MODELS_AT_ONCE`, `LOOK_NOTE_LIMIT`, `LOOK_FORMATS`, `readLookModel(note)`, `lookHeight(asked, world?)`, `ModelBudget`, `GlbCount.joints` and `.morphs`; manifest `avatar.height` and `avatar.dress`; NSWP-05, "A model of your own"; names from the orchestrator). Nothing draws a model yet: that is the kit's next step.
  - The owner decided, 2026-11-22: heights 0.85 m to 2.55 m, which a world may narrow; VRM and plain GLB; never scripts in a look; a plain warning the first time someone publishes a look; no spring bones in this first round (`docs/plans/own-models.md`, section 6).
  - A look note's `model` tag names the file by its hash (`vrm` or `glb`, https only), with `height` and an optional `thumb` with its hash. `readLookModel` reads them; a note without a model is a simple look.
  - `readGlb` now counts joints (each once) and the most morph targets on any one mesh, and takes a `ModelBudget`. Items are unchanged: their budget sets no limit on either, and still allows no required extension. A look's budget is lower than an item's (1 MB, 12,000 triangles, 24 meshes, 8 materials, 1024 px, 128 joints, 64 morphs) and lets through VRM's own required extensions, never spring bones.
  - `lookHeight` holds a height within the kit's limits and a world's `avatar.height`. A world's limits only narrow the kit's.
  - The manifest reads `avatar.height` (`[least, most]`) and `avatar.dress` (`"own"`), with a warning for anything else. The schema has both.
  - Vectors: `vectors/looks.json` gains `budget`, `heightLimits`, `models` and `heights`.

## 0.83.0

- **Someone else's files are fetched only from file hosts the viewer already uses** (core `FILE_HOSTS`, `FILE_HOST_LIST_KIND`, `cleanFileHost`, `fileAt`, `onFileHost`, `parseFileHostList`; kit `fileHosts()`, `learnFileHosts`, `fetchByHash(sha256, hint)`, `keptElsewhere`, `filesAnywhere()` / `setFilesAnywhere()`; the console row `files-anywhere`; the setting `filesAnywhere`; NSWP-17, "Where a file is fetched from"; names from the orchestrator). Before this, an item's files were fetched from whatever address its maker wrote, so anyone could hold an item in a room and learn the address of everyone there.
  - A file host is an https prefix where a file is at `<prefix><sha256><ext>`, the extension taken from the hint. A Blossom server is one, at its root.
  - The viewer's list is the file hosts their own sign-in address keeps their files on (their kind 10063 list, read by the key they arrived as), then `FILE_HOSTS`, which is `https://grove.bitblocks.network/items/`, where the starter items already are. A guest has only `FILE_HOSTS`.
  - Each host on the list is asked for the hash. The item's own address is used only where it is inside one of those hosts, or where the visitor turned on "Load people's files from anywhere" (off by default). Only off travels: an arriving `filesAnywhere: true` is dropped as the settings are read and never kept, since any world can write a link. On is the visitor's own press, in each place. The bytes are hash-checked as before.
  - Every file of an item goes through it: models, sounds, scripts, things sent out, in every engine. An item kept elsewhere is drawn as its marker, and its Bag card says so and what would fetch it.
  - `createItemStore` and `createItems` take `viewer`, whose own list is used. Left out, the visitor it arrived as.
- **Items in your bag show a bag in their corner; offered ones are greyed** (the console's Bag section; a tile's `mark` and `faint`; the owner, 2026-11-22: "The items that are in your bag in the menu need a bag icon in there corner. If it's not in the bag the it should be grayed out"; `docs/backlog/bag-icon-on-items.md`).
  - In the HUD and the headset console, an item in the visitor's bag, the one in their hand included, shows the console's own bag icon in its tile's corner.
  - An item only offered here is drawn greyed, with a dashed edge. It is still pressable and takeable, since grey means not theirs yet, never unavailable. Its words say "offered here, not in your bag" for a screen reader.
  - Taking one, or putting one out of the bag, changes its tile at once, with the menu still open.
  - Any tile can use the two fields: `mark` (an icon in the corner) and `faint` (greyed, still pressable).
  - Engine worlds have it through the engine script's console.
  - Pictured before and after (`trials/bag-marks.mjs`, the kit's own Bag code with a stand-in bag), at a desk's width and a phone's, and in the near-white "Paper" accent. The console has no light theme.
- **`npm run release:all`'s exit code, checked** (`packages/core/test/release-all.test.ts`; the orchestrator, 2026-11-22). A refusal with `--go` seemed to exit 0. In fact the script exits 1 whenever it refuses, whenever a step fails, and whenever a site doesn't come up on the kit. The 0 was the `| tail` it was piped through answering, not the script; checked by running the refusal both directly and through a pipe. The new test runs the script with `--go` where it can deploy nothing and reach nothing: a stand-in `vercel` that always fails, so it always refuses; a `git` whose `fetch` fails; and a `fetch` that fails. It asserts "Nothing was deployed" and exit 1, and it fails if the refusal exits 0 (tried). The script's header now says how to read its exit code through a pipe.
- **A fade for the jumps the kit makes, in a headset** (`Comfort.fade`, the travelling setting `fade`, `xrInput.jump`, the Moving switch `move-fade`; `docs/plans/seated-mode.md`, 3.4; `docs/backlog/headset-casual-and-intense.md`, "A fade for jumps the kit makes"; names from the orchestrator).
  - For someone moving the casual way, every jump the kit makes for them is a short fade to black, the jump, and back, about 120 ms each way: a headset step, a step back with the stick, and stepping aside on arrival. Nothing is seen to move. Intense keeps the instant cut.
  - The fade is on in casual and off in intense. It can be changed in Moving ("The view fades when you step"), and it travels beside `turn`, `hand` and `narrow` (NSWP-11; the arrival schema and vectors).
  - A world's own jumps (a respawn, a teleporter) get the same fade through `xrInput.jump(fn)`.
  - It is one dark sheet on the camera, drawn last, with no extra pass. The jump is made only once the view is wholly dark, and a second jump during the fade is made in the dark too.
  - Turning a notch stays an instant turn. A door needs none, since the next world's session starts fresh.
  - Engine worlds come later, with the plan's section 4.
  - Tried in the made-up headset by `trials/fade-steps.mjs`: casual made the step at full dark, and the view came back; intense and the fade switched off both cut, never dark.
## 0.82.0

- **The owner's screen: "Who comes in"** (the console section `guests`; core `changeOwnerList` and `isOwnerListAsked`; `signer.guests`; `gate.changeList`; NSWP-10, "The owner's screen"; names from the orchestrator). In the console of a keeper signed in here, and nobody else's, a world's lists can be changed from inside the world.
  - The section says "Anyone can read this list", with how many people are invited and kept out, as read.
  - It offers the people on either list, the people here now, the people the keeper follows, and someone whose key they copied, never the keeper themselves. For each: "Let in" or "Take off the list", in a world by invitation, and "Block" or "Unblock".
  - Each press is one change, asked of the sign-in address with BitLogin's `guests` request, on its own page every time; no standing permission is asked for or granted. What comes back is taken only if it is exactly that list with that one change, by that keeper (the signer client and the gate both check). It is then sent to relays and acted on at once, so someone just let in is let in.
  - With no list found, a second press is needed to start one, and nothing is changed while relays haven't answered and nothing is remembered.
  - In a headset the rows say to take it off, as buying does.
  - The gate gains `keeper`, the signed-in keeper's key or null, and `guests`, who the guest list itself names; the screen needed both.
  - `addGateControls` takes `here` and `follows`. The reference worlds and the engine menu pass them, so engine worlds have the screen too.
  - The writing vectors are now made by the core's `changeOwnerList`. NSWP-10 says a writer may add a `client` tag, which readers ignore and the kit's own writers don't add.
## 0.81.0

- **Places to arrive, so nobody arrives inside someone** (NSWP-01 "Places to arrive"; the owner, 2026-11-21: "We need designated spawn locations in each world with a minimum number set so that the game can always find a clear area to spawn if someone else is there."). Each entry point is a set of places: at least four (`ENTRY_PLACES_LEAST`), eight for a world with rooms (`ENTRY_PLACES_ROOMS`), a metre apart (`ENTRY_CLEAR`), its own spot first, so every door and link naming it still lands there (`entry-places.ts`: `entryPlaces`, `pickEntryPlace`, `checkEntryPlaces`). Arriving takes the first place nobody in the joined room is within a metre of, never where nobody may stand, else the one with the most room. A visitor who joins and finds themselves inside someone is moved to a clear place by presence's new `arrival`: once, soon after joining, never later, never while stepping or turning, only the one arriving, and in a headset the same instant cut a step is. A world that doesn't say its places gets today's step round its spot (`spawnOffset`, now deprecated). An entry point written as one spot works with a ring 1.3 m round it; a world's check warns of it, and fails a set given but too small or too tight. Every reference world has eight places per entry point, and their build checks them. Other engines: `NSWP.entryPlace`, a frame's `nudge` (with `view.moving`), and `entryPlacesLeast`, `entryPlacesRooms`, `entryClear` in `NSWP.kit()`; in Godot an `nswp_entry` marker's `Node3D` children are its places, and `Nswp.place(visitor, least)` picks among them. So that only the one arriving is moved, the hello a member sends on joining now says so (`"first":true`, NSWP-06; `buildHello(..., { first })`; a client that doesn't know it ignores it), and a room marks who joined after this visitor (`Member.joinedAfterYou`). With `arrival` given, the old step apart by session key (which could move someone already standing) stands aside. "Arrive anywhere in this area" is left out of this round.
- **A merge left half done fails the gate** (`packages/core/test/no-conflict-markers.test.ts`; the orchestrator, 2026-11-22: twice a merged changelog still had conflict markers and the gate passed). No text file git keeps may have a line that opens a conflict (seven `<`), closes one (seven `>`), or the line of seven `=` between them (only between them: Markdown underlines a heading with `=`).
- **The console from the first moment, in a world made with another engine** (the engine script; NSWP-09; the orchestrator's go, 2026-11-22). While the engine is still arriving, which can be minutes for Godot's forty megabytes, the visitor already has their console over the crossing's room. It holds Home (or their doors, at home), the world's address, and a line saying the world is still loading, and the key left of 1, or two fingers held still, brings it up as everywhere. Before, there was nothing to press until the world asked for its menu. `NSWP.menu()` now fills that same console in with the world's name, colour, controls and its own Home; it never makes a second. A world that opens its doors without asking for the menu draws its own, so the early console goes as the doors open and never sits over the world's own menu. A page with no room (`data-crossing="off"`) has none. The early Home works before the engine is listening, since the script goes itself. It also works when the engine script is in the page's head, where there is no body yet to put the console in: it waits for one (found by trying it in the Godot example).
- The loading line steps out of the way while the menu is up, where it sat over the sheet's foot, and comes back when the menu is put away.

## 0.80.0

- **"You're in, still loading"** (`controls.setLoading`, `view.loading`; the engine script's `loading(fraction, words)` and `loaded()`; Godot `Nswp.loading`; docs/backlog/game-worlds-kit-gaps.md, gap e, with names from the orchestrator). A world that takes a while to be playable can let the visitor in as soon as there is something to see, then say what it is still loading. A slim line above the bar, and in the headset console's header, shows the world's words ("Loading the arena") and how far along it is, with a line that fills. Where it can't say how far, a short light runs along the line instead. The visitor's menu, the way home and everything else work throughout. The words are plain text, one line, at most 80 characters, shown as text and never as HTML. Only the words are read out to a screen reader, not every percent. In the engine script, `loading()` still fills the crossing room's line while its doors are shut, exactly as before, and goes to the menu's line only once the visitor is in, so a page that never sends a last `loading(1)` isn't left with a stuck line. `loaded()`, or `loading(1)`, ends it. Godot has `Nswp.loading(fraction, words)`; `loading(1.0)` ends it there, since `loaded` is already Godot's signal for `load()`. The engine script's `view()` carries `loading`. Engine `VERSION` 17. Tried in a scripted Chrome by `trials/loading-line.mjs`: the Grove at a desk and a phone's width, and the Godot example.
- **How big a world says it is, for the Airlock** (core `worldDownload`, `DOWNLOAD_WARN_MB` = 50; NSWP-02, "What an Airlock does"). It reads the manifest's `budgets.initial_download_mb`, which was already parsed, and gives the words to show before the visitor crosses: "The world says about 45 MB to download". It is worded as the world's own claim, since nothing checks it. Above 50 MB (spec §10.1) it is `heavy`, and the words add "a lot on a phone's data". Where the manifest says nothing, it gives null and nothing is said. Showing it in the Airlock is BitPortal's.
- A test that no function in the Godot add-on shares a name with one of its signals. Godot then won't load the add-on's script at all, and the world doesn't start. The loading trial found this when a `func loaded()` stood beside the signal `loaded`.

## 0.79.1

- **Fixed: the gate couldn't catch a stale engine script** (`scripts/gate.mjs`; found 2026-11-22, when the bar's arrows reached the kit without the rebuilt `engines/nswp-engine.js` and the gate still passed). The gate ran `build:engine` just before `engine:check`, so the check compared what the gate had just written with itself. Now `build:engine` is not a gate step. `engine:check` builds the script, the Godot add-on's copy, the doorway's frame and the sounds into a folder of its own, and compares them with what is committed, before anything writes `engines/`. A stale committed script, or a stale add-on copy, fails the gate (tried with each). The gate is six steps.
- **The thumb buttons are styled on a site with strict rules** (`thumb-presses.ts`). Their styles were an inline `<style>`, which a strict content security policy refuses (BitPortal's `style-src 'self'`): there the sight and Fire and Reload were drawn as small unstyled text in a corner, and Fire couldn't be pressed. They now use a constructed stylesheet, as the controls do (`hud.ts`), with the `<style>` only as a fallback where a browser has no constructed stylesheets.
- **How to write a world owner's list, in vectors** (`vectors/owner-list-writing.json`; NSWP-10, "Writing one, from one change"; asked by the orchestrator for BitLogin's guest list, 2026-11-22). Eight cases, each a change on the list a writer has: a first list from none; allow; unallow; block; unblocking the last person, which still writes an empty list; a writer whose clock is behind the list it changes, so the new one is dated a second after it; a world `d` with colons in it; and the 500-name limit, refused. Each gives the exact event (tags in order, `d`, content empty), that event signed, and what `readOwnerList` reads back. The kit's own writer, `ownerListTemplate`, now puts the `p` tags in order of their keys, as a reader gives them back, so every writer makes the same note. It made them in the order given before. A writer that doesn't sort fails the `block` case.

## 0.79.0

- **A list copy with two `d` tags is passed over, now in the vectors** (`vectors/lists.json`, `choosing`: `two_d_tags_are_passed_over`; found by the BitGate session, 2026-11-22). `resolveList` already required exactly one `d`, but no vector told that apart from a reader that takes the first. Now one does: a newer, signed copy whose first `d` is the list's, with a second `d` after it, is passed over, and the older copy stands. The case fails if the reader takes the first `d`.
- **Looking up and down, and a held item's presses, on a phone and at a casual desk** (the owner, 2026-11-22: option B, "B, as recommended"). A drag now looks all ways: sideways it turns the visitor, as before, and up or down it tilts the view, within about sixty degrees (`TILT_LIMIT`), coming back level as they walk (`LEVEL_RATE`; `createDragLook`, `dragTurn`, `levelled` in `stroll.ts`). On a touch screen, while something that does something is in hand: a sight in the middle of the view, its first press as a large round button by the right thumb and its second as a smaller one (`thumb-presses.ts`; "Buttons by your left thumb" in the Bag tab moves them), the first sending along the sight. A tap on the view is then a walk, as with nothing in hand: `tap` refuses a touch, so a walk never fires. At a desk nothing changes but the tilt: a click fires where it is made, R reloads, and the bar keeps the 1 and 2 keys. Nothing is added with nothing in hand; the intense way of moving and the headset are untouched. Other engines get the thumb buttons through the same `addItemControls`, and the tilt's numbers through `NSWP.kit()` (`tiltLimit`, `levelRate`), which the Godot addon now follows. `addItemControls` also looks again a few times a second at what is held, so the bar keeps up without a world calling `refresh`.
- **The bar along the bottom slides, with arrows, when it is too wide** (the owner, 2026-11-21: "if the menu bar across the bottom grows beyond whatever screen its being seen on it should have similer side scrolling and arrows as the tabs in the menu"; `docs/backlog/bar-scrolls-when-too-wide.md`). On a phone with tabs pinned to the bar it was already wider than the screen and slid by touch, but nothing said so: a key was simply cut off at the edge. Now an arrow stands at each end, the same ‹ and › as the menu's tab row. A tap on one slides the bar along, and a mouse's wheel over it does too. An arrow with nothing more on its side is left out of sight. The arrows stand beside the keys, never over them, so neither covers a key or takes a tap meant for one. While the bar is too wide both their places are kept, so the keys don't jump sideways as one comes or goes. When the bar fits (a desk), nothing has changed. Fire and Reload still lead the bar, and taking an item up brings the bar back to its start, so they are in sight even if the visitor had slid it along. The bar's keys are now rebuilt only when something on them changes, not for any change in the menu, which had stopped a slide part way. Tried in a scripted Chrome by `trials/bar-scrolls.mjs`: the Grove at 320 and 390 wide (touch) and 1280, with four tabs pinned and the dart blaster in hand. Not tried there: a swipe along the bar. That browser's synthetic swipes move neither the bar nor the menu's tab row, which has always slid by touch.

## 0.78.1

- **A list of worlds dated in the future is left out** (NSWP-08, "Following one"; `resolveList`, `LIST_LIMITS.ahead`; found by the BitGate session, 2026-11-21). Of the copies relays give for a list's coordinate, one dated more than 600 seconds ahead of the reader's clock is dropped before choosing and named in `futureDated`, so a copy signed with a clock a year fast can't stand over every honest newer one. Exactly 600 seconds ahead is still read. The newest of the rest is the list, a tie to the smallest id. The same rule BitGate's lists keep. `vectors/lists.json` has a new `choosing` section: 600 seconds ahead read, 601 left out, a future copy beside a current one leaving the current standing, another key, a bad signature and a tie.
- **The headset console never draws one thing over another** (`console.ts`). A section with a card, buttons and many lines (a door's details: its card, Travel here, Back to every door, and thirteen lines of what it offers) had its buttons drawn over its lines, their words far too big, because the buttons' height went below nothing once the lines took the room. Now buttons have a height of their own, the lines stay the console's usual size, and what doesn't fit goes on another page, shown by a "Page 1 of 4" button beside the others (`pageLines`): a page more, never a smaller sentence. A section's note gets a fourth line before any of it is cut, and a single word longer than its button is cut rather than run past the edge.
- **Room for many sections down the console's side** (`tabLayout`). Past nine, the sections go into two columns, each tab still big enough to aim at and every one a single select away; before, eighteen in one column left each tab shorter than its icon, so the icons touched.

## 0.78.0

- **A Full screen button, and Escape in fullscreen is the menu first** (`fullscreenButton`, `escapeDoes`, `watchEscape`; the owner, 2026-11-21: "a little fullscreen button ... at the top center", and "Escape once should not exit full screen. It should pull up the menu. Escape again from the menu should exit full screen"). On a desk, while the screen isn't filled, a small "Full screen" button sits at the top centre. It is never on a touch screen or in a headset, and it goes once the screen is filled. Pressing it fills the screen and keeps that as what the visitor prefers, as the menu's control does. In fullscreen the kit holds Escape for every visitor, casual or intense, through the browser's Keyboard Lock: the first Escape brings up the menu (and gives back the pointer, moving the intense way), and Escape again with the menu open leaves fullscreen, the menu staying up. Leaving that way changes nothing about what they prefer, as the browser's own Escape doesn't. **The honest limit:** only Chromium browsers (Chrome, Brave, Edge) let a page hold Escape. In Firefox and Safari the first Escape still leaves fullscreen, as the browser insists, and the menu comes up then. In Chromium, holding Escape down for a couple of seconds always leaves, whatever the page does, so nobody is ever kept in. The menu's fullscreen control and the button have a new icon, `full` (four corners); it was the text-size icon. Holding Escape moved out of `fps.ts`, which held it only moving the intense way, into `ui/fullscreen.ts`. Tried in a scripted Chrome by `trials/fullscreen-escape.mjs`, casual and intense.
- **A jump sounds like two footsteps** (`sounds.jumped()`, `JUMP_STEPS`; the owner, 2026-11-21: "play two of our random footstep sounds back to back and slightly louder"). Two of the kit's own footsteps, each its own random shape as footsteps are, 0.09 seconds apart, each at 1.35 times a step's level (about 2.6 dB louder; the loudest is 0.61 beside any other cue, so footsteps stay the quietest sound). A world's own step sound is used where it named one, and silencing steps silences jumps. Landing is unchanged. No sound file is added. Other engines: `NSWP.jumped()`, and Godot's visitor calls `Nswp.jumped()` (it played one step); the engine script's `VERSION` is 16.

## 0.77.0

- **A world by invitation** (NSWP-01 "A world by invitation", NSWP-10 "A world's own lists", NSWP-06 "A world's own rules"). The manifest's `by_invitation` (only exactly `true`) and the owner's allow list in BitGate's shape: the gate opens only for a signed-in key the owner invited, or a keeper; someone signed out is asked to sign in; someone not invited is told so and offered nothing. Blocked beats invited. A list that isn't found, doesn't read or wasn't answered lets nobody in but a keeper. Its rooms show only invited people. Not private: only a sealed world is.
- **The eighth thing a door shows: "By invitation"** (`DOOR_OFFERS`), beside "Paid" at the foot, lit only where the announcement says `["by-invitation"]`, on the owner's word ("Yes, add it"). The tag takes no value; one after it is ignored with a warning. An envelope drawing (`invite`). `NSWP.offers` gives it to other engines.

## 0.76.0

- **How you move, asked once, and kept** (the owner, 2026-11-21: "the first time they enter VR ... ask if they prefer casual or intense mode. And then it should save that setting", and "something similer should happen the first time someone enters the game in 2D desktop mode ... Mobile is always casual"; `docs/backlog/headset-casual-and-intense.md`). A new travelling setting, `headset`: `casual` or `intense` (NSWP-11, core `cleanSettings`, the arrival schema, two vectors). The first time a visitor is in a headset with nothing said or kept, `createXrInput` asks on the console ("Casual: point to step, turn in notches" / "Intense: walk and turn smoothly with the sticks"); the first time at a desk with a mouse, `createFps` asks on the screen ("Casual: click to walk, drag to look" / "Intense: the mouse looks, keys walk"). Put away unanswered is casual. Each answer is then said through every door (the desk now keeps casual as `"0"`, not as nothing), and nothing is said until there is an answer. A touch screen is never asked and never offered intense. The headset switch reads "How you move: casual / intense". The console opens on a section when asked (`show:<section>`, as the flat menu already did), and two long buttons are one column there. A scripted browser isn't asked unless the page's address says `?ask=moving`.

## 0.75.0

- **Fixed: Home stranded a visitor holding an item whose logic was running** (`wayWithoutDestination`). The way home read at most 400 characters of settings while a world may send 900 (`SETTINGS_LINK_LIMIT`); holding the dart blaster with its script running made them 435, so the Airlock took the way home for a mistake and showed its own page with no way out. Found live by the owner, 2026-11-21.
- **A world owner can keep someone out** (NSWP-10, "A world's own lists"; NSWP-06, "A world's own rules"). The owner's block list is a signed note in BitGate's shape (kind 30078, `d` `nswp:governance:user-deny:v1:37300:<key>:<d>`), read in core (`readOwnerList`, `resolveOwnerList`) and held to BitGate's own 55 examples, copied unchanged into `vectors/governance-lists.json`. It counts only when signed by the world's own manifest's `keepers`. Someone on it is stopped at the gate ("The owner of this world has asked you not to come in"), blocked beating a receipt, and let go from every room that keeps the rule the moment their pass checks out. A keeper is never kept out. A list that can't be read stops nobody, and is asked for again soon. Anyone can read the list, by the owner's decision.
- **Two words in a world's manifest** (NSWP-01): `keepers` (one to four keys) and `named_only` (only exactly `true`: the world's rooms show only people whose pass checks out, and a guest is told to sign in before joining). Core `accessFor` gives both; `KEEPERS_MOST`.
- **Rooms take a world's rules from the page's gate** (`pageRules`; `RoomSession.setOwnerBlocked`, `namedOnly`; `presence.rulesChanged`), so a Three.js world and a world made in another engine get them with nothing to wire.
- `nswp sign-world-list <block|allow> <world> [people…] --key-file <f>` signs an owner's whole list. Publishing it is `nswp publish`, and for a real world its owner's word.
- A world's gate setting in the reference worlds is `gate` (was `paid`), on where `world.json` names `access`, `keepers` or `named_only`. The Foundry's switch is `NEEDS_GATE` (was `PAID`). No reference world says any of them.
- `trials/owner-lists.mjs`: three visitors on the stand-in relay.
- The manifest's schema no longer refuses an `access` that isn't a list, which the core takes with a warning (schemas never refuse what the core accepts).

## 0.74.1

- **One place to start** (`docs/start.md`; `docs/backlog/landing-02-get-started.md`): for someone, or some agent, who has never seen any of this: what a world is, the three ways in, the template step by step with every command run, how a world is announced (and that `--yes` is public and permanent) and checked, and where each next thing is written. A test keeps its links real and its publishing step out of the commands to copy. BitPortal shows it on a page of its own.

## 0.74.0

- **A paid world's gate in any engine** (`NSWP.gate()`, the `gate` event; in Godot `Nswp.gate()`, `gate_changed`, `gate_open()`, `gate_press()`; `docs/other-engines.md`, "A paid world's gate"). The same gate as a Three.js world's, from the kit's own script: it asks what the visitor holds, shows what is for sale, and puts `gate-buy` in the kit's menu. The engine draws the gate and stops the visitor at it. The engine script's `VERSION` is 15.
- **The Foundry can have a gate, and has none.** Its example draws a gate across the way and calls `Nswp.gate(false)`; the build stops if `PAID` in its code and its `world.json` disagree. `trials/front-room-godot.mjs` walks it against the selling service's sandbox.
- **Fixed: a gate begun before the visitor's sign-in address was named didn't notice it for five minutes** (`front-room.ts`). A world made in another engine starts its gate in that order, and a web world built on the kit has the same code, so either could have kept a visitor who held a pass at the gate for minutes. It now looks again every few seconds, ten times, and listens to the signer from the moment there is one.
- `trials/front-room-lib.mjs`: what the two front-room trials share.
- **A door's details in the menu, with "Travel here"** (SDK `addDoorControls`, `MenuDoor`, `vouchedWords`; `docs/backlog/doors-03-details-and-travel.md`). The owner, 2026-11-21: "in the menus doors need a details section like the items with this same info and a travel here button." A door is chosen from the list as an item is: its card says its name, its address in full and, where the page checked, whether its site vouches for it (in the Airlock's words); under it, what its world offers, the same twelve lines in the same words as the tiles beside the door; and one button, "Travel here", which calls the page's own way through the door, so it goes through the visitor's Airlock and every check a door does. The reference worlds' Travel tab uses it.
- **A line in the menu: something to read, not to press** (`kind: "line"` in `ui/model.ts`, drawn by `ui/hud.ts` and `console.ts`). An icon, a whole sentence and whether it is so. It never answers a press (`run` refuses it), is never focused as a button, never goes on the hotbar, and the headset console draws every sentence whole, wrapped, smaller rather than cut. General: not only for doors.

## 0.73.0

The front room: the first thing in the kit that asks a visitor to buy. No world of ours is paid.

- **A world says it is paid by naming what it is entered by** (NSWP-01, "A paid world"): `access`, the coordinates of its listings, in its announcement (`["a", "30078:<key>:<name>", "", "access"]`, one for each) and in its own manifest, inside the world's entry. A world that names none is free, exactly as before. A listing counts only where its seller is the world's own key; any other is left out with a warning. `World.access` is now a list (it was one coordinate of any kind, which nothing read); core `accessFor`, `cleanAccess`.
- **A listing can be read and shown** (NSWP-10, "A listing"; core `readListing`, `termWords`, `priceWords`; `vectors/listings.json`): its name, its price, and how long it lasts from `nswp:term`. Refused, with the first reason: signed by someone other than the seller in its coordinate, a signature that doesn't hold, not for sale, a price or a term that doesn't read, a service whose receipts the kit doesn't believe, under 500 sats, or a price divided by shares (which are still not in force).
- **The gate** (NSWP-10, "The front room"; SDK `createPaidGate`, `worldGate`, `addGateControls`), the `soft` kind only. A world puts it where it likes, and everything before it is free. It asks `signer.have` as the world loads and opens, saying nothing, on a receipt `readReceipt` believes: for one of the world's own listings, the visitor's own, not run out. Otherwise it shows what is for sale and one control, `gate-buy`, that calls `signer.buy` at their press. It fails closed and says why. Signed out, the control offers sign-in first. In a headset it says to step out.
- **A pass for a time closes the gate at its end:** a notice, two minutes, then the front room, with no page loaded again. (The owner's decision, 2 in the plan.)
- **A receipt taken back shuts the gate.** The service that signed it is asked every five minutes at most; out of reach, a receipt found good within the last day stays good (the owner's decision, 9). A paid world that draws no items is served with rules that let it reach that service by name.

- **A listing's name is one line, and a carriage return ends a line** (`cleanListing`). It let one through where the selling service refuses it. That function is the one place the rule for a listing's coordinate is written, and a test fails if the pattern is written again.
- **For a reader of the core:** `World.access` is a list of listings where it was one coordinate, and `WorldInput.access` takes either. `paidWorldReaches` says what a paid world's page may reach for the taken-back question (the issuer's address, by name), and nothing for a free one.
- **A door says "paid" only where a listing is named** (`worldOffers`). `access` is a list now, and an empty list, or one with nothing in it that is a listing, is a free world: its door says nothing of paying.
- **The Gallery can have a gate, and has none.** `paid` in a reference world's settings says where one would stand; it is made only where the world's own `world.json` names listings, and none does. A test fails if any world here is made paid. `__nswpTest.gate()` says how a gate stands, for a script, and can open nothing. `trials/front-room.mjs` walks one against the selling service's sandbox, with a stand-in for the sign-in address.

## 0.72.0

- **A door shows what its world offers: seven small tiles by its frame,** lit for what the world's announcement says and dim for what it doesn't say (`createDoorOffers`; `createPortalGate` takes `offers`). A headset, people, voice, items, saves, scores and achievements, paid to go in. Asked for by the owner on 2026-11-21: "useful icons that poll the world's features ... lit up or dark if not supported. And when the user hovers over one it should display in game text explaining what that icon means."
- **Pointed at, a tile says what it means, in the game:** in the card over the buttons on a flat screen, and in front of the door in a headset. A dim one reads "It doesn't say ...": the announcement is silent, which is not the same as the world not doing it.
- **A door never asks its destination.** A reference world's door is told what its neighbour offers by the build, from that neighbour's own settings, and the build stops if the two disagree, as it does for a door's kind of place. A world that holds its destinations' announcements may read them with `worldOffers`.
- **For other engines:** `NSWP.offers(world)` hands out the same list and drawings. The Godot doorway doesn't draw them yet.
- The reference worlds' doors light what their neighbours' settings say as soon as this is released. Their announcements on relays say less until they are signed and published again, which is the owner's word.

## 0.71.1

- **A world can say four more things about itself in its announcement:** `saves`, `scores`, `achievements` and `tips`, beside the capabilities it could already name (NSWP-01, "What a world offers"). Each is a claim, like the rest, and a client that doesn't know one ignores it.
- **`worldOffers(world)`** in the core reads an announcement into twelve plain lines: seven a door will show (a headset, people, voice, items, saves, scores and achievements, paid to go in) and five more for a door's details. A line is on only for what the announcement says in so many words; what it doesn't say reads "It doesn't say …", never "it doesn't". Nothing is drawn with it yet: the icons on a door are the next change. Asked for by the owner on 2026-11-21.
- The reference worlds' own settings now say what they really offer (voice, looks, items; and for the Arcade saves, scores and achievements). Their announcements on relays are unchanged until they are signed and published again, which is the owner's word.

## 0.71.0

- **A least distance between two doors: 2.5 metres between their middles** (`DOOR_SPACING`, beside the doorway's own sizes). Asked for by the owner on 2026-11-21: "Let's make sure there is a minimum distance separation between each door." It is what keeps two doors' frames, signs and marks from running into each other; which door a press takes is still settled by what is pointed at. `doorRow`, `doorArcStep` and `doorsOnArc` lay doors out by it, and `doorsTooClose` says which two are not. The same number is given to other engines (`doorSpacing` in `kit()`, and in the Godot addon). Every reference world already kept to it; nothing a visitor sees has moved yet. BitPortal's room, which stood its doors 1.8 metres apart, follows in its own change.
- **A Bridge test no longer depends on how busy the machine is.** It counted on six requests landing inside one second.

## 0.70.2

- **A browser that takes a door itself is handed what the visitor carries** (`window.nswp.navigate(dest, carried)`). It was handed the destination and nothing else, so a visitor crossing in such a browser would have arrived without their settings, their room, or word that they were in a headset. Found by the session building BitBrowser, before any browser existed to show it.
- **The browser's plan (`browser/spec.md`) says what a browser never contains:** no wallet, payment, receipt or share code; no signer and no key; no address with special powers; nothing that reads or shows whether something is paid for. Decided by the owner on 2026-11-21. The kit declares no identity on the bridge and looks for none.

## 0.70.1

- **Four shares at most, where it said six** (`SHARE_LIMITS.most`), the seller's among them. Asked for by BitUnlock's session before anyone built to six: each share is a payment fetched from that person's own lightning address, any one of them being down stops the whole sale, and what can go astray in a payment cut short grows with every one. Still written down and not in force.
- **Two right plans for one listing and one client** (NSWP-10, "Shares"). The selling service pays only someone who has told it, signed by their own key, where to be paid; where it can't pay the client named, that share is the seller's. Whoever checks a plan against a listing takes either answer and nothing else.

## 0.70.0

Shares: written down, tried, and not in force.

- **How a price is divided between several people** (NSWP-10, "Shares"; core `readShares`, `splitPrice`). A seller writes one `nswp:share` on a listing for each person: who (a key, or `client` for whichever client brought the buyer), how many parts in ten thousand, and a word for what it is for. Each other person is paid their parts, rounded down; the seller is paid what is left, and the selling service's charge comes out of the seller's part only. Six at most, no payment under 10 sats, smallest paid first and the seller last.
- **Nothing pays a share.** A listing is still paid to its seller whole. The owner asked for this to be built and tried and left switched off. `vectors/shares.json` holds the examples the selling service, the sign-in address and the kit are each checked against before anything is switched on.
- **The reference worlds' test hooks hand over the page's own signer** (`__nswpTest.signer()`), so a test can ask for a purchase before any control does.

## 0.69.1

- **A listing's name may be as long as BitUnlock allows** (256 characters, not beginning with a colon; it was 200). A listing with a longer name would have sold there and had its receipt refused here. Found by BitUnlock's own session reading the kit's check, which it otherwise confirmed field for field.

## 0.69.0

Tips, and the first of buying.

- **A tip, from a person's card.** Select someone who came by name, "Send … a tip", and one of three amounts (21, 100, 500 sats). The world says who and how much and nothing more (`signer.tip`): the visitor's sign-in address finds that person's lightning address in their own profile, shows the name with the address beside it, and pays at their press. Nothing is owned afterwards and nobody takes a share.
- **"Tip this world",** in Travel, where the world's own `/.well-known/nswp.json` names an address for tips (`tip`, a new field; `world.json` gains `tip`). The sign-in address reads the address from that file at the world's own address. No reference world names one yet.
- **`signer.buy(listing)` and `signer.have(listing)`** (NSWP-10, "Tips, buying, and receipts"). The sign-in address runs the purchase and keeps the receipt; a world never signs as the buyer. What comes back is checked here whatever else checked it.
- **`readReceipt`** in the core: one check of a selling service's receipt, the same for every world. Signed by a service on the kit's list (BitUnlock, by the key in its own signed policy; the list is frozen, and not a world's to add to), in the form the kit knows, for the listing asked about, the visitor's own, not run out.
- **"Your purchases, at …"** in the You tab, where the visitor's client can show the sign-in address's panel (`mode: "library"`).
- Nothing in the kit sells anything yet, and nothing treats a bare payment as a purchase.

## 0.68.0

- **"Your files, at …" in the You tab,** where the visitor's client can show the sign-in address's panel (`filesAction`): their own file browser, opened over the world (`mode: "files"`). The world sees none of it: a world is handed a file only when the visitor picks one for it. Hidden where there is no panel.
- A panel can also be asked for at the visitor's wallet (`mode: "wallet"`). Nothing in the menu asks for it yet: their account page leads there.

## 0.67.0

A world can offer a file to be saved, and ask to be handed one.

- **`signer.saveFile({ name, type, bytes, private })`** offers the visitor a file to keep among their own files, which their sign-in address keeps on servers they chose. They are shown where it would go and it is saved only at their press there (NSWP-10, "Asking the person": `file-save`, `file-saved`). Private, sealed so only they can read it, unless the world says otherwise.
- **`signer.pickFile()`** asks them to hand this world one of their files: they browse their own, choose, and say yes (`file-pick`, `file`).
- **A world gets two dialogs and nothing else.** It can't list their files, can't save without a press, and reads back what it saved only by asking.
- **What crosses is tidied on the way** (`files.ts` in the core): a name with no path and nothing unseen in it, a type that is only a media type, bytes up to 25 MB, and an address passed on only for a public file and only when the hash in it is those bytes' own.
- Nothing in the reference worlds saves or asks for a file yet.

## 0.66.0

Deleting your own post, from inside a world.

- **Each of your posts in "My public feed" has a Delete.** A deletion is a careful kind, so the world's signer signs none on a world's word: it is put to you at your sign-in address (`signer.propose`, the first use of "Asking the person"), which shows what it is, in its panel where your client has one. On your yes the world checks what came back, sends it to the relays your posts go to, and takes the post out of the list. On your no nothing is sent and the post stays.
- **It says what a deletion is worth.** "Deleted: 3 relays were asked to drop it. A copy kept somewhere else may remain." And where you write, "it can't be taken back" is now "deleting it later only asks relays to drop it: copies may remain".
- `FeedOptions.remove`, `UiFeed.remove`, `FeedView.removable`, and `RoomNotes.propose` for a client's own room. With no `propose` there is no Delete.
- Not in a headset: the page that asks you can't be seen from in one, and the post says so.

## 0.65.0

A world can ask to be paid.

- **`signer.pay(invoice)`** asks the visitor to pay a Lightning invoice the world made, on their sign-in address's own page, like `propose` and `wallet` (NSWP-10, "Asking the person": `pay`, `paid`). The sign-in address shows the amount and pays at the visitor's press; the world learns that it was paid and nothing about their wallet.
- **A payment's proof is checked.** `paid` may carry a preimage; the kit says whether it really is this invoice's (`proven`). New in the core: `cleanInvoice`, `invoicePaymentHash`, `provesPayment` (`invoice.ts`), which read a BOLT 11 invoice only as far as its payment hash, and are tested against the specification's own examples.
- Nothing in the reference worlds asks for a payment yet.

## 0.64.0

Asking the person: careful kinds and a wallet, put to the visitor on their sign-in address's own page.

- **`signer.propose(note)`** puts a profile (kind 0), a deletion (5) or a relay list (10002) to the visitor themselves. The signer signs none of these on a world's word and still doesn't: it answers `asking`, the world has the sign-in address's page shown (its panel in a client that has one, its window otherwise), and the note is signed only at the visitor's press there. What comes back is checked: signed by who is signed in here, exactly what was put to them, marked for this world.
- **`signer.wallet()`** asks for a wallet connection for this world the same way, and resolves with a Nostr Wallet Connect address or null.
- New words in NSWP-10 ("Asking the person"): `propose`, `wallet`, `asking`. `PROPOSE_KINDS` is a closed list, and who someone follows is not on it.
- Nothing in the reference worlds uses either yet. BitLogin's half is built and not yet live; a signer that doesn't know these says nothing, and both resolve null after a few seconds.

## 0.63.1

- **"Your account, at …" in the You tab,** where the visitor's client can show the sign-in address's panel (`accountAction`). It asks the client for the panel at the account's own pages (`mode: "account"`): other accounts, the lock, the password, recovery. Hidden where there is no panel: a world shows none of that itself.
- **The words about signing in are true either way.** "In a window of its own" is no longer said where it may be a panel: "Signing in is done by bitlogin.network, which asks you itself: this world never sees a password."

## 0.63.0

Signing in without a window, in a client that keeps the screen.

- **A world in its client's frame asks the client for the sign-in address's panel** (`client-frame.ts`, `signer.unlock()`). A window opening gives up a filled screen, so signing in threw a visitor out of fullscreen at every new world. Where the client says it can show the sign-in address's own panel over the world (`signIn` in its answer about the screen), and that is this world's own signer's address, the world asks for it at the visitor's press (`{ nswp: "sign-in", mode, menu }`) and opens no window. Everything that used to open the window goes this way: the Sign in row, a post, "this world needs your say" for following and messages.
- **`signer.panel`** says whether `unlock()` will show a panel rather than a window, so the words are right ("bitlogin.network is asking, here").
- **The menu steps aside for the panel and comes back** (`ui/hud.ts`). It says where it is, so the client can draw the panel in its place, closes while the panel is up, and opens again at the same tab when the panel goes.
- **The window is the fallback, as before:** outside a frame, in a client with no panel, for a signer at another address, and for the rest of a page once a panel failed to come up (said in the world: "Press that again, and a window opens instead").
- The world never frames the panel and never sees into it: whether the visitor said yes is asked of its own signer, as it always was (NSWP-10, "The window, and a panel in its place").

## 0.62.0

A world in its client's frame asks the client for the screen.

- **The Fullscreen control works in a world shown inside a client** (`client-frame.ts`). A world in a frame can't fill the screen itself, and in 0.61.0 its control simply wasn't there. It now asks the page above it, at the visitor's press, and that page says back whether the screen is filled: so the same control, the same words and the same preference decide, in a frame as anywhere. A visitor who prefers a filled screen has it at their first press, as before.
- **A world says it came up** (`{ nswp: "here" }`), as it loads. A client that shows worlds in a frame can then go to one the ordinary way if it doesn't come up there, and knows where to come back to.
- Outside a frame none of this does anything: a world opened as a page of its own is exactly as it was.

## 0.61.0

A trial of a filled screen that stays filled from world to world.

- **A reference world may be framed by the client it sends its visitors through,** and by nobody else (`frame-ancestors 'self' <the client>`; it was `'self'`). That is what lets a client keep one page on the screen and show each world inside it, so a filled screen is not given up at every door (protocol/02-doors.md, "A client that keeps the screen"). BitPortal tries it at `/shell/`. A trial, for the reference worlds: nothing else about a crossing changes, and a world opened the ordinary way is as it was.
- **An item's locked box starts in a world that is shown in such a frame** (`itemBoxCsp(client)`). A page says who may be above it all the way up, and the box named only its own world: inside a client's frame it would have been refused, and items would have been shapes there. A world that lets its client frame it serves the box letting that one client be above it too. What the box may reach is unchanged: nothing.
- **A browser made for this is asked to take a door before a headset session is ended** (`window.nswp.navigate` in `portal.go`). The session was ended first, which took from such a browser the managing of it.
- **The Foundry's room may use a microphone.** Its page still said nobody's could be used there, from before a world made with Godot had rooms.
- The local server names local copies beside real addresses in what a page may hand on to the sites it frames, as it does in a page's content rules.

## 0.60.0

What is in your hand goes with you, and a blaster with more to it.

- **What a visitor holds goes through a door with them.** It is one of the settings that travel (`holding`): the item, the colours they chose, and the hash of its script if it was running. Since a link can be written by anyone, the thing is taken in hand on arriving only if it is in the visitor's own signed bag, and its logic runs unasked only if it is the very script the link names. Put away by their own hand, it stays away. A site also keeps what its visitor last held there (`nswp:holding`), so it is in their hand when they come back.
- **A thing's card holds what there is to do with it.** In the Bag tab, taking it in hand or putting it away, what it does, its colours and its details sit beside its picture, where the card was empty (`UiCard.acts`). On a narrow screen they go under it.
- **A pose stays** (`isPose`): an animation whose name begins `pose` leaves the thing as it ended, until another pose is played. Anything else is a moment, played over the pose. In a world made with Godot too.
- **A little spread:** `item.send(name, { spread })` throws what is sent out off its aim by up to that many radians, at random. Worked out once and told to the room as where it went, so everyone sees the same flight.
- **The other mouse button aims and stays aimed:** pressed again, the sight comes down. It used to have to be held.
- **What is in the hand sways with the visitor's steps,** a little, in pace with their footsteps. It moves no shot: where a thing is aimed is worked out from the view. Not while aiming along it, in a headset, or with motion off (`presence.heldBob`, for another engine to add).
- **The dart blaster:** its darts go nearly three times as far (as fast as the kit lets anything be sent), no two quite the same way, and its magazine holds the five it fires: each shot takes the top one and pushes the rest up a place, and a reload fills it. Its model and script are new, so it is signed again; the old files are kept for the bags that name them.
- An item's script may ask for eight animations a second, where it was four: a shot and a reload together are three.
- Settings on a link may be 900 characters, where they were 400: what is held is an address and a hash.

## 0.59.2

- **A page that finds it has been updated asks for itself afresh before it loads again** (`reloadAfresh`). A plain reload keeps the headers a browser first had with a page whose HTML hasn't changed, its content rules among them; asking for the page outright replaces that copy, so the page that then loads is under the rules its site sends today. With the mark every page now carries (0.59.1), a change to a site's rules reaches returning visitors either way.
- **Catching a lantern in the Arcade is heard:** the kit's own sound for taking hold of something. A reference world's scene can play one of the kit's sounds for a moment of its own (`kit.sound`), at the visitor's own volume.

## 0.59.1

Items that load every time, and a menu the arrow keys go along.

- **Returning visitors were kept under a world's old content rules, and so couldn't fetch items.** A host says "not modified" for a page whose HTML hasn't changed, and a browser then goes on using the headers it first kept with that page. 0.58.0 let every world fetch what visitors carry by changing a header and nothing else: so anyone who had been to a world before went on being refused, however often they reloaded, while a browser that had never been there was fine. Seen on the live sites in the owner's own browser. Every page a build writes is now marked with the kit and with everything it is served with (`stampPage`), so a page changes whenever its rules do. This release's pages differ from the last, which puts right everyone caught by it.
- **Nothing that failed to load is remembered as gone.** A model, sound or script that didn't come was kept as missing for the rest of the visit: a plain frame in the hand, a letter in the bag. It is asked for again a few seconds later, and a picture that can then be drawn is. A file that came and failed its check is still refused for good. A fetch is no longer waited on for ever.
- **The Bag tab follows what is in the hand.** After Put away it went on offering Put away, and said "You are holding nothing" at each press. It now changes with what is held, however that changed.
- **Taking something in hand says so while it happens,** and holds are done one at a time, in the order asked: a second press made while the first was still fetching could leave the tab and the hand disagreeing.
- **Left and right go along the menu's tabs,** from anywhere in the menu that has no use of its own for them. Home and End go to the first and last. The Tab key stops once on the strip, at the tab that is up.
- **The wheel slides the tabs from anywhere on the strip,** the arrows at its ends included.

## 0.59.0

A world must have the picture its doors show, and a world made with Godot can take one.

- **A world's 360° picture is required** (decided by the owner): a `pano` for a place that can be stood in, or a `flat` for a place that is only a web page. `nswp sign-world` won't sign an announcement without it (`doorPictureOwed`), and the reference worlds won't build without one. A reader still refuses nobody: a world made before this, or a site that never announced itself, is drawn with the placeholder as before.
- **A world made with another engine can take its picture.** From its page, `await NSWP.capturePreview(2048)`. The engine takes six square views from where a visitor arrives and the kit paints them into one picture (`NSWP.previewViews`, `NSWP.previewFaces`). The Godot addon does its part by itself, leaving out other people and whatever anyone carries (`Nswp.NOT_IN_PREVIEW_GROUP`, `preview_taking`).
- **One painting for every picture.** What turned six views into a panorama was inside `capturePanorama`; it is now `paintPanorama` (`panorama.ts`), used by a Three.js world's capture and by another engine's alike.
- **The Foundry has its picture,** so a door to it shows the place. Its announcement names it and has to be signed and published again.
- `npm run previews -- --only <name>` takes only the named worlds' pictures and leaves every other hash as it is.

## 0.58.0

Items in every world, and one press anywhere to go back into a headset.

- **A world has items unless it turns them off.** A world that says nothing about items now lets them work (`allowed`), where it used to have none: decided by the owner. A world turns them off by saying `"items": "none"`, which its announcement now carries as an `items` tag. A rule nobody knows is still read as `none`, never as allowed. So every reference world, the template and a world made with Godot draw what visitors hold with nothing added to them.
- **What that changes for a world's page:** a world that draws items fetches their files from wherever their makers keep them, so its page may reach any `https` address (each file is checked against its hash before it is used), and it serves the locked box an item's logic runs in. That was so for the Grove and the Foundry, and is now so for every world that hasn't said `none`.
- **A door says only what isn't ordinary.** "Items are part of play here", as before; "No items here" for a place that turned them off; nothing for a place that only allows them. It used to say "Items work here".
- **A presence with no item store has no items** (`createPresence` without `items`): its rule reads `none` whatever is said or left unsaid, since nothing could be drawn. So a place built without one, like BitPortal's home, is as it was.
- **A world that can't draw items should say so.** One built from the kit's parts without an item store, or a Godot world without `NswpItems`, draws nothing carried whatever its announcement says. `"items": "none"` keeps its doors honest.
- **After a door, a press anywhere takes a visitor back into VR.** A browser ends a headset session when the page changes and starts one only on a press, and none hands a session from one site to the next: that can't be changed from a page. What was asked was to aim a controller at one button on the browser's flat panel. Now the whole page is the button: a press anywhere on it, with a controller, a hand, a finger or any key. "Look around on this screen" is the one other thing there. (`ui/headset.ts`)
- **The same in a world made with Godot,** which only said where the control was.
- **A headset browser's own Enter VR control is given the world to start,** where it has one (`offerSession`): so there is a way in that is in the same place in every world.
- **A browser that does carry a session over is heard from the moment the page loads.** The kit listened only once the world was built, which is after a browser says it.
- The press that goes back into a headset is not also taken to fill the screen: a browser gives one press to one thing.

Not tried in a headset: none of the above. It was built against what browsers document and what the Quest's is reported to do.

## 0.57.1

- **A thing whose model can't be fetched has no picture in the bag,** and is shown by its first letter and its name. It was shown as a bare wire frame of its size, which is what a world draws in a model's place and is no picture of anything.

## 0.57.0

A better bag, and a larger menu.

- **A bag shows the things in it:** each item drawn from its own model, side by side (`kind: "tile"` in the controls model; `item-preview.ts`). Nobody makes a thumbnail, and what is shown is what would be in the hand, in the holder's colours. The page draws them, so the bag is the same in a world made with Three.js and in one made with Godot.
- **The thing chosen is at the head of the tab, large and turning, with Hold straight under it.** Before, choosing a thing put its Hold button third in a list under two rows of housekeeping, and on a phone that was out of sight: it looked as though choosing did nothing. Housekeeping (the switch, Look again, putting one in) is last now. The tab opens on whatever is in hand.
- **Where a thing can't be held, the tab says so where the button would be, and why:** "Can't be held here: The Gallery doesn't have items". Before, there was no button and no reason.
- **An item with logic of its own says so on the button:** the second press, which lets it run, reads "Let it run, and hold…". The words that explain it used to be only in a line at the side that a phone's menu covered.
- **The menu is larger at a desk:** 780 wide where there is room, up to three quarters of the height, with rows two abreast. On a phone it is a little taller.
- Rows are drawn in the order they are added, and swatches or tiles that come together are one strip or grid where they were put.
- **A tap's aim belongs to the press, not to a moment.** 0.56.0 timed it on the clock, a second and a half; with the page under more load that still ran out, and the thing went to the middle of the view. Now the next thing the item sends out takes the aim, and the next press of any kind replaces it.
- The engine script is larger again (about 2.3 MB before the server squeezes it): it carries a renderer for the bag's pictures.

## 0.56.0

Items between people, in a world made with another engine. And two faults found on the way, fixed for every world.

- **In a Godot world's room, items work between people:** what someone holds is seen in their hand, in their colours; what it sends out is seen by everyone and lands in the same place for each; a hit counts, with the mark for whoever sent it, health for whoever it reached, and a bar over their head for the others; one person's items can be muted. The engine's items now go through the same presence a Three.js world's do (`engine-presence.ts`), so none of this is new code: it is the code that was there.
- **A dart sent from close by reached its target twice.** A thing is said to a room twice, 90 milliseconds apart, because the channel doesn't try again. One sent from under about two metres had arrived and gone before the second saying, which then counted as a new thing: two hits, and two of someone's health, for one dart. In every world since 0.53.0. Each thing is now remembered by its sender and number for as long as a second saying could come.
- **On a device drawing few frames a second, a tap sent its thing to the middle of the view** and not where it was pressed. How long a tap's aim lasts was counted in frames while the item's own logic answers from its locked box in real time. It is counted on the clock now.
- **An engine is given a long frame's flight as the curve it was** (`via` in a thing's `test`): the places it passed, a few hundredths of a second apart. Tested as one straight line, a thing landed a third of a metre from where the others saw it land, on a device drawing five frames a second.
- `NSWP.itemsInfo()`, for tests.

## 0.55.0

Other people, in a world made with another engine.

- **A world made with Godot has a room** (`NswpPeople` in the addon; `NSWP.people`, `figure` and `board` in the engine script; [docs/other-engines.md](docs/other-engines.md), "Other people"). Join from the bar, and whoever else is there is seen and heard: the kit's own figure for each, their name, what they write over their head and in chat, their voice from where they stand, the list of people and a card for each, muting and blocking. Two people who arrive in the same spot step apart.
- **None of it is written twice.** The code that keeps track of people in a Three.js world now also says what it is drawing (`drawn()` on a presence), and runs unchanged for an engine on a scene with nothing in it to draw. The engine is handed each figure as shapes and each flat thing (a name, a picture, written words) as a picture, and draws them.
- **One call a frame for everything** (`NSWP.frame`, now in `engine-world.ts`): items and people each add their share. In Godot any number of nodes may ask in a frame, and the page is asked once.
- **The kit's metal for Godot can thin out** (`opacity` in `gate/alloy.gdshader`), so someone standing very close never fills the view.
- `three.ts` is three files: people (`presence.ts`), the room's part of the menu (`room-controls.ts`, which asks a presence and never a renderer), and the rest. Everything it exported, it still exports.
- Not in Godot yet: what other people hold and send out, a screen someone shares, and any of this in a headset.

## 0.54.1

One sign-in, however you came.

- **A world opened by its own address now offers the same sign-in as one reached through a door** (`configure({ defaultSigner })`; `signer` in `NSWP.start`; `nswp/signer` in a Godot project). Until now the row "Sign in, at bitlogin.network" was there only for someone who had come through a client's door in that same tab. Anyone who opened a world from a bookmark, a shared link or a phone's home screen got the older row instead, "You are a guest here. Sign in", which took them by the crossing's room to their client's sign-in page, asked them to open the sign-in window there, and brought them back still a guest in the world, to be asked again. That was found on the live sites, in every world, on 2026-11-20, after the owner couldn't sign in on a phone.
- The reference worlds and the Foundry name BitLogin's. A visitor a client brought still signs in where that client says, and a client that names no signer keeps its own way.
- A world opened directly no longer loads a signer page from beside its Airlock that isn't there (it was a 404 at the reference client).

## 0.54.0

Items in a world made with another engine, and one item for every world.

- **Items work in a world made with Godot** (`NswpItems` in the addon; `NSWP.items`, `frame`, `model`, `itemTap`, `itemUse` and `itemSecond` in the engine script; [docs/other-engines.md](docs/other-engines.md)). The Bag tab, taking something in hand, its locked box, the blaster's darts with their arc and trail, sticking and letting go, the counter, a holder's colours, a tap or click that fires where it was pressed, and aiming along the sight. Everything that isn't drawing is the same code a Three.js world runs: the engine draws, and says what a dart ran into. A dart sticks to anything with a collision shape.
- **For one visitor by themself, for now.** A world made with Godot has no rooms yet, so nothing reaches anyone there and nobody sees what is held. Hits, health between people and muting come with rooms.
- **One reader for every model** (`readGlb`, `measureGlb` and `MODEL_BUDGET` in core): a model is read, checked and counted before any engine is handed it, and one that names a file outside itself is refused. A material named `tint_<slot>` is a holder's colour as well as `tint:<slot>`, because some tools won't write a colon in a name.
- **`nswp make-item thing.glb --title … --host …`:** describes an item from a model made in any tool. It reads the file as every world will, measures it, finds the colours it leaves to its holder, names it by its hash, and says plainly why a model that wouldn't be drawn wouldn't.
- **Making an item in Godot:** `addons/nswp/nswp_item_model.gd` writes any scene out as the one file an item's model is. Made there, held in a Three.js world, and seen by someone else there in its holder's colour: there is nothing to convert.
- The Foundry says its visitors' items are allowed, and serves the locked box. Its announcement is signed again; not published.
- The engine script is larger (about 1.4 MB before the server squeezes it), since the flight of a dart is the kit's own.

## 0.53.0

How the blaster feels, and how someone is shown.

- **Health, shown the kit's way:** a pill in the look of the kit's other controls and the world's own colour, low in the view, with a block for each of what someone has and the next one filling as it comes back. The edge of the view reddens for a moment when something reaches them. With none left their view breaks up, their figure blinks to the others, and it says "Tagged out" until it is back. Nothing flashes in a headset, or for anyone who asked for stillness.
- **Health comes back one at a time:** after four seconds with nothing reaching them, one each second. With none left, nothing more reaches them for three seconds, then all of it is back. Nobody dies, is moved or made to watch unless a world's rules say so.
- **A tap or a click fires where it was pressed** (`tap` on `addItemControls`; `use(toward)` on play). A press held is still how they walk. So a blaster that reloads on a press when empty is reloaded by a tap.
- **Aiming along a sight** (`aim` in an item's description; `setSighting` on a presence): moving the intense way at a desk, the other mouse button brings the item up to the eye and narrows the view by what the item asks, never below a little under half. The look slows by the same share.
- **The blaster has a real sight:** an upright frame with clear glass and a ring and dot of light, in the dart's colour.
- **What is held sits where a hand would hold it:** sized to about a third of the view, to the right and clear of the bar; smaller and above the bar on a screen taller than it is wide.
- **Darts, hits, health and colours are said twice** in a room, because its channel doesn't try again. A reader takes the first.
- The blaster is signed again. Still never published.

## 0.52.0

The blaster, as it was meant to look, and in your own colours.

- **A new dart blaster:** a rounded toy of cream plastic with a coloured rear, muzzle ring and magazine, a raked grip, a flip-up sight, a chamber that glows, and a clear magazine with darts in it. Still made in code ([`scripts/blaster-model.mjs`](scripts/blaster-model.mjs)): rounded slabs, tubes and marks, shaded as round, with see-through and glowing parts. No picture is painted on it: its stripes and panels are shapes.
- **A holder's own colours** ([NSWP-17](protocol/17-items.md)): an item may leave some of its colours to whoever holds it (`tint` in its description; `tint:<name>` materials in its models). The blaster leaves two: its accent, and its darts with everything on it that glows. Chosen in the Bag tab from a short list; the room is told, and sees the item, its darts and their trails in those colours. Written into the bag at the visitor's own client, so the choice goes to every world. `applyTints`, `cleanTints`, `tintBag`, `bagTints`; `setTints` on a presence.
- **Darts glow, and leave a trail:** a streak of light that follows the arc the dart flew (`trail` on a thing sent out), bright at the dart and fading behind it, in the dart's colour. The kit draws it: an item can't say how wide or how bright.
- The blaster is signed again with its new shapes. It has still never been published.

## 0.51.1

- **The dart blaster has its sounds,** the owner's picks by ear: nine files in [`sites/items/sounds`](sites/items/sounds), with how each was made and its licence beside them. With them it is no longer a draft: it is described with the other starter items and signed.
- **A sound may have more takes than one** (`impact`, `impact-2`): one is played each time, and not the same twice running.
- The held item sits higher on a screen taller than it is wide, clear of the bar.
- **Fixed: putting one scripted item away and taking up another could leave the new one dead,** when the old one's box ended a moment late and was taken for the new one's. Each box now answers only for the item it was made for.
- **Fixed: a busy device could be taken for a hung script.** A script is ended only after three seconds of silence seen twice, with a turn between for its waiting answers to be read.

## 0.51.0

Items that do something: a dart blaster, drafted, and everything it needs.

- **An item's own logic runs in a locked box** ([NSWP-17](protocol/17-items.md)): a page of its own (`item-box.html`, `ITEM_BOX_HTML` in the core) that may reach nothing, framed with no rights but to run script, with the script in a worker that is ended if it stops answering. Only on the device of whoever carries the item. `runInBox`; `itemScripts` on a presence. A visitor is told an item has a script, and who made it, the first time they hold it.
- **What a script may ask for is a closed list,** each with a ceiling: play one of its own sounds, play one of its own animations, send out one of the things it described, show a few words. `cleanAsk`, `ITEM_ASKS`.
- **Things sent out fly on an arc,** the same on every device: straight on and falling, so aimed higher they go further. They stick to any solid mesh of the world, let go after their time, drop and are gone. Nothing of a world has to be an item. `shotAt`, `createPlay`; a world can say what isn't solid and be told what was struck.
- **A person is reached only if their own device says so** (`hit`). Whoever sent it gets a mark and a sound when they do. Nobody can say they were reached by something that never flew.
- **Health, where a world has no rule of its own:** five, back by itself after a rest. A bar for the person and over their head for the others.
- **Mute one person's items,** on their card, in a place that only allows items: none of it reaches you, or is seen or heard. Not offered where items are the game.
- **An item's own sounds** (`sound` tags): fetched and checked like its model, levelled, played from where they happen, quieter and duller with distance, silent beyond 45 m.
- **An item says more of itself:** `sound`, `sends`, `effect`, `does` in its description.
- **The two presses on every device** (`addItemControls`): they lead the bar while the item is in hand (a tap on a phone, keys 1 and 2 at a desk), the mouse button and R at a desk, the trigger of the holding hand in a headset. In a headset the item is in that hand, and a thing leaves the way it points.
- **A dart blaster is drafted** in `sites/items/drafts.json`: its model with a reload animation, its dart and its script. It is signed by nobody: its sounds are the owner's to pick by ear first.
- The held item is placed by the shape of the screen, so it is in view on a tall narrow one.
- **Not built:** the same for a world drawn by another engine (The Foundry); a ceiling of the visitor's own for items; granted items. **Not tested:** any headset.

## 0.50.0

Five things to carry, and somewhere to carry them.

- **Starter items** ([`sites/items`](sites/items)): a brass lantern, an old book, a tin mug, a lantern-tree seedling and a paper pinwheel. Each is made in code by `scripts/make-items.mjs` (boxes and prisms, so the same script gives the same bytes), named by its hash, and described in a note signed by the reference publisher. A test holds what is signed to what is served.
- **The Grove draws what its visitors hold** (`"items": "allowed"`), and keeps the starter items' files at `/items/<sha256>.glb`, served for any world to fetch. Its page may reach any https address for the models other makers keep elsewhere; the other worlds still reach only themselves and relays. The build checks a world's code, its `world.json` and `sites.json` say the same about items.
- **`nswp sign-item`:** sign an item's description, or a list of them.
- **A place that can change a bag may offer a few items** to put in with one press (`offered` on `addBagControls`): a client's starter items. Nothing is offered where the bag can't be changed, so never in a world.
- The Grove's announcement is signed again with `items`. **Neither it nor the items are published until the owner says.**

## 0.49.1

- **"Items: off" goes with a visitor from world to world.** It was kept by each site apart, so someone who turned items off in one world had them back on in the next. It is now one of the settings that travel ([NSWP-11](protocol/11-the-visitors-console.md)): `items`.

## 0.49.0

A bag, and something in your hand.

- **A visitor's bag** ([NSWP-17](protocol/17-items.md), kind 37308): the items they have, by coordinate, in one public note of their own. Changed as a follow list is: from the newest found, one item at a time, nothing when no relay could be reached. `changeBag`, `bagIn`, `newestBag` in the core; `createBag` in the kit.
- **A Bag tab in the menu every world has:** look through it, take one thing in hand, put it away. A world looks through its visitor's bag and can't change it: that is done at their own client, which can put in an item by its copied address.
- **Holding one item,** seen by everyone in the room. A visitor says only the item's coordinate; each person who sees them fetches the description (really signed by its maker) and the model (checked against its hash, then counted) for themselves. `createItems`; `setHolding` on a room and on presence.
- **Where a file is missing, too big, or not what its description promised, a plain marker of the item's size is drawn.**
- **The visitor's switch for all items:** off, nothing of anyone's is fetched, drawn or run for them. `showsItems`, `setShowsItems`.
- **A world that draws items may fetch from any https address,** because a model is wherever its maker keeps it; a world with none reaches only itself and relays, as before. The build checks a world's rule for items against its own announcement.
- No reference world has turned items on. `?items=allowed` tries it on a copy on the maker's own network, and does nothing on a published world.
- The Bag tab offers to hold a thing only where it would be drawn.
- **Not built:** an item's own logic; items reaching other people; muting one person's items; granted items; a world giving an item.

## 0.48.0

Items: the rules, and the first of the building.

- **[NSWP-17](protocol/17-items.md): items,** as the owner decided on 2026-11-20. An item never touches another person's device or account: what it does of its own runs only for the person carrying it. A world has the last word on what anything an item did means. Where a world lets items work, the people in it are part of its game. And a visitor is told before they go in, and may mute items where they are not what the place is for. Most of it is the agreed design, to be built in the order the document gives.
- **Built: an item's description** (kind 37303): what a thing is, signed by its maker, with every file named by its hash. `buildItem`, `parseItem` in the core; `vectors/items.json`.
- **Built: what a world does with items:** an `items` tag in its announcement, `allowed` or `play`; saying nothing is none. `ITEM_RULES`, `cleanItemsRule`, `itemsWords`.
- **Built: the warning on a door.** A door to a place where items are part of play says so on its sign (`setItems`).
- Nothing carried is drawn, held or run anywhere yet.

## 0.47.0

- **Ratings on a world's own doors** ([NSWP-13](protocol/13-ratings.md), "On a world's own doors"): a door's sign can say what the people its visitor follows thought of where it leads, "★ 4.5 from 3". The visitor's own rating always counts; the people they follow do where the visitor has let that world see who they follow. Asked of relays by world; nothing for a guest. `createDoorRatings` in the kit, `setRating` on a door, `tallyMark` in the core. The reference worlds do it, and say it in full when a door is pointed at. Optional.
- Giving a rating is unchanged: at the visitor's own client, never from inside a world.

## 0.46.0

What someone has done, on their card.

- **A person's card says where they stand and what they show** ([NSWP-15](protocol/15-scores.md), [NSWP-16](protocol/16-achievements.md), "On a person's card"): in People and in Following, for a world that keeps score or marks achievements. "Lantern Run: 41.2 s, 2nd of 14 here". It comes from the world's own boards, asked of relays by world: no relay is asked about the person. `worldPersonLines` in the kit; `about` on `addRoomControls`. Optional.
- **A score says what its board is called and how it counts,** so that it can be shown where the world isn't: `["board", id, title]` and `["score", n, "time"]`. The `score` message to the signer may carry `title` and `format`. One that says neither is a plain number, as before. `parseScore` gives `title` and `format`.
- `scores.standingOf(board, pubkey)` and `achievements.heldBy(pubkey)`, from what was last read.
- The reference worlds do it, so the Arcade's cards say both.
- **The relay backup tries up to three rounds of found relays when sending,** where it tried one. A monitor finding a relay open says little about whether it takes a note from a key it doesn't know: probed by the BitLogin session on 2026-11-20, most of the relays monitors listed as open refused one, and some that took a note had dropped it within minutes. The backup remains a last resort and no promise.

## 0.45.0

Achievements, for a world that has them. Optional throughout, and built the way scores are.

- **Something a visitor did that a world marks** ([NSWP-16](protocol/16-achievements.md), kind 37307): kept on their device as they earn it, and shown as theirs, signed by their own key, only when they say to. One note for each person for each achievement of a world, carrying what the world called it. `buildAchievement`, `parseAchievement`, `achievementsIn` in the core; `vectors/achievements.json`.
- **It counts only if it was asked for at the world itself,** by the signer's mark, as a score does. One more message to the signer (`achieve`); the signer writes the note (`achievementForWorld`). `sign` still refuses the kind.
- **In the kit:** `createAchievements` (`earn`, `show`, `holders`) and `addAchievementControls`, an Achievements tab: what the world marks, which of it the visitor has earned, the way to show it, and how many others show each, with the ones they follow counted apart. A hidden achievement isn't named until it is earned.
- **The Arcade has four,** one of them hidden.
- **Not built yet:** BitLogin's signer doesn't answer `achieve`. Achievements granted by a service a reader trusts (NIP-58 badges), and achievements on a person's card.

## 0.44.0

Scores, for a world that keeps them. Optional throughout: a world that names no boards has none of this.

- **A score a visitor made in a world** ([NSWP-15](protocol/15-scores.md), kind 37306): signed by their own key, one for each person on each of a world's boards, replaced when they do better. Posted only when they say to. `buildScore`, `parseScore`, `rankScores`, `scoreWords` in the core; `vectors/scores.json`.
- **It counts on a board only if it was asked for at the world itself:** the visitor's signer marks what it signs with the site that asked, so another site can't post to a world's board. One more message to the signer (`score`); the signer writes the note (`scoreForWorld`). `sign` still refuses the kind.
- **A board lists the people a reader has reason to know first,** then everyone else, a few at most. Every score is a claim, and the kit says so: nothing checks one yet.
- **In the kit:** `createScores` (a visitor's best, kept on the device; `record`, `post`, `standings`) and `addScoreControls`, a Scores tab with the way to post and who else is on the board. Choosing someone on a board shows who they are, in Following.
- **The Arcade keeps a board:** the fastest Lantern Run.
- **Not built yet:** BitLogin's signer doesn't answer `score`, so until it does a best stays on the device. Checked scores, boards on a world's door, and boards across worlds.

## 0.43.1

- **The relay backup never stands in for relays that were never named,** and is not used outside a browser unless the caller hands in what does the asking or sending. A call that names no relays sends nowhere, as it always did. Found the hard way: a unit test of BitPortal's, which sends a rating to an empty list of relays, reached the backup and published a made-up rating to two real relays.

## 0.43.0

A backup for relays.

- **When a person's own relays and the usual ones all fail, relays that monitors have found working are tried** (NIP-66, kind 30166; owner's ask: "so there is always a backup"). Asked for only then, once a day at most, and kept on the device. A relay is taken only where at least two monitors found it open to anyone lately: one monitor is never believed alone, as the NIP asks, and nothing depends on any of them. `readRelayFinding`, `pickDiscovered`, `DISCOVERY_RELAYS` in the core; `foundRelays`, `relayBackup` in the kit.
- **Everywhere the kit sends or asks** (`sendWell`, `askWell`: posts, saves, follow lists, profiles, relay lists) has it behind it. `queryBacked` and `publishBacked`, from `nswp-sdk/ui`, are called as the core's `queryRelays` and `publishEvent` are, for a page that calls relays itself.
- **Never for a private message.** A wrapped message goes where its reader said their messages reach them, and nowhere else.
- **Where a visitor's messages should reach them:** the relays offered now leave out any a monitor found asks a reader to prove who they are, or to pay, and are made up from ones found open. A relay that hands messages only to someone who has proved who they are is no use to a client that doesn't.
- `relayBackup(false)` turns it off for a page.

## 0.42.2

- **A signer may say what it offers** ([NSWP-10](protocol/10-identity.md), "Asking for more"): `offers` in its `state`, the names it has a question for. Where one is missing, a world built with the kit tells its visitor so and opens no window, where it used to open one that said nothing of it. A signer that doesn't say is asked as before. `offers` on the kit's `worldSigner()`.

## 0.42.1

- A visitor's messages are looked for as soon as it is known who is signed in. They waited a minute where the sign-in answered after the page had loaded, which is most of the time.

## 0.42.0

Private messages, in every world and at the visitor's home.

- **A Messages tab in the menu every world has** ([NSWP-14](protocol/14-people-and-messages.md)): the visitor's private messages (NIP-17), people they follow first and requests from anyone else apart. A conversation is on a panel of its own: a third side of the panel that has the room's chat and the public feed on a flat screen, and a panel in the world in a headset. "Write to them, privately" on a person's card and in Following. `addMessagingControls`, `createMessages` in the kit; `controls.letters`.
- **A world may be let send and read its visitor's messages** ([NSWP-10](protocol/10-identity.md), "Asking for more": `messages`). The signer writes, seals and opens each one (`seal`, `unwrap`), and signs where messages reach them (`reach`). A world is never given a key and can't have anything else encrypted or decrypted. `sealMessage`, `isSealAsked`, `isReachAsked`, `cleanRead` in the core; `seal`, `unwrap`, `reach` on the kit's `worldSigner()`.
- **Nobody is written to who hasn't said where messages reach them** (kind 10050), and a visitor says where theirs do before they send their first, from their own press.
- Nothing that was read is kept once the page is closed.
- **Not built:** BitLogin's side for worlds. Not tried: real relays. Many relays ask a reader to prove who they are before handing over wrapped messages, which the kit doesn't do.

## 0.41.0

- **A Following tab in the menu every world has** ([NSWP-14](protocol/14-people-and-messages.md)): who the visitor follows, by name; choose one to see who they are and to unfollow them; follow someone by their key, copied, or typed on a headset's keyboard. The same in a world and at the visitor's home. It shows nothing, and asks no relay anything, until the visitor has let that place see to who they follow. `addFollowingControls`, `createProfiles`, `keyIn` in the kit; `addRoomControls` adds the tab and returns it as `following`.
- **The left and right arrow keys turn** in the reference worlds, the casual way on a flat screen (owner's ask). They stepped to the side, as A and D still do. `KEY_TURN` in the kit. Game controls are as they were.

## 0.40.0

A world can follow someone for its visitor, once they let it.

- **A world is a Nostr client, and may be trusted as one** ([NSWP-10](protocol/10-identity.md), "Asking for more"; owner's decision). A world asks its visitor's signer for more than a note and a reaction, by name from a short closed list. The visitor is shown it in their signer's own window, for that one world. Nothing more is allowed by default. `SIGNER_MORE`, `cleanMore`; `want` and `more` on the kit's `worldSigner()`.
- **Follow and unfollow on a person's card,** in every world built with the kit, for someone who came by name, on a phone, at a desk and in a headset. The first press in a world opens the signer's window; after that it just works there. `worldPeople()`, `createPeople()` in the kit.
- **A world never builds the follow list** ([NSWP-14](protocol/14-people-and-messages.md)). It hands the signer the visitor's newest list and one change (`follow`); the signer makes the change (`followForWorld`), and the kit checks that what comes back is that list with that change and no other (`isFollowAsked`).
- **Nothing is changed when no relay could be reached,** and a first list is written only when relays answered with none and the visitor pressed twice. A list no relay took is kept on the device and sent again.
- A follow list drops the mark a signer put on the last one, so it doesn't carry where its owner last was.
- **Not built:** BitLogin's side of `want` and `follow`. Until then, Follow in a world asks and is never answered. Nor BitPortal's home.

## 0.39.0

People and messages, in the library. Nothing a visitor can see yet.

- **Following and unfollowing** ([NSWP-14](protocol/14-people-and-messages.md); NIP-02, kind 3): `changeFollows` makes a follow list with one person added or taken out, from the newest list that could be found. Everything else in it is kept as it was: other people, the relay and name each was written with, other tags, the content. It signs nothing when no list was found, unless told the person follows nobody yet. `followsIn`, `newestFollows`.
- **Private messages** (NIP-17): `buildMessage`, `sealTemplate`, `wrapSeal` to send one; `readSeal`, `readMessage` to check what a signer opened; `openWrap` for a client that holds a key. A message that says it is from one person and was sealed by another is dropped. `readMessageRelays`, `buildMessageRelays` for where someone's messages reach them (kind 10050). `vectors/people.json`.
- **NSWP adds no kinds for these.** They are done at the visitor's own client. A world's signer refuses a follow list and every part of a message, as before.
- **Not built:** any of it in BitPortal, and what a world's card about a person may offer.

## 0.38.0

- **What is sent goes to relays that are working.** The kit remembers, on the device, how each relay it has used answered, and leans on the ones that have been answering. A person's own relays (NIP-65) are always used, best first; if fewer than three of them are up, the best of the usual relays are added; if nothing takes what was sent, the rest are tried once. `sendWell`, `askWell`, `relaysWell` in the kit; `pickRelays`, `learnRelays`, `relayScore` in the core.
- A visitor's posts and their saves are sent and looked for this way. What is remembered is about relays, never about people, and stays on the device.

## 0.37.0

- **Ratings** ([NSWP-13](protocol/13-ratings.md), kind 37305): one to five stars from one person for one world, with a few words, replaced when they change their mind. `buildRating`, `parseRating`, `tallyRatings`, `tallyWords` in the core; `vectors/ratings.json`.
- **A tally counts only the people a client was told to count:** the visitor, and whoever it gives (the people they follow, the curators whose lists they use). A crowd of keys nobody knows changes nothing. It leaves out a world's own publisher, and any rating a signer marked as asked for by the world it rates.
- A rating is given at the visitor's own client. A world's signer refuses the kind, as it does every kind but a note and a reaction.

## 0.36.0

What kind of place a world is, and what a world keeps for its visitor.

- **A world says what kind of place it is** ([NSWP-01](protocol/01-worlds.md)): a `category` tag in its announcement, one of `game`, `experience`, `social`, `app`, `site`. `CATEGORIES`, `categoryWords()` in the core; `"category"` in a world's `world.json`. A value that isn't on the list is treated as not stated.
- **A door says it:** `createPortalGate(destination, { category })`, and `category` on Godot's `NswpGate`. The sign reads "A game at example.com". The reference worlds' doors do, and the build checks that what a door says of a place is that place's own word.
- **Saves** ([NSWP-12](protocol/12-saves.md), kind 37304): a world keeps text for its visitor with their own account, on their own relays, encrypted so that only they can read it. A world reaches its own saves and nobody else's: it never names where one is kept, the visitor's signer works that out from the world's address. Three more messages to the signer (`save`, `find`, `open`); `saveAddress`, `sealSave`, `openSave` in the core; `vectors/saves.json`.
- **In the kit:** `worldSaves()` (`load`, `save`, `clear`), which keeps a save on the device at once and with the account of a visitor who is signed in. For another engine, `NSWP.save` and `NSWP.load` with `saved` and `loaded` events; in Godot, `Nswp.save()`, `Nswp.load_save()`. The script's `VERSION` is 9.
- **The Arcade keeps its best time as a save.** It was a number on one device.
- **Not built yet:** BitLogin's signer doesn't answer the three messages, so until it does a save stays on the device. Nothing else changes for a world when it does.
- Application data (kind 30078) stays out of a world's reach, as before. `cleanOrigin` moved within the core; it is exported as it was.

## 0.35.0

Always the latest.

- **A world owes its visitors the latest** ([NSWP-09](protocol/09-what-a-world-owes.md)): its page and scripts are served so that a browser asks before using a copy it kept (`Cache-Control: no-cache`, `max-age=0` or `no-store`), and a page that is already open finds out when its world has been updated. Nothing of the visitor's is ever cleared to make an update take.
- **The kit tells a visitor whose page is older than the world.** `addViewControls` and an engine's menu add a control that shows only then: "This place has been updated. Reload for the latest". Someone coming back to the tab with nothing in hand is given the latest at once; someone in a room, in a headset or writing is told and left to choose. `watchFresh`, `freshAction`.
- **`nswp check`** says whether a page is served that way, and warns when it isn't. `servedFresh(cacheControl)` in the core.
- **The reference worlds, BitPortal and the template say `Cache-Control: no-cache` outright** for everything not named by a hash, where they had left it to their host's habit.
- **The Godot example is a public world: The Foundry**, at `foundry.bitblocks.network`. `npm run build:godot` writes its manifest and its site's headers beside the export; the Workshop has a door to it and it has one back, so the trip between a Three.js world and a Godot one can be made both ways. `npm run release:all` deploys ten sites, and won't start without Godot here or while an address its doors lead to has no DNS record. No change to the kit.

## 0.34.0

A world made in another engine is crossed into the way a Three.js world is.

- **The crossing's room, for any engine.** A Godot world showed Godot's own loading screen for as long as its forty megabytes took, and then the world, with no room at either end of the trip. The kit's script for engines now draws the room itself, as the page: the view from inside it, facing its doors. It is up from the page's first moment, before the engine has loaded, wearing the world's name and colour (`<meta name="nswp:title">`, `<meta name="nswp:accent">`). The line of light over its doors fills as the engine arrives (`NSWP.loading`), the doors open when the world asks for its menu (or `NSWP.ready()`), and leaving by a door it comes up and shuts before the page is left. `NSWP.crossing()` and a `crossing` event say where it is.
- **A page for Godot with no Godot loading screen:** `addons/nswp/web/shell.html`, set as the export's Custom HTML Shell, and `nswp-godot.js`, which starts the engine from it. Nothing is run from the page itself.
- **The same sign-in in an engine's menu:** the row that opens the visitor's sign-in address's window, the card at the head of You, and "Signed in as". The engine is told who they are (`NSWP.who()`, a `who` event; `Nswp.who()` and `who_changed` in Godot). `arrival()` names someone only while they are signed in here.
- **The Godot visitor walks a pressed-out path** and faces the way it walks, as a Three.js world's does (0.32.0). `NSWP.kit()` has `pathMost` and `faceRate`.
- The script's `VERSION` is 8. `Nswp.go()` in Godot takes the door's name, for the room's sign; `NswpPortal` passes its own.

## 0.33.0

- **A tab of the menu can be kept on the bar.** Each tab has "Keep this tab on your bar" beside Close. A pinned tab stands on the bar after the place's own keys, with the tab's own picture and name and the next number key; pressing it brings the menu up on that tab, and pressing it again puts the menu away. Four may be pinned. Nothing is pinned until the visitor pins it, and a world never pins for them.
- **What is on their bar goes with them.** `pins` joins the settings that travel ([NSWP-11](protocol/11-the-visitors-console.md), "Settings that travel"): the tabs' names, as short plain words, four at most. A world shows the ones it has a tab for and passes the rest on. If the settings would be too long for a link, the pins are left off first and everything else still travels.
- **In the kit:** `controls.pins`, `controls.setPinned(tab, pinned)`; the view has `pins`, `pinsFull` and `pinned` on each tab; `PINS_MOST`; a `pin` icon. On a narrow screen the bar slides sideways when it is wider than the screen.

## 0.32.1

- **The card about what is pointed at is one column again.** Since the profile card arrived (0.27.0) the two shared a style name, so a door or a thing pointed at had its lines laid out in two squeezed columns, as a picture and a name are. The profile card has a name of its own now.

## 0.32.0

- **A path, pressed out as they walk.** Moving the casual way on a flat screen, a press while already walking started again from the visitor's feet, so the line on the floor was redrawn and the first spot was lost. Now it adds a stretch from where the last press ended. The line is drawn through every spot, with a ring at each turn, and they walk it in order at the same pace. Two presses close together are still a run, straight to that spot with the rest forgotten.
- **They face the way they walk.** While a walk is on, the view turns to look along the stretch being walked, at an easy rate, and settles there. Never in a headset, and not while they are dragging the view themselves.
- **In the kit:** `stroll.tap(x, z)` for a press on the floor, `stroll.reach(x, z)` for the ring under the pointer, `stroll.path`, `stroll.heading`, `stroll.face(yaw, dt)`; `createFloorMarks().update({ path })`; `PATH_MOST`, `FACE_RATE`. `stroll.to()` is as it was, for a walk a page starts itself. A world with boot code of its own changes four lines: see "Marks on the floor" in the kit guide.
- **Pointing at something no longer moves the picture.** `hud.cover()` counted the words about what is pointed at as part of what the controls cover, so a page that moves its view clear of the controls moved it every time the pointer crossed something: in BitPortal's room the view dipped whenever a button on the wall was pointed at. It now counts the controls and nothing that comes and goes.

## 0.31.1

- **Nothing shows through the walls of the crossing's room.** Chosen from close to it, a doorway is inside the room that comes up round the visitor, and its light showed through the walls from inside: its field, its glow, anything a world draws see-through. Solid things were already painted over; see-through ones are drawn later in a frame, and weren't. The room now shuts them out wherever it stands in the view, and through its open doorway the world is as it was.

## 0.31.0

- **"Signed in as", said once, at the top of the view.** When a visitor becomes signed in to a world (on arriving already signed in, or on signing in) a small badge comes up at the top centre with their picture and name, stays a few seconds and goes. Signing out says "Signed out" the same way. It comes into focus where it stands and never slides; with Motion off it simply appears. It can't be pressed and nothing under it is blocked. In a headset, where the page can't be seen, the same words are said the way everything is said there. It reads the card at the head of You, so it is the same in every world and in a client's own room. A guest who never signed in is told nothing.
- **A signer that says nothing is asked again.** A named signer whose frame never loaded stayed silent for good, and the menu could only suggest reloading the page. Now its frame is loaded once more by itself before anyone is told, and the row that says it didn't answer asks again when pressed (`signer.retry()`, `signer.asking`).
- **`npm run release:all`** moves every public site together: the seven reference worlds, the Starter Home and BitPortal. It refuses to start unless all three repositories are on main, clean, and carrying this repo's kit, says what each public site is on, and then deploys all nine or says which it did. Without `--go` it only looks.

## 0.30.3

- **A client's own feed says how a post is marked.** A client that signs in its own room (`notes` in `addRoomControls`) can say which site its sign-in marks each post with (`RoomNotes.marked()`), and the feed then tells the visitor where they write, as it does in a world. BitPortal's sign-in is moving to BitLogin's window, whose signer marks what it signs for an application.
- **The development server names local copies in a site's policy.** Where a site's content policy names a real address this server also serves (BitPortal's names its sign-in address, to embed that address's signer), the local copy's address is named beside it. Nothing else about a policy changes.

## 0.30.2

- **The menu's tabs say when there are more.** A world with many sections has more tabs than fit, and the strip scrolled sideways with no bar and no sign of it. An arrow now stands at whichever end has more, over a fade, and pressing it slides the strip; a mouse's wheel over the strip moves along it; and choosing a section brings its tab into sight.
- **`npm run kits`** lists every site with the kit it was built with, and marks any that differ from this repo's: the public sites, or with `--local` the development server's copies. A world says its kit in its manifest; BitPortal in `/version.json`.

## 0.30.1

- **The reference client sends no pass on arrival.** BitLogin's signer makes passes on its live site now, so BitPortal's Airlock names the visitor's signer and nothing else about them: a world's site learns nothing about a visitor until they sign in there. (The change is BitPortal's; the protocol's text now says so.)
- **A signer has ten seconds to give its first answer** before the menu calls it silent, from seven. BitLogin's checks the visitor's relays before answering when it hasn't for days, which can take five.

## 0.30.0

Nobody outruns a run, whatever they hold or wear.

- **A press on the floor is always a walk on a flat screen.** With Motion off, each tap or click was an instant step of up to six metres, and nothing limited how fast they came. Many phones turn Motion off by themselves, from the device's own setting, so a phone could cross a place far faster than anyone walking: measured in a reference world, about 58 metres a second by tapping, against a run of 4.2. Now it is the same walk on a phone as at a desk, with Motion on or off: 2.4 metres a second, or a run for two taps.
- **A step in a headset is paced.** Moving the casual way in a headset is a step that lands at once, which is right for comfort and was also unlimited: about 7.4 metres a second by pressing fast. Each step is now paid for after it is taken, so the next can't land until a runner would have covered the same ground. A short step is ready again almost at once, the longest in a little over a second, and the ring on the floor is dim while a press would do nothing. A step backwards with a stick is paced too.
- **In the kit:** `TOP_SPEED` (4.2 m a second), `createStepPace()`, `createXrInput({ pace })`; an engine is told `topSpeed`. The reference worlds, and the boot code a world is built from, use them. A world with boot code of its own changes two lines: see "Nobody outruns a run" in the kit guide.
- **What this is not:** a guard against someone who changes their own page. A room has nobody in charge, so the pace is each honest visitor's page keeping to it (NSWP-06).

## 0.29.0

A post goes to the relays its writer says they write to.

- **"Send out a post" follows the visitor's own relay list (NIP-65).** The kit sent every post to its own fixed four relays, whoever wrote it. Now it looks up the writer's newest kind 10002 list when they open their feed or send a post, sends to the relays they write to (six at most), and reads their earlier posts from the same. A list with fewer than two is filled out from the usual relays to four in all; someone with no list gets the usual ones. The feed says which it was: "Sent out, to 2 of your 2 relays", or that the usual ones were used and why. (NIP-65 is a person's own signed relay list. NIP-66, relay monitors, is not used: a list is its owner's say, and what a monitor says is nobody's.)
- **Only an address on the open web is dialled:** `wss`, a real host name, no credentials. Plain `ws`, a bare machine name and a number for a machine are dropped from a list.
- **`noteRelays` now names the usual relays:** where the list is looked for, and the fallback. BitPortal passes the visitor's own settings there, so its home room follows their relay list too.
- **In core:** `readRelayList()`, `writeRelaysFor()`, `cleanRelayUrl()`, `RELAY_LIST_KIND`.

## 0.28.3

- **A sign-in that lasts for this visit only is said so.** A signer may say `remembered: false` in `state`: it will be locked again the next time the world's page is loaded (the visitor left "remember" unticked in its window, or keeps a lock on their sign-in). The menu then says so under You, and that it is chosen in the signer's window, so being asked again is no surprise. `signer.remembered` in the kit. A signer that doesn't say is treated as before.

## 0.28.2

- **A pass is counted apart from notes:** two a minute and ten an hour for one world, beside three notes a minute and twenty an hour. Counted with notes, signing in used one of the minute's three, and a visitor's third post in their first minute was refused with nothing to say why. Decided by the owner on 2026-11-19. The signer enforces it; `SIGN_LIMITS.passBurst` and `passHourly` are the numbers. Nothing in the kit's behaviour changes.

## 0.28.1

- **A signer that gives no pass is asked once.** The kit asked again every ten minutes after a refusal or no answer, and each asking counts against what the signer lets that world have signed. Now it asks again only when the visitor signs in afresh or the page is loaded again. A pass that was held and ran out is still asked for anew. (Asked for by BitLogin's signer, whose refusal means "stay a guest".)

## 0.28.0

The signer can make the pass, a world's signing limit is the pace of a person, and the feed says how a post is marked.

- **A pass from the signer** (NSWP-10). A world asks its visitor's signer for a room pass with a session key and nothing else; the signer writes the site, the expiry and the name, picture and few words itself. So someone who signs in at a world is by name there, whether or not their client vouched for them first, and as the person they signed in as. `sign` still refuses a pass (kind 27300). The kit asks when it holds no pass for the signed-in key, checks what comes back (that key, this site, that session), and joins the room by name. A signer that makes none says nothing and the visitor is a guest who can still post: nothing breaks against BitLogin's live signer, which makes none yet.
- **Limits: three notes a minute and twenty an hour for one world,** from six and sixty. A pass counts as a note. The signer enforces them; these are the numbers a signer is held to.
- **`state` may carry `picture` and `about`** beside `name`, from the visitor's own profile as their sign-in address read it. For the visitor's own card.
- **"My public feed" says how a post is marked:** "Each post is marked as sent from" and the world's address, where the visitor writes. The mark itself is not new: a world's signer has always added it.
- **In the kit:** `signer.pass(session)`, `signer.picture`, `signer.about`; `seekPass()`, `onHereAs(fn)`, `arrival.keepIdentity(pass, sessionKey)`; `byName()` takes and gives `{ pass, sessionKey }` and waits briefly for a signer's pass; `FeedOptions.who` may be a function, `FeedOptions.marked`, `FeedView.lead`.
- **Not yet:** the reference client still sends its own pass on arrival, so a world's site learns a signed-in visitor's key before they sign in there. That stops once BitLogin's signer makes passes on its live site.

## 0.27.0

One sign-in in a world, and a public feed of your own in place of the posting switch.

- **A world no longer says "here as Alice" to someone who hasn't signed in there.** Where the visitor's client names a signer, that is the one sign-in: a pass they arrived with counts once the signer is unlocked for the world, as the same person. Until then they are a guest, to the room and in the menu. Signing in or out leaves the room and joins it again as who they now are. A signer that remembers the world answers as the page loads, and the kit waits for it before joining, so nothing is pressed the second time. (NSWP-10, "One sign-in".)
- **One row under You,** "Sign in, at bitlogin.network" or "Signed in as Alice. Sign out here", under a card with their picture, name and key. The older "Here as Alice. Switch profile, or go as a guest" row is not shown where a signer is named.
- **What this costs:** the first time in each world, one press and one yes in the sign-in window. Before, a signed-in visitor was by name on arrival with nothing asked.
- **"Send out a post" replaces "Post what I write as Nostr notes".** It opens **My public feed**: the visitor's own posts, newest first, with the place to write above them. It is the other side of the panel the room's chat is on, and a panel of its own in a headset. A line said to the room is never posted now, and a post is never said to the room. It needs no room. (NSWP-10, "Posting from a world".)
- **Their earlier posts are read from the relays when they open the feed,** and not before: the one thing a world asks a relay about a person, and it is the visitor's own key. Replies are left out. A post is shown as plain words; nothing in it is fetched or opened.
- **In the kit:** `controls.feed` (`UiFeed`, `FeedView`), `hud.setChatOpen(open, "feed")`, `hud.chatTab`, `controls.signal("toggle:feed")`; `hereAs()`, `byName()`, `signerNamed()`, `youCard()`; `signer.whenAnswered(ms)`; `arrival.identity()` also gives the pass's `picture` and `about`; `RoomNotes` gains `pubkey` and `who`. The row `room-chat-notes` is now `feed`.
- **Not built:** someone who signs in at a world as a key their client sent no pass for can post, and is a guest in a room. Closing that needs the signer to make the pass (NSWP-10, "Proposed, not built").

## 0.26.3

The posting switch is where a visitor looks for it, before they have signed in to sign.

- **"Post what I write as Nostr notes" is in the Room tab whenever there is a signer to post with,** unlocked or not. It was hidden until the visitor had pressed a separate row under You, and someone in a room, by name, with chat on, was given no hint that anything more was needed. Locked, it reads "sign in at bitlogin.network first", and pressing it opens that window. Once they have said yes there, posting is on: it is what they pressed.
- **A signer that didn't answer is said so there too,** and on a development server the message names the copy's address and the one thing that helps: opening it once so the browser accepts its certificate.
- **In the kit:** `RoomNotes` gains `locked`, `unlock`, `host` and `unanswered`; `signer.copy`; `unansweredWords()`.

## 0.26.2

A visitor can post from their own client's room, where they are already signed in.

- **A room may be given its own note signer** (`addRoomControls(..., { notes })`, `RoomNotes`). Left out, it is the page's world signer, as before: what a world has. A visitor's own client, in a room of its own, gives one that uses the sign-in it already holds.
- **Whatever signs a note, it is checked before it is sent:** a real signature, on a note, saying what was written.
- **In BitPortal:** the room in a visitor's home has "Post what I write as Nostr notes" for someone signed in, signed with their BitPortal sign-in, with no window to open. It signs a plain note of the words written and nothing else. It is off at every visit, and isn't offered to a guest or to someone going about as one.

## 0.26.1

One address on a development server, and a menu that says when a signer doesn't answer.

- **The development server has one address for each site** with `--lan --https`: `https` at the machine's address on the network, the same from every device. Plain `http`, `localhost` and `127.0.0.1` are sent on to it. Two addresses for one site were two sites to a browser: signed in at one and not the other, a room at one that a phone at the other never joined, and at plain `http` no signer at all, with nothing to say why.
- **A signer that was named and doesn't answer is said so.** Where a visitor's client named a signer and it can't be loaded (unreachable, or kept out by the browser), the menu's row reads "Signing isn't available: bitlogin.network didn't answer", and pressing it says what that means. Before, the row was simply not there. Where no signer was named, there is still no row.
- **In the kit:** `signer.unanswered`.

## 0.26.0

A visitor's signer is where their client says it is, and BitPortal says BitLogin.

- **[NSWP-03](protocol/03-arrival.md), [NSWP-10](protocol/10-identity.md):** an arrival may name the visitor's signer (`signer`, an `https` address with `signer/` and `connect/` under it). A client that names none keeps its signer beside its Airlock, as in 0.25.0. So the place a password is typed can be one small site that does nothing else, shared by every client and site that uses it.
- **The control says whose window will open:** "Sign in to sign notes, at bitlogin.network". An arrival is something anyone can write, so the address is shown before it is pressed.
- **In the kit:** `arrival.signer()`, `createWorldSigner({ under })`, and in the library `signerAt()`. A signer named outright (`at`) is used as it is; a client's own is followed to its copy on a development server.
- **In BitPortal:** its Airlock names `https://bitlogin.network/` in every arrival (its `INSTANCE.signer`). BitPortal has no signer of its own, and no page of it may be embedded by another site: the first version's two pages were never shipped.
- **In BitLogin** (its own repository, live at `bitlogin.network` since 2026-11-19): the signer, the sign-in window, and remembering a site for thirty days.
- **The development server** serves BitLogin's own site as the copy of `https://bitlogin.network`.
- **Still two sign-ins.** BitPortal itself is signed in to on its own page, with BitLogin's widget, as before: it needs more signed than a world may ask for (passes, a sealed settings note, announcements). Signing from a world is a second sign-in, at BitLogin's site. They become one when BitLogin can give an application its own permissions.
- **Not built:** a headset (no window can open in one), the engine script and the Godot addon, anything but a note and a reaction.
- **Status (2026-11-19):** BitLogin's part is deployed. BitPortal and the worlds are not. On the local server, through BitPortal's Airlock into a world: the arrival named BitLogin, the menu said so, the signer answered from BitLogin's copy, and its window asked for a sign-in on BitLogin's own page. **Not tried:** signing in (automation never does), so a note signed from a world through BitLogin's live site is the owner's to try.

## 0.25.0

Signing from inside a world: a visitor can post a Nostr note as themselves, and the world never holds their key.

- **[NSWP-10](protocol/10-identity.md), "Signing from a world":** a client that offers signing serves a hidden signer and a sign-in window beside its Airlock. A world embeds the signer and asks it. It starts locked in every world. The visitor unlocks it for one world in the client's own window, which shows that world's address as the browser reported it; then the signer signs notes and reactions for that world until its page closes, four hours at most. Everything else is refused, and a refusal never says why.
- **Nothing secret is typed into a world.** A world's page can read whatever is typed on it, so the password stays in the client's window, which the world can't read. Decided by the owner on 2026-11-19, with the rest of [`docs/plans/signing-in-worlds.md`](docs/plans/signing-in-worlds.md).
- **Every note signed for a world says so:** the signer adds `["nswp:world", "<origin>"]`, sets the time itself, and signs at most six a minute and sixty an hour for one world.
- **In every world's menu:** "Sign in to sign notes", under You. In the room's chat, once unlocked: "Post what I write as Nostr notes", off at every visit.
- **In the kit:** `worldSigner()`, `createWorldSigner()`, `signerAction()`; in the library `signClass`, `prepareForWorld`, `signerAddresses`, `createSignGate`, and the two message formats. A world's security policy gains `frame-src 'self' https:`.
- **In BitPortal:** the signer page (`/signer/`) and the window (`/connect/`). The signer is the one page another site may embed; every other page still may not be. The key moves from the window to the signer inside BitLogin's crypto workers, and what arrives can only sign.
- **In BitLogin:** a signer hand-off (`docs/sign-in-window.md`). On a branch of its own: BitLogin's site is deployed when it is merged, so that waits for the owner.
- **The development server** sends each page the headers its build wrote for it, where it sent one set to all.
- **Not built:** a passkey, a browser extension or a phone as the way to unlock; the offer of a passkey after a password sign-in (BitLogin can't add one to an existing account yet); anything asked for every time (a profile, a follow list); payments; signing from a headset; the engine script and the Godot addon.
- **Status (2026-11-19):** not deployed, and BitPortal's part is not merged. Tried in Chrome on the local server, with a world on one site and BitPortal on another, the walls between sites' storage on, a throwaway identity, and stand-ins for every relay: the signer refused while locked; the window showed the world's address and offered Allow; the world could read neither the signer nor the window; a note was signed, marked for the world, and came out of the chat; a profile, a follow list, a private message, a pass and application data were refused; the seventh note in a minute was refused; locking from the menu ended it. **Not tried:** a real BitLogin account (automation never signs in to one), Firefox and Safari with BitPortal's own pages, a phone, a real relay.

## 0.24.0

Profile cards, and a sound when someone writes.

- **[NSWP-10](protocol/10-identity.md), "Who someone is":** choosing a person, from People or by the picture over their head, shows a card about them: their picture, their name, whether they came by name or as a guest, the short form of their key with the whole of it to copy, and what they wrote about themselves. Muting and blocking are beside it. It is the same card in the menu on a desk or a phone and on the console in a headset.
- **A pass may carry `about`:** the start of what the visitor wrote about themselves in their Nostr profile, put there by their own client and signed with the rest. One line of plain text, 280 characters at most, cleaned again by whoever reads it. It is their own words and is drawn as a quotation, never as a fact: anyone can write anything about themselves. A world still never asks a relay about a visitor.
- **A sound when someone writes** (`chat`), made in the browser like the other defaults: two soft low syllables, two octaves under the kit's own notice. It is heard from where the writer stands: quieter and duller the further off, to the side they are on, and never silent. It follows the visitor's effects volume, a world can replace or silence it, and it isn't played while they have written chat off. No sound file was added.
- **In the kit:** `Member.about`, a `card` on any section of the menu (`UiCard`), `presence.whereIs()`, `sounds.play(cue, { distance, pan })`, `heardFrom()`, and in the library `cleanAbout`, `cleanLine`. The signal that opens the chat panel is now `toggle:chat`, since `chat` is a cue.
- **In BitPortal:** a profile's `about` is read with its name and picture, and goes on the pass of someone going by name.
- **Not built:** a web address or a NIP-05 name on a card (a NIP-05 name on a pass would be the holder's own claim; checking one tells the domain who is looking), following or messaging from a card, cards on BitPortal's own pages.

## 0.23.0

Speech bubbles and a chat panel: the people in a room can write to each other.

- **[NSWP-06](protocol/06-rooms.md), "Words":** a new message on a room's channel, `say:<id>:<words>`. It goes straight from one browser to the others, as a pose does: no relay sees it, nothing signs it, and nobody keeps it. A line carries no name: who wrote it is whoever holds the connection it arrived on, shown by the name the room already knows them by. A reader makes it one line of plain text, drops what reorders or hides text, cuts it to 240 characters, and takes no more than five from one member in ten seconds. An older client ignores the message, as it ignores anything it doesn't know.
- **Over their head:** what someone writes is drawn in a bubble over their name (and their picture) for a few seconds, longer for more words.
- **A chat panel, the same in every world.** On a desk it is at the right-hand side of the screen; on a phone, across the bottom. Put away, the newest lines pass by for a few seconds. **Enter or T** opens it to write in, Enter sends, and Enter on an empty line or Escape puts it away. Nothing typed in it walks anybody anywhere. In a headset it is a panel of the visitor's own, pinned beside them, whose one button puts up the keyboard with its Speak key. `Chat` is on the taskbar once a room is joined, with a count of what hasn't been read.
- **Seeing chat is the reader's to turn off** (`room-chat-show`, "Written chat"). It is a setting that travels, `chat`, so off stays off in the next world. Nobody is told.
- **In the kit:** `session.say()` and the `said` event, `controls.chat`, `hud.setChatOpen()`, `controls.setKeys({ chat })`, `createPresence({ bubbles: false })`, `showsChat()`, and in the library `cleanChat`, `buildSay`, `parseSay`, `createChatGate`, `CHAT_LIMITS`.
- **What this is not:** notes on Nostr. Nothing is published or signed with the visitor's key, and nobody outside the room can read it. Writing and reading notes from inside a world needs the visitor's key to sign, which a world is never given, so it waits on in-game signing (`docs/plans/in-game-identity.md`).
- **Not built:** a sound when someone writes (no sound is added without the owner having heard it), links in a line, history for someone who joins late, chat in the engine script and the Godot addon.
- **Status (2026-11-19):** not deployed. On the local server in Chrome, with throwaway identities: two visitors wrote to each other with a real keyboard, each saw the other's line over their head and in the panel, markup arrived as text, the sixth line in ten seconds was refused, chat turned off showed nothing, and leaving forgot every line. A phone-sized window showed the panel across the bottom. In a made-up headset (IWER) the panel opened pinned, the keyboard came up from its button, and what was typed reached the other visitor. **Not tried:** a real phone's on-screen keyboard, a real headset, the Speak key, two people on different networks.

## 0.22.0

Nostr names and pictures, first class.

- **[NSWP-10](protocol/10-identity.md), "Pictures":** a pass may say where the visitor's picture is (`picture`, an `https` address): the one in their Nostr profile, put there by their own client and signed with everything else. A reader shows it over their name as a small round badge. It is a button: choosing it chooses the person and puts what can be done about them in front of the visitor. A guest has none, and a world never asks a relay about its visitors.
- **Seeing pictures is the viewer's to turn off.** A picture is fetched from wherever its owner keeps it, which tells that place the viewer's address, as reading Nostr anywhere does. `pictures` is a setting that travels ([NSWP-11](protocol/11-the-visitors-console.md)), on unless they turned it off, with a switch under People in every world.
- **In the kit:** `Member.picture`, `presence.personAt()` and `pressAt()`, `loadPicture()` (https only, nothing sent with the request, a size limit, redrawn small), `showsPictures()`, and `controls.signal("show:<section>")` to bring the menu up on a section. The reference worlds and the template press a picture like anything else pointed at.
- **In BitPortal:** people are shown by the name they chose on Nostr, never by a string of hex: the visitor themselves on every page, and whoever signed a list or announced a world, with the short form of their key beside the name where which key it is matters. Profiles are kept in the browser and asked for again in the background. The visitor's own picture is on the sign-in page and beside their name. Their own room signs a pass for itself, so people sharing it see each other's names and pictures. Settings has the pictures switch.
- **Fixed in BitPortal:** the Airlock's line saying how a visitor was going read "as a guest" for someone going by name, until they touched the choice.
- **A limit:** a picture shows only if the place that holds it lets a web page read it. Most Nostr picture hosts do. One that doesn't is not shown, and nothing can be done about that from a page.
- **Not built yet:** speech bubbles, a chat panel, profiles beyond a name and a picture. This is the ground they stand on.
- **Status (2026-11-19):** not deployed. On the local server in Chrome, with the Airlock's throwaway test identity and one of a world's own images standing in for a picture: a guest saw the named visitor's name and picture over their figure, pressing the picture chose them and listed mute and block, and the switch turned pictures off. **Not tried:** a real profile picture from a real host, two real people, a headset.

## 0.21.1

A phone or a headset on the same network can sign in and enter VR on a development server.

- **The development server answers https** (`node scripts/serve-local.mjs --lan --https`), on the same ports as http, with a certificate made on that machine and kept outside every repository. From another device, plain `http://192.168…` is not a secure address, so a browser withholds its cryptography, the microphone and a headset session: nobody could sign in there, and BitLogin reported it as "Account not found or credentials incorrect".
- **Local copies may be https.** A page asks for the map of local copies when its host is local, over http or https, and a map may lead to an https copy on a local host. What makes a page local is its host: `localhost`, a loopback address, or a private network address. No real site is at one. Nothing else about the three limits changes ([local-server.md](docs/local-server.md)).
- **Each device warns about the certificate once,** and whoever holds it accepts it after checking the fingerprint the server prints. Passkeys still don't work on such a page: a browser refuses them where it was told to accept a certificate.
- **Status (2026-11-19):** tried on this machine only, in Chrome and Brave with the certificate accepted. **Not tried:** a real phone or headset.

## 0.21.0

Keeping worlds up to date, without a script they all load.

- **[NSWP-01](protocol/01-worlds.md), "Which kit a world was built with":** a manifest may say `kit`, the version of the kit the site was built with. A client may tell a visitor that a world's controls are older than its own, and that is all: it is never a warning, never changes whether a door opens, and never stops a crossing. A world that is behind is not a world that is broken.
- **The kit has a version** (`KIT_VERSION`, the spec's own, kept the same as this file's newest heading by a test). The reference worlds' and the template's builds write it into the manifest; the kit writes it on the page as it reads the arrival; `nswp check` says a site's beside the tool's own; the probe reads which kit is really running; the engine script has `NSWP.KIT`.
- **Updating is one step, and can be none.** The template has `npm run update`, which takes the newest kit and plumbing from the template's own repository and leaves the world's own files alone, and `npm run update -- --check` to ask without changing anything. A scheduled job opens a pull request when a newer kit is out, for the owner to read and merge ([keeping-up.md](docs/keeping-up.md)).
- **In BitPortal:** the Airlock says, under "More about this place", when a world was built with an older kit than BitPortal knows, or doesn't say. It changes nothing else.
- **What was not built, on purpose:** a copy of the kit that every world loads live from one address. Whoever controlled that address would control every world at once, an owner would have no say in what ran on their own site, and one outage would take every world's controls with it. What must always be current (signing in, a look, the Airlock, lists) is in the visitor's client already, so worlds get the newest of it the day the client does.
- **Status (2026-11-19):** not deployed.

## 0.20.0

What a visitor prefers, in every world.

- **[NSWP-11](protocol/11-the-visitors-console.md), "Settings that travel":** a filled screen and the intense way of moving are now standing preferences, not a record of what the visitor last did. `full` means "prefers a filled screen" and a new `intense` means "prefers the intense way at a desk". Every world they enter starts that way. Pressing Escape, or being on a phone for a while, changes nothing: only their own hand on the control does. Before, `full` was whether the screen happened to be filled as they left, so leaving fullscreen for a moment in one world left the next one unfilled.
- **Two new settings for a flat screen:** `look`, how fast the view turns under a mouse or a finger (0.25 to 3 times the world's own), and `fov`, how wide they see at a desk (50 to 110 degrees; left out, each world's own). Both have a control in every world's console (`look-speed` under Moving, `fov` under View), travel with the visitor, and are the same everywhere.
- **In the kit:** `desk.ts` (`lookScale`, `visitorFov`, `watchFov`, `addDeskControls`, `onDeskChange`); `prefersFullscreen()`; `addViewControls` adds the controls and keeps the camera to the visitor's width. **For other engines:** `NSWP.kit()` gives `lookSpeed` and `dragLook` already scaled and `fov`, read again on a `changed` event; the Godot visitor follows them.
- **In BitPortal:** Settings has "In every world": fill the screen, move the intense way at a desk, how fast the view turns, how wide you see. The Airlock starts from what the browser keeps for the visitor, so a door opened from the front page takes their preferences along. With "Keep my settings with my profile" on, they are in that note.
- **Status (2026-11-19):** not deployed. On the local server in Chrome: preferences set once in Settings; two worlds in turn each started the intense way and filled the screen at the first key, the second after fullscreen had been left with the browser's own exit in the first; then fullscreen and intense turned off and the speed and width changed in a world's menu, and the room at home started that way and kept it. The Godot example, arriving with preferences, started the intense way with its speed doubled and its width at 90°, and followed both as they were changed in its menu. **Not tried:** a real mouse by hand (whether "fast" feels right), Firefox, Safari.

## 0.19.0

One coherent "you": signed in everywhere, one look everywhere, and the same menu everywhere.

- **[NSWP-10](protocol/10-identity.md), "Signed in everywhere":** a visitor signs in once, in their own client, and is signed in wherever they go. No world has a sign-in of its own, so there is nothing to sign in to one by one. A client that does this says so where they sign in, with what it gives away, and puts the way out beside it. A pass still never goes to a site that hasn't proved who it is, and never on a link's word.
- **The place a visitor signs in may be somewhere to stand,** reached by the crossing's room like any other place, so nobody is dropped from a world onto a page. In BitPortal it now is: the room's ground and sky, the crossing's room opening as they arrive and closing as they leave, and BitLogin on a panel in front of them.
- **[NSWP-05](protocol/05-looks.md), "Changing a look":** "Change how you look" is in every world's console, under "You". Like signing in, it leaves for the visitor's own client (`who=look`, [NSWP-02](protocol/02-doors.md)) and brings them back wearing it. A world never edits a look and never sends one back: a look a world could write is a mark it could follow a visitor by. In BitPortal the look is changed in the room, from the menu, with the visitor's own figure standing there to show them: the same controls on a phone, at a desk and on a headset's wrist.
- **[NSWP-11](protocol/11-the-visitors-console.md), "What is in it":** one order for every menu and taskbar. The kit orders the things every place has (home, the headset, the room, the microphone, jump), so the first key is the way home in every world whatever order a world's code added things in. Sections have one order too, with Sound and Display in it. The section for how the controls look is now called "Display", since "your look" is how other people see you.
- **What was different and is now the same:** the seven reference worlds had "Home, Join", the template "Home, Doors, Join", and their Travel sections began with different things. The worlds had no Panels section and the template did. Sound came after Help. All of them now have the same things in the same places. A world with no room has no Join, and that is the only kind of difference left.
- **[NSWP-07](protocol/07-homes.md):** a world that can be a home offers the way to their doors to the visitor whose home it is, where every other world offers the way home, not beside it for everyone.
- **In the kit:** `portal.changeLook()`, `figureAction`, `STANDARD_ORDER`, `hud.setOpen(true, section)`, a swatch whose colour follows what it shows, and `leaving` on `addViewControls` may bring the crossing's room up first. **For other engines:** `NSWP.changeLook(state)` and a `figure` event (script version 6); `Nswp.change_look()` in Godot.
- **What this does not do:** draw the sign-in inside a headset session. An immersive session can't show a page, and a password is typed into one. From a headset the sign-in is seen on the headset's flat screen, and the world offers the way back into VR after.
- **Status (2026-11-19):** not deployed. On the local server in Chrome: from a world's menu by its crossing's room to the sign-in place and back; to the room to change a look and back wearing it; with the Airlock's throwaway test identity, by name with nothing chosen, and as a guest once "as a guest" was set; the menus of the room, eight worlds and the Godot example listed side by side. **Not tried:** a real BitLogin sign-in, a headset, a real phone.

## 0.18.0

Signing in from inside a world.

- **[NSWP-10](protocol/10-identity.md), "Signing in from inside a world":** a visitor no longer has to go home to sign in. Every world's console has a control under "You" that says who they are there ("You are a guest here. Sign in", or "Here as Alice. Switch profile, or go as a guest"). Pressing it leaves for the visitor's own client, which asks them on its own page, and brings them back to the same world: by name if they chose that, as a guest if not. A world still never shows a sign-in and never holds a key. The control is a door, and that is all it is.
- **[NSWP-02](protocol/02-doors.md):** a new flag on a door, `who=1`, which a world puts on a door back to itself. It is a request and nothing more: it signs nobody in, sends nobody by name and skips no check. A client with no sign-in ignores it.
- **A world's own door** is the announcement its manifest lists for its address (`doorFor` in the core, `portal.here()` in the kit), so the visitor's client can check it like any other and hand over a pass.
- **In the kit:** `portal.signIn()`, and the control comes with `addViewControls`, so a world built with the kit or the template has it with no code. The console has a standard "You" section, second after Travel. **For other engines:** `NSWP.signIn(state)` and an `identity` event (engine script version 5); `Nswp.sign_in()` in Godot. A world may draw the button anywhere in its own interface: `identity` in [NSWP-11](protocol/11-the-visitors-console.md)'s table.
- **In BitPortal:** the Airlock sends a `who=1` door to the sign-in page, keeping the door for the tab. The page offers "Back to *the world*, by name", with what going by name gives away written under it, and "Go back as a guest". The way back leads only to BitPortal's own Airlock, which checks the door. Asking for a name that can't be given (the site hasn't proved who it is) stops at the Airlock and says so.
- **The sign-in page's profile box** was half the page's width with BitLogin's small text inside it. It now takes the page's width when signed in, and BitLogin's element is scaled as one piece to match the page's text.
- **What this does not do:** put the sign-in inside a world. The page changes to the client's and back. That is deliberate: a sign-in drawn inside a world is what a phishing world would draw, and a visitor's real protection is the address of the page they type into.
- **Status (2026-11-19):** not deployed. On the local server in Chrome: from a world's menu to the sign-in page and back to the same world as a guest; and by name with the Airlock's throwaway test identity, where the world's control then read "Here as Test visitor". A link with `who=1` to a site nobody announced showed the sign-in page and then the Airlock's whole screen. **Not tried:** a real BitLogin sign-in in this flow, a headset, a phone, Godot in a browser (the script and the addon were built, and the Godot example was not re-exported).

## 0.17.5

Settings between devices, and whose business that is.

- **[NSWP-11](protocol/11-the-visitors-console.md), "Settings that travel":** what goes through a door is the settings a visitor has now. Keeping them with the visitor's profile, so that another device starts from them, is the client's business and never a world's. A world never reads such a note: it couldn't open it, and a world asking relays about its visitors would be a way to follow them. The arrival stays the only place a world learns anything about its visitor.
- **In BitPortal:** a signed-in visitor can turn on "Keep my settings with my profile". One note on their relays (NIP-78, kind 30078), sealed with NIP-44 to their own key by BitLogin, fetched behind the browser's own copy, with the newer of each section kept. Where they have been, per-device consents, computers and files never go in it. Off until they turn it on.
- **Status (2026-11-18):** not deployed. Tried with throwaway keys and no relay: unit tests, and in Chrome with a stand-in key and a shelf in the tab's own storage, where a wiped browser got its settings, volumes, way of moving and a saved door back and nothing was sent to a relay. **Not tried:** a real sign-in, two real devices, a real relay.

## 0.17.4

The visitor's things in a world's own interface, and a filled screen back at the first press.

- **[NSWP-11](protocol/11-the-visitors-console.md), "Drawing it yourself":** a world may put any of the visitor's things into an interface of its own, wherever it likes and drawn its own way: the way home on its pause menu, the volumes on its settings screen, a button that brings the whole console up. What makes that safe is that it is the same thing behind the button: it does what the console's does, reads and writes the visitor's own settings, and "home" is the visitor's home, never the world's. The document lists them by the names a world presses them by.
- **For other engines:** `NSWP.view()`, `NSWP.run(id)`, `NSWP.open(on)` and a `changed` event in the engine script; `Nswp.console_view()`, `Nswp.run(id)`, `Nswp.open_console()` and `console_changed` in Godot. In the kit this was already `controls.view()`, `controls.run()` and `hud.setOpen()`.
- **Fullscreen is the first thing looked at on arriving.** It was looked for only once the place was built and the crossing's room had started to open, so the screen filled a moment after the doors did. Now it is looked for as the arrival is read, before anything is built, and taken at the visitor's very first press of any kind: a key, a click, a touch, or a key already held as they walked through the door. If a press isn't one the browser will take, the next is tried. A hint says so if the screen is still waiting.
- **What can't be done:** filling the screen with no press at all. A browser gives up fullscreen whenever the page changes and fills it again only on a press. That is the web's rule and no page gets round it.
- **Status (2026-11-18):** not deployed. In Chrome on the local server, arriving in the Gallery with the screen marked as filled: a key pressed while the crossing's room was still shut filled the screen before its doors opened; leaving fullscreen afterwards held. **Not tried:** a key held across the crossing (a test can't hold one through a page change), Firefox, Safari.

## 0.17.3

An Airlock that is only seen when there is something to see.

- **[NSWP-02](protocol/02-doors.md), "How many actions a crossing takes":** an Airlock goes straight through to a place the visitor knows. Its question is for somewhere new; asked at every door, it teaches people to press Continue without reading. "Knows" is narrow and every part has to hold: the site proves it is who it says, this time as before; the client's host lists it; the visitor has been through the Airlock to it before, with the same publisher; and nothing has changed, is warned about, or is waiting for an answer. If one fails, the whole screen is shown and they are asked.
- **In BitPortal:** on by default, and a switch in Settings ("Go straight through doors to places I've been before"). The first crossing to any world still stops and shows the real address. Later ones show where the visitor is going, with a Stop button, for the second or so the door takes to check, and then go. "Stop here" while it is checking, "Always stop here for this world", and the switch each bring the whole screen back.
- **Status (2026-11-18):** not deployed. On the local server in Chrome: the first crossing asked; the second went through in about a second with nothing pressed; from a room with a microphone on, joined went along and the microphone did not; Stop while checking, "always stop" for the world, the switch turned off, and a publisher that wasn't the one it had been each brought the whole screen back. **Not tried:** a headset, where it matters most.

## 0.17.2

One page for everything a world has to do and everything it may replace, and a probe that tries a world for itself.

- **[docs/integrating.md](docs/integrating.md):** the agreement and the defaults, on one page. Eleven things every world keeps, each with where it is written. Then what the kit gives by default (the menu, the sounds, the music, the doorway, moving, the marks on the floor, the crossing's room, how visitors look, rooms, panels), how to replace each, and the one thing that must stay true when you do. Four ways to build, and a table of everything that goes with a visitor and whether they are asked about it.
- **Signing in is not on either list.** It belongs to the visitor's client and never to a world. In BitPortal it is BitLogin, and a world can't replace it because it isn't in a world. The protocol itself names no sign-in.
- **`scripts/probe-world.mjs`:** tries a world on a phone-sized touch screen, at a desk and with a made-up headset, and says for each whether it loaded and drew, didn't load at all, or couldn't be confirmed. For whoever lists worlds, so that what a world's maker declares isn't the only thing a visitor is told. An Airlock can't do this at the moment of crossing: loading a world is visiting it.
- **In BitPortal:** the Airlock is cut down to where the door leads, what has to be known or answered, and the way through, with the rest under "More about this place", which holds a crossing while it is read. It says, before a visitor goes, when a world failed when tried on their kind of device or its maker says it isn't for it. And the sign-in page is BitLogin drawn in BitPortal's colours, with staying anonymous and switching profile beside it.
- **Proposed in [NSWP-08](protocol/08-lists.md):** carrying what a curator found in the list itself, signed with it.
- **Status (2026-11-18):** not deployed. The probe was run against the live reference worlds and the other sites on BitPortal's list; what it found is in BitPortal's repository. Its "works" means a page loaded and drew under a software renderer, or a session started with a made-up headset; it is not a person trying the world on a real phone or headset.

## 0.17.1

Marks on the floor for a casual walk, and a door that answers only from near it.

- **Where a press would take you.** Moving the casual way on a flat screen, a ring on the floor follows the pointer, on the spot a press would walk to. Once pressed, a dot marks where the visitor is headed and a dotted line runs from their feet to it. They are drawn for that visitor alone: nobody else in the room is told anything about them. A finger has nothing to hover with, so a touch screen has the dot and the line and no ring.
- **A door answers from within ten feet** (`DOOR_REACH`). Nearer than that it lights when pointed at, and a press goes through it. From further off it is not lit, and a press on it is a walk towards it, so a stray click on a door across the room no longer starts a crossing. Walking into a doorway always goes through. The menu still lists every door.
- **Moving the intense way, a doorway is walked into.** F and a click no longer go through a door; they still press panels and buttons.
- **A press reaches six metres, where it reached three** (`TAP_REACH`). Standing up and looking level, the floor nearer than about 2.8 metres is below the bottom of the screen, so at three metres the dot and nearly all of the line could not be seen. It is still a walk at the keys' pace, and it is shown before it is taken.
- **The reference worlds, BitPortal's room, the world template and the Godot addon** all have these.
- **Status (2026-11-18):** not deployed. In Chrome on the local server, in the Gallery: the ring sat where the pointer was and no further than six metres; a click showed the dot and seven dots of line, and the visitor arrived on the dot with the marks gone; moving the intense way there were no marks; on an emulated touch screen, a tap showed the dot and the line and no ring. Five metres from a door it was not lit and a press walked to two metres from it; there it lit, said where it led, and a press went through. Moving the intense way, F and a click on it did nothing and walking in went through. The same in the Godot example. **Not tried:** a headset, a real phone.

## 0.17.0

Settings that travel. A protocol change: one new flag on a link (`set=`) and one new field in the arrival context (`settings`), in [NSWP-11](protocol/11-the-visitors-console.md).

- **The problem.** Each world is a different website, and a website can only remember what a visitor chose on that site. So someone who turned the music down, made the text larger or filled their screen had to do it again in every world.
- **What travels now:** their volumes (all off, effects, music, voices, the room's hum), the size of text and controls, whether things move, their hands in a headset (which wrist, which stick, how far a turn goes, the view narrowed), and whether their screen was filled. A world says them on the link; the visitor's client passes them on; the world they arrive in starts from them in place of what it remembered. They go home too, so what was changed in a world is not forgotten on leaving it.
- **A screen that was filled is filled again** at the visitor's first key or press on arriving. A browser gives up fullscreen whenever the page changes and fills the screen only on a press, so that is as soon as it can be.
- **What never travels this way:** anything that would need asking about. A microphone, who is blocked and hearing other people's music keep their own rules. A world's colours stay the world's.
- **They are preferences.** A forged link has turned a volume down. Nothing is asked, nothing is shown, and a reader keeps what it knows and is in range and ignores the rest.
- **In the kit** (`settings.ts`): each part that holds a setting begins from `arrivedSettings()` and reports what the visitor has now; `arrival.read()` and `portal.go()` do the rest. Nothing for a world to do.
- **Fixed on the way:** on a development server, an arrival longer than 300 characters was not followed to its local copy and went to the real site. A long arrival is the normal case once it carries settings or a pass.
- **Status (2026-11-18):** not deployed. On the local server in Chrome: music off, effects low, larger text, less motion and a filled screen, set in the Gallery; the Grove began with all of them, and filled the screen again at the first key; a volume changed in the Grove was there in BitPortal's room on coming home, with the rest. The Godot example began from settings it arrived with (music off, larger text, the screen filled at the first key) and sent them on through its door. **Not tried:** a headset (its hands travel, untested), Firefox, Safari.

## 0.16.1

Arriving as you left, walking straight through a door, and knowing what is playing.

- **Intense stays intense through a door.** A visitor moving the intense way arrived in the next world with the grabbing-hand pointer of the casual way, and had to click before the mouse would look again. A browser hands a page the pointer only after a press, and they had pressed nothing there yet. Now the mouse looks round at once, by its own movement over the view, with the pointer's picture hidden and the dot in the middle; the pointer itself is taken at their first key or click, with nothing asked. Walking with the keys never needed the click, and now takes the pointer too.
- **Walking into a doorway goes through it.** The crossing's room came up round a visitor however they took a door. It still does for a door chosen from where they stand (a click, a trigger, the menu). A visitor who walks into a doorway is already going through it: nothing is brought up, and they go at once. They arrive standing in the room at the other end either way. In the reference worlds, walking into a doorway on a flat screen now goes through it at all; it only did in a headset.
- **What is playing.** The Sound section names the piece of the place's music that is playing, by its file's name ("Playing here: room-e. Next of 8"), and pressing it goes on to the next. "Music: off" still silences it.
- **Godot's visitor** arrives moving the intense way with nothing to click, the same.
- **Status (2026-11-18):** not deployed. In Chrome on the local server, arriving in the Gallery, BitPortal's room and the Godot example moving the intense way, with nothing pressed: the pointer's picture was hidden, the mouse turned the view (200 pixels, 25 degrees), and the first key took the pointer. In the Gallery, a door chosen brought the room up, and a doorway walked into led to the Airlock with the room never coming up. The Sound section read "Playing here: music. Next of 2" in the Gallery and "room-b. Next of 8" in BitPortal's room, and pressing it went on to the next. **Not tried:** a headset, Firefox, Safari (which may be stricter about taking the pointer on a key).

## 0.16.0

The visitor's console over a world's own interface, and arriving in the form you left in. Both are now part of the protocol: [NSWP-11](protocol/11-the-visitors-console.md).

- **The summons.** A world with an interface of its own could already put the traveller's controls away altogether. A visitor then had no way to bring them back unless the world offered one. Now one gesture on each kind of device is the visitor's in every world, and brings their console up over whatever the world is showing, at any level, whatever the world has done with the keys: the key left of 1 at a desk, two fingers held still on a touch screen, B or Y held in a headset. No world uses it for anything of its own.
- **Coming and going leaves nothing behind.** The console is drawn over everything while it is up. The world is told (`menuOpen`, `menuClose`). When it goes, a hidden console leaves the screen exactly as it was, whatever had the keys has them back (the world's own menu, if that was open), and the world never heard the key.
- **Hidden means hidden, and no longer means out of reach.** So a world that hides the console no longer has to rebuild the visitor's things in menus of its own. The one case where that duty stands is a headset with tracked hands and no controllers, which has no summons for a hidden console yet.
- **The same form on the other side** (`form=touch` or `form=desk` on a door's link, `form` in the arrival context). A visitor on a touch screen arrives laid out for touch, and one at a desk for a mouse and keys. Most devices can only be one, and a world worked that out already; this is for the ones that can be both. A world follows it where the device can and ignores it otherwise. Headset to headset was already carried (`xr=1`, `immersive`). It is not sent on the way home.
- **In the kit:** `mountHud` listens for the summons before the page hears anything (`ui/summon.ts`); `createXrInput` takes `onSummon`; `startingForm()` and `currentForm()` (`form.ts`) say what form a visitor is in, and the kit carries it through a door. The engine script has `NSWP.presence()` and `NSWP.claim()`, and Godot `Nswp.set_presence()` and `Nswp.claim_keys()`.
- **The menu comes up on Travel,** where the way home is, until the visitor picks another section. It was coming up on Look.
- **What this is not:** a layer above a world. A web page can't draw over another site, so the console is still drawn by the world's own page, and a world built some other way keeps this only by choosing to. A client that is there whatever a world does has to be the browser (`browser/spec.md`).
- **Status (2026-11-18):** not deployed. In Chrome on the local server, in the Gallery, BitPortal's room and the Godot example, each having hidden the console and claimed every key, with a menu of its own open and focused: the world's own menu key did nothing to ours; the key left of 1 brought the console up and put it away; the world heard neither press; nothing of ours was on screen before or after; and the world's menu had the keys again. On an emulated touch screen, two fingers held brought it up and put it away, and a pinch did not. A visitor told `touch` at a desk with no touch screen stayed at a desk, and one who used touch left with `form=touch`. **Not tried:** a headset (the held button is tested as arithmetic), a real phone, and a real device that is both touch and desk (that choice is tested as arithmetic too).

## 0.15.6

Footsteps that sound like footsteps, and running and jumping however a visitor moves. Nothing in the protocol changes.

- **Footsteps.** Each was the same recording at the same loudness, a thousand times a visit. Now a step is under half as loud as any other cue, and no two are alike: each is up to a semitone and a half higher or lower, lighter or heavier, softer or brighter, and a touch to the side of the foot that made it. One foot falls a little lower than the other. It is done as each is played (`stepShape` in `sound-store.ts`), so no sound file was added or changed, and a world's own step gets the same.
- **Running, in every way of moving.** It was Shift, moving the intense way at a desk, and nothing else. Now: Shift with the keys moving the casual way too; two clicks or two taps on the floor run there (`createStroll` does this itself); and in a headset, walking smoothly, pressing the moving stick in runs until the stick is let go. One number for all of them (`RUN`).
- **Jumping** (`jump.ts`, `addJump`): the same small jump everywhere. Space at a desk, a Jump control kept at hand where there is no keyboard, and A or X in a headset. It takes the same time at any frame rate, changes nothing about where a visitor may stand, and no step is heard in the air.
- **The reference worlds, BitPortal's room, the world template and the Godot addon** all have both. BitPortal's room and the template now walk at the kit's pace with the keys (they were a little slower).
- **A headset moving the casual way has no run:** it moves a step at a time, so there is nothing to speed up. It has the jump.
- **Status (2026-11-18):** not deployed. On the local server in Chrome, in the Gallery, BitPortal's room, the template and the Godot example: the ten or so steps of a short walk all differed, over about three semitones, at between 0.28 and 0.43 of a cue's level; Shift ran faster than a walk moving both ways; two taps ran and one walked; Space lifted the visitor 0.45 m and put them down, and didn't open the menu. In Godot: 2.4 m/s walking, 4.3 running, and the Jump control at hand on an emulated touch screen. **Not tried:** a headset (the stick and the A button are tested as arithmetic only), a real phone. **Nobody has heard the steps:** the numbers say they differ and are quieter, not that they sound right.

## 0.15.5

Links that lead to the local copies on a development server, and the kit's own menu, sounds, doorway and movement for a world made in Godot. Nothing in the protocol changes.

- **Links on a development server.** A site is built for its real address and stays that way, so what is tried is what gets deployed. While it is served from a developer's machine, the server publishes a map, real address to local copy (`/.well-known/nswp-local.json`), and a page follows it when it sends the browser on: a door in the local Gallery leads to the local Airlock, and on to the local Grove. Once deployed, a page asks for no map and every link is the real address. Nothing is switched. See [docs/local-server.md](docs/local-server.md).
- **Three limits on that** (`packages/core/src/local.ts`): only a page that is itself on a local address over plain http asks for a map; a map can only lead to a local address; and only the last step changes, so what a door says, what an Airlock checks and what an announcement is signed over are still the real address. The Airlock says on its card when it is sending a visitor to a copy.
- **The engine script carries the kit's menu and sounds** (`packages/sdk/src/engine-menu.ts`): the same menu, drawn by the page over an engine's canvas, and the same sounds, at the volumes the visitor set. An engine asks each frame what the visitor chose (`NSWP.events()`), and says how far they walked so their steps are heard. `NSWP.kit()` gives the numbers every world shares.
- **Godot gets the defaults.** `NswpGate` is the standard doorway: its frame is the kit's own model, written out as a mesh by the kit's modelling code, and its metal, its field of light and its glow are the kit's shaders written for Godot. `NswpVisitor` moves the casual way or the intense way at the kit's speeds. `Nswp.menu()` puts the menu and sounds on. Each can be replaced: `NswpPortal` is still a door with nothing drawn.
- **Shared, so they can't drift:** the doorway's size (`gate-size.ts`), the fullscreen control (`ui/fullscreen.ts`), the words on the desk control (`fps.ts`) and how far a drag turns the view (`DRAG_LOOK`) are each in one place that both the Three.js kit and the engine script read. A test fails if the numbers written into the Godot addon stop matching.
- **`npm run engine:check`** now covers the doorway's mesh and the sound files copied into the addon, as well as the script.
- **Status (2026-11-18):** not deployed. On the local server, in Chrome: from the Gallery, a door led through the local Airlock to the local Grove, and the way home to the local BitPortal, on this machine's address and on its network address; the Godot example's door did the same. The Godot example was tried with a mouse and keyboard: the menu, a door lit and described when pointed at, a click on the floor walking exactly the kit's reach, a drag turning the view, the mouse looking round, a run with Shift, and the menu opening when the pointer is taken back. A tap on an emulated touch screen walked the same reach. **Not tried:** a real phone, a real headset, Firefox, Safari, a pass by name on a development server. Nobody has listened to the sounds in Godot. **Not in the Godot addon:** moving in a headset, the crossing's room, the view through a door, other people.

## 0.15.4

The Godot addon has been run, and there is a world made with it to look at. Nothing in the protocol changes.

- **An example world in Godot** (`engines/godot/example/`, with a project file beside it): two entry points, a door to the Gallery, the way home and the way into a headset, in one script. `npm run build:godot` exports it for the web and puts the kit's script beside its page; it needs Godot 4 and its web export templates.
- **The local server** serves it with the other sites, when it has been exported.
- **The addon needed no changes** to run. Its README now says what was run and what wasn't, and that Godot needs the browser's WebXR Layers for a headset session.
- **Status (2026-11-18):** run in Godot 4.7.2, exported for the web, in Chrome on a flat screen: an ordinary link stands the visitor at the main entrance; an arrival naming the balcony stands them there, carries how they move, and is taken out of the address; walking into the door leads to their Airlock with where they are going; the way home leads home. With a made-up headset on the page, Enter VR is offered, and a session that can't start says why. **Not tried:** a session in a real headset (the made-up one lacks what Godot needs), a phone, Firefox or Safari.

## 0.15.3

Worlds in other engines, starting with Godot. Nothing in the protocol changes: it never said how a world is drawn.

- **`engines/nswp-engine.js`:** what makes a website a world, as one script with no rendering in it: how the visitor arrived, a door out, the way home. Text in and text out, since that is what any engine can pass to a page. It runs under the same strict content policy as the reference worlds.
- **A Godot addon** (`engines/godot/addons/nswp/`): an `Nswp` autoload (`arrival`, `place()`, `go()`, `home()`, `doors()`) and an `NswpPortal` node for a door. It ends a headset session before a crossing and carries how the visitor moves.
- **[docs/other-engines.md](docs/other-engines.md)** says what any engine has to do, and what it draws for itself.
- **Not in it:** rooms (other visitors and their voices), and Unity or Unreal.
- **Status (2026-11-18):** the script is built and tried in Chrome on a bare page: an ordinary link, a full arrival read and taken out of the address, a pass for this site giving a name and one for another site giving none, doors refused with a word for why, and `go`, `home` and `doors` each leading to the right Airlock address. **The Godot addon is written and has not been run:** Godot isn't on the machine this was written on.

## 0.15.2

Signs that are the right size wherever you stand, a crossing that nothing pokes into, and a way to try builds on your own machine.

- **Signs.** A sign made to be read from across a room filled the screen of anyone standing next to it: it was a size in the world, and what a reader needs is a size in their view. Two rules now. On a flat screen, what something is goes beside the controls: `controls.setTarget(name, detail)` shows a small card, always the same size, never in front of the thing. In the world, `viewScale(distance, { at })` keeps a sign the same size in the visitor's view, within limits.
- **BitPortal's room** follows both: pointing at a door shows its address, what it is, why it is there and how to go, in a card over the buttons. The sign that hung in front of the door is a headset's only, low on the door and a steady size. The first-visit hint moved the same way.
- **The crossing's room is drawn over everything.** It stands round the visitor wherever they are, which may be half inside a bench or another person. It is now drawn last, on a cleared depth, so nothing shows inside its walls or through them; the visitor's own hands and console are drawn after it; and other people aren't drawn while it stands.
- **A local server** (`node scripts/serve-local.mjs`): the built sites, each on a port of its own, on this machine or the local network with `--lan`. A door still leads to the deployed sites, since each world is built for its real address.
- **Found on the way:** a ranking reason with nothing to say for itself was showing as the bare word "Tastes" in BitPortal ("…ranks it highly and Tastes"). It is left out.
- **Status (2026-11-18):** built, not deployed, and running on the local server. Looked at in a browser: a door's card the same size from the middle of the room and from the doorway, with the view through the door clear; and the crossing's room stood in the middle of the Grove's hearth, with none of its crystals showing inside. The headset's sign was not looked at in a headset.

## 0.15.1

The two ways of moving have one pair of names, at a desk and in a headset: casual and intense.

- **"Game controls (FPS)" is now "Desk controls: casual / intense".** Nothing about them changed but the name.
- **A headset has the same switch:** "Headset controls: casual / intense". Casual is stepping, turning a notch at a time, with the view narrowed while moving, as it was. Intense is one stick walking and the other turning, smoothly, with the whole view. Until now those were four separate settings; they still are, underneath, for fine tuning.
- **Each device keeps its own.** Choosing intense at a desk never makes a headset slide. Smooth movement in a headset makes some people ill, and that choice is made in the headset.
- **The preference that travels is `moving=intense`,** on the link and in the arrival, in place of the `fps` flag 0.15.0 gave it for a few hours. Nothing had shipped with the old name. It applies to the device the visitor arrives on.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome and an emulated headset: both switches, the headset one setting and unsetting smooth walking, smooth turning and the narrowed view; arriving from a headset intense in the headset and casual at the desk, and the other way round.

## 0.15.0

Game controls on a desk, and fullscreen.

- **Two ways to move on a desk.** The one there was stays, and is what a visitor gets: click where you want to stand, drag to look round. The new one is for people who play games: the mouse looks, W A S D walk, Shift runs, F uses what is in the middle of the view (a click does too), and Escape brings up the menu. It is turned on in the menu, under Moving, and kept for the site.
- **Offered where there is a mouse.** Not on a phone, and it stands down in a headset.
- **Escape is the menu** because a browser takes the pointer back on Escape whatever a page wants. Closing the menu goes back to looking, and where the browser won't allow that yet, a click does.
- **Fullscreen,** in the menu under View. In fullscreen, where the browser allows it, one press of Escape is the menu and holding it leaves.
- **It travels** ([NSWP-02](protocol/02-doors.md), [NSWP-03](protocol/03-arrival.md)), so a visitor who chose it in one world has it in the next. A preference only: nothing is asked. (Its name on the wire changed in 0.15.1, before anything shipped.)
- **The kit:** `createFps`, with `lookAfter`, `strideOf` and `heldKey` for anyone building their own. The reference worlds, the template and BitPortal's room use it.
- **Not in it:** jumping and crouching (the kit has neither), moving a panel by its bar while the mouse is looking (bring up the menu first), and changing the keys.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome on one machine, in the Gallery, the template and BitPortal's room: off to begin with; turned on and kept; the first click taking the pointer; the mouse turning the view; W and S walking, Shift running at about one and three-quarter times the pace, and standing still with nothing held; Escape opening the menu with the pointer back, and a click looking again; F going through the door in the middle of the view; arriving with it on when the visitor's client says so; fullscreen on from the menu; and the ordinary way of moving still working when it is off. Not tried by a person with a real mouse, where how fast the view turns is the thing to judge.

## 0.14.2

A second piece of music for every place.

- **Twelve more pieces the owner picked** are in: one for each reference world and for the default (`music-2.ogg`, `music/default-2.ogg`), and four for BitPortal's room. Each place now plays two in turn, and the room eight.
- **They were made with YuE2,** a music model, on the owner's own machine. The agent that made them reported the model's terms for redistributing output as unclear, and they were left out of 0.14.1 for that reason. The owner settled it on 2026-11-18 ("YuE2 is clear for us to use. Ship them"), and the kit's sounds README records that.
- **Two to listen to:** the Observatory's second piece has one sharp sound at about 62 seconds, and the Workshop's has five between 57 and 84 seconds, which may be the plucks it was asked for. Measured, not judged by ear.
- **Status (2026-11-18):** built, not deployed.

## 0.14.1

The sounds are recorded now. The owner chose them by ear.

- **Seventeen cues, a room's hum and a piece of music** come with the kit as files (`packages/sdk/sounds/`), chosen by the owner from candidates made for this project. The cues came from a sound-effect model under the Apache licence and from code; the hum and the music were made in code. That folder's README lists each and where it came from.
- **The ones made in the browser stay** as what plays where the kit's files aren't served or a file can't be played.
- **Several for one cue.** A cue may have several files and one is chosen each time, never the same twice running: drop and hover have two each. A world may do the same.
- **Several pieces of music for a place** play in turn, each fading into the next with the loudness held level. A single piece fades into itself the same way, so a loop has no seam and no dip.
- **The room's hum** is its own layer under the music, with a switch of the visitor's own. A world names its own or says none.
- **Each reference world has its own music** (`sites/<name>/sounds/music.ogg`).
- **Nothing is fetched before a visitor's first touch** but a small list of what there is.
- **Played as it arrives, not held whole in memory:** a minute of music held whole is tens of megabytes.
- **Not included:** twelve more pieces of music the owner also picked, from a model whose terms for redistribution are unclear. They wait on the owner's decision.
- **Status (2026-11-18):** built, not deployed. Measured in Chrome on one machine: in the Grove, the template and BitPortal's room, only the list fetched before a touch, then nineteen cue files, the hum and the place's music; all seventeen cues heard from the files; the hum's switch changing what is heard; and, with two six-second pieces of steady noise as a world's music, three hand-overs in twenty seconds with the loudness staying within about three per cent. Not listened to in the game by anyone yet, and not tried in Safari, where the MP3 forms are what would play.

## 0.14.0

Blocks that travel: someone blocked in one world stays blocked in the next.

- **Why it needed the protocol.** A block is carried out in a visitor's own browser, on one site. Each world is its own site, so a block made in the Gallery meant nothing in the Grove. What goes everywhere a visitor goes is their own client, so the list is the client's.
- **`blocked` on the link** ([NSWP-02](protocol/02-doors.md)): a world reports the people its visitor blocked there during this visit, by identity key.
- **`blocked` in the arrival context** ([NSWP-03](protocol/03-arrival.md)): the visitor's client hands their list to each world they arrive in. The world leaves them unconnected to anyone on it, for that visit, and keeps nothing.
- **A link is something anyone can write,** so a client never adds to the list unseen: it names who, and the visitor says yes. It doesn't hurry past the question. Nobody is taken off the list by a link, ever.
- **Only people who go by name.** A guest is a new key each visit.
- **The cost:** each world arrived in learns the keys on the list. BitPortal says so where the list is kept.
- **BitPortal:** the Airlock shows who a world reported, with a box to tick ("Block this person everywhere you go"), unticked. Settings on the front page lists everyone blocked everywhere, with Unblock, and anyone reported on the way home, still waiting for an answer. People blocked in BitPortal's own room are part of the list already. In a world, the People part of the menu says how many are blocked wherever the visitor goes.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome with the Grove, the Gallery and BitPortal answered from their builds at their real addresses, every relay the test, and throwaway keys: someone who goes by name blocked in the Grove; the link reporting her; the Airlock naming her, unticked, with no countdown; ticked, the two never connected in the Gallery, which kept nothing; not ticked, she was there; a link somebody else wrote adding nobody; a report on the way home waiting, shown in Settings, and forgotten there; and Unblock in Settings emptying the list. Not tried with a real sign-in.

## 0.13.5

Muting, in two parts.

- **A person's voice and their music are muted apart.** Select someone in the People list: "Mute their voice" and "Mute their music" are two switches. Their voice without their music, their music without their voice, neither, or both. Muting someone's voice no longer takes their music with it, as it did for one release.
- **Their music can be muted before they share any,** so it never starts.
- Blocking is unchanged: it ends the connection, so a blocked person's figure, voice, music and screen are all gone for the visitor who blocked them, and nothing of theirs can reach that visitor. Everyone else still sees them: only a room's host could remove someone for all, and rooms have no hosts yet.
- **Unblocking is plain to find.** The People part of the menu says how many people are blocked, in a room or out of one, with "Unblock" beside each name.
- **Status (2026-11-18):** built, not deployed. Tried with three visitors on one machine: a voice muted with the music still heard, the music muted with the voice still heard, and each put back.

## 0.13.4

Music shared with people nearby. Nothing in the protocol's signed formats changes.

- **Sharing.** A visitor playing their own music in a room can offer it to people near them, from the Sound menu.
- **Hearing.** Off until a visitor turns on "Hear music others share". Nobody's music reaches anyone who didn't ask, and nobody's leaves their device unless they offer it.
- **By distance.** It is full beside the person sharing, fades with distance, and is nothing at twelve metres. Past that it isn't asked for and isn't sent.
- **Under voices.** Shared music steps back while anyone is speaking and comes forward after.
- **The nearest two.** One visitor hears at most two people's music at once.
- **One person's music** can be silenced without silencing their voice. Blocking them covers their music too.
- **The sharer is told how many are hearing it.** Stopping, or leaving the room, ends it for everyone.
- **A world can switch it off** in its space (`sharedMusic: false`): a concert, a library. Each visitor's own music still plays for them.
- **On the wire:** a third line to each member, for music, agreed from the start and left empty, like the screen's. `mus:1` says music is offered and `hear:1` asks for it; both repeated while true.
- **What to know:** it goes from one browser to another and never through a server of anyone's. It is still playing music to other people, and what a visitor shares is theirs to answer for. And a microphone hears speakers: with both on, headphones, or the others hear it twice.
- **Status (2026-11-18):** built, not deployed. Measured in Chrome on one machine with three visitors and a stand-in relay: offered and unheard until a listener turned hearing on; then heard, and the sharer told one person was hearing it; a third who never asked sent nothing; a quarter as loud at seven metres; stopped at twenty and the sharer told nobody was hearing it; heard again on coming back; a third as loud under a voice and back up after; one person's music silenced with their voice untouched; and ended for all when the sharer stopped. Not listened to, and not tried across two networks.

## 0.13.3

Sound. Until now a place was silent but for voices. Nothing in the protocol's formats changes.

- **Cues.** A short sound for something that happened: a step, landing a jump, walking into something, a press, the menu, going through a door and coming out, someone joining or leaving, the microphone, a notice, an error. A closed list of seventeen. Each has a default made in the browser from tones and noise, so there is no file to fetch or license.
- **A place's own music.** When a world names none, the kit makes a quiet one from the place's title: held notes that swell and fade, with single notes over them. The same for everyone there, different from place to place.
- **A world's own sounds.** For any cue, a file on the world's own site to play instead, or null for silence; for the music, a file, or null for none. Whatever it doesn't name keeps the default. A file on another site is refused: it would tell that site who is here.
- **How loud is not the world's to say.** A world's cue is brought down to the loudness of the defaults, a cue over three seconds or half a megabyte is refused, and everything goes out through one limiter.
- **The visitor's volumes** are theirs, kept for the site: effects, music, other people's voices, and all sound off. No world sets them.
- **The visitor's own music.** Songs added from their own device, kept in the browser for that site. Only they hear it, and the place's music steps back while it plays.
- **Steps are made from how far a visitor was moved,** not from how their head sways, and nobody sends anybody a sound: what is heard of other people is their voice.
- **Nothing before the first touch.** A browser holds sound back until then.
- **The kit:** `createSounds`, `addSoundControls`, `controls.signal()` and `onSignal()`; `createStroll` says when a wall stopped it. The reference worlds, the world template (a `sounds/` folder and `"sounds"` in `world.json`) and BitPortal's room use them.
- **Not built:** sound placed in space (another person's steps where they are), a sound for grabbing and dropping with a controller, and sharing music with people nearby, which is its own piece.
- **Status (2026-11-18):** built, not deployed. Measured in Chrome on one machine, since nobody was listening: silence before the first touch; every cue heard; a walk of two metres making two steps; the menu heard; the place's music playing; all sound off being silence; volumes and a song kept through a reload; a song added from a file, played and taken out; and, in a copy of the template with sounds of its own, its step and its music used, a silenced cue silent, a five-second file refused in favour of the default, and a loud file brought down. **Not judged:** what any of it sounds like. Whether the defaults are pleasant is for ears.

## 0.13.2

A shared screen in a room (the browser plan's stage A4). Nothing in the protocol's signed formats changes.

- **Share your screen** from the Room controls, where the browser can offer one: a desk or a laptop. A phone or a headset can't share, and can watch.
- **Offered, not shown.** Sharing sends nothing by itself. Everyone in the room is told it is there, and it goes only to members who choose to watch. A room is open to strangers, and a picture nobody asked for is the easiest way to spoil one.
- **Watching** is in the People list, for someone who is sharing. Their screen opens on a panel of the watcher's own, which they move, size, make see-through, pin and put away like any other. Putting it away stops it being sent.
- **The sharer is told how many are watching.** Stopping, leaving the room, or the browser's own "Stop sharing" takes it from everyone at once.
- **On the wire:** the connection to each member has a line for a screen from the start, left empty, so sharing needs no second handshake. `scr:1` says a screen is offered and `watch:1` asks for it; both are repeated while true, as "I am recording" is.
- **What to know:** a room runs in the world's own page, so that world's code can see a shared screen as it can everything else in a room (§9.8). Share one window, and share in worlds you trust.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome on one machine with three visitors, a stand-in relay and a drawn picture in place of a real screen: offered and announced with nothing shown; one visitor choosing to watch and seeing live pictures on a panel; the sharer told "1 person is watching", then 2; a third visitor sent nothing until they asked; a panel put away ending it for that watcher; and stopping taking it down for all. Not tried with a real screen, across two networks, or in a headset, where whether its words can be read is the thing to judge.

## 0.13.1

Rooms: a visitor can stop hearing someone, or stop being in a room with them. Nothing in the protocol's formats changes.

- **Stop hearing someone.** Select a person in the People list, then "Stop hearing". They are still seen, still see and hear the visitor, and aren't told. It lasts while they are here.
- **Block someone** (§9.4, §9.8). The visitor's own browser closes its connection to that person and makes no new one. Nobody is asked, nothing is published, and the others in the room carry on. To the blocked person, the visitor has left.
- **What a block can hold on to.** Someone who came by name showed a pass for a key of their own, so the block is kept, on that site, and holds when they come back. A guest is a new key every visit, so blocking one lasts the visit and the room says so plainly.
- **Letting someone back** is in the same list, and takes effect the next time either side announces itself.
- **One wart, said plainly:** who someone is comes out only once connected, so a blocked named person is connected to for a moment each time they return, and then dropped.
- **Not built:** removal by a host, which needs rooms to have hosts (a room is still named by a string), and carrying a block list from one site to another, which would be a job for the visitor's own client.
- **Status (2026-11-18):** built, not deployed.

## 0.13.0

Smaller things that were in the way: a tap that moved too far, and having to join again in every world.

- **A tap is a walk.** On a phone or a desk, a tap or click on the floor was a jump of up to five metres: the room lurched. It is now a walk at the pace the keys walk, to a spot three metres off at most, and a second tap changes where it is headed. A headset keeps the jump, which is what sits well there, and so does anyone who asked for less motion (a short one). The kit has it as `createStroll`, `reachOf`, `TAP_REACH` and `WALK_SPEED`; the reference worlds, the world template and BitPortal's room use it.
- **Staying joined** ([NSWP-02](protocol/02-doors.md), [NSWP-03](protocol/03-arrival.md)). Someone in a world's open room who goes through a door arrives joined in the next. `joined=1` on the link a world sends them through, and `joined` in the arrival context their client writes.
- **And heard, if they have said so.** `mic=1` beside `joined=1`, and `mic` in the arrival. A link is something anyone can write, so a microphone travels only when the visitor has told their own client that theirs may stay on between worlds: off until then, remembered after. Joined alone is passed on by default, shown on the Airlock, and theirs to untick.
- **What doesn't travel:** a private room (the next world's open room is other people), and a microphone without joined.
- **A refresh keeps them in the room too,** with the microphone as it was. This tab only.
- **Told at once.** Arriving joined, a visitor is told others can see them (and hear them), and Leave is where Join was. Sound from the others starts on their first touch, since a browser holds it back until then.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome on one machine, with the Gallery, the Grove and BitPortal answered from their builds at their real addresses, every relay the test itself, and a microphone the browser made up: a tap, a click and a touch each walking three metres at walking pace; joined carried from the Gallery to the Grove, where someone already there saw them arrive; the microphone left off the first time and carried once the box was ticked, and the choice remembered; unticking "stay" arriving unjoined; a link written by somebody else arriving joined with the microphone off; a private room not travelling; a refresh; and the way home to BitPortal's room, joined. Not tried on a real phone, a real headset, or with a real voice.

## 0.12.0

Who a world is for, and a copy of the client that shows only what its host has listed.

- **`audience`, a tag on a world's announcement** ([NSWP-01](protocol/01-worlds.md)): `kids`, `general` or `adult`, in the maker's own word. An `adult` world also carries `content-warning`, which readers that don't know `audience` already read. A careful reader takes a world as adult when it says so, and also when it carries a warning and names no audience. A world that says nothing is unrated.
- **What a rating can't do.** It keeps honest makers' worlds where they belong and does nothing about a maker who lies. So a client that must not show adult worlds does two things together ([NSWP-08](protocol/08-lists.md)): it shows only worlds on a list signed by a key its host trusts, and it drops from those any that say they are adult.
- **A host's list is an ordinary list.** Kind 30004, signed by the host's key, under a name the client knows. No new kind, and nothing a relay or a world has to do.
- **Hashtags.** `t` tags were already topics. A client may now let a visitor ask for more or less of one, and rank by that on the visitor's own device ([NSWP-08](protocol/08-lists.md)).
- **BitPortal, as hosted at bitblocks.network (§15):** shows a world only when its operator's key has listed it or it is in the starter set, and never a world for adults, in the lobby, the room, saved doors or the Airlock. The operator, signed in, sees what is waiting and lists or unlists a world with their own signature. Someone who hosts their own copy sets their own key and their own answers in one file.
- **The world template** asks for `audience` in `world.json` and announces it.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome with made-up sites, a throwaway key standing in for the operator's, and every relay answered by the test: a visitor shown listed worlds only, and none for adults; a world with a warning and no audience held back the same way; the Airlock refusing to send anyone to an adult world while still showing its address; the operator shown what is waiting, listing one with their own signature, and every visitor then shown it; someone else signed in shown none of that; a hashtag asked for more of moving worlds up and getting a shelf of its own. Not tried with the operator's real sign-in. The seven reference worlds' announcements carry no rating yet: they show as "Not rated by its maker" until they are signed again.

## 0.11.0

A home of your own to start in. Three small additions to the protocol, and one decision in BitPortal's own design changed.

- **The decision that changed (§14.1).** A visitor's start was always BitPortal's own room and never their own site, for three reasons: it costs a crossing before they have chosen anything, its code can observe them, and when it is down there is nowhere to start. The first two don't hold for a world that is theirs and that they chose. The third is answered by keeping BitPortal's room to fall back to. So someone who has built a world may now choose it as their home.
- **`home`, a capability** ([NSWP-01](protocol/01-worlds.md), [NSWP-07](protocol/07-homes.md)): a world says it can be the place its owner starts. It is a promise of one thing: wherever it offers the way home, it offers the way to the visitor's doors.
- **`doors=1`** on an Airlock opened with no destination ([NSWP-02](protocol/02-doors.md)): the way to the visitor's doors, which is the client's own place and never a world. A client with one place for home and doors takes them there either way.
- **`home` in the arrival context** ([NSWP-03](protocol/03-arrival.md)): a visitor's own client saying it has brought them home, so the world can leave the way home out and show the way to their doors.
- **What a client should hold to** before a world may be someone's home (NSWP-07): it is theirs both ways (they announced its address with their key, and its site admits that key), it says it can be one, it is on an encrypted address anyone can reach, they chose it, and the client keeps a start of its own to fall back to.
- **The kit.** `portal.doors()`, `arrival.atHome()`. The way home is now labelled "Go home", since home is no longer always a lobby.
- **Status (2026-11-18):** built, not deployed. Tried in Chrome with two made-up sites and a throwaway key: a world from the template checked and chosen in BitPortal's Settings; a site that only claimed the visitor's key refused; going home with nothing asked; the way to their doors and back; and a home that doesn't answer, no longer admits them, or no longer says it can be a home, each ending in BitPortal's room with a word about why. Not tried with a real sign-in, a real announced world, or a headset.

## 0.10.6

Terminals in a world you are building. Nothing a world implements changes, and no world gains anything unless its owner gives it.

- **The rule was "never in a world", and for every world but your own it still is.** The owner decided on this one exception, behind three locks: the world is named in their home, by their own typing; their Bridge is started naming it (`--world`); and the computer asks before each terminal opens, saying which world.
- **A world grant** (kind 27303): names a Bridge and a world, lasts up to twelve hours, and is good for every connection until then, so a refresh doesn't end the work. A pass, a home's grant and a world grant are each refused as either of the others; the vectors hold every crossing.
- **Going there.** The home hands the grant to that world's address after the `#`, and the world takes it out of its address at once. A world never holds a signer or learns its owner's key.
- **The world template** is brought up to date: panels, the keyboard and library, speaking, see-through and pinned panels, staying put through a refresh, and "A terminal on your computer" for an owner who brought one. Anyone else who visits gets none of the last, and the terminal's code isn't even fetched for them.
- **`--allow-for` is counted for each asker by itself:** the home, and each world.
- **Found by trying it:** a world already open that is handed something in its address loaded nothing and left it there. It now notices, takes it out, and starts again. And thin letters went faint on a see-through panel; the step from gone to there is shorter now, so letters keep their weight.
- **Status (2026-11-18):** built, and BitPortal's side deployed. On the live room, with a throwaway identity and without leaving it: a world named on the sheet (a plain site refused), and what would be handed to it read back and checked: kind 27303, signed by the visitor, eight hours, readable at that world's address and nowhere else, accepted by a Bridge told about the world and refused by one that wasn't. Before that, on one machine with throwaway keys: the whole trip from BitPortal's room to a world built from the template, with a real Bridge told about that one world. The seven worlds and the Starter Home were not redeployed; they gain nothing from this but crisper see-through letters. Not tried on a real headset, or with a real sign-in signing the world grant.

## 0.10.5

Working in a place instead of visiting it: speaking, panels that come along, and a refresh that isn't a reset. Nothing a world implements changes.

- **Speak instead of typing.** A Speak key on the drawn keyboard and a Speak button on the terminal. Where a terminal's Bridge was started with `--voice`, the sound goes to the owner's own computer over the connection the terminal has, Whisper there turns it into words, and it goes nowhere else. Otherwise the browser's own recognition is used where there is one: on the device where the browser can, and after saying so where it would send the sound to its maker.
- **Speaking types, and never presses a key.** Words come back as one line. The Bridge and the page each strip anything else.
- **See-through panels.** A button goes round four looks. Dark parts can fade more than light ones, so a terminal can be letters hanging in the air.
- **Pinned in the view.** A pinned panel comes along. On a flat screen it keeps its place on the screen; in a headset it stays put while the visitor looks about and comes round when they turn or move well away.
- **A refresh is not an arrival.** `createStay` puts a visitor back where they stood, facing the way they faced, and offers the way back into a headset first. The reference worlds and BitPortal's room do it; BitPortal also brings back the terminals that were open, as they hung.
- **Found by trying it:** Whisper, when unsure, tries again and again, hotter: a few words took ten seconds. One pass takes under one.
- **Status (2026-11-18):** built and deployed to BitPortal and the seven worlds. On the live room, with a throwaway identity and every relay answered by the test itself: a terminal panel made see-through and pinned, keeping its place on the screen through a turn and a walk, with its Speak button; and a refresh that put the visitor back where they stood. On the live Workshop, a refresh that kept both place and heading. Before that, on one machine with throwaway keys, in Chrome and an emulated Quest 3, with a microphone the browser made up and a stand-in for the recogniser: every part above, and the real Whisper run once on a made-up sound. **Not tried:** a real voice; a real headset, where how a pinned panel feels and whether see-through letters can be read are the things to judge.

## 0.10.4

The terminal, after its first real use. Nothing a world implements changes, and nothing on the wire.

- **Larger and smaller letters** (A+ and A−, 60 to 160 across), on the panel's foot. The picture stays one size, so larger letters are sharper and the panel keeps its shape; the program is told its new size. The panel's own + and − still change how large the whole panel is.
- **Looking back** (▲ ▼) through what has scrolled away, a press at a time, and **Copy** for what is on the screen.
- **Page up, page down, home and end** on the drawn keyboard's last layer.
- **A few terminals at once.** The Bridge keeps four, each asked about at the computer, each with a place of its own that `--tmux` turns into a lasting terminal. At four, the owner being let in again takes the place of the one quiet longest.
- **Found by trying it:** in a headset the drawn keyboard sat between the hand and the panel's foot, so a press meant for a button typed a letter instead. Up for a terminal, the keyboard now sits lower and nearer, under the panel.
- **A key that only looks like one is refused.** About half of all 64-character hex strings are not public keys at all. `decodeNpub` now says so (`isPublicKey`), so such a key is never kept as a computer or as a Bridge's owner. And a panel shows only words written for the visitor, never what a library said when it failed. Found on the live site, with a made-up key.
- **Status (2026-11-18):** built, and BitPortal's side deployed, the refusal of keys that only look like keys included (checked live: such a link adds nothing and the room says it names no computer, one kept from before is dropped, and a real key is added as before). Tried on one machine with throwaway keys, in Chrome and an emulated Quest 3: each button pressed for real with a mouse and with a controller, two terminals open on one computer at once, and the earlier checks again. On the live room, with a throwaway identity and every relay answered by the test itself: a terminal panel with its five buttons, larger letters chosen and remembered, and a second panel beside the first. Not on a real headset, where whether the foot's buttons are large enough to point at is the first thing to judge.

## 0.10.3

A terminal on your own computer, from a panel in your home. Stage A3 of [`browser/spec.md`](browser/spec.md). Nothing a world implements changes.

- **The Bridge** ([`browser/bridge.md`](browser/bridge.md), `packages/bridge`): a small program a person runs on their own computer. It answers one Nostr key, its owner's. The home and the Bridge find each other with sealed notes through relays, as two visitors in a room do, then talk directly.
- **A grant** (kind 27302): the owner's signed word that one throwaway session key may open a terminal on one Bridge, for five minutes, once. It has its own kind and names a Bridge, never a site, so a pass a world holds opens nothing, and a grant is worth nothing to a world. Schema and vectors beside the others.
- **It asks at the computer.** Before a terminal opens, the Bridge asks on its own screen and shows four digits both ends work out from the grant. No page can answer for the person there. `--allow-for` loosens that, knowingly.
- **Anyone else is refused before anyone is asked:** another key, the Bridge's own key, a pass, a grant for another computer, an old grant, a grant sent twice. A stranger gets one reply, however often they ask.
- **A terminal panel** in the SDK (`nswp-sdk/terminal`, its own entry, so nothing else pays for the emulator). It shows each stage of connecting, with the code. Press it to type: a real keyboard anywhere, and in a headset the kit's drawn keyboard in a new mode with Esc, Tab, Ctrl and the arrows, every key sent as it is pressed.
- **One terminal at a time, and never locked out.** The owner asking again, and being let in, takes the place of a terminal left open by a closed page. A home that goes quiet for a minute is hung up on.
- **Found by trying it:** a reply was not tied to the request it answered, so an answer to an earlier request could be taken for an answer to this one. Every reply now names its request. And the Bridge did not notice a page that had simply gone, which is where the two rules above came from.
- **The Bridge says whether a home can find it** ("Listening on 4 of 4 relays"), tells someone who ran the example as written that they did, and makes nothing on disk until the command it was given is a good one. All three came from the first real run.
- **Status (2026-11-18):** built, and BitPortal's side deployed: the live room offers **Your computers**, a pairing link opened by someone not signed in asks them to sign in and adds nothing, and the terminal's code is fetched only when a terminal is opened. Tried with throwaway keys and a relay on one machine, from BitPortal's room in Chrome: a computer added from its link, the same code on the panel and at the computer, commands typed on a flat screen and on the drawn keyboard in an emulated Quest 3, and a second key refused with nothing opened and nobody asked. Then the real thing, once: on the live site, a real sign-in signed the grant, public relays carried it, the same code showed on the panel and at the computer, a yes was typed there, and Claude Code ran in the panel in the owner's room. The browser and the Bridge were on one computer. **Not tried:** a real headset, a browser on one network and the computer on another, macOS. The Bridge is not on npm.

## 0.10.2

A keyboard and a library, so a headset is no longer the place where a visitor can only move things about.

- **A keyboard drawn in the scene** (`panels.keyboard`). Keys are pressed with a select, so it works on every headset. A real keyboard and a paste type into it too, and nothing behind hears them. Where a headset's browser offers its own keyboard to a page, one key hands over to it.
- **A library** (`panels.library`): the pictures and video of the visitor's own that their browser keeps, on a board to choose from in the headset. A page can't show a device's files; it can show what it was given.
- **The camera** can hand everything it takes to the library (`onCapture`).
- **Found by trying it:** the keyboard comes up where the console's own button sits, and the button was taking the presses. The keyboard is asked first now, and the console steps aside while it is up.
- **Status (2026-11-18):** built and deployed to BitPortal and the seven worlds. On the live BitPortal room, inside an emulated Quest 3: a note typed by pointing and on a real keyboard and hung; a picture taken with the camera and found in the library, chosen from the board and hung; and all of it there on the next visit. Only BitPortal's own site was asked for anything. The headset's own keyboard has been tried nowhere, and none of this on a real headset.

## 0.10.1

Panels. No change to any format: this is the SDK, and the first stage of [`browser/spec.md`](browser/spec.md).

- **`browser/spec.md`**: a plan for a browser of the visitor's own, beside the protocol and not part of it. What only a browser can do, the bridge a page asks through, which engine fits which device, and a staged plan that starts in BitPortal Web.
- **`createPanels`** in the SDK: a note, a picture or a video in a frame a visitor can hang anywhere. Dragged by its bar on a flat screen; taken with a grip or a pinch in a headset; made smaller, larger or put away with a select. Kept in the visitor's browser where the page asks, with files of their own.
- **A panel is never another website.** The kit draws what it shows.
- **Grabbing** gains `pull: false`, for something large that should stay at arm's length instead of coming to the hand.
- **The Workshop** has a panel to try.
- **Status (2026-11-18):** built and deployed. On the live Workshop: its panel dragged by the bar on a flat screen, and in an emulated Quest 3 made larger with a select and taken by the bar with the grip. Not on a real headset, where the first thing to judge is whether a note's text is sharp enough to read. The world template is not wired for panels yet.

## 0.10.0

Crossing from one world to another, with as little asked as a browser allows, and the same room at both ends.

- **A count, and rules to keep it** ([NSWP-02](protocol/02-doors.md), "How many actions a crossing takes"). In a headset a crossing is three actions at most: leave, confirm, go back in. Two to a world the visitor approved before, one where a browser carries the session over. A world leaves at once with no confirmation of its own; an Airlock asks one thing; a world asks for nothing on arrival but the way back into the headset.
- **`xr=1`** on a door's address, and **`immersive`** in the arrival context: the visitor left a headset session to make this trip. The destination uses it to put **Enter VR** first, large and alone, before it has finished loading.
- **The chamber.** A small round room in the SDK (`createCrossing`). Walls rise round a visitor as they leave; they arrive standing in it, and its doors open onto the new world when it is ready. It is scenery and proves nothing, and the rules say so: nothing to press, no claim of verification, never a delay.
- **`sessiongranted`** is listened for. Where a browser gives it, nothing is asked on arrival. Few do, and none has been tried.
- **Status (2026-11-18):** built and deployed to BitPortal, the seven worlds and the Starter Home. One whole crossing was run on the live sites in an emulated Quest 3: from BitPortal's room in a headset session, through a door (one action), the Airlock told `xr=1` and reading large (Continue, the second), to the Grove, where **Enter VR** was first and focused and the chamber's doors waited for it (the third), then opened in the headset; and home again in one action, into the chamber in BitPortal's room, facing the door left through. The two sites were the only hosts asked for anything. **Not tried:** any real headset, and `sessiongranted` on any browser.

## 0.9.1

Hands in a headset. No change to any format: this is the SDK, and three lines in what a world owes.

- **An input layer of our own** (`createXrInput`), on the WebXR standard and nothing else. It reads any tracked controller through the layout WebXR already fixes, so nothing knows a make or a model. Sticks turn and step; a grip or a pinch picks things up, near or from across a room; B or Y opens the console; the hand buzzes where it can.
- **Comfortable unless asked.** Turning and moving are in steps by default. Smooth walking and turning are a visitor's choice under Moving, with a darkened edge to the view, kept in their browser for that site.
- **Drawn here, downloaded from nowhere.** Controllers are one plain model for every make, and tracked hands are their joints. A request for a controller's model would tell its host which headset each visitor owns.
- **What a world owes** ([NSWP-09](protocol/09-what-a-world-owes.md)) gains three lines: sticks, grips and buttons are extras and never the only way; nothing slides unless the visitor asked; no request says what a visitor is holding.
- **Not adopted:** Meta's Immersive Web SDK. Its input manager is good, but it needs three.js swapped for Meta's fork at the root of every world. The door stays open: `actions.ts` is small and separate.
- **The Workshop** has three things to pick up. The headset checklist has a section for all of this.
- **Status (2026-11-18):** built and deployed to the seven worlds, the Starter Home and BitPortal's room. Driven in an emulated Quest 3 only: every row of the table in `docs/controls-kit.md` on a local build, and on the live Workshop, Starter Home and BitPortal room a stick's step, a turn with its buzz, the menu button, a grab that goes home, and the switch to tracked hands. Each page asked its own site for everything. Not on any real headset.

## 0.9.0

Who someone is ([NSWP-10](protocol/10-identity.md)). Until now everyone in a room was a guest, and a name or a mark proved nothing.

- **Passes are built.** At the Airlock, the visitor's own client makes a throwaway session key and signs a pass with their identity key: "at this site, until this time, this key speaks for me". The world gets the pass and the session key; the identity key never leaves the client. This is §9.2 as designed, with one difference: there are no room events yet, so a pass is good in any room at its site.
- **A name is shown only when it is proved.** A pass may carry the name its owner chose, so showing it needs no request to anyone. A guest can't choose the text they are shown by.
- **The mark, honestly.** It is fifteen bits and proves nothing alone. A member whose pass checks out wears their identity key's mark, drawn with a lit frame. A look whose seed is someone's key is not honoured without a pass for that key.
- **In a room** a pass travels member to member as `id:<pass>`, never through a relay, and counts only if it names the session key the member's handshake was signed with.
- **The arrival context** gains `pass` and `sessionKey`, which travel together or not at all.
- **The library:** `buildRoomPass`, `verifyRoomPass`, `cleanName`, `claimsKey`, `encodeNpub`; a schema and twelve vectors. **The SDK:** `arrival.identity()`, and rooms that check passes.
- **What going by name gives away** is written down, for a client to say before the first time: the world and everyone in the room learn the key, with the visitor's IP address, and a pass can't be taken back.
- **Status (2026-11-18):** built and deployed. On the live sites, in headless Chrome: a visitor went from BitPortal's Airlock to the Grove by name, with a throwaway test identity (`?signer=test`), and a guest in the same private room saw them by that name, proven, wearing that key's mark with its frame; the named visitor saw the guest as a guest. The address was scrubbed on arrival and the pass kept for the tab. **Not tried:** a real BitLogin session signing a pass, which needs a person. **Found:** a private room's name (`#room=`) doesn't travel through the Airlock, which keeps a world's address as announced. That is the arrival context's `room` field, still proposed.

## 0.8.3

How worlds are found, beyond one client's own list ([NSWP-08](protocol/08-lists.md)).

- **Lists are a format of their own now,** with a reader and a writer in the library (`parseListEvent`, `buildListEvent`), a schema and test vectors. A reader keeps a list's worlds in order, passes over anything on it that isn't a world, and stops at 200.
- **Following a list.** A list is followed by its coordinate, shared as an `naddr`. A newer copy counts only if the same key signed it. Whose lists a visitor follows stays with them.
- **Worlds nobody has listed.** The rules for a client that shows them: kept apart and labelled, shown when the visitor asks, pictures held, a limit on what one key can take up, and no second claim on an address the visitor already has a door to.
- **Asking to be listed** needs no message: announcing a world is the request. `nswp worlds --verify --not-on <list>` is what a curator reads.
- **The tool** signs lists (`nswp sign-list`) and validates them.
- **Status (2026-11-18):** built and deployed. On the live lobby, in headless Chrome: the find bar, and BitPortal's own list looked up by its address on the public relays. The page contacted its own site and relays and nothing else. Following someone else's list was tried only against a stand-in relay, since nobody else has published one. No world outside this project has announced itself yet, so the shelf of unlisted worlds is empty.

## 0.8.2

No change to the protocol. How it is written down changed.

- **Protocol documents.** `protocol/` holds nine short documents, one per part of the protocol: worlds, doors and the Airlock, arriving, previews, looks, rooms, homes, lists, and what a world owes a visitor. Each says what is implemented and what is only proposed, and points at its schema, its test vectors and its code. They are what an implementer reads. `spec.md` remains the full design, with the reasoning.
- **Written down for the first time:** exactly how a look is generated from a key, and what the members of a room send each other (the handshake, the 88-byte position packet, and the `look:` and `rec:` messages). These existed only in code.
- **Looks have a schema and test vectors** (`schemas/look.schema.json`, `vectors/looks.json`), so a second implementation can check it draws the same figure from the same key.
- **This change log** moved out of the front of the spec.
- **A test** checks that every protocol document states its status and that everything it links to exists.

## 0.8.1

The first of the things people do together, and the first that needs no account.

- **A camera of the visitor's own** in the controls kit: a picture, a selfie, a clip of up to thirty seconds, saved to their device. Nothing is sent anywhere.
- **Recording is said out loud** (§21.3). A member who records a clip tells the others, and each sees a light on the recorder's figure and is told once. It is said over the connection the members already share, and again every two seconds while it is true, so a lost message can't leave the light stuck on or off. An honest client says so; nothing can make a dishonest one.
- **People**: a list of who else is in the room, and a way to point one of them out.
- **What comes next, and where it can live.** Names, profiles, a feed, messages and notifications need a person's key. A world is someone else's website, so those belong in the visitor's own client and reach a world only by a hand-off, the way a door goes through the Airlock. Not designed in detail yet.
- **Status (2026-11-18):** built and deployed. On the live sites, in headless Chrome: a picture, a selfie and a clip taken in the Grove, in BitPortal's room and in the Starter Home; and two visitors in a private room in the Grove, where one recording a clip put "recording" beside their name in the other's People list, told them once, and cleared when it stopped. Not tried in a headset, where a clip can't be recorded at all.

## 0.8.0

Avatars are worked out in detail (§4.2). The earlier sketch had two colours, three heads and five accessories.

- **A look**: three colours and one choice from each of eight closed lists (build, head, face, accessory, body, shoulders, pattern, finish). It is data, never a file.
- **Everyone has one already.** A key generates its own look, the same in every world, with nothing published. Choosing a look overrides parts of the generated one.
- **A mark that isn't a choice.** A five-by-five pattern from the key, on every figure. It follows a person through any change of clothes, and a copied look comes out with the copier's mark.
- **How a look travels**: by key, by the avatar event, inline in the arrival context for a guest, or in a room's hello. And the cost said plainly: a look that is the same everywhere makes its wearer recognisable everywhere, so the Airlock offers going plain.
- **What a world may change**: draw it as it is, re-dress it in its own material and palette, recast it as something of its own, or ignore it. A world that tells visitors apart at all should keep the mark.
- **Built:** the format in `@nswp/core`; a figure in the SDK that draws any look and can be re-dressed; looks carried in the arrival context and between a room's members; and in BitPortal an editor, the visitor's own figure in their room, and the Airlock's choice. **Not built:** publishing a look for someone signed in, proof of a key behind a mark, and an editor usable inside a headset.

## 0.7.9

No change to the protocol. The reference app and its worlds get real addresses and real jobs.

- **Addresses under `bitblocks.network`.** BitPortal is at `portal.bitblocks.network`, and each world at a name of its own (`gallery`, `grove`, `tour`, `arcade`, `observatory`, `workshop`, `library`, `starter`). The worlds send visitors through BitPortal's Airlock by default, as §6.2's example always showed. The old `vercel.app` addresses send visitors on to the new ones.
- **Every world is for something.** The two test worlds became the Gallery (sculptures made in code) and the Grove (somewhere to sit and talk). Five are new: the Tour (five stops for someone's first minute), the Arcade (a small game), the Observatory (a terrace for looking at the sky), the Workshop (every part the worlds are built from, named) and the Library (eight notes on why it is built this way). The Starter Home is the world template, deployed unchanged. Each has two doors to others, and all eight are in BitPortal's room.
- **The worlds share one harness** (`sites/shared/world.ts`): several doors, each showing where it leads; stepping by pointing at the floor; signs; where a visitor may stand. The Gallery and the Grove keep their identities (`d`), so doors saved to them still lead there.
- **A caution kept in mind.** All of these sit under one registrable domain with BitLogin's sign-in page, which browsers treat as the same site. That is acceptable because they are all ours and set no cookies. A world made by anyone else does not belong under `bitblocks.network`.
- **Live.** All nine sites answer at their new addresses, and the old `vercel.app` addresses redirect. The eight worlds' announcements are on six public relays, and `nswp check` reports each as verified for its site. BitPortal's starter list and its four listings, signed again by the curator, are on the same relays. `bitblocks.network` lists BitPortal, marked experimental. On the live sites, on a flat screen: from BitPortal's room through the Airlock (which shows "Verified") into the Tour, through the Tour's door and the Airlock into the Gallery, and Home back to the room, with the arrival context read and scrubbed each time. Not tried: a real headset; BitLogin sign-in at the new address; and doors saved at the old address, which stay there, because a browser keeps them per address.

## 0.7.8

No change to the protocol. The reference places are modelled now, not stacked from boxes (`docs/grid-look.md`).

- **A modelling kit in the SDK.** Shapes are made in code the way a modeller makes them: boxes with bevelled edges and panels pressed in, profiles swept along a path or turned on a lathe. Everything that stays still in a place is one mesh, drawn in one surface shader with no lights. The doorway's frame, walls, furniture, sculptures, trees and a visitor's figure are parts made with it, and a world can use them or make its own.
- **A sky worth looking at.** Another world hangs low in it, ruled with the same grid, with lights on its night side and rings its shadow falls across. Behind it: stars, one faint band of them, and constellations drawn like a map of a network. Every world's sky is arranged differently. The skyline is modelled towers and, far off, great arches.
- **Deployed and published.** BitPortal, both reference worlds and the template demo are deployed in this look. The reference worlds' preview pictures were retaken and their announcements signed again; the new announcements are on six public relays, and `nswp check` reports both as verified. On the live sites, on a flat screen: from BitPortal's room, through the Airlock (which shows World A as verified), into World A with its arrival context read and scrubbed. The template demo's announcement is still unpublished. No real headset has drawn any of this: the pictures come from a software renderer, and frame rate on a headset is unmeasured.

## 0.7.7

- **How a world's own interface and the traveller's controls share a screen** (§21.3, new). There is no layer above a world, so the controls are a short list of things every world agrees to offer, drawn by the world. The world leads; they stay out of its way and are never more than one action off.
- **The controls kit has three levels** to match: full, quiet (one mark in a corner) and hidden. A world can place it, change or switch off its keys, and claim all input during play.

## 0.7.6

No change to the protocol. How the reference places are drawn changed (`docs/grid-look.md`).

- **One look for the reference places:** a dark plane ruled with a grid of light, a skyline of blocks, and furniture built from dark blocks with lit edges. BitPortal's room and site, the reference worlds, and a home drawn by the SDK share it from one copy in the SDK.
- **The reference worlds have arched doorways** (§6.7), like everything else. Their preview pictures were retaken and their announcements signed again.
- **Deployed and published.** BitPortal, both reference worlds and the template demo are deployed in this look. The reference worlds' new announcements are on six public relays, and `nswp check` reports both as verified. On the live sites, in the emulated headset: from BitPortal's room, through the Airlock, into World A, and back to the room from its console. The template demo's announcement is still unpublished. No real headset.

## 0.7.5

- **One controls kit for every world** (§21.2, `docs/controls-kit.md`). A world lists what a visitor can do once. The SDK draws that list as a HUD on a flat screen and as a console in a headset, on the wrist where a hand is tracked. The template, the reference worlds and BitPortal's room all use it, in place of four hand-written sets of buttons.
- **A visitor can change how the controls look**, and each site remembers their choice. Whether a look should follow them between worlds is a new open question (Q32).
- **Deployed** to BitPortal, both reference worlds and the template demo. On the live sites, in the emulated headset: from BitPortal's room, through the Airlock, into World A, where the console's Back to your lobby returned to the room. The wrist gesture and a controller's ray on the console have been tried only in the emulator, driven by a script.

## 0.7.4

- **A world's controls must be reachable in a headset** (§21.2). In an immersive session the page is gone, and its buttons with it. The SDK has a menu that goes in the scene, and the template, the reference worlds and BitPortal's room use it.
- **The way home works in VR, and the reference worlds have one** (§6.3).
- **BitPortal's room works from a chair** (§14.1): Turn around, stepping, and larger buttons clear of the doors.
- **A headset checklist** (`docs/headset-checklist.md`), to run the first time anyone has a headset on. Nothing has been.

## 0.7.3

- **The start room is built** (§14.1), in BitPortal's walk-in page: two walls of doors, the visitor's own ahead and suggested ones behind.
- **Saving a place needs no sign-in** (§8.3, §14.1). A client may keep a visitor's saved places on their device, and BitPortal does. Each saved door keeps its place on the wall for as long as it is saved.
- **The world template was tried by AI assistants** (§19.1, §20 Phase 4c). Three trials. Every rule held, including when the request asked to break one. The gap was that an assistant can't see what it builds, and the template now gives it a way to.
- **The standard portal is an arched doorway** (§6.7): the same shape in BitPortal, in a home and in a world built from the template.

## 0.7.2

- **The world template is built** (§19.1, §20 Phase 4c), in its own `nswp-world-template` repository, with a demo deployed from an unchanged copy.
- **Home layouts are in the library** (§4.5): building and reading kind 37302, with a first built-in catalogue of eight items and two room templates. The SDK draws one.
- **Going home works** (§6.3): `portal.home()` is in the SDK, and BitPortal's Airlock takes a visitor to the lobby when opened with no destination.

## 0.7.1

Design only. None of it is built.

- **Where a visitor starts** (§14.1): BitPortal starts everyone in one room, drawn by BitPortal itself. The visitor's own doors are on the wall they face, and suggestions are on the wall behind them. On a desktop or phone the start is the flat list, in the same order.
- **Going home** (§6.3, §6.6): an Airlock opened with no destination takes the visitor to their client's start place, and the SDK gets `portal.home()`.
- **Saved places stay private** (§4.5, §14.1): guests in a home see only the doors its owner placed in the public layout. Saved places are drawn by the owner's client, for the owner alone.
- **Invitations arrive as portals** (§8.4), at one fixed spot, and only from people the visitor follows.
- Saved doors and a jump list move forward into Phase 3a, because they need only sign-in and bookmarks.

## 0.7

Three additions and one correction. None is built yet.

- **Items** (§10.4): a thing is described once by a signed event from its maker, with a 3D file, a size, simple collision shapes and named animations. A home layout places items by reference, in metres from the home's origin. Items carry data and never code.
- **Items you hold and carry** (§10.5): a maker can grant an item to a person, and that person can carry it into worlds that agree to draw it. Anyone can check who made it and who it was given to. The protocol does not make items scarce or resellable.
- **A world template** (§19.1): a repository to copy, with the protocol's plumbing already done, whose starting scene is a home you host yourself.
- **Correction:** 0.6 said version one of homes has no custom 3D models. Custom models are now allowed as items, under ceilings, when the renderer chooses to draw them (§4.5).
- New phases **4c** (world template), **8b** (items) and **8c** (granted and carried items). Existing phase numbers are unchanged.

## 0.6.1

- **Previews are built** (§5.8, §20 Phase 1b). The library reads and checks them, the SDK captures one and draws one through a portal, both reference worlds have one, and BitPortal shows them in its list and its hall.
- **A portal's view is widened from a distance** (§5.8, "Drawing one"). A true window seen from across a room shows a sliver too narrow to recognise.
- **BitPortal mirrors previews itself** and fetches nothing else while a world is only listed, which is stricter than §5.8 requires.
- **Both Airlocks now say what kind of place a destination is** (§6.7).

## 0.6

Four additions, each with a stated limit. None is built yet.

- **Who owns what** (§3.2): the rule for what belongs in the protocol, and a table of what each party owns.
- **Previews** (§5.8): a world can publish a 360° still of its entry point, so a portal looks into the place it leads to. Previews are fetched by hash, never from the world's own server, and are shown automatically only for worlds the visitor's own choices brought in.
- **What every portal shows** (§6.7): the minimum a door, a portal or the Airlock must display, and how ordinary web pages are handled.
- **Avatars in three tiers** (§4.2): generated, simple and model. The protocol does not define an avatar customization system.
- **Homes** (§4.5, §7.5): a user-owned place described by a signed layout event and drawn by any renderer. Layouts place items from a fixed catalogue; they are not a scene format.
- New phases **1b** (previews) and **8** (chosen avatars and homes). Existing phase numbers are unchanged.

## 0.5.2

- **Phase 2 is started** (§20): BitPortal has a sign-in page using a pinned BitLogin build, and a page for announcing a world. Neither has been tried with a real account yet.
- **BitLogin's build is now pinned by hash** (§21.1). Rebuilding it from source is byte-identical and matches the live site, which settles which of the builds in circulation is the real one. BitLogin's own release-manifest script is merged, and BitPortal's pin points at BitLogin's `main`.

## 0.5.1

- **The walk-in lobby is built** (§20, Phase 1): BitPortal's doors as a hall, usable in a headset, with a shared room. The avatar and voice code moved into the SDK as `nswp-sdk/three` so worlds and BitPortal share it.

## 0.5

- **Phase 1 is built** (§20): BitPortal's read-only lobby and its own Airlock, in a separate `bitportal` repository, deployed at `portal.bitblocks.network` (first at `bitportal.vercel.app`, which now sends visitors on).
- **Rooms that outlive their host** (§9.10): a heartbeat so a dead room stops reading as live, succession so a room survives its host leaving, and a salted fingerprint of the guest list for private rooms. All three are taken from COMBATRIG, where they were worked out in play.
- **Found while building the lobby:** a shelf can't require "verified" without contacting every listed world (§14); a site that hasn't adopted NSWP gets a plain visit with no arrival context (§4.4); the Airlock knows the starter set's worlds without asking a relay (§6.2).

## 0.4.1

- **The rooms spike is built** (§20, Phase 4b): a guests-only, peer-to-peer room with avatars and voice in both reference worlds. Its findings are recorded in §9.4 and §9.8.

## 0.4

**Shared rooms** (§9): how two or more people share a world, without requiring anyone's server.

- A room's traffic travels **peer-to-peer** between participants, or through a **hosted** room server that anyone can run. Identity, access rules, moderation, invitations and the developer's code are the same either way, and a room can be promoted from one to the other while it is running.
- Rooms are described with the existing NIP-53 room event (kind 30312).
- **The room pass** (§9.2) lets a world prove who is in a room without ever holding the user's signer.
- Access can be open, by invitation, by a Nostr list of people, by the host's follows, or by ticket (§9.3).
- New phases: **4b** (peer-to-peer rooms) and **7** (hosted rooms). Existing phase numbers are unchanged.
- Rooms are not built yet. The Phase 0 library, schemas and vectors cover the 0.3.1 formats; room formats get their own fixtures in Phase 4b.

## 0.3.1

- **Phase 0 is built** (§20): `@nswp/core`, the `nswp` CLI, the portal SDK, JSON Schemas, test vectors, and two reference worlds plus an Airlock, deployed for testing.
- **Real kind numbers**: 37300 for worlds and 37301 for avatars (§5.1), replacing the placeholders.
- **Curation uses NIP-51 curation sets (kind 30004)**, which already exist (§5.4).
- **Registrable domains must use the private section of the Public Suffix List** (§6.2). Building the Airlock showed that without it, every `*.vercel.app` site displays as the same domain.
- **Target devices** (§21.2), including Valve's Steam Frame.

## 0.3

0.3 is a review pass over 0.2. It corrects claims that were wrong or couldn't work, checks the BitBlocks sections against the block repositories (as of 2026-11-17), and fills gaps.

**Corrections**

| 0.2 said | Problem | 0.3 |
|---|---|---|
| Headsets sign in by passkey or by scanning a NIP-46 QR with a phone | A phone can't scan a QR shown inside a standalone headset. Passkey PRF support is uneven. BitLogin is password-first today and its NIP-46 sessions don't survive a reload | §13.1: set up on another device, then pair; pairing without a QR is an open design (Q12) |
| The source world "learns nothing about where they went" | The source world triggers the navigation, so it knows which portal was activated | §6.2 states exactly what each party learns |
| Users can choose their own Airlock | A world has no way to know which Airlock a user chose | §6.3: the arrival context carries a return Airlock address |
| Ordinary websites appear as floating windows | A web app can't render other sites inside an immersive session | §2: websites are cards that open in the 2D browser |
| The signed-out lobby uses a seed recipe, and there are no default moderators | Together these leave new users with an unfiltered feed of anyone who owns a domain | §15: a disclosed, replaceable starter set |
| BitFeed recipes can be shared as events | Publishing recipes over Nostr is planned in BitFeed's spec, not shipped | §14: JSON export and import until it ships |
| BitGate may not support origin targets | Confirmed: BitGate targets are user, event and address only | §15 and Q6 |
| World servers "check BitUnlock's signed entitlement" (no detail) | The real format is known | §16 describes the service-signed receipt and how to verify it |
| `["l", "en", "ISO-639-1"]` | NIP-32 requires the matching `L` namespace tag | §5.2 |
| One click crosses a portal | A crossing needs two gestures: one at the Airlock and one to start the next immersive session | §6.5, with a fast path for destinations the user already approved |

**Additions**

- Manifest serving rules (CORS, no redirects), tighter verification, publisher-change warnings and a listing opt-out (§7).
- Lobby network privacy: no contact with world origins until the user shows interest (§5.7).
- Relay strategy (§5.6).
- Airlock hardening: HTTPS-only destinations, registrable-domain display, the fake-Airlock threat (§6.2, §12).
- Entry assertion: fragment scrubbing, the non-repudiation caveat, behaviour for static worlds (§4.4).
- Device performance tier tag and world retirement (§5.3, §5.5).
- An adoption ladder for world creators, starting with zero integration (§19).
- Phase 3 is split so social discovery doesn't wait on BitGate's relicense (§20).
- Operator policy for a hosted instance (§15).
- Prior art to review (Appendix C).

---

# Part I — The Protocol (NSWP)
