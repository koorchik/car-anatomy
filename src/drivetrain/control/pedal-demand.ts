// The electronic pedal of a car that creeps (audit P9): the throttle its engine computer opens for the driver's pedal.
// The shared law of LoadedCrank reads the pedal between the shut throttle and full load, so the first tenth of it asks
// for less than the idle governor already gives, and a creeping car ignores it. Here the pedal adds to the idle's own
// air: the charge that holds the engine at idle, whose flow stays the same as the revs rise, so per cycle it falls as
// 1/rpm. At speed the law is the shared one again. No DOM and no text: it runs on the audio thread.

import { brakeTorque, holdCharge, mapValue, type EngineTorqueMap } from '../../engine/torque-map.ts';
import type { CrankNm, CrankRpm } from '../../shared/units.ts';

/**
 * The idle's air comes in over this first part of the pedal's travel, so a lifted foot still shuts the throttle [estimate].
 * @source gearboxes/pedal-take-up
 */
const TAKE_UP = 0.05;

/** Manifold pressure ratio at full load at this speed: what a full throttle stands for (LoadedCrank). */
const fullCharge = (map: EngineTorqueMap, rpm: number): number => (map.boostKind === 'none' ? 1 : Math.max(1, mapValue(map, map.pressureRatio, rpm as CrankRpm)));

/** The throttle for the driver's pedal at this engine speed, both 0…1: 0 at 0, full at full. @source gearboxes/pedal-take-up */
export function pedalThrottle(map: EngineTorqueMap, rpm: CrankRpm, pedal: number): number {
  const p = Math.min(1, Math.max(0, pedal));
  const idle = holdCharge(map, map.idleRpm) * Math.min(1, map.idleRpm / Math.max(rpm, 1));
  const base = (idle / fullCharge(map, rpm)) * Math.min(1, p / TAKE_UP);
  return base + (1 - base) * p;
}

/** The engine's steady torque at this speed and pedal, N·m, with the boost its turbo holds there. */
export const pedalTorque = (map: EngineTorqueMap, rpm: CrankRpm, pedal: number): CrankNm =>
  brakeTorque(map, rpm, pedalThrottle(map, rpm, pedal) * fullCharge(map, rpm));
