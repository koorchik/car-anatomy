// The test circuit under the car (stage C6b; the car's lap, stage C3b): the circuit's asphalt LAP_TRACK_WIDTH_M wide
// along its centre line with white edge lines, a broken line on the centre line itself (the line the lap follows, and
// the drive's driver aims at), red-and-white kerbs on the inside of every bend, the chequered start line, and grass
// mown in squares all round it (road-look.ts). The car stays where the camera frames it, facing ahead, and the circuit
// turns and moves under it (setPose), so the camera follows the car round the lap and the shadow, the body's roll and
// pitch and the wheels' travel stay the car's own.
// One mesh, built once per circuit: the drive and the car's lap share the overview's draw budget (tests/car-detail).

import * as THREE from 'three';
import type { ViewMode } from '../model-types.ts';
import { LAP_TRACK_WIDTH_M } from '../../vehicle/track-path.ts';
import type { Track } from '../../vehicle/track.ts';
import { RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook, type RoadColours } from './road-look.ts';

/** The painted lines' width and how far inside the edge they run, m [illustration]. */
export const LINE_M = 0.15;
export const LINE_IN_M = 0.3;
/**
 * Kerbs, m [illustration: a flat kerb about a metre wide in blocks of 1.5 m is common on circuits]: width outside the
 * edge, length of a block, and how far before the bend's start and after its end they run.
 */
export const KERB = { widthM: 1.2, blockM: 1.5, leadM: 6 } as const;
/** The broken centre line: stroke, gap and width, m [illustration: short strokes, so their passing reads at speed]. */
export const CENTRE_DASH = { strokeM: 2, gapM: 4, widthM: 0.12 } as const;
/** The start line's squares: rows along the track and their side, m [illustration]. */
const START = { rows: 2, squareM: 0.7 } as const;
/** Grass beyond the circuit's farthest points, m: past what the camera sees from the car. */
const MARGIN_M = 150;
/** Plan curvature under which a sample is on a straight, 1/m (the tightest bend is 1/20, the widest 1/120). */
const STRAIGHT_KAPPA = 1e-4;

/** A place on the centre line: plan x and y, m, heading, rad. */
export interface CentrePoint {
  x: number;
  y: number;
  heading: number;
}

/** The centre line at `s` metres from the start (any s: the loop wraps), interpolated between samples. */
export function centreAt(track: Track, s: number, out: CentrePoint): CentrePoint {
  const L = track.length;
  const u = (((s % L) + L) % L) / track.ds;
  const i = Math.min(track.n - 1, Math.floor(u));
  const j = (i + 1) % track.n;
  const f = u - i;
  out.x = track.x[i]! + (track.x[j]! - track.x[i]!) * f;
  out.y = track.y[i]! + (track.y[j]! - track.y[i]!) * f;
  let dh = track.heading[j]! - track.heading[i]!;
  dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI;
  out.heading = track.heading[i]! + dh * f;
  return out;
}

/** The bends of a track as stretches of the lap, s0 < s1 (s1 may pass the lap's end), and the side they turn to. */
export function bendsOf(track: Track): Array<{ s0: number; s1: number; left: boolean }> {
  const out: Array<{ s0: number; s1: number; left: boolean }> = [];
  const { n, kappa, ds } = track;
  const side = (i: number): number => (Math.abs(kappa[i]!) < STRAIGHT_KAPPA ? 0 : Math.sign(kappa[i]!));
  // Start from a change of side, so a bend over the lap's start comes out whole.
  let start = 0;
  while (start < n && side(start) === side((start + n - 1) % n)) start++;
  if (start === n) return out;
  let k = 0;
  while (k < n) {
    const i = (start + k) % n;
    const sd = side(i);
    let m = 1;
    while (m < n - k && side((start + k + m) % n) === sd) m++;
    if (sd !== 0) out.push({ s0: (start + k) * ds, s1: (start + k + m) * ds, left: sd > 0 });
    k += m;
  }
  return out;
}

