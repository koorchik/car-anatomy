// A whole car in 3D (stage C1a; the whole-car plan, how the car goes together in 3D): the engine of its record, the
// gearbox bolted to it, the chassis with its body shell, the exhaust line, the radiator, the intercooler and the fuel
// tank, each a model of its own section. CarAssembly holds no part of an engine, a gearbox or a suspension itself; it
// only places them and lets the stage treat the lot as one model (model-types.ts, several models at once).
//
// Frames. The assembly's group is the front-axle frame of car.ts drawn as scene = (y, z, x)·10 (car-frame.ts). The
// engine stands where mountMatrix (vehicle/mount.ts) puts it: its kinematics frame turned by the record's mount and
// moved to packaging.crankFront, a rotation and a shift only, so the engine is drawn exactly as large as on its page.
// The gearbox meets the engine's flywheel plane (attach.ts); the chassis, built in the CG frame, goes in by
// carFrameToCg (its group sits at the centre of mass on the road).
//
// Transparency. Glass shells of several models nest (the body round the engine's block round its cylinders), and
// three.js sorts transparent meshes whole, so every model draws in a renderOrder band of its own (CAR_BANDS): the
// engine 10–19, the gearbox 20–29, the chassis 30–39, the car's own bodies 40–49 and the body shell 90, last.
//
// Clicks. Each system's root carries userData.system (Stage.pick reads it), and in the overview every part answers
// with its system's card (SYSTEM_CARDS), so a click names the system.
//
// Detail (stage C1c, detail.ts). In the overview the gearbox and the axles leave out their small inner parts, and only
// big bodies cast shadows; a model comes back whole while a system with parts in it is in focus.
//
// Propshaft (stage C8a). A car whose gearbox has no final drive (the M3 E30's layshaft box behind a front engine) gets
// the gearbox page's GearboxModel and the differential page's rear axle (AxleModel in its car mode): the propshaft
// starts at the gearbox model's own output flange and runs on the gearbox's axis to the centre bearing, then to the
// pinion flange of DriveCar.driveline.propshaft; the halfshafts and the wheels are the chassis's. Its final drive is
// the 'final-drive' system, the propshaft goes with the halfshafts (the plan's one chip for the halfshafts or the propshaft), and it
// turns by the gearbox output's angle and the rear wheels' spin, so the lift needs nothing of its own for it.
//
// Four-wheel drive (stage C8b). A car with an AWD record (the WRX STI) keeps its transaxle, whose case holds the front
// final drive and differential, and gets the light four-wheel-drive model in its car mode (AwdModel `inCar`): the centre unit right
// behind the gearbox's case on its output axis, the propshaft from there over the record's bearing to the rear pinion,
// and the rear final drive and differential on the record's inner joints. The chassis draws all four halfshafts. The
// centre unit and both differentials are the 'final-drive' system, the propshaft goes with the halfshafts, as above.

import * as THREE from 'three';
import { awdCarById } from '../../data/awd-cars.ts';
import { carById } from '../../data/cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import type { DiffDevice, RigAngles, WheelGround } from '../../drivetrain/diff-rig.ts';
import type { AwdCar } from '../../drivetrain/awd-car.ts';
import { newAwdAngles } from '../../drivetrain/awd-rig.ts';
import type { DriveCar, DrivelineGeometry } from '../../drivetrain/drive-car.ts';
import { transaxleFrame } from '../../drivetrain/layouts/transaxle.ts';
import { engineById } from '../../data/engines.ts';
import { gearboxById } from '../../data/gearboxes.ts';
import { gearboxSpec } from '../../drivetrain/catalogue.ts';
import { buildGearbox, type Gearbox } from '../../drivetrain/topology.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { systemsOf } from '../../engine/systems-spec.ts';
import type { Metres, Radians } from '../../shared/units.ts';
import { carChassis, type CarChassis } from '../../suspension/car-chassis.ts';
import { sumpLayout } from '../systems/sump-layout.ts';
import { cgPoint, type CarRecord, type Vec3 } from '../../vehicle/car.ts';
import { gearboxToCar, transaxleStubs } from '../../vehicle/gearbox-place.ts';
import { mountMatrix } from '../../vehicle/mount.ts';
import { bayOverflow, crankFrontZMm, engineBoxInCar, flywheelRadiusMm, radiatorFarFromEngine, tankAhead, wheelCentre, type BayOverflow } from '../../vehicle/packaging.ts';
import { AwdModel, CENTRE_AHEAD_MM, type AwdFrame } from '../gearbox/awd-model.ts';
import { AxleModel, type AxleFrame } from '../gearbox/axle-model.ts';
import { GearboxModel, type GearboxFrame } from '../gearbox/gearbox-model.ts';
import { TransaxleModel } from '../gearbox/transaxle-model.ts';
import { DctModel } from '../gearbox/dct-model.ts';
import type { DctDesc } from '../../drivetrain/layouts/dct.ts';
import type { FrameState, SceneModel, Standing, ViewMode } from '../model-types.ts';
import { HIGHLIGHT, POWER } from '../palette.ts';
import type { PartInfo } from '../parts-info.ts';
import { PistonEngineModel } from '../piston-engine.ts';
import { ChassisModel, chassisFrame, type ChassisFrame } from '../suspension/chassis-model.ts';
import { airPlan } from '../systems/routes-air.ts';
import { coolantPlan } from '../systems/routes-coolant.ts';
import { fuelPlan } from '../systems/routes-fuel.ts';
import type { PistonAnchors } from '../systems/anchors.ts';
import type { LayerPlan } from '../systems/route.ts';
import { ANCILLARY, IntercoolerModel, RadiatorModel, underfloorCoolantY, type HoseEnd, type TankTunnel } from './ancillaries.ts';
import { attachGearbox } from './attach.ts';
import { brakesFit, ownBrakes, recordBrakes, type DrawnBrakes } from './car-brakes.ts';
import { CAR_TO_SCENE, fromScene, toScene } from './car-frame.ts';
import { DesignedLineModel, type DesignedLine } from './designed-line.ts';
import { CarDetail, drawn } from './detail.ts';
import { dropGhosts, fitsPhone } from './phone-room.ts';
import { EXHAUST, ExhaustModel, exhaustRoute, mufflerTopZ } from './exhaust.ts';
import { FuelSystemModel, fuelInlet, fuelLineRoute } from './fuel-line.ts';
import { HighlightOverlay, isTinted } from './highlight-overlay.ts';
import { SYSTEM_CARDS, type CarSystem } from './parts.ts';
import type { CarId } from '../../data/ids.ts';

export type { CarSystem } from './parts.ts';

/**
 * The smaller system a part of a model belongs to, by its key (the whole-car plan's list of systems): the final drive
 * and the halfshaft stubs in the gearbox's case, the steering, wheels and brakes of the chassis, the driven axle's
 * halfshafts, and the engine's pan for the oil. A part not listed stays its model's.
 */
