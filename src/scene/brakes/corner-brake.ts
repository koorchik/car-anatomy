// A disc brake at its corner of the car: the disc on its hub, the calliper with pistons, pads and fluid, the dust
// shield, and the wheel round them as clear as glass. Built from the car's own description (DiscBrake) in its true
// size, so the 380 mm disc of one car next to the 280 mm of another is as much bigger as in life.
//
// A SceneModel<BrakeFrame>. The frame is the hub's: +X outboard along the axis, +Y up, +Z the way the car goes, the
// origin at the wheel's centre, scene units; a left wheel, as the suspension's corner. The calliper stands behind the
// axle. What moves: the disc and the wheel turn; under pressure the pads close a gap drawn GAP_SCALE times wider than
// life, and a floating calliper's body slides on its pins the other way by as much. What shows: heat (heat-material.ts),
// pressure in the fluid, and three dabs of temperature paint that never turn back until resetPaint.
//
// A disc need not be even (setShape): one that stands askew carries the pads to and fro, with a floating calliper on its
// pins, and a print of pad material pushes them apart where it passes. Both are drawn SHAPE_SCALE times bigger than life.
//
// The section cut leaves out the quarter above the calliper, from a half-plane through one of its pistons: the
// calliper, its fluid and the pads show on one side of the wedge, the disc alone on the other. The faces that close
// the wedge stand still while the disc turns behind them.
//
// Nothing is allocated in a frame (tests/brake-3d.test.ts).

import * as THREE from 'three';
import { EVEN_DISC, printLift, type DiscShape } from '../../brakes/pedal-pulse.ts';
import type { BrakeSpec, DiscBrake } from '../../brakes/spec.ts';
import type { Celsius, M, Pa, Rad } from '../../brakes/units.ts';
import { outerDiameterM, type TyreSize } from '../../vehicle/tyre-size.ts';
import { MM } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { BRAKE_FLUID, DAMAGE, HEAT_PAINT, HIGHLIGHT } from '../palette.ts';
import { lathe, tyreProfile } from '../suspension/geometry.ts';
import { wheelGeometry } from '../suspension/wheel-geometry.ts';
import * as calliper from './calliper.ts';
import { CORNER_BRAKE_PARTS } from './corner-parts.ts';
import { bolts, DETAIL, hatOutline, hubOutline, paintDabs, ringGeometry, ringSection, roundAxis, vanes } from './disc.ts';
import { brakeMaterial, cutAway, newBrakeLook, RING_NODES, type BrakeMaterialOptions, type HeatField, type HeatMode } from './heat-material.ts';
import { CALLIPER_AT, cornerLayout, M_TO_SCENE, SHAPE_SCALE, TOUCH_PA, type CornerLayout } from './layout.ts';
import { cast, castSection, fuse, sectionFaces, sector, slab, turned, type Outline } from './shapes.ts';

/** Temperatures of one brake, °C. */
export interface BrakeTemperatures {
  /** The rubbing face, and the disc's iron on average, which the paint goes by. */
  surface: Celsius;
  bulk: Celsius;
  hub: Celsius;
  pad: Celsius;
  fluid: Celsius;
  /** Through the cheek from the rubbing face inwards, any number of them; without them the face's heat fades to the bulk. */
  nodes?: ArrayLike<number>;
  /** The hottest the bulk has been in a run that is played back: the paint goes by it, back as well. Without it the model remembers for itself. */
  hottest?: Celsius;
}

export interface BrakeFrame {
  /** How far the wheel has turned the way the car goes. */
  spin: Rad;
  pressure: Pa;
  temperatures: BrakeTemperatures;
}

export interface CornerBrakeOptions {
  brake: DiscBrake;
  /** Radius of the parking brake's drum in the hat of a rear disc. */
  parkingDrumM?: M | null;
  /** The wheel round the brake; null draws the brake alone. */
  tyre: TyreSize | null;
  /** 'low' for phones: half the steps round the disc and the holes. */
  detail?: 'high' | 'low';
}

/** What of a car's brakes this model draws at one axle; null for a drum. */
export function discCorner(spec: BrakeSpec, axle: 'front' | 'rear'): Pick<CornerBrakeOptions, 'brake' | 'parkingDrumM'> | null {
  const brake = spec[axle];
  if (brake.kind !== 'disc') return null;
  return { brake, parkingDrumM: axle === 'rear' && spec.parking.kind === 'drum-in-disc' ? spec.parking.shoes.radiusM : null };
}

