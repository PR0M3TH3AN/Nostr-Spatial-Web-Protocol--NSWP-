# The microphone is the client's: a world is handed the sound

From the NSWP builder, 2026-12-04, asked by the orchestrator. The owner: the microphone is one switch for all of
BitPortal ("if a user turns on their mic, it should not matter what world they go to"), and "We should never be
dropping out". Before any build.

## 1. The question

A stranger's world in BitPortal's frame is given the microphone (`allow="microphone"`) only while the visitor's switch
is on, because a browser lends the portal's own grant to whatever a frame's `allow` names, with no question of its own.
`allow` is read when the frame goes somewhere, so a world framed with the switch off can't have it until it loads
again. The first answer (the first-press design, `mic: "wanted"` up, `yours`, `again` or `no` down) reloads the world
on `again`: a blink at a desk, and in a headset the immersive session, which a reload always ends.

Can it be done with no reload at all, by the microphone being the client's and the world being handed the sound?

## What it gives, in short

- **What a visitor gains:**
  - No reload and no blink.
  - No leaving VR: a headset session is never ended for the microphone.
  - The microphone on in every world they go to, with nothing carried. It is the one switch, the client's, and it
    stays as it is from world to world.
- **What each world must serve:** one small file, the kit's receiving worklet, from its own site. Our worlds and the
  template carry it in the kit's files. A world without it gets the fallback below.
- **What closes for good:**
  - A stranger's frame never needs microphone permission. BitPortal's frames can leave `microphone` out of `allow`
    for every world, always.
  - The portal's question of who said the microphone was on goes away. Only the client's switch says it, and a world
    never holds the device, so it can never open what the visitor has off.

## 2. What a probe showed

Real Chrome 158, headless, two made-up local names served by the probe and every other name refused, Chrome's made-up
microphone. The client page opened the microphone; the world, a cross-origin frame with no `allow`, was given none:
its own `getUserMedia` was refused ("Permission denied", and the frame's `featurePolicy` says no microphone).

- **The track itself can't be handed over.** `postMessage` of a `MediaStreamTrack` to another window fails, both as a
  value ("could not be cloned") and in the transfer list ("does not have a transferable type"). Transferable tracks go
  to a worker in the same page, not to another window.
- **The sound can.** An audio worklet in the client takes the microphone's samples and posts them over a
  `MessagePort`; the port's other end was handed to the frame with `postMessage`. A worklet in the frame plays them into
  a `MediaStreamAudioDestinationNode`, whose track is live, carries the sound, and goes into an `RTCPeerConnection`'s
  sender as a room's voice does. The frame never held the device.
- **What it cost, on a machine at a load of 20:** about 4 quanta queued on average, which is about 11 ms at 48 kHz. The
  probe's queue was a naive one: it ran dry in 6 in every 100 quanta and threw some away when it ran long. A real one
  holds a steady 20 ms or so and smooths the edges, as any jitter buffer does. The sound goes over as 32-bit samples,
  so nothing is encoded twice: the room's own encode is the only one, as today.

Not probed, and not needed: a peer connection between the two pages, signalled over the port. It works in principle,
but it encodes the voice twice (client to world, then world to the room), adds its own jitter buffer, and Chrome hides
local addresses behind `.local` names in a page with no microphone grant. The samples over a port do the same with
less.

## 3. The shape

- **The client holds the microphone:** its own grant, its own switch, opened once and kept as the visitor moves from
  world to world. "On stays on" is the client's switch, with no carry word.
- **Each world it frames is handed the sound.** After the world's first `has`, and while the switch is on, the client
  sends down `{ nswp: "menu", mic: "sound" }` with a `MessagePort` in the transfer list. The world makes a track from
  it and gives it to its room: `presence.setMicrophone(track)`, which already takes any track. Today
  `room-controls.ts` makes that track with `getUserMedia`; under a client that hands the sound, it takes the handed one
  instead.
- **The switch stays the client's.** The world's Mic row, pressed, says `mic: "wanted"` or `mic: "off"` up. The client
  turns its own switch, believing `wanted` only during its own user activation, as in the first-press design. The client
  then starts or stops the sound and says `mic: "on"` or `mic: "off"` down, and the world shows what the client said. A
  world never opens a device, so it can never open what the visitor has off. Only the client can, on the visitor's
  press.
- **A stranger's frame needs no microphone permission at any time.** The portal's `allow` can leave `microphone` out
  for every world, and its record of "on" is its own switch, not what a frame reports.
- **Fallbacks:**
  - A client that can't hand the sound (no worklet, an old kit) falls back to the first-press design: `again` and a
    reload.
  - A world at the top of a tab, with no client, opens its own microphone as today.

## 4. What must be heard before it is built: echo

The echo canceller works on the page that captures. Today a world captures and plays the room's voices itself, so its
canceller hears what it must take out. Here the client captures and the world plays. On a desk Chrome, the canceller
runs in the browser's audio service and its reference is everything Chrome plays, across pages. Whether the Quest's
browser does the same is not known, and no headless probe can tell.

If it doesn't, the others in the room hear themselves back. That decides the design. If the Quest fails it, the
reload stays the design there.

### The echo check (trials/pages/echo-check/)

Two pages for the owner's Quest 3S and a laptop, served only by the local service on his laptop, never deployed:

- **The Quest's page** (`/trial-pages/echo-check/`) is a client page above a world in a frame:
  - **Handed:** the page opens the microphone and hands the world its sound, sample by sample, over a port. The world
    is a sandboxed frame, an origin of its own with no microphone permission, as a stranger's world would be. The
    world sends that sound into the room as its microphone and plays the laptop's voice. So the microphone is in one
    page, and the voices it must not hear back are in another.
  - **Its own:** the world opens the microphone itself and plays the voices, as every world does today. This is the
    comparison.
  - It shows a four-number code.
- **The laptop's page** (`/trial-pages/echo-check/talk.html`) joins the same room by that code, with its own
  microphone, plays the Quest, and has a meter for when the Quest is heard.
- **The one question, at the top of both:** does the person on the laptop hear their own voice come back, a moment
  late?
- **How the sound is handed here:** Chrome's `MediaStreamTrackProcessor` in the client and `MediaStreamTrackGenerator`
  in the frame, the samples crossing as plain buffers. An `AudioData` can't be handed to a frame of another origin.
  This is a stand-in for the worklets of §3, and the echo question is the same either way.
- **trials/echo-check.mjs** tries everything but the echo itself: both ways, the laptop hears the Quest, the world is
  in the room with the laptop, and nothing fails on the page.

**The owner's steps:**

1. **On the laptop,** in NSWP: `node scripts/echo-check.mjs`, `npm run build`, then his own
   `npm run serve:local -- --lan --https`. It prints the Gallery's address, and the trial pages under it.
2. **On the Quest,** open the Gallery's address with `/trial-pages/echo-check/` after it (accept the certificate's
   warning the first time). Press **Handed** and allow the microphone. Keep the Quest's own speakers on.
