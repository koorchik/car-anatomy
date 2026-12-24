// The brake hydraulics in 3D (brakes plan, 3D → hydraulics): the pedal in its bracket, the servo (vacuum with its
// diaphragm, a motor with gears, one in the line of a single circuit, or none), the tandem master cylinder under its
// reservoir, the lines of the two circuits to the four brakes, and the modulator with an inlet and an outlet valve for
// each wheel and the return pump. By wire the pedal presses a simulator, and the modulator's accumulator the wheels.
//
// A SceneModel<HydraulicsFrame>. The frame is what the core says (src/brakes/hydraulics.ts): the model works out
// nothing about pressure. The pedal, the pushrod and both pistons move by the strokes of the state in their true size,
// so each chamber loses the very volume its circuit takes; only the valves' stems move VALVE_TRAVEL, many times more
// than in life. Where things stand is hydraulics-layout.ts, their solids are hydraulics-geometry.ts, and the lines with
// what can be wrong in them brake-lines.ts.
//
// The brakes themselves are models of their own (corner-brake.ts, drum-brake.ts): `seat` puts one at the end of its
// line. The cut takes away the shells' half towards −X. Nothing is allocated in a frame.

import * as THREE from 'three';
import { ATMOSPHERE, boosterKnee, servoInput, type HydraulicFaults, type HydraulicState } from '../../brakes/hydraulics.ts';
import type { BrakeSpec, CircuitIndex } from '../../brakes/spec.ts';
import type { Rad, S } from '../../brakes/units.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { MM } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import { disposeTree, markDamaged, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { BRAKE_CIRCUIT, BRAKE_FLUID, BRAKE_VALVE, HIGHLIGHT, SERVO_AIR } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { CoilSpring } from '../suspension/geometry.ts';
import { lineMaterial, sweep, type LineMaterial } from './brake-lines.ts';
import { FULL_PRESSURE_PA } from './corner-brake.ts';
import * as solid from './hydraulics-geometry.ts';
import { faultWheel, hydraulicsLayout, lineLengthOf, wheelsOf, type HydraulicsLayout, type LinePiece, type Placement, type ServoLayout } from './hydraulics-layout.ts';
import { hydraulicParts } from './hydraulic-parts.ts';
import { M_TO_SCENE } from './layout.ts';
import type { PartKey } from '../part-keys.ts';

/** What the modulator's valves and pump are doing. */
export interface ValveFrame {
  /** 0 shut … 1 open, by the wheels' slots. */
  inlets: ArrayLike<number>;
  outlets: ArrayLike<number>;
  /** How far the pump's shaft has turned. */
  pump: Rad;
}

export interface HydraulicsFrame {
  state: Readonly<HydraulicState>;
  faults: Readonly<HydraulicFaults>;
  /** Pressure at each wheel where the modulator holds it off its circuit's, Pa; null: as the state has it. */
  wheelPa: ArrayLike<number> | null;
  /** Null: nothing asked of the modulator, so the inlets stand open and the outlets shut. */
  valves: ValveFrame | null;
  /** The part of faults.airM3 that is vapour, by the wheel whose brake boiled it, m³ at the atmosphere's pressure; null: all of it is air. */
  vapourM3: ArrayLike<number> | null;
  /** Any running clock: the drops of a leak fall by it. */
  time: S;
}

const mm = (millimetres: number): number => millimetres * MM;
const DROPS = 6;
const BREAK = 0.2;
/** How deep the tank stands full, as a share of its height, and what is left of a circuit's half when its line broke. */
const LEVEL = { full: 0.62, leaked: 0.1 } as const;
/** A spindle's lead: how far it goes in a turn of its nut. */
const SPINDLE_LEAD = mm(12);
const SLAVE = { rest: mm(34), piston: mm(18) } as const;
const SIMULATOR = { rest: mm(12), piston: mm(14) } as const;
/** Channels of a circuit's line (brake-lines.ts). */
const CH = { master: 0, circuit: 1, wheels: 2, back: 4 } as const;

const COLOUR = {
  steel: '#8d9093',
  zinc: '#b7b39a',
  black: '#24282b',
  can: '#5a656b',
  aluminium: '#b9bcbe',
  iron: '#6d7276',
  paint: '#4a5358',
  rubber: '#3a3633',
  brass: '#c2a15a',
  tank: '#efe9d6',
} as const;

type PieceName =
  | 'box' | 'pedal' | 'pushrod' | 'servo' | 'plate' | 'diaphragm' | 'air' | 'servo-spring' | 'gear' | 'rotor' | 'master' | 'tank'
  | 'cap' | 'tank-fluid' | 'pistons' | 'fluid' | 'springs' | 'simulator' | 'slave' | 'lines' | 'fittings' | 'block' | 'motor'
  | 'accumulator' | 'coils' | 'stems' | 'pump' | 'drops';

