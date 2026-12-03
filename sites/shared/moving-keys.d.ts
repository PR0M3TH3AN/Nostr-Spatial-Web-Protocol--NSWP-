/** `next` and `former` from sites.json: each a public key in hex, at most once, never `publisher` itself. */
export function movingKeys(sites: { publisher: string; next?: string; former?: string }): string[];
/** A manifest's `publishers` for one world: `publisher` first, then the keys it is moving between. */
export function manifestPublishers(sites: { publisher: string; next?: string; former?: string }, d: string): Record<string, { worlds: string[] }>;
