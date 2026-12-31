/** Session-only frame intervals. Kept out of saved results and BitPulse bodies. */
export type FrameProfile = { p95:number; p99:number; above50:number; frames:number; longest:number };
export function profile(gaps:readonly number[]):FrameProfile | undefined {
  if(!gaps.length)return;
  const sorted=[...gaps].sort((a,b)=>a-b);
  const at=(q:number)=>sorted[Math.ceil(q*sorted.length)-1]!;
  return {p95:at(.95),p99:at(.99),above50:sorted.filter(ms=>ms>50).length,frames:sorted.length,longest:at(1)};
}
const intervals=new WeakMap<object,number[]>();
export function recordIntervals(turn:object, gaps:number[]) { intervals.set(turn,gaps); }
export function frameProfile(turns:readonly object[]) { return profile(turns.flatMap(t=>intervals.get(t)??[])); }
