// Declarative description of a gearbox: rotating members, gears, permanent links, shift elements and the shift matrix.
// Ratios, degrees of freedom, the power path and mesh phases are derived from it (topology.ts), never stored.
//
// Conventions (docs/gearbox-model.md):
// - SI inside the core: rad, rad/s, N·m, kg·m², m. Gear geometry is in millimetres, like the data.
// - Every member turns positive in the crank's direction (clockwise seen from the front, as in kinematics.ts). An
//   external mesh flips the sign, so a reverse gear has a negative ratio; published reverse ratios are magnitudes.
// - i = ω_in/ω_out, signed.
// - Shaft axes run along Z, the gearbox front (the engine side) is +Z, like the crankshaft. Axes sit in the XY plane
//   in millimetres; 1 scene unit = 100 mm.
//
// This file and everything under src/drivetrain/ is plain data and maths: no DOM, no Web Audio, no t().

import type {
  Degrees, FrictionCoefficient, JoulesPerKelvin, KelvinDifference, KilogramSquareMetres, Kilowatts, MetresPerS, Millimetres, NewtonMetres,
  NewtonMetreSecondsPerRad, NewtonMetresPerRad, Newtons, RadPerS, Rpm, Seconds,
} from '../shared/units.ts';

/** A shaft line: where rotating members sit, in mm from the gearbox centre line (the input shaft). */
export interface AxisDef {
  id: string;
  x: Millimetres;
  y: Millimetres;
  /**
   * A crown wheel's axis runs across the shafts, along X, through (x, y) at this depth, mm behind the front face (like
   * GearDef.z). A gear on it has its `z` along X from that crossing. Absent: the axis runs along Z.
   */
  across?: Millimetres;
}

/** Anything that turns as one body: a shaft with its fixed gears, a loose gear, a carrier, a drum. */
export interface MemberDef {
  id: string;
  axis: string;
  /** Inertia not carried by its gears (shaft, hub, drum, disc), kg·m². Gears add their own from geometry. */
  inertia?: KilogramSquareMetres;
  /** Planets turn with this carrier: their axis orbits the carrier's. */
  carrier?: string;
  /** Number of planets this member stands for. */
  count?: number;
}

export interface GearDef {
  id: string;
  member: string;
  teeth: number;
  /** Normal module, mm. */
  module: Millimetres;
  /** Helix angle at the reference circle, degrees. Positive is a right hand, 0 is spur. */
  helix: Degrees;
  /** Normal pressure angle, degrees. */
  pressureAngle: Degrees;
  /** Profile shift coefficient. */
  shift: number;
  /** Face width, mm. */
  faceWidth: Millimetres;
  /** Middle of the face along the shaft, mm behind the gearbox front face. */
  z: Millimetres;
  /** Bore through the gear body, mm: a loose gear's needle bearing seat. Absent: solid to the axis. */
  bore?: Millimetres;
  internal?: boolean;
  /** Bevel or hypoid: pitch cone angle, degrees. Its pair meshes across the shafts (AxisDef.across). */
  cone?: Degrees;
}

/** z_a·(ω_a − ω_c) ± z_b·(ω_b − ω_c) = 0, minus for an internal pair. Without a carrier ω_c = 0. */
export interface MeshDef {
  a: string;
  b: string;
  carrier?: string;
  /**
   * A crown wheel on the other side of its pinion turns the other way: the bevel row's sign flips (z_a·ω_a − z_b·ω_b
   * = 0), so the case's positive turning stays forward. Only for a bevel pair; a dual-clutch box whose pinion shaft
   * turns with the crank needs it (layouts/dct.ts). In the crown wheel's own frame, turned toward the pinion, the plain
   * relation holds, so the 3D turns such a crown wheel by the negative of its angle (dct-model.ts).
   */
  flip?: boolean;
}

export type ElementKind = 'clutch' | 'brake' | 'synchro' | 'dog' | 'oneway' | 'variator';

