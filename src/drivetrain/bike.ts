// A motorcycle on its sequential gearbox (stage K17a): one driven wheel, a primary drive ahead of the clutch and a
// chain behind the countershaft. Plain data and maths, no DOM and no text, like the rest of src/drivetrain/.
//
// The drivetrain is one draft of the core, as a car's is:
//   crank ─damper spring─ crank gear ═primary mesh═ clutch basket ─wet clutch─ mainshaft ═speed pairs═ countershaft
//   ─chain (a link: front sprocket teeth over rear)─ rear sprocket ─cush rubbers (a spring)─ rear wheel (an anchor).
// The damper spring stands for the crank gear's lash and the clutch basket's rubber dampers, reflected to the crank.
// The crank is anchored outside (anchorCrank), so the engine (LoadedCrank) owns it; the rear wheel is the other
// anchor, integrated by BikeLoad with the bike and rider on it (no wheel slip: a 10 hp bike does not spin its rear
// tyre on a dry road once it rolls).
//
// Every figure that is not the bike record's is an estimate, marked where it is set.

import { anchorCrank, buildCore, CLUTCH, CRANK, DAMPER, DISC, gearboxDraft, gearLossDraft, mergeDrafts, type CoreDraft, type DrivetrainCore } from './core.ts';
import { dampingFor, DRY_STRIBECK } from './elements.ts';
import { stableStep } from './modes.ts';
import { dogId, primaryRatio, type SequentialDesc } from './layouts/sequential.ts';
import type { FrictionDef } from './spec.ts';
import type { Gearbox } from './topology.ts';
import type { Source } from '../shared/stated.ts';
import type { CatalogueEngineId, GearboxId } from '../data/ids.ts';
import type {
  FrictionCoefficient, Kilograms, KilogramSquareMetres, KmPerH, Metres, MetricHp, Millimetres, NewtonMetres, NewtonMetreSecondsPerRad,
  NewtonMetresPerRad, Newtons, Seconds, SquareMetres, WheelNm,
} from '../shared/units.ts';

/** A motorcycle as the gearbox pages drive it. */
export interface BikeRecord {
  id: string;
  name: string;
  years: string;
  /** Engine catalogue id. */
  engine: CatalogueEngineId;
  /** Gearbox record id. */
  gearbox: GearboxId;
  /** Ready to ride (with oil and fuel), kg, and a rider on it, kg. */
  massKg: Kilograms;
  riderKg: Kilograms;
  wheelbaseM: Metres;
  /** Tyre sizes as the maker writes them: '2.50-18'. */
  tyres: { front: string; rear: string };
  /** Front and rear sprocket teeth and the chain's size. */
  chain: { front: number; rear: number; pitch: string };
  /** Rider and bike: drag area C_d·A, m², and rolling resistance. */
  cdA: SquareMetres;
  crr: number;
  /** Each wheel with its tyre, hub, drum and sprocket, kg·m². */
  wheelInertia: { front: KilogramSquareMetres; rear: KilogramSquareMetres };
  /** The rear hub's cush rubbers, N·m/rad at the wheel. */
  cushNmPerRad: NewtonMetresPerRad;
  /** Rear drum brake with the pedal down, N·m at the wheel. */
  brakeNm: WheelNm;
  /** The wet multi-plate clutch. */
  clutch: FrictionDef;
  /** Crank gear lash and basket dampers, reflected to the crank, N·m/rad; and the clutch basket's inertia, kg·m². */
  primaryNmPerRad: NewtonMetresPerRad;
  basketInertia: KilogramSquareMetres;
  published: { vmaxKmh: KmPerH | null; powerHp: MetricHp | null };
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary: readonly Source[];
  /** Field names not confirmed against a source. */
  unverified: readonly string[];
}

/** Member and spring ids the bike adds to the gearbox's. */
export const BASKET = 'basket';
export const REAR_SPROCKET = 'rear-sprocket';
export const CUSH = 'cush';
/** Anchor slots: the rear wheel, and the crank after it. */
export const REAR_SLOT = 0;
export const BIKE_CRANK_SLOT = 1;

/** The crank gear on its own, kg·m² [estimate: a small steel gear with its hub]. @source gearboxes/bike-parts */
const CRANK_GEAR_INERTIA = 0.00002;
/** The rear sprocket with its carrier, kg·m² [estimate]. @source gearboxes/bike-parts */
const SPROCKET_INERTIA = 0.004;
/** Damping ratio of the primary spring and of the cush rubbers [estimates: rubber]. @source gearboxes/bike-parts */
const PRIMARY_ZETA = 0.3;
/** @source gearboxes/bike-parts */
const CUSH_ZETA = 0.3;
/** The mainshaft side the primary spring's damping is rated on, kg·m² at the crank [estimate]. @source gearboxes/bike-parts */
const PRIMARY_RATED = 0.0008;

/** Section height over width of an inch-sized motorcycle tyre (3.00-17) [estimate: a round section]. @source gearboxes/bike-tyre */
const INCH_TYRE_ASPECT = 1;
/** Rolling radius over half the outer diameter, as for car tyres (tyre-size.ts). @source gearboxes/bike-tyre */
const ROLLING_SHARE = 0.97;

