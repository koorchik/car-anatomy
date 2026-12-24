// The synchroniser as a mechanism (gearbox plan, the synchroniser; stage K4), for the slow-motion lab and for the
// driver's lever in the car. The torques and the inequality come from synchro-math.ts, so the lab, the car and the
// designer's table agree.
//
// The lab (runSynchroLab) plays one engagement in input-shaft terms: the input side (clutch disc, input shaft,
// countershaft and every gear in mesh with them) changes speed, the hub turns with the output shaft at a fixed speed
// (the car barely changes speed meanwhile). The phases follow research §4.1:
//   neutral   the sleeve leaves its detent and runs to the struts' stop;
//   presync   the struts push the ring onto the cone, the oil squeezes out, viscous drag turns the ring half a pitch;
//   blocking  the sleeve's chamfers press on the ring's; the cone slips at T_C and Δω falls; the sleeve stands;
//   unblock   at |Δω| < SYNC_WINDOW the cone torque goes, the chamfers turn the ring back, the sleeve passes it;
//   flight    the sleeve crosses to the dog ring, the spin loss opens a small Δω again;
//   engage    the sleeve's teeth meet the dog ring's chamfers and index the gear: the residual Δω is the second bump;
//   engaged   home.
// With the inequality broken (T_C < T_I, too sharp a roof, too slippery a cone) the chamfers turn the ring aside at
// once: crunch, the sleeve skips over the dog teeth at z·|Δω|/2π while only a weak knocking friction pulls the gear
// round, until |Δω| falls into the window and the sleeve goes in.
//
// The car (DriverSynchro) keeps the solver's synchroniser element (solver.ts: it slips at the cone torque and locks
// inside SYNC_WINDOW) and adds what the driver does at the lever: a lever that does not go in is, once the driver
// notices it, pushed harder, up to the force at which the sleeve is forced through the ring (Chalmers' truck model
// clashed at three to four times its nominal force, research §4.3); then it crunches, and a driver who hears it gives
// up and takes the lever back to neutral. With the clutch open the cone closes the gap long before that; with the clutch closed only matched revs do.
//
// Pure maths and plain numbers: no DOM, no text. The car part steps on the audio thread and allocates nothing.

import type { State } from '../shared/state.ts';
import { FrictionCoefficient, Hertz, Joules, Kilograms, type KilogramSquareMetres, type NewtonMetres, type Newtons, type RadPerS, Seconds } from '../shared/units.ts';
import type { MeshWhine } from './gear-whine.ts';
import { ESTIMATED_SYNCHRO, SYNC_WINDOW } from './elements.ts';
import type { SpinLossDef, SynchroDef } from './spec.ts';
import { blocks, coneTorque, crunchHz, indexTorque } from './synchro-math.ts';
import type { Gearbox } from './topology.ts';

export const SYNCHRO_PHASES = ['neutral', 'presync', 'blocking', 'unblock', 'flight', 'engage', 'engaged', 'crunch'] as const;
export type SynchroPhase = (typeof SYNCHRO_PHASES)[number];

/**
 * Where the sleeve meets each part on its way, as shares of SynchroDef.travel [estimate, drawn to the sequence of
 * research §4.1]: the struts' stop on the ring, the chamfers of the ring, past the ring's teeth, the dog ring's
 * chamfers. Home is 1.
 * @source gearboxes/synchro-phases
 */
export const SLEEVE_AT = { struts: 0.2, chamfers: 0.32, passed: 0.5, dogs: 0.62 } as const;
/** The struts turn the ring half a pitch in this time, s [estimate, gearbox plan]. @source gearboxes/synchro-phases */
export const PRESYNC_S = Seconds(0.01);
/** Sleeve and fork, kg [estimate, gearbox plan]: what the force accelerates once the ring lets the sleeve go. @source gearboxes/synchro-phases */
export const SLEEVE_MASS_KG = Kilograms(0.4);
/** Share of the sleeve force the struts press the ring on the cone with during presync [estimate]. @source gearboxes/synchro-phases */
export const STRUT_SHARE = 0.1;
/**
 * Share of the cone torque the gear still gets while the sleeve crunches over the dog teeth [estimate]: the ring is
 * turned aside and no longer pressed, only the knocks of the teeth pull the gear round.
 * @source gearboxes/driver-synchro
 */
