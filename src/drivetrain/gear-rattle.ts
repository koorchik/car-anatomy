// The rattle of the loose gears (gearbox plan, the sound; stage 18b; research §18.2). A loose gear that carries no
// torque sits on its needle bearing with a little backlash to the fixed gear that turns it, and only its drag keeps it
// against the driving flank. When the crank's firing pulses shake the shafts harder than that drag can follow,
// J·|α| > T_drag, the gear lifts off, crosses the backlash and strikes the other flank, then the driver catches it up
// and it strikes back: the rattle. LuK (1994): with a clutch disc's damper the gearbox's own mode sits in the band of
// the firing, and the gears rattle at idle; a dual-mass flywheel takes 93–95 % of the irregularity away and they stop.
//
// One-sided model, as the plan has it: each loose gear whose shift element is not locked is one degree of freedom x
// in its backlash ±g relative to where its driver's tooth puts it. The solver gives the driver's motion: the loose
// gear's member turns kinematically with its mesh, so its acceleration α_kin is what the shaft asks of the gear, and
//
//   ẍ = −α_kin − D·sign(ω_kin + ẋ − ω_shaft)/J        between the flanks, |x| < g
//
// with D the drag of its bearing and the oil, on the gear's own slip on its shaft. Where that slip is about nil (the
// car come to rest in gear with the clutch down) the drag is static and holds the gear on its shaft, so a car standing
// still does not rattle from the drag's sign alone. At a flank the gear stays while the free motion pushes into it; reaching
// one with speed ẋ it strikes: ẋ ← −e·ẋ, and |ẋ| goes into the impacts the voice turns into a knock (gear-voice.ts).
// The impacts take no energy the drivetrain notices (the plan: their energy is tiny), so nothing flows back.
//
// RattleSpec is built once on the main thread (car-load.ts); GearRattle runs on the audio thread from the solver's
// speeds after each step, and in the labs. No DOM, no text.

import { type KilogramSquareMetres, Millimetres, NewtonMetres, Radians, type RadPerS, type Seconds } from '../shared/units.ts';
import { LOCKED, type DrivetrainSolver } from './solver.ts';
import { elementIndex, memberIndex, type DrivetrainCore } from './core.ts';
import type { Gearbox } from './topology.ts';

/**
 * Normal backlash between a loose gear and its driver, mm [estimate: the usual range for a car gearbox's helical pairs
 * is a few hundredths to a tenth or two of a millimetre].
 * @source sound/rattle-parameters
 */
export const RATTLE_BACKLASH_MM = Millimetres(0.1);
/**
 * Drag that holds a loose gear against its driving flank, N·m [estimate: the needle bearing and the oil the gear
 * splashes through, a share of the box's spin loss of about 0.5 N·m at the input (elements.ts, MANUAL_SPIN_LOSS).
 * Janitz (research §15.4): 1.1–1.7 N·m of drag at the input is enough to change the rattle noticeably].
 * @source sound/rattle-parameters
 */
export const RATTLE_DRAG_NM = NewtonMetres(0.04);
/** Coefficient of restitution of a tooth striking a tooth through the oil film [estimate]. @source sound/rattle-parameters */
export const RATTLE_RESTITUTION = 0.6;
/** Substeps of the gear's flight per solver step: a crossing of the backlash takes a few milliseconds. @source sound/numerics */
const SUBSTEPS = 4;
/**
 * Below this relative speed a gear that meets a flank stays on it, and the touch is no strike, rad/s [estimate: under
 * half a millimetre a second at the pitch circle the oil film squeezed out between the teeth takes the impact; with
 * 0.001 the 911's gears behind a dual-mass flywheel still counted 170 such touches a second, 45 dB below the disc's].
 * @source sound/rattle-parameters
 */
const STICK_SPEED = 1e-2;

/** Plain data for the audio thread: one entry per loose gear of the gearbox. */
export interface RattleSpec {
  count: number;
  /** Member index of the loose gear, of the shaft it sits on, and of its shift element (−1 none). */
  gear: number[];
  shaft: number[];
  element: number[];
  /** Polar inertia of the gear, kg·m². */
  inertia: KilogramSquareMetres[];
  /** Half the backlash as an angle of the gear, rad. */
  gap: Radians[];
}

/**
 * The loose gears of a derived gearbox on its core: every member joined to a shaft by a synchroniser or a dog that
 * carries exactly one gear (the reverse idler, joined to nothing, keeps turning with its pair).
 * @source sound/rattle-motion
 */
