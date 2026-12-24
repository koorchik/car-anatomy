// What every drawing of a driveline in its car shares (stage V6a): the frame it stands in, the unit between the axles
// (centre gears with the driver's lock, a Torsen, a coupling, the transfer case with its two ranges), the wheels, the
// road under each wheel, and how a frame (driveline-frame.ts) turns them. Two models build on it: DrivelineModel, the
// whole car of the drivetrain section (model.ts), and LightTrain, the plain driveline of the car
// overview (light-train.ts).
//
// Every part turns by an angle of the scene: the range gears, the centre case, the wheels; the road under each wheel
// moves by the distance its centre has gone. The centre unit and its gears are drawn to look right, not data.
//
// Frame: the car's front-axle frame (x forward, y left, z up, metres) turned so that scene x is the car's right, y is
// up and z is backward, with the origin on the road under the middle of the wheelbase (1 unit = 100 mm, MM).

import * as THREE from 'three';
import type { DrivelineFrame, DrivelineGround } from '../../drive-layout/driveline-frame.ts';
import type { Range } from '../../drivetrain/awd.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import { SCENE_PER_M } from '../../shared/units.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import { GearboxSceneBase, lathe } from '../gearbox/scene-base.ts';
import { extrude, gearShape, merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import type { PartKey, TrainPart } from '../part-keys.ts';

/** Metres, written as MM is: 1.5 * M. */
export const M = SCENE_PER_M;
export const TAU = Math.PI * 2;
/** A road strip under each wheel: width and length, mm, and the spacing of its marks. */
const ROAD_W = 320;
const ROAD_L = 1200;
const MARK_EVERY = 400;
/** How far the road drops under a wheel in the air, mm. */
const AIR_DROP = 90;
/** The turn about the vertical that has a wheel face out of the car, on its left and right side, rad. */
const OUTWARD = [-Math.PI / 2, Math.PI / 2] as const;
/** Height a ramp lifts its wheel to when the frame gives none, m, and its slopes' length each way, mm. */
export const RAMP_M = 0.1;
const RAMP_SLOPE = 520;
/** The centre drum's radius and half length, mm [illustration]. */
const CENTRE_R = 78;
const CENTRE_HALF = 70;
/** How far the centre unit's housing reaches ahead of the unit's point, mm: a car puts the point this far behind the case. */
export const CENTRE_AHEAD_MM = CENTRE_HALF + 60;
/** The same of a transfer case. */
export const TRANSFER_AHEAD_MM = 230;

export const wrap = (a: number): number => a - Math.floor(a / TAU) * TAU;
const share = (v: number): number => Math.max(0, Math.min(1, v));

export interface TrainWheel {
  /** Its centre, front-axle frame. */
  at: Vec3;
  radiusMm: number;
  widthMm: number;
  /** Radius of the rim. */
  rimMm: number;
  rimWidthMm: number;
  /** Drawn with its brake disc and a closed rim, for a scene that comes up to it. */
  disc?: boolean;
}

export interface CentreUnit {
  at: Vec3;
  kind: 'gears' | 'coupling';
  transfer: boolean;
  lock: boolean;
  /** Where the coupling's housing starts on the propshaft; null with centre gears. */
  coupling: Vec3 | null;
  /** The gearbox's output shaft ends at its case, so a stub joins it to the unit's gears. */
  stub: boolean;
  /** The coupling hangs on the front axle, at the end of a shaft that comes straight out of the gearbox behind it. */
  toFront?: boolean;
  /** A slimmer housing under a part key of its own, round a unit without centre gears. */
  slim?: TrainPart;
}

/** What the units of a driveline are built with: the owner's materials and its ways of making parts (DrivelineTrain). */
export interface TrainKit {
  quality: MeshQuality;
  steel: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  gearSteel: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  key(part: TrainPart): PartKey;
  at(p: Vec3): THREE.Vector3;
  metal(color: string, metalness: number, roughness: number): THREE.MeshStandardMaterial;
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: TrainPart): THREE.Mesh;
  /** Of the cache: given back when the model is disposed. */
  keep(geometry: THREE.BufferGeometry): THREE.BufferGeometry;
  shell(on: THREE.Object3D, geometry: THREE.BufferGeometry, part: TrainPart, lift: number): THREE.Mesh;
  drum(on: THREE.Object3D, geometry: THREE.BufferGeometry, part: TrainPart): THREE.Mesh;
  /** Hidden in the mechanism view: it does not turn. */
  still(object: THREE.Object3D): void;
  /** Lights a material by the share of the most torque it carries or holds, 0–1. */
  glow(material: THREE.MeshStandardMaterial, share: number): void;
  /** Moves by `mm` in this direction of its parent's frame when the car is pulled apart. */
  explode(object: THREE.Object3D, direction: THREE.Vector3, mm: number): void;
}