export function partSystem(key: string, root: CarSystem, drive: CarRecord['drive']): CarSystem {
  if (root === 'engine') return key === 'sump' ? 'oil' : root;
  // A rear axle with its propshaft (AxleModel): the propshaft goes with the halfshafts.
  if (root === 'final-drive') return PROPSHAFT_PARTS.has(key) ? 'halfshafts' : root;
  if (root === 'gearbox') {
    if (key === 'gbx-final-drive' || key === 'gbx-diff-case') return 'final-drive';
    if (key === 'gbx-halfshaft' || key === 'gbx-cv-joint') return 'halfshafts';
    return root;
  }
  if (root !== 'front-suspension' && root !== 'rear-suspension') return root;
  const m = /^susp\.(front|rear)\.(.+)$/.exec(key);
  if (!m) return root;
  const part = m[2]!;
  if (part === 'rack' || part === 'tie-rod') return 'steering';
  if (part === 'wheel' || part === 'tyre' || part === 'hub') return 'wheels';
  if (part === 'brake-disc' || part === 'caliper') return 'brakes';
  const driven = drive === 'awd' || (drive === 'fwd') === (m[1] === 'front');
  if (driven && (part === 'halfshaft' || part === 'cv-inner' || part === 'cv-outer' || part === 'cv-boot')) return 'halfshafts';
  return root;
}

/** How far the propshaft's yokes and crosses reach out from its axis, m (axle-model.ts: a cross 76 mm across). */
const PROPSHAFT_REACH_M = 0.04;

/** The parts of a rear axle's propshaft (axle-model.ts), from the gearbox's flange to the pinion's. */
const PROPSHAFT_PARTS: ReadonlySet<string> = new Set([
  'gbx-axle-flex-disc',
  'gbx-axle-prop-front',
  'gbx-axle-centre-bearing',
  'gbx-axle-ujoint',
  'gbx-axle-prop-rear',
  // A four-wheel-drive car's propshaft from its centre unit (awd-model.ts).
  'gbx-awd-prop-rear',
  'gbx-awd-prop-front',
  'gbx-awd-ujoint',
]);

/** The gears of a separate rear axle (axle-model.ts): the crown wheel and the pinion. */
const AXLE_GEARS: ReadonlySet<string> = new Set(['gbx-axle-crown', 'gbx-axle-pinion', 'gbx-awd-crown', 'gbx-awd-pinion']);
/** The joints along a shaft that a phone's glow leaves out (glowPower): the halfshafts' CV joints and the propshaft's
 *  flex disc, U-joints and centre bearing, which take more draws than the shafts they join. */
const SHAFT_JOINT = /cv-|-ujoint|-flex-disc|-centre-bearing/;

/** Systems whose models tint themselves (setHighlight): each is a whole model. The others are tinted part by part. */
const MODEL_TINTED: readonly CarSystem[] = ['engine', 'exhaust', 'cooling', 'air', 'fuel', 'body'];

/** The colour a system tinted part by part takes: its section's. */
const TINT: Partial<Record<CarSystem, string>> = {
  gearbox: HIGHLIGHT.gearbox,
  'final-drive': HIGHLIGHT.gearbox,
  halfshafts: HIGHLIGHT.gearbox,
  oil: HIGHLIGHT.engine,
};

/** How faint the rest of the car is while one system is in focus. */
export const GHOST_ALPHA = 0.15;

/** A mesh of a system and, for an instanced mesh, which of its instances. */
interface SystemPart {
  mesh: THREE.Mesh;
  instances?: number[];
}

/** renderOrder bands of the models in a car; the body shell lands on 90 (ChassisModel's BODY_BAND over the chassis's). */
export const CAR_BANDS = { engine: 10, gearbox: 20, chassis: 30, ancillary: 40 } as const;

export interface CarFrame {
  engine: FrameState;
  gearbox: GearboxFrame;
  chassis: ChassisFrame;
}

/** The car standing still with its engine off. */
export const carFrame = (): CarFrame => ({
  engine: { theta: 0, rpm: 0, load: 0, fuelCut: false, running: false, boost: 0, dt: 0, shake: 0, held: true },
  gearbox: { angles: [], sleeves: {}, meshPower: [] },
  chassis: chassisFrame(),
});

/** What a car is built from: its record and the data of each section, resolved. */
export interface CarInputs {
  car: CarRecord;
  engine: Engine;
  gearbox: Gearbox;
  chassis: CarChassis;
  /** The left inner joint of the driven axle's halfshafts (DriveCar.driveline.diffOutputs). */
  joint: Vec3;
  /** A dual-clutch box's description (layouts/dct.ts), which its 3D draws from beside the derived box. */
  dct?: DctDesc;
  /** A build on a drive that is not its donor's (stage V9c): what stands beyond the gearbox's case, null for nothing.
   *  Absent: the car's own drive. */
  line?: DesignedLine | null;
  /** The brakes a build has in place of its donor's (stage B8d). Absent: the car's own. */
  brakes?: DrawnBrakes;
  /** Its big models, where they were built beforehand one by one (assemblySteps): the assembly takes them as its own. */
  models?: Partial<CarModels>;
}

/** The models of a car that take longest to build. */
export interface CarModels {
  engine: PistonEngineModel;
  gearbox: TransaxleModel | GearboxModel | DctModel;
  chassis: ChassisModel;
}

/** The device of the differential page's axle that stands for a car's own differential. */
const deviceOf = (drive: DriveCar): DiffDevice => {
  const kind = drive.differential.kind;
  return kind === 'plate' || kind === 'locked' ? kind : kind === 'helical' || kind === 'torsen' ? 'helical' : 'open';
};

/** A box with its final drive in its own case: a transaxle, or a dual-clutch box (its crown wheel behind the clutches). */
export const finalDriveInBox = (spec: Gearbox['spec']): boolean => !!spec.finalDrive || spec.kind === 'dct';

/** A car whose gearbox leaves its final drive to a separate axle behind a propshaft (stage C8a). */
export const hasPropshaft = (gearbox: Gearbox): boolean => !finalDriveInBox(gearbox.spec);

/** The AWD record of a four-wheel-drive car the overview assembles (stage C8b). */
const awdOf = (car: CarRecord): AwdCar | undefined => (car.drive === 'awd' ? awdCarById(car.id) : undefined);

/** Where a car's driveline runs: its DriveCar's, or for four-wheel drive its AWD record's. */
export const drivelineOf = (car: CarRecord): DrivelineGeometry | undefined => DRIVE_CARS[car.id]?.driveline ?? awdOf(car)?.driveline;

/**
 * Where a four-wheel-drive car's centre unit stands, front-axle frame: on the transaxle's output axis, as far behind its
 * case as the awd model's centre housing reaches ahead of the unit, so the housing meets the case (stage C8b).
 */
export function awdCentrePoint(car: CarRecord, engine: Engine, spec: Gearbox['spec']): Vec3 {
  const frame = transaxleFrame(spec);
  const out = spec.axes.find((a) => a.id === spec.members.find((m) => m.id === spec.finalDrive!.shaft)!.axis)!;
  const toCar = gearboxToCar(car, engine, frame.bellhousing);
  return toCar([out.x, out.y, frame.back + CENTRE_AHEAD_MM]);
}

