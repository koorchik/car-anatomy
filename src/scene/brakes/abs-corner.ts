// The wheel of the scene 'ABS' (stage B5d): the right wheel of an axle with its brake (corner-brake.ts) on the road, the
// patch it touches the road with, the force the road gives it, and beside it one channel of the modulator: the two
// valves of this wheel, the return pump and the lines between them. The scene plays a recorded stop, so everything here
// is a number of its frame.
//
// Marks stand on the tyre's side and on the road, the same way apart. A wheel that rolls puts each of its marks on the
// next one of the road; one that slides falls behind, so the slip is there to be seen without a figure.
//
// Drawn and not modelled [illustration]: the block is MODULATOR_SCALE times its size and stands beside the wheel, not
// under the bonnet, and so casts no shadow on the road; its valves move as in hydraulics.ts, many times more than in life.
//
// Scene units (1 = 100 mm): y = 0 the road, +Z the way the car goes, −X out of the car. Nothing is allocated in a frame.

import * as THREE from 'three';
import { VALVE } from '../../brakes/control.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { Celsius, Pa, Rad } from '../../brakes/units.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { rollingRadiusM, type TyreSize } from '../../vehicle/tyre-size.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { ROAD, RoadModel } from '../car/road-model.ts';
import { glassMaterial } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { BRAKE_VALVE, DRIVE_OVERLAY, GRIP_LIMIT, ROAD_FILM, SKID_MARK } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { FILM_ALPHA, FILM_Y, filmGeometry, MARK_Y } from './balance-model.ts';
import { lineMaterial, sweep, type LineMaterial } from './brake-lines.ts';
import { CornerBrakeModel, discCorner, FULL_PRESSURE_PA } from './corner-brake.ts';
import { absParts } from './abs-parts.ts';
import * as solid from './hydraulics-geometry.ts';
import { bent, LINE_R, piece } from './hydraulics-layout.ts';
import { M_TO_SCENE } from './layout.ts';

/** The block and its valves over their size in life. */
export const MODULATOR_SCALE = 3.2;
/** Marks round the tyre, and as far apart on the road. */
export const MARKS = 10;
/** 1 kN of the road's force is drawn this long: as in the balance scene. */
const N_TO_SCENE = 0.8e-3;
/** The block in its own frame: across, up and along; the valves and the pump stand apart along it, mm. */
const BLOCK = { x: 38, y: 70, z: 66, inletY: 15, outletY: -15, valvesZ: 17, pumpZ: -14 } as const;
/** Where the block's middle stands from the wheel's centre: behind it and higher. */
const BLOCK_AT = { x: -0.6, up: 1.7, gap: 2.7 } as const;
const ROAD_MARKS = 15;
/** The car's middle stands this far to the wheel's left, m: half a track [for the road's lines alone]. */
const HALF_TRACK_M = 0.75;
/** The hose leaves the block this far down, under the labels of the valves. */
const DROP = 1.1;
/** Apart: the block goes back from the wheel. */
const APART = 2.5;

const mm = (v: number): number => v / 100;
const COLOUR = { aluminium: '#b9bcbe', steel: '#8d9093', black: '#24282b', mark: '#f3f1e8' } as const;
const COLD = { surface: Celsius(20), bulk: Celsius(20), hub: Celsius(20), pad: Celsius(20), fluid: Celsius(20) };
/** Channels of the line (brake-lines.ts): from the pedal, inside the block, the wheel's own, back to the pump. */
const CH = { foot: 0, inside: 1, wheel: 2, back: 4 } as const;

export interface AbsFrame {
  /** How far the wheel has turned, rad, and the car gone, m. */
  spin: number;
  distanceM: number;
  /** At the wheel and in the circuit ahead of the inlet valve, Pa; what the valves do (VALVE), and how far the pump turned, rad. */
  pressure: number;
  foot: number;
  valve: number;
  pump: number;
  /** The road's force on the tyre against the way it goes, and the most it could be under this load, N. */
  forceN: number;
  limitN: number;
  /** The patch: its length and width, m, and the share of it, from the front, where the tread still sticks. */
  patchLengthM: number;
  patchWidthM: number;
  sticks: number;
  /** How far the wheel has slid since it locked, m; 0 while it turns. */
  skidM: number;
}