/** A direction of the car's frame in the scene, into `out` when given. */
export const sceneDir = (v: readonly [number, number, number], out = new THREE.Vector3()): THREE.Vector3 => out.set(-v[1], v[2], -v[0]).normalize();

export type CentreDevice = 'gears' | 'torsen' | 'lock' | 'coupling';

export abstract class DrivelineTrain extends GearboxSceneBase implements SceneModel<DrivelineFrame> {
  protected readonly quality: MeshQuality;
  /** x of the middle of the wheelbase in the car frame, m. */
  protected readonly midX: number;
  private readonly prefix: string;
  /** How dense the glass of the cases is, face on and at grazing angles. */
  protected readonly caseGlass: readonly [number, number] = [0.035, 0.42];
  /** What new parts are put on: `mounted`, or the unit being built. */
  protected parent: THREE.Object3D = this.mounted;

  protected readonly steel: THREE.MeshStandardMaterial;
  protected readonly darkSteel: THREE.MeshStandardMaterial;
  protected readonly gearSteel: THREE.MeshStandardMaterial;
  protected readonly rubber: THREE.MeshStandardMaterial;
  protected readonly housing: THREE.MeshStandardMaterial;
  protected readonly lockMaterial: THREE.MeshStandardMaterial;
  /** One per axle's shaft and one per halfshaft (FL, FR, RL, RR): each glows with its own torque. */
  protected readonly propMaterials: { front: THREE.MeshStandardMaterial; rear: THREE.MeshStandardMaterial };
  protected readonly halfMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly rangeMaterials: Record<Range, THREE.MeshStandardMaterial>;
  private readonly couplingMaterial: THREE.MeshStandardMaterial;

  private readonly centreSpin = new THREE.Group();
  private readonly rangeSpins: Record<Range, THREE.Group> = { high: new THREE.Group(), low: new THREE.Group() };
  private readonly devices: Record<CentreDevice, THREE.Object3D[]> = { gears: [], torsen: [], lock: [], coupling: [] };
  private unit: CentreUnit | null = null;
  /** Null: a unit of the owner's stands in place of all of them (centreMode). */
  private mode: CentreMode | null | undefined;
  /** The driver's lock on centre gears that have one. */
  protected lockCollar: THREE.Mesh | null = null;
  /** The housing of a coupling that hangs on an axle. */
  protected couplingShell: THREE.Mesh | null = null;

  protected readonly wheelSpins: THREE.Group[] = [];
  protected readonly wheelHolders: Array<{ holder: THREE.Group; y: number }> = [];
  private readonly roads: Array<{ group: THREE.Group; marks: THREE.Group; slab: THREE.Mesh; ramp: THREE.Mesh | null }> = [];
  private readonly roadMaterials: Partial<Record<DrivelineGround, THREE.MeshStandardMaterial>> = {};
  private readonly grounds: Array<DrivelineGround | null> = [null, null, null, null];
  private readonly heights = [0, 0, 0, 0];

  constructor(midX: number, prefix: string, quality: MeshQuality) {
    super();
    this.midX = midX;
    this.prefix = prefix;
    this.quality = quality;
    this.steel = this.metal('#a9adb1', 1, 0.32);
    this.darkSteel = this.metal('#6e7378', 0.95, 0.4);
    this.gearSteel = this.metal('#b9bdc1', 1, 0.28);
    this.rubber = this.metal('#26272a', 0, 0.8);
    this.propMaterials = { front: this.metal('#4c5157', 0.7, 0.45), rear: this.metal('#4c5157', 0.7, 0.45) };
    this.rangeMaterials = { high: this.metal('#b9bdc1', 1, 0.28), low: this.metal('#b9bdc1', 1, 0.28) };
    this.lockMaterial = this.metal('#c9a64a', 0.9, 0.35);
    this.couplingMaterial = this.metal('#b08d57', 0.8, 0.4);
    for (let k = 0; k < 4; k++) this.halfMaterials.push(this.metal('#9ea3a8', 1, 0.3));
    this.housing = this.own(castAluminiumMaterial());
  }

