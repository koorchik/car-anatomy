// The dots of the charge: where each stands at a crank angle. A dot is a fixed share of gas, so their number is computed:
// a dot goes through a valve when the record's flow has carried its share through, and at every moment the cylinder holds
// as many dots as it holds gas. Drawn, not computed, is the way each takes: along the port, round the valve's head and
// then once round the chamber for each turn of the crank, squeezed with the gas by the piston.
//
// All of it is a function of the angle: the dots stand where they stand when the crank is turned back. Pure: no Three.js,
// nothing random, nothing made in a frame. Frame of the deck, scene units (valve-places.ts).

import type { Chamber } from '../../combustion/chamber.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import type { Bowl } from './bowl.ts';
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

/**
 * What of a dot's round never changes, worked out once for all cylinders: a frame asks each dot twice where it stands, and
 * only turns these by the crank's angle, with no sine of its own.
 */
const FIXED = 12;
const fixed = new Float64Array(MOST_DOTS * FIXED);
for (let i = 0; i < MOST_DOTS; i++) {
  const own = i * 0.7391;
  // A disc of the round turned into the square of the chamber's section keeps its corners filled.
  const far = Math.sqrt(spread(i, 0.754877666)) * 0.98;
  const start = spread(i, 0.569840291) * TURN;
  // Evenly over the bore's circle: more dots where the section across it is wide.
  const w = 2 * spread(i, 0.618033989) - 1;
  const beta = spread(i, 0.381966) * TURN;
  fixed.set([
    far * Math.cos(start), far * Math.sin(start), Math.cos(own * 5), Math.sin(own * 5), Math.cos(own * 9), Math.sin(own * 9),
    Math.cos(own * 7), Math.sin(own * 7), w * 0.72 + 0.28 * w * w * w, 1 - w * w, Math.cos(beta), Math.sin(beta),
  ], i * FIXED);
}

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

/** A diesel's own: its gas goes into the piston's bowl, and its fire has no front round a plug. */
export interface DieselDots {
  bowl: Bowl;
  /** Whether the fire holds this place now. */
  burning(x: number, y: number, z: number): boolean;
}

interface Gate {
  place: ValvePlace;
  port: Port;
  /** Its port is cut open for the viewer; the others' dots are first seen at the seat. */
  open: boolean;
}

export class ChargeDots {
  /**
   * Dots of the cycle on show: the first `through` of them leave burnt and come fresh, the next are the residual gas that
   * stays, of which the first `sucked` go out and are drawn back in through the exhaust and `blown` more go up the intake
   * port and come in again, and the last `returning` come in and are pushed out again before the intake valve closes.
   */
  count = 0;
  through = 0;
  sucked = 0;
  blown = 0;
  returning = 0;
  /** Crank angle each comes in at, and goes out at, 0 to 720 from firing TDC. */
  readonly enters = new Float32Array(MOST_DOTS);
  readonly leaves = new Float32Array(MOST_DOTS);
  /** What a dot stands for, kg. */
  share = 0;
  private readonly chamber: Chamber;
  private readonly gates: { intake: Gate[]; exhaust: Gate[] };
  private readonly calm: boolean;
  private readonly diesel: DieselDots | null;
  /** Cosine and sine of one, two, three and four times the crank's angle, and the angle they are of. */
  private readonly turns = new Float64Array(8);
  private turnedTo = NaN;

  constructor(chamber: Chamber, valves: readonly ValvePlace[], calm = false, diesel: DieselDots | null = null) {
    this.chamber = chamber;
    this.diesel = diesel;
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
    let mostIn = 0;
    let mostOut = 0;
    let mostBlown = 0;
    for (let i = first; i <= last; i++) {
      into += r.intakeFlow[i]! * seconds;
      out += r.exhaustFlow[i]! * seconds;
      mostIn = Math.max(mostIn, into);
      mostOut = Math.max(mostOut, out);
      mostBlown = Math.max(mostBlown, -into);
    }
    this.share = Math.max(fill / DOTS_PER_FILL, (charge + mostIn - into) / MOST_DOTS);
    const held = Math.min(MOST_DOTS, Math.round(charge / this.share));
    this.returning = Math.min(MOST_DOTS - held, Math.round((mostIn - into) / this.share));
    this.count = held + this.returning;
    this.through = Math.max(0, Math.min(held, Math.round((into / charge) * held)));
    this.sucked = Math.min(held - this.through, Math.round((mostOut - out) / this.share));
    this.blown = Math.min(held - this.through - this.sucked, Math.round(mostBlown / this.share));
    this.fill(this.enters, r.intakeFlow, first, last, seconds, into, step);
    this.fill(this.leaves, r.exhaustFlow, first, last, seconds, out, step);
    this.visits(this.enters, this.leaves, held, this.returning, r.intakeFlow, 1, first, last, seconds, into, mostIn, step);
    this.visits(this.leaves, this.enters, this.through, this.sucked, r.exhaustFlow, 1, first, last, seconds, out, mostOut, step);
    this.visits(this.leaves, this.enters, this.through + this.sucked, this.blown, r.intakeFlow, -1, first, last, seconds, 0, mostBlown, step);
  }

