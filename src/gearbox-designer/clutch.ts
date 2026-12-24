// The designer's clutch and damper (gearbox plan, the designer's model: clutch; stage K9b): the clutch's margin over
// the engine's peak torque, the work of a standard launch and how far it heats the pressure plate, and the damper's
// mode at idle against the firing frequency. Plain maths: no DOM, no text.
//
// - Margin: T_static/T_peak with T_static = μ_s·F·r_m·z (research §6), where 1.2–1.5 is usual; of a dual-clutch box
//   the weaker of its two clutches.
// - Standard launch: the engine held at 2000 rpm on the level at full load, the clutch passing that torque (no more than
//   its kinetic capacity, nor than the driven tyres take) until the input reaches the engine's speed. The car's
//   acceleration is then constant, the slip falls linearly and the work is T_c·ω_e·t/2.
// - Plate heat: each friction face hands its share of the work to the metal it rubs; the pressure plate takes one
//   face's, 1/z. Its mass is a cast-iron ring under the facing [estimate: 15 mm thick]. A wet pack's heat goes into the
//   oil, so it has none.
// - Heat of repeated starts: one start warms the plate by a few degrees, so a single one says little. Starting at full
//   load every LAUNCH_EVERY_S the plate, which cools with the time constant DISC_COOLING_S (elements.ts), settles at the
//   bell housing's air plus the rise over 1 − e^(−t/τ). The facing gives way near FACING_LIMIT_C.
// - Damper mode: the engine and what turns behind the spring at idle in neutral (a dual-mass flywheel's
//   secondary and the gearbox's input side with the clutch disc) on the spring: f = √(k·(1/J₁ + 1/J₂))/2π. A dual-mass flywheel puts it under the firing
//   frequency at idle, a disc damper above (research §6, LuK).

import { BELL_HOUSING_C, DISC_COOLING_S, staticCapacity } from '../drivetrain/elements.ts';
import { mapValue, peakTorque } from '../engine/torque-map.ts';
import { CrankRpm, G, MetresPerS, Radians, RPM_PER_RAD_S } from '../shared/units.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import type { GearboxDesign } from './design.ts';
import { axleGripN, clutchKineticNm, designClutches, type DesignVehicle } from './vehicle.ts';

/** Engine speed of the standard launch, rpm (gearbox plan). @source gearboxes/launch-heat */
export const LAUNCH_RPM = 2000;
/** A clutch's usual margin over the engine's peak torque (research §6: 1.2–1.5); below it the plan's diagnosis warns. @source gearboxes/dry-clutch */
export const CLUTCH_MARGIN = 1.2;
/**
 * Pressure plate under the facing: thickness, mm, density, kg/m³, and specific heat, J/(kg·K) [estimates: cast iron].
 * @source gearboxes/clutch-heat
 */
const PLATE = { thicknessMm: 15, density: 7200, heat: 460 };

/** Full starts one after another: one every so many seconds [estimate: pull away, stop, pull away again]. @source gearboxes/launch-heat */
export const LAUNCH_EVERY_S = 15;
/**
 * Plate temperature at which the facing gives way, °C: an organic one loses its friction past about 260 °C (US 4951793,
 * research §6); a ceramic one stands more [estimate].
 * @source gearboxes/facing-limit
 */
export const FACING_LIMIT_C = { organic: 260, ceramic: 450 } as const;

export interface ClutchFigures {
  staticNm: number;
  /** Static capacity over the engine's peak torque. */
  margin: number;
  /** Friction work of the standard launch, J, and its slip time, s. */
  launchJ: number;
  launchS: number;
  /** Temperature rise of the pressure plate in that launch, K; null for a wet pack. */
  plateRiseK: number | null;
  /** Temperature the plate settles at with a full start every LAUNCH_EVERY_S, °C, and its facing's limit; null for a wet pack. */
  hotPlateC: number | null;
  facingLimitC: number | null;
  /** The damper's mode at idle in neutral and the firing frequency at idle, Hz. */
  damperHz: number;
  idleFiringHz: number;
}

/**
 * The clutch's figures. `first` is first gear's input speed per wheel speed with its efficiency, `mDown` its equivalent
 * mass with the engine side standing (evaluate.ts), `inputInertia` the gearbox's input side with the clutch disc, `firingPerRev` the firing
 * events per crank revolution.
 * @source gearboxes/launch-heat
 */
export function clutchFigures(
  d: GearboxDesign, v: DesignVehicle, first: { overall: number; efficiency: number; mDown: number }, inputInertia: number, firingPerRev: number,
): ClutchFigures {
  const map = v.map;
  const f = v.clutch;
  const peak = peakTorque(map).nm;
  // A dual-clutch box carries the full torque on either clutch: the weaker one counts.
  const staticNm = Math.min(...designClutches(d).map(staticCapacity));
  const omegaE = LAUNCH_RPM / RPM_PER_RAD_S;
  const eff = first.efficiency * v.axleEfficiency;
  const grip = axleGripN(v, v.massKg * G * v.frontShare, v.massKg * G * (1 - v.frontShare));
  const torque = Math.min(mapValue(map, map.wotNm, CrankRpm(Math.min(LAUNCH_RPM, map.limitRpm))), clutchKineticNm(f), (grip * v.radius) / (first.overall * eff));
  const vLock = (omegaE * v.radius) / first.overall;
  const accel = ((torque * first.overall * eff) / v.radius - roadLoadN(v.roadLoad, MetresPerS(vLock / 2), Radians(0))) / first.mDown;
  const launchS = accel > 0 ? vLock / accel : Infinity;
  const launchJ = (torque * omegaE * launchS) / 2;
  let plateRiseK: number | null = null;
  if (d.clutch !== 'wet') {
    const outer = d.clutchMm / 1000;
    const inner = (2 * outer) / 3;
    const mass = ((Math.PI / 4) * (outer * outer - inner * inner) * PLATE.thicknessMm * PLATE.density) / 1000;
    plateRiseK = launchJ / f.faces / (mass * PLATE.heat);
  }
  const dry = plateRiseK !== null;
  const hotPlateC = dry ? BELL_HOUSING_C + plateRiseK! / (1 - Math.exp(-LAUNCH_EVERY_S / DISC_COOLING_S)) : null;
  const j1 = map.inertia;
  const j2 = v.flywheelInertia + inputInertia;
  const damperHz = Math.sqrt(v.damper.stiffness * (1 / j1 + 1 / j2)) / (2 * Math.PI);
  return { staticNm, margin: staticNm / peak, launchJ, launchS, plateRiseK, hotPlateC, facingLimitC: dry ? FACING_LIMIT_C[d.facing] : null, damperHz, idleFiringHz: (map.idleRpm / 60) * firingPerRev };
}
