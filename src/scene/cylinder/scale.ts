// What the pictures of the cylinder's inside share: the scene's scale and one easing.

/** Scene units in a metre: 1 unit is 100 mm. */
export const UNITS = 10;

export const smooth = (from: number, to: number, x: number): number => {
  const f = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return f * f * (3 - 2 * f);
};
