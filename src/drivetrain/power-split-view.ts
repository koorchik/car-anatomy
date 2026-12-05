// What the power-split page shows of the box (stage K15b), from its two free motions alone: the engine's speed and the
// output's (the differential case). Every member turns by its row of P times the two base angles (topology.ts), so the
// sets' teeth stay in mesh whatever the speeds; the nomogram reads the same rows. The page drives these from the
// engine's speed and MG2's (which turns with the output) on the table's sliders or in the car (HybridReadings), and
// may scale both base speeds by one factor for the readable time, which keeps the picture a true motion of the box.
//
// No DOM and no text.

import { mg1StillOutput, MG1_ROTOR, MG2_ROTOR, RING, type SplitKinematics } from './layouts/power-split.ts';
import type { Gearbox } from './topology.ts';

const RPM = 30 / Math.PI;

/** Every member's speed, rad/s, in `Gearbox.members` order, for the engine and the output at these speeds, rad/s. */
export function splitMemberSpeeds(box: Gearbox, omegaEngine: number, omegaOutput: number, out: number[] = []): number[] {
  box.members.forEach((_, i) => {
    const row = box.P[i]!;
    out[i] = row[0]! * omegaEngine + row[1]! * omegaOutput;
  });
  return out;
}

/** The output's speed, rad/s, of a road speed, m/s, on tyres of this rolling radius, m: the mean of the driven wheels. */
export const outputOfRoad = (speed: number, radiusM: number): number => speed / radiusM;

/** The road speed, km/h, at which MG1 stands with the engine at `engineRpm` (and past which it turns backward). */
export const mg1StillKmh = (kin: SplitKinematics, engineRpm: number, radiusM: number): number => mg1StillOutput(kin, engineRpm / RPM) * radiusM * 3.6;

/** MG1's speed, rpm, for these engine and output speeds, rpm and rad/s. */
export const mg1RpmOf = (kin: SplitKinematics, engineRpm: number, omegaOutput: number): number => kin.mg1[0] * engineRpm + kin.mg1[1] * omegaOutput * RPM;

/** The members the nomogram marks: MG1's rotor, the engine's carrier, the ring and MG2's rotor. */
export const SPLIT_NODES = { mg1: MG1_ROTOR, ring: RING, mg2: MG2_ROTOR } as const;

/**
 * The box's angles for the 3D: the two base angles move on by their speeds each frame, and every member's angle is its
 * row of P times them. Unwrapped, as the models wrap them themselves.
 */
export class SplitAngles {
  readonly box: Gearbox;
  /** The engine's and the output's angle, rad. */
  phiEngine = 0;
  phiOutput = 0;
  private readonly out: number[];

  constructor(box: Gearbox) {
    this.box = box;
    this.out = box.members.map(() => 0);
  }

  /** Moves on by `dt` s at these speeds, rad/s. */
  step(dt: number, omegaEngine: number, omegaOutput: number): void {
    this.phiEngine += omegaEngine * dt;
    this.phiOutput += omegaOutput * dt;
  }

  /** Every member's angle, rad, in `Gearbox.members` order: the same array every call. */
  angles(): number[] {
    const { box, out } = this;
    for (let i = 0; i < out.length; i++) {
      const row = box.P[i]!;
      out[i] = row[0]! * this.phiEngine + row[1]! * this.phiOutput;
    }
    return out;
  }
}

/**
 * One factor for both base speeds in the readable time: the faster of the engine and the ring is shown at the speed the
 * shell's readable mode gives it (`readable`, degrees per second for an rpm), the other in proportion.
 */
export function readableScale(engineRpm: number, ringRpm: number, readable: (rpm: number) => number): number {
  const ref = Math.max(Math.abs(engineRpm), Math.abs(ringRpm));
  if (ref < 1) return 1;
  return readable(ref) / (6 * ref);
}
