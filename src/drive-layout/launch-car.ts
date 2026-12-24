// A real car on the start line, for launch-bound.ts: its record, the figures the visitor may move and the road under
// it. The tyre is the one the gearbox and suspension sections build for this car (tyreFor), fitted to its own static
// wheel load; a heavier setup keeps that tyre, so its friction falls a little, as a real tyre's does. No DOM, no t().

import { HP_PER_KW } from '../engine/torque-map.ts';
import { drivingMassKg, type CarBody } from '../vehicle/car.ts';
import { roadLoadCoeffs, roadLoadN } from '../vehicle/road-load.ts';
import { SURFACE_IDS, SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import { longitudinalOf, tyreFor } from '../vehicle/tyre.ts';
import type { LaunchCar, LaunchLane } from './launch-bound.ts';

/**
 * Share of the engine's power that reaches the wheels: an estimate (research §3.4), the same for all four lanes, so
 * that they differ by their axles alone. A real all-wheel drive loses a little more in its second axle.
 * @source drivetrains/drive-efficiency
 */
export const DRIVE_EFFICIENCY = 0.9;

/** What the visitor sets. Mass with the driver; splitFront is the front share the fixed centre holds. */
export interface LaunchSetup {
  surface: SurfaceId;
  massKg: number;
  frontShare: number;
  cgHeightM: number;
  splitFront: number;
}

export type LaunchNumber = Exclude<keyof LaunchSetup, 'surface'>;

/** @source drivetrains/panel-ranges */
export const LAUNCH_RANGES: Readonly<Record<LaunchNumber, { min: number; max: number; step: number }>> = {
  massKg: { min: 800, max: 3000, step: 10 },
  frontShare: { min: 0.3, max: 0.7, step: 0.005 },
  cgHeightM: { min: 0.35, max: 1, step: 0.005 },
  splitFront: { min: 0, max: 1, step: 0.01 },
};

/** The setup within the ranges; anything unreadable falls back to `factory` (a setup also comes from an address). */
export function clampSetup(setup: LaunchSetup, factory: LaunchSetup): LaunchSetup {
  const number = (key: LaunchNumber): number => {
    const { min, max } = LAUNCH_RANGES[key];
    const value = setup[key];
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : factory[key];
  };
  return {
    surface: SURFACE_IDS.includes(setup.surface) ? setup.surface : factory.surface,
    massKg: number('massKg'),
    frontShare: number('frontShare'),
    cgHeightM: number('cgHeightM'),
    splitFront: number('splitFront'),
  };
}

/**
 * The lane that drives the car's own axles: an all-wheel drive is the fixed split. `alone` is the axle a part-time drive
 * goes on by itself on a road (roadAxleOf): that car's lane is the axle's. A split of 100:0 does not say it, since an
 * on-demand car starts with its coupling closed.
 */
export const ownLane = (car: Pick<CarBody, 'drive'>, alone: 'front' | 'rear' | null = null): LaunchLane =>
  car.drive !== 'awd' ? car.drive : alone === null ? 'split' : alone === 'front' ? 'fwd' : 'rwd';

/** The car of a setup. Rolling resistance grows with the mass, drag does not. */
export function launchCarOf(car: CarBody, powerHp: number, setup: LaunchSetup): LaunchCar {
  const tyre = longitudinalOf(tyreFor(car));
  const share = SURFACE_MU[setup.surface];
  const load = roadLoadCoeffs(car);
  const rolling = setup.massKg / drivingMassKg(car);
  const scaled = { ...load, a: load.a * rolling, b: load.b * rolling, massKg: setup.massKg };
  return {
    massKg: setup.massKg,
    frontShare: setup.frontShare,
    wheelbaseM: car.body.wheelbaseM,
    cgHeightM: setup.cgHeightM,
    peakMu: (fz) => tyre.peakMu(fz) * share,
    wheelPowerW: (powerHp / HP_PER_KW) * 1000 * DRIVE_EFFICIENCY,
    resistanceN: (v) => roadLoadN(scaled, v, 0),
  };
}