export function rattleSpec(box: Gearbox, core: DrivetrainCore): RattleSpec {
  const spec: RattleSpec = { count: 0, gear: [], shaft: [], element: [], inertia: [], gap: [] };
  const inertia = new Map(box.members.map((id, i) => [id, box.inertia[i]!]));
  for (const e of box.spec.elements) {
    if ((e.kind !== 'synchro' && e.kind !== 'dog') || e.b === null) continue;
    for (const [loose, shaft] of [[e.a, e.b], [e.b, e.a]] as const) {
      if (loose === box.spec.input || loose === box.spec.output) continue;
      const gears = box.spec.gears.filter((g) => g.member === loose);
      if (gears.length !== 1) continue;
      const g = gears[0]!;
      // Transverse backlash on the reference circle, as an angle of the gear.
      const cos = Math.cos((g.helix * Math.PI) / 180);
      const radius = (g.module * g.teeth) / (2 * cos);
      spec.gear.push(memberIndex(core, loose));
      spec.shaft.push(memberIndex(core, shaft));
      spec.element.push(elementIndex(core, e.id));
      spec.inertia.push(inertia.get(loose)!);
      spec.gap.push(Radians(RATTLE_BACKLASH_MM / cos / radius / 2));
      spec.count++;
    }
  }
  return spec;
}

export class GearRattle {
  readonly spec: RattleSpec;
  /** Each gear's place in its backlash, rad, and its speed there, rad/s. */
  private readonly x: Float64Array;
  private readonly v: Float64Array;
  /** Each gear's kinematic speed on the last step, rad/s; NaN before the first. */
  private readonly last: Float64Array;
  /** The speed of each gear's shaft on the last step, rad/s. */
  private readonly lastShaft: Float64Array;
  /** The impacts since the reader last took them: Σ|ẋ|, rad/s, and their number; the reader sets both to 0. */
  impactSpeed = 0 as RadPerS;
  impacts = 0;
  /** All impacts since the start, and the fastest, rad/s, for the labs. */
  total = 0 as RadPerS;
  peak = 0 as RadPerS;

  constructor(spec: RattleSpec) {
    this.spec = spec;
    this.x = new Float64Array(spec.count);
    this.v = new Float64Array(spec.count);
    this.last = new Float64Array(spec.count).fill(Number.NaN);
    this.lastShaft = new Float64Array(spec.count);
  }

  /** Moves every loose gear through the step of `dt` the solver has just taken. @source sound/rattle-motion */
  update(s: DrivetrainSolver, dt: Seconds): void {
    if (!(dt > 0)) return;
    const sp = this.spec;
    const h = dt / SUBSTEPS;
    for (let j = 0; j < sp.count; j++) {
      const w = s.memberSpeed(sp.gear[j]!);
      const ws = s.memberSpeed(sp.shaft[j]!);
      const before = this.last[j]!;
      const shaftBefore = this.lastShaft[j]!;
      this.last[j] = w;
      this.lastShaft[j] = ws;
      const e = sp.element[j]!;
      const rel = w - ws;
      const most = RATTLE_DRAG_NM / sp.inertia[j]!;
      const g = sp.gap[j]!;
      // A gear its sleeve holds carries the torque: no rattle. A freshly seen or freshly let go gear starts at rest on
      // the flank its drag holds it against.
      if (Number.isNaN(before) || (e >= 0 && s.state[e] === LOCKED)) {
        this.x[j] = rel < -1e-6 ? g : rel > 1e-6 ? -g : 0;
        this.v[j] = 0;
        continue;
      }
      const kin = (w - before) / dt;
      const shaft = (ws - shaftBefore) / dt;
      let x = this.x[j]!;
      let v = this.v[j]!;
      for (let k = 0; k < SUBSTEPS; k++) {
        // The drag acts on the gear's own slip on its shaft, its mesh's share and its flight's together. Where it can
        // stop that slip within the substep, it holds the gear on the shaft (a car come to rest: nothing rattles)
        // unless the shaft speeds up harder than the drag can follow.
        const slip = rel + v;
        let acc: number;
        if (Math.abs(slip) > h * most) acc = -kin - Math.sign(slip) * most;
        else if (Math.abs(shaft) <= most) {
          v = -rel;
          acc = shaft - kin;
        } else acc = Math.sign(shaft) * most - kin;
        // Held against a flank while pushed into it.
        if ((x >= g && acc >= 0 && v >= 0) || (x <= -g && acc <= 0 && v <= 0)) {
          v = 0;
          continue;
        }
        v += h * acc;
        x += h * v;
        if (x > g || x < -g) {
          const wall = x > 0 ? g : -g;
          x = wall;
          const speed = Math.abs(v);
          if (speed > STICK_SPEED) {
            if (speed > this.peak) this.peak = speed as RadPerS;
            this.impactSpeed = (this.impactSpeed + speed) as RadPerS;
            this.impacts++;
            this.total++;
          }
          v = -RATTLE_RESTITUTION * v;
          // A rebound the push back into the flank stops within a substep is no flight: the gear stays on it.
          if (Math.abs(v) < STICK_SPEED || (acc * wall > 0 && Math.abs(v) < h * Math.abs(acc))) v = 0;
        }
      }
      this.x[j] = x;
      this.v[j] = v;
    }
  }

  /** Forgets the gears' flight: after a new state was put into the solver. */
  reset(): void {
    this.x.fill(0);
    this.v.fill(0);
    this.last.fill(Number.NaN);
  }
}
