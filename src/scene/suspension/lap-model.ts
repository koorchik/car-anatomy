// The lap scene's model (suspensions plan, the lap scene; stage P10): a car of the oil page on the test circuit, seen
// from behind and above. Under each wheel lies its friction circle, half-axes the wheel's peak force across and along
// the road at its load (lap-wheels.ts), and in it an arrow of the force the lap asks of the wheel; a circle the lap
// overfills turns red. The body leans and pitches with the lagged accelerations; its angles are illustrative (the cars
// have no roll model here: ROLL_PER_G). The road runs under the car, which stands still at the origin.
//
// The body is a schematic glass shape from the record's wheelbase and tracks with typical overhangs and height (only
// the cars of the overview carry their dimensions), so the car's footprint, which sets the circles' places, is its own.
//
// Frames: the origin on the road under the centre of mass, scene = (y, z, x)·10 (car frame: x forward, y left, z up).
// The track's plane (x east, y north) maps the same way, so a turn to the left in the data turns left on the screen.

import * as THREE from 'three';
import { glassMaterial } from '../materials.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { SUSPENSION_FORCE } from '../palette.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, overlayMaterial } from '../arrows.ts';
import { OVERFULL, type WheelGrip } from '../../suspension/lap-wheels.ts';
import type { Track } from '../../vehicle/track.ts';

/** Body lean and pitch per g of lagged acceleration, rad: 3°/g, the sports-car figure of docs/suspension-research/metrics_scenarios.md ([S], illustrative). */
export const ROLL_PER_G = (3 * Math.PI) / 180;
/** The circle of a wheel carrying a quarter of the car at μ = 1 has this radius, m; forces draw at the same scale. */
export const CIRCLE_UNIT_M = 0.45;
/** Usage from which a circle shows the axle at its limit. */
export const AT_LIMIT = 0.97;
/** Typical overhangs, roof height and body width over the track (estimates): the body is schematic. */
const OVERHANG_M = { front: 0.95, rear: 1.0 };
const ROOF_M = 1.3;
const BODY_OVER_TRACK_M = 0.24;
/** Road width and how much of it is drawn behind and ahead of the car, m. */
const ROAD_M = 12;
const BEHIND_M = 60;
const AHEAD_M = 240;
const DASH_EVERY_M = 6;

const COLOR = { calm: '#ece6d6', limit: '#ffffff', over: '#ff3b30', force: SUSPENSION_FORCE.tyre } as const;
/** The circle colours parsed once: Color.set of a string parses it, which a frame should not. */
const CIRCLE = { calm: new THREE.Color(COLOR.calm), limit: new THREE.Color(COLOR.limit), over: new THREE.Color(COLOR.over) } as const;

export interface LapModelOptions {
  massKg: number;
  frontShare: number;
  wheelbaseM: number;
  tracks: readonly [number, number];
  /** Rolling radii, front and rear, m. */
  tyreRadii: readonly [number, number];
  track: Track;
}

/** What the model draws in a frame. */
export interface LapFrame {
  /** Track sample just before the car and the car's place and heading on the track plane, m and rad. */
  index: number;
  x: number;
  y: number;
  heading: number;
  /** Distance driven, m: turns the wheels. */
  s: number;
  /** Lagged accelerations for the body, m/s²: forward and left. */
  axF: number;
  ayF: number;
  /** Front wheels' steer, rad, left positive. */
  steer: number;
  wheels: WheelGrip;
  /** Hold the overfull colour back (the lap with weight transfer is within its circles by construction). */
  calm?: boolean;
}

export const newLapFrame = (wheels: WheelGrip): LapFrame => ({ index: 0, x: 0, y: 0, heading: 0, s: 0, axF: 0, ayF: 0, steer: 0, wheels });

interface Corner {
  holder: THREE.Group;
  spinner: THREE.Group;
  circle: THREE.Group;
  fill: THREE.MeshBasicMaterial;
  line: THREE.LineBasicMaterial;
  /** Contact point in scene units. */
  x: number;
  z: number;
  radiusM: number;
}

/** A schematic side profile in the front-axle frame (x forward, z up), m. */
function profile(wheelbase: number): THREE.Shape {
  const xF = OVERHANG_M.front;
  const xR = -(wheelbase + OVERHANG_M.rear);
  const pts: Array<[number, number]> = [
    [xF, 0.32],
    [xF + 0.04, 0.52],
    [xF - 0.1, 0.68],
    [-0.55, 0.9],
    [-1.05, ROOF_M],
    [-wheelbase + 0.25, ROOF_M - 0.02],
    [xR + 0.35, 0.98],
    [xR, 0.86],
    [xR - 0.02, 0.4],
    [xR + 0.08, 0.3],
  ];
  const s = new THREE.Shape();
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, z] of pts.slice(1)) s.lineTo(x, z);
  s.closePath();
  return s;
}

