// Laws of the launch parts and the shift elements, shared by the core builder (core.ts), the solver (solver.ts) and
// the tables: friction with the Stribeck rise at low slip, the clutch pedal, the torsional dampers and their
// defaults, the disc heat. Plain maths and data, no state: the audio thread runs it too.
//
// Defaults are estimates checked against published bands (docs/gearbox-model.md, the dynamics section). A car or a
// gearbox with its own data overrides them.

import {
  Celsius, type CrankNm, Degrees, FrictionCoefficient, Hertz, type JoulesPerKelvin, KilogramSquareMetres, type Metres, Millimetres, NewtonMetres,
  NewtonMetreSecondsPerRad, NewtonMetresPerRad, type Newtons, RadPerS, Seconds,
} from '../shared/units.ts';
import type { DamperDef, FrictionDef, SpinLossDef, SynchroDef } from './spec.ts';

/** Dry organic facing: static and kinetic friction [estimate inside 0.25–0.37 from the patent, research §6]. @source gearboxes/dry-friction */
export const DRY_ORGANIC = { muStatic: FrictionCoefficient(0.3), muKinetic: FrictionCoefficient(0.27) } as const;
/** Wet pack in ATF [estimate, research §6: 0.10–0.15]. @source gearboxes/wet-clutch */
export const WET_PACK = { muStatic: FrictionCoefficient(0.13), muKinetic: FrictionCoefficient(0.11) } as const;
/** Slip speed over which the static excess of a dry facing decays, rad/s [estimate: about 0.3 m/s at the mean radius]. @source gearboxes/stribeck */
export const DRY_STRIBECK = RadPerS(3);
/** Clutch capacity over the engine's peak torque [research §6: 1.2–1.5]. @source gearboxes/dry-clutch */
export const CLUTCH_RESERVE = 1.4;

/** Slip below which a slipping element is offered the lock (Karnopp's zero-velocity band), rad/s. @source gearboxes/friction-lock */
export const LOCK_SLIP = RadPerS(0.05);
/**
 * The ideal synchroniser lets the sleeve through once the slip is inside this window, rad/s (gearbox plan: unblock).
 * @source gearboxes/ideal-synchro
 */
export const SYNC_WINDOW = RadPerS(0.5);

/** Mean friction radius for uniform wear, m: (r_in + r_out)/2, the data in mm. @source gearboxes/friction-capacity */
export const meanRadius = (f: FrictionDef): Metres => ((f.rIn + f.rOut) / 2000) as Metres;

/** Torque per unit of friction coefficient at full clamp, F·r_m·z, N·m. @source gearboxes/friction-capacity */
export const clampTorque = (f: FrictionDef): NewtonMetres => (f.clampN * meanRadius(f) * f.faces) as NewtonMetres;

/** Static capacity at full clamp, N·m: μ_s·F·r_m·z. @source gearboxes/friction-capacity */
export const staticCapacity = (f: FrictionDef): NewtonMetres => (f.muStatic * clampTorque(f)) as NewtonMetres;

/**
 * The Stribeck law in plain numbers, for the solver's flat arrays: μ(Δω) = μ_k + (μ_s − μ_k)·e^{−|Δω|/ω_s},
 * continuous at zero with μ_s.
 * @source gearboxes/stribeck
 */
export const stribeckMu = (muStatic: number, muKinetic: number, stribeck: number, slip: number): number =>
  muKinetic + (muStatic - muKinetic) * Math.exp(-Math.abs(slip) / stribeck);

/** dμ/d|Δω| of stribeckMu: negative on the whole decay, steepest at zero slip. This slope is what lets a clutch judder. @source gearboxes/stribeck */
export const stribeckSlope = (muStatic: number, muKinetic: number, stribeck: number, slip: number): number =>
  (-(muStatic - muKinetic) / stribeck) * Math.exp(-Math.abs(slip) / stribeck);

/** Friction coefficient of a facing at this slip (stribeckMu). */
export const frictionMu = (f: Pick<FrictionDef, 'muStatic' | 'muKinetic' | 'stribeck'>, slip: RadPerS): FrictionCoefficient =>
  stribeckMu(f.muStatic, f.muKinetic, f.stribeck, slip) as FrictionCoefficient;

/** dμ/d|Δω| of a facing at this slip (stribeckSlope). */
export const frictionSlope = (f: Pick<FrictionDef, 'muStatic' | 'muKinetic' | 'stribeck'>, slip: RadPerS): number =>
  stribeckSlope(f.muStatic, f.muKinetic, f.stribeck, slip);

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Share of the full clamp a diaphragm-spring clutch gives at this pedal position, 0 released … 1 floored: free play
 * to 0.3, then the falling Belleville curve, F = F_max·(1 − smoothstep(0.35, 0.75, pedal)) [estimate of the shape].
 * @source gearboxes/pedal-curve
 */
export const pedalClamp = (pedal: number): number => 1 - smoothstep(0.35, 0.75, pedal);

/**
 * The pedal position that gives this share of the clamp, pedalClamp's inverse: 0 (the pedal up) for a full clamp, 0.75
 * for an open clutch. smoothstep's inverse is ½ − sin(asin(1 − 2s)/3).
 * @source gearboxes/pedal-curve
 */
