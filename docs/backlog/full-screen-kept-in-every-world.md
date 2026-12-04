# Full screen is kept going to and from every world, a stranger's too

- **Asked:** 2026-12-04, by the owner: "why on the Tidal clock map do i drop out of full screen when going to and from
  it? All the rest stay in full screen? We should never be dropping out of full screen"
- **Who:** BitPortal (its shell, the page that keeps the screen filled); the NSWP builder only if the kit's port has
  to say more about who is speaking.
- **State:** the cause found the same day; a short design note asked of BitPortal; one question put to the owner (a
  change to the portal's live content rules).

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
- **What is handed to the frame is said per world, not to all:** today the frame hands the microphone and the headset
  to whatever is in it, which is safe only because the list is ours. In a browser a framed page may use a permission
  the visitor gave the page around it, so a stranger's world must not be handed the microphone until the visitor has
  said yes for that world, once, in the shell's own words (the owner, earlier: worlds are trusted per world, and
  sensitive permissions are asked on first use). The headset, a gamepad and sound are handed to every world.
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

## The owner's question

The shell page's content rule must change from our ten sites to any https site, since strangers' sites cannot be
listed when the portal is built. That is a change to a live content rule, which is his word. It was first put to
him without the point above, and corrected the same hour.

## It must not

Hand a stranger's page the microphone because the visitor gave it to the portal. Drop full screen for a world that
allows framing. Add worlds to the list by hand as the answer: a stranger must get this without us.