/** Where a piece goes when the system is taken apart: the pedal back, the tank up, the modulator's halves aside. The lines stay. */
const APART: Partial<Readonly<Record<PieceName, readonly [x: number, y: number, z: number]>>> = {
  box: [0, 0, -1.2],
  pedal: [0, 0, -2.6],
  pushrod: [0, 0, -1.9],
  servo: [1.6, 0.6, 0],
  plate: [0, 0, -0.5],
  diaphragm: [0, 0, 0.4],
  'servo-spring': [0, 0, 0.9],
  rotor: [0, 0, 0.6],
  master: [1.6, 0, 0.6],
  tank: [0, 1.3, 0.4],
  cap: [0, 2, 0.4],
  'tank-fluid': [0, 1.3, 0.4],
  simulator: [1.6, 0, 0.6],
  slave: [1.6, 0.6, 0],
  motor: [1.2, 0, 0],
  accumulator: [0, 0, 1],
  coils: [-0.6, 0, 0],
  stems: [-0.25, 0, 0],
  pump: [0.5, 0, 0],
};

/** What stands inside a shell: drawn only where the view opens it. */
const INSIDE: ReadonlySet<PieceName> = new Set(['plate', 'diaphragm', 'air', 'servo-spring', 'gear', 'rotor', 'pistons', 'fluid', 'springs', 'stems', 'pump']);
/** What the mechanism view leaves out. */
const OUTSIDE: ReadonlySet<PieceName> = new Set(['box', 'servo', 'master', 'tank', 'cap', 'simulator', 'slave', 'block', 'fittings']);

interface Shelled {
  mesh: THREE.Mesh;
  whole: THREE.BufferGeometry;
  half: THREE.BufferGeometry;
  solid: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  /** The modulator's block opens as glass, for its drillings run across any cut. */
  glassWhenCut: boolean;
}

/** An instanced material that glows in each instance's own colour by its own aLit, 0–1. */
function litMaterial(look: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(look);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLit;\nvarying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLit * 0.75;');
  };
  material.customProgramCacheKey = () => 'brake-lit';
  return material;
}

/** Instances that each have a colour between two and a light of their own. */
class LitSet {
  readonly mesh: THREE.InstancedMesh;
  private readonly lit: THREE.InstancedBufferAttribute;
  private readonly colour = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aLit', this.lit);
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.colour.set('#ffffff'));
  }

  light(i: number, from: THREE.Color, to: THREE.Color, share: number): void {
    this.mesh.setColorAt(i, this.colour.lerpColors(from, to, share));
    this.lit.setX(i, share);
    this.mesh.instanceColor!.needsUpdate = true;
    this.lit.needsUpdate = true;
  }
}

/** A circuit's line as drawn: its material's numbers and where its two wheels' stretches are. */
interface DrawnCircuit {
  look: LineMaterial;
  wheels: readonly [number, number];
  /** The wheel whose line breaks, where along it, and that point. */
  gap: { wheel: number; along: number; at: THREE.Vector3 };
}