/** Pressure at which the fluid is drawn at its brightest. */
export const FULL_PRESSURE_PA = 1.2e7;
/** The angle the section cut opens. */
const CUT_BY = THREE.MathUtils.degToRad(100);
/** Rim width as a share of the section's, and how deep the wheel's drop centre goes [for the drawing]. */
const RIM_SHARE = 0.86;
const RIM_WELL = 0.16;

/** Share of the ring's heat over the hub's that crosses the bolts of a two-piece disc [for the picture]. */
const HAT_JOINED = 0.4;

/** The body's colour: the maker's paint of a composite disc's calliper, yellow over ceramic, else bare iron. */
const bodyColour = (brake: DiscBrake): string => (brake.material === 'carbon-ceramic' ? '#e2b007' : brake.calliper.kind === 'fixed' && brake.hat === 'two-piece' ? '#b3241c' : '#7d8286');

type PieceName =
  | 'ring' | 'print' | 'vanes' | 'hat' | 'bolts' | 'paint' | 'hub' | 'shield' | 'body' | 'carrier' | 'pins' | 'fittings'
  | 'pad-in' | 'pad-out' | 'piston-in' | 'piston-out' | 'fluid-in' | 'fluid-out' | 'rim' | 'nuts' | 'tyre';

/** Where a piece goes when the brake is taken apart, scene units: along the axis what turns, and the calliper backwards. The hat of a one-piece disc stays with its ring. */
const APART: Readonly<Record<PieceName, readonly [x: number, y: number, z: number]>> = {
  shield: [-2, 0, 0],
  hub: [-0.9, 0, 0],
  ring: [0.9, 0, 0],
  print: [0.9, 0, 0],
  vanes: [0.9, 0, 0],
  paint: [0.9, 0, 0],
  hat: [1.9, 0, 0],
  bolts: [2.5, 0, 0],
  rim: [4.6, 0, 0],
  nuts: [5.3, 0, 0],
  tyre: [4.6, 0, 0],
  body: [0, 0, -2.2],
  fittings: [0, 0, -2.2],
  'fluid-in': [0, 0, -2.2],
  'fluid-out': [0, 0, -2.2],
  'piston-in': [0.12, 0, -2.2],
  'piston-out': [-0.12, 0, -2.2],
  pins: [-1, 0, -1.2],
  carrier: [-1, 0, -0.6],
  'pad-in': [-0.35, 0, -0.95],
  'pad-out': [0.45, 0, -0.95],
};

/** What stands askew with a crooked disc: the hub and the wheel stay true. */
const DISC_PIECES: ReadonlySet<PieceName> = new Set(['ring', 'print', 'vanes', 'hat', 'bolts', 'paint']);
/** Half the angle a print of the pads takes, and where on the disc it lies: away from the high side of the run-out [for the picture]. */
const PRINT_HALF = 0.3;
const PRINT_AT = 0.5 * Math.PI;

/** A piece in its place: what turns with the wheel hangs on the spinner, its section faces do not. */
interface Piece {
  name: PieceName;
  nodes: THREE.Object3D[];
  /** Where it stands along the axis with the foot off: 0 for what is built in its place. */
  rest: number;
  /** Along the axis under pressure, scene units. */
  travel: number;
}

const COLOUR = {
  iron: '#b3b7ba',
  ironCast: '#74787b',
  ceramic: '#4a4d50',
  aluminium: '#b9bcbe',
  steel: '#8d9093',
  hub: '#6d7276',
  shield: '#5c6165',
  friction: '#4a423b',
  backing: '#2c2f33',
  chrome: '#dfe3e6',
  piston: '#cfd0cc',
  print: '#2a2320',
} as const;

