# Full screen is kept going to and from every world, a stranger's too

- **Asked:** 2026-12-04, by the owner: "why on the Tidal clock map do i drop out of full screen when going to and from
  it? All the rest stay in full screen? We should never be dropping out of full screen"
- **Who:** BitPortal (its shell, the page that keeps the screen filled); the NSWP builder only if the kit's port has
  to say more about who is speaking.
- **State (2026-12-08):** live since 2026-12-04: BitPortal's design note (BitPortal 368) and the change (BitPortal
  373: strangers' shown worlds in the page that keeps the screen), merged to its main.
  Earlier state: the cause found the same day; **the owner's answer the same day: yes** (below). BitPortal writes a
  short design note, then builds it, ahead of its other work.

## Why it happens

A browser gives up a filled screen whenever the page changes. BitPortal keeps it by having one page that never
changes (`/shell/`), with the room, the Airlock and each world shown in a frame inside it. That page shows only the
sites on a fixed list of ten (`src/shared/shell-worlds.json`: our own worlds and the playground), and its content rule
(`frame-src`) lets it frame only those. The Tide Clock is a stranger's world: not on the list. So the shell leaves by
the whole page to go there, and comes back by the whole page, and the browser drops full screen both times.

The stranger's world itself is ready: a world made from the template says in its own content rules that BitPortal
may frame it (`frame-ancestors 'self' https://portal.bitblocks.network`), and The Tide Clock does.

Nobody decided that a stranger's world should lose full screen. The list was made for our own worlds and never
widened, and it was not put to the owner.

## Wanted

- **The shell shows any world it sends a visitor to, where that world's own site allows it:** a stranger's world
  comes up in the frame, full screen kept, as ours do. Where a site does not allow framing, the shell leaves by the
  whole page as now (nothing else is possible), and the Airlock says so before the visitor goes: "This world opens
  outside full screen."
- **The microphone is the visitor's one switch, in every world** (the owner's answer, below; the orchestrator had
  first asked for a yes for each stranger's world, and he overruled it). On stays on wherever they go, a stranger's
  world included, with no question; off stays off. The one thing held is not a prompt: a world cannot turn on a
  microphone the visitor has off. In a browser a framed page may use a permission the visitor gave the page around
  it, so the shell hands the microphone to a stranger's frame only while the visitor's own switch is on. The
  headset, a gamepad and sound are handed to every world.
- **What the shell believes from a framed stranger** stays as it is for any world: nothing it says is shown in the
  portal's own voice or as a name, and it cannot move the portal's own lines.
- **Only shown worlds ever stand inside the portal's page** (BitPortal's finding, the same day). Once the rule is
  any https site, a framed world can send the frame anywhere and draw anything, under the portal's address and
  inside its bar: the look of a sign-in or a pay screen in our own chrome. So the shell checks every place the frame
  arrives at, by the browser's word for its origin, and takes out at once anything that is not a world it shows
  doors to; a page it cannot prove is covered until it answers and cleared if it does not. The bar names the world
  and its site at all times, and signing in, paying and the wallet happen only in the shell's own panel, never in
  the frame. The cost: a link from a world to an ordinary site leaves full screen. What remains: a dishonest world
  that passed the lists can still draw something misleading on its own site, as it can today outside the shell.

## The owner's answer, 2026-12-04

"Yes open it so any supported announced world. So we can move freely without dropping out of fullscreen. Again, i
will keep saying this. Bitportal is 1 place. And again ill keep saying this, if a user turns on their mic, it should
not matter what world they go to. The wanted their mic on. So it should stay on." And, a moment later: "again, if the
user wants priacy then they should use a VPN, not connect to live rooms and keep their mic off".

So: the shell's content rule may change (his word for that one live rule), for any world whose site allows the
portal to frame it and that the portal shows a door to; and the microphone is asked about in no world.

## The question as it was put

The shell page's content rule must change from our ten sites to any https site, since strangers' sites cannot be
listed when the portal is built. That is a change to a live content rule, which is his word. It was first put to
him without the point above, and corrected the same hour.

## It must not

Ask a visitor about their microphone world by world. Let a world turn on a microphone the visitor has off. Drop full screen for a world that
allows framing. Add worlds to the list by hand as the answer: a stranger must get this without us.
