// What the page of the stopping distance compares (#/brakes/stop): four lanes under one speed, reaction and road. A lane
// is a car with a record of its brakes, and what it has of its own over what all four share: its tyres, its road, whether
// its ABS works, whether ten stops came before, and which of its record's brakes it wears. So the four may be four cars,
// or one car four times over with one thing changed. Pure: the address carries it and the tests move every control.
//
// The address: `c` the lanes, a car's id with its own choices behind dots (bmw-m3-e30.semi.ice.noabs.hot); `t` and `g`
// the tyres and the road of all four, so another section links here with them alone; `b` the rest of what they share, as
// JSON in base64url like the other pages of the brakes. Tyres and roads are listed from the shared tables: one that the
// tyres' section adds appears here by itself.

import { tyreGrip } from '../../../brakes/grip.ts';
import type { MeasuredStop } from '../../../brakes/record.ts';
import { Kmh, S } from '../../../brakes/units.ts';
import { tailLimitG } from '../../../data/brake-cars.ts';
import { BRAKE_PAGE_CAR } from '../../../data/brake-links.ts';
import { BRAKE_RECORDS, brakesOf } from '../../../data/brake-records.ts';
import type { StopRequest } from '../../../data/brake-stops.ts';
import { BRAKE_PAGES } from '../../../data/brakes.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { fromBase64Url, toBase64Url } from '../../../shared/base64url.ts';
import { formatRoute } from '../../../shell/routes.ts';
import { G } from '../../../vehicle/constants.ts';
import { SURFACE_IDS, type SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { tyresOf } from '../setup.ts';

export const LANES = 4;

/** What a lane may have of its own; what is left out is as for all four. */
export interface LaneChoice {
  car: string;
  tyre?: TyreId;
  surface?: SurfaceId;
  abs?: boolean;
  hot?: boolean;
  /** Others of the car's brakes (BrakeOption.id). */
  option?: string;
}

export interface Comparison {
  speedKmh: Kmh;
  reactionS: S;
  surface: SurfaceId;
  /** Null: each car on its own. */
  tyre: TyreId | null;
  /** False switches it off in every car that has one. */
  abs: boolean;
  /** After ten stops. */
  hot: boolean;
  lanes: readonly LaneChoice[];
}

/** A lane with everything settled: what its run is asked with. */
export interface Lane {
  car: string;
  tyre: TyreId;
  surface: SurfaceId;
  /** Whether an ABS works in it: never in a car without. */
  abs: boolean;
  hot: boolean;
  option: string | null;
}

export const SPEED = { min: 30, max: 200, step: 1 } as const;
export const REACTION = { min: 0.7, max: 2.5, step: 0.05 } as const;

/**
 * How long drivers take to press: a driver who waits for it, one who does not, and one before whom something jumps out
 * (Green, 2000), and what roads are laid out for (AASHTO). docs/research/brakes.md, 8; secondary sources.
 */
export const REACTION_MARKS = [
  { id: 'expected', s: 0.7 },
  { id: 'unexpected', s: 1.25 },
  { id: 'sudden', s: 1.5 },
  { id: 'design', s: 2.5 },
] as const;
export type ReactionMark = (typeof REACTION_MARKS)[number]['id'];

export const STOP_CARS: readonly string[] = BRAKE_RECORDS.map((r) => r.car);

/** The tyres a car stands on until somebody changes them: those its page of the section opens on. */
export const ownTyre = (car: string): TyreId => BRAKE_PAGES.find((p) => p.car === car)?.balance?.tyre ?? carBodyById(car)!.tyre.id;

/** A type picked for a road that does not know it: every one loses the same share there. The street tyre stands for them all in the comparison of roads. */
export const roadIgnoresTyre = ({ car, tyre, surface }: Pick<Lane, 'car' | 'tyre' | 'surface'>): boolean => surface !== 'dry' && tyre !== 'street' && tyre !== ownTyre(car);

/** Every tyre a lane may have. */
export const laneTyres = (car: string): readonly TyreId[] => tyresOf(ownTyre(car));

const ALL_TYRES: readonly TyreId[] = [...new Set(STOP_CARS.flatMap((car) => [...laneTyres(car)]))];

/** What all four may stand on together: the shared list, the old cars' own tyres after it. */
export const sharedTyres = (): readonly TyreId[] => ALL_TYRES;

export const hasAbs = (car: string): boolean => brakesOf(car)!.spec.abs;
export const optionsOf = (car: string): readonly string[] => brakesOf(car)!.options.map((o) => o.id);

// ---- The prepared comparisons, which ItemNav and ← → walk

export type PresetId = 'cars' | 'tyres' | 'abs' | 'heat' | 'roads';

export interface Preset {
  id: PresetId;
  /** What a comparison is about is written into every lane: it stands whatever all four share. */
  lanes: readonly LaneChoice[];
  /** The speed that shows it best, where it is not the page's own. */
  speedKmh?: Kmh;
}

const M3 = BRAKE_PAGE_CAR.floating;
const GT4 = BRAKE_PAGE_CAR.fixed;
const TESLA = BRAKE_PAGE_CAR.blended;

export const PRESETS: readonly Preset[] = [
  { id: 'cars', lanes: STOP_CARS.slice(0, LANES).map((car) => ({ car })) },
  { id: 'tyres', lanes: laneTyres(M3).slice(0, LANES).map((tyre) => ({ car: M3, tyre })) },
  { id: 'abs', lanes: [GT4, M3].flatMap((car) => [{ car, abs: true }, { car, abs: false }]) },
  { id: 'heat', lanes: [M3, TESLA].flatMap((car) => [{ car, hot: false }, { car, hot: true }]) },
  // From 100 km/h the car on the ice would take half a minute and half a kilometre.
  { id: 'roads', lanes: SURFACE_IDS.slice(0, LANES).map((surface) => ({ car: M3, tyre: 'street', surface })), speedKmh: Kmh(50) },
];

export const DEFAULT_SPEED = Kmh(100);
export const DEFAULT_COMPARISON: Comparison = {
  speedKmh: DEFAULT_SPEED, reactionS: S(1.25), surface: 'dry', tyre: null, abs: true, hot: false, lanes: PRESETS[0]!.lanes,
};

const laneKey = (l: LaneChoice): string => laneCode(l);
const lanesKey = (lanes: readonly LaneChoice[]): string => lanes.map(laneKey).join();

/** The prepared comparison the lanes come out as under what all four share, or null once the visitor has made one of their own. */
export function presetOf(c: Comparison): Preset | null {
  const settled = (of: Comparison): string => JSON.stringify(lanesOf(of));
  return PRESETS.find((p) => settled({ ...c, lanes: p.lanes }) === settled(c)) ?? null;
}

/** The lanes of a preset under what the visitor has set for all four; its speed, unless they have chosen one. */
export function withPreset(c: Comparison, preset: Preset): Comparison {
  const was = presetOf(c)?.speedKmh ?? DEFAULT_SPEED;
  return clampComparison({ ...c, lanes: preset.lanes, speedKmh: c.speedKmh === was ? (preset.speedKmh ?? DEFAULT_SPEED) : c.speedKmh });
}

/** The neighbours of the comparison in the list; one the visitor made stands before the first. */
export function presetWalk(c: Comparison): { prev: Preset; next: Preset } {
  const n = PRESETS.length;
  const at = PRESETS.indexOf(presetOf(c)!);
  return at < 0 ? { prev: PRESETS[n - 1]!, next: PRESETS[0]! } : { prev: PRESETS[(at + n - 1) % n]!, next: PRESETS[(at + 1) % n]! };
}

// ---- Changes

/** A change for all four: whatever a lane had of its own there gives way. */
export function editShared(c: Comparison, change: Partial<Omit<Comparison, 'lanes'>>): Comparison {
  const lanes = c.lanes.map((lane) => {
    const next = { ...lane };
    for (const key of ['tyre', 'surface', 'abs', 'hot'] as const) if (key in change) delete next[key];
    return next;
  });
  return clampComparison({ ...c, ...change, lanes });
}

/** A change of one lane; a value that is as for all four is no longer its own. Another car comes with its own brakes. */
export function editLane(c: Comparison, index: number, change: Partial<LaneChoice>): Comparison {
  const lanes = c.lanes.map((lane, i) => {
    if (i !== index) return lane;
    const next = { ...lane, ...change };
    if (change.car !== undefined && change.car !== lane.car) delete next.option;
    return next;
  });
  return clampComparison({ ...c, lanes });
}

const within = (value: number, { min, max, step }: { min: number; max: number; step: number }): number =>
  Number(Math.min(max, Math.max(min, Math.round(value / step) * step)).toFixed(3));

/** A comparison from anywhere, a link included, with only what the page can show; the rest as the page opens. */
export function clampComparison(asked: { readonly [K in keyof Comparison]?: unknown }): Comparison {
  const d = DEFAULT_COMPARISON;
  const number = (value: unknown, or: number, range: typeof SPEED | typeof REACTION): number => (typeof value === 'number' && Number.isFinite(value) ? within(value, range) : or);
  const shared = {
    speedKmh: Kmh(number(asked.speedKmh, d.speedKmh, SPEED)),
    reactionS: S(number(asked.reactionS, d.reactionS, REACTION)),
    surface: SURFACE_IDS.includes(asked.surface as SurfaceId) ? (asked.surface as SurfaceId) : d.surface,
    tyre: sharedTyres().includes(asked.tyre as TyreId) ? (asked.tyre as TyreId) : null,
    abs: asked.abs !== false,
    hot: asked.hot === true,
  };
  const given = (Array.isArray(asked.lanes) ? (asked.lanes as unknown[]) : []).filter((l): l is LaneChoice => typeof l === 'object' && l !== null && STOP_CARS.includes((l as LaneChoice).car)).slice(0, LANES);
  // Fewer cars than lanes: the others of the site stand beside them.
  const rest = STOP_CARS.filter((car) => !given.some((l) => l.car === car)).map((car): LaneChoice => ({ car }));
  const lanes = [...given, ...rest, ...STOP_CARS.map((car): LaneChoice => ({ car }))].slice(0, LANES);
  return { ...shared, lanes: lanes.map((lane) => clampLane(lane, shared)) };
}

function clampLane(lane: LaneChoice, shared: Omit<Comparison, 'lanes'>): LaneChoice {
  const { car, tyre, surface, abs, hot, option } = lane;
  const out: LaneChoice = { car };
  const common = shared.tyre ?? ownTyre(car);
  if (tyre !== undefined && tyre !== common && (laneTyres(car).includes(tyre) || sharedTyres().includes(tyre))) out.tyre = tyre;
  if (surface !== undefined && surface !== shared.surface && SURFACE_IDS.includes(surface)) out.surface = surface;
  if (typeof abs === 'boolean' && abs !== shared.abs && hasAbs(car)) out.abs = abs;
  if (typeof hot === 'boolean' && hot !== shared.hot) out.hot = hot;
  if (option !== undefined && optionsOf(car).includes(option)) out.option = option;
  return out;
}

export function laneOf(c: Comparison, index: number): Lane {
  const lane = c.lanes[index]!;
  return {
    car: lane.car,
    tyre: lane.tyre ?? c.tyre ?? ownTyre(lane.car),
    surface: lane.surface ?? c.surface,
    abs: hasAbs(lane.car) && (lane.abs ?? c.abs),
    hot: lane.hot ?? c.hot,
    option: lane.option ?? null,
  };
}

export const lanesOf = (c: Comparison): Lane[] => c.lanes.map((_, i) => laneOf(c, i));

/** Whether nothing is compared: a choice for all four has left them the same. */
export const allAlike = (lanes: readonly Lane[]): boolean => new Set(lanes.map((l) => JSON.stringify(l))).size === 1;

// ---- The address

/** The words behind a car's id; they and the ids of tyres, roads and brakes are all different. */
const WORDS = { abs: 'abs', noabs: 'noabs', hot: 'hot', cold: 'cold' } as const;

function laneCode({ car, tyre, surface, abs, hot, option }: LaneChoice): string {
  const own = [tyre, surface, abs === undefined ? undefined : abs ? WORDS.abs : WORDS.noabs, hot === undefined ? undefined : hot ? WORDS.hot : WORDS.cold, option];
  return [car, ...own.filter((x) => x !== undefined)].join('.');
}

function readLane(code: string): LaneChoice {
  const [car, ...words] = code.split('.');
  const lane: LaneChoice = { car: car! };
  for (const word of words) {
    if (word === WORDS.abs || word === WORDS.noabs) lane.abs = word === WORDS.abs;
    else if (word === WORDS.hot || word === WORDS.cold) lane.hot = word === WORDS.hot;
    else if (SURFACE_IDS.includes(word as SurfaceId)) lane.surface = word as SurfaceId;
    else if (sharedTyres().includes(word as TyreId)) lane.tyre = word as TyreId;
    else lane.option = word;
  }
  return lane;
}

/** What `b` carries, under the names it has in a link. */
interface SharedCode {
  v?: number;
  r?: number;
  abs?: boolean;
  hot?: boolean;
}

function readShared(code: string | undefined): SharedCode {
  if (!code) return {};
  try {
    const read: unknown = JSON.parse(fromBase64Url(code));
    return typeof read === 'object' && read !== null ? (read as SharedCode) : {};
  } catch {
    // A link cut short or mistyped opens the page as it is.
    return {};
  }
}

/** The comparison an address asks for. A visitor who came from a car finds it among the lanes: in the first, unless the page opens with it. */
export function comparisonFromQuery(query: Readonly<Record<string, string>>): Comparison {
  const { v, r, abs, hot } = readShared(query.b);
  const from = query.car !== undefined && !DEFAULT_COMPARISON.lanes.some((l) => l.car === query.car) ? [{ car: query.car }] : [];
  const lanes = query.c ? query.c.split(',').map(readLane) : from;
  const c = clampComparison({ speedKmh: v, reactionS: r, surface: query.g, tyre: query.t, abs, hot, lanes });
  // Without a speed the link has the one of its own comparison.
  return v === undefined ? { ...c, speedKmh: presetOf(c)?.speedKmh ?? c.speedKmh } : c;
}

export type StopQuery = Record<'b' | 'c' | 't' | 'g', string | null>;

/** The keys of the address for a comparison: null for what is as the page opens. */
export function comparisonQuery(c: Comparison): StopQuery {
  const d = DEFAULT_COMPARISON;
  const code: SharedCode = {
    ...(c.speedKmh === (presetOf(c)?.speedKmh ?? d.speedKmh) ? {} : { v: c.speedKmh }),
    ...(c.reactionS === d.reactionS ? {} : { r: c.reactionS }),
    ...(c.abs ? {} : { abs: false }),
    ...(c.hot ? { hot: true } : {}),
  };
  return {
    b: Object.keys(code).length ? toBase64Url(JSON.stringify(code)) : null,
    c: lanesKey(c.lanes) === lanesKey(d.lanes) ? null : c.lanes.map(laneCode).join(),
    t: c.tyre,
    g: c.surface === d.surface ? null : c.surface,
  };
}

export function stopHref(c: Comparison): string {
  const query = Object.fromEntries(Object.entries(comparisonQuery(c)).filter((e): e is [string, string] => e[1] !== null));
  return formatRoute({ section: 'brakes', page: 'stop', path: [], query });
}

// ---- What the lanes ask of the models

/** The request of a lane's stop (src/data/brake-stops.ts). The reaction is not in it: at a held speed it is v·t. */
export const requestOf = (lane: Lane, speedKmh: Kmh): StopRequest => ({
  car: lane.car, tyre: lane.tyre, surface: lane.surface, fromKmh: speedKmh, ...(hasAbs(lane.car) ? { electronics: lane.abs } : {}), ...(lane.option === null ? {} : { option: lane.option }),
});

/** Where the driver of a lane without ABS stops pressing harder, g, so that the tail stays down; null for all but a short and tall car. */
export const tailLimitOf = (lane: Lane): number | null => (lane.abs ? null : tailLimitG(carBodyById(lane.car)!, lane.tyre, lane.surface));

/** About how far a lane brakes, m, before its run has come: the tyres' μ all the way. Only the scale of the picture takes it. */
export function roughBrakingM(lane: Lane, speedKmh: Kmh): number {
  const grip = tyreGrip(carBodyById(lane.car)!, lane.tyre, lane.surface);
  return (speedKmh / 3.6) ** 2 / (2 * G * (lane.abs ? grip.mu : (tailLimitOf(lane) ?? grip.slideMu)));
}

/** The stops somebody measured under the very conditions of a lane: speed, tyres, brakes, a dry road, a working ABS, no row of stops before. */
export function measuredFor(lane: Lane, speedKmh: Kmh): MeasuredStop[] {
  if (lane.hot || lane.surface !== 'dry' || lane.abs !== hasAbs(lane.car)) return [];
  return brakesOf(lane.car)!.measured.filter((m) => Math.round(m.fromKmh) === speedKmh && m.stop !== 'warm' && m.option === lane.option && (m.kind ?? ownTyre(lane.car)) === lane.tyre);
}