export interface FrictionDef {
  /** Friction faces: 2 for a single dry disc, twice the plates for a pack. */
  faces: number;
  /** Inner and outer radius of the facing, mm. */
  rIn: Millimetres;
  rOut: Millimetres;
  muStatic: FrictionCoefficient;
  muKinetic: FrictionCoefficient;
  /** Stribeck decay of the static excess, rad/s. Judder appears where the slope is negative. */
  stribeck: RadPerS;
  /** Clamp force at full command, N. */
  clampN: Newtons;
  /** Command to clamp: diaphragm spring, hydraulic piston with fill time, or electric. */
  actuator: 'diaphragm' | 'hydraulic' | 'electric';
}

export interface SynchroDef {
  cones: 1 | 2 | 3;
  /** Cone half angle α, degrees. */
  coneHalfAngle: Degrees;
  /** Mean radius of the outer cone, mm; further cones sit inside it (synchro-math.ts). */
  coneRadius: Millimetres;
  /** Width of each cone face, mm; synchro-math.ts takes an estimate without it. */
  coneWidth?: Millimetres;
  muCone: FrictionCoefficient;
  /** Half the roof angle of the blocking chamfers, from the shaft axis, degrees. */
  chamfer: Degrees;
  /** Radius of the blocking chamfers, mm. */
  chamferRadius: Millimetres;
  muChamfer: FrictionCoefficient;
  /** Engagement (dog) teeth on the gear, for the crunch pitch and the 3D. */
  dogTeeth: number;
  /** Sleeve travel from neutral to engaged, mm. */
  travel: Millimetres;
}

export interface ElementDef {
  id: string;
  kind: ElementKind;
  a: string;
  /** Null: the case. */
  b: string | null;
  friction?: FrictionDef;
  synchro?: SynchroDef;
  dog?: { teeth: number; backlashDeg: Degrees; backCutDeg: Degrees };
  /** Sleeve, rail or drum track that moves it, for the lever, the interlock and the 3D. */
  actuator?: string;
}

/** One line of the shift matrix: which elements are closed in this gear. */
export interface GearState {
  name: string;
  closed: string[];
}

export interface GearboxSpec {
  id: string;
  kind: 'layshaft' | 'transaxle' | 'dct' | 'sequential' | 'planetary' | 'cvt' | 'power-split';
  axes: AxisDef[];
  members: MemberDef[];
  gears: GearDef[];
  meshes: MeshDef[];
  /** Permanent rigid joins, ω_a = ω_b (8HP: S1 = S2, C1 = R4…). */
  couplings: Array<[string, string]>;
  /** Members bolted to the case, ω = 0: the carrier of the Prius's MG2 reduction set. Absent: none. */
  grounded?: string[];
  elements: ElementDef[];
  /** In driver order: R, N, 1…n (or P, R, N, D for the selector). */
  states: GearState[];
  /** The state of a creeper gear below first ('L'), last among the states: chosen by hand, never part of the shift order. */
  crawler?: string;
  input: string;
  output: string;
  /** The solver stage adds the launch element, the damper and the spin losses; the kinematics needs none of them. */
  launch?: LaunchDef;
  damper?: DamperDef;
  variator?: VariatorDef;
  motors?: MotorDef[];
  spinLoss?: SpinLossDef;
  /** Mesh efficiency per tooth contact, rolling power. */
  meshEfficiency: number;
  /** Where the shift sleeves sit along their shaft, for the 3D and the shift lever. Layouts without sleeves leave it out. */
  sleeves?: SleevePlace[];
  /**
   * A transaxle's final drive inside the case: the pinion on the output shaft turns the differential case, which is
   * then the spec's `output`, so the state ratios are overall (speed times final drive). Absent: the box ends at its
   * output shaft and the final drive is the car's (DriveCar.finalDrive). A dual-clutch box always ends at its
   * differential case and names the pair only where the drive may leave ahead of it (DctFinalDesc.outputAhead).
   */
  finalDrive?: FinalDriveDef;
  /** Where the plate packs of an automatic's clutches and brakes sit, for the 3D. Layouts without packs leave it out. */
  packs?: PackPlace[];
}

