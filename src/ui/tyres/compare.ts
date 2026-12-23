// Five tyres in one bend: the same car in five lanes, each on another type, all entering a bend of 60 m at one speed. A
// car whose tyres hold less than the bend asks follows the tightest arc they allow, v²/a_max, and runs wide of its lane.
// That is a steady turn and not dynamics: nobody lifts off, brakes or slides, so a car on the grass is only stopped. The
// limit is the lap's own (steadyLimits of gripChassisFor), with the friction of the type on the road at its temperature
// (src/tyres/grip.ts). Pure, the page draws it and the tests read it.

import { carBodyById } from '../../data/car-bodies.ts';
import { Celsius, G, Metres, Radians, Seconds, kmhToMps, type FrictionCoefficient, type MetresPerS, type MetresPerS2, type Newtons } from '../../shared/units.ts';
import { axleGripLimit, gripChassisFor, newAxleGrip, onSurface, steadyLimits, type GripChassis } from '../../suspension/lap.ts';
import { surfaceGrip, surfaceShare, treadTemperature } from '../../tyres/grip.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import { lateralPeakN } from '../../vehicle/tyre.ts';
import { TYRES, type TyreId } from '../../vehicle/vehicle.ts';
import { COMPARE_CARS, speedOf, TEMPERATURE, type CompareState } from './state.ts';

/** The bend, m: its radius, the straight before it and after it, and half the width of a lane's road. */
export const BEND = { radius: Metres(60), turn: Radians((75 * Math.PI) / 180), lead: Metres(8), tail: Metres(8), halfRoad: Metres(2.75) } as const;
/** The car's outer wheels are over the edge once its middle is this far off the lane's middle: half the road less half a track. */
export const LEAVES_AT_M = Metres(BEND.halfRoad - 0.8);
/** How long a car goes on over the grass before the picture stops it, s. Nothing here models the grass. */
const RUN_OUT_S = Seconds(0.55);
/** On the grass it is stopped before it reaches the next lane. */
const RUN_OUT_TO_M = Metres(4.2);

/** What stops a road's temperature from going where the visitor asked: melting snow and ice, and water that freezes. */
const ROAD_LIMITS: Readonly<Record<RoadSurfaceId, { min: number; max: number }>> = {
  dry: TEMPERATURE,
  // Below this a wet road is an icy one, salted or not [estimate].
  wet: { min: -5, max: TEMPERATURE.max },
  snow: { min: TEMPERATURE.min, max: 0 },
  ice: { min: TEMPERATURE.min, max: 0 },
};

export const roadTemperature = (surface: RoadSurfaceId, asked: Celsius): Celsius => {
  const { min, max } = ROAD_LIMITS[surface];
  return Celsius(Math.min(max, Math.max(min, asked)));
};

/** A wheel's friction circle and what the bend at this speed asks of it, front left and right, rear left and right. */
export interface WheelAsk {
  readonly holds: Newtons;
  readonly asked: Newtons;
}

/** How a lane ends: in it, wide of it but on its road, or on the grass. */
export type Outcome = 'holds' | 'wide' | 'leaves';

export interface Lane {
  readonly type: TyreId;
  readonly friction: FrictionCoefficient;
  /** The most the whole car holds in a steady turn. */
  readonly limit: MetresPerS2;
  /** The speed it would still hold this bend at. */
  readonly limitSpeed: MetresPerS;
  readonly outcome: Outcome;
  /** Of the arc the car makes: the bend's own, or the tightest its tyres allow. */
  readonly radius: Metres;
  /** How far off its lane it comes out, or stands. */
  readonly offset: Metres;
  /** From the start of the picture until it stands or is through. */
  readonly ends: Seconds;
  /** When its wheels leave the road; null while they do not. */
  readonly leaves: Seconds | null;
  readonly wheels: readonly [WheelAsk, WheelAsk, WheelAsk, WheelAsk];
}

export interface Comparison {
  readonly state: CompareState;
  /** Of the road, as far as this surface goes. */
  readonly road: Celsius;
  readonly speed: MetresPerS;
  /** What the bend asks at this speed. */
  readonly asked: MetresPerS2;
  readonly lanes: readonly Lane[];
  /** The longest lane's end. */
  readonly ends: Seconds;
}