/** Why a car cannot be assembled yet: a missing piece of data. Null when it can. */
export function missingForAssembly(car: CarRecord): string | null {
  if (!car.dimensions || !car.packaging) return 'dimensions and packaging';
  if (!car.gearbox || !gearboxById(car.gearbox)?.car) return 'a gearbox record';
  if (!CHASSIS_CARS[car.id]) return 'a chassis';
  const awd = awdOf(car);
  const driveline = drivelineOf(car);
  if (!driveline || !(driveline.diffOutputs.front ?? driveline.diffOutputs.rear)) return 'the inner joints of the halfshafts';
  const spec = engineById(car.engine);
  if (!spec) return 'its engine';
  if (spec.layout.kind === 'wankel') return 'a piston engine';
  const box = gearboxSpec(gearboxById(car.gearbox)!);
  if (!finalDriveInBox(box) && !(box.kind === 'layshaft' && driveline.propshaft && driveline.diffOutputs.rear)) {
    return 'a transaxle or a dual-clutch box, or a layshaft gearbox with a propshaft to a rear axle';
  }
  if (box.kind === 'dct' && car.drive === 'awd') return 'four-wheel drive behind a dual-clutch box';
  // Four-wheel drive as the WRX STI has it: a longitudinal transaxle with the front final drive, a centre differential
  // behind it and a propshaft to the rear axle (a transfer case or a coupling is drawn on the pages of the drivetrains section only).
  if (car.drive === 'awd') {
    const longitudinal = car.mount.axis === 'longitudinal' && car.mount.front === 'forward';
    if (!awd || !longitudinal || box.kind !== 'transaxle' || awd.transfer || awd.centre.device.kind === 'coupling' || !driveline.propshaft || !driveline.diffOutputs.front || !driveline.diffOutputs.rear) {
      return 'four-wheel drive with a centre differential behind a longitudinal transaxle';
    }
  } else if (!DRIVE_CARS[car.id]) {
    return 'a drive record';
  }
  return null;
}

/** Resolves a car's data from the catalogues. `engine` replaces its own, for the builder's swaps and the bay check. */
export function carInputs(carId: CarId, engine?: Engine): CarInputs {
  const car = carById(carId);
  if (!car) throw new Error(`No car ${carId}`);
  const missing = missingForAssembly(car);
  if (missing) throw new Error(`${car.id} cannot be assembled yet: it has no ${missing}`);
  const driveline = drivelineOf(car)!;
  const record = gearboxById(car.gearbox!)!;
  return {
    car,
    engine: engine ?? buildEngine(engineById(car.engine)!),
    gearbox: buildGearbox(gearboxSpec(record)),
    ...(record.layout.kind === 'dct' ? { dct: record.layout.desc } : {}),
    chassis: carChassis(car, CHASSIS_CARS[car.id]!, driveline.diffOutputs),
    joint: (driveline.diffOutputs.front ?? driveline.diffOutputs.rear)!,
  };
}

/** The gearbox's model. It is a hand's width across in a car several metres long: its teeth are cut at the low detail. */
function gearboxModelOf({ car, engine, gearbox, joint, dct }: CarInputs): CarModels['gearbox'] {
  if (gearbox.spec.kind === 'dct' && !dct) throw new Error(`${car.id}: a dual-clutch box needs its description to be drawn`);
  if (hasPropshaft(gearbox)) return new GearboxModel(gearbox, { flywheelRadiusMm: flywheelRadiusMm(engine), quality: 'low' });
  const stubs = transaxleStubs(car, engine, gearbox.spec, joint);
  return dct ? new DctModel(gearbox, dct, { stubs, quality: 'low' }) : new TransaxleModel(gearbox, { flywheelRadiusMm: flywheelRadiusMm(engine), stubs, quality: 'low' });
}

/** The brakes the car stands on, as far as anybody knows them. */
const brakesIn = ({ car, brakes }: Pick<CarInputs, 'car' | 'brakes'>): DrawnBrakes | null => brakes ?? recordBrakes(car.id);

/** Whether the wheels this chassis has take those brakes (car-brakes.ts). */
const wheelsTakeBrakes = ({ chassis, ...rest }: Pick<CarInputs, 'car' | 'chassis' | 'brakes'>): boolean =>
  brakesFit(brakesIn(rest), { front: chassis.front.wheel.rimRadiusM, rear: chassis.rear.wheel.rimRadiusM });

/** The chassis with its body shell and the car's own brakes, the lid open where the engine comes through. */
function chassisModelOf(inputs: CarInputs): ChassisModel {
  const { car, engine, chassis } = inputs;
  const cut = bayOverflow(car, engine).throughLid;
  return new ChassisModel(chassis, { lidCutouts: cut ? [cut] : [], brakes: wheelsTakeBrakes(inputs) ? ownBrakes(brakesIn(inputs)) : {}, quality: 'low' });
}

/**
 * Builds a car as `new CarAssembly(carInputs(id))` does, a model at a time, so that a page may draw a frame of what it
 * shows meanwhile between any two. A caller that stops halfway calls return(), which frees what was built.
 */
export function* assemblySteps(carId: CarId): Generator<void, CarAssembly, void> {
  const inputs = carInputs(carId);
  const models: Partial<CarModels> = {};
  let done = false;
  try {
    yield;
    models.engine = new PistonEngineModel(inputs.engine);
    yield;
    models.gearbox = gearboxModelOf(inputs);
    yield;
    models.chassis = chassisModelOf(inputs);
    yield;
    const car = new CarAssembly({ ...inputs, models });
    done = true;
    return car;
  } finally {
    if (!done) for (const model of Object.values(models)) model.dispose();
  }
}

/** A placed part on a layer plan: the open end of a hose, in the engine's kinematics frame (scene units). */
interface PlanEnd {
  position: THREE.Vector3;
  axis: THREE.Vector3;
}

