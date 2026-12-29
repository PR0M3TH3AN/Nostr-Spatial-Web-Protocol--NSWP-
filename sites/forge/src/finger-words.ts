/** What only a mouse or a keyboard can do. "need space" is no key, so the capital counts. */
const KEYS = /\b(Esc|Escape|Shift|Space|Ctrl|Alt|F2|WASD|[Ww]heel|[Ss]croll|[Rr]ight drag)\b|\[ \]/;

/** The same hint for a phone: without the parts that need a mouse or keys, and with a tap for a click. */
export function fingerWords(hint: string): string {
  const kept = hint.split(" · ").map((part) => part.split(/(?<=\.) /).filter((s) => !KEYS.test(s)).join(" ")).filter(Boolean).join(" · ");
  return (kept || hint).replace(/\bClick\b/g, "Tap").replace(/\bclick\b/g, "tap");
}
