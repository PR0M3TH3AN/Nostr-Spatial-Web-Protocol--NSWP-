# The Agents panel in every world's VR: what the kit can do

**Asked:** 2026-12-15, by the orchestrator, for [BitPortal Agents](bitportal-agents.md). The owner wants the Agents panel in VR in every world ("VR is the point"). The shell can't draw into a world's VR session, because the world's page owns it. What's the least the kit could do to show a shell panel there, with the world's own code unable to read the panel or send its commands? And what could a world still see?

**Status:** a design, written first, NSWP builder, 2026-12-15. Way 3 is built: see "Way 3, as built". Way 4's kit half is built: see "Way 4, as built".

**Changed on 2026-12-23 by the owner's rule:** in somebody else's world the person chooses once, on their phone, for all
worlds. See [bitagents-in-strangers-worlds](bitagents-in-strangers-worlds.md). Where this page says such a world never draws
the panel, that page counts.

## In one paragraph

Inside an ordinary browser, everything a world's page draws in VR is the world's to read, and every press there is the world's to fake. That includes anything the kit draws, since the kit is code in the world's page. So the panel can only be kept from a world when something other than the world's page puts it in the headset. There are three such things:

- **BitBrowser's trusted panel** (built, not yet seen on the headset);
- **WebXR's DOM Overlay holding a frame of the shell's own** (standard, but untried, and which headset browsers offer it in VR is unknown);
- **leaving the world for BitPortal's own room** (works today, at the cost of a crossing).

The kit's part is small in each. Drawing the panel inside the world, from pictures the shell sends, is the fourth way. It is offered only in the visitor's own worlds, because there the world's code is theirs.

## Why the world's page can't be kept out

- **One page owns a VR session.** WebXR gives the session to the document that asked for it, and only that document draws into it. In BitPortal's shell, that's the world's page in its frame. The shell's page keeps running above it, but has no way to draw into the headset.
- **The kit is the world's code.** The kit runs in the world's page, from the world's own build. A world can change it, wrap it, or read anything it draws:
  - pictures the shell sends down, once uploaded, can be read back from the world's own WebGL;
  - a press the kit sends up to the shell, the world can send itself, from the same page.
- **What's at stake is a command, not just a picture.** A `send` reaches an agent that can run commands on the visitor's computers. So a panel a world can press is a way into those computers. Keeping the panel from being *seen* matters; keeping it from being *pressed* by the world matters more.

## The four ways, and what a world sees in each

| | How the panel gets into the headset | The world can read it | The world can press it | Where it works |
|---|---|---|---|---|
| **1. BitBrowser's panel** | The browser draws a page of BitPortal's in its own panel, over the world | No | No | BitBrowser |
| **2. A frame of the shell's, in the world's DOM Overlay** | The world's page asks for an overlay, and the kit puts the shell's frame in it. The browser composites it | No | No | Headset browsers that offer DOM Overlay in VR, with input to a frame: unknown, to try |
| **3. Step out to BitPortal's room** | The Airlock takes the visitor to BitPortal's own page, which has its own session, and back | No | No | Every browser, today |
| **4. Drawn by the kit, inside the world** | The shell sends pictures down, and the kit draws them on a panel in the scene | **Yes, all of it** | **Yes** | Every browser. Offered only in the visitor's own worlds |

### 1. BitBrowser's panel (recommended wherever the visitor has BitBrowser)

BitBrowser's "Your computers" plan (BitBrowser `docs/your-computers.md`) already does exactly this for the terminal. The Agents panel is the same thing with another page:

- BitPortal's Agents panel as a page of its own, as Your computers is.
- In BitBrowser, Where to? gets **Agents**. It opens that page in a panel the browser owns: its own tab, no opener, no link to the world's page.
- The panel signs in with BitLogin as BitPortal's room does. The browser holds no keys (its rule), and doesn't need to.

**The kit's part:** none. **BitPortal's:** the Agents page on its own address. **BitBrowser's:** one row.

