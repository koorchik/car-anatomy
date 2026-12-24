// The shift-quality lab (demonstration 10; stages K12b and K13): one upshift computed ahead at 0.25 ms with the same
// core, solver and shift control as the car, and played back slowly. The page draws the output torque, the jerk and
// the slip of the oncoming element with the torque phase and the inertia phase shaded, and compares cases: the shift
// as the control does it, the offgoing element let go early (the engine flares) or late (the elements fight, the dip
// is deeper), and a comfortable against a quick shift beside the KAIST simulation's figures (research §8).
//
// Shared by the gearbox types that shift under load: a case says which transmission runs (`kind`), and every run fills
// the same ShiftLabRun, so the page draws them all alike. The planetary automatic's cases are here (stage K12b); the
// dual-clutch box's, with its own rig and control, are in lab/dct-shift.ts (stage K13).
//
// The automatic's rig [estimates of ours]: the Supra's 8HP51 behind its converter, the lock-up held shut so the engine
// drives the input (as the 8HP shifts above its lowest gears), the car as one inertia behind the final drive without
// road load or tyre slip (converter-lab.ts), rolling in first with the engine at START_RPM; the pedal at PEDAL from
// the start, the shift 1→2 asked for at SHIFT_AT_S in M, so the map does not choose the moment. The engine is the
// dyno's torque map with a steady boost (labEngineTorque), held back by the control's maxNm. Scripts, tests and the
// main thread: it derives.

import type { CrankInput } from '../../engine/load.ts';
import { fullLoadNm, peakTorque } from '../../engine/torque-map.ts';
import {
  type CrankNm, CrankRadPerS, CrankRpm, Joules, Kilograms, KilogramSquareMetres, MetresPerS2, NewtonMetres, NewtonMetreSecondsPerRad,
  type NewtonMetresPerRad, RPM_PER_RAD_S, Seconds, SquareMetres, type WheelNm,
} from '../../shared/units.ts';
import { coeffsFromDrag } from '../../vehicle/road-load.ts';
import { newWheelBus } from '../../vehicle/wheel-bus.ts';
import { withPlanetaryFriction, WHEELS, type AutomaticLoad } from '../automatic.ts';
import { boxGears, controlSpec } from '../automatic-car.ts';
import { AutomaticControl, shiftMap, SHIFT_TUNING, type ShiftTuning } from '../control/automatic.ts';
import { converterDamper, lockupClutch, TURBINE_INERTIA } from '../converter.ts';
import { labEngineTorque, type LabInput } from '../converter-lab.ts';
import {
  buildCore, converterLaunchDraft, CRANK, elementIndex, gearboxDraft, gearLossDraft, LOCKUP, memberIndex, mergeDrafts, type ConverterParts, type CoreDraft, type DrivetrainCore,
} from '../core.ts';
import type { Gearbox } from '../topology.ts';
import { nullSpace, type Matrix } from '../linalg.ts';
import { DrivetrainSolver } from '../solver.ts';
import { buildGearbox } from '../topology.ts';


/** What the automatic's rig runs on: the converter lab's input and the car's two halfshafts together, N·m/rad. */
export interface ShiftLabInput extends LabInput {
  halfshaftNmPerRad: NewtonMetresPerRad;
}

/** The axle between the final drive and the car: the differential and side gears as one mass, kg·m² [estimate]. @source gearboxes/axle-inertias */
const AXLE_INERTIA = 0.08;
/**
 * The halfshafts' damping over their stiffness, s: KAIST's b_o/k_o = 591/9520 (research §15.1), which stands for the
 * tyres' damping of the shunt too [estimate].
 * @source gearboxes/shift-lab
 */
const SHUNT_TIME_S = 591 / 9520;
export const AXLE = 'axle';
export const HALFSHAFTS = 'halfshafts';

/** The converter, the gearbox and the car as one inertia behind the final drive and the halfshafts. */
export function shiftLabCore(box: Gearbox, parts: ConverterParts, load: AutomaticLoad, halfshaftNmPerRad: NewtonMetresPerRad): DrivetrainCore {
  const axle: CoreDraft = {
    members: [{ id: AXLE, inertia: KilogramSquareMetres(AXLE_INERTIA) }, { id: WHEELS, inertia: load.wheelInertia }],
    links: [[[box.spec.output, 1], [AXLE, -load.finalDrive]]],
    springs: [{ id: HALFSHAFTS, a: AXLE, b: WHEELS, stiffness: halfshaftNmPerRad, damping: NewtonMetreSecondsPerRad(SHUNT_TIME_S * halfshaftNmPerRad) }],
    elements: [], prefer: [WHEELS], drag: null, meshes: [],
  };
  return buildCore(mergeDrafts(converterLaunchDraft(box.spec.input, parts), gearboxDraft(box), gearLossDraft(box, true), axle));
}

