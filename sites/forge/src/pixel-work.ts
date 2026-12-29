/**
 * Work that a pixel is spared, each by itself, for the trial that holds it against the longer way (trials/forge-pixel-work.mjs).
 * The picture is the same either way. Nobody switches these while a room is shown: the programs are made with them.
 */
export const pixelWork = {
  /** A finish's numbers are read once for each corner of a wall instead of in every pixel. */ finishRows: true,
  /** The same for the lamp of the room a wall stands in. */ lampRows: true,
  /** The four points of a drawn tile around a pixel come in one read, and its smaller size is read only where it shows. */ tileReads: true,
};