**What a world sees:**
- its session goes `visible-blurred` while a browser panel is up, and back to `visible` when it closes;
- no buttons, triggers or sticks in that time (BitBrowser clears its input every frame);
- so it knows *that* some browser panel is up, and for how long. It can't tell the Agents panel from Settings or the Airlock, and sees nothing in it.

It rests on the trusted panel being right on the headset: readable text, and typing into it. BitBrowser's TODO has both as not yet seen.

### 2. A frame of the shell's, in the world's DOM Overlay (for other browsers; to try first)

WebXR's DOM Overlay module lets the page that owns a session show part of its own page over the session. The browser composites it as the topmost layer. What makes it useful here is what the spec says about content from another site (the dom-overlays Editor's Draft, 2024-09-24, sections 3.1, 5 and 6.1):

- It isn't limited to phones. A user agent may offer it in any immersive session, `immersive-vr` too, as a "floating" or "head-locked" rectangle in a headset.
- **The browser composites it.** The page draws its scene into its own WebGL layer, and the overlay goes above that. Nothing gives the page a way to read the overlay's pixels back. A frame from another site can't be read by the page in any case.
- **Pressing in another site's frame:** while the pointer is on cross-origin content, the browser must not give the page its poses or gamepad state. A select that ends there is cancelled for the page. The browser may also refuse to show cross-origin content at all, or make it not pressable. Which a given browser does is what decides whether this works.

**The kit's part:**
- Ask for `dom-overlay` as an *optional* feature when it starts a session, with a root element of the kit's. That element is empty and transparent until it's needed. If the browser doesn't offer it, nothing changes.
- When the shell asks over the port (`nswp-sdk/menu`'s words), put one frame in it, from the shell's own address, and take it out when asked.
- That's all. The kit never sees inside the frame, and never carries a press for it.

**The shell's part:** the frame is a page of BitPortal's. It talks to the shell's page itself (`postMessage`, each side checking the other's origin), so the world isn't on that path. The shell seals each command with BitLogin, as it does at a desk.

**What a world sees:**
- that the frame is there, where, and how big: it placed it;
- when the pointer is over it (its poses stop), and so roughly when and how long the visitor uses it;
- it can take the frame out, cover it, or never put it in.
- It can draw a **fake panel** to catch what the visitor types. The answer is the one BitBrowser plans for its own layer: a secret the visitor chose once, which only the real frame can show, since only it can read the shell's storage.

**Unknowns, in the order to try them:**
1. Which headset browsers offer `dom-overlay` in `immersive-vr`: Quest Browser, Wolvic, Chrome with a PC headset. I couldn't find Meta's current list of supported WebXR features; the page I tried has moved. On the Quest, asking a session for it and reading `session.domOverlayState` answers it in one try.
2. Whether they show a cross-origin frame there, and let it be pressed.
3. Whether a frame inside a world's frame is signed in. Its storage is partitioned from the shell's own (it sits under another site), so the shell would hand it what it needs through `postMessage`.
4. What an always-there overlay costs in frame time at 72 Hz.

Until 1 and 2 are answered on a headset, this is a route to try, not a plan.

### 3. Step out to BitPortal's room (works in every browser today)

- The **Agents** row in a world's headset console takes the visitor through the Airlock to BitPortal's own room. There, BitPortal's page owns the session and draws the panel itself.
- **Back** takes them through the Airlock to the world, at the spot they left from.
- It stays in VR: crossings already ask for the next headset session at once.

**The kit's part:** a door with a return address, and a mark in the world's own tab so it puts them back where they stood. Built: see "Way 3, as built" below.

**What a world sees:** a visitor who left and came back, as through any door. Not why, and nothing of the panel.

**The cost:** a crossing each way, a few seconds each. A world that keeps no state of its own starts over, as it does after any door. That's the honest cost, so it's the fallback, not the default.

### 4. Drawn by the kit, inside the world (only in the visitor's own worlds)

The kit draws a panel in the scene from pictures the shell sends down (`ImageBitmap`s over the port). It sends where the pointer pressed back up. This is the way a world's own menu works today, but with the shell's one copy of the panel, so it's the same in every world.

