# Errors say what happened, whether money moved, and what to do

- **Asked:** 2026-12-17, by the owner, after his Buy Plus on relay.bitblocks.network showed only "Checkout couldn't
  finish. Please try again.": "also all the errors like this need more context so users can get a better idea of
  what the issue is".
- **Who:** every site and the kit. First: BitUnlock's checkout panel, BitRelay's account page, BitLogin's windows
  and panel. The kit's own messages when sessions resume.
- **State (2026-12-17):** sent to BitUnlock, BitRelay and BitLogin.

## The rule

Every error a person sees says, in plain words:
1. **What failed and where** ("BitLogin didn't sign the request for BitUnlock", not "couldn't finish").
2. **Whether anything was charged or changed** ("Nothing was charged", or "You paid; your plan is being checked").
3. **The one thing to do next**, as a button where possible (Open BitLogin, Sign in again, Pay another way, Check
   again), never a bare "Try again" when trying again cannot help.
4. **A "Details" line, folded by default:** the error's name, the step, the time, and an order id if there is one,
   with Copy, so a report to the seller or to us can say exactly what happened.

No generic catch-all text where the cause is known. Where a cause is hidden on purpose (BitLogin does not tell a
site why it refused, so a site cannot probe the account), the site says what it can ("BitLogin didn't allow it")
and BitLogin itself shows the person the real reason (locked, not allowed for this site, over a limit, signed out)
in its own window or panel, where only they see it.
