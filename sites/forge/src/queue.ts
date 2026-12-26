/** Whole numbers, taken smallest first. Each is taken once, however often it is added. */
export class Queue {
  private readonly heap: number[] = [];
  private readonly seen = new Set<number>();
  add(v: number) {
    if (this.seen.has(v)) return;
    this.seen.add(v);
    const h = this.heap;
    let i = h.push(v) - 1;
    for (let up; i && h[(up = (i - 1) >> 1)]! > v; i = up) h[i] = h[up]!;
    h[i] = v;
  }
  take(): number | undefined {
    const h = this.heap, first = h[0], v = h.pop();
    if (v === undefined || !h.length) return first;
    let i = 0;
    for (let next = 1; next < h.length; next = 2 * i + 1) {
      if (next + 1 < h.length && h[next + 1]! < h[next]!) next++;
      if (h[next]! >= v) break;
      h[i] = h[next]!;
      i = next;
    }
    h[i] = v;
    return first;
  }
}