export const CRUNCH_SHARE = 0.3;
/**
 * Spin loss of cold oil over warm oil [estimate of the gearbox plan, «up to three times»: a gear oil is many times
 * thicker near 0 °C than at its working temperature, but the loss grows slower than the viscosity, since churning and
 * the films do not scale alike].
 * @source gearboxes/spin-loss-manual
 */
export const COLD_OIL_DRAG = 3;

/**
 * The lab's synchroniser: the research example of ESTIMATED_SYNCHRO (one 35 × 8 mm cone at 6.5°, chamfers on 40 mm,
 * a 120° roof) with the cone friction of the Chalmers thesis's nominal, 0.09 (research §4.3), rather than the
 * calculator's 0.10. With it the 120° roof blocks with a margin of 1.39 and the inequality breaks between a 110° and a
 * 100° roof, as the plan's demonstration has it; with 0.10 the 100° roof would still hold, by 4 %.
 * @source gearboxes/synchro-example
 */
export const LAB_SYNCHRO: SynchroDef = { ...ESTIMATED_SYNCHRO, muCone: FrictionCoefficient(0.09) };

/** One engagement for the lab, in input-shaft terms (synchro-math.ts SyncCase without its derived torques). */
export interface SynchroLabCase {
  def: SynchroDef;
  /** Sleeve force, N. */
  forceN: Newtons;
  /** Inertia that changes speed with the input while the clutch is open, kg·m². */
  inputInertia: KilogramSquareMetres;
  /** Input over loose-gear speed of the gear engaged. */
  ratio: number;
  /** Hub (output shaft) speed, rad/s: the car holds it. */
  outputOmega: RadPerS;
  /** Input speed when the sleeve leaves neutral, rad/s. */
  inputOmega: RadPerS;
  /** Spin loss at the input, a + b·ω N·m. */
  spinLoss: SpinLossDef;
  /** Multiplies the spin loss: 1 warm, COLD_OIL_DRAG cold. */
  dragScale: number;
}

/** A lab run, sampled every `dt`: what the 3D, the bars and the sound read. */
export interface SynchroLabRun {
  case: SynchroLabCase;
  dt: Seconds;
  /** Frames. */
  length: number;
  /** Sleeve position, share of travel. */
  x: Float32Array;
  /** Ring turned from its free position, in pitches of the dog teeth: ±0.5 blocks. */
  ring: Float32Array;
  /** SYNCHRO_PHASES index. */
  phase: Uint8Array;
  /** Loose gear minus hub speed, rad/s. */
  slip: Float32Array;
  /** Input speed, rad/s. */
  input: Float32Array;
  /** Torque the cone passes now, N·m. */
  coneNm: Float32Array;
  /** Crunch pitch, Hz, 0 while the sleeve does not skip. */
  crunchHz: Float32Array;
  /** Time each phase began, s; NaN for a phase the run did not have. */
  starts: Record<SynchroPhase, Seconds>;
  /** Cone and index torque at full force, N·m: the bars of the inequality. */
  coneFullNm: NewtonMetres;
  indexNm: NewtonMetres;
  blocks: boolean;
  /** Loose-gear slip when the chamfers met the ring, rad/s. */
  slipAtBlock: RadPerS;
  /** Energy of the second bump at the dog ring, J: ½·J_gear·Δω² of the residual slip. */
  clunkJ: Joules;
  /** The engagement's end, s (engaged). */
  doneS: Seconds;
}

/** Frames per second of simulated time the lab records: a 10 ms presync gets 200 of them. @source gearboxes/numerics */
export const LAB_RATE = 20000;
/** Substeps per frame. @source gearboxes/numerics */
const SUB = 5;
/** The run stops this long after the sleeve is home, s, or at the latest at MAX_S. @source gearboxes/numerics */
const TAIL_S = 0.02;
/** @source gearboxes/numerics */
const MAX_S = 3;

/** The input side's inertia with the clutch open and the output held, kg·m² (as the designer's evaluate.ts). */
export function inputSideInertia(box: Gearbox, discHub: KilogramSquareMetres): KilogramSquareMetres {
  const col = box.basis.indexOf(box.spec.input);
  let j = discHub;
  box.P.forEach((row, i) => (j = (j + box.inertia[i]! * row[col]! ** 2) as KilogramSquareMetres));
  return j;
}

