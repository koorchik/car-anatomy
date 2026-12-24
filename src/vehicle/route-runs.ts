// The runs of the beginner's route on the road (docs/superpowers/plans/2026-12-23-how-a-car-works.md, steps 7 to 9; stage
// H4), as the data RoadRecorder takes: the tyre that pushes the car or spins, the spring and the damper on a hump, the
// brake down to a stop. The figures the steps speak of are held by tests/route-runs.test.ts. No DOM, no text.

import { KmPerH, kmhToMps, Metres, MetresPerS, Seconds } from '../shared/units.ts';
import type { RoadEvent } from '../suspension/road.ts';
import { newRoadMoment, roadDuration, sampleRoad, type RoadRecord, type RoadRun } from './road-record.ts';
import { SURFACE_MU, type SurfaceId } from './surface.ts';

const everywhere = (surface: SurfaceId): [number, number, number, number] => {
  const mu = SURFACE_MU[surface];
  return [mu, mu, mu, mu];
};

/** The gas of step 7's two buttons, a share of the pedal's way: gentle, just short of what the tyres hold on snow (at
 *  0.33 they spin), and on the floor [our choice]. @source vehicle/route-protocol */
export const GENTLE_PEDAL = 0.32;
export const FLOORED_PEDAL = 1;
/** @source vehicle/route-protocol */
export const LAUNCH_S = Seconds(5);

/** Step 7: off the line in first gear with the gas where the visitor puts it; the automatic clutch lets it in. */
export const launchRun = (pedal: number, surface: SurfaceId): RoadRun => ({
  startMs: MetresPerS(0),
  surfaceMu: everywhere(surface),
  script: [{ gear: '1', throttle: pedal }],
  maxS: LAUNCH_S,
});

/** Step 8's hump, a smooth one right across the road, and the speed over it [our choice]. @source vehicle/route-protocol */
export const HUMP_HEIGHT = Metres(0.05);
/** @source vehicle/route-protocol */
export const HUMP_LENGTH = Metres(0.9);
/** @source vehicle/route-protocol */
export const HUMP_SPEED = KmPerH(30);
/** Where it begins, from where the centre of mass starts: half a second and more ahead of the front wheels.
 * @source vehicle/route-protocol */
export const HUMP_AT = Metres(6);
/** The front wheels meet the hump within the first second: the rest is the car's swinging. @source vehicle/route-protocol */
export const HUMP_S = Seconds(6);
/**
 * A damper that has lost its oil: near nothing of its force, though not nothing [our choice]. The tyres' own damping
 * stays.
 * @source vehicle/route-protocol
 */
export const DEAD_DAMPER_SHARE = 0.02;

/** Step 8: rolling out of gear over the hump, with the dampers as built or without them. */
export function humpRun(dampers: boolean): RoadRun {
  const hump: RoadEvent[] = [{ kind: 'bump', atM: HUMP_AT, lengthM: HUMP_LENGTH, heightM: HUMP_HEIGHT }];
  return {
    startMs: kmhToMps(HUMP_SPEED),
    surfaceMu: everywhere('dry'),
    paths: { left: hump, right: hump },
    ...(dampers ? {} : { damperShare: DEAD_DAMPER_SHARE }),
    script: [],
    maxS: HUMP_S,
  };
}

/** Step 9: the driver brakes at this speed; the run begins a little faster, about half a second of rolling before it.
 * @source vehicle/route-protocol */
export const BRAKE_SPEED = KmPerH(50);
/** @source vehicle/route-protocol */
export const BRAKE_START = KmPerH(50.3);

/** Long enough for locked wheels on ice, the longest stop there is: about 19 s. A pedal barely touched may run out of it.
 * @source vehicle/route-protocol */
export const BRAKE_MAX_S = Seconds(30);

/** From BRAKE_SPEED to a stop, out of gear, with the pedal where the visitor puts it, 0…1, and no ABS. */
export const brakeRun = (pedal: number, surface: SurfaceId): RoadRun => ({
  startMs: kmhToMps(BRAKE_START),
  surfaceMu: everywhere(surface),
  script: [{ when: { downToMs: kmhToMps(BRAKE_SPEED) }, brake: pedal }],
  maxS: BRAKE_MAX_S,
  afterStopS: Seconds(1),
});

/** How far a car that stopped went from the moment the brake was touched, m; null while it has not stopped. */
export function stoppingDistance(record: RoadRecord): Metres | null {
  if (!record.stop) return null;
  const m = newRoadMoment(record);
  const end = roadDuration(record);
  for (let i = 0; i < record.samples; i++) {
    const t = Seconds(Math.min(end, i * record.sampleS));
    if (sampleRoad(record, t, m).brake > 0) return Metres(record.stop.distance - m.distance);
  }
  return null;
}