/** The lab's step and frame, s (gearbox plan: labs run offline at 0.25 ms). @source gearboxes/shift-lab */
export const SHIFT_LAB_STEP_S = Seconds(0.00025);
/** @source gearboxes/shift-lab */
export const SHIFT_LAB_FRAME_S = Seconds(0.0025);

/** The automatic's protocol [estimates]. @source gearboxes/shift-lab */
export const SHIFT_LAB = {
  startRpm: 3800,
  pedal: 0.7,
  shiftAtS: 0.5,
  durationS: 1.4,
};

/** The cases of the page, in its order. */
export type ShiftLabCaseId = 'normal' | 'early' | 'late' | 'comfort' | 'fast' | 'no-cut';

export interface ShiftLabCase {
  id: ShiftLabCaseId;
  /** Which transmission's rig runs it. */
  kind: 'automatic';
  tuning: Partial<ShiftTuning>;
}

/** @source gearboxes/shift-lab */
export const SHIFT_LAB_CASES: readonly ShiftLabCase[] = [
  { id: 'normal', kind: 'automatic', tuning: {} },
  { id: 'early', kind: 'automatic', tuning: { release: 'early' } },
  { id: 'late', kind: 'automatic', tuning: { release: 'late' } },
  // Comfort and quick differ only in how long the phases take [estimates]. Comfort lengthens the inertia phase alone:
  // a longer torque phase only lets the output fall further before the slip begins, and the jerk is no smaller.
  { id: 'comfort', kind: 'automatic', tuning: { inertiaS: Seconds(0.4) } },
  { id: 'fast', kind: 'automatic', tuning: { torqueS: Seconds(0.08), inertiaS: Seconds(0.15) } },
  // The physics without the engine's torque cut (drivetrain-dynamics 12); not a button of the page.
  { id: 'no-cut', kind: 'automatic', tuning: { reduce: false } },
];

/** KAIST's two shifts 1→2 (research §8, table 2): a dual-clutch box on a 1600 kg car, the trend to compare with. @source gearboxes/kaist-shifts */
export const KAIST_SHIFTS = {
  comfort: { accel: 1.8, jerk: 13.1, dipNm: 96, timeS: 0.69, heatKJ: 2.22 },
  fast: { accel: 2.74, jerk: 21.7, dipNm: 96, timeS: 0.48, heatKJ: 1.74 },
} as const;

/** The figures of one run, as KAIST tabulates theirs. */
export interface ShiftFigures {
  /** Peak acceleration of the car during the shift, m/s². */
  accel: MetresPerS2;
  /** Peak |jerk|, m/s³. */
  jerk: number;
  /** How far the output torque falls below where it stood when the shift began, N·m. */
  dipNm: NewtonMetres;
  /** From the request to the end of the shift, s. */
  timeS: Seconds;
  /** Heat in the two elements over the shift, kJ. */
  heatKJ: number;
  /** How far the engine rose above the old gear's speed, rpm (0 without a flare). */
  flareRpm: CrankRpm;
  /** Output torque at the end of the torque phase, N·m, and how far it fell below that later in the shift, N·m. */
  torqueEndNm: NewtonMetres;
  beyondNm: NewtonMetres;
}

/** One run: equal-time frames in flat arrays, the phases' spans and the figures. */
export interface ShiftLabRun {
  id: string;
  frameS: Seconds;
  frames: number;
  durationS: Seconds;
  /** The gears the shift goes between, and their ratios. */
  from: string;
  to: string;
  ratioFrom: number;
  ratioTo: number;
  /** The elements that open and close, by id. */
  offElement: string;
  onElement: string;
  /** Spans of the phases, s; null when the run has none. */
  torquePhase: [Seconds, Seconds] | null;
  inertiaPhase: [Seconds, Seconds] | null;
  /** When the shift was asked for and when it ended, s. */
  requestS: Seconds;
  endS: Seconds;
  /**
   * Torque on the gearbox output shaft, N·m (the mean over each frame: a lock's projection is one step's jolt); the
   * car's jerk, m/s³; the oncoming element's slip, rpm.
   */
  outputNm: Float32Array;
  jerk: Float32Array;
  slipRpm: Float32Array;
  /** Engine speed and the speeds the old and the new gear would give it, rpm; the engine's torque, N·m. */
  engineRpm: Float32Array;
  oldSyncRpm: Float32Array;
  newSyncRpm: Float32Array;
  engineNm: Float32Array;
  /** Torque on the offgoing and the oncoming element, N·m (magnitudes), and their clamp shares. */
  offNm: Float32Array;
  onNm: Float32Array;
  offClamp: Float32Array;
  onClamp: Float32Array;
  figures: ShiftFigures;
}

