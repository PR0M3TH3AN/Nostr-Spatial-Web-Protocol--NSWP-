// What scripts/build-sites.mjs was asked to build: the names given to it, checked against the ones it knows. A name it
// doesn't build is an error that says what it does build. It used to build nothing and end well: `build-sites.mjs forge`
// cost the desktop a run (2026-12-22), and `npm run build -- --before-pictures` took the flag for a name and built none.

/** Sites with a build of their own, by the names they are asked for here. */
export const BUILT_ELSEWHERE = {
  forge: "node sites/forge/build.mjs (after node scripts/build-sites.mjs grove)",
  godot: "npm run build:godot",
  foundry: "npm run build:godot",
  starter: "npm run build in the world template's own folder",
  "template-demo": "npm run build in the world template's own folder",
};
const FLAGS = ["--before-pictures"];

/** Which of `known` to build for these arguments: all of them where no name is given. Throws on a word it doesn't know. */
export function sitesAsked(args, known) {
  const names = args.filter((a) => !a.startsWith("-"));
  const strange = args.filter((a) => (a.startsWith("-") ? !FLAGS.includes(a) : !known.includes(a)));
  if (strange.length) {
    const said = strange.map((a) => (Object.hasOwn(BUILT_ELSEWHERE, a) ? `"${a}" has a build of its own: ${BUILT_ELSEWHERE[a]}.` : `"${a}" is nothing this builds.`));
    throw new Error(`Nothing was built. ${said.join(" ")} It builds ${known.join(", ")}; with no name, all of them.`);
  }
  return names.length ? known.filter((n) => names.includes(n)) : [...known];
}