export class CarAssembly implements SceneModel<CarFrame> {
  readonly group = new THREE.Group();
  readonly car: CarRecord;
  readonly engine: Engine;
  readonly engineModel: PistonEngineModel;
  readonly gearboxModel: TransaxleModel | GearboxModel | DctModel;
  /** The rear axle with its propshaft, for a gearbox without a final drive; null for a transaxle. */
  readonly axleModel: AxleModel | null;
  /** The gearbox output's member: it turns the propshaft. */
  private readonly outputIndex: number;
  private readonly axleFrame: AxleFrame | null;
  /** A four-wheel-drive car's centre unit, propshaft and rear axle (stage C8b); null for one driven axle. */
  readonly awdModel: AwdModel | null;
  private readonly awdFrame: AwdFrame | null;
  /** A four-wheel-drive car's final drives: the propshaft turns `front` times as fast as the front case, `rear` times
   *  as fast as the rear one; `share` is the torque share of the front axle at the centre device. */
  private readonly awdRatios: { front: number; rear: number; share: number };
  /** The far part of a build's drive (stage V9c); null for a car on its maker's. */
  readonly lineModel: DesignedLineModel | null;
  readonly chassisModel: ChassisModel;
  /** The car's own brakes, or the build's (`designed`); null while the site knows none. */
  readonly brakes: DrawnBrakes | null;
  readonly brakesDesigned: boolean;
  /** Whether those go into its wheels; a build on smaller wheels stands on the typical ones. */
  readonly brakesFit: boolean;
  readonly exhaust: ExhaustModel;
  readonly radiator: RadiatorModel | null;
  readonly intercooler: IntercoolerModel | null;
  /** The tank and its line to the engine (stage C8d). */
  readonly fuelTank: FuelSystemModel | null;
  /** Where the line meets the engine's own fuel system (fuel-line.ts fuelInlet), front-axle frame. */
  readonly fuelAnchor: HoseEnd;
  /** The engine's kinematics frame (scene units) placed in the car: what mountMatrix gives, in the scene's axes. */
  readonly powertrain = new THREE.Group();
  /** Where the engine leaves the bay, if it does: the lid is cut open where this says. */
  readonly overflow: BayOverflow;
  /** Each system's root, under which its parts are. */
  readonly systems: Partial<Record<CarSystem, THREE.Object3D>> = {};
  /** In the overview every part answers with its system's card. */
  readonly parts: Record<string, PartInfo> = {};
  private readonly models: Array<{ system: CarSystem; model: SceneModel<unknown> }> = [];
  private highlighted: CarSystem | null = null;
  private overlay: HighlightOverlay | null = null;
  /** The power's way to the driven wheels while it glows (glowPower). */
  private powerGlow: HighlightOverlay | null = null;
  private focused: CarSystem | null = null;
  /** The roots of the models that have faded for the focus. */
  private readonly faded = new Set<THREE.Object3D>();
  /** What a page speaks of and does not tint: the gas in a cylinder has a colour of its own. Standing() counts it as lit. */
  subject: ReadonlySet<THREE.Object3D> | null = null;
  /** The system of every part key. */
  readonly partSystems = new Map<string, CarSystem>();
  /** Each system's meshes. */
  private readonly systemParts = new Map<CarSystem, SystemPart[]>();
  /** The models each system has parts in: these stay whole while it is in focus, the others fade. */
  private readonly systemModels = new Map<CarSystem, Set<SceneModel<unknown>>>();
  /** The car is on a phone, and some ghosts may be hidden for its budget. */
  private onPhone = false;
  private ghostsDropped = false;
  /** What each model leaves out in the overview, and which bodies cast shadows. */
  readonly detail = new CarDetail(this.group);

