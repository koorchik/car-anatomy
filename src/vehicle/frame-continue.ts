// The frame of a car between the audio thread's reports: Drive shows the latest one with its angles moved on to the moment
// of the picture. Which field does what is one table, and the compiler wants every field of VehicleFrame in it: one left
// out would freeze at its first value as soon as the sound is on. No DOM and no text.

import type { Seconds } from '../shared/units.ts';
import type { VehicleFrame } from './vehicle-frame.ts';

/** 'keep': the same in every frame of a car. 'continue': angles, rad, that move on by their speeds. Else the reported value. */
type Course = 'keep' | 'continue' | ((to: VehicleFrame, at: VehicleFrame) => void);

// Each field is copied by its name, and nothing is given back: a read by a changing key allocates a number, and so does
// a returned one. That each line copies its own field is tests/frame-continue.test.ts.
const FIELDS = {
  kind: 'keep',
  phi: 'continue',
  wheelAngle: 'continue',
  phiDot: (to, at) => { to.phiDot = at.phiDot; },
  wheelOmega: (to, at) => { to.wheelOmega = at.wheelOmega; },
  wheelRadius: (to, at) => { to.wheelRadius = at.wheelRadius; },
  speed: (to, at) => { to.speed = at.speed; },
  distance: (to, at) => { to.distance = at.distance; },
  accel: (to, at) => { to.accel = at.accel; },
  time: (to, at) => { to.time = at.time; },
  gear: (to, at) => { to.gear = at.gear; },
  selected: (to, at) => { to.selected = at.selected; },
  lever: (to, at) => { to.lever = at.lever; },
  shift: (to, at) => { to.shift = at.shift; },
  clutch: (to, at) => { to.clutch = at.clutch; },
  clutchSlip: (to, at) => { to.clutchSlip = at.clutchSlip; },
  brake: (to, at) => { to.brake = at.brake; },
  clutchC: (to, at) => { to.clutchC = at.clutchC; },
  clutchJ: (to, at) => { to.clutchJ = at.clutchJ; },
  driveNm: (to, at) => { to.driveNm = at.driveNm; },
  blip: (to, at) => { to.blip = at.blip; },
  crunchHz: (to, at) => { to.crunchHz = at.crunchHz; },
  crunches: (to, at) => { to.crunches = at.crunches; },
  auto: (to, at) => { to.auto = at.auto; },
  body: (to, at) => { to.body = at.body; },
  dct: (to, at) => { to.dct = at.dct; },
  driveline: (to, at) => { to.driveline = at.driveline; },
  brakes: (to, at) => { to.brakes = at.brakes; },
  tyres: (to, at) => { to.tyres = at.tyres; },
  mode: (to, at) => { to.mode = at.mode; },
  launch: (to, at) => { to.launch = at.launch; },
  straight: (to, at) => { to.straight = at.straight; },
  lap: (to, at) => { to.lap = at.lap; },
} as const satisfies Record<keyof VehicleFrame, Course>;

const COPIES = Object.values(FIELDS).filter((course) => typeof course === 'function');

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
export function continueFrame(shown: VehicleFrame | null, at: VehicleFrame, age: Seconds, dt: Seconds): VehicleFrame {
  if (!shown || shown.phi.length !== at.phi.length) {
    // Another car, or the first frame: from where it is now.
    const ahead = Math.min(age, AHEAD_S);
    const first = { ...at };
    first.phi = at.phi.map((v, k) => v + at.phiDot[k]! * ahead);
    first.wheelAngle = at.wheelAngle.map((v, k) => v + at.wheelOmega[k]! * ahead);
    return first;
  }
  continueAngles(shown.phi, at.phi, at.phiDot, age, dt);
  continueAngles(shown.wheelAngle, at.wheelAngle, at.wheelOmega, age, dt);
  for (let i = 0; i < COPIES.length; i++) COPIES[i]!(shown, at);
  return shown;
}