**What a world sees:** everything on the panel, and everything typed. It can press anything, and so send words to the visitor's agents.

So it's only for worlds whose code is the visitor's own:
- **Own worlds,** that is, worlds announced by a key the visitor has listed as theirs in the shell. Listed, not just the signed-in key: the owner's own worlds are signed by BitPortal's official key, which needn't be the key he signs in with.
- There, nothing is asked: it just works. Elsewhere, the Agents row says how to reach the panel (2 or 3).
- It's **not offered as a per-world "trust this world" switch.** A world whose code isn't yours could run commands on your computers through it, and no prompt can make that safe.

## The recommendation

In each place the visitor is, the Agents row uses the first of these that works there:

1. **BitBrowser:** its own panel (1).
2. **The visitor's own world, in any browser:** drawn in the world (4).
3. **A browser that offers DOM Overlay with a frame you can press:** the shell's frame (2), once tried.
4. **Anywhere else:** step out to BitPortal's room and back (3).

The visitor sees one Agents row in every world. What changes is how it opens, and the row says so when it means a crossing ("Agents · opens in your room", the orchestrator's answer below).

**What I recommend building first:** 1 and 3. Neither needs new kit code. 1 is BitPortal's page plus BitBrowser's row, and 3 is a door. Then 4 for own worlds, which is the owner's case while building. Then 2, after a check on the Quest.

## What this doesn't narrow

- Nothing the panel does is held back in VR. Each route shows the whole panel: the list, typing, answering, voice and clips.
- The only line drawn is that **a world whose code isn't the visitor's never draws the panel.** That isn't a privacy rule taken away from the visitor. It's that such a world could command their computers. The owner said the power of his key is stated plainly, not held back (bitportal-agents.md), and this keeps that power in his own hands, not a world's.

## The answers (the orchestrator, 2026-12-15)

1. **Own worlds by a listed key** (4): yes. Own worlds are worlds announced by a key the visitor has listed as theirs. For the owner, that's the official key and his personal one.
2. **The step-out route's words** (3): **"Agents · opens in your room"**.

The order to build: 1 and 3, then 4, then 2.

## Which way the row takes (2026-12-23)

The owner, from the Quest: "why the heck is bitagents required to only work in my home room?! this the exact oposite of
how i want to work." And minutes later: "it should work anywhere". The row now takes the first way that works
(packages/sdk/src/ui/agents-row.ts), in every world with the kit release after 0.177.0 and in an engine's menu alike:

1. **BitBrowser** (`nswp.can("windows")`): the client's own `/agents/` page as a window over the world, opened from the
   press with `noopener`. The visitor stays in VR. The world gets no handle and can't tell whether it opened. The row
   says "BitAgents".
2. **A lent tab** (way 4): the row steps aside for it.
3. **Anywhere else:** the room and back (way 3), and the row says so.

**Since kit 0.184.0 it is a tab of its own,** right after Travel, with one button in place of the row
([bitagents-tab-in-every-world](../backlog/bitagents-tab-in-every-world.md)): "Open BitAgents" for 1, "Go to your agents"
for 3, each with a line under it on where it leads. Where this page says "row" below, read that button.

## Way 3, as built

**In every world** (the kit's menu, under Travel, a Three.js world's and an engine's alike): a row **"Agents · opens in your room"** (`agentsAction`, packages/sdk/src/ui/agents-row.ts; `agentsRow` in an engine's menu). It's shown only towards a client on a site the page names (`namedHere`), like the sign-in row. Under a client that draws the menu (BitPortal's frame at a desk) the world doesn't describe it upward: the client's own Agents stands in its place.

