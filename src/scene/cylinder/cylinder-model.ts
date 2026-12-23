// One cylinder cut open in front (the plan of the cylinder's inside, 3D): the back halves of the liner and the head with
// their cut faces, the valves that move, the plug, the piston, its rod and one crank throw, all to the engine's own
// dimensions, and between them the gas and the flame of a computed cycle.
//
// Frame: the crank's axis is Z at y = 0 and the front is +Z, as in kinematics.ts; the bore's axis is x = z = 0. The core's
// axes (chamber.ts: z up from the deck, x along the ridge, y across it) turn into Z along the ridge, X across, Y up.
// The ridge lies along the crank, so the intake valves are on the left and the exhaust ones on the right.

import * as THREE from 'three';
import { chamberOf, pistonTravel, RAY_COUNT, type Chamber } from '../../combustion/chamber.ts';
import type { Knock } from '../../combustion/knock.ts';
import type { Cylinder, ValveSet } from '../../combustion/cylinder.ts';
import { RAD_PER_DEG, type CrankDegrees, type Metres } from '../../shared/units.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, overlayMaterial } from '../arrows.ts';
import { crankGeometry, pistonGeometry, rodGeometry, valveGeometry, zCylinder } from '../geometry.ts';
import { createMaterials, glowTexture, type EngineMaterials } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { GAS_COLORS, GAS_FORCE, KNOCK_FLASH, OVERLAY_WHITE, SPARK } from '../palette.ts';
import { flameMaterial, GasVolume } from './gas-volume.ts';
import { FlameShape, flameTriangles } from './flame-shape.ts';
import { gasColor } from './gas-color.ts';
import { KnockFlash } from './knock-flash.ts';
import { flashAt } from './knock-ring.ts';
import { CYLINDER_PARTS } from './parts.ts';
import type { CylinderMoment } from './moment.ts';

/** Scene units in a metre: 1 unit is 100 mm. */
const UNITS = 10;

/** How the drawing goes where the core has no figure: of the bore, unless named otherwise. Physics reads none of it. */
const DRAWING = {
  /** The pin to the crown, of the stroke, and the skirt under the pin, as the engine models have them. */
  crown: 0.42,
  skirt: 0.34,
  liner: 0.075,
  head: 0.62,
  headSide: 0.2,
  stem: 0.98,
  /** Between two valve heads, m. */
  between: 0.0015,
  /** Two valves and a plug beside them: how far the valves stand back from it. */
  aside: 0.07,
} as const;

/** Length of the force arrow for a bar of pressure on the piston, of the bore. */
const ARROW_PER_BAR = 0.011;
/** Crank degrees the spark is seen for: the arc is over in a millisecond or two. */
const SPARK_SHOWN_DEG = 5;
/** The flame's surface gives way to the gas behind it as the last of the charge burns, of the charge. */
const FLAME_ENDS = 0.96;
/** Between these the burnt gas begins to glow and glows fully, kelvin. */
const GLOWS_K = [1300, 2200] as const;

export interface CylinderFrame {
  moment: CylinderMoment;
  /** When the spark comes, from firing TDC. */
  spark: CrankDegrees;
  /** Of the cycle on show; none when left out. */
  knock?: Knock | null;
}

interface ValvePlace {
  /** Seat's centre in the frame of the deck, scene units, and the lean of the stem from the bore's axis. */
  x: number;
  y: number;
  z: number;
  lean: number;
  radius: number;
  intake: boolean;
}

const smooth = (from: number, to: number, x: number): number => {
  const f = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return f * f * (3 - 2 * f);
};

/**
 * Where the valves of one side stand in the roof: their seats on its plane, side by side along the ridge. A head that
 * would leave the bore is drawn a little smaller.
 */
function placeValves(set: ValveSet, side: -1 | 1, ch: Chamber): ValvePlace[] {
  const slope = ch.ridge / ch.radius;
  const lean = Math.atan(slope);
  const places: ValvePlace[] = [];
  let d = set.diameter as number;
  const gap = DRAWING.between;
  const across = (): number => (d / 2) * Math.cos(lean) + gap / 2;
  const along = (i: number): number => (i - (set.count - 1) / 2) * (d + gap) - (ch.plugOffset > 0 ? DRAWING.aside * 2 * ch.radius : 0);
  const outmost = (): number => Math.hypot(across(), Math.max(Math.abs(along(0)), Math.abs(along(set.count - 1)))) + d / 2;
  while (outmost() > ch.radius - 0.0004 && d > 0.004) d *= 0.985;
  for (let i = 0; i < set.count; i++) {
    const x = side * across();
    places.push({ x: x * UNITS, y: (ch.ridge - slope * Math.abs(x)) * UNITS, z: along(i) * UNITS, lean: -side * lean, radius: (d / 2) * UNITS, intake: side < 0 });
  }
  return places;
}

