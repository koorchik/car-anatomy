// The car of the scene 'ESP and traction' (stage BE3): the car of 'A split road' (split-model.ts) from above, with its forces, its
// way and the outline of the other one, and over it what the unit is about. Two arrows from the nose point where it will
// look in a second: at the turn the steering asks for, and at the turn the car has. The wheel the unit brakes is lit, the
// stronger the more pressure it has, and the arc round the car is what that brake turns it with. On the road lie the cones of
// the moose test, or the bend.
//
// The page writes the overlays' frame and says the rest; nothing here is worked out. The arrows, the light and the track
// are four draw calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { SCENE_PER_M } from '../../shared/units.ts';
import type { MooseTrack } from '../../suspension/moose.ts';
import type { CarBody } from '../../vehicle/car.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { ESP_COLOUR, OVERLAY_WHITE } from '../palette.ts';
import type { RunPose } from './balance-model.ts';
import { PathTrace, type PathPoint } from './path-trace.ts';
import { SplitModel } from './split-model.ts';

/** The arrows of the turn: where the car will look after so long, s; their length and thickness, and how high they lie. */
export const TURN_AHEAD_S = 1;
const TURN_M = 2.6;
const TURN_WIDTH = 0.3;
const TURN_HEIGHT = 0.6;
/** No further than this to the side, rad: a car that spins is told by its picture. */
const TURN_MOST = 1.9;
/** The light round a wheel, m past the patch along and across it, and its rim; the pressure that lights it fully, bar. */
const LIGHT = { alongM: 0.46, acrossM: 0.24, rimM: 0.07, height: 0.5, fullBar: 80, least: 0.35 };
/** A cone, m, and the stroke along the lanes' edges. */
const CONE = { radiusM: 0.16, heightM: 0.5 };
const EDGE_M = 0.08;
/** Over the road, scene units: over the marks and the ways. */
const TRACK_Y = -0.012;
const GUIDE_M = 0.14;

/** What the unit is about at a moment. */
export interface EspPose {
  /** The turn asked for and the car's own, rad/s, to the left positive. */
  wanted: number;
  turns: number;
  /** The braked wheel, −1 for none, and its pressure, bar. */
  wheel: number;
  bar: number;
}

/** Where an arrow of a turn points, rad to the left of the nose. */
export const turnAngle = (rate: number): number => Math.max(-TURN_MOST, Math.min(TURN_MOST, rate * TURN_AHEAD_S));

/** A frame round a wheel, bright at its rim and thin inside, in one mesh. */
function lightGeometry(): THREE.BufferGeometry {
  const { alongM: a, acrossM: c, rimM } = LIGHT;
  const plate = (x0: number, x1: number, z0: number, z1: number, alpha: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.scale((x1 - x0) * SCENE_PER_M, 1, (z1 - z0) * SCENE_PER_M).translate(((x0 + x1) / 2) * SCENE_PER_M, 0, ((z0 + z1) / 2) * SCENE_PER_M);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [1, 1, 1, alpha]).flat(), 4));
    return g;
  };
  return outOfFrame(mergeGeometries([
    plate(-c, c, -a, a, 0.42),
    plate(-c - rimM, c + rimM, -a - rimM, -a, 1), plate(-c - rimM, c + rimM, a, a + rimM, 1),
    plate(-c - rimM, -c, -a, a, 1), plate(c, c + rimM, -a, a, 1),
  ]));
}

/** The cones and the lanes' edges in one mesh, in the road's frame: x along it is −Z, y to its left −X. */
function trackMesh(track: MooseTrack): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const parts: THREE.BufferGeometry[] = [];
  const painted = (g: THREE.BufferGeometry, color: string, alpha: number): void => {
    const { r, g: green, b } = new THREE.Color(color);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [r, green, b, alpha]).flat(), 4));
    parts.push(g);
  };
  for (const { x0, x1, yLo, yHi } of track.lanes)
    for (const y of [yLo, yHi]) painted(new THREE.PlaneGeometry(EDGE_M * SCENE_PER_M, (x1 - x0) * SCENE_PER_M).rotateX(-Math.PI / 2).translate(-y * SCENE_PER_M, 0, (-(x0 + x1) / 2) * SCENE_PER_M), ESP_COLOUR.guide, 0.7);
  for (const { x, y } of track.cones) painted(new THREE.ConeGeometry(CONE.radiusM * SCENE_PER_M, CONE.heightM * SCENE_PER_M, 14).translate(-y * SCENE_PER_M, (CONE.heightM / 2) * SCENE_PER_M, -x * SCENE_PER_M), ESP_COLOUR.cone, 1);
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide }));
  mesh.position.y = TRACK_Y;
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.userData.noFit = true;
  mesh.raycast = () => {};
  return mesh;
}

