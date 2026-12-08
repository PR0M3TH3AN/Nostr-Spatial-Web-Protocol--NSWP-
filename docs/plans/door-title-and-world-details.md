# Every door alike, a door title, and a world's details

Asked by the owner on 2026-12-08, with a picture of Cyberspace's Feed. Two doors in it (A-Frame's "Hello, World!"
and the Immersive Web VR sample) showed their full picture plainly, without the water and blur the others have.

> "Also on all our doors, we still have some that use the old door style without our blur and water effect? I dont
> think this effect will be permanent but i do want to make sure all doors are consistent. And can we have above the
> door a place for a logo (2D or 3D supported) and if there is none then we fall back to the kinda labels we have
> there now? And when a user points at the logo/lable (we can call it the door title) it should highlight and allow
> them to click to open a details page about that world. I think of this kinda like the steam page for that world. Or
> the BitRoad Store page for that world. It could have videos, images and text describing it. This should work in VR,
> desktop and mobile."
>
> "so maybe this would be info from the nostr announcement note that we load in like a steam store page?"

Yes: everything below comes from the world's own signed announcement (kind `37300`, [NSWP-01](../../protocol/01-worlds.md)).

## 1. Every door alike

**Why two doors differ.** A world that gives no soft picture (`pano-soft`, [NSWP-04](../../protocol/04-previews.md)) has
its full picture drawn plainly up close. A-Frame's and the Immersive Web sample are listed worlds of other people's,
with no soft picture, so they look like the old doors.

**The rule from now on.** Every door draws its picture through the same water and blur, whichever picture it has. The
soft one is drawn far off. The full one, near or when there is no soft one, is drawn under the same water and blur. A
door with no picture at all is water over its colour, as now. It is a drawing effect on the signed picture, so the
spec's rule still holds: a client never stores or names its own copy as the world's. NSWP-04's sentence is reworded
to say so.

**One switch.** The door's look is one kit setting (`DOOR_LOOK`: today "water"), read by every door: halls, a
world's own doors, the room, Cyberspace, the engine script, Godot. The owner said the effect may not stay, so
changing it later is one line, everywhere at once.

## 2. The door title

Above each door, where the label is now:

- **A logo when the world gives one,** 2D or 3D. Otherwise the label it has today: title, then summary or host.
- **Pointable.** Pointing at it highlights it: the mouse at a desk, a tap target on a phone, a controller's ray or a
  hand's point in a headset. Pressing it opens the world's details (below). Pressing the door itself still goes
  through, as now.
- **Read only from the signed announcement,** like every other door fact.

New tag on the announcement:

```text
["logo", "<address>", "png" | "webp", "<sha256>", "<width>x<height>"]   a 2D logo, transparency allowed; at most 1024 × 512, 256 KB
["logo", "<address>", "glb", "<sha256>"]                               a 3D logo, under NSWP-17's model rules; at most 1 MB
```

A world may give both. A reader draws the 3D one where it can, the 2D one otherwise, and the label otherwise. A
logo that fails its hash or its ceiling is dropped, and the label is shown.

## 3. A world's details

Like a store page for the world, drawn in the world as a panel, never a flat page or another tab in the middle of
play ("stay in the 3D world"). On the web, BitRoad shows the same as a page.

**What it shows,** all from the announcement and the notes it names:

- the title and logo, the summary, and the description (`content`, which is already Markdown);
- pictures and videos (new `media` tags, below), with the door's own 360° picture first;
- what kind of place it is, who it's for, its modes, comfort, input and the weakest device it targets, and whether it
  is live;
- who made it (its key's name, as everywhere), and its ratings (NSWP-13);
- for a paid world, its price and **Buy**: BitLogin's panel in a world, BitRoad's checkout on the web (the one-shop
  plan, [`bitroad-and-bitportal-one-shop`](bitroad-and-bitportal-one-shop.md));
- **Enter** (the same as going through the door), **Save**, **Rate**, and **Close**.

New tag, repeatable, in the order shown (at most 12):

```text
["media", "<address>", "webp" | "jpeg" | "png" | "mp4" | "webm", "<sha256>", "<width>x<height>", "<alt text>"]
```

The ceilings are 1920 × 1080 and 1 MB for a picture, and 1080p and 30 MB for a video. Every file is fetched from the
address the signed note gives (a maker's own site or a mirror, as the owner ruled for items and pictures) and
hash-checked before it is shown. A video is checked whole before it plays. Fetched only when the details are opened,
never for a hall of doors. Content-warned worlds stay behind their press, as their pictures do.

**In every mode:** at a desk, a panel before the door with mouse and keys; on a phone, a full-width panel with touch
and swipe through media; in a headset, a panel at reading distance, the ray or a hand to point, the trigger or a pinch
to press, and the videos' sound through the world's own sound settings.

## Who and in what order

1. **Every door alike:** BitPortal for Cyberspace and the room, after the feed fix it has now; the NSWP builder for
   `DOOR_LOOK` in the kit (pages, engine script, Godot) and NSWP-04's wording. Small: no new tags.
2. **The tags** (`logo`, `media`): the NSWP builder. NSWP-01 and NSWP-04, core's reader with limits, vectors from
   the generator, `nswp` to announce them, the maker's docs, the template's README and RULES.md, and the
   bitportal-kit skills.
3. **The door title and the details panel in the kit,** for every world and engine, in all three modes, with a trial
   for each mode.
4. **BitPortal** takes them in Cyberspace and the room. **BitRoad** draws a world's store page from the same note
   (one-shop proposal 6). Our own worlds announce logos and media, signed with the official key through sign-as.

Steps 2 to 4 come after the kit release that is waiting on the Cathedral's memory.
