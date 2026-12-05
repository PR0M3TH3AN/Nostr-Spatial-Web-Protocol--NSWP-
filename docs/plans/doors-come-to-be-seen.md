# How a door comes to be seen

The NSWP builder, 2026-12-04, from the code at kit main fb015c25. One design for three asks of the owner, all about how
a door comes to be seen:

- `docs/backlog/hall-doors-materialise.md` (2026-12-03): doors draw themselves in and settle, leave the same way, and
  their pictures stop popping.
- `docs/backlog/cyberspace-search-hall-empty-until-searched.md` (2026-12-04): the search hall empty until searched,
  its end frame up close, moving back as doors appear.
- `docs/backlog/doors-as-water-with-a-soft-picture.md` (2026-12-04), his words: "we could rely more on the water ripple
  effect over the door if the images are too large to load in reliably? Making the door look more like transparent
  water/liquid effect with the image getting blured and lower resolution for faster loading."

**Status:** agreed with the orchestrator, 2026-12-04: built in five PRs, one at a time, about four and a half days
(section 9), then the pictures and short films for his choice (section 8). Nothing built yet. **One question is his**
(section 7), and it is built as a switch, so he chooses from pictures of both.

**Asked again, 2026-12-04, moving section 5a up the queue.** The owner, in two asks the orchestrator relayed:

- "the empty door frame at the end can be up close to the user until they search and it moves back to allow the hall
  to expand and fill with results … have them materialize in";
- "the door look more like transparent water/liquid effect with the image getting blured and lower resolution for
  faster loading".

## 1. What is true today

- **A door's window** (`createPortalWindow`, SDK `three.ts`) is one material and one pass: the destination's 360°
  picture, read through a small bend of slow swells. It has ripples where someone crosses, and a soft blue glow at its
  edge. The water is already there; it needs a picture to be water over.
- **A hall** (`createDoorHall`) stands at most 24 doorways at a desk and 16 on a phone or in a headset
  (`HALL_DOORS_MOST`). Only the nearest 8, or 4 on a phone or in a headset, show where they lead
  (`HALL_PICTURES_MOST`), "the window's water is the heavy part". The rest are a field of light.
- **Each picture** is fetched whole (up to 2 MB, `PREVIEW_LIMITS.pano`), checked against the hash in the world's
  signed announcement, and decoded off the page's thread to 1024 × 512 (`HALL_PICTURE_SIZE`). That is about 2 MB on
  the graphics card each. The last 8 not shown are kept (`HALL_PICTURES_KEPT`), so walking back costs nothing.
- **It pops** because a picture is put on and taken off the instant a door enters or leaves the nearest few, at the same
  distance both ways and with no fade.
- **An announcement's picture** is a `preview` tag: `["preview", url, type, sha256, "WxH"]`, with type `pano` or
  `flat` (`PREVIEW_TYPES`). A reader drops a preview of a type it doesn't know, with a warning, and keeps the rest
  (core `world.ts`). So a new, small type can be added without breaking an older reader.
- **The pictures that went missing on 2026-12-04** weren't too large: the kit refused the portal's own addresses for
  them (NSWP 1160, fixed). Ours are 8 to 118 KB. But a stranger may announce up to 2 MB, from their own site.

## 2. Every door is water at once

- **Before anything is fetched,** a door's window is water over a soft field. It is never an empty frame and never a
  flat field of light: the field is the world's own colour (`door-glow-from-its-picture` gives one where there is a
  picture; before one, the hall's accent), dark at the edges and lighter where the arch's glow is.
- The same material as now, with one more input: how much of a picture there is (0 to 1). At 0 it shows the field
  under the water; as a picture arrives it fades up under the same water. So "a door arrives" and "its picture comes"
  are one change in one number, not a swap of materials.
- Under reduced motion, as now: still water, and a picture fading in rather than sliding.

## 3. The small, soft picture

### Where it comes from

