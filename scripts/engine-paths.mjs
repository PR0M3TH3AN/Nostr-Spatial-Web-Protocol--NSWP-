// What the engine script may say of where its parts came from (scripts/build-engine.mjs). esbuild writes each module's
// path as a comment, from the folder it was run in: `// node_modules/@noble/hashes/_u64.js`, `// packages/sdk/src/
// engine.ts`. Built in a checkout whose node_modules was a link into another checkout, those comments became machine
// paths (`// ../../../../home/user/…/.claude/worktrees/…/node_modules/…`): seventy lines that a release's check would
// have stopped on, or that would have shipped on every site and in the Godot add-on (2026-12-04, PR 1058).

/** A module-path comment esbuild writes: a line that is only `// <a path to a script or a JSON file>`. */
const PATH_COMMENT = /^\s*\/\/ (\S+\.(?:m?[jt]sx?|cjs|json))\s*$/;

/** Signs of a path that is not the repository's own: above its root, a home or temporary folder, a drive, a worktree. */
const OUTSIDE = [/^\.\.\//, /^\//, /\/home\//, /\/Users\//, /\/tmp\//, /^[A-Za-z]:[\\/]/, /\.claude\/worktrees/];

/** The module-path comments in a built script that name somewhere outside the repository, with their line numbers. */
export function outsidePaths(text) {
  const found = [];
  text.split("\n").forEach((line, i) => {
    const m = PATH_COMMENT.exec(line);
    if (m && OUTSIDE.some((sign) => sign.test(m[1]))) found.push({ line: i + 1, path: m[1] });
  });
  return found;
}
