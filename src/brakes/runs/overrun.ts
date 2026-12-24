// The engine's hold on the wheels with the foot off the gas: the torque it takes to turn it with its throttle shut
// (EngineTorqueMap.motoring), through a gear to the road. The losses of the gears help here: what the road has to give is
// the engine's torque over their efficiency, and the drag of the turning box on top (forceFromInput of runs.ts the other
// way round). The same gears give what the engine pulls with, for the way back to speed between two stops.
// No DOM, no t().

import { fullLoadTorque } from '../../drivetrain/engine-stub.ts';
import { launchOmega } from '../../drivetrain/launch-protocol.ts';
import { leakCharge, motoringTorque, type EngineTorqueMap } from '../../engine/torque-map.ts';
import { type CrankRadPerS, type CrankRpm, RPM_PER_RAD_S } from '../../shared/units.ts';
import type { M, Ms, N } from '../units.ts';

export interface Overrun {
  /** The gears' names, first first. */
  readonly gears: readonly string[];
  readonly idleRpm: number;
  readonly limitRpm: number;
  /** Which part of the hold each axle has, front and rear. */
  readonly shares: readonly [number, number];
  /** Engine speed in gear k (0-based) at a road speed, rpm. */
  rpm(gear: number, v: Ms): number;
  /** The hold on the driven tyres, N; 0 below the idle speed, where the driver opens the clutch. */
  force(gear: number, v: Ms): N;
  /** The most the engine pulls the driven tyres with in any gear at a road speed, N; the clutch slips below its launch. */
  pull(v: Ms): N;
}

export interface OverrunParts {
  map: EngineTorqueMap;
  /** Of each forward gear: crank to wheel, and the share of the power that its path lets through. */
  gears: ReadonlyArray<{ name: string; ratio: number; efficiency: number }>;
  /** Drag of the turning box at its input, N·m: a + b·ω. */
  spin: { a: number; b: number };
  radius: M;
  shares: readonly [number, number];
}

/** @source brakes/engine-hold */
export function overrunOf({ map, gears, spin, radius, shares }: OverrunParts): Overrun {
  const rpm = (gear: number, v: Ms): number => (v / radius) * gears[gear]!.ratio * RPM_PER_RAD_S;
  const launch = launchOmega({ map });
  return {
    gears: gears.map((g) => g.name),
    idleRpm: map.idleRpm,
    limitRpm: map.limitRpm,
    shares,
    rpm,
    force(gear, v) {
      const at = rpm(gear, v);
      if (at < map.idleRpm) return 0 as N;
      const g = gears[gear]!;
      const engine = motoringTorque(map, at as CrankRpm, leakCharge(map, at as CrankRpm));
      return ((g.ratio * (engine / g.efficiency + spin.a + (spin.b * at) / RPM_PER_RAD_S)) / radius) as N;
    },
    pull(v) {
      let best = 0;
      gears.forEach((g, k) => {
        const box = rpm(k, v) / RPM_PER_RAD_S;
        if (rpm(k, v) > map.limitRpm) return;
        const engine = k === 0 ? Math.max(box, launch) : box;
        best = Math.max(best, (g.ratio * (g.efficiency * fullLoadTorque(map, engine as CrankRadPerS) - spin.a - spin.b * box)) / radius);
      });
      return best as N;
    },
  };
}

/** The gear that turns the engine nearest to a speed of it, rpm, at a road speed. */
export function gearNear(overrun: Overrun, rpm: number, v: Ms): number {
  let best = 0;
  for (let k = 1; k < overrun.gears.length; k++) {
    if (Math.abs(overrun.rpm(k, v) - rpm) < Math.abs(overrun.rpm(best, v) - rpm)) best = k;
  }
  return best;
}

/** The lowest gear, from the asked one up, that does not turn the engine past its limit at a speed. */
export function heldGear(overrun: Overrun, asked: number, v: Ms): number {
  let gear = asked;
  while (gear < overrun.gears.length - 1 && overrun.rpm(gear, v) > overrun.limitRpm) gear++;
  return gear;
}
