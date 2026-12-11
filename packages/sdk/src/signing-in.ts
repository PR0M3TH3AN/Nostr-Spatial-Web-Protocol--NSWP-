/**
 * Whether the visitor is signing in on this page now: from the press that opened the sign-in address's window, panel
 * or phone page, until they are signed in as an account, that window is shut, or five minutes pass. The page must
 * not reload under it, nor the signer's frame be loaded again: BitLogin's grant would go to a page or frame that is
 * gone (docs/backlog/phone-sign-in-reliable.md). Kept apart from signer.ts so that what asks (fresh.ts) loads
 * nothing of the signer's.
 */
const signingInWho = new Set<object>();

/** Say that `who` (a signer) is signing in, or no longer is. */
export function markSigningIn(who: object, on: boolean): void {
  if (on) signingInWho.add(who);
  else signingInWho.delete(who);
}

/** Whether anyone on this page is signing in now. */
export function signingIn(): boolean {
  return signingInWho.size > 0;
}
