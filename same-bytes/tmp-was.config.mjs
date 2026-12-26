import base from "./vitest.config.mjs";
// Throwaway: the same tests over the source as it was at 7ccc7ae47, laid beside (WAS=1).
const swap = { name: "was", enforce: "pre", async resolveId(source, importer, options) {
  if (!process.env.WAS || !importer) return null;
  const r = await this.resolve(source, importer, { ...options, skipSelf: true });
  return r && r.id.includes("/sites/forge/src/") ? { ...r, id: r.id.replace("/sites/forge/src/", "/sites/forge/src-was/") } : null;
} };
export default { ...base, plugins: [swap] };
