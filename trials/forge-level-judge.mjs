// What trials/forge-every-level.mjs calls "yes" and "no", from what the running engine said. By itself, so that it is tested without a
// browser (sites/forge/test/level-judge.test.ts).
import { castsShadows, resolveSky } from "../sites/forge/src/solar.ts";

const yes = (why = "") => ["yes", why], none = (why) => ["none", why], no = (why) => ["NO", why], part = (why) => ["PART", why], unbuilt = (why) => ["unbuilt", why];
/** Whether a verdict stops a release. */
export const stops = ([say]) => say === "NO" || say === "PART" || say === "?";
/**
 * The guard quarters' look: the light of every lamp and of the sky, worked out ahead of the walls and lamps as they stood (docs/forge-standard.md).
 * A level with a room that a lamp or a window lights has it for each of its rooms, and it was made of what stands there now. The live
 * light that stands in for it is a "no". `row.drawing` names the level as it stands, `place.from` the one its light was made of (placeSource).
 */
export function finishedLight({ arrival: { homes, lamps, place }, drawing }) {
  const lit = homes.filter((h) => lamps || h.open);
  if (!lit.length) return none(homes.length ? "no lamps or windows" : "no rooms");
  if (!place?.ready) return no(place?.why ? "live light only: " + place.why : "live light only");
  if (place.why) return no(place.why);
  if (!place.from || !drawing) return ["?", "nothing says which walls it was made of"];
  if (place.from !== drawing) return no("made of other walls or lamps than it has now");
  const without = lit.filter((h) => !h.floors.every((at) => place.rooms.some(([min, max]) => at.every((v, i) => v >= min[i] && v <= max[i])))).length;
  return !without ? yes() : (without === lit.length ? no : part)(without + " of " + lit.length + " rooms without it");
}
/** What the next update brings, named openly: by the row, everywhere or for one level. The word is added to a "no" and takes nothing from it; it stays red, and a "yes" never gets it. */
const later = { "finished light": true, "soft clouds": true, "clouds shade the land": true, "walls from arm's length": true, "lamp shadows on the ground": true, "sky": ["orchard"], "sun shadows": ["orchard"] };
export const named = (id, tech) => Object.fromEntries(Object.entries(tech).map(([row, [say, why]]) => [row, stops([say]) && (later[row] === true || later[row]?.includes(id)) ? [say, "still to come" + (why ? ": " + why : "")] : [say, why]]));
/** The old spruce, by the name the engine has for it. It keeps its drawing in every world, as the old palms do; the new conifers and palms stand beside them as kinds of their own. */
const stays = new Set(["pine"]);
/** Whether oaks, ferns and grass are the new ones. */
export function newPlants({ lowPoly, chosen, kept = 0, other, old }) {
  const olds = Object.entries(old).filter(([kind]) => !stays.has(kind)).map(([kind, n]) => n + " " + kind).join(", ");
  if (lowPoly) return none("chosen low");
  if (olds) return (chosen ? part : no)(olds);
  return chosen ? yes(kept ? kept + " oaks keep the look their maker chose" : "") : none(kept ? "its maker chose painted oaks" : other || Object.keys(old).length ? "spruces, palms and such, which stay as they are" : "no plants");
}
/** Every piece of tech, from everywhere one stood. NO and PART are red. "none": the level has none of it, or its maker chose so. "unbuilt": no level has it, for the engine hasn't. */
export function judge(row) {
  const all = [row.arrival, row.room, row.outside, row.water].filter(Boolean), a = row.arrival, some = (is) => all.some(is), s = a.studio;
  const of = (kind, what) => all.reduce((n, x) => n + (x.kinds[kind]?.[what] ?? 0), 0), there = (kind) => of(kind, "programs") > 0, share = (kind, what, why) => !there(kind) ? none("none here") : of(kind, what) === of(kind, "programs") ? yes() : of(kind, what) ? part(why) : no(why);
  const sky = s.atmosphere ? resolveSky(s, s.climate) : undefined, w = row.water?.water;
  const finished = some((x) => x.light.finished), probes = some((x) => x.light.probes > 0), room = some((x) => x.light.bounce), fine = some((x) => x.fine.state === "drawn"), walls = a.blocks > 0;
  const shore = row.shore && !row.shore.wet ? none("water only under the ground") : ["?", "no shore found"];
  const quiet = a.sun.light === "bare" ? "its maker chose bare light" : a.sun.light === "soft" && !castsShadows(s) ? "its maker chose soft light" : sky && sky.sunPower <= 0 ? "no sun at this hour" : sky?.deep && sky.shade <= .2 ? "overcast" : "";
  return {
    // The guard quarters' look: the light of every lamp and the sky worked out ahead. The live light of the rows below is not yet that.
    "finished light": finishedLight(row),
    "bounced light": finished ? yes("finished ahead") : probes ? yes(room ? "outside and in rooms" : "") : room ? part("only in the room one stands in") : no("off"),
    "sun shadows": some((x) => x.sun.drawn) ? yes() : quiet ? none(quiet) : no(!s.atmosphere ? "flat sky" : a.sun.wanted ? "off on this device" : "never asked for"),
    "models' sun shadows": !of("things", "solid") ? none("no models") : !some((x) => x.sun.drawn) ? quiet ? none(quiet) : no("no sun shadows") : of("things", "cast") === of("things", "solid") ? yes() : (of("things", "cast") ? part : no)("only the soft dark spot under them"),
    "lamp shadows": !a.lamps ? none("no lamps") : finished ? yes("finished ahead") : all.every((x) => x.light.room) ? yes() : some((x) => x.light.room) ? part("not everywhere one stood") : no("lamps shine through"),
    // The ground reads no lamp's shadow picture in any world yet: a lamp shines on it through whatever stands between.
    "lamp shadows on the ground": !a.lamps ? none("no lamps") : !there("ground") ? none("no ground") : share("ground", "lampShadow", "lamps shine through"),
    "fine walls": !walls ? none("no walls") : fine ? yes() : no(a.fine.there ? "sheets " + a.fine.state : "not made at this address"),
    // Half-millimeter grain, joints one can look into and relief in the lamps' light (surface-close.ts), on top of the fine layer.
    "walls from arm's length": !walls ? none("no walls") : fine && some((x) => x.fine.close) ? yes() : no("grain and joints never asked for"),
    "fine models": !there("models") ? none("no models") : fine && some((x) => x.fine.thingPrograms) ? yes() : no(!a.fine.there ? "not made at this address" : a.fine.things ? "sheets " + a.fine.state : "off on this device"),
    "fine ground": !there("ground") ? none("no ground") : of("ground", "fine") ? yes() : unbuilt(""),
    // Gloves and sleeves on what one holds. This row asks the engine once there is something to ask.
    "own hands": unbuilt("not started"),
    "fine people": !there("people") ? none("nobody") : of("people", "fine") ? yes() : unbuilt(""),
    "models in room light": !there("models") || !a.rooms ? none(there("models") ? "no rooms" : "no models") : share("models", "bounce", "lit as if outdoors"),
    "people in room light": !there("people") || !a.rooms ? none(there("people") ? "no rooms" : "nobody") : share("people", "bounce", "lit as if outdoors"),
    "new plants": newPlants(a.plants),
    "water mirror": !a.water.has ? none("no water") : !w ? shore : w.plane?.share > 0 && w.plane.frames > 0 ? yes() : no(w.shows === null ? "not in this build" : "nothing mirrored"),
    "ripples": !a.water.has ? none("no water") : !w ? shore : w.ripples?.active ? yes() : no(w.ripples?.failed ? "refused by the graphics chip" : w.ripples ? "still when touched" : "not in this build"),
    "sky": a.sky.space ? none("space") : a.sky.air ? yes() : no("one flat color"),
    "soft clouds": a.sky.space || a.sky.air && !a.sky.cover ? none("clear") : a.sky.soft ? yes() : no(a.sky.air ? "flat clouds" : "flat sky"),
    "clouds shade the land": a.sky.space || a.sky.air && !a.sky.cover ? none("clear") : a.sky.shade ? yes() : no(""),
  };
}
