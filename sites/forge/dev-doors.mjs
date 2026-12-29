// The dev world's doors: one list from three places, joined as the site is built. Our worlds' addresses come from
// sites.json, the Forge's places from its own tour (so a new stop gets its door by itself), the rest and every word
// from dev-doors.json. Nothing here is signed, and no listing is made up: a door without one leads by its address.
import { encodeNaddr, WORLD_KIND } from "@nswp/core";

const HOME = "https://forge.bitblocks.network";
/** What a sign holds: a name on one line, and what to look at on two. */
const NAME = 40, LINE = 86;

/**
 * `stops`: the tour's catalogue ({ id, name, group, detail }). `pictures`: by door or stop id, { sha256, soft: { sha256 } }.
 * A stop's sign says its own `detail`, or what `lines` says where that is a hint for whoever is there already.
 * Throws on a stop with no hall, two doors with one address, or a door with no name, hall and line.
 */
export function devDoors({ list, sites, stops, pictures = {} }) {
  const wrong = (what) => { throw Error("Dev Worlds: " + what); };
  const halls = new Map(list.halls.map((h) => [h.id, h]));
  const listing = (w) => ({
    naddr: encodeNaddr({ kind: WORLD_KIND, pubkey: sites.publisher, identifier: w.d, relays: sites.relays.slice(0, 2) }),
    url: w.url, entryPoint: "main-entrance",
  });
  const known = { ...sites.worlds, ...sites.elsewhere };
  /** `{ "stop": id }` in the list is that stop's place among the others of its hall. */
  const placed = new Map(list.doors.filter((d) => d.stop).map((d) => [d.stop, null]));
  const own = list.doors.filter((d) => !d.stop).map((d) => {
    if ([d.world, d.url, d.path].filter(Boolean).length !== 1) wrong(d.id + " needs one way to go");
    if (d.world === "main") return { ...d, to: { url: sites.main.url } };
    if (d.world && !known[d.world]) wrong("no world called " + d.world);
    return { ...d, to: d.world ? listing(known[d.world]) : d.path ? { path: d.path } : { url: d.url } };
  });
  for (const id of Object.keys(known)) if (!own.some((d) => d.world === id)) wrong("no door to our world " + id);
  const visits = stops.map((s) => ({
    id: s.id, hall: list.groups[s.group], name: s.name, line: list.lines?.[s.id] ?? s.detail, to: { path: "/?tour=" + s.id },
  }));
  for (const id of Object.keys(list.lines ?? {})) if (!stops.some((s) => s.id === id)) wrong("words for " + id + ", which isn't a stop");
  for (const v of visits) if (placed.has(v.id)) placed.set(v.id, v);
  for (const [id, v] of placed) if (!v) wrong("a place for " + id + ", which isn't a stop");
  // The tour's own come first in their hall, as the tour walks them.
  const listed = [...visits.filter((v) => !placed.has(v.id)), ...list.doors.map((d) => (d.stop ? placed.get(d.stop) : own.find((o) => o.id === d.id)))];
  const doors = [...halls.keys()].flatMap((hall) => listed.filter((d) => d.hall === hall));
  for (const d of [...visits, ...own]) if (!halls.has(d.hall)) wrong(d.id + " has no hall");
  const ids = new Set(), addresses = new Set();
  return {
    halls: list.halls,
    doors: doors.map((d) => {
      if (!/^[a-z][a-z0-9-]{0,31}$/.test(d.id) || ids.has(d.id)) wrong("two doors called " + d.id);
      ids.add(d.id);
      if (!d.name?.trim() || d.name.length > NAME) wrong(d.id + " needs a short name");
      if (!d.line?.trim() || d.line.length > LINE) wrong(d.id + " needs one short line");
      if (d.to.path && !d.to.path.startsWith("/")) wrong(d.id + " has a path that isn't ours");
      if (d.to.url && !d.to.url.startsWith("https://")) wrong(d.id + " has an address that isn't https");
      if (d.test && !d.to.path) wrong(d.id + " starts a test on a page that isn't ours");
      // One map may have two tests.
      const address = new URL(d.to.path ?? d.to.url, HOME).href + (d.test ? " for " + d.test : "");
      if (addresses.has(address)) wrong("two doors to " + address);
      addresses.add(address);
      const picture = pictures[d.picture ?? d.id];
      return {
        id: d.id, hall: d.hall, name: d.name, line: d.line, to: d.to, ...(d.test ? { test: d.test } : {}),
        ...(picture ? { picture: picture.sha256, soft: picture.soft.sha256 } : {}),
      };
    }),
  };
}
