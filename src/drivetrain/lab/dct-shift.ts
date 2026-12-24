// The dual-clutch box's case of the shift-quality lab (demonstration 10, stage K13) and the runs of demonstration 11:
// one shift computed ahead at 0.25 ms with the core, the solver and the box's control (control/dct.ts), filling the
// lab's ShiftLabRun (lab/shift-quality.ts) so the shared card draws it, plus what the page's 3D needs: every member's
// angle, both clutches, every sleeve.
//
// The rig [estimates of ours]: the engine's torque map (labEngineTorque) on the crank, the dual-mass flywheel, the
// clutch basket, the box, the final drive in its case, KAIST's car as one inertia behind the halfshafts (1600 kg,
// 0.312 m, research §15.1: the lab compares with KAIST's figures), no road load. The car rolls in the start gear with
// the gear the case names waiting on the other side; the shift is asked for at REQUEST_S.
// Cases: the upshift 1→2 to the waiting gear as the control does it, released early and late, comfortable and quick,
// without the engine's cut; and the kickdown 4→3, once with third waiting (the control expected it) and once with
// fifth waiting, so the sleeves must change first; and the upshift 2→3 of demonstration 11.

import { DMF_DAMPER } from '../elements.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import { CrankNm, CrankRadPerS, CrankRpm, Joules, KilogramSquareMetres, MetresPerS2, NewtonMetres, NewtonMetreSecondsPerRad, NewtonMetresPerRad, RPM_PER_RAD_S, Seconds } from '../../shared/units.ts';
import { labEngineTorque } from '../converter-lab.ts';
import { DCT_SLEEVE_N, DctControl, type DctControlSpec, type DctPhase, type DctTuning } from '../control/dct.ts';
import { buildCore, CRANK, DISC_HUB_MEMBER, elementIndex, gearboxDraft, gearLossDraft, launchDraft, memberIndex, mergeDrafts, type CoreDraft, type DrivetrainCore } from '../core.ts';
import { clutchOf, elementId, reverseSide, sideOf, type DctDesc } from '../layouts/dct.ts';
import { nullSpace, type Matrix } from '../linalg.ts';
import { DrivetrainSolver, LOCKED } from '../solver.ts';
import type { GearboxSpec } from '../spec.ts';
import { buildGearbox, stateByName, type Gearbox } from '../topology.ts';
import { AXLE, HALFSHAFTS, type ShiftEnergy, type ShiftLabRun } from './shift-quality.ts';

export const DCT_WHEELS = 'wheels';

/** KAIST's car (research §15.1): mass, tyre radius, the wheels' inertia, the halfshafts to the wheels. @source gearboxes/dct-lab */
export const KAIST_CAR = { massKg: 1600, radiusM: 0.312, wheelInertia: 1.77, halfshaftNmPerRad: 9520, halfshaftDamping: 591 } as const;
/** The axle between the final drive and the car, kg·m² [estimate, as shift-quality.ts]. @source gearboxes/axle-inertias */
const AXLE_INERTIA = 0.08;
export { DCT_SLEEVE_N };

export interface DctLabInput {
  desc: DctDesc;
  spec: GearboxSpec;
  map: EngineTorqueMap;
  /** The tests hold the output: the car this many times heavier on halfshafts this many times stiffer. Default 1. */
  carScale?: number;
  shaftScale?: number;
}

/** @source gearboxes/dct-lab */
export const DCT_LAB_STEP_S = Seconds(0.00025);
/** @source gearboxes/dct-lab */
export const DCT_LAB_FRAME_S = Seconds(0.0025);
/**
 * Frames the jerk is the slope over, 10 ms [estimate]. A clutch locks within one frame, so over a single one the figure
 * hung on where in the frame the lock fell: 38 or 49 m/s³ for the same shift, and nobody in the car feels 2.5 ms.
 * @source gearboxes/dct-lab
 */
const JERK_FRAMES = 4;
/** @source gearboxes/dct-lab */
export const DCT_LAB = { requestS: 0.5, durationS: 1.7 };

export type DctCaseId = 'normal' | 'early' | 'late' | 'comfort' | 'fast' | 'no-cut' | 'up-2-3' | 'kick-ready' | 'kick-cold';