export const clampPedal = (clamp: number): number => {
  const s = 1 - Math.min(1, Math.max(0, clamp));
  if (s <= 0) return 0;
  return 0.35 + 0.4 * (0.5 - Math.sin(Math.asin(1 - 2 * s) / 3));
};

/**
 * A dry single-plate clutch for a car whose own clutch is not in the data yet: a 228 mm organic disc with a 152 mm
 * inner diameter, two faces, the clamp sized for CLUTCH_RESERVE times the engine's peak torque [estimate].
 * @source gearboxes/dry-clutch
 */
export function dryClutch(engineMaxNm: CrankNm, outerMm = 228, innerMm = 152): FrictionDef {
  const rOut = outerMm / 2;
  const rIn = innerMm / 2;
  const faces = 2;
  const clampN = (CLUTCH_RESERVE * engineMaxNm) / (DRY_ORGANIC.muStatic * ((rIn + rOut) / 2000) * faces);
  return { faces, rIn: rIn as Millimetres, rOut: rOut as Millimetres, ...DRY_ORGANIC, stribeck: DRY_STRIBECK, clampN: clampN as Newtons, actuator: 'diaphragm' };
}

/** Viscous damping that gives the damping ratio ζ to two masses on a spring, N·m·s/rad. */
export const dampingFor = (zeta: number, stiffness: NewtonMetresPerRad, j1: KilogramSquareMetres, j2: KilogramSquareMetres): NewtonMetreSecondsPerRad => (2 * zeta * Math.sqrt((stiffness * j1 * j2) / (j1 + j2))) as NewtonMetreSecondsPerRad;

/** The two masses the gearbox plan quotes the damper defaults on: the engine of KAIST and a disc ring, kg·m². @source gearboxes/clutch-damper */
const REFERENCE_ENGINE = 0.2;
/** @source gearboxes/clutch-damper */
export const DISC_RING = KilogramSquareMetres(0.003);
/** Damping ratio of a disc damper [estimate, gearbox plan]. @source gearboxes/clutch-damper */
const DISC_ZETA = 0.1;

/**
 * Damper in the clutch disc [estimate checked against the LuK bands]: 1500 N·m/rad (26 N·m/°), the disc ring behind
 * the springs 0.003 kg·m², ζ 0.1 between the KAIST engine and the ring.
 * @source gearboxes/clutch-damper
 */
export const DISC_DAMPER: DamperDef = {
  kind: 'disc',
  stiffness: NewtonMetresPerRad(1500),
  damping: dampingFor(DISC_ZETA, NewtonMetresPerRad(1500), KilogramSquareMetres(REFERENCE_ENGINE), DISC_RING),
  inertia: DISC_RING,
};

/**
 * The clutch disc's hub with its flange, side plates and springs, which the model keeps on the input shaft whatever
 * the clutch does [estimate: about 1 kg of steel at 40–70 mm for a 228 mm disc]. With the clutch open that is right;
 * locked, a real disc's side plates carry the facings on the engine side of the springs (docs/gearbox-model.md, the
 * limits of the disc order). The ring with the facings is the damper's `inertia`.
 * @source gearboxes/clutch-damper
 */
export const DISC_HUB = KilogramSquareMetres(0.003);

/** The outer diameter DISC_HUB and DISC_RING are estimated at, mm: dryClutch's. @source gearboxes/clutch-damper */
export const DISC_REFERENCE_MM = Millimetres(228);

/**
 * A whole dry clutch disc, hub and facings, kg·m²: with the clutch open all of it turns with the input shaft, so this
 * is what a synchroniser brings to speed besides the gearbox. Discs of one build and thickness: the inertia goes with
 * the fourth power of the diameter and with the number of discs [estimate at 228 mm: 0.003 + 0.003]. The solver keeps
 * the facings on the engine's side of the clutch (docs/gearbox-model.md, the limits of the disc order).
 * @source gearboxes/clutch-damper
 */
export const discInertia = (outerMm = DISC_REFERENCE_MM, discs = 1): KilogramSquareMetres => ((DISC_HUB + DISC_RING) * discs * (outerMm / DISC_REFERENCE_MM) ** 4) as KilogramSquareMetres;

/**
 * Dual-mass flywheel of KAIST (research §15.1): arc springs 215 N·m/rad, 10 N·m·s/rad, secondary 0.086 kg·m².
 * @source gearboxes/dual-mass-flywheel
 */
export const DMF_DAMPER: DamperDef = { kind: 'dmf', stiffness: NewtonMetresPerRad(215), damping: NewtonMetreSecondsPerRad(10), inertia: KilogramSquareMetres(0.086) };

/** Damping ratio of a dual-mass flywheel's arc springs at idle [estimate, see DMF_IDLE_DAMPER]. @source gearboxes/flywheel-at-idle */
const DMF_IDLE_ZETA = 0.05;