  /** What a valve lets through and takes back again crosses its level twice: `there` the first time, `back` the last. */
  private visits(
    there: Float32Array, back: Float32Array, from: number, count: number, flow: Float64Array, sign: 1 | -1,
    first: number, last: number, seconds: number, low: number, high: number, step: number,
  ): void {
    for (let k = 0; k < count; k++) {
      const level = low + ((k + 0.5) / count) * (high - low);
      let carried = 0;
      let seen = false;
      for (let i = first; i <= last; i++) {
        const before = carried;
        carried += sign * flow[i]! * seconds;
        if (before > level === carried > level) continue;
        const at = (i - 1 + (level - before) / (carried - before)) * step;
        if (carried < before) back[from + k] = at;
        else if (!seen) {
          there[from + k] = at;
          seen = true;
        }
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
    for (let i = this.through; i < this.through + this.sucked + this.blown; i++) if (angle >= this.leaves[i]! && angle < this.enters[i]!) n--;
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
        if (s.flameRadius > 0 || this.diesel) out.burnt = this.reached(s, out);
        return out;
      }
      out.burnt = s.lit ? 1 : 0;
      const left = leaves - s.angle;
      if (left < -PORT_DEG) out.alpha = 0;
      else if (left < 0) return this.inPort(i, this.gates.exhaust, s.exhaustLift, 1 + left / PORT_DEG, s, out);
      else if (left < JOIN_DEG) this.join(i, this.gates.exhaust, s.exhaustLift, left / JOIN_DEG, s, out);
      else this.round(i, s, out);
      // A dot burns when the flame reaches it, and has burnt long before its valve opens.
      if (s.flameRadius > 0 || (this.diesel && s.lit)) out.burnt = this.reached(s, out);
      return out;
    }
    if (i >= this.count - this.returning) return this.visit(i, s, out);
    // What stays from the cycle before has burnt already.
    out.burnt = 1;
    const outing = i - this.through;
    if (outing < this.sucked) return this.outing(i, this.gates.exhaust, s.exhaustLift, s, out);
    if (outing < this.sucked + this.blown) return this.outing(i, this.gates.intake, s.intakeLift, s, out);
    return this.round(i, s, out);
  }

  /** Burnt gas that goes out by a valve and comes in by it again, while both valves stand open round the piston's top. */
  private outing(i: number, gates: Gate[], lift: number, s: DotScene, out: DotPlace): DotPlace {
    const since = s.angle - this.leaves[i]!;
    const left = this.enters[i]! - s.angle;
    if (since < 0 || left <= 0) {
      const k = (since < 0 ? -since : -left) / JOIN_DEG;
      if (k < 1) this.join(i, gates, lift, k, s, out);
      else this.round(i, s, out);
      return out;
    }
    // It goes no further out than it has time to.
    const k = 1 - Math.min(since, left) / PORT_DEG;
    if (k > 0) return this.inPort(i, gates, lift, k, s, out);
    out.alpha = 0;
    return out;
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
    if (this.diesel) return this.diesel.burning(at.x, at.y, at.z) ? 1 : 0;
    const { plugHeight, plugOffset } = this.chamber;
    const from = Math.sqrt(at.x * at.x + (at.y - plugHeight * UNITS) ** 2 + (at.z - plugOffset * UNITS) ** 2);
    return 1 - smooth(s.flameRadius - 0.02, s.flameRadius + 0.02, from);
  }