export interface DctLabCase {
  id: DctCaseId;
  kind: 'dct';
  /** Gear numbers: the start, the target, the gear waiting on the other side at the start. */
  from: number;
  to: number;
  waiting: number;
  /** Engine speed at the start as a share of its rev limit, and the pedal. */
  startShare: number;
  pedal: number;
  tuning: Partial<DctTuning>;
}

/** @source gearboxes/dct-lab */
export const DCT_LAB_CASES: readonly DctLabCase[] = [
  { id: 'normal', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: {} },
  { id: 'early', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: { release: 'early' } },
  { id: 'late', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: { release: 'late' } },
  // A longer inertia phase, as in the automatic's comfortable case (shift-quality.ts), and a longer torque phase: there the
  // output falls by what the ratios ask, and the slower, the softer. On all three boxes of the page the jerk is below the
  // ordinary one over any window from 5 to 50 ms.
  { id: 'comfort', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: { torqueS: Seconds(0.14), inertiaS: Seconds(0.4) } },
  { id: 'fast', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: { torqueS: Seconds(0.06), inertiaS: Seconds(0.12) } },
  // The physics without the engine's torque cut (drivetrain-dynamics 12); not a button of the page.
  { id: 'no-cut', kind: 'dct', from: 1, to: 2, waiting: 2, startShare: 0.6, pedal: 0.8, tuning: { reduce: false } },
  // Demonstration 11: in 2nd with 3rd waiting, the swap.
  { id: 'up-2-3', kind: 'dct', from: 2, to: 3, waiting: 3, startShare: 0.6, pedal: 0.8, tuning: {} },
  { id: 'kick-ready', kind: 'dct', from: 4, to: 3, waiting: 3, startShare: 0.4, pedal: 1, tuning: {} },
  { id: 'kick-cold', kind: 'dct', from: 4, to: 3, waiting: 5, startShare: 0.4, pedal: 1, tuning: {} },
];

/** What the page's 3D and dash read beyond the lab's card. */
export interface DctRunExtra {
  /** Gearbox members (Gearbox.members order) × frames, rad. */
  angles: Float32Array[];
  /** Clamp share of K1 and K2, their torques (magnitudes), N·m. */
  clamp: [Float32Array, Float32Array];
  clutchNm: [Float32Array, Float32Array];
  /** Per sleeve element (spec order of the synchronisers): 0 out, 0.5 pushed and slipping, 1 in. */
  sleeve: Float32Array[];
  synchros: string[];
  /** The sleeves' work on the free side before the clutches could swap, s; null when the gear was waiting. */
  selectPhase: [Seconds, Seconds] | null;
  /** The control's gear and waiting gear each frame (indices into the forward gears, −1 none). */
  gear: Int8Array;
  waiting: Int8Array;
  /** Car speed, km/h. */
  kmh: Float32Array;
}

export interface DctLabResult {
  run: ShiftLabRun & DctRunExtra;
  energy: ShiftEnergy;
  onCommand: number[];
  offCommand: number[];
}

/** The rig's core: launch (DMF, no driver's clutch), the box with its losses, the axle and the car behind halfshafts. */
export function dctLabCore(box: Gearbox, map: EngineTorqueMap, carScale = 1, shaftScale = 1): DrivetrainCore {
  const wheelInertia = carScale * (KAIST_CAR.massKg * KAIST_CAR.radiusM ** 2 + KAIST_CAR.wheelInertia);
  const axle: CoreDraft = {
    members: [{ id: AXLE, inertia: KilogramSquareMetres(AXLE_INERTIA) }, { id: DCT_WHEELS, inertia: KilogramSquareMetres(wheelInertia) }],
    // The differential case is the box's output: the final drive is in the case.
    links: [[[box.spec.output, 1], [AXLE, -1]]],
    springs: [{ id: HALFSHAFTS, a: AXLE, b: DCT_WHEELS, stiffness: NewtonMetresPerRad(shaftScale * KAIST_CAR.halfshaftNmPerRad), damping: NewtonMetreSecondsPerRad(shaftScale * KAIST_CAR.halfshaftDamping) }],
    elements: [], prefer: [DCT_WHEELS], drag: null, meshes: [],
  };
  return buildCore(mergeDrafts(launchDraft(box.spec.input, { engineInertia: map.inertia, damper: DMF_DAMPER, clutch: null }), gearboxDraft(box), gearLossDraft(box), axle));
}