- **A second preview in the world's announcement:** `["preview", url, "pano-soft", sha256, "256x128"]`. It's made by
  the same build step that makes the full one, from the same capture, so it is the same place.
  - Small: at most 256 × 128 and 16 KB (WebP, low quality, already a little blurred). Ours would be 3 to 6 KB.
  - Checked as any picture is: the visitor's browser fetches it, and takes it only if its bytes have the hash the
    world signed. No picture is ever taken without a hash its world signed.
  - A new type, so an older reader ignores it (section 1) and an older kit never asks for it.
- **The protocol gains** one row in NSWP-04's list of picture types (`pano-soft`: a 360° picture at most 256 × 128 and
  16 KB, the same place as the `pano`), its limits in `PREVIEW_LIMITS`, its vectors from the generator, and one line in
  NSWP-08's "Looking is private": a soft picture comes from a mirror as the full one does.
- **The template's `npm run preview` gains** the second file. The 2048 capture it takes now, scaled down and saved as
  `previews/<hash>.webp` beside the full one, with its own hash, and both named in the announcement. `npm run check`
  says when one is there without the other. Nothing for a builder to do but run what they run today.
- **A client's copies** (BitPortal's `/previews/`) keep both by their hashes, as they keep the full one now. A client
  never makes its own small copy to show as a world's: it would have no hash the world signed.

### What a hall does with it

- **Every door standing shows its soft picture,** not only the nearest few. On a phone that is 16; at a desk, 24.
- **Fetched as a door is stood,** nearest first, from the same place and by the same rule as the full one (the page's
  own site, or a public name: `mayFetchUnasked`), with no redirect followed.
- **Decoded to its own size** (256 × 128), and kept by its hash with the hall's other pictures.
- **Read softly in the shader:** the window reads it with a little blur (a few taps, once) and the water's bend over
  it, so under the ripples it reads as a place seen through water, not as a poor picture.

### An older announcement, with only the full picture

It gets the full one, blurred in the shader, on the nearest few, as today. Every other door is water over its field.
Nothing is ever fetched that the world didn't name.

## 4. What it costs

