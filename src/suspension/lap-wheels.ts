// The lap scene's wheels (stage P10): the friction circle under each wheel and the force in it, and the moments of a lap
// that move the most weight. lap.ts says what each axle must make (axleUsage); here that axle force is shared between
// its two wheels, the way each lap level thinks the tyres work:
//   - the lap with weight transfer (L2) asks both wheels of an axle for the same share of their own peak (its grip
//     model sums the two peaks, so the axle is at its limit only when both wheels are): F_i = F_axle·D_i/ΣD;
//   - the point lap (L1, the oil page's) believes every tyre gives μ·F_z, so it asks each wheel for a force in
//     proportion to its load: F_i = F_axle·F_z,i/ΣF_z. A tyre's peak grows slower than its load (PDY2), so the loaded
//     outer wheel is asked for more than it has; that is the red friction circle of the scene.
// A circle's size is the wheel's peak D_y across and D_x along the road at its load (MF, the tyre fitted to the car):
// at rest every circle of every car is the fitted tyre's peak times its wheel's load, within the tyre's convexity (the
// tyre is fitted to the mean wheel load m·g/4, and front and rear carry other loads), and only the transfer moves
// them. That peak is a little above the lap's μ: the whole car holds μ on a skidpad (lap.ts, lapFitted).
// No DOM, no three.js, no text (src/suspension/ rules).

import { G, type MetresPerS, type MetresPerS2 } from '../shared/units.ts';
import type { LapTrace } from '../vehicle/lap.ts';
import { longitudinalPeakN, lateralPeakN } from '../vehicle/tyre.ts';
import { axleUsage, newAxleUsage, type GripChassis } from './lap.ts';

/** How a lap level shares an axle's force between its wheels (see the header). */
export type WheelSplit = 'grip' | 'load';

/**
 * Usage above which a friction circle shows overfull. The L2 lap keeps its limiting axle within 1 % of its ellipse (the
 * bisections of simulateLap; tests/suspension-lap.test.ts), so only a lap that asks for more than the tyres have
 * crosses it.
 * @source suspension/lap-transfer
 */
export const OVERFULL = 1.01;

/** The four wheels at one state of a lap, FL FR RL RR. Forces in N: x forward, y left. */
export interface WheelGrip {
  fz: Float64Array;
  /** Peak force along the road and across it at the wheel's load: the friction circle's two half-axes. */
  dx: Float64Array;
  dy: Float64Array;
  /** The force the lap asks of the wheel. */
  fx: Float64Array;
  fy: Float64Array;
  /** √((F_x/D_x)² + (F_y/D_y)²): 1 on the friction circle, above it more than the tyre has. */
  usage: Float64Array;
  /** The largest usage and its wheel. */
  worst: number;
  worstWheel: number;
}

export const newWheelGrip = (): WheelGrip => ({
  fz: new Float64Array(4),
  dx: new Float64Array(4),
  dy: new Float64Array(4),
  fx: new Float64Array(4),
  fy: new Float64Array(4),
  usage: new Float64Array(4),
  worst: 0,
  worstWheel: 0,
});

const axle = newAxleUsage();

/**
 * The four wheels at speed `v`, accelerations `ax`, `ay` and normal acceleration `n` (m/s², as axleUsage), the axle
 * forces shared by `split`. Allocates nothing.
 */
export function wheelGrip(gc: GripChassis, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, n: MetresPerS2, split: WheelSplit, out: WheelGrip): WheelGrip {
  const u = axleUsage(gc, v, ax, ay, n, axle);
  out.worst = 0;
  out.worstWheel = 0;
  for (let i = 0; i < 4; i++) {
    const p = gc.tyres[i < 2 ? 0 : 1].set;
    out.fz[i] = u.fz[i]!;
    out.dx[i] = longitudinalPeakN(p, u.fz[i]!);
    out.dy[i] = lateralPeakN(p, u.fz[i]!);
  }
  // What each axle's force is shared by: the wheels' peaks (L2) or their loads (the point lap).
  const byX = split === 'grip' ? out.dx : out.fz;
  const byY = split === 'grip' ? out.dy : out.fz;
  for (let k = 0; k < 2; k++) {
    const sx = byX[2 * k]! + byX[2 * k + 1]!;
    const sy = byY[2 * k]! + byY[2 * k + 1]!;
    for (let i = 2 * k; i < 2 * k + 2; i++) {
      out.fx[i] = sx > 0 ? (u.fx[k]! * byX[i]!) / sx : 0;
      out.fy[i] = sy > 0 ? (u.fy[k]! * byY[i]!) / sy : 0;
      const dx = out.dx[i]!;
      const dy = out.dy[i]!;
      // A wheel off the ground has no circle: asked for nothing it uses nothing, asked for anything it is overfull.
      const ux = dx > 0 ? out.fx[i]! / dx : out.fx[i] === 0 ? 0 : Infinity;
      const uy = dy > 0 ? out.fy[i]! / dy : out.fy[i] === 0 ? 0 : Infinity;
      out.usage[i] = Math.hypot(ux, uy);
      if (out.usage[i]! > out.worst) {
        out.worst = out.usage[i]!;
        out.worstWheel = i;
      }
    }
  }
  return out;
}

