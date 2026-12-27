// Enable only after a build that reads 27–31 can be used for rollback.
// Readers, replay, co-op, saves and Undo must always preserve newer data.
export const landscapeWriter = { open: false };
