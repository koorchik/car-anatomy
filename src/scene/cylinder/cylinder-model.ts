// One cylinder cut open in front (the plan of the cylinder's inside, 3D): the back halves of the liner and the head with
// their cut faces, the valves that move, the plug, the piston, its rod and one crank throw, all to the engine's own
// dimensions, and between them the gas and the flame of a computed cycle (cylinder-gas.ts).
//
// Frame: the crank's axis is Z at y = 0 and the front is +Z, as in kinematics.ts; the bore's axis is x = z = 0. The core's
// axes (chamber.ts: z up from the deck, x along the ridge, y across it) turn into Z along the ridge, X across, Y up.
// The ridge lies along the crank, so the intake valves are on the left and the exhaust ones on the right.

import * as THREE from 'three';
import { chamberOf, pistonTravel, type Chamber } from '../../combustion/chamber.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder } from '../../combustion/cylinder.ts';
import type { Knock } from '../../combustion/knock.ts';
import { RAD_PER_DEG, type CrankDegrees, type Metres } from '../../shared/units.ts';
import { arrowHeadGeometry, Arrows, arrowShaftGeometry, overlayMaterial } from '../arrows.ts';
import { crankGeometry, pistonGeometry, rodGeometry, valveGeometry, zCylinder } from '../geometry.ts';
import { createMaterials, type EngineMaterials } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { GAS_FORCE, OVERLAY_WHITE } from '../palette.ts';
import { cutGlass, cutMetal } from './cut-metal.ts';
import { CylinderGas } from './cylinder-gas.ts';
import { DieselGas } from './diesel-gas.ts';
import { FuelMist, portNozzle, sideNozzle } from './fuel-mist.ts';
import { cutPiston, injectorMetal } from './diesel-metal.ts';
import type { FlameShape } from './flame-shape.ts';
import { CYLINDER_PARTS } from './parts.ts';
import type { CylinderMoment } from './moment.ts';
import { petrolInjector, prechamberCap } from './petrol-metal.ts';
import { UNITS } from './scale.ts';
import { pocketedCrown } from './pockets.ts';
import { DIESEL_ASIDE, HEAD, placeValves, portOf, type ValvePlace } from './valve-places.ts';

/** How the drawing goes where the core has no figure: of the bore, unless named otherwise. Physics reads none of it. */
const DRAWING = {
  /** The pin to the crown, of the stroke, and the skirt under the pin, as the engine models have them. */
  crown: 0.42,
  skirt: 0.34,
  liner: 0.075,
  stem: 0.86,
} as const;

/** Length of the force arrow for a bar of pressure on the piston, of the bore. */
const ARROW_PER_BAR = 0.011;

export interface CylinderFrame {
  moment: CylinderMoment;
  /** When the spark comes, from firing TDC. */
  spark: CrankDegrees;
  /** Of the cycle on show; none when left out. */
  knock?: Knock | null;
}

