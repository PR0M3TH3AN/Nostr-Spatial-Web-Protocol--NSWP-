// Where each corner of a face lies on a picture. The places hang on the face's
// own list of corners: every tool that changes a face writes a new list, so a
// changed face loses its old places by itself and can never keep wrong ones.
const places = new WeakMap<number[], number[]>();
/** `at`: two numbers for each corner, in the face's own order. 0–1 is the whole picture. */
export function setPlaces(corners: number[], at: number[]) {
  if (at.length !== corners.length * 2 || !at.every(Number.isFinite)) throw Error("Give two numbers for each corner.");
  places.set(corners, at);
  return corners;
}
export const placesOf = (corners: number[]) => places.get(corners);
