// The dots of the charge: where each stands at a crank angle. A dot is a fixed share of gas, so their number is computed:
// a dot goes through a valve when the record's flow has carried its share through, and at every moment the cylinder holds
// as many dots as it holds gas. Drawn, not computed, is the way each takes: along the port, round the valve's head and
// then once round the chamber for each turn of the crank, squeezed with the gas by the piston.
//
// All of it is a function of the angle: the dots stand where they stand when the crank is turned back. Pure: no Three.js,
// nothing random, nothing made in a frame. Frame of the deck, scene units (valve-places.ts).

import type { Chamber } from '../../combustion/chamber.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import { smooth, UNITS } from './scale.ts';
import { bezier, HEAD, portOf, type Port, type ValvePlace } from './valve-places.ts';

/** Dots for the air the piston's stroke would hold outside, and the most whatever the boost. */
export const DOTS_PER_FILL = 280;
export const MOST_DOTS = 700;
/** kg/m³ of the air outside, for that measure. */
const OUTSIDE_AIR = 1.2;
/** Crank degrees a dot is seen in the port before its valve and after it, and takes to join the round. */
const PORT_DEG = 22;
const JOIN_DEG = 48;
/** Kept off the walls, scene units. */
const CLEAR = 0.012;

const TURN = 2 * Math.PI;
/** Numbers spread evenly over 0 to 1 whatever their count: multiples of an irrational share. */
const spread = (i: number, share: number): number => (i * share + 0.5) % 1;

/** What a dot shows besides its place: how hot it is (0 the fresh gas's colour, 1 the burnt one's) and how solid. */
export interface DotPlace {
  x: number;
  y: number;
  z: number;
  burnt: number;
  alpha: number;
}
export const newDotPlace = (): DotPlace => ({ x: 0, y: 0, z: 0, burnt: 0, alpha: 0 });

/** What the chamber looks like at a moment, scene units. */
export interface DotScene {
  angle: number;
  crownY: number;
  intakeLift: number;
  exhaustLift: number;
  /** Of the flame round the plug; 0 without one. */
  flameRadius: number;
  /** Whether this cycle's charge has been lit: true until its burnt gas has left. */
  lit: boolean;
}

interface Gate {
  place: ValvePlace;
  port: Port;
  /** Its port is cut open for the viewer; the others' dots are first seen at the seat. */
  open: boolean;
}

export class ChargeDots {
  /**
   * Dots of the cycle on show: the first `through` of them leave burnt and come fresh, the next is the residual gas that
   * stays, and the last `returning` come in and are pushed out again before the intake valve closes.
   */
  count = 0;
  through = 0;
  returning = 0;
  /** Crank angle each comes in at, and goes out at, 0 to 720 from firing TDC. */
  readonly enters = new Float32Array(MOST_DOTS);
  readonly leaves = new Float32Array(MOST_DOTS);
  /** What a dot stands for, kg. */
  share = 0;
  private readonly chamber: Chamber;
  private readonly gates: { intake: Gate[]; exhaust: Gate[] };
  private readonly calm: boolean;

  constructor(chamber: Chamber, valves: readonly ValvePlace[], calm = false) {
    this.chamber = chamber;
    this.calm = calm;
    const bore = 2 * chamber.radius * UNITS;
    const rearmost = Math.min(...valves.map((v) => v.z));
    const gate = (place: ValvePlace): Gate => ({ place, port: portOf(place, bore / 2 + bore * HEAD.side, bore * HEAD.height), open: place.z < rearmost + bore * 0.1 });
    this.gates = { intake: valves.filter((v) => v.intake).map(gate), exhaust: valves.filter((v) => !v.intake).map(gate) };
  }

  /** Counts the dots of a cycle and says when each goes through its valve. The record may be the last one written over. */
  setCycle(r: CycleRecord): void {
    const { samples: n, step } = r;
    const seconds = step / (6 * r.operating.speed);
    const fill = this.chamber.swept * OUTSIDE_AIR;
    const charge = r.sums.charge as number;
    // From exhaust opening on: what each valve has let through by each sample, and all of it by inlet closing.
    const first = Math.floor(r.cylinder.exhaust.opens / step);
    const last = Math.min(n - 1, Math.ceil(r.cylinder.intake.closes / step));
    let into = 0;
    let out = 0;
    let most = 0;
    for (let i = first; i <= last; i++) {
      into += r.intakeFlow[i]! * seconds;
      out += r.exhaustFlow[i]! * seconds;
      most = Math.max(most, into);
    }
    this.share = Math.max(fill / DOTS_PER_FILL, (charge + most - into) / MOST_DOTS);
    const held = Math.min(MOST_DOTS, Math.round(charge / this.share));
    this.returning = Math.min(MOST_DOTS - held, Math.round((most - into) / this.share));
    this.count = held + this.returning;
    this.through = Math.max(0, Math.min(held, Math.round((into / charge) * held)));
    this.fill(this.enters, r.intakeFlow, first, last, seconds, into, step);
    this.fill(this.leaves, r.exhaustFlow, first, last, seconds, out, step);
    // What blows back crosses its level twice, on the way in and on the way out: `leaves` is through the intake here.
    let carried = 0;
    for (let k = 0; k < this.returning; k++) this.enters[held + k] = NaN;
    for (let i = first; i <= last; i++) {
      const before = carried;
      carried += r.intakeFlow[i]! * seconds;
      for (let k = 0; k < this.returning; k++) {
        const level = into + ((k + 0.5) / this.returning) * (most - into);
        if (before > level === carried > level) continue;
        const at = (i - 1 + (level - before) / (carried - before)) * step;
        if (carried > before) {
          if (Number.isNaN(this.enters[held + k]!)) this.enters[held + k] = at;
        } else this.leaves[held + k] = at;
      }
    }
  }