/** A car's place on the plan, m from the bend's centre: x along the picture, y away from the centre, the heading clockwise from x. */
export interface Place {
  x: Metres;
  y: Metres;
  heading: Radians;
}

export const newPlace = (): Place => ({ x: Metres(0), y: Metres(0), heading: Radians(0) });

/** The bend turns from half its angle up to half of it down, so that it lies level in the picture. */
const HALF = BEND.turn / 2;
const pathLength = (radius: Metres): Metres => (BEND.lead + radius * BEND.turn + BEND.tail) as Metres;

/** The place `s` metres into the arc of `radius` that leaves the bend's own circle where the bend begins. */
export function placeOnPath(radius: Metres, s: Metres, out: Place = newPlace()): Place {
  // The arc's centre stands further along the same radius the bigger the arc is.
  const off = radius - BEND.radius;
  const along = Math.min(Math.max(0, s - BEND.lead), radius * BEND.turn);
  const straight = s < BEND.lead ? s - BEND.lead : Math.max(0, s - BEND.lead - radius * BEND.turn);
  const at = -HALF + along / radius;
  out.x = (off * Math.sin(HALF) + radius * Math.sin(at) + straight * Math.cos(at)) as Metres;
  out.y = (-off * Math.cos(HALF) + radius * Math.cos(at) - straight * Math.sin(at)) as Metres;
  out.heading = at as Radians;
  return out;
}

/** How far a place is from the middle of its lane, outwards. */
export function offsetOf({ x, y }: Place): Metres {
  const at = Math.atan2(x, y);
  // Beyond either end of the bend the lane runs straight on.
  if (Math.abs(at) > HALF) return (Math.abs(x) * Math.sin(HALF) + y * Math.cos(HALF) - BEND.radius) as Metres;
  return (Math.hypot(x, y) - BEND.radius) as Metres;
}

/** Where on the path the car's wheels leave its road, m; null while they do not. */
function leavesAt(radius: Metres): Metres | null {
  if (radius - BEND.radius <= LEAVES_AT_M) return null;
  // The offset only grows along the path.
  let low: number = BEND.lead;
  let high: number = pathLength(radius);
  const place = newPlace();
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (offsetOf(placeOnPath(radius, mid as Metres, place)) < LEAVES_AT_M) low = mid;
    else high = mid;
  }
  return high as Metres;
}

/** How far a car goes over the grass: a moment more, but not into the next lane. */
function runOut(radius: Metres, from: Metres, speed: MetresPerS): Metres {
  const end = Math.min(pathLength(radius), from + speed * RUN_OUT_S);
  const place = newPlace();
  let s: number = from;
  while (s < end && offsetOf(placeOnPath(radius, (s + 0.25) as Metres, place)) < RUN_OUT_TO_M) s += 0.25;
  return Math.max(0.5, s - from) as Metres;
}

/** The metres a lane's car has gone at `time`: at its speed, then braked to a stop over the grass. */
export function distanceAt(lane: Lane, speed: MetresPerS, time: Seconds): Metres {
  const t = Math.min(Math.max(0, time), lane.ends);
  if (lane.leaves === null || t <= lane.leaves) return (speed * t) as Metres;
  const since = t - lane.leaves;
  // An even stop takes twice as long as the same way at full speed.
  return (speed * lane.leaves + speed * since * (1 - since / (2 * (lane.ends - lane.leaves)))) as Metres;
}

/** Fitting a car's tyres takes milliseconds and depends on neither the road nor the speed: each pair is fitted once. */
const fitted = new Map<string, GripChassis>();

function chassisOn(carId: string, type: TyreId): GripChassis {
  const key = `${carId} ${type}`;
  let gc = fitted.get(key);
  if (!gc) fitted.set(key, (gc = gripChassisFor(carBodyById(carId)!, TYRES[type])));
  return gc;
}

/** Fits every car on these types ahead, one pair a call, so that choosing another car costs no more than a slider; true once all are. */
export function fitAhead(types: readonly TyreId[]): () => boolean {
  const pairs = COMPARE_CARS.flatMap((car) => types.map((type) => [car.id, type] as const));
  let next = 0;
  return () => {
    const pair = pairs[next++];
    if (pair) chassisOn(...pair);
    return next >= pairs.length;
  };
}