For a hall at its fullest, on a phone (16 doorways standing, today's 4 pictures):

| | Today | Soft on every door |
|---|---|---|
| Fetched | 4 full pictures, up to 2 MB each (ours 8 to 118 KB) | 16 soft, about 5 KB each (80 KB), plus whatever full ones section 7 chooses |
| Decoded | 4 at 1024 × 512 | 16 at 256 × 128: about a sixteenth of the work each |
| On the graphics card | 4 × 2 MB = 8 MB, plus 8 kept | 16 × 128 KB = 2 MB, plus any full ones |
| Drawn with water | 4 windows | 16 windows |

- **The water is the part to watch.** Today it runs on 4 windows; this runs it on every doorway standing. Each window
  costs by the pixels it covers, and the far ones are small. The trial measures it on a phone-sized view (section 8),
  frame time with 4, 16 and 24 windows of water, against today. If 16 is too dear on a phone, the far doors get still
  water (the swell stopped, no ripples: the cheapest form of the same shader) and only the nearest few move.
- **Nothing per door per frame grows with the hall,** as `cyberspace-stutters-over-time` asks: one material per
  doorway, as now, and the doorways are kept and stood again as they are now.
- **A hall of sixty** is never sixty at once: it stands 16 or 24 (`HALL_DOORS_MOST`), and a door far behind is
  taken away. Sixty doors along a hall cost what its 16 or 24 standing do.

## 5. How a door arrives and leaves (with the materialise ask)

One set of distances in the kit, the same in every hall and every world:

1. **Arriving:** as a door is stood (nearest first, a short ripple down the hall, a few at a time), its frame draws
   itself in edge by edge in the neon way. A solid frame fades up instead. It settles from a little above over half a
   second; its window is water from the first frame.
2. **Soft picture:** fades up under the water as it comes, usually before the frame has settled.
3. **Full picture** (if section 7 chooses it): fetched as the door comes within the nearest few, and faded in over the
   soft one as the visitor comes near.
4. **Leaving:** the same backwards, further off than it came in, so a step back and forth changes nothing. The full
   picture fades to the soft, the soft to water, the lines undraw, it lifts and is gone.

- A door can be pressed once it has settled, never sooner than that half second.
- In a headset, nothing slides fast near the eyes: the settling is small and slow there.
- Under reduced motion it's a plain fade, with no drawing in and no settling.

**The search hall** (BitPortal's scene) is built on this. BitPortal builds the empty hall (a feeder with no doors, so
the end arch stands at the mouth), the panel's words, results standing along it, clearing, and late finds handed as
later pages, so nothing standing jumps. What only the kit can do, asked by BitPortal on 2026-12-04, is section 5a.

### 5a. What a hall hands a page for arriving (BitPortal's search hall)

- **The option:** `createDoorHall({ …, arriving: true })`. Left out (false), a hall stands its doors as today, at
  once. With it:
  - **A first page appears nearest first.** Each door draws in and settles as in steps 1 and 2 (water from its first
    frame), about 0.15 s after the one before it. The end arch travels back from where it stood to the end of what
    stands, over the same time, eased.
  - **A later page's doors appear the same way,** and the arch slides back to its new end rather than jumping.
    Nothing already standing moves.
  - **Where motion is turned down** (`motion()` false): doors and arch are in place at once.
  - **The visitor and the floor never move.** The floor under the hall is as long as the arch's target from the
    moment a page is taken, so nobody stands on an end that is still travelling.
- **Starting again without making a new hall:** `hall.again()`. It forgets its pages and the doors standing (each
  leaves backwards, as in step 4, under motion; at once without), asks the feeder for its first page again, and the arch
  comes back toward the mouth. Then the new first page arrives as above. Cheaper than disposing and making a hall again,
  and it keeps the hall's kept pictures. Making a hall again still works, and starts the reveal from the mouth.
- **The end arch's words over an empty hall** (BitPortal's ask, `docs/backlog/hall-end-words-when-empty.md`):
  `endWords?: (doors: number) => string | null`. The page's words, or no sign (null), while the hall holds no doors
  ("Search above" in Cyberspace's search hall); the kit's own words (`HALL_WORDS.end`) once a door stands, unless the
  page says otherwise. A screen reader hears the same words as the sign. Never wider than the arch.
- **What `info()` adds, so a trial can wait for it:**
  - `arriving: number`: the doors still drawing in or settling (0 once all stand);
  - `end: { at: number; to: number }`: where the end arch stands now and where it is going, in metres along the hall
    (`at === to` once it has arrived);
  - `settled: boolean`: `arriving === 0 && end.at === end.to && !asking`. A trial waits for `settled`.
  - The rest as today: `doors`, `gates`, `pictures`, `asking`, `state`, `says`, `to`.
- **Built in step 4 of section 9** (the hall), with a trial: an empty hall, a first page arriving nearest first, a later
  page with the arch sliding back, `again()` emptying and refilling, and motion off putting everything in place at once,
  `settled` true at the end of each.

## 6. The fade and the hysteresis, in numbers (to be tried, not settled)

- A soft picture shows on every door standing. A full one shows within the nearest few, by distance: it comes in at
  `in` metres and goes at `in + 2`, so a step back and forth changes nothing.
- Fades: 0.4 s for a picture, 0.6 s for a door's drawing in. These are numbers to be tried in the pictures (section 8)
  and settled with the trial's frame times, not before.

## 7. His question: the full picture never, or near

Both start the same: every door is water with its soft picture.

- **A. The full picture is never fetched.** A door is always soft, a place seen through water. It is the lightest (16
  small files, nothing large ever) and the calmest: nothing sharpens or changes as you walk.
- **B. The full picture is fetched for the doors a visitor walks up to,** the nearest few as today, and sharpens over
  the soft one as they come near. It tells a visitor more about where a door leads at the moment they are deciding to
  step through, and costs what today's pictures cost, on the nearest few only.

From the visitor's side, B tells them more at the moment it matters, and A is calmer and lighter. **His to choose from
the pictures** (section 8). So it is built as a switch, `createDoorHall({ sharpen: "near" | "never" })` (and the
window's own), and the pictures show both from the same places. A world may say which it wants for its own hall; the
kit's default is what he chooses.

**He chose A, 2026-12-05:** "always soft seems to load in better". The kit's default is `sharpen: "never"` for every
hall; "near" stays a world's choice. And: "can we make the water shader more pronounced to hide the lower quality?" So
the water over a soft picture is stronger (`PORTAL_SOFT_WATER`), and then, at his "a smaller pattern so we can see the
liquid and not notice the blured 360 image so much", finer: small crossing ripples and pool-floor light over the soft
picture, still see-through, as strong under reduced motion, standing still.

## 7a. A slow connection

The owner's "for faster loading", and Cyberspace on a phone on a train:

- **A door never waits for a picture.** It arrives, settles and can be pressed as water over its field, whatever the
  network is doing. A picture only ever fades up under water that is already there.
- **Soft pictures first, nearest first,** a few at a time (about 5 KB each). Full ones (with `sharpen: "near"`) only
  once every standing door has its soft one, at most two in flight, and a fetch for a door no longer within the
  nearest few is dropped, not finished.
- **A picture that hasn't come in a while** (8 s for a soft one) is given up on for this visit. The door stays water
  over its field, and nothing says it failed: there is nothing for a visitor to do about it.
- **Tried with the network slowed** (the trial throttles it, as a slow phone connection): the hall settles at once,
  the soft pictures come after, nearest first, and nothing waits on them.

## 8. The pictures and short films owed (after the release)

From this machine's built Gallery hall and Cyberspace's search hall, with a stand-in feed of real announcements from
our worlds, for both A and B:

- **At a desk:** walking down a hall from its start; standing before one door.
- **On an upright phone:** the same.
- **At a headset's eye height** (1.6 m, the made-up headset): the same.
- **A short film of each** (a few seconds, walking), so the arriving, the soft picture coming up and (for B) the
  sharpening can be seen moving.
- **The frame times** for 4, 16 and 24 windows of water on a phone-sized view, against today's 4.

They are taken from the built kit after PR 4 of section 9 (not a prototype), with the switch both ways.

## 9. What is built, in order (agreed 2026-12-04)

Each its own PR, one at a time, after kit 0.134.0's release and ask 3's PR:

1. **This plan,** on main (docs). About an hour.
2. **The protocol, the schema, the vectors and core together** (the four-together rule): `pano-soft` in NSWP-04's
   picture types, `PREVIEW_LIMITS`, the schema, the vectors from the generator, `doorPictureOwed` and `nswp check`
   knowing it; our sites' own preview build making the soft file from the same capture. The PR says what an older
   reader does: it drops a preview of a type it doesn't know, with a warning, and keeps the rest (section 1), so an
   announcement naming both reads in an older kit as one naming the full picture alone. About three quarters of a day.
3. **Built (the PR that marks this):** **The hall's arriving and the window water-first** (section 5a): `arriving`, `again()`, `info()`'s `arriving`,
   `end` and `settled`, `endWords`, and the window's water over the world's own colour from the first frame, a picture
   fading up under it. Trials at a desk, on an upright phone and in the made-up headset. About a day and a half.
4. **Built (the PR that marks this):** **Soft pictures on every door, and the switch** (sections 3, 6, 7 and 7a): every standing door soft, `sharpen`,
   the fades and the hysteresis, a slow connection. Trials: the network slowed, and the frame times with 4, 16 and 24
   windows of water on a phone-sized view against today's. About a day.
5. **The template:** `npm run preview` making both, `npm run check` saying when one is missing, and the hall's new
   options in its page. The plumbing re-recorded. About half a day.

Then the pictures and short films (section 8), about half a day, and his choice sets the default.

**BitPortal's, after:** its copies keep the soft ones beside the full ones, by their hashes, and its search hall is
built on `arriving`, `again()` and `endWords`.