export interface AbsCornerOptions {
  spec: BrakeSpec;
  axle: 'front' | 'rear';
  tyre: TyreSize;
  phone?: boolean;
}

export class AbsCornerModel implements SceneModel<AbsFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  /** The block with its valves; its scale is MODULATOR_SCALE. */
  readonly modulator = new THREE.Group();
  readonly corner: CornerBrakeModel;
  /** Where the page's labels point, in the model's frame. */
  readonly spots = { inlet: new THREE.Vector3(), outlet: new THREE.Vector3(), pump: new THREE.Vector3(), foot: new THREE.Vector3() };
  private readonly road = new RoadModel();
  private readonly film: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly tyreMarks: THREE.InstancedMesh;
  private readonly roadMarks: THREE.InstancedMesh;
  private readonly skid: THREE.Mesh;
  private readonly patch: THREE.InstancedMesh;
  private readonly arrows: Arrows;
  private readonly arrowGeometry = [arrowShaftGeometry(), arrowHeadGeometry()] as const;
  private readonly arrowMaterial = overlayMaterial('#ffffff');
  private readonly line: LineMaterial;
  private readonly lineMesh: THREE.Mesh;
  private readonly valves: Array<{ coil: THREE.MeshStandardMaterial; stem: THREE.Object3D }> = [];
  private readonly pump = new THREE.Group();
  private readonly plungers = new THREE.Group();
  private readonly block: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly wheelR: number;
  /** Between two marks of the road. */
  private pitch = 1;
  private readonly blockAt = new THREE.Vector3();
  private readonly off = new THREE.Color(BRAKE_VALVE.off);
  private readonly on = new THREE.Color(BRAKE_VALVE.on);
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly flat = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3(1, 0, 0);
  private readonly markX: number;
  private overlaysOn = true;

  constructor({ spec, axle, tyre, phone = false }: AbsCornerOptions) {
    const disc = discCorner(spec, axle);
    if (!disc) throw new Error('The scene of the anti-lock draws a disc brake');
    this.parts = absParts(spec);
    this.corner = new CornerBrakeModel({ ...disc, tyre, detail: phone ? 'low' : 'high' });
    this.wheelR = -this.corner.anchors().contact!.y;
    this.corner.group.position.y = this.wheelR;
    // A right wheel: the left one's mirror image, so that the nose of the car is to the right on the screen.
    this.corner.group.scale.x = -1;
    this.group.add(this.corner.group);

    // ---- The road, its marks and the tyre's ----
    const width = tyre.widthMm * 0.01;
    this.setRolling(rollingRadiusM(tyre));
    this.markX = -width / 2 - 0.42;
    const paint = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: COLOUR.mark, roughness: 0.6 });
    this.tyreMarks = tag(new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.42, 0.13), paint(), MARKS), 'brk.slip-marks');
    this.roadMarks = tag(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.16).rotateX(-Math.PI / 2), paint(), ROAD_MARKS), 'brk.slip-marks');
    this.tyreMarks.frustumCulled = this.roadMarks.frustumCulled = false;
    this.roadMarks.receiveShadow = true;
    this.film = new THREE.Mesh(filmGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true }));
    // The lane's middle lines are to the car's left.
    this.film.position.set((ROAD.laneM / 2 + HALF_TRACK_M) * M_TO_SCENE, FILM_Y, 0);
    this.film.renderOrder = -2;
    this.film.visible = false;
    this.skid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SKID_MARK, transparent: true, opacity: 0.8, depthWrite: false }));
    this.skid.renderOrder = -1;
    this.skid.visible = false;
    this.group.add(this.road.group, this.film, this.skid, this.roadMarks, this.tyreMarks);

    // ---- The patch and the forces, through the glass of the tyre ----
    this.patch = tag(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, toneMapped: false }), 2), 'brk.patch');
    this.patch.frustumCulled = false;
    this.patch.renderOrder = ON_TOP - 1;
    this.patch.setColorAt(0, new THREE.Color(DRIVE_OVERLAY.slipBelow));
    this.patch.setColorAt(1, new THREE.Color(DRIVE_OVERLAY.slipPast));
    this.arrows = new Arrows(this.arrowGeometry[0], this.arrowGeometry[1], this.arrowMaterial, [GRIP_LIMIT, DRIVE_OVERLAY.along], [0.05, 0.13]);
    this.group.add(this.patch, this.arrows.shafts, this.arrows.heads);
    outOfFrame(this.patch.geometry);
    for (const o of [this.road.group, this.film, this.skid, this.roadMarks, this.patch]) o.userData.noFit = true;
    for (const o of [this.film, this.skid]) o.raycast = () => {};
    this.road.group.traverse((o) => (o.raycast = () => {}));

    // ---- The modulator's channel ----
    const size = new THREE.Vector3(mm(BLOCK.x), mm(BLOCK.y), mm(BLOCK.z));
    const s = MODULATOR_SCALE;
    this.blockAt.set(BLOCK_AT.x, this.wheelR + BLOCK_AT.up, -this.wheelR - BLOCK_AT.gap - (size.z * s) / 2);
    this.modulator.scale.setScalar(s);
    this.modulator.position.copy(this.blockAt);
    const steel = new THREE.MeshStandardMaterial({ color: COLOUR.steel, metalness: 0.9, roughness: 0.35 });
    this.block = tag(new THREE.Mesh(solid.blockGeometry(size), glassMaterial(COLOUR.aluminium, 0.09, 0.55)), 'brk.modulator');
    this.block.renderOrder = 4;
    this.modulator.add(this.block);
    const stem = solid.valveStem();
    const coil = solid.valveCoil();
    for (const [part, y] of [['brk.inlet-valve', BLOCK.inletY], ['brk.outlet-valve', BLOCK.outletY]] as const) {
      const material = new THREE.MeshStandardMaterial({ color: BRAKE_VALVE.off, metalness: 0.3, roughness: 0.5 });
      const body = tag(new THREE.Mesh(coil, material), part);
      body.position.set(-size.x / 2, mm(y), mm(BLOCK.valvesZ));
      const rod = tag(new THREE.Mesh(stem, steel), part);
      rod.position.set(-mm(12), mm(y), mm(BLOCK.valvesZ));
      this.modulator.add(body, rod);
      this.valves.push({ coil: material, stem: rod });
    }
    const shaft = tag(new THREE.Mesh(solid.eccentric(size), steel), 'brk.pump');
    this.pump.add(shaft);
    this.pump.position.z = this.plungers.position.z = mm(BLOCK.pumpZ);
    for (const up of [1, -1]) {
      const p = tag(new THREE.Mesh(solid.plunger(), steel), 'brk.pump');
      p.rotation.x = (-up * Math.PI) / 2;
      this.plungers.add(p);
    }
    const motor = tag(new THREE.Mesh(new THREE.CylinderGeometry(mm(24), mm(24), mm(44), 36).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: COLOUR.black, metalness: 0.6, roughness: 0.45 })), 'brk.pump');
    motor.position.set(size.x / 2 + mm(22), 0, mm(BLOCK.pumpZ));
    this.modulator.add(this.pump, this.plungers, motor);
    this.group.add(this.modulator);

    // ---- The lines ----
    this.line = lineMaterial(0);
    this.lineMesh = new THREE.Mesh(this.lineGeometry(), this.line.material);
    this.lineMesh.userData.partOf = [axle === 'front' ? 'brk.line-front' : 'brk.line-rear', 'brk.line-return'];
    this.group.add(this.lineMesh);

    this.placeSpots();
    this.setView('solid');
    this.update({ spin: 0, distanceM: 0, pressure: 0, foot: 0, valve: VALVE.open, pump: 0, forceN: 0, limitN: 0, patchLengthM: 0.12, patchWidthM: tyre.widthMm / 1000, sticks: 1, skidM: 0 });
  }

  /** From the pedal down into the block, through the inlet valve to the wheel, and from the outlet by the pump back up. */
  private lineGeometry(): THREE.BufferGeometry {
    const s = MODULATOR_SCALE;
    const { blockAt } = this;
    const p = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(mm(x) * s, mm(y) * s, mm(z) * s).add(blockAt);
    const drill = LINE_R.drilling * s * 0.8;
    const top = BLOCK.y / 2;
    const [valve, gallery, back] = [-12, 11, 2];
    const port = this.corner.anchors().port!;
    const end = new THREE.Vector3(-port.x, port.y + this.wheelR, port.z);
    const under = p(valve, -top, BLOCK.valvesZ);
    const inside = end.x + 0.9;
    const pieces = [
      { piece: piece(0, 'master', bent([p(gallery, top + 34, 4), p(gallery, top, 4)], 0.3), LINE_R.hose * 1.5), channel: CH.foot, part: 0 },
      { piece: piece(0, 'circuit', bent([p(gallery, top, 4), p(gallery, BLOCK.inletY, 4), p(gallery, BLOCK.inletY, BLOCK.valvesZ), p(valve, BLOCK.inletY, BLOCK.valvesZ)], 0.2), drill), channel: CH.inside, part: 0 },
      { piece: piece(0, 1, [p(valve, BLOCK.inletY, BLOCK.valvesZ), under], drill), channel: CH.wheel, part: 0 },
      { piece: piece(0, 1, bent([under, under.clone().add(new THREE.Vector3(0, -DROP, 0)), new THREE.Vector3(inside, under.y - DROP, under.z + 0.6), new THREE.Vector3(inside, end.y, end.z), end], 0.6), LINE_R.hose * 1.5), channel: CH.wheel, part: 0 },
      { piece: piece(0, 'return', bent([p(valve, BLOCK.outletY, BLOCK.valvesZ), p(back, BLOCK.outletY, BLOCK.valvesZ), p(back, BLOCK.outletY, BLOCK.pumpZ), p(back, 0, BLOCK.pumpZ)], 0.2), drill), channel: CH.back, part: 1 },
      { piece: piece(0, 'return', bent([p(back, 0, BLOCK.pumpZ), p(back, 24, BLOCK.pumpZ), p(gallery, 24, BLOCK.pumpZ), p(gallery, 24, 4)], 0.2), drill), channel: CH.back, part: 1 },
    ];
    return sweep(pieces);
  }

  update(f: AbsFrame): void {
    this.corner.update({ spin: Rad(f.spin), pressure: Pa(f.pressure), temperatures: COLD });
    this.road.setDistance(f.distanceM, -HALF_TRACK_M);
    this.drawMarks(f);
    this.drawPatch(f);
    this.drawValves(f);
  }

  private drawMarks({ spin, distanceM, skidM }: AbsFrame): void {
    const { m, at, size, turn, axis } = this;
    size.set(1, 1, 1);
    for (let i = 0; i < MARKS; i++) {
      // The first stands on the road at no turn, and all go round with the wheel: its foot goes back.
      const a = spin + (i * 2 * Math.PI) / MARKS;
      const r = this.wheelR - 0.24;
      turn.setFromAxisAngle(axis, a);
      this.tyreMarks.setMatrixAt(i, m.compose(at.set(this.markX + 0.3, this.wheelR - r * Math.cos(a), -r * Math.sin(a)), turn, size));
    }
    this.tyreMarks.instanceMatrix.needsUpdate = true;
    const way = (distanceM * M_TO_SCENE) % this.pitch;
    const half = (ROAD_MARKS - 1) / 2;
    for (let i = 0; i < ROAD_MARKS; i++) this.roadMarks.setMatrixAt(i, m.makeTranslation(this.markX, 0.012, (i - half) * this.pitch - way));
    this.roadMarks.instanceMatrix.needsUpdate = true;
    this.skid.visible = skidM > 0.01;
    if (this.skid.visible) {
      const long = Math.min(skidM, ROAD.behindM) * M_TO_SCENE;
      this.skid.position.set(0, MARK_Y + 0.03, -long / 2);
      this.skid.scale.set((-this.markX - 0.42) * 1.7, 1, long);
    }
  }

  private drawPatch({ patchLengthM, patchWidthM, sticks, forceN, limitN }: AbsFrame): void {
    const long = patchLengthM * M_TO_SCENE;
    const wide = patchWidthM * M_TO_SCENE;
    const share = Math.min(1, Math.max(0, sticks));
    const { m, at, flat, size } = this;
    // The tread sticks from the front of the patch back.
    this.patch.setMatrixAt(0, m.compose(at.set(0, 0.02, long / 2 - (share * long) / 2), flat, size.set(wide, 1, Math.max(1e-4, share * long))));
    this.patch.setMatrixAt(1, m.compose(at.set(0, 0.02, -long / 2 + ((1 - share) * long) / 2), flat, size.set(wide, 1, Math.max(1e-4, (1 - share) * long))));
    this.patch.instanceMatrix.needsUpdate = true;
    const from = -long / 2;
    this.arrows.set(0, 0, 0.32, from, 0, 0, -limitN * N_TO_SCENE);
    this.arrows.set(1, 0, 0.1, from, 0, 0, -forceN * N_TO_SCENE);
    this.arrows.commit();
  }

  private drawValves({ valve, pressure, foot, pump }: AbsFrame): void {
    const inlet = valve === VALVE.open || valve === VALVE.build;
    const outlet = valve === VALVE.dump;
    // Without current the inlet stands open and the outlet shut.
    this.light(0, inlet, !inlet);
    this.light(1, outlet, outlet);
    const s = this.line.state;
    const lit = (pa: number): number => Math.min(1, Math.max(0, pa / FULL_PRESSURE_PA));
    s[4 * CH.foot] = s[4 * CH.inside] = lit(foot);
    s[4 * CH.wheel] = lit(pressure);
    s[4 * CH.back] = outlet ? lit(pressure) : 0;
    this.pump.rotation.x = pump % (2 * Math.PI);
    const by = solid.ECCENTRIC.by * Math.cos(this.pump.rotation.x);
    this.plungers.children[0]!.position.y = solid.ECCENTRIC.r + by;
    this.plungers.children[1]!.position.y = -solid.ECCENTRIC.r + by;
  }

  private light(i: 0 | 1, open: boolean, current: boolean): void {
    const { coil, stem } = this.valves[i]!;
    stem.position.x = -mm(12) - (open ? solid.VALVE_TRAVEL : 0);
    coil.color.copy(current ? this.on : this.off);
    coil.emissive.copy(this.on);
    coil.emissiveIntensity = current ? 0.75 : 0;
  }

  /** The road under the wheel: dry asphalt, or what lies on it. */
  setSurface(surface: SurfaceId): void {
    this.film.visible = surface !== 'dry';
    if (surface === 'dry') return;
    this.film.material.color.set(ROAD_FILM[surface]);
    this.film.material.opacity = FILM_ALPHA[surface];
  }

  /** The wheel's rolling radius, m: the way of a turn over 2π. The marks of the road stand by it. */
  setRolling(rollingM: number): void {
    this.pitch = (2 * Math.PI * rollingM * M_TO_SCENE) / MARKS;
  }

  /** The patch, the forces and the marks that show the slip. */
  setOverlays(on: boolean): void {
    this.overlaysOn = on;
    this.arrows.shafts.visible = this.arrows.heads.visible = this.patch.visible = this.tyreMarks.visible = this.roadMarks.visible = on;
  }

  setView(mode: ViewMode): void {
    this.corner.setView(mode);
    this.road.setView(mode);
    this.block.visible = mode !== 'mechanism';
    this.setOverlays(this.overlaysOn);
  }

  setExplode(amount: number): void {
    this.corner.setExplode(amount);
    this.modulator.position.z = this.blockAt.z - APART * amount;
    this.placeSpots();
    this.lineMesh.visible = amount < 0.01;
    this.tyreMarks.visible = this.overlaysOn && amount < 0.01;
  }

  setFailure(): void {}

  /** Whether the forces, and so the page's labels, are over the model. */
  get showsForces(): boolean {
    return this.overlaysOn;
  }

  /** The labels' places go with the block. */
  private placeSpots(): void {
    const at = (spot: keyof AbsCornerModel['spots'], x: number, y: number, z: number): void => {
      this.spots[spot].set(mm(x), mm(y), mm(z)).multiplyScalar(MODULATOR_SCALE).add(this.modulator.position);
    };
    at('inlet', -BLOCK.x / 2 - 24, BLOCK.inletY, BLOCK.valvesZ + 10);
    at('outlet', -BLOCK.x / 2 - 24, BLOCK.outletY, BLOCK.valvesZ + 10);
    at('pump', -BLOCK.x / 2, -BLOCK.y / 2, BLOCK.pumpZ);
    at('foot', 11, BLOCK.y / 2 + 34, 4);
  }

  dispose(): void {
    this.road.group.removeFromParent();
    this.road.dispose();
    this.corner.group.removeFromParent();
    this.corner.dispose();
    this.arrows.shafts.removeFromParent();
    this.arrows.heads.removeFromParent();
    this.arrows.dispose();
    for (const g of this.arrowGeometry) g.dispose();
    this.arrowMaterial.dispose();
    for (const mesh of [this.patch, this.tyreMarks, this.roadMarks]) mesh.dispose();
    disposeTree(this.group);
  }
}