/** The steady limit scales almost as the friction does, but the load a wheel carries bends it: each road is solved. */
function laneOf(state: CompareState, type: TyreId, road: Celsius, speed: MetresPerS): Lane {
  const tread = treadTemperature(state.surface, road);
  const gc = onSurface(chassisOn(state.car, type), surfaceShare(type, state.surface, tread));
  const limit = steadyLimits(gc).skidpad as MetresPerS2;
  const asked = (speed ** 2 / BEND.radius) as MetresPerS2;
  const holds = asked <= limit;
  const radius = holds ? BEND.radius : ((speed ** 2 / limit) as Metres);
  const leave = holds ? null : leavesAt(radius);
  const length = leave === null ? pathLength(radius) : leave;
  const grass = leave === null ? Metres(0) : runOut(radius, leave, speed);
  const place = placeOnPath(radius, (length + grass) as Metres);
  return {
    type,
    friction: surfaceGrip(type, state.surface, tread),
    limit,
    limitSpeed: Math.sqrt(limit * BEND.radius) as MetresPerS,
    outcome: holds ? 'holds' : leave === null ? 'wide' : 'leaves',
    radius,
    offset: Math.max(0, offsetOf(place)) as Metres,
    ends: (length / speed + (2 * grass) / speed) as Seconds,
    leaves: leave === null ? null : ((leave / speed) as Seconds),
    wheels: wheelsOf(gc, asked, Math.min(asked, limit) as MetresPerS2),
  };
}

/** Each wheel's circle at the load the turn it makes puts on it, and its part of the side force the bend asks for. */
function wheelsOf(gc: GripChassis, asked: MetresPerS2, held: MetresPerS2): Lane['wheels'] {
  const grip = axleGripLimit(gc, 0, 0, held, G, newAxleGrip());
  // The car turns right: its left wheels are the outer ones.
  const [outF, inF, outR, inR] = outerFirst(grip.fz);
  const wheel = (fz: Newtons, axle: 0 | 1): WheelAsk => {
    const holds = lateralPeakN(gc.tyres[axle].set, fz);
    const share = axle === 0 ? gc.frontShare : 1 - gc.frontShare;
    // The axle's side force divides as the peaks do: both wheels are at the same share of their circles.
    return { holds: holds as Newtons, asked: ((gc.massKg * asked * share * holds) / grip.lateralN[axle]) as Newtons };
  };
  return [wheel(outF, 0), wheel(inF, 0), wheel(outR, 1), wheel(inR, 1)];
}

/** The loads with the more loaded wheel of each axle first, whichever way the core turned the car. */
const outerFirst = (fz: ArrayLike<number>): readonly [Newtons, Newtons, Newtons, Newtons] => [
  Math.max(fz[0]!, fz[1]!) as Newtons, Math.min(fz[0]!, fz[1]!) as Newtons, Math.max(fz[2]!, fz[3]!) as Newtons, Math.min(fz[2]!, fz[3]!) as Newtons,
];

export function compare(state: CompareState): Comparison {
  const road = roadTemperature(state.surface, state.temperature);
  const speed = kmhToMps(speedOf(state));
  const lanes = state.types.map((type) => laneOf(state, type, road, speed));
  return { state, road, speed, asked: (speed ** 2 / BEND.radius) as MetresPerS2, lanes, ends: Math.max(...lanes.map((lane) => lane.ends)) as Seconds };
}

/** The lane that holds best. */
export const best = (c: Comparison): Lane => c.lanes.reduce((a, b) => (b.limit > a.limit ? b : a));

/**
 * The road temperature at which `cold` and `warm` change places on a surface, to the nearest degree: colder than that
 * `cold` holds more. Null where one of the two is ahead over the whole range.
 */
export function crossing(cold: TyreId, warm: TyreId, surface: RoadSurfaceId): Celsius | null {
  const { min, max } = ROAD_LIMITS[surface];
  const lead = (road: number): number => {
    const tread = treadTemperature(surface, Celsius(road));
    return surfaceGrip(cold, surface, tread) - surfaceGrip(warm, surface, tread);
  };
  if (lead(min) <= 0 || lead(max) > 0) return null;
  let road: number = max;
  while (lead(road - 1) <= 0) road--;
  return Celsius(lead(road - 1) < -lead(road) ? road - 1 : road);
}