/** Where a pipe breaks: on its longest straight run, nearer the start, where no brake stands in front of it. */
function straightest(piece: LinePiece): { along: number; at: THREE.Vector3 } {
  let [along, best, where] = [0, 0, 0];
  const at = new THREE.Vector3();
  for (let i = 1; i < piece.points.length && along < piece.pipeLength - 1e-6; i++) {
    const [a, b] = [piece.points[i - 1]!, piece.points[i]!];
    const long = a.distanceTo(b);
    if (long > best) {
      best = long;
      where = along + BREAK * long;
      at.lerpVectors(a, b, BREAK);
    }
    along += long;
  }
  return { along: where, at };
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** How bright a pressure is drawn: the same in the lines, the cylinders and the callipers. */
const litBy = (pressure: number): number => clamp01(pressure / FULL_PRESSURE_PA);

export interface HydraulicsOptions {
  spec: BrakeSpec;
  placement: Placement;
}

export class HydraulicsModel implements SceneModel<HydraulicsFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary;
  readonly layout: HydraulicsLayout;
  private readonly spec: BrakeSpec;
  private readonly pieces = new Map<PieceName, THREE.Object3D[]>();
  /** Where each object stands assembled, with its travel. */
  private readonly rest = new Map<THREE.Object3D, THREE.Vector3>();
  private readonly placed: Array<{ mesh: THREE.Object3D; at: THREE.Vector3; away: readonly [x: number, y: number, z: number] }> = [];
  private readonly shells: Shelled[] = [];
  private readonly casters: THREE.Mesh[] = [];
  private readonly orders = new Map<THREE.Object3D, number>();
  private readonly circuits: DrawnCircuit[] = [];
  private readonly pedal: THREE.Mesh;
  private readonly rod: THREE.Mesh;
  private readonly pistons: THREE.InstancedMesh;
  private readonly fluid: LitSet;
  private readonly tankSize: solid.TankLayout;
  private readonly tankFluid: THREE.InstancedMesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly masterSprings: Array<{ coil: CoilSpring; mesh: THREE.Mesh }>;
  private servo: { layout: ServoLayout; at: THREE.Vector3; plate: THREE.Mesh; diaphragm: solid.Diaphragm; air: THREE.Mesh; airLook: THREE.MeshStandardMaterial; coil: CoilSpring; spring: THREE.Mesh } | null = null;
  private electric: { gear: THREE.Mesh; rotor: THREE.Mesh; spindle: THREE.Mesh } | null = null;
  private simulatorSpring: { coil: CoilSpring; mesh: THREE.Mesh } | null = null;
  private modulator: { coils: LitSet; stems: THREE.InstancedMesh; shaft: THREE.Mesh; plungers: THREE.InstancedMesh } | null = null;
  private readonly chamberColours = BRAKE_CIRCUIT.map((c) => ({ still: new THREE.Color(c.still), pressed: new THREE.Color(c.pressed) }));
  private readonly coilOff = new THREE.Color(BRAKE_VALVE.off);
  private readonly coilOn = new THREE.Color(BRAKE_VALVE.on);
  private readonly m = new THREE.Matrix4();
  private view: ViewMode = 'solid';
  private cut = false;
  private apart = 0;
  private leaks = false;
  private assists = false;
  private failures: Array<() => void> = [];
  private highlights: Array<() => void> = [];
  private readonly ghostBase = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();

  constructor({ spec, placement }: HydraulicsOptions) {
    this.spec = spec;
    const l = (this.layout = hydraulicsLayout(spec, placement));
    this.parts = hydraulicParts(spec);
    const { unit } = placement;
    const steel = this.look(COLOUR.steel, 0.9, 0.35);

    // ---- The pedal and its rod ----
    this.add('box', tag(new THREE.Mesh(solid.pedalBox(l.pedal, l.servo || l.electric ? mm(28) : mm(20)), this.look(COLOUR.paint, 0.5, 0.6)), 'brk.pedal-box'), unit);
    this.pedal = this.add('pedal', tag(new THREE.Mesh(solid.pedalArm(l.pedal), this.look(COLOUR.can, 0.55, 0.45)), 'brk.pedal'), unit.clone().add(new THREE.Vector3(0, ...l.pedal.pivot)));
    this.rod = this.add('pushrod', tag(new THREE.Mesh(solid.pushrod(this.rodLength()), steel), 'brk.pushrod'), unit);

    // ---- The servo ----
    const shell = l.servo ?? l.lineServo?.shell;
    if (shell) {
      const at = l.lineServo ? l.lineServo.from : unit;
      const tip = l.lineServo ? shell.depth + SLAVE.rest : l.master.pistons[0];
      this.addShell('servo', l.lineServo ? 'brk.line-booster' : 'brk.booster', solid.servoShell(shell, l.lineServo ? mm(6) : l.master.outer + mm(3)), COLOUR.can, 0.5, 0.45, at);
      const plate = this.add('plate', tag(new THREE.Mesh(solid.servoPlate(shell, tip), this.look(COLOUR.zinc, 0.75, 0.4)), 'brk.booster-plate'), at);
      const diaphragm = new solid.Diaphragm(shell);
      this.add('diaphragm', tag(new THREE.Mesh(diaphragm.geometry, new THREE.MeshStandardMaterial({ color: COLOUR.rubber, metalness: 0, roughness: 0.8, side: THREE.DoubleSide })), 'brk.diaphragm'), at);
      const airLook = new THREE.MeshStandardMaterial({ color: SERVO_AIR, emissive: SERVO_AIR, emissiveIntensity: 0.25, transparent: true, opacity: 0, depthWrite: false, roughness: 0.9 });
      const air = this.add('air', tag(new THREE.Mesh(solid.unitCylinder(48), airLook), 'brk.booster-air'), at, 2);
      const coil = new CoilSpring(Math.min(0.5 * shell.radius, mm(48)), 5, 1);
      const spring = this.addSpring('servo-spring', coil, at, steel);
      this.servo = { layout: shell, at, plate, diaphragm, air, airLook, coil, spring };
    }
    if (l.electric) {
      this.addShell('servo', 'brk.booster-motor', solid.electricShell(l.electric), COLOUR.aluminium, 0.55, 0.5, unit);
      const gears = this.look(COLOUR.brass, 0.85, 0.35);
      const gear = this.add('gear', tag(new THREE.Mesh(solid.spindleGear(), gears), 'brk.motor-gears'), unit);
      const rotor = this.add('rotor', tag(new THREE.Mesh(solid.rotorGear(l.electric), gears), 'brk.motor-gears'), unit.clone().add(new THREE.Vector3(0, solid.MOTOR_Y, 0)));
      const spindle = this.add('plate', tag(new THREE.Mesh(solid.spindle(l.master.pistons[0]), steel), 'brk.spindle'), unit);
      this.electric = { gear, rotor, spindle };
    }

    // ---- The master cylinder ----
    this.addShell('master', 'brk.master-cylinder', solid.masterShell(l.master), COLOUR.aluminium, 0.55, 0.48, unit);
    const tank = (this.tankSize = solid.tankLayout(l.master));
    const tankAt = unit.clone().add(new THREE.Vector3(0, tank.y, tank.z));
    this.add('tank', tag(new THREE.Mesh(solid.tank(tank), glassMaterial(COLOUR.tank, 0.2, 0.75)), 'brk.reservoir'), tankAt, 3);
    this.add('cap', tag(new THREE.Mesh(solid.tankCap(tank), this.look(COLOUR.black, 0.1, 0.7)), 'brk.reservoir'), tankAt);
    const half = new THREE.BoxGeometry(tank.width - mm(5), 1, tank.long / 2 - mm(4)).translate(0, 0.5, 0);
    this.tankFluid = this.add('tank-fluid', tag(new THREE.InstancedMesh(half, this.look(BRAKE_FLUID.fluid, 0, 0.3), 2), 'brk.reservoir-fluid'), tankAt.clone().add(new THREE.Vector3(0, -tank.height / 2 + mm(3), 0)));

    // Pistons and fluid of every cylinder: the two of the tandem, then the simulator's or the line servo's.
    const pistonKeys = ['brk.master-piston-first', 'brk.master-piston-second'];
    const chambers = ['brk.circuit-fluid', 'brk.circuit-fluid'];
    if (l.simulator) {
      pistonKeys.push('brk.simulator-piston');
      chambers.push('brk.circuit-fluid');
      this.addShell('simulator', 'brk.simulator', solid.simulatorShell(l.simulator), COLOUR.aluminium, 0.55, 0.48, l.simulator.at);
      const coil = new CoilSpring(l.simulator.bore * 0.62, 6, 1);
      this.simulatorSpring = { coil, mesh: this.addSpring('springs', coil, l.simulator.at, steel) };
    }
    if (l.lineServo) {
      pistonKeys.push('brk.slave-piston');
      chambers.push('brk.circuit-fluid', 'brk.circuit-fluid');
      const { from, shell: s, bore, length } = l.lineServo;
      this.addShell('slave', 'brk.line-booster', solid.slaveShell(bore, length), COLOUR.iron, 0.6, 0.55, from.clone().add(new THREE.Vector3(0, 0, s.depth)));
    }
    this.pistons = this.instanced('pistons', solid.unitPiston(), this.look('#cfd0cc', 0.95, 0.28), pistonKeys);
    this.fluid = new LitSet(solid.unitCylinder(), litMaterial({ color: '#ffffff', metalness: 0, roughness: 0.3, transparent: true, opacity: 0.62, depthWrite: false }), chambers.length);
    this.fluid.mesh.userData.instanceParts = chambers;
    this.add('fluid', this.fluid.mesh, new THREE.Vector3(), 1);
    this.masterSprings = [0, 1].map(() => {
      const coil = new CoilSpring(l.master.bore * 0.66, 5, 1);
      return { coil, mesh: this.addSpring('springs', coil, unit, steel) };
    });

    // ---- The lines ----
    for (const c of [0, 1] as const) this.circuits.push(this.addCircuit(c));
    this.add('fittings', tag(new THREE.Mesh(solid.fittings(l), this.look(COLOUR.brass, 0.85, 0.4)), 'brk.line-fittings'));
    const drop = new THREE.SphereGeometry(mm(5), 10, 8).scale(0.8, 1.25, 0.8);
    this.drops = this.add('drops', tag(new THREE.InstancedMesh(drop, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0 }), 2 * DROPS), 'brk.leak'));
    for (let i = 0; i < 2 * DROPS; i++) this.drops.setColorAt(i, this.chamberColours[i < DROPS ? 0 : 1]!.pressed);
    this.drops.frustumCulled = false;

    // ---- The modulator ----
    if (l.block) {
      const { at, size, inlets, outlets } = l.block;
      const block = solid.blockGeometry(size);
      this.addShell('block', 'brk.modulator', { whole: block, half: block }, COLOUR.aluminium, 0.6, 0.45, at, true);
      this.add('motor', tag(new THREE.Mesh(solid.pumpMotor(size), this.look(COLOUR.black, 0.6, 0.45)), 'brk.pump'), at);
      if (l.simulator) this.add('accumulator', tag(new THREE.Mesh(solid.accumulator(size), this.look(COLOUR.iron, 0.7, 0.4)), 'brk.accumulator'), at);
      const keys = [...inlets.map(() => 'brk.inlet-valve'), ...outlets.map(() => 'brk.outlet-valve')];
      const coils = new LitSet(solid.valveCoil(), litMaterial({ color: '#ffffff', metalness: 0.3, roughness: 0.5 }), keys.length);
      coils.mesh.userData.instanceParts = keys;
      this.add('coils', coils.mesh);
      const stems = this.instanced('stems', solid.valveStem(), steel, keys);
      [...inlets, ...outlets].forEach(({ at: seat }, i) => coils.mesh.setMatrixAt(i, this.m.makeTranslation(at.x - size.x / 2, seat.y, seat.z)));
      const shaft = this.add('pump', tag(new THREE.Mesh(solid.eccentric(size), steel), 'brk.pump'), at);
      const plungers = this.add('pump', tag(new THREE.InstancedMesh(solid.plunger(), steel, 2), 'brk.pump'), at);
      plungers.frustumCulled = false;
      this.modulator = { coils, stems, shaft, plungers };
    }

    this.setView('solid');
    this.setExplode(0);
  }

  // ---- Building ----

  private look(color: string, metalness: number, roughness: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness });
  }

  private add<T extends THREE.Mesh>(name: PieceName, mesh: T, at = new THREE.Vector3(), order = 0): T {
    this.group.add(mesh);
    const list = this.pieces.get(name);
    if (list) list.push(mesh);
    else this.pieces.set(name, [mesh]);
    const stands = at.clone();
    this.rest.set(mesh, stands);
    this.placed.push({ mesh, at: stands, away: APART[name] ?? [0, 0, 0] });
    mesh.renderOrder = order;
    this.orders.set(mesh, order);
    if (!INSIDE.has(name) && name !== 'tank' && name !== 'tank-fluid' && name !== 'drops' && name !== 'fittings') this.casters.push(mesh);
    return mesh;
  }

  private instanced(name: PieceName, geometry: THREE.BufferGeometry, material: THREE.Material, keys: string[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, keys.length);
    mesh.userData.instanceParts = keys;
    mesh.frustumCulled = false;
    return this.add(name, mesh);
  }

  private addShell(name: PieceName, key: PartKey, geometry: solid.Shell, colour: string, metalness: number, roughness: number, at: THREE.Vector3, glassWhenCut = false): void {
    const look = this.look(colour, metalness, roughness);
    const mesh = this.add(name, tag(new THREE.Mesh(geometry.whole, look), key), at, 4);
    this.shells.push({ mesh, ...geometry, solid: look, glass: glassMaterial(colour === COLOUR.can ? '#9fb0b8' : colour, 0.06, 0.5), glassWhenCut });
  }

  /** A coil along +Z from its seat. */
  private addSpring(name: PieceName, coil: CoilSpring, at: THREE.Vector3, material: THREE.Material): THREE.Mesh {
    const mesh = this.add(name, tag(new THREE.Mesh(coil.geometry, material), 'brk.hydraulic-spring'), at);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  private addCircuit(c: CircuitIndex): DrawnCircuit {
    const l = this.layout;
    const wheels = wheelsOf(this.spec, c) as [number, number];
    const own = this.spec.circuits === 'diagonal' ? 'brk.line-diagonal' : c === 0 ? 'brk.line-front' : 'brk.line-rear';
    const channelOf = (piece: LinePiece): number =>
      typeof piece.channel === 'number' ? CH.wheels + wheels.indexOf(piece.channel) : { master: CH.master, circuit: CH.circuit, return: CH.back }[piece.channel];
    const pieces = l.pieces.filter((p) => p.circuit === c).map((piece) => ({ piece, channel: channelOf(piece), part: piece.channel === 'return' ? 1 : 0 }));
    const look = lineMaterial(c);
    const mesh = new THREE.Mesh(sweep(pieces), look.material);
    mesh.userData.partOf = [own, 'brk.line-return'];
    this.add('lines', mesh);
    wheels.forEach((w, i) => (look.gas[4 * (CH.wheels + i) + 3] = l.wheelLines[w]!.length));
    const wheel = faultWheel(this.spec, c);
    return { look, wheels, gap: { wheel, ...straightest(l.wheelLines[wheel]!) } };
  }

  private rodLength(): number {
    const { pedal, rodEnd } = this.layout;
    const [y, z] = pedal.pivot;
    return Math.hypot(y - pedal.lever * Math.cos(pedal.rest), rodEnd - (z - pedal.lever * Math.sin(pedal.rest)));
  }

  // ---- A frame ----

  update(f: HydraulicsFrame): void {
    const { state, faults } = f;
    // By wire the core lets the simulator's spring give without an end; the pistons stop at the end of their bore.
    const { stroke } = this.layout.master;
    const first = Math.min(stroke, state.stroke[0]! * M_TO_SCENE);
    const second = Math.min(stroke, state.stroke[1]! * M_TO_SCENE);
    this.drawPedal(first + second);
    this.drawServo(f, first + second);
    this.drawCylinders(f, first, second);
    this.drawLines(f);
    this.drawModulator(f.valves);
    this.drawDrops(f);
    const { height, long } = this.tankSize;
    for (let c = 0; c < 2; c++) {
      // A pressed pedal leaves the level alone: the pistons' seals pass the tank's ports first, and what goes to the
      // wheels comes out of the chambers ahead of them. Only a leak empties it.
      const level = height * (faults.broken[c] ? LEVEL.leaked : LEVEL.full);
      this.tankFluid.setMatrixAt(c, this.m.makeScale(1, level, 1).setPosition(0, 0, ((c === 0 ? -1 : 1) * long) / 4));
    }
    this.tankFluid.instanceMatrix.needsUpdate = true;
    this.place();
  }

  /** The drops of a leak alone, over a system in which nothing else has moved since update(). */
  drip(f: HydraulicsFrame): void {
    this.drawDrops(f);
  }

  private drawPedal(travel: number): void {
    const { pedal, rodEnd, placement } = this.layout;
    const y = pedal.pivot[0];
    const z = pedal.pivot[1];
    // The pin goes forwards by as much as the pistons take.
    const lean = Math.asin(Math.min(1, Math.max(-1, Math.sin(pedal.rest) - travel / pedal.lever)));
    this.pedal.rotation.x = lean;
    const pinY = y - pedal.lever * Math.cos(lean);
    const pinZ = z - pedal.lever * Math.sin(lean);
    this.rest.get(this.rod)!.set(placement.unit.x, placement.unit.y + pinY, placement.unit.z + pinZ);
    this.rod.rotation.x = Math.atan2(pinY, rodEnd + travel - pinZ);
  }

  private drawServo({ state, faults }: HydraulicsFrame, travel: number): void {
    const { booster } = this.spec;
    const works = !faults.boosterFailed;
    if (this.electric) {
      this.move(this.electric.spindle, travel);
      const turn = works ? (travel / SPINDLE_LEAD) * 2 * Math.PI : 0;
      this.electric.gear.rotation.z = turn;
      this.electric.rotor.rotation.z = solid.ROTOR_PHASE - turn * solid.GEAR_RATIO;
    }
    if (!this.servo) return;
    const { layout: s, at, plate, diaphragm, air, airLook, coil, spring } = this.servo;
    let by = travel;
    let share = 0;
    if (booster.kind === 'line-vacuum') {
      by = this.slaveTravel(state);
      share = works && !faults.broken[booster.circuit] ? clamp01(this.aheadOf(state, booster.circuit, faults) / booster.kneePa) : 0;
    } else if (works) share = clamp01(state.pushrodN / boosterKnee(booster));
    this.move(plate, by);
    diaphragm.update(by);
    const back = mm(4);
    air.scale.set(0.9 * s.radius, 0.9 * s.radius, Math.max(mm(1), s.plate + by - mm(3) - back));
    this.rest.get(air)!.copy(at).z += back;
    airLook.opacity = 0.42 * share;
    this.assists = share > 0.01;
    const seat = s.plate + by + mm(4);
    coil.update(s.depth - mm(4) - seat, mm(1.8));
    this.rest.get(spring)!.copy(at).z += seat;
    air.visible = this.shows('air');
  }

  /** How far the piston of the servo in the line has gone: what its circuit took, over its own area. */
  private slaveTravel(state: Readonly<HydraulicState>): number {
    const { lineServo, master } = this.layout;
    const { circuit, shell, bore } = lineServo!;
    return Math.min(shell.travel, (state.stroke[circuit]! * M_TO_SCENE * master.bore ** 2) / bore ** 2);
  }

  /** The pressure the master cylinder gives a circuit, ahead of a servo in its line and of a by-wire modulator, Pa. */
  private aheadOf(state: Readonly<HydraulicState>, c: CircuitIndex, faults: Readonly<HydraulicFaults>): number {
    const { booster } = this.spec;
    if (booster.kind === 'by-wire' && !faults.boosterFailed) return (4 * state.pushrodN) / (Math.PI * this.spec.master.boreM ** 2);
    // Back through the servo from what came out of it, which holds for a piston at the end of its stroke too.
    if (booster.kind === 'line-vacuum' && booster.circuit === c && !faults.boosterFailed) return servoInput(state.circuit[c]!, booster.gain, booster.kneePa);
    return state.circuit[c]!;
  }

  private drawCylinders({ state, faults }: HydraulicsFrame, first: number, second: number): void {
    const { master, simulator, lineServo, placement } = this.layout;
    const { unit } = placement;
    const a = master.pistons[0] + first + second;
    const b = master.pistons[1] + second;
    const front = master.chambers[1][1];
    this.piston(0, unit, a, master.bore, master.piston);
    this.piston(1, unit, b, master.bore, master.piston);
    this.chamber(0, unit, a + master.piston, b, master.bore, 0, this.aheadOf(state, 0, faults));
    this.chamber(1, unit, b + master.piston, front, master.bore, 1, this.aheadOf(state, 1, faults));
    this.spring(this.masterSprings[0]!, unit, a + master.piston, b);
    this.spring(this.masterSprings[1]!, unit, b + master.piston, front);

    if (simulator) {
      // While the pump works the pedal's fluid goes here; when it has failed the way in is shut, and the fluid goes to the wheels.
      const into = faults.boosterFailed ? 0 : ((first + second) * master.bore ** 2) / simulator.bore ** 2;
      const back = SIMULATOR.rest + into;
      this.piston(2, simulator.at, back, simulator.bore, SIMULATOR.piston);
      this.chamber(2, simulator.at, 0, back, simulator.bore, 0, faults.boosterFailed ? 0 : this.aheadOf(state, 0, faults));
      this.spring(this.simulatorSpring!, simulator.at, back + SIMULATOR.piston, simulator.length);
    }
    if (lineServo) {
      const { circuit, from, shell, bore, length } = lineServo;
      const back = shell.depth + SLAVE.rest + this.slaveTravel(state);
      this.piston(2, from, back, bore, SLAVE.piston);
      this.chamber(2, from, shell.depth + mm(7), back, bore, circuit, this.aheadOf(state, circuit, faults));
      this.chamber(3, from, back + SLAVE.piston, shell.depth + length - mm(5), bore, circuit, state.circuit[circuit]!);
    }
    this.pistons.instanceMatrix.needsUpdate = true;
    this.fluid.mesh.instanceMatrix.needsUpdate = true;
  }

  private piston(i: number, at: THREE.Vector3, z: number, bore: number, length: number): void {
    this.pistons.setMatrixAt(i, this.m.makeScale(bore, bore, length).setPosition(at.x, at.y, at.z + z));
  }

  private chamber(i: number, at: THREE.Vector3, z0: number, z1: number, bore: number, circuit: CircuitIndex, pressure: number): void {
    const r = 0.985 * bore;
    this.fluid.mesh.setMatrixAt(i, this.m.makeScale(r, r, z1 - z0).setPosition(at.x, at.y, at.z + z0));
    const { still, pressed } = this.chamberColours[circuit]!;
    this.fluid.light(i, still, pressed, litBy(pressure));
  }

  private spring({ coil, mesh }: { coil: CoilSpring; mesh: THREE.Mesh }, at: THREE.Vector3, z0: number, z1: number): void {
    coil.update(z1 - z0, mm(0.9));
    this.rest.get(mesh)!.set(at.x, at.y, at.z + z0);
  }

  private drawLines({ state, faults, wheelPa, valves, vapourM3 }: HydraulicsFrame): void {
    const lines = this.layout.wheelLines;
    for (let c = 0 as CircuitIndex; c < 2; c++) {
      const { look, wheels, gap } = this.circuits[c]!;
      const { state: s, gas } = look;
      const broken = faults.broken[c];
      s[4 * CH.master] = litBy(this.aheadOf(state, c, faults));
      s[4 * CH.circuit] = litBy(state.circuit[c]!);
      let returned = 0;
      let vapour = 0;
      if (vapourM3) for (let i = 0; i < 2; i++) vapour += vapourM3[wheels[i]!]!;
      for (let i = 0; i < 2; i++) {
        const w = wheels[i]!;
        const k = 4 * (CH.wheels + i);
        const p = broken ? 0 : wheelPa ? wheelPa[w]! : state.pressure[w]!;
        s[k] = litBy(p);
        const torn = broken && gap.wheel === w;
        s[k + 1] = torn ? gap.along : -1;
        s[k + 2] = torn ? 1 : 0;
        if (valves) returned = Math.max(returned, p * valves.outlets[w]!);
        // Gas shrinks as the core has it: by the atmosphere's pressure over the line's.
        const shrunk = ATMOSPHERE / (ATMOSPHERE + p);
        const { pipeLength, length } = lines[w]!;
        gas[k] = pipeLength / 2;
        gas[k + 1] = Math.min(0.45 * pipeLength, lineLengthOf(Math.max(0, (faults.airM3[c]! - vapour) / 2) * shrunk) / 2);
        gas[k + 2] = vapourM3 ? Math.min(0.6 * length, lineLengthOf(vapourM3[w]! * shrunk)) : 0;
      }
      s[4 * CH.back] = litBy(returned);
    }
  }

  private drawModulator(valves: ValveFrame | null): void {
    if (!this.modulator) return;
    const { coils, stems, shaft, plungers } = this.modulator;
    const { inlets, outlets } = this.layout.block!;
    const n = inlets.length;
    for (let i = 0; i < 2 * n; i++) {
      const inlet = i < n;
      const { wheel, at } = (inlet ? inlets[i] : outlets[i - n])!;
      const open = inlet ? (valves ? clamp01(valves.inlets[wheel]!) : 1) : valves ? clamp01(valves.outlets[wheel]!) : 0;
      stems.setMatrixAt(i, this.m.makeTranslation(at.x - solid.VALVE_TRAVEL * open, at.y, at.z));
      // Without current an inlet stands open and an outlet shut, so that a dead modulator leaves plain brakes.
      coils.light(i, this.coilOff, this.coilOn, inlet ? 1 - open : open);
    }
    stems.instanceMatrix.needsUpdate = true;
    const turn = valves ? valves.pump % (2 * Math.PI) : 0;
    shaft.rotation.x = turn;
    const by = solid.ECCENTRIC.by * Math.sin(turn);
    const x = mm(4);
    plungers.setMatrixAt(0, this.m.makeTranslation(x, 0, solid.ECCENTRIC.r + by));
    // Turned half round about X: the same plunger the other way.
    plungers.setMatrixAt(1, this.m.makeScale(1, -1, -1).setPosition(x, 0, -solid.ECCENTRIC.r + by));
    plungers.instanceMatrix.needsUpdate = true;
  }

  private drawDrops({ state, faults, time }: HydraulicsFrame): void {
    this.leaks = faults.broken[0] || faults.broken[1];
    this.drops.visible = this.leaks;
    if (!this.leaks) return;
    const squirt = state.pushrodN > 0 ? 0.7 : 0.05;
    for (let c = 0; c < 2; c++) {
      const { at } = this.circuits[c]!.gap;
      for (let i = 0; i < DROPS; i++) {
        const fall = (time * 1.4 + i / DROPS) % 1;
        const size = faults.broken[c] ? Math.min(1, 6 * fall, 5 * (1 - fall)) : 0;
        const aside = squirt * fall * (((i * 7) % DROPS) / DROPS - 0.4);
        this.drops.setMatrixAt(c * DROPS + i, this.m.makeScale(size, size, size).setPosition(at.x - aside * 0.6, at.y - 1.7 * fall * fall, at.z + aside));
      }
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  private move(mesh: THREE.Object3D, z: number): void {
    this.rest.get(mesh)!.copy(this.layout.placement.unit);
    if (this.servo && mesh === this.servo.plate) this.rest.get(mesh)!.copy(this.servo.at);
    this.rest.get(mesh)!.z += z;
  }

  private place(): void {
    for (let i = 0; i < this.placed.length; i++) {
      const { mesh, at, away } = this.placed[i]!;
      mesh.position.set(at.x + away[0] * this.apart, at.y + away[1] * this.apart, at.z + away[2] * this.apart);
    }
  }

  // ---- For the scenes ----

  /** Stands a brake's model at the end of its wheel's line, as the mirror image on the right. */
  seat(brake: THREE.Object3D, wheel: number): void {
    const { origin, mirrored } = this.layout.placement.wheels[wheel]!;
    brake.position.copy(origin);
    brake.scale.x = mirrored ? -1 : 1;
  }

  /** Opens the shells: their half towards −X away, and the modulator's block as glass. */
  setCut(on: boolean): void {
    this.cut = on;
    this.setView(this.view);
  }

  private shows(name: PieceName): boolean {
    if (name === 'air' && !this.assists) return false;
    if (name === 'drops') return this.leaks;
    if (this.view === 'mechanism') return !OUTSIDE.has(name);
    return this.view === 'xray' || this.cut || !INSIDE.has(name);
  }

  setView(view: ViewMode): void {
    this.view = view;
    for (const [name, meshes] of this.pieces) for (const mesh of meshes) mesh.visible = this.shows(name);
    for (const s of this.shells) {
      s.mesh.material = view === 'xray' || (this.cut && s.glassWhenCut) ? s.glass : s.solid;
      s.mesh.geometry = view === 'solid' && this.cut ? s.half : s.whole;
    }
    // Cut open or as glass it throws none: the shadow of a half would lie over what the cut is there to show.
    for (const mesh of this.casters) mesh.castShadow = view === 'solid' && !this.cut;
  }

  setExplode(amount: number): void {
    this.apart = clamp01(amount);
    this.place();
  }

  private ownMaterials(part: PartKey | null = null): Set<THREE.MeshStandardMaterial> {
    const out = new Set<THREE.MeshStandardMaterial>();
    for (const meshes of this.pieces.values()) {
      for (const mesh of meshes as THREE.Mesh[]) {
        const { part: own, partOf, instanceParts } = mesh.userData as { part?: PartKey; partOf?: string[]; instanceParts?: string[] };
        if (part !== null && own !== part && !partOf?.includes(part) && !instanceParts?.includes(part)) continue;
        const shell = this.shells.find((s) => s.mesh === mesh);
        if (shell) out.add(shell.solid).add(shell.glass);
        else out.add(mesh.material as THREE.MeshStandardMaterial);
      }
    }
    return out;
  }

  setFailure(part: string | null): void {
    for (const undo of this.failures) undo();
    this.failures = part ? [...this.ownMaterials(part as PartKey)].map(markDamaged) : [];
  }

  setHighlight(on: boolean): void {
    for (const undo of this.highlights) undo();
    this.highlights = [];
    if (!on) return;
    for (const material of this.ownMaterials()) {
      const before = material.emissive.clone();
      const intensity = material.emissiveIntensity;
      material.emissive.set(HIGHLIGHT.suspension);
      material.emissiveIntensity = 0.28;
      this.highlights.push(() => {
        material.emissive.copy(before);
        material.emissiveIntensity = intensity;
      });
    }
  }

  setGhost(alpha: number): void {
    const a = clamp01(alpha);
    for (const material of this.ownMaterials()) {
      if (material === this.servo?.airLook) continue;
      let base = this.ghostBase.get(material);
      if (!base) this.ghostBase.set(material, (base = { opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite }));
      const transparent = a < 1 || base.transparent;
      if (material.transparent !== transparent) material.needsUpdate = true;
      material.opacity = base.opacity * a;
      material.transparent = transparent;
      material.depthWrite = a < 1 ? false : base.depthWrite;
    }
  }

  setRenderBand(base: number): void {
    for (const [o, order] of this.orders) o.renderOrder = order + base;
  }

  /** Middles of the units, the ends of the four lines, and where a broken circuit leaks. */
  anchors(): Record<string, THREE.Vector3> {
    const { placement, master, wheelLines } = this.layout;
    const out: Record<string, THREE.Vector3> = {
      pushrod: placement.unit.clone(),
      master: placement.unit.clone().add(new THREE.Vector3(0, 0, (master.flange + master.end) / 2)),
      modulator: placement.modulator.clone(),
    };
    for (let w = 0; w < WHEELS; w++) out[`wheel${w}`] = wheelLines[w]!.points.at(-1)!.clone();
    this.circuits.forEach((c, i) => (out[`leak${i}`] = c.gap.at.clone()));
    return out;
  }

  /** What a line shows now: pressure 0–1, the gap's place along it (−1 none), the lengths of the air and the vapour in it, scene units. */
  lineState(wheel: number): { lit: number; gap: number; air: number; vapour: number } {
    const drawn = this.circuits.find((c) => c.wheels.includes(wheel))!;
    const k = 4 * (CH.wheels + drawn.wheels.indexOf(wheel));
    const { state, gas } = drawn.look;
    return { lit: state[k]!, gap: state[k + 1]!, air: 2 * gas[k + 1]!, vapour: gas[k + 2]! };
  }

  dispose(): void {
    for (const s of this.shells) {
      s.whole.dispose();
      s.half.dispose();
      s.solid.dispose();
      s.glass.dispose();
    }
    for (const mesh of [this.pistons, this.fluid.mesh, this.tankFluid, this.drops]) mesh.dispose();
    if (this.modulator) for (const mesh of [this.modulator.coils.mesh, this.modulator.stems, this.modulator.plungers]) mesh.dispose();
    disposeTree(this.group);
  }
}
