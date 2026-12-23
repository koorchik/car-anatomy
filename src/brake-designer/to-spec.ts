// Between a design and what the brakes' core takes: the BrakeSpec, the air of the ducts, and what the electronics do
// besides the record. And back: a car's record as a design, field for field (tests/brake-designer.test.ts).
//
// Lengths keep to the micrometre on the way, so a record that says 0.41 m comes back as the same bits from 410 mm.
// Anything brakesToSpec is given has been through resolveBrakes. No t().

import { brakeSpec, type Booster, type BrakeSpec, type ParkingBrake, type RearLimiter, type Shoes, type WheelBrake } from '../brakes/spec.ts';
import { NO_SPLIT_CONTROL, USUAL_SPLIT_CONTROL, type SplitChoice } from '../brakes/split.ts';
import { DUCT_FACTOR } from '../brakes/thermal.ts';
import { PA_PER_BAR, type Plain } from '../brakes/units.ts';
import { brakesOf } from '../data/brake-records.ts';
import {
  axleOf, PARK_KEYS, parkingShoes, SHOE_KEYS, suffixed, type AxleEnd, type AxleParams, type BrakeDesign, type CarParams, type ShoeParams,
} from './design.ts';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const metres = (mm: number): number => Math.round(mm * 1000) / 1e6;
const squareMetres = (cm2: number): number => Math.round(cm2 * 1000) / 1e7;
const pascals = (bar: number): number => Math.round(bar * PA_PER_BAR);
const millimetres = (m: number): number => Math.round(m * 1e6) / 1000;
const bars = (pa: number): number => pa / PA_PER_BAR;

const shoesOf = (s: ShoeParams): Plain<Shoes> => ({
  radiusM: metres(s.drumMm), widthM: metres(s.widthMm), layout: s.shoes, arcDeg: [s.arcFromDeg, s.arcToDeg], pivotM: metres(s.pivotMm), armM: metres(s.armMm), lining: s.lining,
});

const shoeParams = (s: Shoes): ShoeParams => ({
  drumMm: millimetres(s.radiusM), widthMm: millimetres(s.widthM), shoes: s.layout, arcFromDeg: s.arcDeg[0], arcToDeg: s.arcDeg[1], pivotMm: millimetres(s.pivotM), armMm: millimetres(s.armM),
  lining: s.lining,
});

export const parkParams = (s: Partial<ShoeParams>): Partial<CarParams> =>
  Object.fromEntries(SHOE_KEYS.filter((key) => key in s).map((key) => [PARK_KEYS[key], s[key]])) as Partial<CarParams>;

function wheelBrake(a: AxleParams): Plain<WheelBrake> {
  if (a.brake === 'drum') return { kind: 'drum', ...shoesOf(a), cylinderM: metres(a.cylinderMm) };
  const thicknessM = metres(a.thicknessMm);
  return {
    kind: 'disc', outerM: metres(a.outerMm), innerM: metres(a.innerMm), thicknessM, cheekM: a.vanes > 0 ? metres(a.cheekMm) : thicknessM / 2, vanes: a.vanes,
    face: a.face, hat: a.hat, material: a.material, calliper: { kind: a.calliper, pistonsM: Array.from({ length: a.pistons }, () => metres(a.boreMm)) },
    padAreaM2: squareMetres(a.padCm2), effectiveRadiusM: metres(a.radiusMm), pad: a.pad,
  };
}

function boosterOf(d: BrakeDesign): Plain<Booster> {
  switch (d.booster) {
    case 'none': return { kind: 'none' };
    case 'vacuum': return { kind: 'vacuum', gain: d.boosterGain, kneeN: d.kneeN };
    case 'line-vacuum': return { kind: 'line-vacuum', circuit: d.boosterCircuit, gain: d.boosterGain, kneePa: pascals(d.kneeBar) };
    case 'electromechanical': return { kind: 'electromechanical', gain: d.boosterGain, assistMaxN: d.assistN };
    case 'by-wire': return { kind: 'by-wire', paPerN: pascals(d.barPerN), maxPa: pascals(d.maxBar), simulatorNPerM: Math.round(d.simulatorNmm * 1000) };
  }
}

function parkingOf(d: BrakeDesign): Plain<ParkingBrake> {
  if (d.parking === 'calliper') return { kind: 'calliper', clampN: d.clampN };
  const pull = { by: d.pullBy, forceN: d.pullN, ratio: d.pullRatio };
  return d.parking === 'cable-drum' ? { kind: 'cable-drum', pull } : { kind: 'drum-in-disc', shoes: shoesOf(parkingShoes(d)), pull };
}