/** The engine's work and the solver's energy books over the shift, for the energy balance (drivetrain-dynamics 12). */
export interface ShiftEnergy {
  /** Heat the two elements took over the shift, J, as the solver counts it (∫T_c·Δω dt). */
  slipJ: Joules;
  /**
   * Work of the engine on the crank, J; rise of the kinetic energy and of the springs' energy, J; the losses: the
   * other elements, the converter, the spin and mesh losses and the springs' damping, J.
   */
  engineJ: Joules;
  kineticJ: Joules;
  springJ: Joules;
  lossJ: Joules;
}

export interface ShiftLabResult {
  run: ShiftLabRun;
  energy: ShiftEnergy;
  /** The control's clamp commands of the two elements at every step of the shift: the monotony check reads them. */
  onCommand: number[];
  offCommand: number[];
}

const kinetic = (s: DrivetrainSolver): number => {
  const { n, mass } = s.core;
  let e = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) e += 0.5 * s.phiDot[a]! * mass[a * n + b]! * s.phiDot[b]!;
  return e;
};

const springEnergy = (s: DrivetrainSolver): number => {
  const S = s.core.springs;
  const n = s.core.n;
  let e = 0;
  for (let j = 0; j < S.ids.length; j++) {
    let twist = 0;
    for (let k = 0; k < n; k++) twist += S.rows[j * n + k]! * s.phi[k]!;
    e += 0.5 * S.stiffness[j]! * twist * twist;
  }
  return e;
};

/** Base speeds of the rigid motion with these elements locked and the springs taken as rigid, scaled so `member` turns at ω. */
function rigidSpeeds(core: DrivetrainCore, locked: number[], member: number, omega: number): Float64Array {
  const { n, P } = core;
  const rows: Matrix = [
    ...locked.map((e) => Array.from(core.elements.rows.subarray(e * n, (e + 1) * n))),
    ...core.springs.ids.map((_, j) => Array.from(core.springs.rows.subarray(j * n, (j + 1) * n))),
  ];
  const N = nullSpace(rows, n).basis;
  if ((N[0]?.length ?? 0) !== 1) throw new Error(`shift lab: ${N[0]?.length ?? 0} motions left in the start gear, not one`);
  const v = N.map((r) => r[0]!);
  let w = 0;
  for (let k = 0; k < n; k++) w += P[member * n + k]! * v[k]!;
  return Float64Array.from(v, (x) => (x * omega) / w);
}

