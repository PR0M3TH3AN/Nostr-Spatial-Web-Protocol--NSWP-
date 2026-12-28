/**
 * The names a world's description may use for what is announced of it, and a name that is nearly one of them.
 *
 * `buildWorldEvent` writes what it knows and passes over the rest: a `world.json` also holds what is only the site's
 * own (its music, its sky). So a name written slightly wrong is passed over too, and some of those matter to whoever
 * reads the announcement: `acces` for `access` announces a paid world as free, `by_invitation` for `byInvitation` one
 * by invitation as open, `discovry` one meant for doors only as found everywhere.
 */
import type { WorldInput } from "./world.js";

/** Every name `buildWorldEvent` reads: the type holds this list complete. */
const FIELDS: Record<keyof WorldInput, true> = {
  d: true, title: true, url: true, summary: true, description: true, image: true, previews: true, logo: true, logoModel: true,
  media: true, modes: true, capabilities: true, comfort: true, inputs: true, perf: true, topics: true, languages: true,
  contentWarning: true, audience: true, category: true, items: true, items_only: true, items_refused: true, stock: true,
  status: true, manifest: true, coCreators: true, access: true, byInvitation: true, discovery: true, createdAt: true,
};

/** A name without its capitals, dashes and underscores: `by-invitation`, `by_invitation` and `byInvitation` are one. */
const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether two words differ by one letter: one more, one fewer, one other, or two that changed places. */
function oneLetterOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/**
 * What is wrong with the names in a world's description, or null where nothing is: a name that is nearly one an
 * announcement is written from, so that what it says would be left out without a word. Any other name is the site's
 * own and is passed over, and so is one that stands beside the name it looks like. For `nswp sign-world` to refuse.
 */
export function worldFieldIssue(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const known = Object.keys(FIELDS);
  for (const name of Object.keys(input)) {
    if (Object.hasOwn(FIELDS, name)) continue;
    const said = plain(name);
    const meant = known.find((k) => plain(k) === said) ?? (said.length > 3 ? known.find((k) => k.length > 3 && oneLetterOff(said, plain(k))) : undefined);
    if (meant && !Object.hasOwn(input, meant)) return `"${name}" isn't a name an announcement is written from, and "${meant}" is. As it stands, what it says would be left out.`;
  }
  return null;
}
