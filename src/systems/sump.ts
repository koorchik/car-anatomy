// The oil pan and where the oil is drawn from. panShape is the one place that says how deep the pan is, where its
// well and pickup are and what a track pan or a dry sump adds; the 3D model, the oil layer and the oil-on-track
// physics all read it. Scene units (1 = 100 mm, so 1 unit³ = 1 litre), in the engine's own frame (kinematics.ts:
// crank on Z, front +Z, Y up). Rules and their status: docs/lubrication-model.md.

import type { Engine } from '../engine/kinematics.ts';
import { systemsOf, type SumpKind, type SystemsSpec } from '../engine/systems-spec.ts';
import { type Litres, type Millimetres, SCENE_PER_MM, SceneUnits } from '../shared/units.ts';
import type { EngineMount } from '../vehicle/vehicle.ts';
import { fixedOilL } from './oil-capacity.ts';
import { fourStrokeLitres } from './size.ts';

export interface PanDims {
  /** Half width across the engine. */
  halfW: number;
  /** Top of the pan body, and the flange lip above it. */
  top: number;
  lip: number;
  /** Lowest point of the pan: the floor of its well. */
  bottom: number;
  depth: number;
  zMin: number;
  zMax: number;
  /** Corner radius of the section. */
  round: number;
  /** A boxer's pan between the banks. */
  flat: boolean;
}

/** Where the deep part of a wet pan sits, in the car's terms: under the front, the middle or the rear of the engine. */
export type WellPlace = 'front' | 'middle' | 'rear';
export const WELL_PLACES: readonly WellPlace[] = ['front', 'middle', 'rear'];

/** A rectangle of the pan's plan, engine frame. */
export interface PanRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface PanShape extends PanDims {
  kind: SumpKind;
  place: WellPlace;
  /** Oil level of a full engine at rest, all its oil drained down: below the counterweights' orbit. */
  yFull: SceneUnits;
  /** Floor of the shallow shelves either side of the well. Equal to yFloor on a dry sump. */
  yShelf: SceneUnits;
  /** Floor of the well, the pan's lowest point. */
  yFloor: SceneUnits;
  well: PanRect;
  /**
   * The compartment round the pickup: the well itself on a factory pan (its low baffles are the step to the shelves),
   * a box with trap doors and a lid on a track pan. Null on a dry sump.
   */
  box: (PanRect & { top: number }) | null;
  /** Oil in the pan of a full engine at rest: the capacity less what stays in the filter and galleries. */
  panOilL: Litres;
  /** Pickup screen: centre in plan, bottom of its bell, radius and bell height. Null on a dry sump. */
  pickup: { x: SceneUnits; z: SceneUnits; y: SceneUnits; radius: SceneUnits; bell: SceneUnits; tube: SceneUnits } | null;
  /** Scavenge pickups of a dry sump along its floor. */
  scavenge: Array<{ x: number; z: number }>;
  /** Crank axis to the pan's lowest point: how high the engine must sit. NaN on a rotary. */
  crankHeightMm: Millimetres;
}

/** @source lubrication/pan-size */
const isFlat = (engine: Engine): boolean => engine.banks.length === 2 && Math.abs(engine.banks[0]!.alpha - engine.banks[1]!.alpha) > 150;

/** Counterweights clear the oil of a full engine by this much (estimate). @source lubrication/pan-size */
export const FULL_CLEARANCE = 25 * SCENE_PER_MM;
/** A full engine has this much oil over its shelves, in bores (estimate). @source lubrication/pan-size */
export const SHELF_OIL = 0.15;
/** Well length (longitudinal) or width (transverse, well to one side) as a share of the pan (estimate). @source lubrication/pan-well */
export const WELL_SHARE = 0.5;
/** @source lubrication/pan-well */
export const SIDE_WELL_SHARE = 0.6;
/** Longest well, in bores, and deepest before it spreads over the shelves (estimates). @source lubrication/pan-well */
export const WELL_BORES = 2.6;
/** @source lubrication/pan-well */
export const WELL_DEPTH_BORES = 1.3;
/**
 * Shallowest a well of that size may be, in bores, and the shortest it may then become, as a share of the pan
 * (estimates). A maker who fills a long engine with little oil gathers it in a compact well; spread over half the pan
 * it would run off the pickup at the first hard braking, which no production engine does on road tyres.
 * @source lubrication/pan-well
 */
