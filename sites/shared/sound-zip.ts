/** Recordings as one file to keep: a zip, nothing in it packed smaller, so that any program opens it. */

/** Sound as a WAV file: one channel, 16 bits. */
export function wavFile(sound: Int16Array, rate: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + sound.length * 2);
  const v = new DataView(out.buffer);
  const word = (at: number, text: string) => { for (let i = 0; i < text.length; i++) out[at + i] = text.charCodeAt(i); };
  word(0, "RIFF");
  v.setUint32(4, out.length - 8, true);
  word(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // plain samples
  v.setUint16(22, 1, true); // one channel
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  word(36, "data");
  v.setUint32(40, sound.length * 2, true);
  for (let i = 0; i < sound.length; i++) v.setInt16(44 + i * 2, sound[i]!, true);
  return out;
}

function crc(bytes: Uint8Array): number {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

/** A zip of these files. Names in plain letters only. */
export function zipFile(files: readonly { name: string; bytes: Uint8Array<ArrayBuffer> }[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;
  for (const { name, bytes } of files) {
    const letters = new TextEncoder().encode(name);
    const sum = crc(bytes);
    /** What a file's own head and its line in the list at the end both say. */
    const head = (length: number, sign: number, from: number) => {
      const h = new Uint8Array(length + letters.length);
      const v = new DataView(h.buffer);
      v.setUint32(0, sign, true);
      v.setUint16(4, 20, true); // a zip of version 2.0
      v.setUint16(from, 20, true);
      v.setUint16(from + 8, 33, true); // 1 January 1980: no time of theirs is told
      v.setUint32(from + 10, sum, true);
      v.setUint32(from + 14, bytes.length, true);
      v.setUint32(from + 18, bytes.length, true);
      v.setUint16(from + 22, letters.length, true);
      h.set(letters, length);
      return { h, v };
    };
    const own = head(30, 0x04034b50, 4).h;
    const line = head(46, 0x02014b50, 6);
    line.v.setUint32(42, at, true);
    parts.push(own, bytes);
    list.push(line.h);
    at += own.length + bytes.length;
  }
  const listed = list.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, files.length, true);
  v.setUint16(10, files.length, true);
  v.setUint32(12, listed, true);
  v.setUint32(16, at, true);
  const out = new Uint8Array(at + listed + 22);
  let to = 0;
  for (const p of [...parts, ...list, end]) {
    out.set(p, to);
    to += p.length;
  }
  return out;
}