/** Rolling radius of an inch-sized tyre, '3.00-17': width in inches, rim in inches, m. @source gearboxes/bike-tyre */
export function inchTyreRadiusM(size: string): Metres {
  const m = /^(\d+(?:\.\d+)?)-(\d+)$/.exec(size.trim());
  if (!m) throw new Error(`tyre size ${size}: expected width-rim in inches, such as 3.00-17`);
  const width = Number(m[1]) * 25.4;
  const rim = Number(m[2]) * 25.4;
  return ((ROLLING_SHARE * (rim + 2 * width * INCH_TYRE_ASPECT)) / 2000) as Metres;
}

export const chainRatio = (bike: Pick<BikeRecord, 'chain'>): number => bike.chain.rear / bike.chain.front;
export const drivingMassKg = (bike: Pick<BikeRecord, 'massKg' | 'riderKg'>): Kilograms => (bike.massKg + bike.riderKg) as Kilograms;

/** Overall ratio, crank to rear wheel, in a gear of the box (its own ratio, unsigned). */
export const overallRatio = (desc: SequentialDesc, bike: BikeRecord, gear: number): number => primaryRatio(desc) * Math.abs(gear) * chainRatio(bike);

/** The bike's drivetrain draft with the crank still a member (for the modes), and the clutch, dogs and springs named. */
export function bikeDraft(box: Gearbox, desc: SequentialDesc, bike: BikeRecord, engineInertia: KilogramSquareMetres): CoreDraft {
  const spec = box.spec;
  const [zCrank, zBasket] = desc.primary.teeth;
  const kp = bike.primaryNmPerRad;
  const launch: CoreDraft = {
    members: [
      { id: CRANK, inertia: engineInertia },
      { id: DISC, inertia: CRANK_GEAR_INERTIA as KilogramSquareMetres },
      { id: BASKET, inertia: bike.basketInertia },
    ],
    // External mesh: z_crank·ω_gear + z_basket·ω_basket = 0, so the basket turns back at 1/primary.
    links: [[[DISC, zCrank], [BASKET, zBasket]]],
    springs: [{ id: DAMPER, a: CRANK, b: DISC, stiffness: kp, damping: dampingFor(PRIMARY_ZETA, kp, engineInertia, PRIMARY_RATED as KilogramSquareMetres) }],
    elements: [{ id: CLUTCH, kind: 'friction', a: BASKET, b: spec.input, friction: bike.clutch, heated: true }],
    prefer: [CRANK, DISC],
    drag: null,
    meshes: [{ a: DISC, teethA: zCrank, b: BASKET, teethB: zBasket }],
  };
  const k = bike.cushNmPerRad;
  const rear = bike.wheelInertia.rear;
  const chain: CoreDraft = {
    members: [{ id: REAR_SPROCKET, inertia: SPROCKET_INERTIA as KilogramSquareMetres }],
    // The chain does not reverse: ω_out·z_front = ω_rear·z_rear.
    links: [[[spec.output, bike.chain.front], [REAR_SPROCKET, -bike.chain.rear]]],
    springs: [{ id: CUSH, a: REAR_SPROCKET, b: null, anchor: REAR_SLOT, stiffness: k, damping: (2 * CUSH_ZETA * Math.sqrt(k * rear)) as NewtonMetreSecondsPerRad }],
    elements: [],
    prefer: [],
    drag: null,
    meshes: [],
  };
  return mergeDrafts(launch, gearboxDraft(box), gearLossDraft(box), chain);
}

/** The drivetrain the bike's load steps: the crank anchored outside on BIKE_CRANK_SLOT. */
export function bikeCore(box: Gearbox, desc: SequentialDesc, bike: BikeRecord, engineInertia: KilogramSquareMetres): DrivetrainCore {
  return buildCore(anchorCrank(bikeDraft(box, desc, bike, engineInertia), BIKE_CRANK_SLOT));
}

/** Longest stable step of the bike's drivetrain, s, at most 1 ms. */
export const bikeStep = (box: Gearbox, desc: SequentialDesc, bike: BikeRecord, engineInertia: KilogramSquareMetres): Seconds =>
  Math.min(0.001, stableStep(buildCore(bikeDraft(box, desc, bike, engineInertia)))) as Seconds;

/** The dog element of each speed, 1…n. */
export const dogIds = (desc: SequentialDesc): string[] => desc.speeds.map((_, i) => dogId(i + 1));

/** A wet clutch of `faces` faces whose full clamp holds `holdNm` at μ_s [the bike data's estimate helper]. @source gearboxes/wet-clutch */
export function wetClutch(holdNm: NewtonMetres, faces: number, rIn: Millimetres, rOut: Millimetres): FrictionDef {
  const muStatic = 0.13;
  const clampN = holdNm / (muStatic * faces * ((rIn + rOut) / 2000));
  return { faces, rIn, rOut, muStatic: muStatic as FrictionCoefficient, muKinetic: 0.11 as FrictionCoefficient, stribeck: DRY_STRIBECK, clampN: clampN as Newtons, actuator: 'diaphragm' };
}
