# Build mode 1b handover

Work is local and uncommitted on codex/build-mode-1, based on 2be2c3908.
Build 1a is kept. Build 1b is behind --build-mode and adds no saved fields.

## Done and tested
- A moving frame cuts matching doorways or windows through touching walls in one edit. Either side can resize or remove the pair. Workshop uses change.set.through.
- On the table scales the live world. Stand inside checks the landing and faces the work. World and Build keep the same scene and camera.
- All 8 build-passages tests and 19 build-mode tests passed. Sites type check, trial syntax and git diff --check passed.

## Awaiting verification
- trials/forge-build-mode.mjs has desk and headset routes. Neither ran here. Physical Quest comfort and performance remain unverified.
- sites/forge/src/build-openings.ts, blockout.ts, tools.ts and workshop.ts handle openings. Pairs match by geometry. Existing connected-wing joints keep their original passage rule.
- sites/forge/src/build-view.ts, overview.ts, forge.ts, build-desk.ts, build-arm.ts and arm-workspace.ts handle scale and landing.
- BUILD-1B.md covers the walk and limits. CODEX-REPORT.md lists shared wiring. No 1c work started.

## Next three steps after the Orchestrator resumes work
1. Have the Orchestrator run both sealed trial routes against a --build-mode build.
2. Review the pictures and findings, especially both wall frames, wrist controls and the landing. Reproduce and mend any failures.
3. After 1b acceptance and authorization, start 1c with the agreed reader changes, fittings, floors and cellar.

STATUS: paused at the Orchestrator’s request