export class CylinderModel implements SceneModel<CylinderFrame> {
  readonly group = new THREE.Group();
  readonly parts = CYLINDER_PARTS;
  readonly chamber: Chamber;
  /** Y of the crank's axis in the group, and of the deck over the axis. */
  readonly axisY: number;
  readonly deckY: number;
  readonly piston = new THREE.Group();
  readonly shape = new FlameShape();
  /** What the arrow stands for now, N, and its length. */
  arrowLength = 0;
  readonly flame: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly cylinder: Cylinder;
  private readonly materials: EngineMaterials;
  private readonly rod: THREE.Mesh;
  private readonly crank: THREE.Mesh;
  private readonly pinToCrown: number;
  private readonly valves: ValvePlace[];
  private readonly valveMeshes: Array<{ mesh: THREE.InstancedMesh; places: ValvePlace[] }> = [];
  private readonly gas: GasVolume;
  private readonly flameColor = new THREE.Color();
  private readonly spare = new THREE.Color();
  private readonly spark: THREE.Sprite;
  private readonly light: THREE.PointLight;
  private readonly arrow: Arrows;
  private readonly flash: KnockFlash;
  private readonly flashColor = new THREE.Color(KNOCK_FLASH);
  private readonly shell: Array<{ mesh: THREE.Mesh; solid: THREE.Material | THREE.Material[]; glass: THREE.Material | THREE.Material[] }> = [];
  private readonly shellOnly: THREE.Object3D[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly axis = new THREE.Vector3(0, 0, 1);

  constructor(cylinder: Cylinder, blockMaterial: 'aluminium' | 'iron') {
    this.cylinder = cylinder;
    const ch = chamberOf(cylinder);
    this.chamber = ch;
    this.materials = createMaterials('#22313a', blockMaterial);
    const bore = cylinder.bore * UNITS;
    const crank = ch.crank * UNITS;
    const rod = ch.rod * UNITS;
    this.pinToCrown = 2 * crank * DRAWING.crown;
    const counterweight = crank + bore * 0.3;
    this.axisY = Math.max(counterweight, crank + bore * 0.31) + 0.02;
    this.deckY = crank + rod + this.pinToCrown + ch.gap * UNITS;
    this.group.position.y = this.axisY;

    // Crank and rod reach far below what the page is about: the camera frames the chamber and the stroke.
    this.crank = tag(new THREE.Mesh(crankGeometry([{ angle: 0, z: 0, length: bore * 0.24 }], crank, bore * 0.22, bore * 0.27, counterweight, bore * 0.15, -bore * 0.62, bore * 0.62), this.materials.crank), 'crank');
    this.crank.castShadow = true;
    this.crank.userData.noFit = true;
    this.rod = tag(new THREE.Mesh(rodGeometry(rod, Math.max(bore * 0.31, crank * 0.58), bore * 0.17, bore * 0.225, bore * 0.115, bore * 0.2), this.materials.rod), 'rod');
    this.rod.castShadow = true;
    this.rod.userData.noFit = true;
    this.group.add(this.crank, this.rod);
    this.buildPiston(bore);

    this.valves = [...placeValves(cylinder.intake, -1, ch), ...placeValves(cylinder.exhaust, 1, ch)];
    this.buildMetal(bore);
    this.buildValves();
    this.buildPlug(bore);

    this.gas = new GasVolume({ radius: ch.radius * UNITS - 0.003, ridge: ch.ridge * UNITS, slope: ch.ridge / ch.radius });
    tag(this.gas.mesh, 'cyl.gas');
    const deck = new THREE.Group();
    deck.position.y = this.deckY;
    deck.add(this.gas.mesh);
    this.group.add(deck);

    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['front', 1]] as const) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(RAY_COUNT * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setIndex(new THREE.BufferAttribute(flameTriangles(), 1));
    geometry.boundingBox = new THREE.Box3();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), cylinder.bore * UNITS * 2);
    this.flame = tag(new THREE.Mesh(geometry, flameMaterial(this.flameColor, new THREE.Color(GAS_COLORS.flash))), 'cyl.flame');
    this.flame.position.set(0, ch.plugHeight * UNITS, ch.plugOffset * UNITS);
    this.flame.renderOrder = 4;
    this.flame.frustumCulled = false;
    deck.add(this.flame);

    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: SPARK.plug, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    this.spark.position.copy(this.flame.position);
    this.spark.scale.setScalar(bore * 0.42);
    this.spark.renderOrder = 6;
    this.spark.userData.noFit = true;
    this.spark.raycast = () => {};
    this.light = new THREE.PointLight(GAS_COLORS.flame, 0, bore * 4, 2);
    this.light.position.set(0, -0.02, bore * 0.1);
    this.flash = new KnockFlash(ch.radius * UNITS);
    deck.add(this.spark, this.light, this.flash.points);

    this.arrow = new Arrows(arrowShaftGeometry(), arrowHeadGeometry(), overlayMaterial(OVERLAY_WHITE), [GAS_FORCE], [bore * 0.022]);
    this.group.add(this.arrow.shafts, this.arrow.heads);
    this.setView('solid');
  }

  private buildPiston(bore: number): void {
    const { body, rings } = pistonGeometry(bore, this.pinToCrown, bore * DRAWING.skirt);
    // The core's crown is flat: the shallow dish of the engine models comes up level, or the gas would hang over it.
    const at = body.getAttribute('position') as THREE.BufferAttribute;
    const dish = this.pinToCrown - bore * 0.012;
    for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - dish) < 1e-5) at.setY(i, this.pinToCrown);
    body.computeVertexNormals();
    const solid = tag(new THREE.Mesh(body, this.materials.piston), 'piston');
    solid.castShadow = true;
    solid.receiveShadow = true;
    const pin = tag(new THREE.Mesh(zCylinder(bore * 0.115, bore * 0.78, 24), this.materials.pin), 'piston');
    this.piston.add(solid, tag(new THREE.Mesh(rings, this.materials.ring), 'piston'), pin);
    // Its box is the crown's highest way: framing must not depend on where the piston happens to stand.
    this.piston.traverse((o) => {
      o.userData.noFit = true;
    });
    this.group.add(this.piston);
  }

  /** The back halves of the liner and the head. The head is cut through the valves behind the bore's middle. */
  private buildMetal(bore: number): void {
    const { materials, chamber: ch } = this;
    const R = ch.radius * UNITS;
    const wall = bore * DRAWING.liner;
    const deck = this.deckY;
    const cut = new THREE.MeshStandardMaterial({ color: '#c4573a', metalness: 0.15, roughness: 0.75 });
    const cutGlass = new THREE.MeshStandardMaterial({ color: '#c4573a', metalness: 0.1, roughness: 0.7, transparent: true, opacity: 0.55, depthWrite: false });

    // The liner: half a ring standing on end, open to the front.
    const bottom = deck - (2 * ch.crank * UNITS + this.pinToCrown + bore * DRAWING.skirt * 0.75);
    const ring = new THREE.Shape();
    ring.absarc(0, 0, R + wall, 0, Math.PI, false);
    ring.absarc(0, 0, R, Math.PI, 0, true);
    ring.closePath();
    const liner = new THREE.ExtrudeGeometry(ring, { depth: deck - bottom, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, bottom, 0);
    this.addShell(tag(new THREE.Mesh(liner), 'liner'), materials.block, materials.linerGlass);
    for (const side of [-1, 1]) {
      const face = new THREE.PlaneGeometry(wall, deck - bottom).translate(side * (R + wall / 2), (deck + bottom) / 2, 0.002);
      this.addShell(tag(new THREE.Mesh(face), 'liner'), cut, cutGlass);
    }

    // The head: its outline with the roof cut into it, and the ports of the valves that stand in its face.
    const slope = ch.ridge / ch.radius;
    const ridge = ch.ridge * UNITS;
    const half = R + bore * DRAWING.headSide;
    const height = bore * DRAWING.head;
    const outline = (ports: readonly ValvePlace[]): THREE.Shape => {
      const s = new THREE.Shape();
      const port = (side: -1 | 1): void => {
        const v = ports.find((p) => p.x * side > 0);
        if (v) cutPort(s, v, half, height);
      };
      s.moveTo(-half, 0);
      s.lineTo(-R, 0);
      port(-1);
      s.lineTo(0, ridge);
      port(1);
      s.lineTo(R, 0);
      s.lineTo(half, 0);
      s.lineTo(half, height);
      s.lineTo(-half, height);
      s.closePath();
      return s;
    };
    const rearmost = Math.min(...this.valves.map((v) => v.z));
    const inFace = this.valves.filter((v) => v.z < rearmost + bore * 0.1);
    const portDepth = Math.max(...inFace.map((v) => v.radius)) * 0.82;
    const back = R + wall + rearmost - portDepth;
    // The hinder piece shows only through the ports, as their far wall: cast metal, not a cut.
    const pieces: Array<[THREE.Shape, number, number, boolean]> = [
      [outline(inFace), rearmost, portDepth, true],
      [outline([]), rearmost - portDepth, Math.max(0.05, back), false],
    ];
    for (const [shape, z, depth, isCut] of pieces) {
      const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 }).translate(0, deck, z - depth);
      this.addShell(tag(new THREE.Mesh(geometry), 'head'), [isCut ? cut : materials.head, materials.head], [isCut ? cutGlass : materials.blockGlass, materials.blockGlass]);
    }

    // Behind the roof the bore's own wall goes on up to it.
    const strip: number[] = [];
    const index: number[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps;
      const x = -R * Math.cos(a);
      const z = -R * Math.sin(a);
      strip.push(x, deck, z, x, deck + ridge - slope * Math.abs(x), z);
      if (i < steps) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    }
    const wallAbove = new THREE.BufferGeometry();
    wallAbove.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    wallAbove.setIndex(index);
    wallAbove.computeVertexNormals();
    const inside = materials.head.clone();
    inside.side = THREE.DoubleSide;
    this.addShell(tag(new THREE.Mesh(wallAbove), 'head'), inside, materials.linerGlass);
  }

  private addShell(mesh: THREE.Mesh, solid: THREE.Material | THREE.Material[], glass: THREE.Material | THREE.Material[]): void {
    mesh.material = solid;
    mesh.receiveShadow = true;
    this.shell.push({ mesh, solid, glass });
    this.group.add(mesh);
  }

  private buildValves(): void {
    const { materials, cylinder } = this;
    const bore = cylinder.bore * UNITS;
    for (const intake of [true, false]) {
      const places = this.valves.filter((v) => v.intake === intake);
      const geometry = valveGeometry(places[0]!.radius, bore * 0.034, bore * DRAWING.stem);
      const mesh = tag(new THREE.InstancedMesh(geometry, intake ? materials.valveIntake : materials.valveExhaust, places.length), intake ? 'valveIn' : 'valveEx');
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.valveMeshes.push({ mesh, places });
      this.group.add(mesh);
      this.moveValves(mesh, places, 0);
    }
  }

  private moveValves(mesh: THREE.InstancedMesh, places: ValvePlace[], lift: number): void {
    for (let i = 0; i < places.length; i++) {
      const v = places[i]!;
      // The stem leans away from the ridge; the valve opens along it, down into the chamber.
      this.at.set(v.x + Math.sin(v.lean) * lift, this.deckY + v.y - Math.cos(v.lean) * lift, v.z);
      this.turn.setFromAxisAngle(this.axis, v.lean);
      mesh.setMatrixAt(i, this.matrix.compose(this.at, this.turn, this.size));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private buildPlug(bore: number): void {
    const { chamber: ch, materials } = this;
    // A 14 mm thread, less where the valves leave no room for one.
    const r = Math.min(0.07, bore * 0.075);
    const lathe = (points: Array<[number, number]>): THREE.LatheGeometry => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24);
    const seat = ch.ridge * UNITS - ch.plugHeight * UNITS;
    const plug = new THREE.Group();
    plug.position.set(0, this.deckY + ch.plugHeight * UNITS, ch.plugOffset * UNITS);
    const steel = tag(new THREE.Mesh(lathe([[0.02, seat], [r, seat], [r, bore * 0.24], [r * 1.35, bore * 0.24], [r * 1.35, bore * 0.32], [r * 0.8, bore * 0.34], [0.02, bore * 0.34]]), materials.pin), 'cyl.plug');
    const ceramic = tag(new THREE.Mesh(lathe([[0, 0.004], [0.012, 0.004], [0.012, seat * 0.7], [r * 0.42, seat], [r * 0.66, bore * 0.34], [r * 0.6, bore * 0.6], [r * 0.34, bore * 0.62], [r * 0.34, bore * 0.68], [0, bore * 0.68]]), new THREE.MeshStandardMaterial({ color: '#e9e6dc', roughness: 0.4 })), 'cyl.plug');
    steel.castShadow = true;
    plug.add(steel, ceramic);
    this.shellOnly.push(plug);
    this.group.add(plug);
  }

  /** Piston, rod, crank and the gas's floor at an angle; gives back the crown's height. */
  private turnTo(degrees: CrankDegrees): number {
    const { chamber: ch, deckY } = this;
    const angle = degrees * RAD_PER_DEG;
    const crank = ch.crank * UNITS;
    const crownY = deckY - (ch.gap + pistonTravel(ch, degrees)) * UNITS;
    this.piston.position.y = crownY - this.pinToCrown;
    const pinX = crank * Math.sin(angle);
    const pinY = crank * Math.cos(angle);
    this.crank.rotation.z = -angle;
    this.rod.position.set(pinX, pinY, 0);
    this.rod.rotation.z = Math.atan2(pinX, this.piston.position.y - pinY);
    return crownY;
  }

  /** The mechanism alone turns while there is no cycle to show yet. */
  idle(degrees: CrankDegrees): void {
    this.turnTo(degrees);
    this.gas.mesh.visible = false;
    this.flame.visible = false;
    this.spark.visible = false;
    this.light.intensity = 0;
    this.flash.set(null, degrees, 0);
    this.arrow.hide(0);
    this.arrow.commit();
  }

  update({ moment: m, spark, knock = null }: CylinderFrame): void {
    const travel = pistonTravel(this.chamber, m.angle);
    const crownY = this.turnTo(m.angle);
    this.gas.mesh.visible = true;
    this.moveValves(this.valveMeshes[0]!.mesh, this.valveMeshes[0]!.places, m.intakeLift * UNITS);
    this.moveValves(this.valveMeshes[1]!.mesh, this.valveMeshes[1]!.places, m.exhaustLift * UNITS);
    this.updateGas(m, crownY, knock);
    this.flash.set(knock, m.angle, (crownY - this.deckY) / 2);
    this.updateFlame(m, travel);

    // The spark stands for a few degrees after it comes; the flame is still a point then.
    const since = (((m.angle - spark) % 720) + 720) % 720;
    this.spark.visible = since < SPARK_SHOWN_DEG;
    this.spark.material.opacity = 1 - 0.6 * (since / SPARK_SHOWN_DEG);

    this.arrowLength = arrowLength(m.force, this.cylinder);
    if (this.arrowLength > 0) this.arrow.set(0, 0, crownY, 0, 0, -this.arrowLength, 0);
    else this.arrow.hide(0);
    this.arrow.commit();
  }

  private updateGas(m: CylinderMoment, crownY: number, knock: Knock | null): void {
    // What the flame has not reached is the fresh charge; once the last of it burns, all the gas is the burnt one.
    const done = m.flameRadius > 0 ? smooth(FLAME_ENDS, 1, m.burnt) : 1;
    gasColor(m.freshTemperature, this.gas.tint);
    if (done > 0) this.gas.tint.lerp(gasColor(m.burntTemperature, this.spare), done);
    // What the flame has not reached is what lights by itself in a knock: all of it whitens, not only its edge.
    const flash = flashAt(knock, m.angle);
    if (flash > 0) this.gas.tint.lerp(this.flashColor, 0.85 * flash * (1 - done));
    // Denser gas is drawn denser, though far less than by its mass: pressed twenty times it would be a wall.
    // Very hot gas glows on top of that. All of it goes by the gas's own state, so nothing jumps when the valves open.
    const kelvin = m.freshTemperature + (m.burntTemperature - m.freshTemperature) * done;
    const pressed = Math.sqrt(m.pressure / 1e5 / (kelvin / 300));
    this.gas.set(crownY - this.deckY, Math.min(2.2, 0.45 + 0.42 * pressed) + 1.1 * smooth(GLOWS_K[0], GLOWS_K[1], kelvin));
  }

  private updateFlame(m: CylinderMoment, travel: Metres): void {
    const share = 1 - smooth(FLAME_ENDS, 1, m.burnt);
    const shown = m.flameRadius > 0;
    this.flame.visible = shown && share > 0;
    this.light.intensity = 0;
    if (!shown) return;
    const { shape } = this;
    shape.set(this.chamber, travel, m.flameRadius, m.volume);
    const geometry = this.flame.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const front = geometry.getAttribute('front') as THREE.BufferAttribute;
    const p = position.array as Float32Array;
    for (let i = 0; i < RAY_COUNT; i++) {
      // The core's y across the ridge is X, its z up is Y, and its x along the ridge is Z: a turn, not a mirror.
      p[i * 3] = shape.points[i * 3 + 1]! * UNITS;
      p[i * 3 + 1] = shape.points[i * 3 + 2]! * UNITS;
      p[i * 3 + 2] = shape.points[i * 3]! * UNITS;
    }
    writeNormals(p, normal.array as Float32Array, flameTriangles());
    (front.array as Float32Array).set(shape.free);
    position.needsUpdate = true;
    normal.needsUpdate = true;
    front.needsUpdate = true;
    gasColor(m.burntTemperature, this.flameColor);
    const u = this.flame.material.uniforms;
    u.burning!.value = 1 - smooth(0.85, 0.99, m.burnt);
    u.opacity!.value = share;
    this.light.color.copy(this.flameColor);
    this.light.intensity = 1.6 * Math.min(1, m.flameRadius / this.chamber.radius) * share;
  }

  setView(view: ViewMode): void {
    const glass = view === 'xray';
    for (const part of this.shell) {
      part.mesh.visible = view !== 'mechanism';
      part.mesh.material = glass ? part.glass : part.solid;
      part.mesh.renderOrder = glass ? 2 : 0;
    }
    for (const part of this.shellOnly) part.visible = view !== 'mechanism';
  }

  /** The cylinder is shown cut, not taken apart. */
  setExplode(_amount: number): void {}

  setFailure(_part: string | null): void {}

  dispose(): void {
    this.arrow.dispose();
    for (const part of this.shell) {
      for (const material of [part.solid, part.glass].flat()) material.dispose();
    }
    disposeTree(this.group);
  }
}