export class TrackModel {
  readonly group = new THREE.Group();
  readonly look = new RoadLook();
  readonly track: Track;
  private readonly owned: THREE.BufferGeometry[] = [];
  private readonly turned = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);
  private readonly p: CentrePoint = { x: 0, y: 0, heading: 0 };

  private readonly colours: RoadColours;

  constructor(track: Track, colours: RoadColours = ROAD_COLOURS) {
    this.track = track;
    this.colours = colours;
    const half = LAP_TRACK_WIDTH_M / 2;
    const b = new RibbonBuilder();
    this.ground(b);
    b.set('asphalt', this.colours.asphalt);
    this.strip(b, 0, track.length, half, -half);
    this.markings(b);
    this.group.add(this.look.mesh(this.own(b.build())));
    this.group.name = 'track';
  }

  /** The grass: one quad over the circuit and MARGIN_M round it. */
  private ground(b: RibbonBuilder): void {
    const { x, y } = this.track;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < x.length; i++) {
      x0 = Math.min(x0, x[i]!);
      x1 = Math.max(x1, x[i]!);
      y0 = Math.min(y0, y[i]!);
      y1 = Math.max(y1, y[i]!);
    }
    b.set('grass', this.colours.grass);
    // Travelling east along the quad's south edge: its left (a) is north.
    const a0 = b.vertex(x0 - MARGIN_M, y1 + MARGIN_M);
    const b0 = b.vertex(x0 - MARGIN_M, y0 - MARGIN_M);
    const a1 = b.vertex(x1 + MARGIN_M, y1 + MARGIN_M);
    const b1 = b.vertex(x1 + MARGIN_M, y0 - MARGIN_M);
    b.quad(a0, b0, a1, b1);
  }

  /**
   * A strip along the centre line from `s0` to `s1` (m along the lap) between `from` and `to` metres left of it
   * (negative: right; from > to), a vertex pair every sample's spacing or closer.
   */
  private strip(b: RibbonBuilder, s0: number, s1: number, from: number, to: number): void {
    const steps = Math.max(1, Math.ceil((s1 - s0) / this.track.ds - 1e-9));
    const p = this.p;
    let a = -1;
    let r = -1;
    for (let k = 0; k <= steps; k++) {
      centreAt(this.track, s0 + ((s1 - s0) * k) / steps, p);
      const nx = -Math.sin(p.heading);
      const ny = Math.cos(p.heading);
      const a1 = b.vertex(p.x + nx * from, p.y + ny * from);
      const r1 = b.vertex(p.x + nx * to, p.y + ny * to);
      if (k > 0) b.quad(a, r, a1, r1);
      a = a1;
      r = r1;
    }
  }

  /** The edge lines, the broken centre line, the kerbs and the start line's squares, coloured by vertex. */
  private markings(b: RibbonBuilder): void {
    const L = this.track.length;
    const half = LAP_TRACK_WIDTH_M / 2;
    const edge = half - LINE_IN_M;
    b.set('paint', this.colours.paint);
    this.strip(b, 0, L, edge, edge - LINE_M);
    this.strip(b, 0, L, -edge + LINE_M, -edge);
    // The broken line from behind the start line's squares round to the start again.
    const inner = edge - LINE_M;
    const across = Math.round((2 * inner) / START.squareM);
    const side = (2 * inner) / across;
    const period = CENTRE_DASH.strokeM + CENTRE_DASH.gapM;
    const w = CENTRE_DASH.widthM / 2;
    for (let s = START.rows * side + CENTRE_DASH.gapM / 2; s + CENTRE_DASH.strokeM < L; s += period) this.strip(b, s, s + CENTRE_DASH.strokeM, w, -w);
    // Kerbs outside the edge on the inside of each bend, from a little before it to a little after, whole blocks. Bends
    // to one side closer than their leads (a slalom's) share one run of kerb, so no two kerbs lie on each other.
    const runs: Array<{ s0: number; s1: number; left: boolean }> = [];
    for (const bend of bendsOf(this.track)) {
      let last: (typeof runs)[number] | undefined;
      for (const r of runs) if (r.left === bend.left) last = r;
      if (last && bend.s0 - last.s1 <= 2 * KERB.leadM) last.s1 = bend.s1;
      else runs.push({ ...bend });
    }
    for (const bend of runs) {
      const from = bend.left ? half + KERB.widthM : -half;
      const to = bend.left ? half : -half - KERB.widthM;
      const s0 = bend.s0 - KERB.leadM;
      const blocks = Math.max(1, Math.round((bend.s1 + KERB.leadM - s0) / KERB.blockM));
      for (let k = 0; k < blocks; k++) {
        b.set('paint', k % 2 === 0 ? ROAD_COLOURS.kerbRed : ROAD_COLOURS.kerbWhite);
        this.strip(b, s0 + k * KERB.blockM, s0 + (k + 1) * KERB.blockM, from, to);
      }
    }
    // The start line: chequered squares between the edge lines, the line's first row on the start.
    for (let row = 0; row < START.rows; row++) {
      for (let c = 0; c < across; c++) {
        b.set('paint', (row + c) % 2 === 0 ? this.colours.paint : ROAD_COLOURS.chequerDark);
        const left = inner - c * side;
        this.strip(b, row * side, (row + 1) * side, left, left - side);
      }
    }
  }

  /** Meshes drawn: for the budget. */
  get meshCount(): number {
    return this.group.children.length;
  }

  setView(mode: ViewMode): void {
    this.look.setView(mode);
  }

  /**
   * Turns and moves the circuit so the car at (x, y) on it heading `yaw` (plan frame, m and rad) stands at the
   * scene's (anchorX, 0, anchorZ) facing +z: the anchor is the point of the car (x, y) names, such as its centre of
   * mass, in the scene.
   */
  setPose(x: number, y: number, yaw: number, anchorX = 0, anchorZ = 0): void {
    const g = this.group;
    g.rotation.set(0, -yaw, 0);
    this.turned.set(y * ROAD_UNIT, 0, x * ROAD_UNIT).applyAxisAngle(TrackModel.UP, -yaw);
    g.position.set(anchorX - this.turned.x, 0, anchorZ - this.turned.z);
  }

  /** The car at `s` metres along the centre line, its anchor as in setPose. */
  setDistance(s: number, anchorX = 0, anchorZ = 0): void {
    const p = centreAt(this.track, s, this.p);
    this.setPose(p.x, p.y, p.heading, anchorX, anchorZ);
  }

  private own(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.owned.push(g);
    return g;
  }

  dispose(): void {
    for (const g of this.owned) g.dispose();
    this.owned.length = 0;
    this.look.dispose();
  }
}
