// The browser's own storage, made up. `room`: the characters it takes before it refuses.
export function memory(raw = new Map<string, string>(), room = Infinity) {
  const store = {
    getItem: (key: string) => raw.get(key) ?? null,
    setItem: (key: string, value: string) => {
      const used = [...raw].reduce((n, [k, v]) => n + (k === key ? 0 : k.length + v.length), 0);
      if (used + key.length + value.length > room) throw new DOMException("full", "QuotaExceededError");
      raw.set(key, value);
    },
    removeItem: (key: string) => { raw.delete(key); },
    key: (i: number) => [...raw.keys()][i] ?? null,
    get length() { return raw.size; },
  };
  return { raw, store };
}