/** A clutch's or brake's plate pack round the axis (layouts/planetary.ts), in mm. */
export interface PackPlace {
  element: string;
  /** Middle of the pack, mm behind the gearbox front face (like GearDef.z). */
  z: Millimetres;
  /** Inner and outer radius of the plates, mm. */
  rIn: Millimetres;
  rOut: Millimetres;
  /** Friction plates; as many steel plates sit between them. */
  plates: number;
}

export interface FinalDriveDef {
  /** Gear ids: the pinion on the output shaft and the ring gear on the differential case. */
  pinion: string;
  ring: string;
  /** The output shaft's member: a speed's own ratio is its speed over this member's. */
  shaft: string;
  /** 'helical': the case turns on an axis parallel to the shafts (transverse engine); 'bevel': across them. */
  kind: 'helical' | 'bevel';
  /** Bevel: the side of the pinion's axis along X the crown wheel sits on, +1 toward +X. */
  side?: 1 | -1;
}

/** A shift sleeve on its shaft: its hub sits still at `z`, the sleeve slides toward the gear on either side. */
export interface SleevePlace {
  id: string;
  /** Middle of the hub, mm behind the gearbox front face (like GearDef.z). */
  z: Millimetres;
  /** Hub and sleeve width, mm. */
  width: Millimetres;
  /** Space between the hub and the gear face on each side, for the dog ring and the blocker ring, mm. */
  gap: Millimetres;
  /** Element engaged by pushing the sleeve forward (toward the engine) and backward; null engages nothing. */
  front: string | null;
  back: string | null;
  /** Member whose shaft carries the hub. Absent: the spec's output (a layshaft box's sleeves all sit on its output shaft). */
  shaft?: string;
}

export type LaunchDef =
  | { kind: 'clutch'; element: string }
  | { kind: 'dual-clutch'; elements: [string, string] }
  | { kind: 'converter'; kStall: number; curve: 'gm-6t40'; lockup: string }
  | { kind: 'none' };

/** Spring between the crank and the gearbox. There always is one; a "solid" disc is a stiff 'disc'. */
export interface DamperDef {
  kind: 'disc' | 'dmf' | 'converter';
  /** N·m/rad. */
  stiffness: NewtonMetresPerRad;
  /** N·m·s/rad. */
  damping: NewtonMetreSecondsPerRad;
  /** Mass behind the spring before the launch element: DMF secondary, disc ring, converter cover and impeller. */
  inertia: KilogramSquareMetres;
}

export interface VariatorDef {
  kind: 'push-belt' | 'chain' | 'toroidal';
  primary: string;
  secondary: string;
  rMin: Millimetres;
  rMax: Millimetres;
  centre: Millimetres;
  sheaveHalfAngle: Degrees;
  mu: FrictionCoefficient;
  safety: number;
  /** Fastest ratio change the hydraulics allow, 1/s. */
  maxRate: number;
}

export interface MotorDef {
  id: string;
  member: string;
  maxNm: NewtonMetres;
  maxKw: Kilowatts;
  maxRpm: Rpm;
}

export interface SpinLossDef {
  /** Drag at the input, N·m: a + b·ω, at 90 °C. */
  a: NewtonMetres;
  b: NewtonMetreSecondsPerRad;
  /** Pump drag for automatics, N·m at 1000 rpm, rising linearly. */
  pump?: NewtonMetres;
}

/**
 * The "hump" of a viscous coupling: after long slip the heated silicone swells until the plates touch, and the coupling
 * all but locks until it cools (control/viscous-hump.ts, stage V1b). Temperatures are rises above the surroundings.
 * No maker publishes these for a road car's coupling: they are estimates wherever they are used.
 */