export class CornerBrakeModel implements SceneModel<BrakeFrame> {
  readonly group = new THREE.Group();
  readonly parts = CORNER_BRAKE_PARTS;
  readonly layout: CornerLayout;
  private readonly brake: DiscBrake;
  /** What turns true, and the disc: it stands askew in `leaning`, which leans the way the disc has turned. */
  private readonly spinner = new THREE.Group();
  private readonly discSpinner = new THREE.Group();
  private readonly leaning = new THREE.Group();
  private readonly leanAxis = new THREE.Vector3();
  private shape: DiscShape = EVEN_DISC;
  private print!: THREE.Mesh;
  private pressure = 0 as Pa;
  private readonly out = { swing: 0, now: 0, lift: 0 };
  private readonly pieces = new Map<PieceName, Piece>();
  private readonly look = newBrakeLook();
  private readonly sections: THREE.Mesh[] = [];
  /** Meshes that throw a shadow while nothing is cut away. */
  private readonly casters: THREE.Mesh[] = [];
  private readonly orders = new Map<THREE.Object3D, number>();
  private readonly glass: Array<{ mesh: THREE.Mesh; solid: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial }> = [];
  private readonly fluidMaterials: THREE.MeshStandardMaterial[] = [];
  /** How bright the pressure lights the fluid, 0–1. */
  private lit = 0;
  private readonly fluidStill = new THREE.Color(BRAKE_FLUID.still);
  private readonly fluidPressed = new THREE.Color(BRAKE_FLUID.pressed);
  private readonly paint: THREE.InstancedMesh;
  private readonly paintColours = HEAT_PAINT.map((p) => ({ fresh: new THREE.Color(p.fresh), turned: new THREE.Color(p.turned) }));
  /** The hottest the disc's bulk has been since the paint was fresh, °C. */
  private hottest = -Infinity;
  /** The fluid behind the pistons of each side, with its section: stretched as the pistons come out. */
  private readonly fluids: THREE.Object3D[] = [];
  private readonly tyreR: number | null;
  private view: ViewMode = 'solid';
  private apart = 0;
  private readonly damaged = new Set<THREE.Material>();
  private highlighted = false;
  private readonly damageColour = new THREE.Color(DAMAGE);
  private readonly highlightColour = new THREE.Color(HIGHLIGHT.suspension);
  private readonly ghostBase = new Map<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();

