// What a real car's published steering figures make of the typical linkage (src/data/chassis/<id>.ts): its lock, from
// the turning circle, and its rack, from the steering ratio or the turns from lock to lock. The linkage itself (the
// steering arms, the rack's place) no maker publishes, so it stays the template's; a car whose sheet gives no ratio
// keeps the typical rack too. No text.

import { CARS } from '../data/cars.ts';
import { CHASSIS_CARS } from '../data/chassis.ts';
import { carSteering } from '../suspension/car-chassis.ts';
import { rateAt } from '../suspension/steering.ts';
import type { AxleParams } from './design.ts';
import type { CarId } from '../data/ids.ts';
import { isCarId } from '../data/ids.ts';

/** Steer at full lock of the wheel that turns more, rad, for a car whose turning circle is published; null for others. */
export function publishedLockRad(id: CarId | null): number | null {
  const chassis = id === null ? undefined : CHASSIS_CARS[id];
  if (id === null || !chassis) return null;
  const { lock } = carSteering(CARS[id], chassis);
  return Math.max(lock.innerRad, lock.outerRad);
}

/**
 * What of a car's steering is published, for the words beside its figures: its turning circle always, and with it the
 * overall ratio ('ratio') or only the turns from lock to lock ('turns', the ratio then being the model's). Null for a
 * car whose steering is all typical.
 */
export function publishedSteering(id: string | null): 'ratio' | 'turns' | 'circle' | null {
  if (!isCarId(id) || publishedLockRad(id) === null) return null;
  const given = CHASSIS_CARS[id]!.steering;
  return !given ? 'circle' : 'turns' in given ? 'turns' : 'ratio';
}

/** The rack of a car whose sheet gives the ratio or the turns, as the design's fields; empty for others. */
export function publishedRack(id: CarId): Partial<Pick<AxleParams, 'rackMmPerRev' | 'variableRatio'>> {
  const chassis = CHASSIS_CARS[id];
  const given = chassis?.steering;
  if (!given) return {};
  const { steering, lock } = carSteering(CARS[id], chassis);
  const travel = Math.abs(lock.rackM);
  const mm = (m: number): number => Math.round(m * 1e5) / 100;
  // The mean gear that takes the rack to the lock in half the turns.
  if ('turns' in given) return { rackMmPerRev: mm((2 * travel) / given.turns), variableRatio: 1 };
  const rackMmPerRev = mm((2 * Math.PI) / (steering.ratePerM * given.ratioCentre));
  if (given.ratioLock === undefined) return { rackMmPerRev, variableRatio: 1 };
  // The linkage quickens toward the lock by itself; the gear has the rest of the published change.
  const linkage = rateAt(steering, travel) / steering.ratePerM;
  return { rackMmPerRev, variableRatio: Math.round((given.ratioCentre / given.ratioLock / linkage) * 1000) / 1000 };
}