/** Input over loose-gear speed of the synchroniser `sync-<gear>`, and its data; null without one. */
export function looseGearRatio(box: Gearbox, gear: string): { ratio: number; def: SynchroDef | undefined } | null {
  const element = box.spec.elements.find((e) => e.id === `sync-${gear}`);
  if (!element || element.kind !== 'synchro') return null;
  const col = box.basis.indexOf(box.spec.input);
  const speedOf = (member: string | null): number => (member === null ? 0 : box.P[box.members.indexOf(member)]![col]!);
  const side = Math.max(Math.abs(speedOf(element.a)), Math.abs(speedOf(element.b)));
  return side > 0 ? { ratio: 1 / side, def: element.synchro } : null;
}

/** Plays one engagement: see the head of the file. Deterministic, so the lab and the tests read the same run. @source gearboxes/synchro-phases */
export function runSynchroLab(c: SynchroLabCase): SynchroLabRun {
  const { def, forceN, inputInertia: J, ratio } = c;
  const travelM = def.travel / 1000;
  const coneFull = coneTorque(def, forceN);
  const indexFull = indexTorque(def, forceN);
  const holds = blocks(def);
  const target = c.outputOmega * ratio;
  const accel = forceN / SLEEVE_MASS_KG / travelM;
  const h = 1 / LAB_RATE / SUB;
  const cap = Math.ceil(MAX_S * LAB_RATE) + 1;
  const cols = {
    x: new Float32Array(cap), ring: new Float32Array(cap), phase: new Uint8Array(cap), slip: new Float32Array(cap),
    input: new Float32Array(cap), coneNm: new Float32Array(cap), crunchHz: new Float32Array(cap),
  };
  const starts = Object.fromEntries(SYNCHRO_PHASES.map((p) => [p, Number.NaN])) as Record<SynchroPhase, Seconds>;

  let phase = 'neutral' as SynchroPhase;
  let t = 0;
  let w = c.inputOmega;
  let x = 0;
  let v = 0;
  let ring = 0;
  let cone = 0;
  let since = 0;
  let slipAtBlock = 0;
  let clunkJ = 0;
  let doneS = Number.NaN;
  let indexed = false;
  // The ring turns toward the side the cone drags it: the sign of the slip at the start.
  const side = Math.sign(c.inputOmega / ratio - c.outputOmega) || 1;
  const enter = (p: SynchroPhase): void => {
    phase = p;
    since = 0;
    if (Number.isNaN(starts[p])) starts[p] = t as Seconds;
  };
  enter('neutral');
  const slipOf = (): number => w / ratio - c.outputOmega;
  /** The sleeve runs free under the force toward `to` (share of travel); true once there. */
  const run = (to: number): boolean => {
    v += accel * h;
    x += v * h;
    if (x < to) return false;
    x = to;
    return true;
  };

  let frame = 0;
  const record = (): void => {
    cols.x[frame] = x;
    cols.ring[frame] = ring;
    cols.phase[frame] = SYNCHRO_PHASES.indexOf(phase);
    cols.slip[frame] = slipOf();
    cols.input[frame] = w;
    cols.coneNm[frame] = cone;
    cols.crunchHz[frame] = phase === 'crunch' && x >= SLEEVE_AT.dogs ? crunchHz(def, slipOf() as RadPerS) : 0;
    frame++;
  };
  record();
  while (frame < cap) {
    for (let k = 0; k < SUB; k++) {
      const slip = slipOf();
      // The cone (or the knocking teeth) pulls the loose gear toward the hub: on the input, through the ratio.
      cone = 0;
      switch (phase) {
        case 'neutral':
          if (run(SLEEVE_AT.struts)) {
            v = 0;
            enter('presync');
          }
          break;
        case 'presync': {
          const share = Math.min(1, since / PRESYNC_S);
          cone = STRUT_SHARE * coneFull;
          x = SLEEVE_AT.struts + (SLEEVE_AT.chamfers - SLEEVE_AT.struts) * share;
          ring = 0.5 * side * share;
          if (since >= PRESYNC_S) {
            slipAtBlock = slip;
            enter(holds ? 'blocking' : 'crunch');
          }
          break;
        }
        case 'blocking':
          cone = coneFull;
          if (Math.abs(slip) < SYNC_WINDOW) enter('unblock');
          break;
        case 'unblock': {
          const done = run(SLEEVE_AT.passed);
          ring = 0.5 * side * Math.max(0, 1 - (x - SLEEVE_AT.chamfers) / (SLEEVE_AT.passed - SLEEVE_AT.chamfers));
          if (done) {
            ring = 0;
            enter('flight');
          }
          break;
        }
        case 'flight':
          if (run(SLEEVE_AT.dogs)) enter('engage');
          break;
        case 'crunch': {
          // The ring is turned aside at once and the sleeve runs on to the dog ring, where its teeth skip.
          if (x < SLEEVE_AT.dogs) {
            run(SLEEVE_AT.dogs);
            ring = 0.5 * side * Math.max(0, 1 - (x - SLEEVE_AT.chamfers) / (SLEEVE_AT.passed - SLEEVE_AT.chamfers));
          } else v = 0;
          cone = CRUNCH_SHARE * coneFull;
          if (x >= SLEEVE_AT.dogs && Math.abs(slip) < SYNC_WINDOW) {
            v = 0;
            enter('engage');
          }
          break;
        }
        case 'engage':
          if (!indexed) {
            // The dog ring's chamfers index the gear onto the sleeve: an inelastic knock of the gear's side.
            indexed = true;
            const jGear = J * ratio * ratio;
            clunkJ = 0.5 * jGear * slip * slip;
            w = target as RadPerS;
          }
          if (run(1)) {
            enter('engaged');
            doneS = t;
          }
          break;
        case 'engaged':
          w = target as RadPerS;
          break;
      }
      const slipNow = slipOf();
      const drag = c.dragScale * (c.spinLoss.a * Math.sign(w) + c.spinLoss.b * w);
      if (phase !== 'engage' && phase !== 'engaged') {
        const pull = slipNow === 0 ? 0 : -Math.sign(slipNow) * cone;
        w = (w + (h * (pull / ratio - drag)) / J) as RadPerS;
        // A cone cannot drive the gear past the hub within a step: it holds it there.
        if (pull !== 0 && Math.sign(slipOf()) !== Math.sign(slipNow)) w = target as RadPerS;
      }
      t += h;
      since += h;
    }
    record();
    if (phase === 'engaged' && t - doneS >= TAIL_S) break;
  }
  const length = frame;
  return {
    case: c,
    dt: (1 / LAB_RATE) as Seconds,
    length,
    x: cols.x.subarray(0, length),
    ring: cols.ring.subarray(0, length),
    phase: cols.phase.subarray(0, length),
    slip: cols.slip.subarray(0, length),
    input: cols.input.subarray(0, length),
    coneNm: cols.coneNm.subarray(0, length),
    crunchHz: cols.crunchHz.subarray(0, length),
    starts,
    coneFullNm: coneFull,
    indexNm: indexFull,
    blocks: holds,
    slipAtBlock: slipAtBlock as RadPerS,
    clunkJ: clunkJ as Joules,
    doneS: doneS as Seconds,
  };
}