  constructor({ brake, parkingDrumM = null, tyre, detail = 'high' }: CornerBrakeOptions) {
    this.brake = brake;
    const l = (this.layout = cornerLayout({ brake, parkingDrumM }));
    const fine = DETAIL[detail];
    const floating = brake.calliper.kind === 'floating';
    const vented = brake.vanes > 0;
    this.leaning.add(this.discSpinner);
    this.group.add(this.spinner, this.leaning);
    this.look.uCutFrom.value = l.cutAt - CUT_BY;
    const cuts = (under: readonly Outline[], over: readonly Outline[] = under): Array<{ a: number; outlines: readonly Outline[] }> => [
      { a: l.cutAt, outlines: under },
      { a: l.cutAt - CUT_BY, outlines: over },
    ];

    // The disc, from the ring inwards.
    const ceramic = brake.material === 'carbon-ceramic';
    const ringHeat: HeatField = { kind: 'ring', middle: (l.ringIn + l.ringOut) / 2, half: (l.ringOut - l.ringIn) / 2, cheek: l.cheek };
    const ringLook: Partial<BrakeMaterialOptions> = { heat: ringHeat, greys: !ceramic, chips: ceramic };
    const ringColour = ceramic ? { color: COLOUR.ceramic, metalness: 0.15, roughness: 0.42 } : { color: COLOUR.iron, metalness: 0.5, roughness: 0.42 };
    this.add('ring', 'brk.ring', ringGeometry(brake, l, fine), this.material(ringColour, { ...ringLook, dusty: l.outerR, turns: true }), { spins: true });
    this.addSection('ring', 'brk.ring', cuts(ringSection(l, vented)), ringColour.color, ringLook);
    // Laid out a unit thick on the outboard face and drawn as thick as it is (setShape).
    this.print = this.add('print', 'brk.print', slab(sector(l.padR[0], l.padR[1], PRINT_AT - PRINT_HALF, PRINT_AT + PRINT_HALF), 0, 1), this.material({ color: COLOUR.print, metalness: 0.05, roughness: 0.95 }, { turns: true }), { spins: true });
    this.piece('print').rest = l.ringOut;
    if (vented) {
      const material = this.material({ color: ceramic ? COLOUR.ceramic : COLOUR.ironCast, metalness: ceramic ? 0.1 : 0.55, roughness: 0.75 }, { heat: ringHeat, turns: true });
      this.mount('vanes', tag(vanes(brake, l, material), 'brk.vanes'), true);
    }
    const hatHeat: HeatField = { kind: 'hat', ringX: l.ringOut, hubX: l.hubFace, joined: brake.hat === 'one-piece' ? 1 : HAT_JOINED };
    const hatColour = brake.hat === 'two-piece' ? COLOUR.aluminium : COLOUR.ironCast;
    const hat = [hatOutline(brake, l)];
    const hatMesh = this.add('hat', 'brk.hat', turned(hat[0]!, fine.round), this.material({ color: hatColour, metalness: 0.7, roughness: 0.5 }, { heat: hatHeat, turns: true }), { spins: true });
    this.addGlass(hatMesh, hatColour, true);
    this.addSection('hat', 'brk.hat', cuts(hat), hatColour, { heat: hatHeat });
    if (brake.hat === 'two-piece') this.mount('bolts', tag(bolts(l, this.material({ color: COLOUR.steel, metalness: 0.9, roughness: 0.35 }, { heat: hatHeat, turns: true })), 'brk.bolts'), true);
    this.paint = tag(paintDabs(l, this.material({ color: '#ffffff', metalness: 0, roughness: 0.85 }, { turns: true })), 'brk.paint');
    this.mount('paint', this.paint, true);

    // What it stands on.
    const hub = [hubOutline(l)];
    this.add('hub', 'brk.hub', turned(hub[0]!, 48), this.material({ color: COLOUR.hub, metalness: 0.8, roughness: 0.45 }, { heat: { kind: 'hub' }, turns: true }), { spins: true });
    this.addSection('hub', 'brk.hub', cuts(hub), COLOUR.hub, { heat: { kind: 'hub' } });
    this.add('shield', 'brk.shield', calliper.shield(l), this.material({ color: COLOUR.shield, metalness: 0.6, roughness: 0.6 }));
    this.addSection('shield', 'brk.shield', cuts(calliper.shieldSection(l, true), calliper.shieldSection(l, false)), COLOUR.shield);

    // The calliper. The cut goes through one of its pistons; the other side of the wedge is clear of it.
    const one = (outlines: readonly Outline[]): Array<{ a: number; outlines: readonly Outline[] }> => [{ a: l.cutAt, outlines }];
    const colour = bodyColour(brake);
    const body = floating ? calliper.floatingBody(l) : calliper.fixedBody(l);
    const bodyKey = floating ? 'brk.floating-calliper' : 'brk.fixed-calliper';
    const sides = floating ? ([-1] as const) : ([-1, 1] as const);
    const bodyMesh = this.add('body', bodyKey, fuse([cast(body), ...calliper.bosses(l, sides)]), this.material({ color: colour, metalness: floating ? 0.55 : 0.2, roughness: floating ? 0.62 : 0.38 }));
    this.addGlass(bodyMesh, colour, false);
    this.addSection('body', bodyKey, one([...castSection(body, l.cutAt), ...calliper.bossSection(l, sides)]), floating ? COLOUR.ironCast : COLOUR.aluminium);
    this.add('fittings', 'brk.port', calliper.fittings(l, !floating), this.material({ color: COLOUR.steel, metalness: 0.9, roughness: 0.35 }));
    if (floating) {
      const blocks = calliper.carrier(l);
      this.add('carrier', 'brk.carrier', cast(blocks), this.material({ color: COLOUR.hub, metalness: 0.6, roughness: 0.6 }));
      this.addSection('carrier', 'brk.carrier', one(castSection(blocks, l.cutAt)), COLOUR.hub);
      this.add('pins', 'brk.pins', calliper.pins(l), this.material({ color: COLOUR.chrome, metalness: 1, roughness: 0.15 }));
    }
    for (const out of sides) {
      const name = out < 0 ? 'in' : 'out';
      const pistonHeat: HeatField = { kind: 'fluid' };
      this.add(`piston-${name}`, 'brk.piston', calliper.pistons(l, out, 36), this.material({ color: COLOUR.piston, metalness: 0.95, roughness: 0.28 }, { heat: pistonHeat }));
      this.addSection(`piston-${name}`, 'brk.piston', one(calliper.pistonSection(l, out)), COLOUR.piston, { heat: pistonHeat });
      const wet = this.material({ color: BRAKE_FLUID.still, metalness: 0, roughness: 0.25 }, { heat: { kind: 'fluid' } });
      const mesh = this.add(`fluid-${name}`, 'brk.fluid', calliper.fluid(l, out, 32), wet, { shadow: false });
      const cut = this.addSection(`fluid-${name}`, 'brk.fluid', one(calliper.fluidSection(l, out)), BRAKE_FLUID.still, { heat: { kind: 'fluid' } });
      this.fluidMaterials.push(wet);
      if (cut) this.fluidMaterials.push(cut.material as THREE.MeshStandardMaterial);
      this.fluids.push(mesh, ...(cut ? [cut] : []));
      mesh.userData.side = out;
      if (cut) cut.userData.side = out;
      const side = calliper.sidePlanes(l, out);
      this.piece(`piston-${name}`).rest = side.back;
      this.piece(`fluid-${name}`).rest = side.bottom;
    }
    for (const out of [-1, 1] as const) {
      const name = out < 0 ? ('pad-in' as const) : ('pad-out' as const);
      const { friction, backing } = calliper.pad(l, calliper.sidePlanes(l, out));
      for (const [key, block, color] of [['brk.pad', friction, COLOUR.friction], ['brk.backing', backing, COLOUR.backing]] as const) {
        const finish = { color, metalness: key === 'brk.pad' ? 0.1 : 0.6, roughness: key === 'brk.pad' ? 0.95 : 0.55 };
        this.add(name, key, cast([{ ...block, bevel: key === 'brk.pad' ? 0 : 0.8 * MM }]), this.material(finish, { heat: { kind: 'pad' } }));
        this.addSection(name, key, one(castSection([block], l.cutAt)), color, { heat: { kind: 'pad' } });
      }
    }

    this.tyreR = tyre ? this.addWheel(tyre) : null;
    this.resetPaint();
    this.setShape(EVEN_DISC);
    this.setView('solid');
    this.setCut(false);
    this.setPressures(0 as Pa);
  }

