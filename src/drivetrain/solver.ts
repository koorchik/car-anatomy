// Steps a DrivetrainCore (docs/gearbox-model.md, the dynamics section). The audio thread, the main-thread copy and the tests
// all run this file, so it imports nothing but the core's constants and the element laws, and allocates nothing
// per step but its rare events.
//
// Equations of motion in base coordinates, linear-implicit in every speed-dependent torque:
//
//   [ M + h·C   Bᵀ ] [ φ̈ ]   [ f(φ, φ̇) ]
//   [ B         0  ] [ −μ ] = [ r       ]        φ̇ ← φ̇ + h·φ̈,   φ ← φ + h·φ̇   (symplectic Euler)
//
// f: external torques on the members, springs, the spin loss, the torque-proportional losses (gear meshes, final
// drive) and the slipping elements; C: their slopes in φ̇ (damper damping, the losses' fade at rest, the Stribeck
// slope of a slipping clutch). B: rows of the locked elements and of the
// members held at a set speed; μ: their torques. Springs stay explicit, so they keep their energy; damping is
// implicit, so a stiff viscous law cannot shake a long step apart.
//
// Stick and slip follow Karnopp: a locked element holds while |μ| ≤ T_s; if several exceed, the one with the
// largest |μ|/T_s lets go first and the system is solved again (four passes at most). A slipping element whose slip
// changed sign or fell below LOCK_SLIP is offered the lock; if the torque it needs is within T_s it locks, and the
// speeds are projected onto the lock with the mass metric, φ̇ ← φ̇ − M⁻¹Gᵀ(GM⁻¹Gᵀ)⁻¹G·φ̇: the momentum-preserving
// average of the bodies, which never adds energy. What it removes goes into the element's energy counter.
//
// The KKT system is factorised on every pass: C changes with every slipping element, and the sizes are tiny (a
// dozen coordinates, a handful of rows).
//
// A torque converter (converter.ts) takes −T_p from its pump and gives T_t to its turbine; its slopes go into C as
// their symmetric part, made positive semidefinite, so Cholesky still applies. The part left out is the skew one that
// TR ≠ 1 brings; near SR 1, where the converter is stiffest, TR is 1 and the slopes are symmetric.
//
// The halfshaft springs end on the wheels, which the chassis side integrates (src/vehicle/wheel.ts): before a step
// the caller writes the wheel angles and speeds into anchorAngle and anchorSpeed, and after it reads springApplied,
// the exact torque each spring used in the step, implicit damping included. The wheel gets that torque and the side
// gear its opposite, so the momentum crossing the port is the same on both sides.
//
// A variator (stage K14) is an element whose slip is ω_p − i·ω_s with the ratio i in `ratio` and its rate di/dt, which
// the caller writes into `ratioRate` before each step. The solver keeps its own copy of the element rows and rewrites
// a variator's from the core's two member rows; locked, it holds d(ω_p − i·ω_s)/dt = 0, which puts di/dt·ω_s on the
// right-hand side, and it moves the ratio on by h·di/dt with the speeds, so the slip it reports is the new row's.
// Otherwise it is a friction element with its capacity, N·m, as command.
//
// A spring may have backlash in series (stage K18b, CoreSprings.lash): Lagerberg and Egardt's shaft (ECC 2003, eq. 4
// and 5), T = k(θ_d − θ_b) + c(ω_d − θ̇_b), where θ_d is the twist and θ_b the position in the gap, |θ_b| ≤ α. In
// contact θ_b sits at ±α and the spring is the usual one about that offset; it lets go when its torque would pull
// the other way. In the gap the spring passes nothing, and θ̇_b = ω_d + (k/c)(θ_d − θ_b) carries θ_b along with the
// twist, integrated implicitly after the step; when it reaches the other edge the gap closes. The impact's energy,
// ½·J·ω_d² with J the inertia the spring's row sees in the bare mass matrix, goes to lashEnergy for the knock; only
// after a flight across a tenth of the gap (LASH_KNOCK_TRAVEL), and with the wheel's angle carried on by its speed
// over the step, since an anchor moves only after it.

import { DOG, type DrivetrainCore, FRICTION, ONEWAY, SYNCHRO, VARIATOR } from './core.ts';
import { converterTorques, newConverterPoint, type ConverterPoint } from './converter.ts';
import { BELL_HOUSING_C, DISC_COOLING_S, LOCK_SLIP, SPIN_LOSS_FADE, SYNC_WINDOW, stribeckMu, stribeckSlope } from './elements.ts';

/** Element states, as reported. */
export const OPEN = 0;
export const SLIP = 1;
/** @source gearboxes/numerics */
export const LOCKED = 2;
export type ElementState = typeof OPEN | typeof SLIP | typeof LOCKED;

/** Karnopp passes per step (the gearbox plan's budget). @source gearboxes/friction-lock */
const MAX_PASSES = 4;
/**
 * The negative Stribeck slopes of all slipping elements together may take at most this share of the inertia their
 * slips see per step. A steeper fall is an instability faster than the step can follow; capping it keeps M + h·C
 * positive definite.
 * @source gearboxes/friction-lock
 */
const NEGATIVE_SLOPE_SHARE = 0.5;
/** Relative regularisation of the constraint block, so redundant locks (a jammed box) stay solvable. @source gearboxes/numerics */
const REGULARISE = 1e-12;
/** A dog that closes with less slip than this makes no knock, rad/s. @source gearboxes/dog-clutch */
const KNOCK_SLIP = 0.01;
/**
 * A backlash closes with a knock only after its gap has opened by this share of the whole gap [estimate: below it the
 * contact merely let go for a step or two near zero torque; on the E30 such flights stay under 1 %].
 * @source gearboxes/lash-contact
 */
