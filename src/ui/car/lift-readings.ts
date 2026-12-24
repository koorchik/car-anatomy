// What the lift's dash and caption show (stage C2), from Drive's snapshot alone: the dash keeps no figures of its own,
// so what it says is what drive.snapshot() says on whichever thread steps the car. Numbers and codes; the mode words
// them. No DOM and no text.

import type { DriveSnapshot } from '../../audio/drive.ts';
import { RPM_PER_RAD_S } from '../../shared/units.ts';

/** Which step of the plan's scenario the car is at, by what it does now. */
export type LiftStage = 'off' | 'neutral' | 'coasting' | 'shifting' | 'declutched' | 'gear' | 'uneven' | 'wheel-braked' | 'braking';

export interface LiftReadings {
  /** The speed the speedometer would show if the wheels touched the road, km/h, whole. */
  kmh: number;
  /** Crank, both driven wheels and the differential's case, rpm; the case as the mean of the wheels (ω_l + ω_r = 2·ω_case). */
  crankRpm: number;
  leftRpm: number;
  rightRpm: number;
  caseRpm: number;
  /** The gear that holds ('N' while none does) and the one the lever asks for. */
  gear: string;
  selected: string;
  stage: LiftStage;
}

/** Below this the wheels count as standing, rad/s. */
const STILL = 0.5;
/** Wheels further apart than this share of their mean speed count as turning unevenly. */
const UNEVEN = 0.1;

/**
 * The readings of a snapshot of the car on the lift; null without a car on the crank. `driven`: the wheel slots of the
 * left and right driven wheels; `leftBraked`: the left wheel's own brake is on.
 */
export function liftReadings(snap: DriveSnapshot, driven: readonly [number, number], leftBraked: boolean): LiftReadings | null {
  const v = snap.vehicle;
  if (!v) return null;
  const wl = v.wheelOmega[driven[0]]!;
  const wr = v.wheelOmega[driven[1]]!;
  const running = snap.state === 'running' || snap.state === 'cranking';
  let stage: LiftStage;
  if (!running && Math.abs(wl) < STILL && Math.abs(wr) < STILL) stage = 'off';
  else if (v.brake > 0.05) stage = 'braking';
  else if (v.selected !== v.gear && v.selected !== 'N') stage = 'shifting';
  else if (v.gear === 'N' || v.selected === 'N') stage = Math.abs(wl) < STILL && Math.abs(wr) < STILL ? 'neutral' : 'coasting';
  // In gear with the clutch open and the wheels standing: the auto clutch waits for the gas, or the driver's is down.
  else if (v.clutch < 0.5 && Math.abs(wl) < STILL && Math.abs(wr) < STILL) stage = 'declutched';
  else if (leftBraked) stage = 'wheel-braked';
  // Neither wheel braked, yet they turn apart: a differential holds only their sum, and only the hubs' drag evens them.
  else stage = Math.abs(wl - wr) > UNEVEN * Math.max(Math.abs(wl + wr) / 2, 10) ? 'uneven' : 'gear';
  return {
    kmh: Math.round(Math.abs(v.speed) * 3.6),
    crankRpm: Math.round(snap.rpm),
    leftRpm: Math.round(wl * RPM_PER_RAD_S),
    rightRpm: Math.round(wr * RPM_PER_RAD_S),
    caseRpm: Math.round(((wl + wr) / 2) * RPM_PER_RAD_S),
    gear: v.gear,
    selected: v.selected,
    stage,
  };
}
