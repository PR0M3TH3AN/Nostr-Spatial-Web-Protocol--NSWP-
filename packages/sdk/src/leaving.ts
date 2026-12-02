/**
 * The page is being left by one of the kit's own ways out (a door, home, the visitor's doors, the page loaded
 * afresh), which keep-open.ts never questions. Kept apart so every entry can say it without loading the rest.
 */
let onPurposeUntil = 0;

/** The kit is sending the visitor on by a way they chose: the page's going is not asked about. Called just before. */
export function leavingOnPurpose(): void {
  onPurposeUntil = Date.now() + 5000;
}

/** Whether the page is being left by one of the kit's own ways out just now. */
export const leftOnPurpose = (): boolean => Date.now() < onPurposeUntil;