  /** In the chamber: round the crank's direction with the tumble, evenly spread through the space there is. */
  private round(i: number, s: DotScene, out: DotPlace): DotPlace {
    const R = this.chamber.radius * UNITS - CLEAR;
    const ridge = this.chamber.ridge * UNITS;
    const slope = this.chamber.ridge / this.chamber.radius;
    const t = this.turned(s.angle);
    const sway = this.calm ? 0 : 0.05;
    const at = i * FIXED;
    // From the intake over the top to the exhaust's side, down there and back over the piston.
    const a = fixed[at]! * t[0]! + fixed[at + 1]! * t[1]! + sway * (t[5]! * fixed[at + 2]! + t[4]! * fixed[at + 3]!);
    const b = fixed[at + 1]! * t[0]! - fixed[at]! * t[1]! + sway * (t[7]! * fixed[at + 4]! + t[6]! * fixed[at + 5]!);
    const u = Math.max(-1, Math.min(1, a * Math.sqrt(Math.max(0, 1 - (b * b) / 2)) * 1.02));
    const v = Math.max(-1, Math.min(1, b * Math.sqrt(Math.max(0, 1 - (a * a) / 2)) * 1.02));
    out.z = R * (fixed[at + 8]! + sway * 0.6 * (t[3]! * fixed[at + 6]! + t[2]! * fixed[at + 7]!) * fixed[at + 9]!);
    out.x = u * Math.sqrt(Math.max(0, R * R - out.z * out.z));
    let low = s.crownY + CLEAR;
    if (this.diesel) {
      // Under the head there is little room over the crown and much over the bowl: the gas goes where the room is.
      const { bowl } = this.diesel;
      const r = Math.sqrt(out.x * out.x + out.z * out.z);
      const to = Math.min(R, bowl.radiusOf((r / R) ** 2, -s.crownY));
      out.x *= r > 0 ? to / r : 0;
      out.z *= r > 0 ? to / r : 0;
      low -= bowl.depthAt(to);
    }
    const top = ridge - slope * Math.abs(out.x) - CLEAR;
    out.y = low + ((v + 1) / 2) * Math.max(0, top - low);
    return out;
  }

  private turned(degrees: number): Float64Array {
    const { turns } = this;
    if (degrees === this.turnedTo) return turns;
    this.turnedTo = degrees;
    const angle = this.calm ? 0 : (degrees * Math.PI) / 180;
    for (let k = 0; k < 4; k++) {
      turns[2 * k] = Math.cos((k + 1) * angle);
      turns[2 * k + 1] = Math.sin((k + 1) * angle);
    }
    return turns;
  }

  /** A point on the gap round the open valve's head, where round the stem dot i goes by. */
  private atRim(v: ValvePlace, lift: number, i: number, off: number, out: DotPlace): void {
    const along = v.radius * off * fixed[i * FIXED + 10]!;
    const cos = Math.cos(v.lean);
    const sin = Math.sin(v.lean);
    // Halfway between the seat and the head, which has gone down along the stem.
    out.x = v.x + cos * along + sin * lift * 0.5;
    out.y = v.y + sin * along - cos * lift * 0.5;
    out.z = v.z + v.radius * off * fixed[i * FIXED + 11]!;
  }

  /** Between the valve's gap (k = 0) and the round (k = 1), out along the head first. */
  private join(i: number, gates: Gate[], lift: number, k: number, s: DotScene, out: DotPlace): void {
    const gate = gates[i % gates.length]!.place;
    this.round(i, s, out);
    const { x, y, z } = out;
    this.atRim(gate, lift, i, 1 + 0.45 * Math.min(1, k * 3), out);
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
    const outwards = v.x < 0 ? -1 : 1;
    // Which side of the port's section it keeps to follows from where round the head it goes.
    const across = fixed[i * FIXED + 10]! * outwards * 0.82;
    const behind = 0.12 + 0.7 * spread(i, 0.2360679);
    const t = 1 - Math.min(1, k / 0.8);
    const inner = (1 - across) / 2;
    const px = bezier(gate.port.outer, 0, t) * (1 - inner) + bezier(gate.port.inner, 0, t) * inner;
    const py = bezier(gate.port.outer, 1, t) * (1 - inner) + bezier(gate.port.inner, 1, t) * inner;
    this.atRim(v, lift, i, 1, out);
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