  constructor(inputs: CarInputs) {
    const { car, engine, gearbox, line } = inputs;
    this.car = car;
    this.engine = engine;
    const packaging = car.packaging!;

    // ---- Engine and gearbox, in the engine's kinematics frame ----
    this.engineModel = inputs.models?.engine ?? new PistonEngineModel(engine);
    const propshaft = hasPropshaft(gearbox);
    this.gearboxModel = inputs.models?.gearbox ?? gearboxModelOf(inputs);
    this.outputIndex = gearbox.members.indexOf(gearbox.spec.output);
    const toMetres = new THREE.Matrix4().makeScale(0.1, 0.1, 0.1);
    const mount = new THREE.Matrix4().fromArray(mountMatrix(car.mount, packaging, (crankFrontZMm(engine) / 1000) as Metres));
    this.powertrain.matrixAutoUpdate = false;
    this.powertrain.matrix.copy(CAR_TO_SCENE).multiply(mount).multiply(toMetres);
    // The engine's group shakes on its own, so it sits in a frame that undoes its centring; the gearbox beside it.
    const inner = new THREE.Group();
    inner.position.copy(this.engineModel.mounted.position).negate();
    inner.add(this.engineModel.group, this.gearboxModel.group);
    this.gearboxModel.group.applyMatrix4(attachGearbox(this.engineModel, this.gearboxModel));
    this.powertrain.add(inner);
    this.group.add(this.powertrain);
    this.group.updateMatrixWorld(true);

    // ---- The rear axle behind its propshaft, from the gearbox's flange ----
    const drive = DRIVE_CARS[car.id];
    if (propshaft && drive) {
      const axle = new AxleModel(car, drive, { quality: 'low', inCar: { points: this.propshaftPoints(drive), device: deviceOf(drive) } });
      // The axle's frame is the car's turned half round (its x is the car's right, its z backward) about the rear axle.
      axle.group.rotation.y = Math.PI;
      axle.group.position.copy(toScene([drive.driveline.diffOutputs.rear![0], 0, 0]));
      this.group.add(axle.group);
      this.axleModel = axle;
      const grounds: [WheelGround, WheelGround] = ['dry', 'dry'];
      const angles: RigAngles = { propFront: 0 as Radians, pinion: 0 as Radians, diffCase: 0 as Radians, sides: [0 as Radians, 0 as Radians], wheels: [0 as Radians, 0 as Radians], roads: [0 as Metres, 0 as Metres] };
      this.axleFrame = { angles, device: deviceOf(drive), grounds, glow: [0, 0] };
    } else {
      this.axleModel = null;
      this.axleFrame = null;
    }

    // ---- Four-wheel drive: the centre unit behind the transaxle, the propshaft and the rear axle ----
    this.lineModel = line ? new DesignedLineModel(car, line, 'low') : null;
    if (this.lineModel) {
      // LightTrain's frame, as the four-wheel-drive model below: turned half round about the middle of the wheelbase.
      this.lineModel.group.rotation.y = Math.PI;
      this.lineModel.group.position.copy(toScene([-car.body.wheelbaseM / 2, 0, 0]));
      this.group.add(this.lineModel.group);
    }
    const awd = line === undefined ? awdOf(car) : undefined;
    if (awd && !propshaft) {
      const record = awd.driveline.propshaft!.points;
      const points: Vec3[] = [awdCentrePoint(car, engine, gearbox.spec), ...record.slice(1)];
      const model = new AwdModel(car, awd, { quality: 'low', inCar: { points } });
      // The awd model's frame is the car's turned half round about the middle of its wheelbase, on the road.
      const midX = (awd.driveline.diffOutputs.front![0] + awd.driveline.diffOutputs.rear![0]) / 2;
      model.group.rotation.y = Math.PI;
      model.group.position.copy(toScene([midX, 0, 0]));
      this.group.add(model.group);
      this.awdModel = model;
      this.awdRatios = { front: awd.front.finalDrive.ratio, rear: awd.rear.finalDrive.ratio, share: awd.centre.frontShare };
      this.awdFrame = {
        angles: newAwdAngles(),
        mode: 'open',
        locked: false,
        coupling: 0,
        range: 'high',
        grounds: ['dry', 'dry', 'dry', 'dry'],
        glowWheels: [0, 0, 0, 0],
        glowFront: 0,
        glowRear: 0,
      };
    } else {
      this.awdModel = null;
      this.awdFrame = null;
      this.awdRatios = { front: 1, rear: 1, share: 0 };
    }

    // ---- Chassis and body, with the lid open where the engine comes through ----
    this.overflow = bayOverflow(car, engine);
    this.brakes = brakesIn(inputs);
    this.brakesDesigned = inputs.brakes !== undefined;
    this.brakesFit = wheelsTakeBrakes(inputs);
    this.chassisModel = inputs.models?.chassis ?? chassisModelOf(inputs);
    this.chassisModel.group.position.copy(toScene(cgPoint(car)).setY(0));
    this.group.add(this.chassisModel.group);

    // ---- The car's own bodies ----
    const ancillary = HIGHLIGHT.ancillary;
    const anchors = this.engineModel.anchors();
    const inCar = (local: THREE.Vector3): Vec3 => fromScene(this.engineModel.group.localToWorld(local.clone()));
    this.exhaust = new ExhaustModel(exhaustRoute(car, inCar(anchors.exhaust!), engine.spec.exhaust.pipeM, engineBoxInCar(car, engine)), ancillary);
    this.group.add(this.exhaust.group);
    const ends = this.hoseEnds();
    // An engine behind the rear axle sends its hoses over the axle, a hand above the halfshafts at the wheel centres.
    const engineBox = engineBoxInCar(car, engine);
    const rearAxle = wheelCentre(car, 'rear', 'left');
    const behindAxle = (engineBox.min[0] + engineBox.max[0]) / 2 < rearAxle[0];
    const underfloor = { engine: engineBox, laneZ: car.dimensions!.groundClearanceM + 0.04, axle: behindAxle ? { x: rearAxle[0], passZ: rearAxle[2] + 0.035 } : null };
    this.radiator = packaging.radiator ? new RadiatorModel(packaging.radiator, ends.coolant, ancillary, underfloor) : null;
    // One intercooler above the engine (the WRX STI's, under the bonnet's scoop) lies flat on it.
    const overEngine = !!packaging.intercooler && packaging.intercooler.side !== 'both' && packaging.intercooler.at[2] > engineBox.max[2];
    this.intercooler = packaging.intercooler ? new IntercoolerModel(packaging.intercooler, ends.air, ancillary, this.radiator?.boxes ?? [], overEngine) : null;
    const tunnel = this.exhaust.route.tunnel;
    // A tank ahead of the cabin (a rear engine's) has a card of its own.
    const tankPart = tankAhead(car) ? 'car.fuel-tank-front' : 'car.fuel-tank';
    this.fuelAnchor = ends.fuel;
    const fuelSpace = {
      engine: engineBox,
      // A little above the coolant hoses' lane, so the line crosses over them where it moves across to its own.
      laneZ: underfloor.laneZ + 0.035,
      tunnelY: tunnel.y,
      // The bay's wall towards the cabin, as the body shell draws it.
      bulkheadX: car.mount.axis === 'transverse' ? (car.mount.position === 'front' ? packaging.bay.min[0] : packaging.bay.max[0]) : null,
      axle: underfloor.axle,
      coolantY: radiatorFarFromEngine(car) ? underfloorCoolantY(engineBox) : null,
      exhaust: { points: this.exhaust.route.curve.getSpacedPoints(400).map((p) => fromScene(p)), radius: EXHAUST.pipeR },
    };
    this.fuelTank = packaging.fuelTank
      ? new FuelSystemModel(packaging.fuelTank, ancillary, this.tankTunnels(packaging.fuelTank), tankPart, fuelLineRoute(packaging.fuelTank, ends.fuel, fuelSpace))
      : null;
    for (const m of [this.radiator, this.intercooler, this.fuelTank]) if (m) this.group.add(m.group);

    // ---- Systems, bands and cards ----
    const add = (system: CarSystem, model: SceneModel<unknown>, root: THREE.Object3D, band: number): void => {
      root.userData.system = system;
      this.systems[system] = root;
      this.models.push({ system, model });
      model.setRenderBand?.(band);
    };
    add('engine', this.engineModel, this.engineModel.group, CAR_BANDS.engine);
    add('gearbox', this.gearboxModel, this.gearboxModel.group, CAR_BANDS.gearbox);
    // The axle is the gearbox section's and far from the gearbox's glass, so it shares the gearbox's band.
    if (this.axleModel) add('final-drive', this.axleModel, this.axleModel.group, CAR_BANDS.gearbox);
    if (this.awdModel) add('final-drive', this.awdModel, this.awdModel.group, CAR_BANDS.gearbox);
    if (this.lineModel) add('final-drive', this.lineModel, this.lineModel.group, CAR_BANDS.gearbox);
    add('front-suspension', this.chassisModel.front, this.chassisModel.front.group, CAR_BANDS.chassis);
    add('rear-suspension', this.chassisModel.rear, this.chassisModel.rear.group, CAR_BANDS.chassis);
    if (this.chassisModel.shell) {
      // The chassis bands its shell over its own band, so the body lands on 90.
      this.chassisModel.shell.group.userData.system = 'body';
      // The body wraps every other system: a click through it finds what is inside first.
      this.chassisModel.shell.group.traverse((o) => (o.userData.pickLast = true));
      this.systems.body = this.chassisModel.shell.group;
      this.models.push({ system: 'body', model: this.chassisModel.shell as unknown as SceneModel<unknown> });
      this.chassisModel.setRenderBand(CAR_BANDS.chassis);
    }
    add('exhaust', this.exhaust, this.exhaust.group, CAR_BANDS.ancillary);
    if (this.radiator) add('cooling', this.radiator, this.radiator.group, CAR_BANDS.ancillary);
    if (this.intercooler) add('air', this.intercooler, this.intercooler.group, CAR_BANDS.ancillary);
    if (this.fuelTank) add('fuel', this.fuelTank, this.fuelTank.group, CAR_BANDS.ancillary);
    for (const { system, model } of this.models) {
      this.classify(system, model, this.systems[system]!);
      this.detail.add(model, this.systems[system]!);
    }
    this.detail.set(new Set());
    for (const [key, system] of this.partSystems) this.parts[key] ??= SYSTEM_CARDS[system];
    this.setView('xray');
    this.update(carFrame());
  }

  /** A four-wheel-drive car's centre unit, front-axle frame (awdCentrePoint); its propshaft starts there. */
  awdCentrePoint(): Vec3 {
    return awdCentrePoint(this.car, this.engine, this.gearboxModel.box.spec);
  }