  protected metal(color: string, metalness: number, roughness: number): THREE.MeshStandardMaterial {
    return this.own(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
  }

  /** The key of a part of this model: its dictionary's prefix and the part's own name. */
  protected key(part: TrainPart): PartKey {
    return `${this.prefix}${part}` as PartKey;
  }

  /** This model's materials and ways of making parts, for the units it is built of. */
  protected kit(): TrainKit {
    return {
      quality: this.quality,
      steel: this.steel,
      darkSteel: this.darkSteel,
      gearSteel: this.gearSteel,
      rubber: this.rubber,
      key: (part) => this.key(part),
      at: (p) => this.at(p),
      metal: (color, metalness, roughness) => this.metal(color, metalness, roughness),
      mesh: (geometry, material, part) => this.mesh(geometry, material, part),
      keep: (geometry) => {
        this.acquired.push(geometry);
        return geometry;
      },
      shell: (on, geometry, part, lift) => this.shell(on, geometry, part, lift),
      drum: (on, geometry, part) => this.drum(on, geometry, part),
      still: (object) => void this.peripheral.push(object),
      glow: (material, value) => this.setGlow(material, share(value)),
      explode: (object, direction, mm) => this.explode(object, direction, mm),
    };
  }

  /** A point of the car's frame in the scene, units. */
  at(p: Vec3): THREE.Vector3 {
    return new THREE.Vector3(-p[1] * M, p[2] * M, -(p[0] - this.midX) * M);
  }

  protected mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: TrainPart): THREE.Mesh {
    const m = tag(new THREE.Mesh(geometry, material), this.key(part));
    m.castShadow = true;
    return m;
  }

  /** A housing: solid from outside, glass in the X-ray, gone in the mechanism; pulled up by `lift` mm when taken apart. */
  protected shell(on: THREE.Object3D, geometry: THREE.BufferGeometry, part: TrainPart, lift: number): THREE.Mesh {
    const m = this.mesh(geometry, this.housing, part);
    on.add(m);
    this.shells.push({ mesh: m, solid: this.housing, glass: this.glass('#9fb7c8', ...this.caseGlass) });
    if (lift > 0) this.explode(m, new THREE.Vector3(0, 1, 0), lift);
    return m;
  }

  /** A turning case: a solid of its own, glass in the X-ray. */
  protected drum(on: THREE.Object3D, geometry: THREE.BufferGeometry, part: TrainPart): THREE.Mesh {
    const solid = this.metal('#8f8a80', 0.85, 0.45);
    const m = this.mesh(geometry, solid, part);
    on.add(m);
    this.shells.push({ mesh: m, solid, glass: this.glass('#c8c2b6', 0.05, 0.5) });
    return m;
  }

  /** A group at `origin` (car frame) whose local Z runs from `origin` toward `toward`. */
  protected along(origin: Vec3, toward: Vec3): { group: THREE.Group; length: number } {
    const a = this.at(origin);
    const b = this.at(toward);
    const dir = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.Group();
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    this.parent.add(g);
    return { group: g, length: dir.length() / MM };
  }

  // ---- Between the axles ----

