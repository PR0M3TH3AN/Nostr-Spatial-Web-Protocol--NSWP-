/**
 * BitLogin's address for this page (BitLogin's docs/one-site-login.md; docs/backlog/guest-accounts.md and
 * zero-friction-between-worlds.md): a page under bitportal.network, a world at `<world>.bitportal.network` or the
 * shell itself, takes BitLogin at its second address, `login.bitportal.network`, the same build as bitlogin.network.
 * There BitLogin's frame is on the page's own site, so a browser keeps no storage of its apart, and nobody is asked
 * for a press to be signed in. Every other page keeps bitlogin.network. Only BitLogin's own address is changed: any
 * other signer a page names is its own word, and stands.
 */
export const BITLOGIN = "https://bitlogin.network";
/** BitLogin's second address, for pages under bitportal.network. */
export const BITLOGIN_ON_BITPORTAL = "https://login.bitportal.network";

/** Whether a page's host name is bitportal.network, or a name under it. */
export function underBitPortal(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return h === "bitportal.network" || h.endsWith(".bitportal.network");
}

/**
 * The signer address to use on a page at `host`: `base` itself, unless it is BitLogin's (bitlogin.network) and the
 * page is under bitportal.network, where it is the same place at login.bitportal.network (its path, query and
 * fragment kept). `host` is the page's own (`location.hostname`) where none is given; with neither, `base`.
 */
export function signerForPage(base: string, host?: string): string {
  const at = host ?? pageHost();
  if (!at || !underBitPortal(at)) return base;
  try {
    const u = new URL(base);
    if (u.origin !== BITLOGIN) return base;
    return BITLOGIN_ON_BITPORTAL + u.pathname + u.search + u.hash;
  } catch {
    return base;
  }
}

function pageHost(): string {
  try {
    return (globalThis as { location?: { hostname?: string } }).location?.hostname ?? "";
  } catch {
    return "";
  }
}
