/**
 * Canonical JSON for the Forge's recipes (RFC 8785, JSON Canonicalization Scheme), for the values a recipe may hold:
 * objects, arrays, strings, booleans, null and safe integers. Anything else (a fraction, -0, NaN, a number past 2^53,
 * undefined, a function) is refused, never rounded: a recipe's authoritative numbers are whole millimetres.
 *
 * Over this domain JCS is simple: object keys sorted by their UTF-16 code units (JavaScript's own string order), no
 * whitespace, strings as JSON.stringify writes them (which is JCS's escaping), integers in plain decimal.
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */

export type Canon = null | boolean | number | string | Canon[] | { [key: string]: Canon };

const refused = Symbol("refused");
const surrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
// The same text as `named`, without building a path for every value. A
// whole recipe is hashed on each edit, so this runs on every stroke.
function quick(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean": return value ? "true" : "false";
    case "number":
      if (!Number.isSafeInteger(value) || Object.is(value, -0)) throw refused;
      return String(value);
    case "string":
      if (surrogate.test(value)) throw refused;
      return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    let out = "[";
    for (let i = 0; i < value.length; i++) out += (i ? "," : "") + quick(value[i]);
    return out + "]";
  }
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).sort();
    let out = "{";
    for (let i = 0; i < keys.length; i++) {
      const v = o[keys[i]!];
      if (v === undefined) throw refused;
      out += (i ? "," : "") + JSON.stringify(keys[i]) + ":" + quick(v);
    }
    return out + "}";
  }
  throw refused;
}

/** The canonical text of `value`; throws on anything a recipe may not hold. */
export function canonical(value: unknown, path = "$"): string {
  try {
    return quick(value);
  } catch (e) {
    if (e !== refused) throw e;
    // Walk again, naming the first value that can't be in a recipe.
    return named(value, path);
  }
}
function named(value: unknown, path: string): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`${path}: ${value} is not a safe integer (a recipe holds whole numbers only)`);
    if (Object.is(value, -0)) throw new Error(`${path}: -0 is not allowed`);
    return String(value);
  }
  if (typeof value === "string") {
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)) throw new Error(`${path}: a string with a lone surrogate`);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v, i) => named(v, `${path}[${i}]`)).join(",")}]`;
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).sort();
    for (const k of keys) if (o[k] === undefined) throw new Error(`${path}.${k}: undefined (write the default instead)`);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${named(o[k], `${path}.${k}`)}`).join(",")}}`;
  }
  throw new Error(`${path}: a ${typeof value} cannot be in a recipe`);
}

/** Lowercase hex SHA-256 of `bytes`, by Web Crypto (in a page, a worker, or Node 22). */
export async function sha256Hex(bytes: Uint8Array | string): Promise<string> {
  const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  const digest = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
