/** What leaving the page would cost right now. The browser asks "Leave site?" only then. */
export interface Unfinished {
  /** A line, wall or plant is being drawn, or its ground is still being made. */
  drawing: boolean;
  /** The world on screen isn't on this device, nor in the list of saves. */
  unkept: boolean;
  /** A save is on its way: to this device, a file or the account. One that waits for its next try is safe here. */
  saving: boolean;
  /** Lines or words of a comment made on this page that isn't saved. One found from an earlier visit stands here anyway. */
  comment: boolean;
  /** A model in the studio has changes this device doesn't have. */
  model: boolean;
}
export const costsSomething = (u: Unfinished) => u.drawing || u.unkept || u.saving || u.comment || u.model;

/** The jobs of My Worlds that write something their owner would have to do again. The others only read. */
export const writes = (job: string) => /^(Saving|Publishing|Packaging|Preparing file|Preparing door|Waiting for Files)/.test(job);