export class CylinderModel implements SceneModel<CylinderFrame> {
  readonly group = new THREE.Group();
  readonly parts = CYLINDER_PARTS;
  readonly chamber: Chamber;
  /** Y of the crank's axis in the group, and of the deck over the axis. */
  readonly axisY: number;
  readonly deckY: number;
  readonly piston = new THREE.Group();
  /** What the arrow stands for now, N, and its length. */
  arrowLength = 0;
  /** The gas, the flame, the dots of the charge: the part another model may take too. */
  readonly inside: CylinderGas | DieselGas;
  readonly cylinder: Cylinder;
  private readonly materials: EngineMaterials;
  private readonly rod: THREE.Mesh;
  private readonly crank: THREE.Mesh;
  private readonly pinToCrown: number;
  /** Where the force arrow starts under the crown: below a diesel's bowl, whose jets it would hide. */
  private readonly under: number;
  /** Between the crown and the deck at TDC, scene units. */
  private readonly gap: number;
  private readonly valves: ValvePlace[];
  private readonly valveMeshes: Array<{ mesh: THREE.InstancedMesh; places: ValvePlace[] }> = [];
  private readonly arrow: Arrows;
  /** Of a petrol engine: its fuel before it is vapour, and the metal that comes and goes with the setup. */
  readonly mist: FuelMist | null = null;
  private readonly fitted: { port: THREE.Object3D | null; direct: THREE.Object3D; cap: THREE.Object3D } | null = null;
  private readonly shell: Array<{ mesh: THREE.Mesh; solid: THREE.Material | THREE.Material[]; glass: THREE.Material | THREE.Material[] }> = [];
  private readonly shellOnly: THREE.Object3D[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly axis = new THREE.Vector3(0, 0, 1);

  /** A diesel's has a bowl in the piston, an injector in place of the plug and fuel in jets. A `carburettor` leaves the port without an injector. */
  constructor(cylinder: Cylinder, blockMaterial: 'aluminium' | 'iron', calm = false, diesel = false, carburettor = false) {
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
    // The room over the piston is under a flat crown, or most of it in a diesel's bowl: then the crown stands higher.
    this.inside = diesel ? new DieselGas(cylinder, { calm, cutWall: bore * DRAWING.liner }) : new CylinderGas(cylinder, { calm, cutWall: bore * DRAWING.liner });
    this.gap = this.inside instanceof DieselGas ? this.inside.bowl.squish : ch.gap * UNITS;
    this.under = this.inside instanceof DieselGas ? this.inside.bowl.depth + bore * 0.02 : 0;
    this.deckY = crank + rod + this.pinToCrown + this.gap;
    this.group.position.y = this.axisY;

    // Crank and rod reach far below what the page is about: the camera frames the chamber and the stroke.
    this.crank = tag(new THREE.Mesh(crankGeometry([{ angle: 0, z: 0, length: bore * 0.24 }], crank, bore * 0.22, bore * 0.27, counterweight, bore * 0.15, -bore * 0.62, bore * 0.62), this.materials.crank), 'crank');
    this.crank.castShadow = true;
    this.crank.userData.noFit = true;
    this.rod = tag(new THREE.Mesh(rodGeometry(rod, Math.max(bore * 0.31, crank * 0.58), bore * 0.17, bore * 0.225, bore * 0.115, bore * 0.2), this.materials.rod), 'rod');
    this.rod.castShadow = true;
    this.rod.userData.noFit = true;
    this.group.add(this.crank, this.rod);
    this.valves = placeValves(cylinder, ch, diesel ? DIESEL_ASIDE : undefined);
    if (this.inside instanceof DieselGas) {
      cutPiston(this.piston, this.inside.bowl, bore, this.pinToCrown, bore * DRAWING.skirt, this.materials, cutMetal());
      this.addPiston();
    } else this.buildPiston(bore);

    this.buildMetal(bore);
    this.buildValves();
    if (diesel) this.addToShell(injectorMetal(bore, ch.ridge * UNITS, this.materials));
    else {
      const cap = this.buildPlug(bore);
      this.mist = new FuelMist(this.valves, cylinder.intake, ch.radius * UNITS);
      this.mist.points.position.y = this.deckY;
      this.group.add(this.mist.points);
      const port = carburettor ? null : petrolInjector(portNozzle(this.valves, bore), bore * 0.055, bore * 0.62, 'cyl.port-injector', this.materials);
      const direct = petrolInjector(sideNozzle(this.valves, ch.radius * UNITS), bore * 0.045, bore * 0.6, 'cyl.direct-injector', this.materials);
      const both = new THREE.Group();
      both.add(direct, ...(port ? [port] : []));
      this.addToShell(both);
      this.fitted = { port, direct, cap };
      this.fit(false, false);
    }

    this.inside.group.position.y = this.deckY;
    this.group.add(this.inside.group);

    this.arrow = new Arrows(arrowShaftGeometry(), arrowHeadGeometry(), overlayMaterial(OVERLAY_WHITE), [GAS_FORCE], [bore * 0.022]);
    this.group.add(this.arrow.shafts, this.arrow.heads);
    this.setView('solid');
  }

  /** Of a petrol engine. */
  get flame(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    return (this.inside as CylinderGas).flame.mesh;
  }

  get shape(): FlameShape {
    return (this.inside as CylinderGas).flame.shape;
  }

  private buildPiston(bore: number): void {
    const { body, rings } = pistonGeometry(bore, this.pinToCrown, bore * DRAWING.skirt);
    // The core's crown is flat: the shallow dish of the engine models comes up level, or the gas would hang over it.
    const at = body.getAttribute('position') as THREE.BufferAttribute;
    const dish = this.pinToCrown - bore * 0.012;
    for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - dish) < 1e-5) at.setY(i, this.pinToCrown);
    // The engines' piston is wound inside out: its front is culled, and one looks through it at its far wall. Not here,
    // where the crown is what the gas pushes on.
    const faces = body.getIndex()!;
    for (let i = 0; i < faces.count; i += 3) {
      const b = faces.getX(i + 1);
      faces.setX(i + 1, faces.getX(i + 2));
      faces.setX(i + 2, b);
    }
    const edge = bore / 2 - 0.014;
    const crown = pocketedCrown(this.valves, this.gap, edge, this.pinToCrown);
    if (crown) {
      // The pockets' crown takes the place of the flat one.
      const flat = (i: number): boolean => at.getY(i) > this.pinToCrown - 1e-5 && Math.hypot(at.getX(i), at.getZ(i)) < edge + 1e-5;
      const kept: number[] = [];
      for (let i = 0; i < faces.count; i += 3) {
        const corners = [faces.getX(i), faces.getX(i + 1), faces.getX(i + 2)];
        if (!corners.every(flat)) kept.push(...corners);
      }
      body.setIndex(kept);
      const cut = tag(new THREE.Mesh(crown, this.materials.piston), 'piston');
      cut.receiveShadow = true;
      this.piston.add(cut);
    }
    // The lathe's seam goes to the back: its two edges are shaded apart.
    body.rotateY(Math.PI);
    body.computeVertexNormals();
    const solid = tag(new THREE.Mesh(body, this.materials.piston), 'piston');
    solid.castShadow = true;
    solid.receiveShadow = true;
    const pin = tag(new THREE.Mesh(zCylinder(bore * 0.115, bore * 0.78, 24), this.materials.pin), 'piston');
    this.piston.add(solid, tag(new THREE.Mesh(rings, this.materials.ring), 'piston'), pin);
    this.addPiston();
  }

  private addPiston(): void {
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
    const cut = cutMetal();
    const seen = cutGlass();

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
      this.addShell(tag(new THREE.Mesh(face), 'liner'), cut, seen);
    }

    // The head: its outline with the roof cut into it, and the ports of the valves that stand in its face.
    const slope = ch.ridge / ch.radius;
    const ridge = ch.ridge * UNITS;
    const half = R + bore * HEAD.side;
    const height = bore * HEAD.height;
    const outline = (ports: readonly ValvePlace[]): THREE.Shape => {
      const s = new THREE.Shape();
      const port = (side: -1 | 1): void => {
        const v = ports.find((p) => p.x * side > 0);
        if (v) cutPort(s, portOf(v, half, height), side);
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
      this.addShell(tag(new THREE.Mesh(geometry), 'head'), [isCut ? cut : materials.head, materials.head], [isCut ? seen : materials.blockGlass, materials.blockGlass]);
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

  /** Gives back the pre-chamber's cap, which only a setup with one shows. */
  private buildPlug(bore: number): THREE.Object3D {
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
    const cap = prechamberCap(r, seat, bore * 0.2, (ch.plugHeight + ch.gap) * UNITS);
    plug.add(steel, ceramic, cap);
    this.shellOnly.push(plug);
    this.group.add(plug);
    return cap;
  }

  private fit(direct: boolean, prechamber: boolean): void {
    const { fitted, mist } = this;
    if (!fitted || !mist) return;
    if (fitted.port) fitted.port.visible = !direct;
    fitted.direct.visible = direct;
    fitted.cap.visible = prechamber;
    mist.way = direct ? 'direct' : fitted.port ? 'port' : 'air';
  }

  /** On the deck, and gone with the head in the view of the mechanism. */
  private addToShell(part: THREE.Group): void {
    part.position.y = this.deckY;
    this.shellOnly.push(part);
    this.group.add(part);
  }

  /** Piston, rod, crank and the gas's floor at an angle; gives back the crown's height. */
  private turnTo(degrees: CrankDegrees): number {
    const { chamber: ch, deckY } = this;
    const angle = degrees * RAD_PER_DEG;
    const crank = ch.crank * UNITS;
    const crownY = deckY - this.gap - pistonTravel(ch, degrees) * UNITS;
    this.piston.position.y = crownY - this.pinToCrown;
    const pinX = crank * Math.sin(angle);
    const pinY = crank * Math.cos(angle);
    this.crank.rotation.z = -angle;
    this.rod.position.set(pinX, pinY, 0);
    this.rod.rotation.z = Math.atan2(pinX, this.piston.position.y - pinY);
    return crownY;
  }

  /** A new cycle, or the last one's record written over. */
  setCycle(record: CycleRecord, hole = 0 as Metres): void {
    if (this.inside instanceof DieselGas) this.inside.setCycle(record, hole);
    else this.inside.setCycle(record);
    if (this.mist) this.mist.intake = record.cylinder.intake;
    this.fit(record.operating.evaporation !== undefined, record.operating.prechamber === true);
  }

  /** The mechanism alone turns while there is no cycle to show yet. */
  idle(degrees: CrankDegrees): void {
    this.turnTo(degrees);
    this.inside.hide();
    if (this.mist) this.mist.points.visible = false;
    this.arrow.hide(0);
    this.arrow.commit();
  }

  update({ moment: m, spark, knock = null }: CylinderFrame): void {
    const crownY = this.turnTo(m.angle);
    this.moveValves(this.valveMeshes[0]!.mesh, this.valveMeshes[0]!.places, m.intakeLift * UNITS);
    this.moveValves(this.valveMeshes[1]!.mesh, this.valveMeshes[1]!.places, m.exhaustLift * UNITS);
    if (this.inside instanceof DieselGas) this.inside.update(m);
    else this.inside.update(m, spark, knock);
    this.mist?.update(m.angle, crownY - this.deckY, m.intakeLift * UNITS);

    this.arrowLength = arrowLength(m.force, this.cylinder);
    if (this.arrowLength > 0) this.arrow.set(0, 0, crownY - this.under, 0, 0, -this.arrowLength, 0);
    else this.arrow.hide(0);
    this.arrow.commit();
  }

  setView(view: ViewMode): void {
    const glass = view === 'xray';
    for (const part of this.shell) {
      part.mesh.visible = view !== 'mechanism';
      part.mesh.material = glass ? part.glass : part.solid;
      part.mesh.renderOrder = glass ? 2 : 0;
    }
    for (const part of this.shellOnly) part.visible = view !== 'mechanism';
    this.inside.heat.showLiner(view !== 'mechanism');
  }

  /**
   * What a close look at the chamber takes in, in the group's parent's frame: the roof, the gas round TDC and the crown.
   * `above` and `below` are how much over the deck and under it, in radii: more above stands the chamber lower.
   */
  chamberBox(above = 1.25, below = 0.95): THREE.Box3 {
    const R = this.chamber.radius * UNITS;
    const deck = this.group.position.y + this.deckY;
    return new THREE.Box3(new THREE.Vector3(-R, deck - below * R, -0.2 * R), new THREE.Vector3(R, deck + above * R, 0.2 * R));
  }

  /** The cylinder is shown cut, not taken apart. */
  setExplode(_amount: number): void {}

  setFailure(_part: string | null): void {}

  dispose(): void {
    this.inside.dispose();
    this.mist?.dispose();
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

/** Takes a valve's port out of the head's outline, which comes along the roof from the left. */
function cutPort(s: THREE.Shape, port: ReturnType<typeof portOf>, side: -1 | 1): void {
  const along = (p: (typeof port)['outer'], back: boolean): void => {
    const [a, b, c, d] = back ? [p[3], p[2], p[1], p[0]] : p;
    s.lineTo(...a);
    s.bezierCurveTo(...b, ...c, ...d);
  };
  along(side < 0 ? port.outer : port.inner, false);
  along(side < 0 ? port.inner : port.outer, true);
}
