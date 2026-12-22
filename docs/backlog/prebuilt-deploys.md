# Every deploy is prebuilt: Vercel is sent only what we built

- **Asked:** 2026-12-15. All 51 Vercel projects were paused at the team's spend cap. That cycle's usage was $40.04, and
  $33.98 of it was Build CPU Minutes (9.8K min). That works out to about 416 minutes for each world project, 568 for
  bitportal, 416 for nswp-foundry, and so on. The orchestrator asked for build minutes cut to near zero. The owner made
  it a rule: "lets make that a blanket rule. We should always build the sites ourselves. And send vercel only the
  publish version." He keeps a hard cap ($35, paused when it is reached); next month should fit inside the plan's $20.
- **Who:** the NSWP builder (NSWP's deploy scripts, this page, the template's hosting notes). BitPortal for its own
  `scripts/deploy.mjs`, by the change below.
- **State:** built 2026-12-15 (NSWP 1688, for review).

## The rule

- **Every deploy we make to Vercel is prebuilt:**
  1. The site is built on our machine (`npm run build`, as now).
  2. Its built folder is laid out as Vercel's Build Output, also on our machine (`vercel build`, offline).
  3. Only that is uploaded (`vercel deploy --prebuilt`).
  4. Vercel runs no build.
- This covers BitBlocks' sites: the worlds, the Starter Home, The Foundry, BitPortal, the Airlock, and any new one. The
  owner's own sites are not covered.
- **The content rules stay the build's own.** `vercel build` turns the folder's `vercel.json` into the output's routes,
  using the same builder (`@vercel/static`) that Vercel ran for us. Before anything is uploaded, NSWP's
  `scripts/prebuilt.mjs` checks that every header set (by exact value) and every redirect in that `vercel.json` is in
  those routes, and it refuses a key it doesn't know.
- **A new world deploys prebuilt from day one.** The template's README ("Hosting notes") and the kit's
  `doors-and-announcing` skill give the human's commands.

## When the command never comes back (2026-12-22)

`vercel deploy` sometimes hangs although its deployment is live: on 2026-12-22 for four minutes on Arcade, with a whole
release waiting behind it. `deployPrebuilt` now gives the command 100 seconds and stops it. It then asks Vercel for the
project's newest deployment, up to six times, and goes on only if that is this very one (each deploy carries a random
mark of its own, `--meta nswpDeploy=…`), READY, and in production PROMOTED. Anything else fails, and says why. An upload
that truly needs more than 100 seconds fails too: `DEPLOY_WAITS.command` is that limit. Tried against a stand-in
command, not yet against a real hang.

## Why a plain deploy cost so much

A plain `vercel deploy <dist>` still starts a build on Vercel, and that build only copies the folder. Vercel bills it a
minimum: the Grove's live deploy took 3 s and was billed 1 minute on 4 vCPU, which is **4 CPU minutes per deploy**, for
every deploy of every site, previews included. A prebuilt deploy of the same Grove recorded `prebuilt: true`, a build
step of 0 ms, and no billable or CPU minutes (`vercel inspect`: "unavailable"):

| | build | billable | CPU minutes |
|---|---|---|---|
| Grove, plain (dpl_7wwrsNmC9W9jezRdMMWdVThexFiK, production) | 3 s | 1 min | 4 |
| Grove, prebuilt (dpl_63K2EBkMFmU5QioCqyVg1GF4kXP7, preview) | 2 s, `Builds: . [0ms]` | none recorded | none recorded |

Watch the next cycle's usage page to confirm the build line goes to about zero. A deploy still counts against the daily
deployment limit, and uploads still use bandwidth; only the build minutes go.

## How the headers were shown unchanged (2026-12-15)

- **One preview, and no project setting changed.** Previews are behind Vercel Authentication. `vercel curl` would create
  a protection-bypass secret on the project: its source sends `PATCH /v1/projects/{id}/protection-bypass`. That is a
  protection setting, so it was not used.
- **What was compared:**
  1. For each world, Vercel's sha1 of the `vercel.json` in its live production deploy equals the build's, byte for byte.
  2. For each world, the live response headers on real paths were compared with the headers that the prebuilt output's
     routes give those paths. The paths: the page, `app.js`, `item-box.html`, `.well-known/nswp.json`, a preview image,
     the Grove's `.glb`, `.js` and `.ogg` items, and a 404. The headers: every one the rules name, CSP included.
  3. Result: all the same for the eight worlds. The old `*.vercel.app` redirects give the same 307 and Location.
- **Not covered yet:**
  - The Airlock's live deploy is older than the build, so it was not compared.
  - The Foundry and the Starter Home pass the check at build time.
  - The preview's served headers were not read. That needs the bypass secret, or a browser signed in to Vercel: the
    owner's call. After the next release, `npm run kits` and a `curl -sI` of each site show the live headers again.

## BitPortal's own deploy script

`release:all` already deploys BitPortal's `dist/` prebuilt, through NSWP's `scripts/prebuilt.mjs`. BitPortal's own
`scripts/deploy.mjs` (BitPortal deployed alone) still runs a plain `vercel deploy`, and it changes the same way:
- copy NSWP's `scripts/prebuilt.mjs` into BitPortal's `scripts/`, unchanged;
- replace its `execFileSync("vercel", ["deploy", dist, "--prod", "--yes"], …)` with
  `prebuild(dist, { orgId: project.orgId, projectId: project.projectId })`, then `deployPrebuilt(stage)`;
- remove the stage folder afterwards.

BitPortal's `vercel.json` also has `cleanUrls` and `trailingSlash`. The check knows both, and `vercel build` turns them
into the same routes Vercel made.
