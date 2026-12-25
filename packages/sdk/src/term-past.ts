/**
 * What a program wrote before this page was there is shown, and never answered. A program asks its terminal things
 * (where the cursor is, what kind of terminal it is) in what it writes, and was answered then; an answer now would be
 * typed into whatever is running today.
 */
export interface PastTerm {
  write(bytes: Uint8Array, done?: () => void): void;
  onData(answer: (text: string) => void): unknown;
}

/** Gives back how to write to the terminal, saying whether it is from before. `send` gets the answers to the rest. */
export function answersPresentOnly(term: PastTerm, send: (answer: string) => void): (bytes: Uint8Array, past: boolean, done?: () => void) => void {
  // The emulator reads what it is given later, in order, and says when it has read each piece.
  let unread = 0;
  term.onData((answer) => {
    if (!unread) send(answer);
  });
  return (bytes, past, done) => {
    if (!past) return term.write(bytes, done);
    unread++;
    term.write(bytes, () => {
      unread--;
      done?.();
    });
  };
}