/** The frame of a run at time `t`, s, clamped to the run. */
export const labFrame = (run: SynchroLabRun, t: Seconds): number => Math.max(0, Math.min(run.length - 1, Math.round(t / run.dt)));

// ---- The driver's lever in the car ----

/**
 * A driver notices that the lever does not go in only after a reaction time, s [estimate: a simple reaction time]; an
 * ordinary synchronisation with the clutch open is over before that, so it runs at the nominal force the designer's
 * analytic shift time assumes.
 * @source gearboxes/driver-synchro
 */
export const NOTICE_S = Seconds(0.25);
/**
 * A lever that does not go in is then pushed harder: from the nominal force to twice it in this time, s [estimate].
 * @source gearboxes/driver-synchro
 */
export const PUSH_HARDER_S = Seconds(0.3);
/**
 * The sleeve is forced through the ring at this many times the nominal force [estimate, scaled from Chalmers' truck
 * model: nominal 1000 N, clash at 3000–4000 N, research §4.3].
 * @source gearboxes/driver-synchro
 */
export const FORCE_THROUGH = 3.5;
/**
 * A driver who hears the crunch takes the lever back to neutral after this long, s [estimate; research §18.3: 50–100 ms crunches].
 * @source gearboxes/driver-synchro
 */
export const GIVE_UP_S = Seconds(0.25);

