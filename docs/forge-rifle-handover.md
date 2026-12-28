# The rifle: handover

28 December 2026, for the BitPortal Orchestrator. Branch `claude/project-thread-d7415y`, on `claude/forge-studio-modeler-654ol6` at
b6c8ab3b. No pull request, nothing merged, nothing deployed. The owner's rule: nothing goes into main before the Orchestrator chooses it.

**What the owner wants:** a working game rifle made start to finish in the Studio, by a person or an agent. It should feel at home in STALKER:
fire and reload animations, sounds, particles, a launcher as alt fire, a laser and a flashlight with shadows, and magazines, casings and ammo
crates that fit it. It crosses BitPortal worlds as the dart blaster does, and NPCs pick it up and shoot it. The whole plan is in his document
"A STALKER-style rifle made in Studio: the plan". This is the short of it.

## What is on the branch

Only new files. No code in `src`, the kit or the protocol is changed, so it can be merged after the Studio branch or left alone.

| File | What it is |
| --- | --- |
| `docs/forge-rifle-format-needs.md` | What the rifle needs from the Studio's new save format, for whoever builds that |
| `docs/forge-rifle-trial.md` | The first body, and where the Studio fell short while making it |
| `sites/forge/rifle-trial/make-rifle.mjs` | Writes the body. It gives the same file each time |
| `sites/forge/rifle-trial/rifle.forge-model.json` | The body: still, 85 parts, 3,808 triangles, 47,662 of the 48,000 characters a file may hold |
| `sites/forge/rifle-trial/draw/` | Draws a Studio model file without a browser, with nothing installed. Not a screenshot of the Forge |

## Checked, and not

- The Studio's own reader takes the body with the larger limits (`--fittings`). With the released limits it refuses it.
- Not run: the Forge's tests, types, the gate, any browser, a Quest. The rifle has not been exported, held or fired.

## The six steps

1. **Meshes and moving parts in the Studio.** One new save format, number 39, for the mesh, the moving parts and the points. The owner said
   "Add the save format" on 28 December. The Studio session builds it on its own branch. **When this was written it had not been pushed.**
2. **Lights, effects and sounds as elements** of a model, that move with their part and go out with the item.
3. **Moments:** a strip for Fire, Alt fire, Reload, Empty, Pick up and Put away, with clips, sounds and effects on it.
4. **Items that do more:** hold to fire, instant shots, a third press, a flashlight and a laser. Changes the kit and NSWP-17.
5. **Items that fit together:** magazines, attachments, casings, crates. NPCs learn the launcher, the light and the right ammo.
6. **Finish and publish** from the Studio, then carry it through three worlds.

**Next, once the format is in:** move `make-rifle.mjs` onto it, with the moving parts and points of the needs note, and run its section 7.

## Found in the kit and the playground, not changed

- `play.sendFor` and `play.bodyHolds` (`packages/sdk/src/play.ts`) count only an item's first `rounds` for an NPC. A launcher would fire
  without a count.
- An item has two presses, and with `rounds` the second is always the reload. Alt fire has no press.
- `PLAY_LIMITS` lets one person send 6 things a second after a burst of 8, at 40 m/s at most.
- `readGlb` leaves out lights, and no item says any.
- The playground copies the blaster's numbers (`KIT_BLASTER` in `src/games/waves/game.ts`) and calls neither `bodyHolds` nor `sendFor`.
- The Shooting skill (`skill.json`) offers fire and reload only.

## Left for the owner to decide

1. **Hold to fire and instant shots?** It changes limits that every world shares. Without it the rifle fires single, slow rounds.
2. **Items that fit together?** A visitor could then hold a rifle with other makers' parts on it.
3. **Do effects stay in their world, or go in a library he shares across worlds?** The rifle works with either. The particle editor asks this
   too.

Not decided, and only needed before the tests are run on a cloud machine: a new yes to `npm ci` there. His last one was for the night of
27 December.