  /** The dots' shares lie one on another; each is through when the flow last passes its level, so what blows back stays out. */
  private fill(angles: Float32Array, flow: Float64Array, first: number, last: number, seconds: number, total: number, step: number): void {
    const { through } = this;
    let carried = total;
    let dot = through - 1;
    for (let i = last; i >= first && dot >= 0; i--) {
      const before = carried - flow[i]! * seconds;
      while (dot >= 0) {
        const level = ((dot + 0.5) / through) * total;
        if (before > level) break;
        // Within the step the flow is even.
        const part = carried > before ? Math.min(1, Math.max(0, (level - before) / (carried - before))) : 1;
        angles[dot--] = (i - 1 + part) * step;
      }
      carried = before;
    }
    while (dot >= 0) angles[dot--] = first * step;
  }

  /** Dots in the cylinder at an angle: as many as the shares of its gas. */
  inside(angle: number): number {
    const held = this.count - this.returning;
    let n = held - this.through;
    for (let i = held; i < this.count; i++) if (angle >= this.enters[i]! && angle < this.leaves[i]!) n++;
    for (let i = 0; i < this.through; i++) if (angle < this.leaves[i]! || angle >= this.enters[i]!) n++;
    return n;
  }

  /** Where dot i stands. */
  place(i: number, s: DotScene, out: DotPlace): DotPlace {
    out.alpha = 1;
    if (i < this.through) {
      const enters = this.enters[i]!;
      const leaves = this.leaves[i]!;
      if (s.angle > enters - PORT_DEG) {
        const since = s.angle - enters;
        out.burnt = 0;
        if (since < 0) return this.inPort(i, this.gates.intake, s.intakeLift, 1 + since / PORT_DEG, s, out);
        if (since < JOIN_DEG) this.join(i, this.gates.intake, s.intakeLift, since / JOIN_DEG, s, out);
        else this.round(i, s, out);
        if (s.flameRadius > 0) out.burnt = this.reached(s, out);
        return out;
      }
      out.burnt = s.lit ? 1 : 0;
      const left = leaves - s.angle;
      if (left < -PORT_DEG) out.alpha = 0;
      else if (left < 0) return this.inPort(i, this.gates.exhaust, s.exhaustLift, 1 + left / PORT_DEG, s, out);
      else if (left < JOIN_DEG) this.join(i, this.gates.exhaust, s.exhaustLift, left / JOIN_DEG, s, out);
      else this.round(i, s, out);
      // A dot burns when the flame reaches it, and has burnt long before its valve opens.
      if (s.flameRadius > 0) out.burnt = this.reached(s, out);
      return out;
    }
    if (i >= this.count - this.returning) return this.visit(i, s, out);
    // What stays from the cycle before has burnt already.
    out.burnt = 1;
    return this.round(i, s, out);
  }

  /** A dot that the piston pushes out again through the intake, which closes after the bottom of the stroke. */
  private visit(i: number, s: DotScene, out: DotPlace): DotPlace {
    const { intake } = this.gates;
    const since = s.angle - this.enters[i]!;
    const left = this.leaves[i]! - s.angle;
    out.burnt = 0;
    if (since < -PORT_DEG || left < -PORT_DEG) {
      out.alpha = 0;
      return out;
    }
    if (since < 0) return this.inPort(i, intake, s.intakeLift, 1 + since / PORT_DEG, s, out);
    if (left < 0) return this.inPort(i, intake, s.intakeLift, 1 + left / PORT_DEG, s, out);
    // It comes no further in than it has time to.
    const k = Math.min(since, left) / JOIN_DEG;
    if (k < 1) this.join(i, intake, s.intakeLift, k, s, out);
    else this.round(i, s, out);
    return out;
  }

  private reached(s: DotScene, at: DotPlace): number {
    const { plugHeight, plugOffset } = this.chamber;
    const from = Math.sqrt(at.x * at.x + (at.y - plugHeight * UNITS) ** 2 + (at.z - plugOffset * UNITS) ** 2);
    return 1 - smooth(s.flameRadius - 0.02, s.flameRadius + 0.02, from);
  }

