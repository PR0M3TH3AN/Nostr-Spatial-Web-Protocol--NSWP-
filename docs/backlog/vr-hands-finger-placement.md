# The VR hands' fingers are still way off

- **Reported:** 2026-12-04, by the owner, to the 3D artist (passed to the orchestrator the same day): "we gotta work on
  those finger placements on the vr hands. Does the Quest dev kit not have an example of where to place each finger?
  Its still way off"
- **Who:** the 3D artist (the hand clips, `bitportal-art` `assets/hands`); the NSWP builder (the trial page
  `trials/quest-hands`, if it is to record); the owner (his Quest is the only real test).
- **State:** reported. Asked which hands, he answered the same day: "On the controller". So it is the hand holding
  the see-through controller, not the holds round a thing. He has not said yes or no to a recording on the Quest.
  The artist is measuring where each finger of its present fit lands against the controller's own trigger, squeeze
  and face controls, and refitting where it is plainly wrong (the hand sits 4.5 cm down the handle from the trigger,
  chosen for the thumb's reach), with pictures to him, old beside new, before anything is asked of the kit. Nothing
  is built in the kit.
- **Builds on:** `hands-in-a-headset`.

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

## It must not

Copy Meta's sample poses or hand models. Send a recording of his hands anywhere but this machine.