/**
 * The dual-mass flywheel at idle (stage 18a). The arc springs' friction is very low for the small angles of the firing
 * pulses and high only for the large ones of tip-in, back-out and the resonance at a start (LuK 1994, figures 5, 8 and
 * 10). A linear damper holds one value: the KAIST damping of DMF_DAMPER, chosen for shifts, stands for the large angles,
 * and with it a fifth of the firing pulses would get through at idle. This one is for idle [estimate: ζ 0.05 between
 * the KAIST engine and the secondary].
 * @source gearboxes/flywheel-at-idle
 */
export const DMF_IDLE_DAMPER: DamperDef = { ...DMF_DAMPER, damping: dampingFor(DMF_IDLE_ZETA, DMF_DAMPER.stiffness, KilogramSquareMetres(REFERENCE_ENGINE), DMF_DAMPER.inertia) };

/** Highest mode a damper may have, Hz: the step budget leaves the worklet a sixfold margin above it (gearbox plan). @source gearboxes/stiff-disc */
export const STIFF_DISC_HZ = Hertz(150);

/**
 * A "solid" racing disc: the stiffest spring that keeps the mode between the engine and the ring at STIFF_DISC_HZ in
 * the lightest configuration (clutch slipping, only the ring behind the spring): k = (2π·150)²/(1/J_e + 1/J_d). A
 * real solid disc is stiffer still; the model stops here so that a 1 ms step stays stable (hω ≈ 0.94).
 * @source gearboxes/stiff-disc
 */
export function stiffDisc(engineInertia: KilogramSquareMetres, ring = DISC_RING): DamperDef {
  const stiffness = (2 * Math.PI * STIFF_DISC_HZ) ** 2 / (1 / engineInertia + 1 / ring);
  return { kind: 'disc', stiffness: stiffness as NewtonMetresPerRad, damping: dampingFor(DISC_ZETA, stiffness as NewtonMetresPerRad, engineInertia, ring), inertia: ring };
}

/** Spin loss of a manual gearbox at the input, a + b·ω N·m [order-of-magnitude estimate, research §15.4]. @source gearboxes/spin-loss-manual */
export const MANUAL_SPIN_LOSS: SpinLossDef = { a: NewtonMetres(0.5), b: NewtonMetreSecondsPerRad(0.0015) };
/**
 * Speed below which the constant part of the spin loss fades linearly to zero, so it never chatters at rest, rad/s.
 * @source gearboxes/spin-loss-manual
 */
export const SPIN_LOSS_FADE = RadPerS(1);

/**
 * Synchroniser of the research example (§4.2, §4.3) for a gearbox whose own rings are not in the data: one brass
 * cone of 35 × 8 mm at 6.5°, μ 0.10, chamfers at 60° from the axis (a 120° roof) on 40 mm, μ 0.06, 36 dog teeth,
 * 8 mm of sleeve travel [estimate]. It blocks with a margin of 1.5.
 * @source gearboxes/synchro-example
 */
export const ESTIMATED_SYNCHRO: SynchroDef = {
  cones: 1,
  coneHalfAngle: Degrees(6.5),
  coneRadius: Millimetres(35),
  coneWidth: Millimetres(8),
  muCone: FrictionCoefficient(0.1),
  chamfer: Degrees(60),
  chamferRadius: Millimetres(40),
  muChamfer: FrictionCoefficient(0.06),
  dogTeeth: 36,
  travel: Millimetres(8),
};

/**
 * The same synchroniser for a box of this centre distance: the example's cone and chamfers sit in the E30's 76 mm box,
 * and the rings follow the shafts, so their radii go with it [estimate].
 * @source gearboxes/synchro-example
 */
export const estimatedSynchro = (centreMm: Millimetres): SynchroDef => ({
  ...ESTIMATED_SYNCHRO, coneRadius: ((ESTIMATED_SYNCHRO.coneRadius * centreMm) / 76) as Millimetres, chamferRadius: ((ESTIMATED_SYNCHRO.chamferRadius * centreMm) / 76) as Millimetres,
});

/** Specific heat of the cast-iron pressure plate, J/(kg·K) (gearbox plan). @source gearboxes/clutch-heat */
const PLATE_HEAT = 460;
/** @source gearboxes/clutch-heat */
const PLATE_DENSITY = 7200;
/** Thickness of the pressure plate's friction ring, mm [estimate]. @source gearboxes/clutch-heat */
const PLATE_THICKNESS = 15;
/** Time constant of the plate cooling in the bell housing, s [estimate, gearbox plan]. @source gearboxes/clutch-heat */
export const DISC_COOLING_S = Seconds(60);
/** Air in the bell housing of a warm car, °C [estimate]. @source gearboxes/clutch-heat */
export const BELL_HOUSING_C = Celsius(40);

/** Heat capacity of what the slip heats, J/K: the pressure plate's ring over the facing, its size from the facing. @source gearboxes/clutch-heat */
export function plateHeatCapacity(f: FrictionDef): JoulesPerKelvin {
  const area = Math.PI * ((f.rOut / 1000) ** 2 - (f.rIn / 1000) ** 2);
  return (area * (PLATE_THICKNESS / 1000) * PLATE_DENSITY * PLATE_HEAT) as JoulesPerKelvin;
}