const LASH_KNOCK_TRAVEL = 0.1;

export interface DrivetrainEvent {
  /** 'knock': a dog clutch closed with a speed difference; the energy went into the impact. */
  kind: 'knock';
  element: number;
  energyJ: number;
}

export class DrivetrainSolver {
  readonly core: DrivetrainCore;
  /** Base angles, unwrapped, rad. */
  readonly phi: Float64Array;
  /** Base speeds, rad/s. */
  readonly phiDot: Float64Array;
  /** External torque on each member, N·m, positive in the crank's direction; kept until changed. */
  readonly memberTorque: Float64Array;
  /** A member held at this speed (a stub engine, a dyno), rad/s; NaN leaves it free. */
  readonly drive: Float64Array;
  /** Torque the speed hold put on each held member in the last step, N·m. */
  readonly driveTorque: Float64Array;
  /**
   * Per element. Friction: clamp share 0…1 (a clutch takes pedalClamp(pedal)). Synchroniser: sleeve force, N.
   * Dog: closes when above zero. One-way: unused.
   */
  readonly command: Float64Array;
  /** OPEN, SLIP or LOCKED per element after the last step. */
  readonly state: Uint8Array;
  /** Torque the element put on its member a in the last step, N·m (member b got the opposite). */
  readonly torque: Float64Array;
  /** Δω = ω_a − ω_b after the last step, rad/s. */
  readonly slip: Float64Array;
  /** Energy the element has turned into heat, J, cumulative. */
  readonly energy: Float64Array;
  /** Temperature of what the element heats, °C (elements with a heat capacity). */
  readonly temperature: Float64Array;
  /** Angle and speed of what anchored springs end on (the wheels), rad and rad/s; the caller writes them. */
  readonly anchorAngle: Float64Array;
  readonly anchorSpeed: Float64Array;
  /** Torque each spring passed to its b end (an anchor: the wheel) in the last step, implicit damping included, N·m. */
  readonly springApplied: Float64Array;
  /** Position in each spring's backlash, θ_b, rad, within ±α (CoreSprings.lash); 0 for a spring without one. */
  readonly backlash: Float64Array;
  /** Energy of the backlash impacts since the reader last took it, J, and their number; the reader sets both to 0. */
  lashEnergy = 0;
  lashHits = 0;
  /** Energy the spin loss and the torque-proportional losses have taken, J, cumulative. */
  lossEnergy = 0;
  /** The converter at the start of the last step (core.converter), torques and speed ratio. */
  readonly converter: ConverterPoint = newConverterPoint();
  /** Energy the converter has turned into heat, J, cumulative. */
  converterEnergy = 0;
  /** A variator's pulley ratio i = ω_a/ω_b and its rate di/dt, 1/s, written by the caller; unused for other elements. */
  readonly ratio: Float64Array;
  readonly ratioRate: Float64Array;
  /** Events of the last steps; the reader empties it. */
  events: DrivetrainEvent[] = [];
  /** Simulated time, s. */
  time = 0;

  // Scratch, sized once.
  private readonly A: Float64Array;
  private readonly f: Float64Array;
  private readonly z: Float64Array;
  private readonly acc: Float64Array;
  private readonly G: Float64Array;
  private readonly Y: Float64Array;
  private readonly S: Float64Array;
  private readonly rhs: Float64Array;
  private readonly mu: Float64Array;
  private readonly rowElement: Int32Array;
  private readonly rowMember: Int32Array;
  private readonly cls: Uint8Array;
  private readonly crossed: Uint8Array;
  /** Direction of a slip too small to have its own sign; `released` makes it win over the sign. */
  private readonly slipDir: Float64Array;
  private readonly released: Uint8Array;
  private readonly slope: Float64Array;
  /** Kinetic torque a slipping element put on member a in the last assembly. */
  private readonly applied: Float64Array;
  private readonly heat: Float64Array;
  private readonly dv: Float64Array;
  private readonly Yp: Float64Array;
  private readonly Sp: Float64Array;
  private readonly impulse: Float64Array;
  private readonly impact: Float64Array;
  /** The torque each torque-proportional loss put on its member in the last step, N·m (core.losses), against its rotation. */
  readonly lossApplied: Float64Array;
  /** Its magnitude for this step, N·m. */
  private readonly lossMag: Float64Array;
  private dragApplied = 0;
  private rows = 0;
  /** The element rows as this step uses them (a variator's follows its ratio), and the inertia each slip sees. */
  private readonly elRows: Float64Array;
  private readonly slipInertia: Float64Array;
  /** Indices of the variators, so the stepped boxes without one pay nothing for them. */
  private readonly variators: Int32Array;
  /** Indices of the springs with backlash, whether each is in contact this step (1) or open (0), and its impact inertia. */
  private readonly lashSprings: Int32Array;
  private readonly engaged: Float64Array;
  private readonly lashInertia: Float64Array;
  /** The lowest and the highest place each open gap has reached since it left its last edge, rad. */
  private readonly lashLow: Float64Array;
  private readonly lashHigh: Float64Array;

