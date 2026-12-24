// The frame of a car between the audio thread's reports: Drive shows the latest one with its angles moved on to the moment
// of the picture. Which field does what is one table, and the compiler wants every field of VehicleFrame in it: one left
// out would freeze at its first value as soon as the sound is on. No DOM and no text.

import type { VehicleFrame } from './vehicle-frame.ts';

type Turning = 'phi' | 'wheelAngle';
/** 'copy': as reported. 'keep': the same in every frame of a car. `by`: angles, rad, that move on by these speeds, rad/s. */
type Course = 'copy' | 'keep' | { by: 'phiDot' | 'wheelOmega' };

const FIELDS = {
  kind: 'keep',
  phi: { by: 'phiDot' }, wheelAngle: { by: 'wheelOmega' },
  phiDot: 'copy', wheelOmega: 'copy', wheelRadius: 'copy',
  speed: 'copy', distance: 'copy', accel: 'copy', time: 'copy',
  gear: 'copy', selected: 'copy', lever: 'copy', shift: 'copy',
  clutch: 'copy', clutchSlip: 'copy', brake: 'copy', clutchC: 'copy', clutchJ: 'copy', driveNm: 'copy',
  blip: 'copy', crunchHz: 'copy', crunches: 'copy',
  auto: 'copy', body: 'copy', dct: 'copy', driveline: 'copy', brakes: 'copy', tyres: 'copy', mode: 'copy',
  launch: 'copy', straight: 'copy', lap: 'copy',
} as const satisfies { [K in keyof Required<VehicleFrame>]: K extends Turning ? { by: 'phiDot' | 'wheelOmega' } : 'copy' | 'keep' };

const COPIED: ReadonlyArray<keyof VehicleFrame> = keysOf((c) => c === 'copy');
const TURNING = (keysOf((c) => typeof c === 'object') as Turning[]).map((key) => [key, FIELDS[key].by] as const);

function keysOf(is: (course: Course) => boolean): Array<keyof VehicleFrame> {
  return (Object.keys(FIELDS) as Array<keyof VehicleFrame>).filter((key) => is(FIELDS[key]));
}

/** The most a report is run ahead of, s. @source sound/numerics */
const AHEAD_S = 0.1;
/**
 * Beyond a turn plus this long of the coordinate's own motion, s, the shown angles jump to the reported ones instead of
 * easing: another car on the crank, or frames far apart. Ordinary jitter of the reports stays well inside it.
 * @source sound/numerics
 */
const SNAP_S = 0.1;

/** Angles continued toward the reported ones: they move on by their speeds and ease toward where they should be. @source sound/numerics */
function continueAngles(shown: Float64Array, at: Float64Array, speed: Float64Array, age: number, dt: number): void {
  const ahead = Math.min(age, AHEAD_S);
  for (let k = 0; k < shown.length; k++) {
    if (Math.abs(at[k]! + speed[k]! * ahead - shown[k]!) <= 2 * Math.PI + Math.abs(speed[k]!) * SNAP_S) continue;
    // All of them at once, so the members (P·φ) stay in mesh.
    for (let j = 0; j < shown.length; j++) shown[j] = at[j]! + speed[j]! * ahead;
    return;
  }
  for (let k = 0; k < shown.length; k++) {
    const predicted = at[k]! + speed[k]! * ahead;
    shown[k] = shown[k]! + speed[k]! * dt;
    shown[k] = shown[k]! + (predicted - shown[k]!) * 0.25;
  }
}

/**
 * The shown frame `dt` later, from the one reported `age` s ago (or from the local copy, age 0): `shown` moved on in place,
 * which allocates nothing, or a new one for the first frame of a car.
 */
export function continueFrame(shown: VehicleFrame | null, at: VehicleFrame, age: number, dt: number): VehicleFrame {
  if (!shown || shown.phi.length !== at.phi.length) {
    // Another car, or the first frame: from where it is now.
    const ahead = Math.min(age, AHEAD_S);
    const first = { ...at };
    for (const [angle, by] of TURNING) first[angle] = at[angle].map((v, k) => v + at[by][k]! * ahead);
    return first;
  }
  for (let i = 0; i < TURNING.length; i++) {
    const [angle, by] = TURNING[i]!;
    continueAngles(shown[angle], at[angle], at[by], age, dt);
  }
  // Checked by the table and not by the compiler: a key of the loop is any of them.
  const to = shown as unknown as Record<string, unknown>;
  for (let i = 0; i < COPIED.length; i++) to[COPIED[i]!] = at[COPIED[i]!];
  return shown;
}