3. **On the laptop, with headphones,** open the Gallery's address with `/trial-pages/echo-check/talk.html`, type the
   four numbers, press Start and allow the microphone. Talk for a minute and listen: does your voice come back?
4. **Reload the Quest's page,** press **Its own**, and do step 3 again with the new numbers.
5. **Say back two answers:** Handed, echo yes or no; Its own, echo yes or no.

## 5. Other costs

- **A worklet file in every world.** A world's content rules allow scripts from its own site only, so the kit ships
  the receiving worklet as a file the world serves (our sites, and the template's vendored files). BitPortal's shell
  serves its own sending one. The template's plumbing changes, so its record is re-recorded in its own PR.
- **The port carries a `MessagePort`.** The menu's cleaner takes one only in the `mic: "sound"` word, only from the
  client above (the browser's origin, a client the page names), and only one at a time. A new one replaces the old.
  Core words, with vectors from the generator.
- **Speech to text** (`speech.ts`) opens its own microphone too. Under a client that hands the sound, it takes the
  handed track.
- **Delay:** 10 to 20 ms added at the steady buffer. **Quality:** unchanged, with no second encode. **Processor:** small,
  mono 48 kHz, batched to about 10 ms a message.

## 6. Size

- **Kit, about three days.**
  - The words and port cleaner, with vectors: half a day.
  - The world's worklet and track, room-controls taking a handed track, the Mic row turning the client's switch, and
    speech taking it too: a day.
  - `portBelow`'s sending half, the switch and the activation check: half a day.
  - A trial: the stand-in client hands the sound to a world framed with no `allow`; the frame's own `getUserMedia` is
    refused; the world's room sends a voice a second visitor receives with sound in it; the switch turned off stops
    it; an unpressed `wanted` is refused. A day.
- **BitPortal:** wiring `portBelow`'s option, its worklet file, `allow` without `microphone`. About a day, theirs.
- **The template:** its catch-up after the kit is vendored, half a day.

## 7. The order (the orchestrator, 2026-12-04)

1. **The first-press design, `again`:** done, NSWP 1188 (kit 0.132.0). It is the fallback wherever the sound can't be
   handed, and it ships one-press behaviour now.
2. **The Quest echo page:** built, trials/pages/echo-check/ (§4, "The echo check"), with its steps. The stand-in client hands the sound to a world while a second visitor
   talks, and the page asks one question at the top: does the second visitor hear themselves back? It goes on the
   owner's Quest checks with its two steps.
3. **The handed sound itself,** only if the Quest passes. It then becomes the design, with `again` as the fallback.
   If the Quest fails, this page will say what cancelling the echo in the world's own page would take, or that there
   is no way, and `again` stays.
