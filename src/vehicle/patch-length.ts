// How long a tyre's contact patch is. Apart from the tyres' own numbers (tyre-data.ts): the free car asks it on the audio
// thread, whose code would otherwise carry every tyre's set.

/** The two numbers of patchLengthM: Q_RA1 and Q_RA2 of the MF 6.1 example file of a 255/55 R20 tyre (mfeval).
 *  @source vehicle/patch-length */
const PATCH_ROOT = 0.60147;
/** @source vehicle/patch-length */
const PATCH_LINEAR = 0.81974;

/**
 * Contact patch length of a tyre pressed by `deflectionM`, by the Magic Formula 6.1: half of it is
 * r·(Q_RA2·δ/r + Q_RA1·√(δ/r)). One tyre's numbers stand for every tyre here [estimate]. Until stage P2 this was the
 * chord of the free circle, 2·√(2·r·δ): 198 mm for a 245/40 R18 under 4 kN against 108 mm by this formula, because the
 * carcass bends away from the road at both ends of the patch instead of being cut by it. @source vehicle/patch-length
 */
export function patchLengthM(freeRadiusM: number, deflectionM: number): number {
  const share = Math.max(0, deflectionM) / freeRadiusM;
  return 2 * freeRadiusM * (PATCH_LINEAR * share + PATCH_ROOT * Math.sqrt(share));
}
