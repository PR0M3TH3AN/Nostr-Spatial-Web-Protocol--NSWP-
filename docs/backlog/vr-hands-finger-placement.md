# The VR hands' fingers are still way off

- **Reported:** 2026-12-04, by the owner, to the 3D artist (passed to the orchestrator the same day): "we gotta work on
  those finger placements on the vr hands. Does the Quest dev kit not have an example of where to place each finger?
  Its still way off"
- **Who:** the 3D artist (the hand clips, `bitportal-art` `assets/hands`); the NSWP builder (the trial page
  `trials/quest-hands`, if it is to record); the owner (his Quest is the only real test).
- **State (2026-12-08):** live since kit 0.132.0 (NSWP 1199): the owner set the hand on the controller himself in the
  artist's rig (bitportal-art PR 7) and said "Send to the kit". His headset is the judge (his Quest check 45).
  Earlier state: reported. Asked which hands, he answered the same day: "On the controller". So it is the hand holding
  the see-through controller, not the holds round a thing. He has not said yes or no to a recording on the Quest.
  The artist is measuring where each finger of its present fit lands against the controller's own trigger, squeeze
  and face controls, and refitting where it is plainly wrong (the hand sits 4.5 cm down the handle from the trigger,
  chosen for the thumb's reach), with pictures to him, old beside new, before anything is asked of the kit. Nothing
  is built in the kit.
- **Builds on:** `hands-in-a-headset`.
- **Since 2026-12-22** the owner's rig (below) is the start of one lasting tool, [placement-tool](placement-tool.md). The
  hand on the controller moves into it as its second job.

## Why they are off (the artist, from its own build)

Every pose was worked out by geometry: the hand slid along the controller's handle until the thumb reaches its
controls, each finger curled until it touches; the hold clips (wrap, pinch, flat, trigger, point) the same way. No
real hand was ever the reference.

## What Meta's kit has (the artist, looked up, not tried)

- **On a controller:** the headset itself works out a hand pose from the controller's touch sensors and buttons. It is
  a live feature for native apps, not a published table. Whether the Quest's browser gives those joints to a web page
  is not known; the builder's trial page already writes whether each input has a hand, and that check was never
  answered.
- **Round a held thing:** no table either. Meta's own kit records a person's real hand held in the pose. Its sample
  poses are under Meta's licence and are not to be copied.

## The artist's proposal, if the owner says yes

1. The trial page records, for each input, each second and on a press: handedness, whether there is a gamepad and a
   hand, and where a hand is given all 25 joints, with the gamepad's buttons beside them.
2. With controllers held, he rests, touches the stick and buttons, pulls the trigger, squeezes. If the browser gives
   joints there, that is the answer for the hand on the controller.
3. With bare hands, he holds each pose for two seconds with the item drawn in his palm: the blaster (finger off the
   trigger, finger on it), a handle, a pinch, flat, point, relaxed. Those become the clips, mirrored for the other
   hand, and the same shapes go to the Docent's hands.
4. The recording stays on this machine. Nothing goes to any outside service.

If the browser gives no joints with a controller held, the controller hold is fitted from what he says is off and a
photo of his hand on the controller.

## A rig for the owner to set the fingers himself, 2026-12-04

- **Asked,** by the owner, in the 3D artist's session: "i wonder if we could make some rig where i could move each of
  the fingers and joints into place in a 3D modeling tool. Then save the location so you have it?"
- **Built the same day** by the artist and sent to him: one page (`bitportal-art`, `assets/hands/poser/hand-poser.html`),
  opened from disk, nothing fetched or sent. The right hand on the controller; every joint with bend, sideways and
  twist; the whole hand moved and turned; and each pose the kit plays set on its own (index resting and pulled, the
  other fingers holding and squeezed, the thumb on rest, stick, A, B and lifted). Save writes `hand-pose-right.json`
  to his downloads folder; the artist bakes it into both hand files, the left as the mirror. A saved pose reads back
  within 0.14 mm.
- **Where it stands:** the hands now wait on his pose, not on the artist's fit. The artist's own fit is the rig's
  start: the index on the trigger, the fingers round the handle, nothing more than 3 mm into the controller, but the
  first finger bones straight, so it reads stiff. Branch `hands-on-the-controls`, no PR yet. Measured on the hands
  that are live: the index fingertip 62 mm from the trigger, the middle finger 46 mm from the squeeze, the knuckles
  72 mm out from the handle.

## The thumb on each button, moved by its tip (2026-12-22)

- **Asked,** by the owner: "can we update the finger placement too so when the user selects different buttons i can move the
  thumb to them or the joystick?" And: "that would be the controler finger tool".
- **Built the same evening** in the same page (`hand-poser.html`). A click on the stick, A, B, the thumb rest, the trigger or
  the grip picks it. The finger that works it is moved by its tip, on X, Y and Z arrows (the controller's ways or the
  finger's own) or by its dot, and its joints follow. One button lays the thumb on the control. Under each name stands
  how far the thumb is from it. Files saved before still load.
- **What it measured on the live hands:** the thumb's skin is 4.4 mm above the stick, 4.9 mm above A, 5.5 mm above B, and
  10.7 mm beside the thumb rest. So it floats in every pose.
- **Next:** the owner saves `hand-pose-right.json`. The orchestrator bakes it into both hands and puts them in the kit,
  with pictures, old beside new.
- **The names on the model,** asked by the owner the same evening: "can you place the labels "B" "A" X Y and so on on the
  model so i can read what button is what?" Built: every control has its name beside it with a line, and A and B carry
  their letters.

## Touching, pressing, and a thumb that follows the joystick (2026-12-22)

- **Asked,** by the owner: "we should have a touching position and a pressing position. And if the joystick is moving around it
  should snap the thumb to the moving position + the angle of the joystick info from the controller. Does this make sense?
  I want this to be really posslished"
- **In the tool, built the same evening** (`bitportal-art` PR 9): the stick, A and B each have a touching and a pressing
  pose. Pressing goes in with the button from the touching pose, until it is moved by hand. A small stick in the panel
  tilts the model's, and the thumb goes with it. All round the stick the skin stays within 0.4 mm of the cap. Pushed fully
  forward, the live hand's thumb is stretched out and slides on the cap.
- **The left hand** is the right's exact mirror since the poses of 2026-12-23. Until then its thumb was 2 to 3 mm off its
  buttons.
- **The kit's half is built** (`packages/sdk/src/held-thumb.ts`): four more clips, by name, in the hand files, three of
  the thumb pressing and `thumb-stick-ride`, its poses at 25 tilts of the stick (`docs/controls-kit.md`, "The kit's held
  hands"). A file without them is moved as before.
- **The owner's own poses are in both hand files** (2026-12-23: "ok i saved the finger poses, build them in";
  bitportal-art d5972fd5). New are the thumb on the stick, A, B and the rest, and pressing the stick. The open fingers and
  the resting index finger are saved as they were on 2026-12-04.
- **Why 25 and not only the ends:** the thumb curls more the further the stick leans. With the ends alone it sank 1.5 to
  2.4 mm into the stick or off it halfway (measured in the poser).
- **Measured with these poses,** skin against the controller's surface: on the stick the thumb is on it at every tilt, and
  2.4 mm in at the deepest; on B and Y 1.7 mm in; on A and X 1.4 mm short of the button, the thumb lying toward B.
  Before, it floated 4.5 to 7 mm off all of them. Pressing a button moves the thumb 1.1 to 1.2 mm, with the button.
- **With the stick forward** the thumb slides on it, up to 5 mm from where it touched: its joints don't reach further.
- **Seen by the wearer alone.** Other people in a room, the Docents and the Godot add-on draw simpler hands with no thumb
  clips.
- **Next:** the owner's Quest, once it is in a release.

## It must not

Copy Meta's sample poses or hand models. Send a recording of his hands anywhere but this machine.