  protected buildCentre(unit: CentreUnit): void {
    this.unit = unit;
    const centre = unit.at;
    const backward: Vec3 = [centre[0] - 1, centre[1], centre[2]];
    if (unit.kind === 'coupling') {
      // The transfer gear at the front axle: a small bevel box taking the drive back to the propshaft.
      if (!unit.toFront) this.buildTakeOff(centre);
      // The coupling stands on the nose of the axle it brings in: its plate pack at the propshaft's end.
      const end = unit.coupling!;
      this.buildCoupling(this.along(end, [end[0] + (unit.toFront ? 1 : -1), end[1], end[2]]).group, true);
      return;
    }
    const { group } = this.along(centre, backward);
    if (unit.transfer) this.buildTransferCase(group);
    group.add(this.centreSpin);
    this.drum(
      this.centreSpin,
      lathe([[24, -CENTRE_HALF - 16], [34, -CENTRE_HALF - 16], [34, -CENTRE_HALF], [CENTRE_R, -CENTRE_HALF + 6], [CENTRE_R, CENTRE_HALF - 6], [34, CENTRE_HALF], [34, CENTRE_HALF + 16], [24, CENTRE_HALF + 16]], 36),
      'centre',
    );
    // The centre gears inside: planet pinions round the drum's axis (any share), as drawn.
    const planets: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4;
      planets.push(zCylinder(16 * MM, 70 * MM, 16, Math.cos(a) * 46 * MM, Math.sin(a) * 46 * MM, 0));
    }
    planets.push(zCylinder(26 * MM, 90 * MM, 20, 0, 0, 0));
    // In a car the gearbox's output shaft ends at its case, where the housing starts: a stub from 10 mm into the case to
    // the sun gear joins them, seen where the housing and the drum are not (the mechanism view, a focus).
    if (unit.stub) planets.push(zCylinder(20 * MM, (CENTRE_AHEAD_MM + 10 - 45) * MM, 16, 0, 0, (-(CENTRE_AHEAD_MM + 10 + 45) / 2) * MM));
    this.device('gears', this.centreSpin, this.mesh(merge(planets), this.gearSteel, 'centre-gears'));
    // A Torsen's helical gears: pairs of slanted pinions in the drum's pockets.
    const helical: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3;
      const g = zCylinder(14 * MM, 100 * MM, 12, 0, 0, 0);
      g.rotateX(0.35);
      g.translate(Math.cos(a) * 50 * MM, Math.sin(a) * 50 * MM, 0);
      helical.push(g);
    }
    this.device('torsen', this.centreSpin, this.mesh(merge(helical), this.gearSteel, 'torsen'));
    // The driver's lock: a dog collar on the rear output, against the drum.
    if (unit.lock) {
      const collar = lathe([[30, CENTRE_HALF + 20], [52, CENTRE_HALF + 20], [52, CENTRE_HALF + 52], [30, CENTRE_HALF + 52], [30, CENTRE_HALF + 20]], 32);
      this.lockCollar = this.mesh(collar, this.lockMaterial, 'centre-lock');
      this.device('lock', this.centreSpin, this.lockCollar);
    }
    // The comparison coupling in place of the centre gears.
    const couplingAt = new THREE.Group();
    couplingAt.position.z = 10 * MM;
    group.add(couplingAt);
    this.buildCoupling(couplingAt, false);
    // The extension housing round the centre unit.
    const [r0, r1] = unit.slim ? [92, 98] : [120, 125];
    this.shell(group, lathe([[0, -CENTRE_AHEAD_MM], [r0, -CENTRE_AHEAD_MM], [r1, CENTRE_HALF + 40], [70, CENTRE_HALF + 90], [0, CENTRE_HALF + 90]], 36), unit.slim ?? 'centre-housing', 260);
  }

  /** The bevel box that turns a transverse gearbox's drive back to a propshaft from this point. */
  protected buildTakeOff(at: Vec3): void {
    const { group } = this.along([at[0] + 0.12, at[1], at[2]], [at[0] - 1, at[1], at[2]]);
    this.shell(group, lathe([[0, 0], [70, 0], [80, 40], [70, 120], [0, 120]], 28), 'ptu', 160);
  }

  /** The transfer case's two range gears ahead of the centre unit's point, on the gearbox output (the Land Cruiser's). */
  protected buildTransferCase(group: THREE.Group): void {
    (['high', 'low'] as const).forEach((range, k) => {
      const spin = this.rangeSpins[range];
      spin.position.z = (-150 + k * 60) * MM;
      group.add(spin);
      const r = range === 'high' ? 70 : 100;
      const teeth = range === 'high' ? 28 : 40;
      const gear = extrude(gearShape(r * MM, (r - 7) * MM, teeth, 18 * MM), 22 * MM);
      gear.translate(0, 0, -11 * MM);
      spin.add(this.mesh(gear, this.rangeMaterials[range], range === 'high' ? 'range-high' : 'range-low'));
    });
    const box = lathe([[0, -TRANSFER_AHEAD_MM], [150, -TRANSFER_AHEAD_MM], [170, -170], [160, 120], [110, 170], [0, 170]], 36);
    box.translate(0, -30 * MM, 0);
    this.shell(group, box, 'transfer', 200);
  }

  private device(kind: CentreDevice, on: THREE.Object3D, mesh: THREE.Mesh): void {
    on.add(mesh);
    this.devices[kind].push(mesh);
  }

  /** A wet plate pack in its drum: the coupling's, glowing with its clamp. */
  private buildCoupling(group: THREE.Group, housed: boolean): void {
    const plates: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) {
      const g = lathe([[22, -2.5], [62, -2.5], [62, 2.5], [22, 2.5], [22, -2.5]], 32);
      g.translate(0, 0, (k * 9 - 36) * MM);
      plates.push(g);
    }
    this.device('coupling', group, this.mesh(merge(plates), this.couplingMaterial, 'coupling'));
    this.device('coupling', group, this.mesh(lathe([[60, -52], [72, -52], [72, 52], [60, 52], [60, -52]], 32), this.darkSteel, 'coupling'));
    if (housed) this.couplingShell = this.shell(group, lathe([[0, -80], [96, -80], [100, 70], [60, 100], [0, 100]], 32), 'coupling', 160);
  }

  // ---- Wheels and road ----

  /** The next wheel in the order FL, FR, RL, RR, on `on`. */
  protected buildWheel(k: number, wheel: TrainWheel, alloy: THREE.Material, marker: THREE.Material, on: THREE.Object3D = this.parent): void {
    const { radiusMm: r, widthMm: width, rimMm: rim, rimWidthMm, disc } = wheel;
    const holder = new THREE.Group();
    holder.position.copy(this.at(wheel.at));
    // Local Z outward from the car, so the spokes face out; the order lets leanWheels tilt that about the car's length.
    holder.rotation.order = 'ZYX';
    holder.rotation.y = OUTWARD[k % 2]!;
    on.add(holder);
    this.wheelHolders.push({ holder, y: holder.position.y });
    const spin = new THREE.Group();
    holder.add(spin);
    this.wheelSpins.push(spin);
    const tyre = lathe(
      [[rim, -width / 2 + 8], [rim + 12, -width / 2], [r - 30, -width / 2 + 2], [r - 6, -width / 2 + 14], [r, -width / 2 + 34], [r, width / 2 - 34], [r - 6, width / 2 - 14], [r - 30, width / 2 - 2], [rim + 12, width / 2], [rim, width / 2 - 8]],
      40,
    );
    spin.add(this.mesh(tyre, this.rubber, 'wheel'));
    const half = rimWidthMm / 2;
    const spokes: THREE.BufferGeometry[] = [
      lathe(disc ? RIM_CLOSED(rim, half) : [[rim - 6, -half], [rim, -half], [rim - 10, -half + 14], [rim - 10, half - 14], [rim, half], [rim - 6, half]], disc ? 48 : 36),
      zCylinder(70 * MM, 30 * MM, 24, 0, 0, 40 * MM),
    ];
    for (let n = 0; n < 5; n++) {
      const spoke = new THREE.BoxGeometry((disc ? 52 : 34) * MM, (rim - (disc ? 90 : 70)) * MM, 20 * MM);
      spoke.translate(0, ((rim + (disc ? 58 : 60)) / 2) * MM, 46 * MM);
      spoke.rotateZ((n * TAU) / 5);
      spokes.push(spoke);
    }
    spin.add(this.mesh(merge(spokes), alloy, 'wheel'));
    if (disc) spin.add(this.mesh(merge([zCylinder((rim - 48) * MM, 26 * MM, 44, 0, 0, -8 * MM), zCylinder(88 * MM, 44 * MM, 28, 0, 0, 10 * MM)]), this.darkSteel, 'brake-disc'));
    // A mark on the sidewall, so the wheel's turn reads at any speed.
    const mark = this.mesh(new THREE.BoxGeometry(26 * MM, 50 * MM, 4 * MM), marker, 'wheel');
    mark.position.set(0, (r - 50) * MM, (width / 2 - 6) * MM);
    spin.add(mark);
  }

  protected readonly alloy = (): THREE.MeshStandardMaterial => this.metal('#c3c6c9', 0.9, 0.3);
  protected readonly marker = (): THREE.MeshStandardMaterial => this.metal('#f2c14e', 0.2, 0.6);

  /** The road under each wheel (points on the road, FL, FR, RL, RR); `ramps` where a wheel can stand on one. */
  protected buildRoads(under: readonly Vec3[], ramps: boolean, on: (k: number) => THREE.Object3D = () => this.parent): void {
    this.roadMaterials.dry = this.metal('#3a3d42', 0, 0.95);
    this.roadMaterials.ice = this.metal(ramps ? '#79c3e6' : '#bfe3f2', 0.1, 0.15);
    if (ramps) {
      this.roadMaterials.snow = this.metal('#eef3f6', 0, 1);
      this.roadMaterials.gravel = this.metal('#8d7f69', 0, 1);
      // Water over the asphalt: darker than dry and shining like the ice, but for the colour.
      this.roadMaterials.wet = this.metal('#1f3d52', 0.35, 0.12);
    }
    const markMat = this.metal('#e8e8e8', 0, 0.8);
    under.forEach((p, k) => {
      const group = new THREE.Group();
      group.position.copy(this.at(p));
      on(k).add(group);
      const geometry = new THREE.BoxGeometry(ROAD_W * MM, 20 * MM, ROAD_L * MM);
      geometry.translate(0, -10 * MM, 0);
      const slab = this.mesh(geometry, this.roadMaterials.dry!, 'road');
      slab.receiveShadow = true;
      group.add(slab);
      const marks = new THREE.Group();
      const geoms: THREE.BufferGeometry[] = [];
      for (let n = 0; n < Math.ceil(ROAD_L / MARK_EVERY); n++) {
        const g = new THREE.BoxGeometry((ROAD_W - 120) * MM, 2 * MM, 60 * MM);
        g.translate(0, 1 * MM, (-ROAD_L / 2 + n * MARK_EVERY) * MM);
        geoms.push(g);
      }
      marks.add(this.mesh(merge(geoms), markMat, 'road'));
      group.add(marks);
      let ramp: THREE.Mesh | null = null;
      if (ramps) {
        ramp = this.mesh(rampGeometry(), this.roadMaterials.dry!, 'ramp');
        ramp.receiveShadow = true;
        ramp.visible = false;
        group.add(ramp);
      }
      this.roads.push({ group, marks, slab, ramp });
    });
  }

  /** Hides the pads under the wheels: a scene that draws a whole road has no use for them. */
  showRoads(on: boolean): void {
    for (const { group } of this.roads) group.visible = on;
  }

  // ---- Frame ----

  /** Each wheel's spin as drawn, about the car's −X for forward (FL, FR, RL, RR), rad. */
  wheelAngles(): number[] {
    return this.wheelSpins.map((w, k) => (k % 2 === 0 ? w.rotation.z : -w.rotation.z));
  }

  /** Height of the road each wheel stands on as drawn, m. */
  wheelHeights(): number[] {
    return [...this.heights];
  }

  /** Which centre parts show now. */
  shownDevices(): string[] {
    return (Object.keys(this.devices) as CentreDevice[]).filter((k) => this.devices[k].some((o) => o.visible));
  }

  /** The mode the car's own centre unit has when the frame names none. */
  protected ownMode(): CentreMode {
    return this.unit?.kind === 'coupling' ? 'coupling' : 'open';
  }

  /** The mode whose parts show; null when a unit of the owner's stands in their place. */
  protected centreMode(frame: DrivelineFrame): CentreMode | null {
    return frame.mode ?? this.ownMode();
  }

  private showMode(mode: CentreMode | null): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.centreSpin.visible = mode !== null;
    const coupled = this.unit?.kind === 'coupling';
    const show = (key: CentreDevice, on: boolean): void => {
      for (const o of this.devices[key]) o.visible = on;
    };
    const gears = !coupled && (mode === 'open' || mode === 'locked');
    show('gears', gears);
    show('lock', gears && !!this.unit?.lock);
    show('torsen', mode === 'torsen');
    show('coupling', mode === 'coupling' || (coupled && mode === 'open'));
  }

  /** The axles and the shafts of the model that draws them. */
  protected abstract turnShafts(frame: DrivelineFrame): void;

  /** Turns the front wheels to the left, rad. */
  steerWheels(rad: number): void {
    for (const k of [0, 1]) this.wheelHolders[k]!.holder.rotation.y = OUTWARD[k]! + rad;
  }

  /** Both wheels of an axle (0 front, 1 rear) lean with the beam that carries them, rad about the scene's Z. */
  protected leanWheels(axle: number, roll: number): void {
    for (const k of [2 * axle, 2 * axle + 1]) this.wheelHolders[k]!.holder.rotation.z = roll;
  }

  /** Stands a wheel and the road under it at `at` on the plane (the scene's x and z) with the wheel's heading, rad about the scene's Y. */
  protected headWheel(k: number, at: { x: number; z: number }, heading: number): void {
    const { holder } = this.wheelHolders[k]!;
    holder.position.x = at.x;
    holder.position.z = at.z;
    holder.rotation.y = (k % 2 === 0 ? -Math.PI / 2 : Math.PI / 2) + heading;
    const road = this.roads[k]?.group;
    if (!road) return;
    road.position.x = at.x;
    road.position.z = at.z;
    road.rotation.y = heading;
  }

  /** A wheel now stands `height` m above the level road: what it carries with it follows. */
  protected lifted(_wheel: number, _height: number): void {}

  update(frame: DrivelineFrame): void {
    const a = frame.angles;
    if (this.unit) {
      this.showMode(this.centreMode(frame));
      this.centreSpin.rotation.z = wrap(a.centreCase);
      this.setGlow(this.lockMaterial, frame.locked ? 1 : 0);
      this.setGlow(this.couplingMaterial, share(frame.coupling));
    }
    this.rangeSpins.high.rotation.z = wrap(a.rangeHigh);
    this.rangeSpins.low.rotation.z = wrap(a.rangeLow);
    this.setGlow(this.rangeMaterials.high, frame.range === 'high' ? 0.8 : 0);
    this.setGlow(this.rangeMaterials.low, frame.range === 'low' ? 0.8 : 0);
    this.setGlow(this.propMaterials.front, share(frame.glowFront));
    this.setGlow(this.propMaterials.rear, share(frame.glowRear));
    this.turnShafts(frame);
    // In the car overview the chassis draws the halfshafts and the wheels, and there is no road.
    for (let k = 0; k < this.roads.length; k++) {
      this.wheelSpins[k]!.rotation.z = wrap(k % 2 === 0 ? a.wheels[k]! : -a.wheels[k]!);
      this.setGround(k, frame.grounds[k]!, frame.groundM?.[k]);
      const shift = (((a.roads[k]! * 1000) % MARK_EVERY) + MARK_EVERY) % MARK_EVERY;
      this.roads[k]!.marks.position.z = shift * MM;
      this.setGlow(this.halfMaterials[k]!, share(frame.glowWheels[k]!));
    }
  }

  private setGround(k: number, ground: DrivelineGround, given: number | undefined): void {
    const road = this.roads[k]!;
    const height = given ?? (ground === 'ramp' ? RAMP_M : 0);
    if (ground === this.grounds[k] && height === this.heights[k]) return;
    if (ground !== this.grounds[k]) {
      this.grounds[k] = ground;
      const surface = this.roadMaterials[ground] ? ground : 'dry';
      road.slab.material = this.roadMaterials[surface]!;
      road.slab.userData.part = this.key(surface === 'dry' || surface === 'air' ? 'road' : surface);
      const ramp = ground === 'ramp' && road.ramp !== null;
      road.slab.visible = road.marks.visible = !ramp;
      if (road.ramp) road.ramp.visible = ramp;
    }
    // The ramp is drawn RAMP_M high and scaled to the height it stands at.
    if (road.ramp) road.ramp.scale.y = Math.max(0.01, height / RAMP_M);
    road.group.position.y = ground === 'air' ? height * M - AIR_DROP * MM : height * M;
    const { holder, y } = this.wheelHolders[k]!;
    holder.position.y = y + height * M;
    if (height !== this.heights[k]) {
      this.heights[k] = height;
      this.lifted(k, height);
    }
  }
}

/** A rim's profile that comes back along its inside, so it is no open sleeve from outside the car, mm. */
const RIM_CLOSED = (rim: number, half: number): Array<[number, number]> => [
  [rim - 16, half - 14], [rim - 16, -half + 14], [rim - 6, -half], [rim, -half], [rim - 10, -half + 14], [rim - 10, half - 14], [rim, half], [rim - 6, half], [rim - 16, half - 14],
];

/** A ramp over the road with the wheel on its flat top at y = 0, sloping down to the road ahead and behind, RAMP_M high. */
function rampGeometry(): THREE.BufferGeometry {
  const h = RAMP_M * 1000;
  const top = 130;
  const shape = new THREE.Shape();
  shape.moveTo(-(top + RAMP_SLOPE) * MM, -h * MM);
  shape.lineTo(-top * MM, 0);
  shape.lineTo(top * MM, 0);
  shape.lineTo((top + RAMP_SLOPE) * MM, -h * MM);
  shape.closePath();
  const g = extrude(shape, ROAD_W * MM);
  // The profile lies along the car, the width across it.
  g.translate(0, 0, (-ROAD_W / 2) * MM);
  g.rotateY(Math.PI / 2);
  return g;
}
