// The wrinkles of the flame's front: how far each point of its surface stands before or behind the smooth one. Turbulence
// folds a real front; here the folds are drawn, not computed, so they must not change what is computed. Three fixed
// patterns over the directions from the plug are blended by the crank's angle, and what they add on the average over the
// front that still burns is taken off again: the mean radius stays the record's. Where the front nears a wall the folds
// flatten, so none goes through it. The shader (flame-view.ts) moves each point by the same sum. Pure, for the tests.

import { RAYS } from '../../combustion/chamber.ts';
import type { MetresPerS } from '../../shared/units.ts';
import { fineSurface } from './flame-shape.ts';

/** Of the flame's radius: in still gas, for each m/s of the piston's mean speed, and at most. A faster engine is rougher. */
const LEAST = 0.03;
const PER_SPEED = 0.013;
const MOST = 0.2;
export const wrinkleHeight = (pistonSpeed: MetresPerS): number => Math.min(MOST, LEAST + PER_SPEED * pistonSpeed);

export const PATTERNS = 3;
/** Makes the blend a unit vector at every angle: the sum of (1 + cos)² over three thirds of a turn is 4.5. */
const BLEND = 1 / Math.sqrt(4.5);
/** Waves in a pattern, and how many of them stand round the ball. */
const WAVES = 5;
const ROUND = [5, 11] as const;

/** Each point's folds, one after another: rounded cells that swell forward with sharp creases between them. */
let made: { folds: Float32Array; highest: number } | null = null;
function patterns(): { folds: Float32Array; highest: number } {
  if (made) return made;
  const { count, rays, shares } = fineSurface();
  const folds = new Float32Array(count * PATTERNS);
  const dir = [0, 0, 0];
  let highest = 0;
  for (let i = 0; i < count; i++) {
    dir.fill(0);
    for (let k = 0; k < 3; k++) {
      const ray = rays[i * 3 + k]!;
      const part = shares[i * 3 + k]!;
      dir[0]! += RAYS.x[ray]! * part;
      dir[1]! += RAYS.y[ray]! * part;
      dir[2]! += RAYS.z[ray]! * part;
    }
    const long = Math.hypot(...dir);
    let square = 0;
    for (let m = 0; m < PATTERNS; m++) {
      let sum = 0;
      for (let w = 0; w < WAVES; w++) {
        // The waves' own directions on a spiral, as the rays are: spread evenly and always the same.
        const n = m * WAVES + w;
        const z = 1 - (2 * (n + 0.5)) / (PATTERNS * WAVES);
        const s = Math.sqrt(1 - z * z);
        const turn = n * 2.399963;
        const waves = ROUND[0] + ((ROUND[1] - ROUND[0]) * w) / (WAVES - 1);
        sum += Math.cos((waves * (dir[0]! * s * Math.cos(turn) + dir[1]! * s * Math.sin(turn) + dir[2]! * z)) / long + n * 1.7);
      }
      const fold = Math.abs(sum) / Math.sqrt(WAVES);
      folds[i * PATTERNS + m] = fold;
      square += fold * fold;
    }
    highest = Math.max(highest, Math.sqrt(square));
  }
  made = { folds, highest };
  return made;
}

export class Wrinkles {
  /** PATTERNS numbers for each point of fineSurface(). */
  readonly folds = patterns().folds;
  /** How far the point's folds may swing, 0 at a wall to 1. */
  readonly loose = new Float32Array(fineSurface().count);
  /** The blend of the patterns now, a unit vector, and what it adds on the average. */
  readonly blend = new Float32Array(PATTERNS);
  level = 0;
  /** Height of a fold of 1, in the units of `room`. */
  height = 0;

  /**
   * The folds at a crank angle (radians) on a front of this radius, whose points have `room` before them (the rays' own:
   * FlameShape.room). `share` is wrinkleHeight. The same again after a cycle.
   */
  set(angle: number, radius: number, share: number, room: Float32Array): void {
    const { folds, loose, blend } = this;
    const { count, rays, shares } = fineSurface();
    // One pattern comes as another goes; never negative, or the creases would turn outwards.
    for (let m = 0; m < PATTERNS; m++) blend[m] = (1 + Math.cos(4 * angle + (m * 2 * Math.PI) / PATTERNS)) * BLEND;
    this.height = radius * share;
    // No blend swings further than the longest of the points' own vectors, and neither does its mean.
    const reach = 2 * patterns().highest * this.height;
    let weight = 0;
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const at = i * 3;
      const open = room[rays[at]!]! * shares[at]! + room[rays[at + 1]!]! * shares[at + 1]! + room[rays[at + 2]!]! * shares[at + 2]!;
      const l = open >= reach ? 1 : open / reach;
      loose[i] = l;
      weight += l;
      sum += l * (folds[at]! * blend[0]! + folds[at + 1]! * blend[1]! + folds[at + 2]! * blend[2]!);
    }
    this.level = weight > 0 ? sum / weight : 0;
  }

  /** How far a point stands off the smooth front: what the shader adds along its direction from the plug. */
  offset(i: number): number {
    const { folds, blend } = this;
    const at = i * PATTERNS;
    return this.height * this.loose[i]! * (folds[at]! * blend[0]! + folds[at + 1]! * blend[1]! + folds[at + 2]! * blend[2]! - this.level);
  }
}