/** Length of the arrow for a force on this piston, scene units: 0 when the gas pulls the piston up instead. */
export const arrowLength = (force: number, c: Cylinder): number => {
  const bar = force / (Math.PI * (c.bore / 2) ** 2) / 1e5;
  return Math.max(0, bar) * ARROW_PER_BAR * c.bore * UNITS;
};

/**
 * Takes a valve's port out of the head's outline, which comes along the roof from the left: up behind the seat, out
 * towards the side and back.
 */
function cutPort(s: THREE.Shape, v: ValvePlace, half: number, height: number): void {
  const side = v.x < 0 ? -1 : 1;
  const w = v.radius * 0.9;
  const sin = Math.sin(Math.abs(v.lean));
  const cos = Math.cos(v.lean);
  // `a` runs outwards along the seat's plane, `u` up along the stem.
  const at = (a: number, u: number): [number, number] => [v.x + side * (cos * a + sin * u), v.y - sin * a + cos * u];
  const end = side * half * 0.94;
  const top = height * 0.74;
  const low = height * 0.4;
  const inner = at(-w, height * 0.52);
  const outer = at(w, height * 0.16);
  if (side < 0) {
    s.lineTo(...at(w, 0));
    s.bezierCurveTo(...outer, end * 0.86, low, end, low);
    s.lineTo(end, top);
    s.bezierCurveTo(end * 0.62, top, ...inner, ...at(-w, 0));
  } else {
    s.lineTo(...at(-w, 0));
    s.bezierCurveTo(...inner, end * 0.62, top, end, top);
    s.lineTo(end, low);
    s.bezierCurveTo(end * 0.86, low, ...outer, ...at(w, 0));
  }
}

/** Smooth normals of a closed surface that moves every frame, without making anything. */
function writeNormals(p: Float32Array, n: Float32Array, faces: Uint16Array): void {
  n.fill(0);
  for (let k = 0; k < faces.length; k += 3) {
    const a = faces[k]! * 3;
    const b = faces[k + 1]! * 3;
    const c = faces[k + 2]! * 3;
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    n[a] = n[a]! + x;
    n[a + 1] = n[a + 1]! + y;
    n[a + 2] = n[a + 2]! + z;
    n[b] = n[b]! + x;
    n[b + 1] = n[b + 1]! + y;
    n[b + 2] = n[b + 2]! + z;
    n[c] = n[c]! + x;
    n[c + 1] = n[c + 1]! + y;
    n[c + 2] = n[c + 2]! + z;
  }
  for (let i = 0; i < n.length; i += 3) {
    const long = Math.sqrt(n[i]! * n[i]! + n[i + 1]! * n[i + 1]! + n[i + 2]! * n[i + 2]!) || 1;
    n[i] = n[i]! / long;
    n[i + 1] = n[i + 1]! / long;
    n[i + 2] = n[i + 2]! / long;
  }
}