/** What holds the rear pressure back: on a donor that has a spring by its pedal the design tunes that, on any other a valve. */
const limiterOf = (d: BrakeDesign): Plain<RearLimiter> => {
  const by = brakesOf(d.car)?.spec.rearLimiter?.by;
  return { ...(by && { by }), kneePa: pascals(d.limiterBar), slope: d.limiterSlope };
};

export const brakesToSpec = (d: BrakeDesign): BrakeSpec => brakeSpec({
  front: wheelBrake(axleOf(d, 'F')),
  rear: wheelBrake(axleOf(d, 'R')),
  circuits: d.circuits,
  booster: boosterOf(d),
  master: { boreM: metres(d.masterMm), strokeM: metres(d.strokeMm) },
  pedalRatio: d.pedalRatio,
  rearLimiter: d.limiter ? limiterOf(d) : null,
  parking: parkingOf(d),
  fluid: { kind: d.fluid, water: Math.round(d.waterPct * 1000) / 1e5 },
  abs: d.abs,
  esp: d.esp,
  regen: d.regen,
});

/** What the ducts of a design do to the air at its discs, for HeatOptions.airflow. */
export const airflowOf = (d: BrakeDesign): number => (d.ducts ? DUCT_FACTOR : 1);

/** What the unit does on a road that differs from side to side, for splitElectronicsOf. */
export const sidesOf = (d: BrakeDesign): SplitChoice => ({
  yawDelayS: (d.yawDelay ? USUAL_SPLIT_CONTROL : NO_SPLIT_CONTROL).yawDelayS,
  selectLow: d.selectLow,
});

function axleFrom(brake: WheelBrake): Partial<AxleParams> {
  if (brake.kind === 'drum') return { brake: 'drum', ...shoeParams(brake), cylinderMm: millimetres(brake.cylinderM) };
  const { pistonsM } = brake.calliper;
  return {
    brake: 'disc', outerMm: millimetres(brake.outerM), innerMm: millimetres(brake.innerM), thicknessMm: millimetres(brake.thicknessM), cheekMm: millimetres(brake.cheekM),
    vanes: brake.vanes, face: brake.face, material: brake.material, hat: brake.hat, calliper: brake.calliper.kind, pistons: pistonsM.length, boreMm: millimetres(pistonsM[0]!),
    padCm2: Math.round(brake.padAreaM2 * 1e7) / 1000, radiusMm: millimetres(brake.effectiveRadiusM), pad: brake.pad,
  };
}

function boosterFrom(b: Booster): Partial<CarParams> {
  switch (b.kind) {
    case 'none': return { booster: 'none' };
    case 'vacuum': return { booster: 'vacuum', boosterGain: b.gain, kneeN: b.kneeN };
    case 'line-vacuum': return { booster: 'line-vacuum', boosterCircuit: b.circuit, boosterGain: b.gain, kneeBar: bars(b.kneePa) };
    case 'electromechanical': return { booster: 'electromechanical', boosterGain: b.gain, assistN: b.assistMaxN };
    case 'by-wire': return { booster: 'by-wire', barPerN: bars(b.paPerN), maxBar: bars(b.maxPa), simulatorNmm: b.simulatorNPerM / 1000 };
  }
}

function parkingFrom(p: ParkingBrake): Partial<CarParams> {
  if (p.kind === 'calliper') return { parking: 'calliper', clampN: p.clampN };
  const pull = { pullBy: p.pull.by, pullN: p.pull.forceN, pullRatio: p.pull.ratio };
  return p.kind === 'cable-drum' ? { parking: 'cable-drum', ...pull } : { parking: 'drum-in-disc', ...parkParams(shoeParams(p.shoes)), ...pull };
}

/**
 * A car's brakes as a design. What they have no part of (the drums of a car with discs) is `base`'s, for a visitor who
 * changes over to them.
 */
export function designFromSpec(spec: BrakeSpec, base: BrakeDesign): BrakeDesign {
  const out: Mutable<BrakeDesign> = { ...base };
  const { front, rear, rearLimiter } = spec;
  for (const [end, brake] of [['F', front], ['R', rear]] as const satisfies readonly (readonly [AxleEnd, WheelBrake])[]) Object.assign(out, suffixed(axleFrom(brake), end));
  return Object.assign(out, boosterFrom(spec.booster), parkingFrom(spec.parking), {
    circuits: spec.circuits,
    masterMm: millimetres(spec.master.boreM),
    strokeMm: millimetres(spec.master.strokeM),
    pedalRatio: spec.pedalRatio,
    limiter: rearLimiter !== null,
    ...(rearLimiter && { limiterBar: bars(rearLimiter.kneePa), limiterSlope: rearLimiter.slope }),
    fluid: spec.fluid.kind,
    waterPct: Math.round(spec.fluid.water * 1e5) / 1000,
    abs: spec.abs,
    esp: spec.esp,
    regen: spec.regen,
  } satisfies Partial<CarParams>);
}