  /**
   * What runs under the tank: the exhaust's pipe in its tunnel, or its muffler where that lies under the tank, and the
   * propshaft, whose tunnel the tank straddles as a saddle (the E30's does).
   */
  private tankTunnels(tank: Vec3): TankTunnel[] {
    const route = this.exhaust.route;
    const { depth } = ANCILLARY.fuelTank;
    const under = (x0: number, x1: number): boolean => Math.min(x0, x1) < tank[0] + depth / 2 && Math.max(x0, x1) > tank[0] - depth / 2;
    const m = route.muffler.at;
    const half = EXHAUST.mufflerLength / 2;
    const tunnels: TankTunnel[] = [
      !route.muffler.across && under(m[0] - half, m[0] + half)
        ? { y: m[1], halfWidth: EXHAUST.mufflerHalfWidth, top: mufflerTopZ(route) }
        : { y: route.tunnel.y, halfWidth: EXHAUST.pipeR, top: route.tunnel.z + EXHAUST.pipeR },
    ];
    const L = this.axleModel?.layout;
    if (L) {
      // Its highest point over the tank's length, with the yokes' and the crosses' reach round the tube.
      const line = [L.flange, L.bearing, L.centreJoint, L.rearJoint, L.pinionFlange];
      let top = -Infinity;
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        if (under(a[0], b[0])) top = Math.max(top, a[2], b[2]);
      }
      if (top > -Infinity) tunnels.push({ y: L.flange[1], halfWidth: PROPSHAFT_REACH_M, top: top + PROPSHAFT_REACH_M });
    }
    const awd = this.awdModel ? awdOf(this.car) : undefined;
    if (awd || this.lineModel) {
      // A propshaft from the unit between the axles (on the car's middle) over the points of the record or of the design.
      const line = this.lineModel?.line.points ?? [awdCentrePoint(this.car, this.engine, this.gearboxModel.box.spec), ...awd!.driveline.propshaft!.points.slice(1)];
      let top = -Infinity;
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        if (under(a[0], b[0])) top = Math.max(top, a[2], b[2]);
      }
      if (top > -Infinity) tunnels.push({ y: 0, halfWidth: PROPSHAFT_REACH_M, top: top + PROPSHAFT_REACH_M });
    }
    return tunnels;
  }

  /**
   * The propshaft's points in the front-axle frame: the gearbox model's output flange as the car holds it, the centre
   * bearing on the gearbox's axis where the record has it along the car (the flex disc keeps the front tube on that
   * axis), and the record's pinion flange. A longer engine or gearbox in the car builder pushes the flange back: then
   * the bearing keeps the record's share of the shaft's run, as a shaft made for the swap would, so both tubes shorten
   * together, instead of the bearing landing ahead of the flange and the shaft folding back on itself.
   */
  private propshaftPoints(drive: DriveCar): Vec3[] {
    const points = drive.driveline.propshaft!.points;
    const box = this.gearboxModel.anchors();
    const flange = fromScene(this.gearboxModel.group.localToWorld(box.output!.clone()));
    const front = fromScene(this.gearboxModel.group.localToWorld(box.input!.clone()));
    const axis = [flange[0] - front[0], flange[1] - front[1], flange[2] - front[2]];
    const pinion = points[points.length - 1]!;
    const share = (points[1]![0] - points[0]![0]) / (pinion[0] - points[0]![0]);
    const k = (Math.min(points[1]![0], flange[0] + share * (pinion[0] - flange[0])) - flange[0]) / axis[0]!;
    const bearing: Vec3 = [flange[0] + k * axis[0]!, flange[1] + k * axis[1]!, flange[2] + k * axis[2]!];
    return [flange, bearing, pinion];
  }

  /**
   * The open ends the coolant and air layers leave on the engine, in the front-axle frame: the radiator hoses (the
   * stubs point along the crank, to the engine's front) and the pipes to the intercooler (out to the turbo's side).
   */
  private hoseEnds(): { coolant: HoseEnd[]; air: HoseEnd[]; fuel: HoseEnd } {
    const engine = this.engine;
    const anchors = this.engineModel.systemsAnchors() as PistonAnchors;
    const systems = systemsOf(engine.spec);
    const coolant = coolantPlan(engine, systems, anchors, sumpLayout(engine, systems));
    const air = airPlan(engine, systems, anchors);
    const rings = (plan: LayerPlan, part: string): PlanEnd[] =>
      plan.parts.filter((p) => p.part === part && p.shape === 'ring' && p.axis).map((p) => ({ position: p.position, axis: p.axis! }));
    const mounted = this.engineModel.mounted;
    const turn = new THREE.Matrix3().setFromMatrix4(mounted.matrixWorld);
    const toEnd = (end: PlanEnd, out: THREE.Vector3): HoseEnd => {
      const at = fromScene(mounted.localToWorld(end.position.clone()));
      const dir = out.clone().applyMatrix3(turn).normalize();
      return { at, out: [dir.z, dir.x, dir.y] };
    };
    // Every piston engine's fuel layer has a feed (routes-fuel.ts). The line comes down onto its inlet from above.
    const inlet = fuelInlet(fuelPlan(engine, systems, anchors))!;
    return {
      coolant: rings(coolant, 'radiator-hose').map((e) => toEnd(e, e.axis)),
      air: rings(air, 'intercooler').map((e) => toEnd(e, e.axis.clone().multiplyScalar(Math.sign(e.position.x) || 1))),
      fuel: { at: fromScene(mounted.localToWorld(inlet)), out: [0, 0, 1] },
    };
  }

  update(frame: CarFrame): void {
    this.engineModel.update(frame.engine);
    this.gearboxModel.update(frame.gearbox);
    this.chassisModel.update(frame.chassis);
    const axle = this.axleFrame;
    if (this.axleModel && axle) {
      // The propshaft and the pinion by the gearbox output, the case by the pinion through the drawn teeth, and the side
      // gears round the case by the rear wheels' difference. The wheels' angles reach the frame apart from the gearbox's
      // (each continued to the frame on its own), so the case taken from the wheels would sit a few hundredths of a
      // radian off the pinion and their teeth would cut into each other; this way every mesh in the axle is exact.
      const a = axle.angles;
      a.propFront = a.pinion = (frame.gearbox.angles[this.outputIndex] ?? 0) as Radians;
      const spin = frame.chassis.rear.spin;
      const half = (spin[0] - spin[1]) / 2;
      a.diffCase = (a.pinion / this.axleModel.ratio) as Radians;
      a.sides[0] = a.wheels[0] = (a.diffCase + half) as Radians;
      a.sides[1] = a.wheels[1] = (a.diffCase - half) as Radians;
      this.axleModel.update(axle);
    }
    this.lineModel?.turn(frame.chassis.front.spin, frame.chassis.rear.spin);
    const awd = this.awdFrame;
    if (this.awdModel && awd) {
      // The transaxle's output is the front differential's case, drawn in mesh with the shaft into the centre device,
      // which turns as many times faster as the front final drive's ratio. The centre gears hold only the axles' mean,
      // each weighted by its share of the torque: ω_in = s·ω_f + (1 − s)·ω_r. So the propshaft runs behind that shaft by
      // what the front wheels have turned over the rear ones (a rear wheel braked on the lift), and the rear final drive
      // and its side gears follow the propshaft as on the separate axle above, every mesh exact.
      const a = awd.angles;
      const ratios = this.awdRatios;
      const shaft = (frame.gearbox.angles[this.outputIndex] ?? 0) * ratios.front;
      const f = frame.chassis.front.spin;
      const r = frame.chassis.rear.spin;
      const apart = ((f[0] + f[1]) * ratios.front - (r[0] + r[1]) * ratios.rear) / 2;
      const prop = shaft - ratios.share * apart;
      a.output = a.centreCase = shaft as Radians;
      a.centreFront = (prop + apart) as Radians;
      a.centreRear = prop as Radians;
      const rear = a.axles[1]!;
      rear.prop = rear.pinion = prop as Radians;
      rear.diffCase = (prop / ratios.rear) as Radians;
      const half = (r[0] - r[1]) / 2;
      rear.sides[0] = (rear.diffCase + half) as Radians;
      rear.sides[1] = (rear.diffCase - half) as Radians;
      this.awdModel.update(awd);
    }
  }

  setView(view: ViewMode): void {
    this.engineModel.setView(view);
    this.gearboxModel.setView(view);
    this.axleModel?.setView(view);
    this.awdModel?.setView(view);
    this.lineModel?.setView(view);
    this.chassisModel.setView(view);
    for (const m of [this.exhaust, this.radiator, this.intercooler, this.fuelTank]) m?.setView(view);
    // The models cast shadows by their views; only the big bodies keep theirs.
    this.detail.limitShadows();
    this.detail.setMechanism(view === 'mechanism');
    // Views swap materials, so a highlight and a focus are laid on again.
    this.highlightSystem(this.highlighted);
    this.focusSystem(this.focused);
  }

  setExplode(amount: number): void {
    this.engineModel.setExplode(amount);
    this.gearboxModel.setExplode(amount);
    this.axleModel?.setExplode(amount);
    this.awdModel?.setExplode(amount);
    this.lineModel?.setExplode(amount);
    this.chassisModel.setExplode(amount);
  }

  setFailure(part: string | null): void {
    for (const { model } of this.models) model.setFailure(part);
  }

  /** Sorts a model's meshes into the systems their part keys belong to. */
  private classify(root: CarSystem, model: SceneModel<unknown>, group: THREE.Object3D): void {
    const note = (system: CarSystem, part: SystemPart): void => {
      const list = this.systemParts.get(system) ?? [];
      list.push(part);
      this.systemParts.set(system, list);
      const models = this.systemModels.get(system) ?? new Set();
      models.add(model);
      this.systemModels.set(system, models);
    };
    const drive = this.car.drive;
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const instances = o.userData.instanceParts as string[] | undefined;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh && instances) {
        const bySystem = new Map<CarSystem, number[]>();
        instances.forEach((key, i) => {
          const system = partSystem(key, root, drive);
          this.partSystems.set(key, system);
          bySystem.set(system, [...(bySystem.get(system) ?? []), i]);
        });
        for (const [system, list] of bySystem) note(system, { mesh, instances: list });
        return;
      }
      const keys = [...(o.userData.part ? [o.userData.part as string] : []), ...((o.userData.partOf as string[] | undefined) ?? [])];
      for (const key of keys) this.partSystems.set(key, partSystem(key, root, drive));
      // A mesh without a key, or a merged one, goes with its first part's system.
      note(keys.length ? partSystem(keys[0]!, root, drive) : root, (mesh as THREE.InstancedMesh).isInstancedMesh ? { mesh, instances: [...Array((mesh as THREE.InstancedMesh).count).keys()] } : { mesh });
    });
  }

  /** Whether this car has the system in its 3D. */
  has(system: CarSystem): boolean {
    return this.systemParts.has(system);
  }

  /** Tints one system, or none: a whole model through its own setHighlight, a part of one by an overlay. */
  highlightSystem(system: CarSystem | null): void {
    this.highlighted = system;
    for (const { model } of this.models) model.setHighlight?.(false);
    this.overlay?.dispose();
    this.overlay = null;
    if (!system) return;
    if (MODEL_TINTED.includes(system)) {
      for (const { system: s, model } of this.models) if (s === system) model.setHighlight?.(true);
      this.dropGhosts();
      return;
    }
    // A part its model leaves out at this detail is not tinted either: the tint would draw it alone.
    const parts = this.systemParts.get(system)?.filter((p) => p.mesh.layers.isEnabled(0));
    if (parts?.length) this.overlay = new HighlightOverlay(parts, TINT[system] ?? HIGHLIGHT.suspension);
    this.dropGhosts();
  }

  /**
   * Lights the power's way past the gearbox (stage C2, on the lift) in the power colour the gearbox's own meshes glow
   * in: the differential's case, the driven axle's halfshafts with their joints, and its hubs and rims. The gearbox lights
   * its gear pairs itself (meshPower), the final drive's among them, so they get no second draw here. Every glowing
   * mesh draws once more, so the glow leaves out what costs most and says least: the tyres (on the lift they carry
   * nothing), the instanced arms and bushes the halfshafts' system also holds (their other instances would draw too),
   * and with `light` (a phone, on the plan's 250 draws and 300 thousand triangles, which the overview's car nearly
   * fills) all but the halfshafts themselves: a transaxle (the 911) draws its shafts twice, the box's stubs and the
   * axle's, each with its joints, and those joints alone would take the phone past its draws; and even those only if
   * they fit in `room` more draws. A separate rear axle (the E30's) has no meshPower, so on a phone its crown wheel and
   * pinion glow here with the halfshafts and the propshaft's two tubes (its flex disc, U-joints and centre bearing left
   * out as the CV joints are, else the E30 would not fit its room; short of room still, the halfshafts go first): the
   * lift's caption names the final drive among the glowing parts.
   */
  glowPower(on: boolean, light = false, room = Number.POSITIVE_INFINITY): void {
    this.powerGlow?.dispose();
    this.powerGlow = null;
    if (!on) return;
    const axle = this.car.drive === 'rwd' ? 'rear' : 'front';
    const driven = (key: string): boolean => this.car.drive === 'awd' || key.startsWith(`susp.${axle}.`) || key.startsWith('gbx-');
    const keyOf = (p: SystemPart): string => (p.mesh.userData.part as string | undefined) ?? '';
    const skip = (key: string, system: CarSystem): boolean =>
      key === 'gbx-final-drive' || /\.tyre$/.test(key) || (light && (SHAFT_JOINT.test(key) || (system === 'final-drive' && !AXLE_GEARS.has(key))));
    let parts: SystemPart[] = [];
    const systems: CarSystem[] = light ? ['halfshafts', 'final-drive'] : ['final-drive', 'halfshafts', 'wheels'];
    for (const system of systems) {
      for (const part of this.systemParts.get(system) ?? []) {
        if (part.instances || (part.mesh as THREE.InstancedMesh).isInstancedMesh) continue;
        const key = keyOf(part);
        if (driven(key) && !skip(key, system) && part.mesh.layers.isEnabled(0)) parts.push(part);
      }
    }
    // Short of room, a separate rear axle keeps its gears and propshaft glowing (the caption names them) without the halfshafts.
    if (light && parts.length > room) {
      const axleParts = parts.filter((p) => keyOf(p).startsWith('gbx-axle-'));
      parts = axleParts.length <= room ? axleParts : [];
    }
    if (parts.length) this.powerGlow = new HighlightOverlay(parts, POWER);
  }

  /** Meshes a frame draws now (detail.ts, drawn): what the phone's budget is counted in. */
  drawnMeshes(): number {
    let n = 0;
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && drawn(o)) n++;
    });
    return n;
  }

  /** The system tinted now. */
  get highlight(): CarSystem | null {
    return this.highlighted;
  }

  /**
   * Puts one system in focus: the models it has no part in fade to a ghost, the ones it has parts in come at full
   * detail. Null brings the whole car back, at the overview's detail.
   */
  focusSystem(system: CarSystem | null): void {
    this.focused = system;
    const keep = system ? (this.systemModels.get(system) ?? new Set()) : null;
    this.faded.clear();
    for (const { model } of this.models) {
      const fades = !!keep && !keep.has(model);
      model.setGhost?.(fades ? GHOST_ALPHA : 1);
      if (fades) this.faded.add(model.group);
    }
    // The engine's feed shows with the engine, as the fuel layer would on its page.
    this.fuelTank?.setFlow(system === 'engine' || system === 'fuel');
    this.detail.set(keep ?? new Set());
    this.dropGhosts();
  }

  /** On a phone what the system in focus does not need gives way to it (phone-room.ts); a focus or a tint laid on asks again. */
  setPhone(on: boolean): void {
    if (on === this.onPhone) return;
    this.onPhone = on;
    // Laid on again, as after a change of view: a phone may also leave out small parts, and their tint with them.
    this.focusSystem(this.focused);
    this.highlightSystem(this.highlighted);
  }

  private dropGhosts(): void {
    const keep = this.focused && this.onPhone ? this.systemModels.get(this.focused) : null;
    // The heavy ones first, then the car's own bodies, whose few draws only the four-wheel-drive car's gearbox asks for.
    const inner: Array<SceneModel<unknown> | null> = [this.gearboxModel, this.engineModel, this.axleModel, this.awdModel, this.intercooler, this.radiator, this.exhaust];
    const groups = (kept: boolean): THREE.Object3D[] => inner.flatMap((m) => (m && !!keep?.has(m) === kept ? [m.group] : []));
    if (keep) {
      this.detail.set(keep);
      for (const group of groups(true)) group.visible = true;
      dropGhosts(this.group, groups(false));
      // Short of room still (the halfshafts of a four-wheel-drive car are parts of three models): a model whose small
      // parts are another system's (the gearbox's synchros) does without them.
      const parts = new Set(this.systemParts.get(this.focused!)?.map((p) => p.mesh));
      const full = fitsPhone(this.group) ? keep : new Set([...keep].filter((m) => this.detail.leavesOut(m, parts)));
      this.detail.set(full);
    } else if (this.ghostsDropped) for (const group of groups(false)) group.visible = true;
    this.ghostsDropped = !!keep;
  }

  /**
   * What the focus has faded and what is lit (SceneModel.standing): the system in focus, the power's way, and what a page
   * lights itself (a step of «How a car works»). The tint that follows the pointer over the whole car lights nothing: it
   * comes from a pick.
   */
  standing(object: THREE.Object3D, instance?: number): Standing | null {
    let faded = false;
    if (this.faded.size) for (let o: THREE.Object3D | null = object; o && !faded; o = o.parent) faded = this.faded.has(o);
    const lit = !!this.subject?.has(object) || isTinted(object, instance, this.focused ? null : this.overlay);
    return lit || faded ? { lit, faded } : null;
  }

  /** The system in focus now. */
  get focus(): CarSystem | null {
    return this.focused;
  }

  /**
   * The bounds of a system's parts as the view shows them, in the world; all of its parts when the view hides every
   * one (the mechanism view hides the radiator's core).
   */
  systemBox(system: CarSystem): THREE.Box3 {
    this.group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const parts = this.systemParts.get(system) ?? [];
    const one = new THREE.Box3();
    const matrix = new THREE.Matrix4();
    const add = (visibleOnly: boolean): void => {
      for (const { mesh, instances } of parts) {
        if (visibleOnly && !drawn(mesh)) continue;
        const geometry = mesh.geometry;
        geometry.boundingBox ?? geometry.computeBoundingBox();
        if (instances) {
          const inst = mesh as THREE.InstancedMesh;
          for (const i of instances) {
            inst.getMatrixAt(i, matrix);
            box.union(one.copy(geometry.boundingBox!).applyMatrix4(matrix.premultiply(mesh.matrixWorld)));
          }
        } else {
          box.union(one.copy(geometry.boundingBox!).applyMatrix4(mesh.matrixWorld));
        }
      }
    };
    add(true);
    if (box.isEmpty()) add(false);
    return box;
  }

  /**
   * The cards the parts answer with. In the overview every part names its system (`cards`, over SYSTEM_CARDS); the
   * parts of the system in focus answer with their own cards from their section's model or registry, and so do the ones
   * `lit` outside it (a step of «How a car works» lights the flywheel on the gearbox's step).
   */
  setCards(cards: Partial<Record<CarSystem, PartInfo>>, focus: CarSystem | null, lit?: ReadonlySet<string>): void {
    for (const [key, system] of this.partSystems) {
      if (system === focus || lit?.has(key)) {
        const own = this.models.map(({ model }) => model.parts?.[key]).find((info) => info) ?? this.chassisModel.parts[key];
        if (own) this.parts[key] = own;
        else delete this.parts[key];
      } else {
        this.parts[key] = cards[system] ?? SYSTEM_CARDS[system];
      }
    }
  }

  setHighlight(on: boolean): void {
    for (const { model } of this.models) model.setHighlight?.(on);
  }

  setGhost(alpha: number): void {
    for (const { model } of this.models) model.setGhost?.(alpha);
  }

  setRenderBand(base: number): void {
    this.engineModel.setRenderBand(base + CAR_BANDS.engine);
    this.gearboxModel.setRenderBand(base + CAR_BANDS.gearbox);
    this.axleModel?.setRenderBand(base + CAR_BANDS.gearbox);
    this.awdModel?.setRenderBand(base + CAR_BANDS.gearbox);
    this.chassisModel.setRenderBand(base + CAR_BANDS.chassis);
    for (const m of [this.exhaust, this.radiator, this.intercooler, this.fuelTank]) m?.setRenderBand(base + CAR_BANDS.ancillary);
  }

  /**
   * Named points in the assembly's frame (front-axle frame in scene units): the engine's flywheel plane and the
   * gearbox's bellhousing, which meet; the record's crankFront as the engine draws it; the exhaust line's end; and every
   * chassis anchor ('front.left.wheelCentre', 'front.left.diffOutput', …).
   */
  anchors(): Record<string, THREE.Vector3> {
    this.group.updateMatrixWorld(true);
    const world = (o: THREE.Object3D, p: THREE.Vector3): THREE.Vector3 => this.group.worldToLocal(o.localToWorld(p.clone()));
    const engine = this.engineModel.anchors();
    const out: Record<string, THREE.Vector3> = {
      flywheel: world(this.engineModel.group, engine.flywheel!),
      crankFront: world(this.engineModel.group, engine.crankFront!),
      bellhousing: world(this.gearboxModel.group, this.gearboxModel.anchors().bellhousing!),
      exhaustEnd: world(this.exhaust.group, this.exhaust.route.curve.getPointAt(1)),
    };
    for (const [k, v] of Object.entries(this.chassisModel.anchors())) out[k] = world(this.chassisModel.group, v);
    return out;
  }

  dispose(): void {
    this.overlay?.dispose();
    this.powerGlow?.dispose();
    this.engineModel.dispose();
    this.gearboxModel.dispose();
    this.axleModel?.dispose();
    this.awdModel?.dispose();
    this.chassisModel.dispose();
    for (const m of [this.exhaust, this.radiator, this.intercooler, this.fuelTank]) m?.dispose();
  }
}