export class LapModel implements SceneModel<LapFrame> {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly road = new THREE.Group();
  private readonly roadInner = new THREE.Group();
  private readonly corners: Corner[] = [];
  private readonly arrows: Arrows;
  private readonly forceScale: number;
  private readonly bodyMaterial = Object.assign(glassMaterial('#bcd9e4', 0.05, 0.42), { side: THREE.DoubleSide });
  private readonly bodyLines = new THREE.LineBasicMaterial({ color: '#d4ebf2', transparent: true, opacity: 0.32, depthWrite: false });
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly roadMeshes: { surface: THREE.Mesh; edges: THREE.LineSegments; dashes: THREE.LineSegments };
  private readonly n: number;
  private readonly ds: number;

  constructor(o: LapModelOptions) {
    const L = o.wheelbaseM;
    const a = L * (1 - o.frontShare);
    // Newtons to scene units: a quarter of the car's weight at μ = 1 is CIRCLE_UNIT_M.
    this.forceScale = (CIRCLE_UNIT_M * 10) / ((o.massKg * 9.80665) / 4);

    // ---- Body: the profile extruded across, centred, in the CG frame ----
    const width = Math.max(o.tracks[0], o.tracks[1]) + BODY_OVER_TRACK_M;
    const geo = new THREE.ExtrudeGeometry(profile(L), { depth: width - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3, curveSegments: 4 });
    // Shape (x, z) and depth along +Z become car (x, z) and y; then into the scene's (y, z, x) and to the CG.
    geo.translate(0, 0, -(width - 0.16) / 2);
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, 10, 0, 0, 10, 0, 0, 10, 0, 0, 0, 0, 0, 0, 1));
    // The profile's origin is the front axle, which stands a = L·(1 − frontShare) ahead of the centre of mass.
    geo.translate(0, 0, a * 10);
    const shell = new THREE.Mesh(geo, this.bodyMaterial);
    shell.renderOrder = 2;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), this.bodyLines);
    edges.renderOrder = 3;
    edges.raycast = () => {};
    this.body.add(shell, edges);
    this.disposables.push(geo, edges.geometry, this.bodyMaterial, this.bodyLines);

    // ---- Wheels and their friction circles ----
    const tyreMat = new THREE.MeshStandardMaterial({ color: '#1f2427', roughness: 0.92, metalness: 0 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#a7b1b5', roughness: 0.4, metalness: 0.7 });
    this.disposables.push(tyreMat, rimMat);
    const circleGeo = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
    const ringPts: number[] = [];
    for (let k = 0; k < 96; k++) {
      const t = (k / 96) * Math.PI * 2;
      ringPts.push(Math.cos(t), 0, Math.sin(t));
    }
    const ringGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
    this.disposables.push(circleGeo, ringGeo);
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const left = i % 2 === 0;
      const r = o.tyreRadii[front ? 0 : 1];
      const t = o.tracks[front ? 0 : 1];
      const xCg = front ? a : a - L;
      const x = (left ? 1 : -1) * (t / 2) * 10;
      const z = xCg * 10;
      const holder = new THREE.Group();
      holder.position.set(x, r * 10, z);
      const spinner = new THREE.Group();
      const tyreGeo = new THREE.CylinderGeometry(r * 10, r * 10, 2.5, 32).rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(r * 6.2, r * 6.2, 2.56, 24).rotateZ(Math.PI / 2);
      const spokeGeo = new THREE.BoxGeometry(2.6, r * 11.5, 0.9);
      this.disposables.push(tyreGeo, rimGeo, spokeGeo);
      spinner.add(new THREE.Mesh(tyreGeo, tyreMat), new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(spokeGeo, rimMat));
      holder.add(spinner);
      this.group.add(holder);
      const fill = new THREE.MeshBasicMaterial({ color: COLOR.calm, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false });
      const line = new THREE.LineBasicMaterial({ color: COLOR.calm, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
      this.disposables.push(fill, line);
      const circle = new THREE.Group();
      circle.position.set(x, 0.06, z);
      const disc = inert(new THREE.Mesh(circleGeo, fill), 4);
      const ring = new THREE.LineLoop(ringGeo, line);
      ring.renderOrder = 5;
      ring.raycast = () => {};
      ring.frustumCulled = false;
      circle.add(disc, ring);
      circle.userData.noFit = true;
      this.group.add(circle);
      this.corners.push({ holder, spinner, circle, fill, line, x, z, radiusM: r });
    }
    const arrowMat = overlayMaterial('#ffffff');
    const shaft = arrowShaftGeometry();
    const head = arrowHeadGeometry();
    this.disposables.push(arrowMat, shaft, head);
    this.arrows = new Arrows(shaft, head, arrowMat, [COLOR.force, COLOR.force, COLOR.force, COLOR.force], [0.22, 0.22, 0.22, 0.22]);
    this.group.add(this.arrows.shafts, this.arrows.heads);
    this.group.add(this.body);

    // ---- Road: the track as a ribbon in its own plane, under the car ----
    this.n = o.track.n;
    this.ds = o.track.ds;
    this.roadMeshes = this.buildRoad(o.track);
    this.roadInner.add(this.roadMeshes.surface, this.roadMeshes.edges, this.roadMeshes.dashes);
    this.road.add(this.roadInner);
    this.road.userData.noFit = true;
    this.group.add(this.road);
  }

  /** The ribbon, its edge lines and its centre dashes, laid out sample by sample with the lap's start repeated past its end. */
  private buildRoad(track: Track): { surface: THREE.Mesh; edges: THREE.LineSegments; dashes: THREE.LineSegments } {
    const n = track.n;
    const ds = track.ds;
    const extra = Math.ceil((BEHIND_M + AHEAD_M) / ds) + 2;
    const m = n + extra;
    const pos = new Float32Array(m * 2 * 3);
    const edge = new Float32Array(m * 4 * 3);
    const dash = new Float32Array(m * 2 * 3);
    const w = ROAD_M / 2;
    const at = (i: number, side: number, out: Float32Array, o: number): void => {
      const k = i % n;
      const h = track.heading[k]!;
      const x = track.x[k]! - Math.sin(h) * side;
      const y = track.y[k]! + Math.cos(h) * side;
      out[o] = y * 10;
      out[o + 1] = 0;
      out[o + 2] = x * 10;
    };
    const index: number[] = [];
    for (let i = 0; i < m; i++) {
      at(i, w, pos, i * 6);
      at(i, -w, pos, i * 6 + 3);
      // Wound to face up: left, right, next left; right, next right, next left.
      if (i + 1 < m) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
      at(i, w - 0.3, edge, i * 12);
      at(i + 1, w - 0.3, edge, i * 12 + 3);
      at(i, -w + 0.3, edge, i * 12 + 6);
      at(i + 1, -w + 0.3, edge, i * 12 + 9);
      at(i, 0, dash, i * 6);
      // Half of every DASH_EVERY_M is painted; the other half is a segment of no length.
      at((i * ds) % DASH_EVERY_M < DASH_EVERY_M / 2 ? i + 1 : i, 0, dash, i * 6 + 3);
    }
    const surfaceGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    surfaceGeo.setIndex(index);
    surfaceGeo.computeVertexNormals();
    const surfaceMat = new THREE.MeshStandardMaterial({ color: '#39424a', roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
    surface.raycast = () => {};
    surface.frustumCulled = false;
    const lineMat = new THREE.LineBasicMaterial({ color: '#e8e4d8', transparent: true, opacity: 0.85 });
    const edgeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(edge, 3));
    const dashGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dash, 3));
    const edges = new THREE.LineSegments(edgeGeo, lineMat);
    const dashes = new THREE.LineSegments(dashGeo, lineMat);
    for (const l of [edges, dashes]) {
      l.raycast = () => {};
      l.frustumCulled = false;
      l.position.y = 0.02;
    }
    this.disposables.push(surfaceGeo, surfaceMat, lineMat, edgeGeo, dashGeo);
    return { surface, edges, dashes };
  }

  update(f: LapFrame): void {
    // The road: the car's place to the origin, its heading along +Z.
    this.roadInner.position.set(-f.y * 10, 0, -f.x * 10);
    this.road.rotation.y = -f.heading;
    const ds = this.ds;
    let first = Math.round(f.index - BEHIND_M / ds);
    if (first < 0) first += this.n;
    const count = Math.round((BEHIND_M + AHEAD_M) / ds);
    this.roadMeshes.surface.geometry.setDrawRange(first * 6, count * 6);
    this.roadMeshes.edges.geometry.setDrawRange(first * 4, count * 4);
    this.roadMeshes.dashes.geometry.setDrawRange(first * 2, count * 2);
    // The body leans out of the turn and dips its nose braking.
    this.body.rotation.set(-(f.axF / 9.80665) * ROLL_PER_G, 0, (f.ayF / 9.80665) * ROLL_PER_G, 'ZXY');
    const w = f.wheels;
    const k = this.forceScale;
    for (let i = 0; i < 4; i++) {
      const c = this.corners[i]!;
      c.holder.rotation.y = i < 2 ? f.steer : 0;
      c.spinner.rotation.x = f.s / c.radiusM;
      c.circle.scale.set(Math.max(1e-3, w.dy[i]! * k), 1, Math.max(1e-3, w.dx[i]! * k));
      const u = w.usage[i]!;
      const state = !f.calm && u > OVERFULL ? 'over' : u >= AT_LIMIT ? 'limit' : 'calm';
      c.fill.color.copy(CIRCLE[state]);
      c.line.color.copy(CIRCLE[state]);
      c.fill.opacity = state === 'over' ? 0.3 : state === 'limit' ? 0.2 : 0.1;
      this.arrows.set(i, c.x, 0.25, c.z, w.fy[i]! * k, 0, w.fx[i]! * k);
    }
    this.arrows.commit();
  }

  setView(view: ViewMode): void {
    this.body.visible = view !== 'mechanism';
    this.bodyMaterial.opacity = view === 'xray' ? 0.6 : 1;
    this.bodyLines.opacity = view === 'xray' ? 0.55 : 0.32;
  }

  setExplode(): void {}

  setFailure(): void {}

  dispose(): void {
    this.arrows.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