  /** How the disc differs from an even one. */
  setShape(shape: DiscShape): void {
    this.shape = shape;
    // An even disc has no print to draw: a mesh as thick as nothing would flicker in the face.
    this.print.scale.x = Math.max(1e-4, shape.depositM * M_TO_SCENE * SHAPE_SCALE);
    this.refresh();
    this.setPressures(this.pressure);
  }

  private addWheel(size: TyreSize): number {
    const freeR = (outerDiameterM(size) / 2) * M_TO_SCENE;
    const rimR = ((size.rimIn * 25.4) / 2) * MM;
    const width = size.widthMm * MM;
    const rimW = width * RIM_SHARE;
    const shell = (color: string, base: number, edge: number): THREE.MeshStandardMaterial => brakeMaterial(glassMaterial(color, base, edge), { look: this.look, turns: true });
    const rim = this.add('rim', 'brk.rim', wheelGeometry(rimR, rimW, this.layout.hubFace, RIM_WELL), shell('#d8e3e8', 0.035, 0.34), { spins: true, shadow: false, order: 3 });
    rim.geometry.deleteAttribute('uv');
    const nut = new THREE.CylinderGeometry(0.095, 0.105, 0.17, 6).rotateZ(-Math.PI / 2);
    nut.deleteAttribute('uv');
    // On the wheel's centre between the spokes, which stand at 0° and every 72° from there.
    const angles = Array.from({ length: 5 }, (_, i) => ((i + 0.5) * 2 * Math.PI) / 5);
    this.mount('nuts', tag(roundAxis(nut, angles, 0.5, this.layout.hubFace + 0.2 + 0.085, this.material({ color: COLOUR.steel, metalness: 1, roughness: 0.28 }, { turns: true })), 'brk.nuts'), true);
    const profile = lathe(tyreProfile(freeR, rimR, width, rimW - 0.04), 96).rotateZ(-Math.PI / 2);
    this.add('tyre', 'brk.corner-tyre', profile, shell('#4a5056', 0.05, 0.42), { spins: true, shadow: false, order: 4 });
    return freeR;
  }

  private material(look: THREE.MeshStandardMaterialParameters, options: Partial<BrakeMaterialOptions> = {}): THREE.MeshStandardMaterial {
    return brakeMaterial(new THREE.MeshStandardMaterial(look), { look: this.look, ...options });
  }

  private piece(name: PieceName): Piece {
    let piece = this.pieces.get(name);
    if (!piece) this.pieces.set(name, (piece = { name, nodes: [], rest: 0, travel: 0 }));
    return piece;
  }