/** The control's data from the derived box and its core. */
export function dctControlSpec(desc: DctDesc, box: Gearbox, core: DrivetrainCore, map: EngineTorqueMap): DctControlSpec {
  const gear = (speed: number | 'R') => {
    const side = speed === 'R' ? reverseSide(desc) : sideOf(speed);
    return {
      name: String(speed), ratio: stateByName(box, String(speed)).ratio!, side,
      clutch: elementIndex(core, clutchOf(side)), synchro: elementIndex(core, elementId(speed)),
    };
  };
  const basket = box.spec.input;
  return {
    kind: 'dct',
    gears: desc.speeds.map((_, i) => gear(i + 1)),
    reverse: gear('R'),
    basket: memberIndex(core, basket),
    output: memberIndex(core, box.spec.output),
    // Crank, the DMF's secondary, the disc hub, the basket: what turns with the basket while a clutch slips.
    engineInertia: KilogramSquareMetres(map.inertia + DMF_DAMPER.inertia + core.inertia[core.members.indexOf(DISC_HUB_MEMBER)]! + box.inertia[box.members.indexOf(basket)]!),
    sleeveN: DCT_SLEEVE_N,
  };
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

/** Base speeds of the rigid motion with these elements locked and the springs rigid, scaled so `member` turns at ω. */
function rigidSpeeds(core: DrivetrainCore, locked: number[], member: number, omega: number): Float64Array {
  const { n, P } = core;
  const rows: Matrix = [
    ...locked.map((e) => Array.from(core.elements.rows.subarray(e * n, (e + 1) * n))),
    ...core.springs.ids.map((_, j) => Array.from(core.springs.rows.subarray(j * n, (j + 1) * n))),
  ];
  const N = nullSpace(rows, n).basis;
  if ((N[0]?.length ?? 0) !== 1) throw new Error(`dct lab: ${N[0]?.length ?? 0} motions left at the start, not one`);
  const v = N.map((r) => r[0]!);
  let w = 0;
  for (let k = 0; k < n; k++) w += P[member * n + k]! * v[k]!;
  return Float64Array.from(v, (x) => (x * omega) / w);
}

/** Runs one case. About 6000 steps. @source gearboxes/dct-lab */
export function runDctLab(input: DctLabInput, which: DctLabCase): DctLabResult {
  const { map, desc } = input;
  const box = buildGearbox(input.spec);
  const core = dctLabCore(box, map, input.carScale, input.shaftScale);
  const spec = dctControlSpec(desc, box, core, map);
  const s = new DrivetrainSolver(core);
  const crank = memberIndex(core, CRANK);
  const wheels = memberIndex(core, DCT_WHEELS);
  const axle = memberIndex(core, AXLE);
  const halfshafts = core.springs.ids.indexOf(HALFSHAFTS);
  const control = new DctControl(spec);
  control.tuning = { ...control.tuning, ...which.tuning };
  const from = which.from - 1;
  const to = which.to - 1;
  control.place(s, from, which.waiting - 1);
  const first = spec.gears[from]!;
  const second = spec.gears[to]!;
  const waiting = spec.gears[which.waiting - 1]!;
  s.phiDot.set(rigidSpeeds(core, [first.clutch, first.synchro, waiting.synchro], crank, (which.startShare * map.limitRpm) / RPM_PER_RAD_S));
  // The pre-selected sleeve starts in and locked, like the gear's own.
  for (const e of [first.clutch, first.synchro, waiting.synchro]) s.state[e] = LOCKED;

  const frames = Math.floor(DCT_LAB.durationS / DCT_LAB_FRAME_S) + 1;
  const f32 = () => new Float32Array(frames);
  const synchros = box.spec.elements.filter((e) => e.kind === 'synchro').map((e) => e.id);
  const syncIndex = synchros.map((id) => elementIndex(core, id));
  const memberRows = box.members.map((id) => memberIndex(core, id));
  const run: ShiftLabRun & DctRunExtra = {
    id: which.id, frameS: DCT_LAB_FRAME_S, frames, durationS: Seconds(DCT_LAB.durationS), from: first.name, to: second.name,
    ratioFrom: first.ratio, ratioTo: second.ratio, offElement: clutchOf(first.side), onElement: clutchOf(second.side), torquePhase: null, inertiaPhase: null,
    requestS: Seconds(DCT_LAB.requestS), endS: Seconds(Number.NaN),
    outputNm: f32(), jerk: f32(), slipRpm: f32(), engineRpm: f32(), oldSyncRpm: f32(), newSyncRpm: f32(), engineNm: f32(),
    offNm: f32(), onNm: f32(), offClamp: f32(), onClamp: f32(),
    figures: { accel: MetresPerS2(0), jerk: 0, dipNm: NewtonMetres(0), timeS: Seconds(0), heatKJ: 0, flareRpm: CrankRpm(0), torqueEndNm: NewtonMetres(Number.NaN), beyondNm: NewtonMetres(0) },
    angles: box.members.map(() => f32()), clamp: [f32(), f32()], clutchNm: [f32(), f32()], sleeve: synchros.map(() => f32()), synchros,
    selectPhase: null, gear: new Int8Array(frames), waiting: new Int8Array(frames), kmh: f32(),
  };
  const energy: ShiftEnergy = { slipJ: Joules(0), engineJ: Joules(0), kineticJ: Joules(0), springJ: Joules(0), lossJ: Joules(0) };
  const onCommand: number[] = [];
  const offCommand: number[] = [];
  const k1 = elementIndex(core, clutchOf(0));
  const k2 = elementIndex(core, clutchOf(1));
  const off = first.clutch;
  const on = second.clutch;
  const steps = Math.round(DCT_LAB.durationS / DCT_LAB_STEP_S);
  const every = Math.round(DCT_LAB_FRAME_S / DCT_LAB_STEP_S);
  const h = DCT_LAB_STEP_S;
  const n = core.n;
  const S = core.springs;
  let frame = 0;
  let lastWheel = s.memberSpeed(wheels);
  let lastAxle = s.memberSpeed(axle);
  let frameSum = 0;
  let frameCount = 0;
  let damped = 0;
  let accel = 0;
  const accels = f32();
  let shifting = false;
  let ended = false;
  let before = Number.NaN;
  let books = { e: 0, k: 0, sp: 0, loss: 0, other: 0 };
  let lastPhase: DctPhase = control.phase;
  let outputNm = 0;
  let engineNm = labEngineTorque(map, CrankRadPerS(s.memberSpeed(crank)), which.pedal);
  const others = (): number => {
    let e = s.lossEnergy + damped;
    for (let j = 0; j < core.elements.ids.length; j++) if (j !== off && j !== on) e += s.energy[j]!;
    return e;
  };
  const span = (p: DctPhase): 'torque' | 'inertia' | 'select' | null => (p === 'torque' || p === 'down-torque' ? 'torque' : p === 'inertia' || p === 'down-inertia' ? 'inertia' : p === 'select' ? 'select' : null);
  const spans: Record<'torque' | 'inertia' | 'select', [Seconds, Seconds] | null> = { torque: null, inertia: null, select: null };
  for (let i = 0; i <= steps; i++) {
    const t = i * h;
    if (!shifting && !ended && t >= DCT_LAB.requestS) {
      control.request(s, to, engineNm);
      shifting = true;
      before = outputNm;
      books = { e: 0, k: kinetic(s), sp: springEnergy(s), loss: others(), other: s.energy[off]! + s.energy[on]! };
    }
    const wc = s.memberSpeed(crank);
    control.step(s, engineNm, h);
    engineNm = CrankNm(Math.min(labEngineTorque(map, CrankRadPerS(wc), which.pedal), control.maxNm));
    s.memberTorque[crank] = engineNm;
    s.step(h);
    if (shifting) {
      books.e += engineNm * 0.5 * (wc + s.memberSpeed(crank)) * h;
      if (control.on >= 0) {
        onCommand.push(s.command[on]!);
        offCommand.push(s.command[off]!);
      }
    }
    const ww = s.memberSpeed(wheels);
    const alpha = (ww - lastWheel) / h;
    lastWheel = ww;
    const wa = s.memberSpeed(axle);
    frameSum += s.springApplied[halfshafts]! + (AXLE_INERTIA * (wa - lastAxle)) / h;
    frameCount++;
    lastAxle = wa;
    for (let j = 0; j < S.ids.length; j++) {
      let rate = 0;
      for (let k = 0; k < n; k++) rate += S.rows[j * n + k]! * s.phiDot[k]!;
      damped += S.damping[j]! * rate * rate * h;
    }
    accel += (alpha * KAIST_CAR.radiusM - accel) * Math.min(1, h / DCT_LAB_FRAME_S);
    if (control.phase !== lastPhase) {
      const was = span(lastPhase);
      const now = span(control.phase);
      if (was && spans[was]) spans[was][1] = Seconds(t);
      if (now) spans[now] = [Seconds(t), Seconds(t)];
      if (control.phase === 'engaged' && shifting && control.gear === to) {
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
      accels[frame] = accel;
      const jerk = (accel - accels[Math.max(0, frame - JERK_FRAMES)]!) / (JERK_FRAMES * DCT_LAB_FRAME_S);
      const wo = s.memberSpeed(spec.output);
      run.outputNm[frame] = outputNm;
      run.jerk[frame] = jerk;
      run.engineRpm[frame] = wc * RPM_PER_RAD_S;
      run.oldSyncRpm[frame] = wo * first.ratio * RPM_PER_RAD_S;
      run.newSyncRpm[frame] = wo * second.ratio * RPM_PER_RAD_S;
      run.engineNm[frame] = engineNm;
      run.slipRpm[frame] = Math.abs(s.slip[on]!) * RPM_PER_RAD_S;
      run.offNm[frame] = Math.abs(s.torque[off]!);
      run.onNm[frame] = Math.abs(s.torque[on]!);
      run.offClamp[frame] = s.command[off]!;
      run.onClamp[frame] = s.command[on]!;
      run.clamp[0][frame] = s.command[k1]!;
      run.clamp[1][frame] = s.command[k2]!;
      run.clutchNm[0][frame] = Math.abs(s.torque[k1]!);
      run.clutchNm[1][frame] = Math.abs(s.torque[k2]!);
      memberRows.forEach((m, k) => {
        let a = 0;
        for (let c = 0; c < n; c++) a += core.P[m * n + c]! * s.phi[c]!;
        run.angles[k]![frame] = a;
      });
      syncIndex.forEach((e, k) => {
        run.sleeve[k]![frame] = s.command[e]! <= 0 ? 0 : s.state[e] === LOCKED ? 1 : 0.5;
      });
      run.gear[frame] = control.gear;
      run.waiting[frame] = control.waiting;
      run.kmh[frame] = ww * KAIST_CAR.radiusM * 3.6;
      if (t >= DCT_LAB.requestS && (!ended || t <= run.endS + 0.05)) {
        run.figures.accel = MetresPerS2(Math.max(run.figures.accel, accel));
        run.figures.jerk = Math.max(run.figures.jerk, Math.abs(jerk));
        run.figures.dipNm = NewtonMetres(Math.max(run.figures.dipNm, before - outputNm));
        if (control.phase === 'torque') run.figures.torqueEndNm = NewtonMetres(outputNm);
        else if (!Number.isNaN(run.figures.torqueEndNm)) run.figures.beyondNm = NewtonMetres(Math.max(run.figures.beyondNm, run.figures.torqueEndNm - outputNm));
        const sync = Math.max(wo * first.ratio, to < from ? wo * second.ratio : 0);
        run.figures.flareRpm = CrankRpm(Math.max(run.figures.flareRpm, (wc - sync) * RPM_PER_RAD_S));
      }
      frame++;
    }
  }
  run.torquePhase = spans.torque;
  run.inertiaPhase = spans.inertia;
  run.selectPhase = spans.select;
  run.figures.timeS = Seconds((Number.isNaN(run.endS) ? DCT_LAB.durationS : run.endS) - DCT_LAB.requestS);
  run.figures.heatKJ = energy.slipJ / 1000;
  return { run, energy, onCommand, offCommand };
}