export interface ViscousHumpDef {
  /** What the touching plates hold at the hump's height, N·m between the coupling's two halves. */
  maxNm: NewtonMetres;
  /** The rise at which the plates touch, and the one at which they have let go again, K. */
  onK: KelvinDifference;
  offK: KelvinDifference;
  /** Heat capacity of the plates, the housing and the fluid, J/K, and the time constant of their cooling, s. */
  heatJPerK: JoulesPerKelvin;
  coolingS: Seconds;
}

/**
 * How a differential shares torque between its two outputs.
 *
 * A plate (clutch-pack) differential is described the way makers publish it, by its locking value
 * S = (T_high − T_low)/(T_high + T_low) on drive and on coast (BMW's "Sperrwert 25 %" is S = 0.25, a torque bias
 * ratio of (1 + S)/(1 − S)), plus the spring preload. Equal values make it 2-way, coast 0 makes it 1-way. The ramp
 * angles, plate count and radii that produce S are not published for any car in the catalogue, so they are not data.
 * An absent preload, locking value or torque bias ratio means it is not published; the solver stage decides how to
 * treat it (Honda names the Civic's helical differential but no bias ratio, Porsche the 911's plate lock but no value).
 * The solver (stage K6a) takes a helical or Torsen one by the same law with S = (TBR − 1)/(TBR + 1) on drive and
 * coast, an absent ratio as HELICAL_TBR_ESTIMATE (final-drive.ts) and an absent preload as none. A viscous one's
 * coefficient is the coupling's own between the two side gears, so the halfshafts differ by 2·c·Δω.
 */
export type DifferentialDef =
  /** `lock`: a dog the driver closes ties the side gears together (final-drive.ts, DIFF_LOCK); absent, there is none. */
  | { kind: 'open'; lock?: true }
  | { kind: 'plate'; lockDrive?: number; lockCoast?: number; preloadNm?: NewtonMetres }
  | { kind: 'torsen' | 'helical'; tbr?: number; preloadNm?: NewtonMetres }
  /** `hump`: the self-locking after long slip, only between the axles (a centre device); absent, a plain damper. */
  | { kind: 'viscous'; nmPerRadS: NewtonMetreSecondsPerRad; hump?: ViscousHumpDef }
  | { kind: 'locked' }
  /** Haldex-type, only as a centre device. */
  | { kind: 'coupling'; maxNm: NewtonMetres; lagS: Seconds; control: 'slip' | 'predictive'; openOnBrake?: boolean; taper?: SpeedTaper; decouple?: DecoupleRule; letGo?: LetGoRule };

/**
 * When a coupling's control cuts the axle behind it off (control/coupling.ts), with the dog on that axle's halfshaft
 * (AwdAxle.decoupler), and how it brings the axle back. No maker publishes these: they are estimates wherever they are
 * used (DECOUPLE_ESTIMATE).
 */
export interface DecoupleRule {
  /** With the pedal above this, 0–1, the axle is wanted. */
  throttle: number;
  /** So it is with the driven axle's shaft faster or slower than the other one's by more than this share of its speed. */
  slip: number;
  /** Neither for this long, s, nor a slippery road the driven axle could not manage alone: the coupling opens, and once it holds nothing, the dog. */
  holdS: Seconds;
  /** What the coupling holds to bring the standing shaft up to speed before the dog goes in, N·m. */
  syncNm: NewtonMetres;
}

/**
 * When a coupling lets go of an axle on whole halfshafts: DecoupleRule's thresholds without its dog, so the plates hold
 * nothing while nobody needs the axle, and its shafts go on turning with the wheels. Estimates as well.
 */
export type LetGoRule = Pick<DecoupleRule, 'throttle' | 'slip' | 'holdS'>;

/**
 * A coupling's clamp fading with road speed: all of it up to fromMs, `share` of it from toMs on, m/s, straight between
 * [the shape is ours; no maker's curve is known to the site].
 */
export interface SpeedTaper {
  fromMs: MetresPerS;
  toMs: MetresPerS;
  share: number;
}