/** Runs one case of the automatic's rig. About 5000 steps. @source gearboxes/shift-lab */
export function runShiftLab(input: ShiftLabInput, which: ShiftLabCase): ShiftLabResult {
  const { map, load } = input;
  const launch = input.spec.launch;
  if (launch?.kind !== 'converter') throw new Error(`${input.spec.id}: the shift lab needs a gearbox with a converter`);
  const box = buildGearbox(withPlanetaryFriction(input.spec, input.ratedInputNm));
  const core = shiftLabCore(
    box,
    { engineInertia: map.inertia, damper: converterDamper(map.inertia), turbineInertia: TURBINE_INERTIA, kStall: launch.kStall, lockup: lockupClutch(peakTorque(map).nm) },
    load,
    input.halfshaftNmPerRad,
  );
  const { gears, reverse } = boxGears(box);
  const spec = controlSpec(
    {
      box, map, gears, reverse, finalDrive: load.finalDrive, radiusM: load.radiusM,
      shiftMap: shiftMap({ ratios: gears.map((g) => g.ratio), efficiencies: gears.map((g) => g.efficiency), finalDrive: load.finalDrive, radiusM: load.radiusM, idleRpm: map.idleRpm, limitRpm: map.limitRpm, fullLoadNm: (rpm) => fullLoadNm(map, rpm) }),
      brakeNm: [0, 0, 0, 0] as WheelNm[], driven: [2, 3], vmaxCap: null,
      // The lab's car runs without road load.
      massKg: Kilograms(load.wheelInertia / load.radiusM ** 2), roadLoad: coeffsFromDrag(Kilograms(0), SquareMetres(0), 0),
    },
    core,
  );
  const s = new DrivetrainSolver(core);
  const crank = memberIndex(core, CRANK);
  const wheels = memberIndex(core, WHEELS);
  const halfshafts = core.springs.ids.indexOf(HALFSHAFTS);
  const lockup = elementIndex(core, LOCKUP);
  const first = spec.gears[0]!;
  const second = spec.gears[1]!;
  const swapOff = first.elements.find((e) => !second.elements.includes(e))!;
  const swapOn = second.elements.find((e) => !first.elements.includes(e))!;
  for (const e of first.elements) s.command[e] = 1;
  s.command[lockup] = 1;
  s.phiDot.set(rigidSpeeds(core, [...first.elements, lockup], crank, SHIFT_LAB.startRpm / RPM_PER_RAD_S));

  const control = new AutomaticControl(spec);
  control.tuning = { ...SHIFT_TUNING, ...which.tuning };
  control.traction = false;
  control.capOn = false;
  control.lockupHold = true;
  control.selector = 'M';
  control.gear = 0;
  control.target = 0;
  const bus = newWheelBus();
  const crankInput: CrankInput = { omega: 0 as CrankRadPerS, pedal: SHIFT_LAB.pedal, engineNm: 0 as CrankNm, engineInertia: map.inertia, state: 'running' };

  const frames = Math.floor(SHIFT_LAB.durationS / SHIFT_LAB_FRAME_S) + 1;
  const f32 = () => new Float32Array(frames);
  const run: ShiftLabRun = {
    id: which.id, frameS: SHIFT_LAB_FRAME_S, frames, durationS: Seconds(SHIFT_LAB.durationS), from: first.name, to: second.name,
    ratioFrom: first.ratio, ratioTo: second.ratio, offElement: core.elements.ids[swapOff]!, onElement: core.elements.ids[swapOn]!, torquePhase: null, inertiaPhase: null, requestS: Seconds(SHIFT_LAB.shiftAtS), endS: Seconds(Number.NaN),
    outputNm: f32(), jerk: f32(), slipRpm: f32(), engineRpm: f32(), oldSyncRpm: f32(), newSyncRpm: f32(), engineNm: f32(),
    offNm: f32(), onNm: f32(), offClamp: f32(), onClamp: f32(),
    figures: { accel: MetresPerS2(0), jerk: 0, dipNm: NewtonMetres(0), timeS: Seconds(0), heatKJ: 0, flareRpm: CrankRpm(0), torqueEndNm: NewtonMetres(Number.NaN), beyondNm: NewtonMetres(0) },
  };
  const energy: ShiftEnergy = { slipJ: Joules(0), engineJ: Joules(0), kineticJ: Joules(0), springJ: Joules(0), lossJ: Joules(0) };
  const onCommand: number[] = [];
  const offCommand: number[] = [];
  const steps = Math.round(SHIFT_LAB.durationS / SHIFT_LAB_STEP_S);
  const every = Math.round(SHIFT_LAB_FRAME_S / SHIFT_LAB_STEP_S);
  const h = SHIFT_LAB_STEP_S;
  let frame = 0;
  let lastWheel = s.memberSpeed(wheels);
  const axle = memberIndex(core, AXLE);
  let lastAxle = s.memberSpeed(axle);
  let frameSum = 0;
  let frameCount = 0;
  let damped = 0;
  const S = core.springs;
  let accel = 0;
  let lastAccel = Number.NaN;
  let jerk = 0;
  let off = -1;
  let on = -1;
  let shifting = false;
  let ended = false;
  let before = Number.NaN;
  let books = { e: 0, k: 0, sp: 0, loss: 0, other: 0 };
  let lastPhase = control.phase;
  let outputNm = 0;
  let engineNm = 0;
  const others = (): number => {
    let e = s.converterEnergy + s.lossEnergy + damped;
    for (let j = 0; j < core.elements.ids.length; j++) if (j !== off && j !== on) e += s.energy[j]!;
    return e;
  };
  for (let i = 0; i <= steps; i++) {
    const t = i * h;
    if (!shifting && !ended && t >= SHIFT_LAB.shiftAtS) {
      control.tap(1, s);
      shifting = true;
      off = control.off;
      on = control.on;
      before = outputNm;
      books = { e: 0, k: kinetic(s), sp: springEnergy(s), loss: others(), other: s.energy[off]! + s.energy[on]! };
    }
    const wc = s.memberSpeed(crank);
    crankInput.omega = wc as CrankRadPerS;
    crankInput.engineNm = engineNm as CrankNm;
    control.step(s, bus, crankInput, h);
    engineNm = Math.min(labEngineTorque(map, CrankRadPerS(wc), SHIFT_LAB.pedal), control.maxNm);
    s.memberTorque[crank] = engineNm;
    s.step(h);
    if (shifting) {
      books.e += engineNm * 0.5 * (wc + s.memberSpeed(crank)) * h;
      onCommand.push(s.command[on]!);
      offCommand.push(s.command[off]!);
    }
    const ww = s.memberSpeed(wheels);
    const alpha = (ww - lastWheel) / h;
    lastWheel = ww;
    const wa = s.memberSpeed(axle);
    // The output shaft drives the axle: what the halfshafts pass on plus what turns the axle's own mass.
    frameSum += (s.springApplied[halfshafts]! + (AXLE_INERTIA * (wa - lastAxle)) / h) / load.finalDrive;
    frameCount++;
    lastAxle = wa;
    for (let j = 0; j < S.ids.length; j++) {
      let rate = 0;
      for (let k = 0; k < core.n; k++) rate += S.rows[j * core.n + k]! * s.phiDot[k]!;
      damped += S.damping[j]! * rate * rate * h;
    }
    // The car's acceleration and jerk, smoothed over a frame as an accelerometer's filter would.
    accel += (alpha * load.radiusM - accel) * Math.min(1, h / SHIFT_LAB_FRAME_S);
    if (control.phase !== lastPhase) {
      if (control.phase === 'torque') run.torquePhase = [Seconds(t), Seconds(t)];
      if (lastPhase === 'torque' && run.torquePhase) run.torquePhase[1] = Seconds(t);
      if (control.phase === 'inertia') run.inertiaPhase = [Seconds(t), Seconds(t)];
      if (lastPhase === 'inertia' && run.inertiaPhase) run.inertiaPhase[1] = Seconds(t);
      if (control.phase === 'engaged' && shifting) {
        shifting = false;
        ended = true;
        run.endS = Seconds(t);
        energy.slipJ = Joules(s.energy[off]! + s.energy[on]! - books.other);
        energy.engineJ = Joules(books.e);
        energy.kineticJ = Joules(kinetic(s) - books.k);
        energy.springJ = Joules(springEnergy(s) - books.sp);
        energy.lossJ = Joules(others() - books.loss);
      }
      lastPhase = control.phase;
    }
    if (i % every === 0 && frame < frames) {
      outputNm = frameSum / Math.max(1, frameCount);
      frameSum = 0;
      frameCount = 0;
      jerk = Number.isNaN(lastAccel) ? 0 : (accel - lastAccel) / SHIFT_LAB_FRAME_S;
      lastAccel = accel;
      const wo = s.memberSpeed(spec.output);
      run.outputNm[frame] = outputNm;
      run.jerk[frame] = jerk;
      run.engineRpm[frame] = wc * RPM_PER_RAD_S;
      run.oldSyncRpm[frame] = wo * first.ratio * RPM_PER_RAD_S;
      run.newSyncRpm[frame] = wo * second.ratio * RPM_PER_RAD_S;
      run.engineNm[frame] = engineNm;
      run.slipRpm[frame] = Math.abs(s.slip[swapOn]!) * RPM_PER_RAD_S;
      run.offNm[frame] = Math.abs(s.torque[swapOff]!);
      run.onNm[frame] = Math.abs(s.torque[swapOn]!);
      run.offClamp[frame] = s.command[swapOff]!;
      run.onClamp[frame] = s.command[swapOn]!;
      if (t >= SHIFT_LAB.shiftAtS && (!ended || t <= run.endS + 0.05)) {
        run.figures.accel = MetresPerS2(Math.max(run.figures.accel, accel));
        run.figures.jerk = Math.max(run.figures.jerk, Math.abs(jerk));
        run.figures.dipNm = NewtonMetres(Math.max(run.figures.dipNm, before - outputNm));
        if (control.phase === 'torque') run.figures.torqueEndNm = NewtonMetres(outputNm);
        else if (!Number.isNaN(run.figures.torqueEndNm)) run.figures.beyondNm = NewtonMetres(Math.max(run.figures.beyondNm, run.figures.torqueEndNm - outputNm));
        run.figures.flareRpm = CrankRpm(Math.max(run.figures.flareRpm, (wc - wo * first.ratio) * RPM_PER_RAD_S));
      }
      frame++;
    }
  }
  run.figures.timeS = Seconds((Number.isNaN(run.endS) ? SHIFT_LAB.durationS : run.endS) - SHIFT_LAB.shiftAtS);
  run.figures.heatKJ = energy.slipJ / 1000;
  return { run, energy, onCommand, offCommand };
}

/** The page's runs, by case. */
export const shiftLabRuns = (input: ShiftLabInput): Record<ShiftLabCaseId, ShiftLabRun> =>
  Object.fromEntries(SHIFT_LAB_CASES.map((c) => [c.id, runShiftLab(input, c).run])) as Record<ShiftLabCaseId, ShiftLabRun>;