  /** Hangs an object in the model. The pointer finds nothing of it in the wedge that is cut away. */
  private mount<T extends THREE.Mesh>(name: PieceName, mesh: T, spins: boolean, shadow = true): T {
    (spins ? (DISC_PIECES.has(name) ? this.discSpinner : this.spinner) : this.group).add(mesh);
    this.piece(name).nodes.push(mesh);
    this.orders.set(mesh, mesh.renderOrder);
    if (shadow) this.casters.push(mesh);
    const cast = Object.getPrototypeOf(mesh).raycast as THREE.Mesh['raycast'];
    const at = new THREE.Vector3();
    mesh.raycast = (raycaster, hits) => {
      const before = hits.length;
      cast.call(mesh, raycaster, hits);
      for (let i = hits.length - 1; i >= before; i--) {
        this.group.worldToLocal(at.copy(hits[i]!.point));
        const away = this.away(name);
        if (cutAway(this.look, at.y - away[1] * this.apart, at.z - away[2] * this.apart)) hits.splice(i, 1);
      }
    };
    return mesh;
  }

  /** Whether the section cut leaves out a place of the parts that stand, in the hub's frame: what is drawn over them is gone there too. */
  cutsAt(y: number, z: number): boolean {
    return cutAway(this.look, y, z);
  }

  private add(name: PieceName, key: string, geometry: THREE.BufferGeometry, material: THREE.Material, { spins = false, shadow = true, order = 0 } = {}): THREE.Mesh {
    const mesh = tag(new THREE.Mesh(geometry, material), key);
    mesh.renderOrder = order;
    return this.mount(name, mesh, spins, shadow);
  }

  /** The faces that close the wedge of a piece, shown with the section cut alone. */
  private addSection(name: PieceName, key: string, cuts: ReadonlyArray<{ a: number; outlines: readonly Outline[] }>, colour: string, options: Partial<BrakeMaterialOptions> = {}): THREE.Mesh | null {
    const geometry = sectionFaces(cuts);
    if (!geometry) return null;
    // A sawn face: the part's own colour, matt, and dark enough for light straight on it to leave the metals apart.
    const material = this.material({ color: new THREE.Color(colour).multiplyScalar(0.5), metalness: 0.1, roughness: 0.85, side: THREE.DoubleSide }, { ...options, section: true });
    const mesh = tag(new THREE.Mesh(geometry, material), key);
    (DISC_PIECES.has(name) ? this.leaning : this.group).add(mesh);
    this.piece(name).nodes.push(mesh);
    this.orders.set(mesh, 0);
    this.sections.push(mesh);
    return mesh;
  }

  /** The see-through twin of a body for the X-ray. */
  private addGlass(mesh: THREE.Mesh, colour: string, turns: boolean): void {
    this.glass.push({ mesh, solid: mesh.material as THREE.MeshStandardMaterial, glass: brakeMaterial(glassMaterial(colour, 0.06, 0.5), { look: this.look, turns }) });
  }

  update({ spin, pressure, temperatures }: BrakeFrame): void {
    this.setSpin(spin);
    this.setPressures(pressure);
    this.setTemperatures(temperatures);
  }

  setSpin(spin: Rad): void {
    this.spinner.rotation.x = this.discSpinner.rotation.x = spin;
    this.look.uSpin.value = spin % (2 * Math.PI);
  }

  /** The pressure in the calliper: it closes the pads in its first few bar and lights the fluid. */
  setPressures(pressure: Pa): void {
    const { gap, chamber } = this.layout;
    const closed = Math.min(1, Math.max(0, pressure / TOUCH_PA));
    const floating = this.brake.calliper.kind === 'floating';
    this.pressure = pressure;
    // A crooked disc has knocked the open pads back by as much as it swings; closed, they go with it.
    const { swing, now, lift } = this.lean();
    const inner = gap * closed - swing * (1 - closed) + now * closed;
    const outer = -gap * closed + swing * (1 - closed) + (now + lift) * closed;
    const body = floating ? outer : 0;
    this.move('pad-in', inner);
    this.move('piston-in', inner);
    this.move('pad-out', outer);
    this.move('piston-out', outer);
    if (floating) {
      this.move('body', body);
      this.move('fittings', body);
      this.move('pins', body);
      this.move('fluid-in', body);
    }
    // From the bottom of the bore to the back of the piston, on either side.
    for (const f of this.fluids) f.scale.x = chamber + (f.userData.side === 1 ? body - outer : inner - body);
    this.place();
    this.lit = Math.min(1, Math.max(0, pressure / FULL_PRESSURE_PA));
    for (const m of this.fluidMaterials) {
      m.color.lerpColors(this.fluidStill, this.fluidPressed, this.lit);
      this.light(m, true);
    }
  }