/** What the gears sound like on this step (gear-voice.ts reads it). */
export interface GearSound {
  /** Crunch pitch, Hz; 0 none. */
  crunchHz: Hertz;
  /** Energy of a knock since the voice last took it, J; the voice sets it back to 0. */
  clunkJ: Joules;
  /** The meshes' whine on this step (gear-whine.ts, stage K5); absent: none. */
  whine?: MeshWhine;
  /**
   * The loose gears' rattle since the voice last took it: the sum of their impact speeds, rad/s (gear-rattle.ts,
   * stage 18b); the voice sets it back to 0.
   */
  rattle?: RadPerS;
  /** Energy of the driveline's backlash knocks since the voice last took it, J (solver.ts); the voice sets it back to 0. */
  lashJ?: Joules;
}

const DRIVER_PHASES = ['free', 'blocking', 'crunch'] as const;

/**
 * The synchroniser of the gear the lever pushes toward, as the driver meets it. step() gives the solver's command for
 * the sleeve, N, or −1 when the driver gives up; locked() closes the engagement.
 * @source gearboxes/driver-synchro
 */
export class DriverSynchro {
  phase: (typeof DRIVER_PHASES)[number] = 'free';
  /** Seconds the lever has been blocked, and has crunched. */
  blockedS = 0 as Seconds;
  crunchS = 0 as Seconds;
  /** Crunches since the car was put on the crank. */
  crunches = 0;
  /** Slip at the cone on the last step, rad/s. */
  lastSlip = 0 as RadPerS;
  readonly sound: GearSound = { crunchHz: Hertz(0), clunkJ: Joules(0) };

  /** The sleeve force for this step while the sleeve is pushed in and the gear does not hold yet. */
  step(def: SynchroDef, nominalN: Newtons, slip: number, dt: Seconds): Newtons {
    this.lastSlip = slip as RadPerS;
    if (this.phase === 'free') {
      this.phase = 'blocking';
      this.blockedS = 0 as Seconds;
    }
    const force = nominalN * Math.min(FORCE_THROUGH, 1 + Math.max(0, this.blockedS - NOTICE_S) / PUSH_HARDER_S);
    if (this.phase === 'blocking') {
      this.blockedS = (this.blockedS + dt) as Seconds;
      // Too sharp a roof lets the sleeve through at once; a sound ring only to a force that breaks it.
      if ((!blocks(def) && Math.abs(slip) > SYNC_WINDOW) || force >= FORCE_THROUGH * nominalN) {
        this.phase = 'crunch';
        this.crunchS = 0 as Seconds;
        this.crunches++;
      } else {
        this.sound.crunchHz = 0 as Hertz;
        return force as Newtons;
      }
    }
    this.crunchS = (this.crunchS + dt) as Seconds;
    if (this.crunchS > GIVE_UP_S) {
      this.release();
      return -1 as Newtons;
    }
    this.sound.crunchHz = crunchHz(def, slip as RadPerS);
    return (CRUNCH_SHARE * force) as Newtons;
  }

  /** The gear holds: the sleeve went in with the last slip, a knock of ½·J·Δω² (slipInertia of the element). */
  locked(slipInertia: KilogramSquareMetres): void {
    if (this.phase === 'free') return;
    this.sound.clunkJ = (this.sound.clunkJ + 0.5 * slipInertia * this.lastSlip * this.lastSlip) as Joules;
    this.release();
  }

  release(): void {
    this.phase = 'free';
    this.blockedS = 0 as Seconds;
    this.crunchS = 0 as Seconds;
    this.lastSlip = 0 as RadPerS;
    this.sound.crunchHz = 0 as Hertz;
  }

  carry(state: State): void {
    this.phase = state.pick(DRIVER_PHASES, this.phase);
    this.blockedS = state.num(this.blockedS);
    this.crunchS = state.num(this.crunchS);
    this.crunches = state.num(this.crunches);
    this.lastSlip = state.num(this.lastSlip);
    if (state.reading) this.sound.crunchHz = 0 as Hertz;
  }
}