  constructor(core: DrivetrainCore) {
    this.core = core;
    const { n } = core;
    const nm = core.members.length;
    const ne = core.elements.ids.length;
    const maxRows = ne + nm;
    this.phi = new Float64Array(n);
    this.phiDot = new Float64Array(n);
    this.memberTorque = new Float64Array(nm);
    this.drive = new Float64Array(nm).fill(Number.NaN);
    this.driveTorque = new Float64Array(nm);
    this.command = new Float64Array(ne);
    this.state = new Uint8Array(ne);
    this.torque = new Float64Array(ne);
    this.slip = new Float64Array(ne);
    this.energy = new Float64Array(ne);
    this.temperature = new Float64Array(ne).fill(BELL_HOUSING_C);
    this.anchorAngle = new Float64Array(core.anchorSlots);
    this.anchorSpeed = new Float64Array(core.anchorSlots);
    this.springApplied = new Float64Array(core.springs.ids.length);
    this.lossMag = new Float64Array(core.losses.length);
    this.lossApplied = new Float64Array(core.losses.length);
    this.A = new Float64Array(n * n);
    this.f = new Float64Array(n);
    this.z = new Float64Array(n);
    this.acc = new Float64Array(n);
    this.G = new Float64Array(maxRows * n);
    this.Y = new Float64Array(maxRows * n);
    this.S = new Float64Array(maxRows * maxRows);
    this.rhs = new Float64Array(maxRows);
    this.mu = new Float64Array(maxRows);
    this.rowElement = new Int32Array(maxRows);
    this.rowMember = new Int32Array(maxRows);
    this.cls = new Uint8Array(ne);
    this.crossed = new Uint8Array(ne);
    this.slipDir = new Float64Array(ne).fill(1);
    this.released = new Uint8Array(ne);
    this.slope = new Float64Array(ne);
    this.applied = new Float64Array(ne);
    this.heat = new Float64Array(ne);
    this.dv = new Float64Array(n);
    this.Yp = new Float64Array(maxRows * n);
    this.Sp = new Float64Array(maxRows * maxRows);
    this.impulse = new Float64Array(maxRows);
    this.impact = new Float64Array(ne);
    this.ratio = new Float64Array(ne).fill(1);
    this.ratioRate = new Float64Array(ne);
    this.elRows = Float64Array.from(core.elements.rows);
    this.variators = Int32Array.from(core.elements.ids.keys()).filter((e) => core.elements.kind[e] === VARIATOR);
    this.slipInertia = Float64Array.from(core.elements.slipInertia);
    this.updateVariators();
    const S = core.springs;
    // A core from before stage K18b, sent by an older page: no backlash anywhere.
    const lash = S.lash ?? new Float64Array(S.ids.length);
    this.backlash = new Float64Array(S.ids.length);
    this.engaged = new Float64Array(S.ids.length).fill(1);
    this.lashSprings = Int32Array.from(S.ids.keys()).filter((j) => lash[j]! > 0);
    this.lashInertia = new Float64Array(S.ids.length);
    this.lashLow = new Float64Array(S.ids.length);
    this.lashHigh = new Float64Array(S.ids.length);
    for (let q = 0; q < this.lashSprings.length; q++) {
      const j = this.lashSprings[q]!;
      let rmr = 0;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) rmr += S.rows[j * n + r]! * core.massInverse[r * n + c]! * S.rows[j * n + c]!;
      this.lashInertia[j] = rmr > 1e-12 ? 1 / rmr : 0;
    }
  }

  /** Rewrites each variator's row, ω_a − i·ω_b, and the inertia its slip sees, for the ratio now in `ratio`. */
  private updateVariators(): void {
    const { n, massInverse } = this.core;
    const E = this.core.elements;
    const row = this.elRows;
    for (let v = 0; v < this.variators.length; v++) {
      const e = this.variators[v]!;
      const i = this.ratio[e]!;
      const o = e * n;
      for (let k = 0; k < n; k++) row[o + k] = E.rows[o + k]! - i * E.second[o + k]!;
      let rmr = 0;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) rmr += row[o + r]! * massInverse[r * n + c]! * row[o + c]!;
      this.slipInertia[e] = rmr > 1e-12 ? 1 / rmr : 0;
    }
  }

  /** Speed of a member, rad/s. */
  memberSpeed(i: number): number {
    return this.dotRow(this.core.P, i, this.phiDot);
  }

  /** Angle of a member, unwrapped, rad. */
  memberAngle(i: number): number {
    return this.dotRow(this.core.P, i, this.phi);
  }

  /** Twist of a spring, rad: member a against member b or the anchor. */
  springTwist(j: number): number {
    const slot = this.core.springs.anchor[j]!;
    return this.dotRow(this.core.springs.rows, j, this.phi) - (slot >= 0 ? this.anchorAngle[slot]! : 0);
  }

  /** Twist rate of a spring, rad/s. */
  springRate(j: number): number {
    const slot = this.core.springs.anchor[j]!;
    return this.dotRow(this.core.springs.rows, j, this.phiDot) - (slot >= 0 ? this.anchorSpeed[slot]! : 0);
  }

  /** Torque a spring puts on its member b (what it passes on) in the present state, N·m; none while its backlash is open. */
  springTorque(j: number): number {
    const { springs } = this.core;
    return this.engaged[j]! * (springs.stiffness[j]! * (this.springTwist(j) - this.backlash[j]!) + springs.damping[j]! * this.springRate(j));
  }

  /** Whether a spring's backlash is closed this step (always for a spring without one). */
  inContact(j: number): boolean {
    return this.engaged[j] === 1;
  }

  /**
   * Which springs with backlash are in contact for this step (Lagerberg's eq. 5): one at an edge stays in contact
   * while its torque pushes into that edge; one in the gap stays open until it reaches an edge (afterLash).
   * @source gearboxes/lash-contact
   */
  private classifyLash(): void {
    const S = this.core.springs;
    for (let q = 0; q < this.lashSprings.length; q++) {
      const j = this.lashSprings[q]!;
      const a = S.lash[j]!;
      const b = this.backlash[j]!;
      let on = 0;
      if (b >= a || b <= -a) {
        const t = S.stiffness[j]! * (this.springTwist(j) - b) + S.damping[j]! * this.springRate(j);
        on = b > 0 ? (t > 0 ? 1 : 0) : t < 0 ? 1 : 0;
      }
      this.engaged[j] = on;
    }
  }

  /**
   * After the step: the open gaps move with the twist, θ̇_b = ω_d + (k/c)(θ_d − θ_b), implicitly; an edge reached closes
   * the gap. It knocks only after a flight across at least LASH_KNOCK_TRAVEL of the gap: near zero torque a contact
   * lets go for a step and comes straight back while the steel swings, and that is no impact.
   */
  private afterLash(h: number): void {
    const S = this.core.springs;
    for (let q = 0; q < this.lashSprings.length; q++) {
      const j = this.lashSprings[q]!;
      if (this.engaged[j] === 1) {
        this.lashLow[j] = this.lashHigh[j] = this.backlash[j]!;
        continue;
      }
      const a = S.lash[j]!;
      // The members have moved on by the step but an anchor (a wheel) only moves after it, so its angle is taken where
      // its speed carries it: otherwise a halfshaft's gap would drift by h·ω, half the gap at 50 rad/s.
      const slot = S.anchor[j]!;
      const twist = this.springTwist(j) - (slot >= 0 ? h * this.anchorSpeed[slot]! : 0);
      const rate = this.springRate(j);
      const kc = S.damping[j]! > 0 ? S.stiffness[j]! / S.damping[j]! : Number.POSITIVE_INFINITY;
      // Without damping θ_b follows the twist at once: the plain dead zone.
      let b = Number.isFinite(kc) ? (this.backlash[j]! + h * rate + h * kc * twist) / (1 + h * kc) : twist;
      if (b >= a || b <= -a) {
        b = b > 0 ? a : -a;
        // Closing toward the edge after a flight: the impact, at the twist's rate.
        const travel = b > 0 ? a - this.lashLow[j]! : this.lashHigh[j]! + a;
        if (rate * b > 0 && travel >= LASH_KNOCK_TRAVEL * 2 * a) {
          this.lashEnergy += (this.lashInertia[j]! * rate * rate) / 2;
          this.lashHits++;
        }
        this.lashLow[j] = this.lashHigh[j] = b;
      } else {
        if (b < this.lashLow[j]!) this.lashLow[j] = b;
        if (b > this.lashHigh[j]!) this.lashHigh[j] = b;
      }
      this.backlash[j] = b;
    }
  }

  /** Kinetic energy of the whole drivetrain, J. */
  kineticEnergy(): number {
    const { n, mass } = this.core;
    let e = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) e += this.phiDot[r]! * mass[r * n + c]! * this.phiDot[c]!;
    return e / 2;
  }

  /** Numbers in a snapshot (snapshot, restore). */
  snapshotSize(): number {
    const { n } = this.core;
    return 2 * n + 10 * this.core.elements.ids.length + 2 * this.core.members.length + 2 + this.backlash.length;
  }

  /**
   * Flat state for the hand-over between the audio thread and the main-thread copy: angles and speeds, every element's
   * command, state, slip, torque, direction, heat and temperature, the members' outside torques and speed holds, the
   * time and the loss counter. The anchors are the caller's; the rest is rebuilt on every step.
   */
  snapshot(out: Float64Array, offset: number): void {
    let o = offset;
    const put = (a: ArrayLike<number>) => {
      for (let i = 0; i < a.length; i++) out[o++] = a[i]!;
    };
    put(this.phi);
    put(this.phiDot);
    put(this.command);
    put(this.state);
    put(this.slip);
    put(this.torque);
    put(this.slipDir);
    put(this.crossed);
    put(this.energy);
    put(this.temperature);
    put(this.memberTorque);
    put(this.drive);
    put(this.ratio);
    put(this.ratioRate);
    out[o++] = this.time;
    out[o++] = this.lossEnergy;
    put(this.backlash);
  }

  /** Takes the state of snapshot() back, from a solver of the same core. */
  restore(from: Float64Array, offset: number): void {
    let o = offset;
    const take = (a: { length: number; [i: number]: number }) => {
      for (let i = 0; i < a.length; i++) a[i] = from[o++]!;
    };
    take(this.phi);
    take(this.phiDot);
    take(this.command);
    take(this.state);
    take(this.slip);
    take(this.torque);
    take(this.slipDir);
    take(this.crossed);
    take(this.energy);
    take(this.temperature);
    take(this.memberTorque);
    take(this.drive);
    take(this.ratio);
    take(this.ratioRate);
    this.updateVariators();
    this.time = from[o++]!;
    this.lossEnergy = from[o++]!;
    take(this.backlash);
    this.lashLow.set(this.backlash);
    this.lashHigh.set(this.backlash);
    // Contact is decided afresh at the next step from where each gap stands.
    this.engaged.fill(1);
    this.lashEnergy = 0;
    this.lashHits = 0;
    this.events = [];
  }

  private dotRow(m: Float64Array, row: number, x: Float64Array): number {
    const n = this.core.n;
    let s = 0;
    for (let k = 0; k < n; k++) s += m[row * n + k]! * x[k]!;
    return s;
  }

  /** @source gearboxes/friction-lock */
  step(h: number): void {
    const { core } = this;
    const E = core.elements;
    const ne = E.ids.length;
    const { cls, crossed } = this;
    if (this.variators.length) this.updateVariators();

    if (this.lashSprings.length) this.classifyLash();
    // 0. Differentials take their capacity from the torque on the case (the two halfshafts) at the start of the step.
    const D = core.diffs;
    for (let d = 0; d < D.element.length; d++) {
      const t = this.springTorque(D.left[d]!) + this.springTorque(D.right[d]!);
      this.command[D.element[d]!] = (D.preload[d]! + (t >= 0 ? D.drive[d]! : D.coast[d]!) * Math.abs(t)) / 2;
    }

    // 1. Which elements hold, slip, or are offered the lock this step.
    for (let e = 0; e < ne; e++) {
      const cmd = this.command[e]!;
      const dw = this.dotRow(this.elRows, e, this.phiDot);
      const was = this.state[e]!;
      let c: number;
      switch (E.kind[e]!) {
        case FRICTION:
        case VARIATOR:
          c = cmd <= 0 ? OPEN : was === LOCKED || Math.abs(dw) < LOCK_SLIP || crossed[e] ? LOCKED : SLIP;
          break;
        case SYNCHRO:
          c = cmd <= 0 ? OPEN : was === LOCKED || Math.abs(dw) < SYNC_WINDOW || crossed[e] ? LOCKED : SLIP;
          break;
        case DOG:
          c = cmd <= 0 ? OPEN : LOCKED;
          break;
        default:
          // One-way: free while a overruns b, offered the lock when it would fall behind.
          c = was === LOCKED || dw < LOCK_SLIP || crossed[e] ? LOCKED : OPEN;
      }
      cls[e] = c;
      crossed[e] = 0;
      this.released[e] = 0;
      this.heat[e] = 0;
      if (c === SLIP && Math.abs(dw) > 1e-9) this.slipDir[e] = Math.sign(dw);
    }

    // The converter at the step's speeds: its torques and slopes for the passes below and the losses' source.
    const cv = core.converter;
    if (cv.pump >= 0) converterTorques(this.dotRow(core.P, cv.pump, this.phiDot), this.dotRow(core.P, cv.turbine, this.phiDot), cv.kStall, this.converter);

    // Torque-proportional losses: the share of the gear the locks select, on the torque the source springs carry now.
    for (let l = 0; l < core.losses.length; l++) {
      const L = core.losses[l]!;
      let share = L.share;
      for (const st of L.states) {
        let all = true;
        for (let k = 0; k < st.elements.length; k++) if (cls[st.elements[k]!] !== LOCKED) all = false;
        if (all) {
          share = st.share;
          break;
        }
      }
      let src = 0;
      if (share !== 0) {
        for (let k = 0; k < L.springs.length; k++) src += L.gains[k]! * this.springTorque(L.springs[k]!);
        if (L.converter !== 0 && cv.pump >= 0) src += L.converter * (this.converter.turbine - this.converter.pump);
      }
      this.lossMag[l] = share * Math.abs(src);
    }

    // 2. Solve; let go the most overloaded lock and solve again, up to MAX_PASSES times.
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      this.assemble(h);
      this.solve();
      if (pass === MAX_PASSES - 1) break;
      let worst = -1;
      let worstRow = -1;
      let worstRatio = 1;
      for (let j = 0; j < this.rows; j++) {
        const e = this.rowElement[j]!;
        if (e < 0) continue;
        const mu = this.mu[j]!;
        let ratio = 0;
        if (E.kind[e] === FRICTION || E.kind[e] === VARIATOR) ratio = Math.abs(mu) / (E.muStatic[e]! * E.scale[e]! * this.command[e]!);
        else if (E.kind[e] === ONEWAY && mu < 0) ratio = Number.POSITIVE_INFINITY;
        if (ratio > worstRatio) {
          worstRatio = ratio;
          worst = e;
          worstRow = j;
        }
      }
      if (worst < 0) break;
      // It slips the way the hold was keeping it from going, and its friction opposes that from the start.
      cls[worst] = E.kind[worst] === ONEWAY ? OPEN : SLIP;
      this.slipDir[worst] = this.mu[worstRow]! > 0 ? -1 : 1;
      this.released[worst] = 1;
    }

    // What each spring passed on with the final accelerations: the explicit stiffness and the implicit damping.
    const S = core.springs;
    for (let j = 0; j < S.ids.length; j++) {
      this.springApplied[j] = this.engaged[j]! * (S.stiffness[j]! * (this.springTwist(j) - this.backlash[j]!) + S.damping[j]! * (this.springRate(j) + h * this.dotRow(S.rows, j, this.acc)));
    }

    // 3. Newly locked elements: project the speeds onto the locks (an inelastic impact for a dog).
    let fresh = false;
    for (let e = 0; e < ne; e++) if (cls[e] === LOCKED && this.state[e] !== LOCKED) fresh = true;
    if (fresh) this.project();

    // 4. Integrate.
    const { n } = core;
    for (let e = 0; e < ne; e++) this.slip[e] = this.dotRow(this.elRows, e, this.phiDot);
    for (let k = 0; k < n; k++) {
      this.phiDot[k]! += h * this.acc[k]!;
      this.phi[k]! += h * this.phiDot[k]!;
    }
    this.time += h;
    if (this.lashSprings.length) this.afterLash(h);
    if (this.variators.length) {
      for (let v = 0; v < this.variators.length; v++) {
        const e = this.variators[v]!;
        this.ratio[e]! += h * this.ratioRate[e]!;
      }
      this.updateVariators();
    }
    if (cv.pump >= 0) {
      const c = this.converter;
      this.converterEnergy += h * (c.pump * this.dotRow(core.P, cv.pump, this.phiDot) - c.turbine * this.dotRow(core.P, cv.turbine, this.phiDot));
    }
    if (core.drag.member >= 0) this.lossEnergy -= h * this.dragApplied * this.dotRow(core.P, core.drag.member, this.phiDot);
    for (let l = 0; l < core.losses.length; l++) this.lossEnergy -= h * this.lossApplied[l]! * this.dotRow(core.P, core.losses[l]!.member, this.phiDot);

    // 5. Element readouts, slip work, sign changes, heat.
    let row = 0;
    for (let e = 0; e < ne; e++) {
      const before = this.slip[e]!;
      const after = this.dotRow(this.elRows, e, this.phiDot);
      const c = cls[e]!;
      if (c === LOCKED) {
        while (this.rowElement[row] !== e) row++;
        this.torque[e] = this.mu[row]!;
        this.slip[e] = after;
      } else {
        this.torque[e] = c === SLIP ? this.applied[e]! : 0;
        this.slip[e] = after;
        if (c === SLIP) {
          this.heat[e]! += (-this.torque[e]! * (before + after) * h) / 2;
          if (before * after < 0) crossed[e] = 1;
        }
        if (E.kind[e] === ONEWAY && after < 0) crossed[e] = 1;
      }
      this.state[e] = c;
      this.energy[e]! += this.heat[e]!;
      const cap = E.heatCapacity[e]!;
      if (cap > 0) {
        const t = this.temperature[e]!;
        this.temperature[e] = t + this.heat[e]! / cap - (h * (t - BELL_HOUSING_C)) / DISC_COOLING_S;
      }
    }
    this.driveTorque.fill(0);
    for (let j = 0; j < this.rows; j++) {
      const m = this.rowMember[j]!;
      if (m >= 0) this.driveTorque[m] = this.mu[j]!;
    }
  }

  /** Kinetic torque of a slipping element on member a, N·m: it opposes the slip. */
  private slipTorque(e: number): number {
    const E = this.core.elements;
    const dw = this.dotRow(this.elRows, e, this.phiDot);
    const dir = this.released[e] || Math.abs(dw) <= 1e-9 ? this.slipDir[e]! : Math.sign(dw);
    const cmd = this.command[e]!;
    if (E.kind[e] === SYNCHRO) return -dir * E.scale[e]! * cmd;
    return -dir * stribeckMu(E.muStatic[e]!, E.muKinetic[e]!, E.stribeck[e]!, dw) * E.scale[e]! * cmd;
  }

  /** Builds M + h·C, the force vector and the constraint rows for the present classification. */
  private assemble(h: number): void {
    const { core, A, f, G, rhs, cls } = this;
    const { n, P, mass } = core;
    const nm = core.members.length;
    const E = core.elements;
    const ne = E.ids.length;
    A.set(mass);
    f.fill(0);
    const v = this.phiDot;

    // External torques on the members.
    for (let i = 0; i < nm; i++) {
      const t = this.memberTorque[i]!;
      if (t !== 0) for (let k = 0; k < n; k++) f[k]! += P[i * n + k]! * t;
    }
    // Springs: explicit stiffness, implicit damping; an anchored one against its outside angle and speed.
    const S = core.springs;
    for (let j = 0; j < S.ids.length; j++) {
      const on = this.engaged[j]!;
      if (on === 0) continue;
      const t = -(S.stiffness[j]! * (this.springTwist(j) - this.backlash[j]!) + S.damping[j]! * this.springRate(j));
      this.addRank1(S.rows, j, t, h * S.damping[j]!);
    }
    // Spin loss at the input: a·sat(ω/ω₀) + b·ω against the rotation.
    const d = core.drag;
    if (d.member >= 0) {
      const w = this.dotRow(P, d.member, v);
      const fade = Math.abs(w) < SPIN_LOSS_FADE;
      const t = -((fade ? w / SPIN_LOSS_FADE : Math.sign(w)) * d.a + d.b * w);
      this.dragApplied = t;
      this.addRank1(P, d.member, t, h * (d.b + (fade ? d.a / SPIN_LOSS_FADE : 0)));
    }
    // The converter: −T_p on the pump, T_t on the turbine, the symmetric part of their slopes implicit.
    const cv = core.converter;
    if (cv.pump >= 0) this.addConverter(h, cv.pump, cv.turbine);
    // Torque-proportional losses against the rotation of their member, fading out at rest like the spin loss.
    for (let l = 0; l < core.losses.length; l++) {
      const mag = this.lossMag[l]!;
      this.lossApplied[l] = 0;
      if (mag === 0) continue;
      const m = core.losses[l]!.member;
      const w = this.dotRow(P, m, v);
      const fade = Math.abs(w) < SPIN_LOSS_FADE;
      const t = -(fade ? w / SPIN_LOSS_FADE : Math.sign(w)) * mag;
      this.lossApplied[l] = t;
      this.addRank1(P, m, t, fade ? (h * mag) / SPIN_LOSS_FADE : 0);
    }
    // Slipping elements: their kinetic torque, and the Stribeck slope (a falling one capped, see above).
    let falling = 0;
    for (let e = 0; e < ne; e++) {
      this.slope[e] = 0;
      if (cls[e] !== SLIP || E.kind[e] !== FRICTION) continue;
      const dw = this.dotRow(this.elRows, e, v);
      this.slope[e] = stribeckSlope(E.muStatic[e]!, E.muKinetic[e]!, E.stribeck[e]!, dw) * E.scale[e]! * this.command[e]!;
      if (this.slope[e]! < 0) falling++;
    }
    for (let e = 0; e < ne; e++) {
      if (cls[e] !== SLIP) continue;
      let c = this.slope[e]!;
      if (c < 0) c = Math.max(c, (-NEGATIVE_SLOPE_SHARE / falling) * (this.slipInertia[e]! / h));
      this.applied[e] = this.slipTorque(e);
      this.addRank1(this.elRows, e, this.applied[e]!, h * c);
    }

    // Constraint rows. A lock that held last step keeps Δω = 0 and corrects its rounding drift; a new one holds
    // Δω̇ = 0, which is the torque Karnopp weighs, and the projection then brings its Δω to zero. Held members reach
    // their speed in one step.
    let m = 0;
    for (let e = 0; e < ne; e++) {
      if (cls[e] !== LOCKED) continue;
      for (let k = 0; k < n; k++) G[m * n + k] = this.elRows[e * n + k]!;
      rhs[m] = this.state[e] === LOCKED ? -this.dotRow(this.elRows, e, v) / h : 0;
      if (E.kind[e] === VARIATOR) {
        // A variator's ratio moves from i to i + h·di/dt over the step. Holding ω_a − i·ω_b = 0 at the end of it:
        // ω̇_a − (i + h·di/dt)·ω̇_b = (di/dt)·ω_b, so the row takes the ratio at the end and the rate goes right.
        const r = this.ratioRate[e]!;
        for (let k = 0; k < n; k++) G[m * n + k]! -= h * r * E.second[e * n + k]!;
        rhs[m]! += r * this.dotRow(E.second, e, v);
      }
      this.rowElement[m] = e;
      this.rowMember[m] = -1;
      m++;
    }
    for (let i = 0; i < nm; i++) {
      const target = this.drive[i]!;
      if (Number.isNaN(target)) continue;
      for (let k = 0; k < n; k++) G[m * n + k] = P[i * n + k]!;
      rhs[m] = (target - this.dotRow(P, i, v)) / h;
      this.rowElement[m] = -1;
      this.rowMember[m] = i;
      m++;
    }
    this.rows = m;
  }

  /** The converter's torques (taken at the start of the step) into f and h·C of its slopes into A (see the head of the file). */
  private addConverter(h: number, p: number, t: number): void {
    const { A, f } = this;
    const { n, P } = this.core;
    const c = this.converter;
    // C = −∂τ/∂ω with τ_p = −T_p and τ_t = T_t; its symmetric part, clipped to a positive semidefinite one.
    const cpp = Math.max(0, c.dPumpP);
    const ctt = Math.max(0, -c.dTurbineT);
    let cpt = (c.dPumpT - c.dTurbineP) / 2;
    const bound = Math.sqrt(cpp * ctt);
    if (cpt > bound) cpt = bound;
    else if (cpt < -bound) cpt = -bound;
    const po = p * n;
    const to = t * n;
    for (let r = 0; r < n; r++) {
      const pr = P[po + r]!;
      const tr = P[to + r]!;
      if (pr === 0 && tr === 0) continue;
      f[r]! += -c.pump * pr + c.turbine * tr;
      const a = h * (cpp * pr + cpt * tr);
      const b = h * (cpt * pr + ctt * tr);
      for (let k = 0; k < n; k++) A[r * n + k]! += a * P[po + k]! + b * P[to + k]!;
    }
  }

  /** f += t·rowᵀ, A += c·rowᵀ·row for one row of `m`. */
  private addRank1(m: Float64Array, row: number, t: number, c: number): void {
    const { A, f } = this;
    const n = this.core.n;
    const o = row * n;
    for (let r = 0; r < n; r++) {
      const br = m[o + r]!;
      if (br === 0) continue;
      f[r]! += t * br;
      if (c !== 0) for (let k = 0; k < n; k++) A[r * n + k]! += c * br * m[o + k]!;
    }
  }

  /** Solves the KKT system by its Schur complement: A·a = f + Gᵀμ, G·a = rhs. */
  private solve(): void {
    const { A, f, z, G, Y, S, rhs, mu, acc } = this;
    const n = this.core.n;
    const m = this.rows;
    if (!cholesky(A, n)) throw new Error('drivetrain: M + h·C lost positive definiteness');
    z.set(f);
    cholSolve(A, n, z, 0);
    for (let j = 0; j < m; j++) {
      for (let k = 0; k < n; k++) Y[j * n + k] = G[j * n + k]!;
      cholSolve(A, n, Y, j * n);
    }
    schur(G, Y, S, m, n);
    for (let j = 0; j < m; j++) {
      let s = rhs[j]!;
      for (let k = 0; k < n; k++) s -= G[j * n + k]! * z[k]!;
      mu[j] = s;
    }
    solveSchur(S, m, mu);
    for (let k = 0; k < n; k++) {
      let s = z[k]!;
      for (let j = 0; j < m; j++) s += Y[j * n + k]! * mu[j]!;
      acc[k] = s;
    }
  }

  /**
   * Projects the speeds onto the new locks, keeping the old locks' slip and the held members' speeds as they are:
   * the smallest change in the mass metric. Its kinetic energy ½·δφ̇ᵀMδφ̇ is what the impact turned into heat
   * (Carnot); the newly locked elements share it by their own ½·J_slip·Δω². An old lock's rounding drift is left to
   * its own row in the acceleration (rhs −Δω/h); correcting it here as well would overshoot it to −Δω.
   * @source gearboxes/dog-clutch
   */
  private project(): void {
    const { core, G, Yp, Sp, impulse, impact, dv, cls } = this;
    const { n, massInverse, mass } = core;
    const E = core.elements;
    const ne = E.ids.length;
    const m = this.rows;
    // A variator's row in G holds its ratio at the end of the step (assemble); the speeds now are the start's.
    for (let j = 0; j < m; j++) {
      const e = this.rowElement[j]!;
      if (e >= 0 && E.kind[e] === VARIATOR) for (let k = 0; k < n; k++) G[j * n + k] = this.elRows[e * n + k]!;
    }
    // Yp = M⁻¹Gᵀ, Sp = G·M⁻¹·Gᵀ, impulse = Sp⁻¹(−G·φ̇) for the new locks and 0 for old locks and held members.
    for (let j = 0; j < m; j++) {
      for (let r = 0; r < n; r++) {
        let s = 0;
        for (let k = 0; k < n; k++) s += massInverse[r * n + k]! * G[j * n + k]!;
        Yp[j * n + r] = s;
      }
    }
    schur(G, Yp, Sp, m, n);
    for (let e = 0; e < ne; e++) impact[e] = 0;
    let share = 0;
    for (let j = 0; j < m; j++) {
      const e = this.rowElement[j]!;
      let s = 0;
      if (e >= 0 && this.state[e] !== LOCKED) {
        for (let k = 0; k < n; k++) s -= G[j * n + k]! * this.phiDot[k]!;
        impact[e] = (this.slipInertia[e]! * s * s) / 2;
        share += impact[e];
      }
      impulse[j] = s;
    }
    solveSchur(Sp, m, impulse);
    for (let k = 0; k < n; k++) {
      let s = 0;
      for (let j = 0; j < m; j++) s += Yp[j * n + k]! * impulse[j]!;
      dv[k] = s;
    }
    let loss = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) loss += dv[r]! * mass[r * n + c]! * dv[c]!;
    loss /= 2;
    for (let k = 0; k < n; k++) this.phiDot[k]! += dv[k]!;
    for (let e = 0; e < ne; e++) {
      if (cls[e] !== LOCKED || this.state[e] === LOCKED) continue;
      const part = share > 0 ? (loss * impact[e]!) / share : 0;
      this.heat[e]! += part;
      if (E.kind[e] === DOG && Math.sqrt((2 * impact[e]!) / this.slipInertia[e]!) > KNOCK_SLIP) this.events.push({ kind: 'knock', element: e, energyJ: part });
    }
  }
}