  /** How much of the print lies under the pads with the wheel at `spin`, 0 to 1. */
  printUnder(spin: number): number {
    return printLift(PRINT_AT - spin - CALLIPER_AT, this.layout.padHalf, PRINT_HALF);
  }

  /** Leans the disc as it has turned; how far its face swings at the pads and stands there now, and how far a print under them lifts the outer one, scene units. */
  private lean(): { swing: number; now: number; lift: number } {
    const { layout, shape, leaning, leanAxis, out } = this;
    const spin = this.spinner.rotation.x;
    const angle = (shape.runoutM * M_TO_SCENE * SHAPE_SCALE) / (2 * layout.outerR);
    // Angles round the axle run against the spin (shapes.ts, around): the high side now stands at −spin.
    leaning.quaternion.setFromAxisAngle(leanAxis.set(0, Math.cos(spin), Math.sin(spin)), angle);
    // Leant about the middle of the hat's plate, where the disc is bolted on.
    leaning.position.set(layout.hubFace, 0, 0).applyQuaternion(leaning.quaternion).multiplyScalar(-1);
    leaning.position.x += layout.hubFace;
    out.swing = angle * layout.pistonAt;
    out.now = out.swing * Math.cos(CALLIPER_AT + spin);
    out.lift = shape.depositM * M_TO_SCENE * SHAPE_SCALE * this.printUnder(spin);
    return out;
  }

  /** The light a part gives off besides its heat: a failure over the highlight, and the pressure under both. */
  private light(m: THREE.MeshStandardMaterial, fluid: boolean): void {
    if (this.damaged.has(m)) {
      m.emissive.copy(this.damageColour);
      m.emissiveIntensity = 1.3;
    } else if (this.highlighted) {
      m.emissive.copy(this.highlightColour);
      m.emissiveIntensity = 0.28;
    } else if (fluid) {
      m.emissive.copy(this.fluidPressed);
      m.emissiveIntensity = 0.75 * this.lit;
    } else {
      m.emissive.setScalar(0);
      m.emissiveIntensity = 1;
    }
  }

  private relight(): void {
    for (const m of this.ownMaterials()) this.light(m, this.fluidMaterials.includes(m));
  }

  private move(name: PieceName, travel: number): void {
    const piece = this.pieces.get(name);
    if (piece) piece.travel = travel;
  }

  setTemperatures(t: BrakeTemperatures): void {
    const { uNodes, uBulk, uHub, uPad, uFluid } = this.look;
    const last = RING_NODES - 1;
    const given = t.nodes ? t.nodes.length - 1 : 0;
    for (let i = 0; i <= last; i++) {
      if (t.nodes && given > 0) {
        const at = (i / last) * given;
        const k = Math.min(given - 1, Math.floor(at));
        uNodes.value[i] = t.nodes[k]! + (t.nodes[k + 1]! - t.nodes[k]!) * (at - k);
      } else {
        const deep = 1 - i / last;
        uNodes.value[i] = t.bulk + (t.surface - t.bulk) * deep * deep;
      }
    }
    uBulk.value = t.bulk;
    uHub.value = t.hub;
    uPad.value = t.pad;
    uFluid.value = t.fluid;
    if (t.hottest !== undefined && t.hottest < this.hottest) this.resetPaint();
    const hot = t.hottest ?? t.bulk;
    if (hot > this.hottest) this.heatPaint(hot);
  }

  /** Turns the dabs whose temperature the disc passes, once and for all. */
  private heatPaint(bulk: number): void {
    const before = this.hottest;
    this.hottest = bulk;
    for (let k = 0; k < HEAT_PAINT.length; k++) {
      const at = HEAT_PAINT[k]!.celsius;
      if (before < at && bulk >= at) this.colourDab(k, true);
    }
  }

  private colourDab(k: number, turnedNow: boolean): void {
    const colour = turnedNow ? this.paintColours[k]!.turned : this.paintColours[k]!.fresh;
    for (let i = k; i < this.paint.count; i += HEAT_PAINT.length) this.paint.setColorAt(i, colour);
    this.paint.instanceColor!.needsUpdate = true;
  }

