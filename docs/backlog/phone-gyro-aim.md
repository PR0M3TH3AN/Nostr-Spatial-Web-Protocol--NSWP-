# Aiming on a phone by tilting it (the gyroscope)

- **Asked:** 2026-12-09, by the owner: "Can phones use gyro to aim on mobile?"
- **Who:** the NSWP builder (the kit's phone controls); BitPortal (its room, on the kit).
- **State (2026-12-09):** not today. On a phone, a drag looks all ways and, while something that fires is held, a
  sight in the middle with a big Fire and a smaller Reload by the right thumb (`touch-look-and-item-presses`, option
  B). Nothing in the kit reads the phone's motion sensors. Decided by the orchestrator the same day, as below.
- **Builds on:** `touch-look-and-item-presses`, `intent-in-every-mode`.

## Wanted

1. **Tilt to aim while something that fires is held.** The view follows the phone's turn and tilt, so fine aim is
   by moving the phone, as many phone shooters do; a drag still turns, for big turns. With nothing held, the view
   is the drag's alone, so walking about never sways.
2. **On by default where the phone has the sensor,** with a setting to turn it off (and its strength) beside the
   other look settings, kept as the visitor's like the rest. Where the browser asks for motion permission (iPhone),
   it is asked once, on the first press of Fire or of the aim, never on arrival.
3. **Steady:** a small dead zone, smoothing without lag, and a re-centre when the visitor lifts their thumb from the
   drag or the phone turns from upright to sideways. The view never drifts when the phone is laid down.
4. **The same in every world on the kit,** BitPortal's room included, and said in the kit's docs, the template's
   README and the kit plugin's skill.

## Done looks like

A trial on an emulated phone with made-up orientation events: aim moves with tilt while a blaster is held and not
without it; the setting turns it off; the permission is asked only on a press; no drift with the phone still. Then
the owner's phone (his check 35 adds a line).