export const WELL_SHALLOW_BORES = 1;
/** @source lubrication/pan-well */
export const WELL_LEAST_SHARE = 0.25;
/** Track pan box round the pickup, as shares of the well, and how far its lid stands over the full level. @source lubrication/track-box */
export const BOX_SHARE = { x: 0.7, z: 0.6 };
/** @source lubrication/track-box */
export const BOX_LID = 15 * SCENE_PER_MM;
/** Gap between screen and floor: "the target gap is about 3/8 inch" (EngineLabs). @source lubrication/pickup-gap */
export const PICKUP_GAP = 9.5 * SCENE_PER_MM;
/** @source lubrication/pickup-size */
export const PICKUP_BELL = SceneUnits(15 * SCENE_PER_MM);
/**
 * Half width of a boxer's wet pan, in crankcase radii (estimate). Wider pans would sit the engine lower, but the well
 * spans the pan, so a wider one is shallower and gives the oil up sooner in a corner: 1.5 radii takes the EJ257's floor
 * from 213 to 171 mm under the crank and has it starve a litre short on street tyres. A narrow sump in a wide pan, as
 * real boxers have, is beyond the schematic pan.
 * @source lubrication/pan-size
 */
export const BOXER_PAN_SPREAD = 1;
/** Top of a scavenge pickup's bell over the floor of a dry sump's pan. @source lubrication/dry-pan */
export const SCAVENGE_BELL = SceneUnits(0.06);
/** A dry sump's pan floor under the full level. @source lubrication/dry-pan */
const DRY_FLOOR = 30 * SCENE_PER_MM;

export interface PanOptions {
  /** Where the well sits in the car. Default: middle. */
  place?: WellPlace;
  /** How the engine sits in the car: decides which end of the pan is the car's front. Default: longitudinal, facing forward. */
  mount?: EngineMount;
  /** Oil capacity, litres. Default: the systems' own. */
  oilL?: number;
}

const DEFAULT_MOUNT: EngineMount = { axis: 'longitudinal', front: 'forward', position: 'front' };

/** @source lubrication/rotary-pan */
function wankelShape(engine: Engine, kind: SumpKind): PanShape {
  const layout = engine.spec.layout;
  if (layout.kind !== 'wankel') throw new Error('not a rotary');
  const R = layout.R * SCENE_PER_MM;
  const e = layout.e * SCENE_PER_MM;
  const width = layout.width * SCENE_PER_MM;
  const pitch = width + 22 * SCENE_PER_MM;
  const ends = ((layout.rotors - 1) / 2) * pitch + width / 2 + 0.1;
  const tall = (R + e) * 1.28;
  const top = -tall - 0.02;
  const depth = R * 0.55;
  const halfW = R * 1.32 * 0.9;
  const bottom = (top - depth) as SceneUnits;
  const rect = { x0: -halfW, x1: halfW, z0: -ends, z1: ends };
  const yFull = (bottom + depth * 0.45) as SceneUnits;
  return {
    halfW, top, lip: 0.02, bottom, depth, zMin: -ends, zMax: ends, round: R * 0.12, flat: false,
    kind, place: 'middle', yFull, yShelf: bottom, yFloor: bottom, well: rect, box: null,
    panOilL: (2 * halfW * 2 * ends * (yFull - bottom)) as Litres,
    pickup: { x: 0 as SceneUnits, z: (ends * 0.56) as SceneUnits, y: (bottom + depth * 0.12 - PICKUP_BELL / 2) as SceneUnits, radius: (0.2 * R) as SceneUnits, bell: PICKUP_BELL, tube: 0.03 as SceneUnits },
    scavenge: [],
    crankHeightMm: Number.NaN as Millimetres,
  };
}