  /** Fresh dabs, for a new run. */
  resetPaint(): void {
    this.hottest = -Infinity;
    for (let k = 0; k < HEAT_PAINT.length; k++) this.colourDab(k, false);
  }

  /** Whether the dab of HEAT_PAINT[k] has turned. */
  paintTurned(k: number): boolean {
    return this.hottest >= HEAT_PAINT[k]!.celsius;
  }

  setHeatMode(mode: HeatMode): void {
    this.look.uScale.value = mode === 'scale' ? 1 : 0;
  }

  /** Cuts the quarter above the calliper away. */
  setCut(on: boolean): void {
    this.look.uCutBy.value = on ? CUT_BY : 0;
    this.refresh();
  }

  setView(view: ViewMode): void {
    this.view = view;
    for (const g of this.glass) g.mesh.material = view === 'xray' ? g.glass : g.solid;
    this.refresh();
  }

  private refresh(): void {
    const cut = this.look.uCutBy.value > 0;
    const bare = this.view === 'mechanism';
    for (const piece of this.pieces.values()) {
      const outer = piece.name === 'rim' || piece.name === 'nuts' || piece.name === 'tyre' || piece.name === 'shield' || piece.name === 'body' || piece.name === 'carrier' || piece.name === 'fittings';
      for (const node of piece.nodes) node.visible = !(bare && outer);
    }
    this.print.visible = this.shape.depositM > 0;
    for (const mesh of this.sections) mesh.visible &&= cut;
    // The shadow pass knows nothing of the wedge, and a part's own missing quarter would darken its section.
    for (const mesh of this.casters) mesh.castShadow = !cut && !(mesh.material as THREE.Material).transparent;
  }

  setExplode(amount: number): void {
    this.apart = Math.min(1, Math.max(0, amount));
    this.place();
  }

  private away(name: PieceName): readonly [x: number, y: number, z: number] {
    return APART[name === 'hat' && this.brake.hat === 'one-piece' ? 'ring' : name];
  }

  private place(): void {
    for (const piece of this.pieces.values()) {
      const away = this.away(piece.name);
      for (const node of piece.nodes) node.position.set(piece.rest + piece.travel + away[0] * this.apart, away[1] * this.apart, away[2] * this.apart);
    }
  }

  private ownMaterials(part: string | null = null): Set<THREE.MeshStandardMaterial> {
    const out = new Set<THREE.MeshStandardMaterial>();
    const wanted = (mesh: THREE.Object3D): boolean => part === null || mesh.userData.part === part;
    for (const piece of this.pieces.values()) for (const node of piece.nodes) if (wanted(node)) out.add((node as THREE.Mesh).material as THREE.MeshStandardMaterial);
    for (const g of this.glass) if (wanted(g.mesh)) out.add(g.glass).add(g.solid);
    return out;
  }

  /** Marks a part in every view, so that the X-ray's glass shows it as well. */
  setFailure(part: string | null): void {
    this.damaged.clear();
    if (part) for (const m of this.ownMaterials(part)) this.damaged.add(m);
    this.relight();
  }

  setHighlight(on: boolean): void {
    this.highlighted = on;
    this.relight();
  }

  setGhost(alpha: number): void {
    const a = Math.min(1, Math.max(0, alpha));
    for (const m of this.ownMaterials()) {
      let base = this.ghostBase.get(m);
      if (!base) this.ghostBase.set(m, (base = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }));
      const transparent = a < 1 || base.transparent;
      if (m.transparent !== transparent) m.needsUpdate = true;
      m.opacity = base.opacity * a;
      m.transparent = transparent;
      m.depthWrite = a < 1 ? false : base.depthWrite;
    }
  }

  setRenderBand(base: number): void {
    for (const [o, order] of this.orders) o.renderOrder = order + base;
  }

  /** Named points of the brake at rest: the wheel's centre, the hose's port and where the tyre meets the road. */
  anchors(): Record<string, THREE.Vector3> {
    const out: Record<string, THREE.Vector3> = { wheelCentre: new THREE.Vector3(), port: calliper.port(this.layout), discEdge: new THREE.Vector3(this.layout.ringOut, this.layout.outerR, 0) };
    if (this.tyreR !== null) out.contact = new THREE.Vector3(0, -this.tyreR, 0);
    return out;
  }

  dispose(): void {
    disposeTree(this.group);
    for (const g of this.glass) {
      g.glass.dispose();
      g.solid.dispose();
    }
  }
}