/** The wheels at sample i of a trace: its own accelerations, the normal one g plus the road's. */
export const wheelGripAt = (gc: GripChassis, trace: LapTrace, i: number, split: WheelSplit, out: WheelGrip): WheelGrip =>
  wheelGrip(gc, trace.v[i]! as MetresPerS, trace.ax[i]! as MetresPerS2, trace.ay[i]! as MetresPerS2, (G + trace.av[i]!) as MetresPerS2, split, out);

/** The worst wheel's usage at every sample of a trace, and which wheel it is. */
export function traceWheelUsage(gc: GripChassis, trace: LapTrace, split: WheelSplit): { worst: Float32Array; wheel: Uint8Array } {
  const n = trace.t.length;
  const worst = new Float32Array(n);
  const wheel = new Uint8Array(n);
  const w = newWheelGrip();
  for (let i = 0; i < n; i++) {
    wheelGripAt(gc, trace, i, split, w);
    worst[i] = w.worst;
    wheel[i] = w.worstWheel;
  }
  return { worst, wheel };
}

/** What a moment of the lap does to the car, by its accelerations. */
export type MomentKind = 'brake' | 'accel' | 'turn' | 'brake-turn' | 'accel-turn' | 'crest';

/** One of the moments of a lap that move the most weight. */
export interface LapMoment {
  /** Distance from the start, m, and the trace's time there, s. */
  s: number;
  time: number;
  /** Index into track.sectors, or -1. */
  sector: number;
  kind: MomentKind;
  /** The wheel that gained the most load there (over a crest the one that lost the most), its load and its static load, N. */
  wheel: number;
  fz: number;
  staticFz: number;
  /** The largest change of any wheel's load from static there, N: what the moments are ranked by. */
  moved: number;
  /** Lateral and longitudinal acceleration there, m/s². */
  ax: number;
  ay: number;
}

/** Vertical acceleration below which a moment is the crest's, whatever else the car does, m/s².
 *  @source suspension/lap-transfer */
const CREST_AV = -1.5;

export const momentKind = (ax: number, ay: number, av = 0): MomentKind => {
  if (av < CREST_AV) return 'crest';
  const lat = Math.abs(ay);
  const lon = Math.abs(ax);
  if (lat > 2 * lon) return 'turn';
  if (lon > 2 * lat) return ax < 0 ? 'brake' : 'accel';
  return ax < 0 ? 'brake-turn' : 'accel-turn';
};

/**
 * The `count` moments of a trace where one wheel's load moves furthest from its static load, each in a sector of its
 * own (a stretch between named corners counts as one) and at least `gapM` apart along the track (the lap wraps), the
 * largest first.
 * @source suspension/lap-transfer
 */
export function transferMoments(gc: GripChassis, trace: LapTrace, count = 3, gapM = 150): LapMoment[] {
  const n = trace.t.length;
  const ds = trace.track.ds;
  const rest = new Float64Array(4);
  const fz = new Float64Array(4);
  const w = newWheelGrip();
  wheelGrip(gc, 0 as MetresPerS, 0 as MetresPerS2, 0 as MetresPerS2, G, 'grip', w);
  rest.set(w.fz);
  const moved = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    wheelGripAt(gc, trace, i, 'grip', w);
    fz.set(w.fz);
    let best = 0;
    for (let k = 0; k < 4; k++) best = Math.max(best, Math.abs(fz[k]! - rest[k]!));
    moved[i] = best;
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => moved[b]! - moved[a]!);
  const picked: number[] = [];
  const length = n * ds;
  for (const i of order) {
    if (picked.length >= count) break;
    const sector = trace.track.sector[i]!;
    const far = picked.every((j) => {
      const d = Math.abs(i - j) * ds;
      return Math.min(d, length - d) >= gapM && trace.track.sector[j] !== sector;
    });
    if (far) picked.push(i);
  }
  return picked.map((i) => {
    wheelGripAt(gc, trace, i, 'grip', w);
    // The wheel that gained the most, whose circle grows; over a crest, where every wheel loses, the one that lost most.
    let k = 0;
    for (let j = 1; j < 4; j++) if (w.fz[j]! - rest[j]! > w.fz[k]! - rest[k]!) k = j;
    if (w.fz[k]! <= rest[k]!) for (let j = 0; j < 4; j++) if (Math.abs(w.fz[j]! - rest[j]!) > Math.abs(w.fz[k]! - rest[k]!)) k = j;
    return {
      s: i * ds,
      time: trace.t[i]!,
      sector: trace.track.sector[i]!,
      kind: momentKind(trace.ax[i]!, trace.ay[i]!, trace.av[i]),
      wheel: k,
      fz: w.fz[k]!,
      staticFz: rest[k]!,
      moved: moved[i]!,
      ax: trace.ax[i]!,
      ay: trace.ay[i]!,
    };
  });
}