/** The pan of this engine with this sump and oil. @source lubrication/pan-size, lubrication/pan-well, lubrication/pickup-size, lubrication/dry-pan */
export function panShape(engine: Engine, systems: SystemsSpec, o: PanOptions = {}): PanShape {
  const kind = systems.sump;
  if (engine.spec.layout.kind === 'wankel') return wankelShape(engine, kind);
  const b = engine.spec.bore * SCENE_PER_MM;
  const r = engine.r * SCENE_PER_MM;
  const crankcaseR = r + b * 0.55;
  const flat = isFlat(engine);
  const dry = kind === 'dry';
  // A boxer's flange sits low between the banks. Its wet pan spreads under the cylinders, clear of the heads.
  const halfW = flat ? (dry ? crankcaseR * 0.6 : Math.min(BOXER_PAN_SPREAD * crankcaseR, engine.deck * SCENE_PER_MM - 0.5 * crankcaseR)) : crankcaseR * 0.93;
  const top = flat ? -crankcaseR * 0.86 : -crankcaseR * 0.42;
  const length = (engine.zMax - engine.zMin) * SCENE_PER_MM + b * 0.2;
  const zMid = ((engine.zMax + engine.zMin) / 2) * SCENE_PER_MM;
  const zMin = zMid - length * 0.48;
  const zMax = zMid + length * 0.48;
  // Counterweight orbit as safeCounterweight draws it, less the clearance; at least a fifth of a bore under the flange.
  const yFull = Math.min(-(r + 0.3 * b) - FULL_CLEARANCE, top - 0.2 * b) as SceneUnits;
  const litres = fourStrokeLitres(engine);
  const oilL = o.oilL ?? systems.oilL;
  const panOilL = Math.max(0.3, oilL - fixedOilL(litres)) as Litres;
  const place = o.place ?? systems.well?.place ?? 'middle';
  const W = 2 * halfW;
  const L = zMax - zMin;
  const base = { halfW, top, lip: b * 0.08, zMin, zMax, round: b * 0.12, flat, kind, place, panOilL };

  if (dry) {
    const yFloor = (yFull - DRY_FLOOR) as SceneUnits;
    const rect = { x0: -halfW, x1: halfW, z0: zMin, z1: zMax };
    return {
      ...base,
      bottom: yFloor,
      depth: top - yFloor,
      yFull,
      yShelf: yFloor,
      yFloor,
      well: rect,
      box: null,
      pickup: null,
      scavenge: [0.15, 0.5, 0.85].map((share) => ({ x: 0, z: zMin + share * L })),
      crankHeightMm: (-yFloor / SCENE_PER_MM) as Millimetres,
    };
  }

  // The car's forward direction in the engine frame decides which end of the pan is the front.
  const mount = o.mount ?? (systems.well ? { ...DEFAULT_MOUNT, front: systems.well.front } : DEFAULT_MOUNT);
  const fwdZ = mount.front === 'forward' ? 1 : mount.front === 'rearward' ? -1 : 0;
  const fwdX = mount.front === 'right' ? 1 : mount.front === 'left' ? -1 : 0;
  const toward = place === 'front' ? 1 : place === 'rear' ? -1 : 0;
  const sideways = toward !== 0 && fwdZ === 0;
  /** The well as a share of the pan's length (or, to one side of a transverse engine, of its width). */
  const wellRect = (share: number): PanRect => {
    if (!sideways) {
      const wl = share * L;
      const side = toward * fwdZ;
      const z0 = side > 0 ? zMax - wl : side < 0 ? zMin : zMid - wl / 2;
      return { x0: -halfW, x1: halfW, z0, z1: z0 + wl };
    }
    // A transverse engine: the car's front is to one side of the pan.
    const ww = share * W;
    const x0 = toward * fwdX > 0 ? halfW - ww : -halfW;
    return { x0, x1: x0 + ww, z0: zMin, z1: zMax };
  };
  const area = W * L;
  const shelfOil = SHELF_OIL * b;
  // The well holds whatever the shelves don't, below the full level. Where that would make it deeper than a bore,
  // the well grows over the shelves instead, up to the whole pan, as a small engine's crankcase is.
  // A long engine's well stays a compact sump rather than half its length (estimate: at most WELL_BORES bores).
  let share = sideways ? SIDE_WELL_SHARE : Math.min(WELL_SHARE, (WELL_BORES * b) / L);
  const depthAt = (s: number): number => (panOilL - (1 - s) * area * shelfOil) / (s * area);
  const deepest = WELL_DEPTH_BORES * b;
  if (depthAt(share) > deepest) share = Math.min(1, Math.max(share, (panOilL - area * shelfOil) / (area * (deepest - shelfOil))));
  const shallow = WELL_SHALLOW_BORES * b;
  if (depthAt(share) < shallow) share = Math.min(share, Math.max(WELL_LEAST_SHARE, (panOilL - area * shelfOil) / (area * (shallow - shelfOil))));
  const well = wellRect(share);
  const hWell = Math.max(0.6 * b, depthAt(share));
  const yShelf = (yFull - shelfOil) as SceneUnits;
  const yFloor = (yFull - hWell) as SceneUnits;
  const cx = (well.x0 + well.x1) / 2;
  const cz = (well.z0 + well.z1) / 2;
  const track = kind === 'baffled' || kind === 'integrated-dry';
  const box = track
    ? {
        x0: cx - ((well.x1 - well.x0) * BOX_SHARE.x) / 2,
        x1: cx + ((well.x1 - well.x0) * BOX_SHARE.x) / 2,
        z0: cz - ((well.z1 - well.z0) * BOX_SHARE.z) / 2,
        z1: cz + ((well.z1 - well.z0) * BOX_SHARE.z) / 2,
        top: yFull + BOX_LID,
      }
    : { ...well, top };
  const bore = engine.spec.bore;
  return {
    ...base,
    bottom: yFloor,
    depth: top - yFloor,
    yFull,
    yShelf,
    yFloor,
    well,
    box,
    pickup: {
      x: cx as SceneUnits,
      z: cz as SceneUnits,
      y: (yFloor + PICKUP_GAP) as SceneUnits,
      radius: (Math.min(45, Math.max(25, 0.35 * bore)) * SCENE_PER_MM) as SceneUnits,
      bell: PICKUP_BELL,
      tube: (Math.min(28, Math.max(16, 0.2 * bore)) * SCENE_PER_MM) as SceneUnits,
    },
    scavenge: [],
    crankHeightMm: (-yFloor / SCENE_PER_MM) as Millimetres,
  };
}

/** The pan the 3D model draws and the oil layer fills: the engine's own sump and oil. */
export function panDims(engine: Engine): PanDims {
  const s = panShape(engine, systemsOf(engine.spec));
  return { halfW: s.halfW, top: s.top, lip: s.lip, bottom: s.bottom, depth: s.depth, zMin: s.zMin, zMax: s.zMax, round: s.round, flat: s.flat };
}

/** A dry sump's tank holds the oil not in the engine with this much room for foam (estimate). @source lubrication/oil-tank */
export const TANK_ROOM = 1.3;
/** Tank height over its radius. @source lubrication/oil-tank */
export const TANK_ASPECT = 2.5;

/** Radius and height of a dry sump's tank, scene units, from the litres it holds. */
export function tankSize(engine: Engine, oilL: number): { radius: number; height: number; litres: Litres } {
  const litres = (TANK_ROOM * Math.max(0.5, oilL - fixedOilL(fourStrokeLitres(engine)))) as Litres;
  const radius = Math.cbrt(litres / (TANK_ASPECT * Math.PI));
  return { radius, height: TANK_ASPECT * radius, litres };
}