**Pressing it:**
1. The world's `leaving` brings its crossing's room up, as through any door.
2. The kit marks the world's own tab to come back where they stood (`markComingBack`, packages/sdk/src/stay.ts). The page already keeps where they stand every second and as it goes.
3. It goes to the visitor's Airlock with the world's own door and **`who=agents`** (`portal.ask("agents")`; core's `buildAirlockUrl(..., { who: "agents" })`). The visitor's state rides on the link as through any door: `xr=1`, `joined=1`, `form`, `set`, `moving`.

**What BitPortal reads**, exactly:
1. **The Airlock** (`/go/`): `parseAirlockFragment(location.hash).who === "agents"`, from @nswp/core at the release after this change. An older core reads no `who` there, and the Airlock takes the visitor straight back through the door. So BitPortal takes up the new core before worlds take up the kit with the row.
2. In src/go/airlock.ts's `req.who` branch, the door is kept as it is for `who=1` and `who=look` (`whoDoorFrom` and `keepWhoDoor` need no change: they take any `who`), and the visitor moves on carried to **`/walk/#back&agents`**, plus `&xr=1` when `req.immersive`.
3. **The room** (src/walk/main.ts): a fragment part `agents` opens the room's menu on its Agents panel, arriving as one coming back (`back`). The way back is the kept door (`readWhoDoor`), offered as it is after `look`: "Back to *world*" goes to the Airlock with the kept hash, which checks the door like any other.
4. Nothing else is on the link. Which agent, which conversation, where they stood: none of it. The panel opens as BitPortal last showed it, which is the same session as on the desktop apps (the owner's first rule).

**Coming back:** the world's page sees an arrival through its own door. Where it finds its tab's mark (within 30 minutes, BitPortal's `WHO_DOOR_LASTS` too, read once), it puts them where they stood, facing as they faced, on the floor they stood on: `createStay().cameBack` (sites/shared/world.ts; the template's page once it takes up this kit). The mark is in the world's own tab storage, so no link can write it. An engine's world (Godot) comes back at the entry point it arrives by, until its addon keeps where they stand.

## Checks to add to the owner's Quest list, when 2 is tried

- On Quest Browser, a page asking for `dom-overlay` in `immersive-vr`: is `session.domOverlayState` set, and what `type` does it say?
- With a frame from another address in the overlay: is it shown, and does a trigger press it?

## Way 4, as built

**The decision** (the orchestrator, 2026-12-15): one Agents client, the shell's. BitPortal's 515 panel already draws with the kit (its rows and the kit's letters view), so nothing of it is copied into worlds. A copy would be a second Agents client in each world's page, with its own computers list, signer permission and sent state, and the two could disagree. The owner's first rule is that VR and the desktop apps stay one session, in sync. So the shell lends its Agents tab to the world, as words, and the world's kit draws it.

**The kit's half** (protocol/02-doors.md, "A tab the client lends"):
- The client says `{ nswp: "menu", clientTab: {...} }` down, with the tab's rows (buttons, lines, fields, copy rows) and its open conversation (the newest lines that fit), again whenever it changes, at most eight times a second. `clientTab: null` takes it back.
- The world's kit draws it in its own menu, after its own tabs, under ids that begin `lent:`, and opens the conversation in the letters view. It never describes the tab back upward.
- A press goes up as `{ nswp: "menu", tabPress: id }`, with `typed` for a field or a message. The client acts only on an id it last lent, as that row's kind allows. A forged press is refused.
- It is lent to one page: the next page in the frame has nothing until the client lends again.
- In the kit: `MenuBelow.lendTab(section, { from, letters })` (ui/lend-tab.ts), and the world's end in `portAbove` (ui/lent-tab.ts).

**BitPortal's half** (for its session):
1. Lend only while the visitor is in a headset in the world (`world.state.headset.presenting`, from the world's own description), and only to a world announced by a key the visitor listed as theirs. Take it back when either stops (`lendTab(null)`).
2. Lend the Agents tab with its conversation: `below.lendTab("agents", { letters: () => <an Agents session is the one open> })`. Its rows today are hidden in a headset under the shell's menu (`elsewhere`); while lent they must be there, so the tab's `away()` doesn't hide them for a lent world.
3. Each new page in the frame needs lending again after the same check.

**Where it isn't:** a world outside BitPortal's shell (straight in BitBrowser, or opened by itself) has no client page above it to lend anything. So does a world announced by a key that isn't theirs. Both get way 3: the Agents row takes the visitor to their room and back.

