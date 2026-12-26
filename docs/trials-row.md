# A row of browser trials

On the Linux test computer, from a worktree with its dependencies in place, give the names in
[`trials/`](../trials/README.md). The command prints the folder for this run at the start.

```sh
npm run trials -- world-frame-guard solid-benches trials/world-play.mjs
npm run trials -- --at HEAD --against origin/main --jobs 2 forge-hud menu-cost
npm run trials -- --vulkan forge-strokes forge-hud test:forge
npm run trials -- --changed
```

The row takes the [machine lock](../scripts/heavy.sh) once, including the builds and reruns. It starts
up to three trials together. Once all have finished it runs the [listed trials](../scripts/trials-plan.mjs)
one at a time, then deals with failures, still one at a time. Duplicate names count once. A row never
changes what `npm run gate` requires.

`test:forge` (also `sites/forge/test`) runs the Forge's entire Vitest folder as one
isolated job with one worker. The Forge's browser trials are separate jobs. The row
reserves the graphics card for any trial using `GRAPHICS`, Vulkan or explicit hardware
rendering switches. `--vulkan` forwards that flag to trials that name it. A trial that
can choose Vulkan stays out of the pool even on its default settings.

## Reading the result

Each trial has a row in the final table. The attempts are the first run, the retry, and two on the comparison
build, as far as needed. Numbers in that column are exit codes. The row keeps each attempt's combined
output in `output.log` and pictures in `pictures/`, under
`.shots/rows/<short-commit>-row-…/<trial>/<attempt>/`. The prefix is the first 12 characters
of the selected commit (HEAD for a working copy). Beside the build logs, `report.json` gives
the revisions, local edits, limits, reason to run alone, output paths and failure details.

The summary and JSON separate time waiting for CPU and temperature checks (`waitMs`),
preparing and building both snapshots (`buildMs`) and testing, including retries (`testMs`).
These are wall times. Two tests running together count once. If one slot waits while another
tests, the row counts that time as testing. The JSON also records remaining setup and scheduling
time (`otherMs`). The four amounts add up to `ms`. Timing starts inside the machine lock,
so the wait for the lock itself is excluded.

| Result | What happened |
|---|---|
| green | The trial exited 0. |
| unsteady | It passed when tried again on its own. |
| old | The same checks failed with the same words on both tries here and both tries there. |
| same check, other figure | All four runs failed the same checks. The words match and at least one figure differs. |
| new | The same failure twice here, two passes there. |
| unclear | The runs disagree, a check could not be compared, a build or input was missing, or a run could not finish. |

The table prints each changing figure in attempt order, for example `16.5 / 17 / 11 / 11`.
The JSON keeps the sequences in `figures` and each attempt's evidence beside it.
A new failure, an unclear result or a changed figure makes the command exit 1. An interrupted row or failed setup also fails.
The lock's own waiting limit gives exit 75. Read an unsteady result before relying on the check.
An old failure still needs attention.

The comparison uses the trial from each revision. Exit 1 can carry named failure lines, a list after
`FAILED`, a JSON table of checks with `failed` values, or an assertion difference. Only an exact match counts as old. The separate
figure comparison preserves words, units, field names and named JSON checks. A change of
wording or mixed results on the comparison build stays unclear. A count alone, an exception without an assertion,
a signal, a persistent timeout or an inconclusive measurement cannot establish an old failure. Exit 3
stays unclear even if the next try passes. A log over 16 MiB stays on disk but isn't compared.

## What runs

- Without `--at`, the row uses HEAD with tracked edits and new source and asset files under the project
  directories. Use `--at HEAD` for committed files alone. `--against` defaults to the local `origin/main`.
  Both revisions are resolved once. There is no fetch.
- Each revision gets its own temporary source tree from `git archive`, a copy of the installed
  `node_modules` with the workspace links preserved, the browser seal check, and `npm run build`.
  The lockfile must match this checkout's. The row installs nothing. The Forge, Godot export,
  Quest hands and echo pages each have an extra build when needed. A build is made at most once
  per revision in the row. The comparison waits until a trial stays red. Temporary trees are removed
  at the end.
- `--changed` compares the two trees and includes local edits when applicable. It follows trial imports,
  helpers and bundled pages, and looks for the sites they serve. A change anywhere in a site's source
  counts for its built pages. Dynamic site choices may include several worlds. Shared kit and build
  changes or unknown readers select the whole local set. Changes under `sites/forge/` include
  `test:forge`. Documentation and other unit tests alone select none. Names on the command line are added to that choice.
- `--site grove` chooses the page for `perf` and `draw-budget`. Otherwise the row uses the one changed
  world when it recognises exactly one, or the Gallery. Use `--jobs 1` to measure the same row in series.
  `--timeout 1500` gives each attempt 1,500 seconds by default. A trial's own earlier limit still stands.

## Waiting for quiet

The row reads the aggregate CPU counters in Linux `/proc/stat`. Only idle ticks count as idle.
A build or pool slot checks the number of busy processors over one second against `--load`
(default is the available processor count). A solo start uses a fresh idle sample instead.

| Start | Required quiet |
|---|---|
| Isolated trials, every retry and comparison, and a row with `--jobs 1` | At least 85% idle over five seconds |
| Time, frames, sound, ground and river measurements, and the Forge test folder | At least 95% idle over twenty seconds and 85% over the final five seconds |

This includes the payment window, typing in VR and the first click. Voice, talk and
speak-in-a-room also get the longer window as a precaution. Every start waits if a
readable temperature is above `--temp 85` (°C). A noisy trial waits up to ten minutes
and then stays **unclear** without launching. Its table detail gives the measured
percentages. Each attempt's `admission` records the wait and sample, including temperature
when available. Work already running continues.

Python 3.8+ and Linux procfs let a small supervisor reap each trial's own descendants,
including detached browsers, on exit, interruption or timeout.

## Prerequisites

Use the [usual local services](../trials/README.md) for trials that depend on them, including the
stand-in relay and sandbox. Supply `NODE_EXTRA_CA_CERTS` for local HTTPS where needed. The row
doesn't start or stop shared services. A page served by one of those services reflects what that service
has built. A comparison of such a trial alone cannot prove which build of that external page was served.
The live site and TURN probes, the relay service and helper modules stay out of the row.

Give external paths as absolute paths. Trials using the world template or art can use `TEMPLATE`,
`TEMPLATE_DIST` or `BITPORTAL_ART`. The sessions stack uses `SESSIONS_BITLOGIN` and `SESSIONS_AGENTS`.
Give `LISTING` to `buy-screen-run` since pictures and files from one trial aren't passed to another.
`forge-newer-worlds` needs `OLD` and `NEW`, and `cathedral-choir-levels` needs `BEFORE`. For music
trials that take a folder, use `TRIAL_WORK` for a performance and `TRIAL_MUSIC` for the source
files used by `music-make` and `music-served`. For a single trial's other flags use `npm run trial`.

## Adding a trial

Use the sealed browser helpers, `SHOTS` for pictures, a fresh temporary directory and a listener
on port zero. Print failed check names and details and exit 1 on a failed check. Use a different
nonzero code when the run couldn't judge it. Add any trial that times work or needs the graphics
card or a service to itself to the reasoned list in `scripts/trials-plan.mjs`. The focused test
checks for measurement calls in trials, helpers and bundled pages.

```sh
npx vitest run packages/core/test/trials-row.test.ts --maxWorkers=1
```