export class EspModel extends SplitModel {
  private readonly turn: Arrows;
  private readonly turnParts: readonly { dispose(): void }[];
  private readonly noseZ: number;
  private readonly light: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lightAt: readonly THREE.Vector3[];
  private track: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private guide: PathTrace | null = null;

  constructor(car: CarBody, brakes: BrakeSpec, sides: readonly [left: SurfaceId, right: SurfaceId], { phone = false }: { phone?: boolean } = {}) {
    super(car, brakes, sides, { phone });
    const [shaft, head, material] = [arrowShaftGeometry(), arrowHeadGeometry(), overlayMaterial(OVERLAY_WHITE)];
    this.turnParts = [shaft, head, material];
    this.turn = new Arrows(shaft, head, material, [ESP_COLOUR.asked, ESP_COLOUR.turns], [TURN_WIDTH, TURN_WIDTH]);
    this.light = inert(new THREE.Mesh(lightGeometry(), new THREE.MeshBasicMaterial({ color: ESP_COLOUR.wheel, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })), ON_TOP - 1);
    this.light.visible = false;
    // The overlays' frame: the front axle at the origin, forward Z, the left X.
    const cg = -car.body.wheelbaseM / 2 + this.cgAheadM;
    this.noseZ = (cg + this.outline.noseM) * SCENE_PER_M;
    for (const o of [this.turn.shafts, this.turn.heads, this.light]) {
      o.userData.noFit = true;
      this.overlays.group.add(o);
    }
    this.lightAt = this.wheelsFromCg.map(({ ahead, left }) => new THREE.Vector3(left * SCENE_PER_M, LIGHT.height, (cg + ahead) * SCENE_PER_M));
    this.showTurn(0, 0);
  }

  /** What the event stands on besides the surfaces: the moose test's cones, a bend as the points of its line, or a plain lane. */
  setPlace(place: { track?: MooseTrack | null; bend?: readonly PathPoint[] | null }): void {
    this.track?.removeFromParent();
    this.track?.geometry.dispose();
    this.track?.material.dispose();
    this.guide?.group.removeFromParent();
    this.guide?.dispose();
    this.track = place.track ? trackMesh(place.track) : null;
    this.guide = place.bend ? new PathTrace(place.bend, { color: ESP_COLOUR.guide, widthM: GUIDE_M, opacity: 0.6 }) : null;
    this.guide?.setOrder(-1.5);
    if (this.track) this.group.add(this.track);
    if (this.guide) this.group.add(this.guide.group);
    this.ground.setLane(!this.track && !this.guide);
  }

  updateEsp(pose: RunPose, esp: EspPose, otherS = pose.t): void {
    // What the tyres' side forces do is the chart's to tell: the arc here is the brake's alone.
    this.updateSplit(pose, 0, otherS);
    const base = -this.cgAheadM * SCENE_PER_M;
    this.track?.position.set(pose.y * SCENE_PER_M, TRACK_Y, base + pose.x * SCENE_PER_M);
    this.guide?.show(Infinity, pose.x, pose.y, base);
    this.showTurn(esp.wanted, esp.turns);
    this.light.visible = esp.wheel >= 0;
    if (esp.wheel < 0) return;
    this.light.position.copy(this.lightAt[esp.wheel]!);
    this.light.rotation.y = esp.wheel < 2 ? (pose.steer ?? 0) : 0;
    this.light.material.opacity = LIGHT.least + (1 - LIGHT.least) * Math.min(1, esp.bar / LIGHT.fullBar);
  }

  private showTurn(wanted: number, turns: number): void {
    [wanted, turns].forEach((rate, i) => {
      const angle = turnAngle(rate);
      this.turn.set(i, 0, TURN_HEIGHT + 0.1 * i, this.noseZ, Math.sin(angle) * TURN_M * SCENE_PER_M, 0, Math.cos(angle) * TURN_M * SCENE_PER_M);
    });
    this.turn.commit();
  }

  /** The wheel that is lit, −1 for none: for the tests. */
  get litWheel(): number {
    return this.light.visible ? this.lightAt.findIndex((at) => at.equals(this.light.position)) : -1;
  }

  override dispose(): void {
    this.setPlace({});
    for (const o of [this.turn.shafts, this.turn.heads, this.light]) o.removeFromParent();
    this.turn.dispose();
    for (const part of this.turnParts) part.dispose();
    this.light.geometry.dispose();
    this.light.material.dispose();
    super.dispose();
  }
}
