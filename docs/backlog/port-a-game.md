# One place to start porting a game into BitPortal

- **Asked:** 2026-12-11, by the owner: "is there a single unified document
  or skill or both that i can send an agent to in order to develop a high
  quality port of a game into bitportal? To add support for bitportal in
  the game?" To the orchestrator's proposal of both: "Yes, do both".
- **Who:** the NSWP builder. Docs and the kit's plugin only: no code, no
  client half.
- **State:** building (2026-12-11): `docs/port-a-game.md` and the plugin's
  `port-a-game` skill, with the start skill pointing to it. It goes out in
  the next kit release's plugin cut.

## The gap

Everything a port needs is written, but in many places: the existing-site
skill, the controls, items and checking skills, `docs/controls-kit.md`,
`docs/other-engines.md`, `docs/integrating.md`. An agent sent to port a
game had no order to take them in, and no bar that says when it is done.

## Done looks like

- One guide and one skill, each the single entry point, linking rather than
  copying: the steps in order (arrival and doors, the shared menu and HUD,
  controls in every mode, saves, sign-in, items, other people, the paid gate
  where relevant, announcing), each naming the skill or `other-engines.md`
  section it uses.
- A bar the port must pass before it is called done, with the kit's own
  checks: smooth on a Quest 3S, works in VR, at a desk and on a phone, the
  kit's menu and controls, no flat pages of its own mid-game, saves kept, a
  way home.
- What is the human's: keys, announcing, deploys.
- An honest line that no outside game has followed it yet.

## It must not

Describe anything not built as if it were, or promise a port of an engine
the kit has no way into (Unity, Unreal).

## After

The first real port is its test: what the agent had to guess becomes a
change to the guide or a skill (as `kit-plugin-fresh-agent-trial` asks of
the plugin as a whole).
