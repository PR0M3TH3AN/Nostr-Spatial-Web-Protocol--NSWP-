// Optional per-work choir engine. Absent => the legacy descriptor object unchanged.
// Paths resolve under engineBase, never an external URL or directory traversal.
export function selectChimeraEngine(render, engines) {
  const e = render?.choir?.engine;
  if (e === undefined) return engines.chimera;
  if (!e || typeof e !== 'object' || Array.isArray(e) || Object.keys(e).some(k => !['wasm', 'sha256', 'version'].includes(k))) throw new Error('invalid choir.engine descriptor');
  if (typeof e.wasm !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.wasm$/.test(e.wasm) || e.wasm.split('/').some(p => !p || p === '.' || p === '..')) throw new Error('invalid choir.engine.wasm path');
  if (typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256)) throw new Error('invalid choir.engine.sha256');
  if (typeof e.version !== 'string' || !e.version.length) throw new Error('invalid choir.engine.version');
  return e;
}
