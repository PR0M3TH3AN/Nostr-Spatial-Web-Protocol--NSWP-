# BitUnlock's live service catches up with its code

- **Found:** 2026-12-04, by BitUnlock, when the orchestrator asked what deploying "a seller sees who bought"
  (`opened-up-for-visitors`) would do in production. Its deploy guard (`scripts/check-deploy-migrations.mjs`, one
  read of production's migration list) says production is missing 18 migrations, `0048_term_renewal` to `0065`.
- **Asked of the owner the same day:** "BitUnlock's live service is 18 database changes behind its code. Nothing new
  of BitUnlock's can go live, 'a seller sees who bought' included, until that is caught up. Plan that release?"
  His answer: "Yes, plan it".
- **Who:** BitUnlock (the plan, then the release); the orchestrator (brings the plan to the owner); the owner (every
  step that applies or deploys, staging included).
- **State:** done, 2026-12-04, on the owner's word: production is at migration 0065, its Worker and site deployed, with the way back kept (BitUnlock's notes).
- **The export taken before the changes** (`~/Backups/bitunlock/pre-0048-2026-12-04.sql`, on the owner's laptop):
  asked "keep it, or delete it?" with the recommendation "Keep it for a week, then delete it once your payment and a
  few days of real use have gone through cleanly", he said, 2026-12-04: "Yes to all". The orchestrator asks him
  again on 2026-12-11; it is deleted only on his word then.

## What is known

- Production's database stopped at migration 47. Main expects 65: 0048 to 0059 from work merged over the autumn
  (term renewal, payees and listing shares, order share legs, platform listings, place shares, account fee rates,
  the cancelled list) and 0060 to 0065 for ecash, which is switched off and only adds tables and columns.
- `npm run deploy` refuses to run while any migration is pending, with no override, so nothing has gone out
  half-done.
- Production has two migrations recorded that main's list lacks (`0012_cashu_payments`,
  `0013_cashu_tenant_capability`), from an older branch. To be understood from production's actual schema before
  anything is applied.
- Main from BitUnlock PR 68 to PR 70 would have broken every unlock on a database without 0061. Never deployed;
  fixed in PR 71 (main 7887310), with a test that runs every ecash path on a database migrated only to 0059. Deploy
  from 7887310 or later.

## What the plan has to say

For the owner, plainly: what changes on the live service feature by feature, and which switch holds each; the two
unexplained migrations; the procedure in BitUnlock's `docs/OPERATIONS.md` step by step (the staging rehearsal,
export, bookmark, apply, integrity check, deploy), with the way back and how long the service is affected at each;
what has run on staging and what only on the test database; a proposed day's order.

## It must not

Be done as a rider on a small change. Apply or deploy anything, on staging or production, before the owner has read
the plan and said go.