  /** In the chamber: round the crank's direction with the tumble, evenly spread through the space there is. */
  private round(i: number, s: DotScene, out: DotPlace): DotPlace {
    const R = this.chamber.radius * UNITS - CLEAR;
    const ridge = this.chamber.ridge * UNITS;
    const slope = this.chamber.ridge / this.chamber.radius;
    const angle = this.calm ? 0 : (s.angle * Math.PI) / 180;
    const own = i * 0.7391;
    const sway = this.calm ? 0 : 0.05;
    // A disc of the round turned into the square of the chamber's section keeps its corners filled.
    const far = Math.sqrt(spread(i, 0.754877666)) * 0.98;
    // From the intake over the top to the exhaust's side, down there and back over the piston.
    const turn = spread(i, 0.569840291) * TURN - angle;
    const a = far * Math.cos(turn) + sway * Math.sin(3 * angle + own * 5);
    const b = far * Math.sin(turn) + sway * Math.sin(4 * angle + own * 9);
    const u = Math.max(-1, Math.min(1, a * Math.sqrt(Math.max(0, 1 - (b * b) / 2)) * 1.02));
    const v = Math.max(-1, Math.min(1, b * Math.sqrt(Math.max(0, 1 - (a * a) / 2)) * 1.02));
    // Evenly over the bore's circle: more dots where the section across it is wide.
    const w = 2 * spread(i, 0.618033989) - 1;
    out.z = R * (w * 0.72 + 0.28 * w * w * w + sway * 0.6 * Math.sin(2 * angle + own * 7) * (1 - w * w));
    out.x = u * Math.sqrt(Math.max(0, R * R - out.z * out.z));
    const top = ridge - slope * Math.abs(out.x) - CLEAR;
    const low = s.crownY + CLEAR;
    out.y = low + ((v + 1) / 2) * Math.max(0, top - low);
    return out;
  }

  /** A point on the gap round the open valve's head: beta goes round the stem. */
  private atRim(v: ValvePlace, lift: number, beta: number, off: number, out: DotPlace): void {
    const along = v.radius * off * Math.cos(beta);
    const cos = Math.cos(v.lean);
    const sin = Math.sin(v.lean);
    // Halfway between the seat and the head, which has gone down along the stem.
    out.x = v.x + cos * along + sin * lift * 0.5;
    out.y = v.y + sin * along - cos * lift * 0.5;
    out.z = v.z + v.radius * off * Math.sin(beta);
  }

  /** Between the valve's gap (k = 0) and the round (k = 1), out along the head first. */
  private join(i: number, gates: Gate[], lift: number, k: number, s: DotScene, out: DotPlace): void {
    const gate = gates[i % gates.length]!.place;
    this.round(i, s, out);
    const { x, y, z } = out;
    this.atRim(gate, lift, spread(i, 0.381966) * TURN, 1 + 0.45 * Math.min(1, k * 3), out);
    const f = smooth(0, 1, k);
    out.x += (x - out.x) * f;
    out.y += (y - out.y) * f - 0.25 * gate.radius * 4 * f * (1 - f) * (1 - f);
    out.z += (z - out.z) * f;
    this.keepIn(s, out);
  }

  private keepIn(s: DotScene, p: DotPlace): void {
    const R = this.chamber.radius * UNITS - CLEAR;
    const out = Math.sqrt(p.x * p.x + p.z * p.z);
    if (out > R) {
      p.x *= R / out;
      p.z *= R / out;
    }
    const top = this.chamber.ridge * UNITS - (this.chamber.ridge / this.chamber.radius) * Math.abs(p.x) - CLEAR;
    p.y = Math.max(Math.min(p.y, top), s.crownY + CLEAR);
  }

  /** In the port: k = 0 at the head's side, 1 at the valve's gap. */
  private inPort(i: number, gates: Gate[], lift: number, k: number, s: DotScene, out: DotPlace): DotPlace {
    const gate = gates[i % gates.length]!;
    const v = gate.place;
    const beta = spread(i, 0.381966) * TURN;
    const outwards = v.x < 0 ? -1 : 1;
    // Which side of the port's section it keeps to follows from where round the head it goes.
    const across = Math.cos(beta) * outwards * 0.82;
    const behind = 0.12 + 0.7 * spread(i, 0.2360679);
    const t = 1 - Math.min(1, k / 0.8);
    const inner = (1 - across) / 2;
    const px = bezier(gate.port.outer, 0, t) * (1 - inner) + bezier(gate.port.inner, 0, t) * inner;
    const py = bezier(gate.port.outer, 1, t) * (1 - inner) + bezier(gate.port.inner, 1, t) * inner;
    this.atRim(v, lift, beta, 1, out);
    this.keepIn(s, out);
    const f = smooth(0.8, 1, k);
    const round = smooth(0.35, 1, k);
    out.x = px + (out.x - px) * f;
    out.y = py + (out.y - py) * f;
    out.z = v.z - v.radius * 0.75 * behind + (out.z - v.z + v.radius * 0.75 * behind) * round;
    out.alpha = gate.open ? smooth(0, 0.2, k) : smooth(0.72, 0.95, k);
    return out;
  }
}