/** In-place Cholesky of an n × n symmetric positive definite matrix (lower triangle). False when it is not one. */
function cholesky(a: Float64Array, n: number): boolean {
  for (let j = 0; j < n; j++) {
    let d = a[j * n + j]!;
    for (let k = 0; k < j; k++) d -= a[j * n + k]! * a[j * n + k]!;
    if (!(d > 0)) return false;
    const root = Math.sqrt(d);
    a[j * n + j] = root;
    for (let i = j + 1; i < n; i++) {
      let s = a[i * n + j]!;
      for (let k = 0; k < j; k++) s -= a[i * n + k]! * a[j * n + k]!;
      a[i * n + j] = s / root;
    }
  }
  return true;
}

/** Solves L·Lᵀ·x = b in place, b at `offset` in `x`. */
function cholSolve(l: Float64Array, n: number, x: Float64Array, offset: number): void {
  for (let i = 0; i < n; i++) {
    let s = x[offset + i]!;
    for (let k = 0; k < i; k++) s -= l[i * n + k]! * x[offset + k]!;
    x[offset + i] = s / l[i * n + i]!;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[offset + i]!;
    for (let k = i + 1; k < n; k++) s -= l[k * n + i]! * x[offset + k]!;
    x[offset + i] = s / l[i * n + i]!;
  }
}

/** S = G·Yᵀ (m × m), with Y holding A⁻¹Gᵀ row by row, regularised on the diagonal. @source gearboxes/numerics */
function schur(G: Float64Array, Y: Float64Array, S: Float64Array, m: number, n: number): void {
  let top = 0;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += G[i * n + k]! * Y[j * n + k]!;
      S[i * m + j] = s;
      S[j * m + i] = s;
    }
    top = Math.max(top, S[i * m + i]!);
  }
  const eps = REGULARISE * Math.max(top, 1e-300);
  for (let i = 0; i < m; i++) S[i * m + i]! += eps;
}

/** Solves S·x = b in place (S symmetric positive definite after regularisation, factorised in place). */
function solveSchur(S: Float64Array, m: number, x: Float64Array): void {
  if (m === 0) return;
  if (!cholesky(S, m)) {
    // A jammed set of locks can leave S indefinite by rounding: drop the constraint torques for this one step
    // rather than throw on the audio thread. The locks drift by h·Δω̇ and their rows (rhs −Δω/h) pull them back on
    // the next step.
    for (let i = 0; i < m; i++) x[i] = 0;
    return;
  }
  cholSolve(S, m, x, 0);
}
