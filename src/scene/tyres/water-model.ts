// The wheel of the scene «Water» (src/ui/tyres/water-scene.ts): a tyre with its type's tread rolls over a glass road under
// water. The film and the wedge are one mesh whose heights water-surface.ts gives; the tread lies on the road over the
// dry part of the print and rides up on the wedge ahead of it (flatten.ts); foam on the water runs into the grooves and
// past them; drops fly off the sides. The wheel stays and the road goes by under it.
//
// Scene units (1 = 100 mm); the road is y = 0, the travel +Z, the spin axis +X. Nothing in a frame allocates.

import * as THREE from 'three';
import type { Millimetres, SceneUnits } from '../../shared/units.ts';
import type { Print, PrintEdges } from '../../tyres/patch.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../../vehicle/tyre-size.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { inert, outOfFrame } from '../arrows.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { OVERLAY_WHITE, ROAD_WATER } from '../palette.ts';
import { wheelGeometry } from '../suspension/wheel-geometry.ts';
import { flattenOnRoad, flattenUniforms, setFlatten } from './flatten.ts';
import { ringGeometry, shapeRing } from './patch-model.ts';
import { casingGeometry, outlineOf, pitchGeometry, RIM_SHARE, roundTheTyre, studsGeometry, TREAD_PATTERNS, type Outline } from './tread-pattern.ts';
import { WATER_PARTS } from './water-parts.ts';
import { carryFleck, dryTo, groovesOf, newShape, pressedAt, riseOf, waterAt, type Fleck, type Groove, type WaterShape } from './water-surface.ts';

export interface WaterLook {
  readonly type: TyreId;
  readonly size: TyreDims;
  /** Of the tread that is left. */
  readonly depth: Millimetres;
}

export interface WaterFrame {
  readonly print: Print;
  /** The share of the print on the road. */
  readonly dry: number;
  /** Standing on the road. */
  readonly water: Millimetres;
  /** How far the wheel has rolled, as the picture shows it. */
  readonly rolled: SceneUnits;
  /** How hard it throws the water about, 0 to 1 [illustration]. */
  readonly thrown: number;
}

const ROAD = { width: 6.6, length: 9 } as const;
/** A film too thin to see is drawn this thick: the road shines, and no wedge grows on it. */
const LEAST_FILM = 0.006;
/** What the stage frames: the foot of the wheel, the wedge ahead of it and the track behind; the same for every tyre. */
const FRAME = { size: [4.2, 2.6, 4.6], at: [0, 0.6, 0.3] } as const;
/** The foot of the wheel, for a close look from its side. */
const FOOT = { size: [2.2, 0.5, 2.3], at: [0, 0.12, 0.35] } as const;
/** What stays clear of the page's words: the print, the water before it and the foot of the tyre; the rest of the wheel may run behind them. */
const SUBJECT = new THREE.Box3(new THREE.Vector3(-1.4, -0.1, -1.4), new THREE.Vector3(1.4, 1, 2));
/** How far 'Take apart' lifts the wheel off the road. */
const LIFTS = 2;
const RUBBER = '#1b1c1e';
const DROPS = 150;
const FLECKS = 110;
/** The drops' flight: how far the wheel rolls meanwhile, how high and how far aside they go. */
const FLIGHT = { rolled: 2.6, up: 0.95, aside: 1.5, back: 1.7 } as const;

const [FILM, WEDGE, FOAM] = [ROAD_WATER.film, ROAD_WATER.wedge, ROAD_WATER.foam].map((colour) => new THREE.Color(colour)) as [THREE.Color, THREE.Color, THREE.Color];
/** How much of what lies behind the water it hides, by where it lies. */
const HIDES = { film: 0.3, wedge: 0.82 } as const;

/** Pseudo-random and the same at every visit: snapshots of the page are compared byte by byte. */
const scatter = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class WaterModel implements SceneModel<WaterFrame> {
  readonly group = new THREE.Group();
  readonly parts = WATER_PARTS;
  /** Where the wheel stands; inside it turns `spin`. */
  private readonly wheel = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly flatten = flattenUniforms();
  private readonly rubber = flattenOnRoad(new THREE.MeshStandardMaterial({ color: RUBBER, emissive: RUBBER, emissiveIntensity: 0.6, roughness: 0.85, side: THREE.DoubleSide }), this.flatten);
  private readonly tread = flattenOnRoad(new THREE.MeshStandardMaterial({ color: '#3b3f44', emissive: '#3b3f44', emissiveIntensity: 0.35, roughness: 0.8, vertexColors: true }), this.flatten);
  private readonly steel = flattenOnRoad(new THREE.MeshStandardMaterial({ color: '#d5dadd', metalness: 0.85, roughness: 0.3 }), this.flatten);
  /** Darker than the patch scene's: from the side it lies behind the page's name. */
  private readonly alloy = new THREE.MeshStandardMaterial({ color: '#6b747a', metalness: 0.7, roughness: 0.45 });
  private readonly road: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly grid: THREE.CanvasTexture;
  private water!: THREE.Mesh;
  /** Unlit: from under the road, where the light never comes, it must look the same. The colours carry its shape (pour). */
  private readonly waterMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  private readonly dryPrint: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly outlined: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly flecks: THREE.InstancedMesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly frame = new THREE.Mesh(new THREE.BoxGeometry(...FRAME.size));
  private look: WaterLook;
  private line!: Outline;
  private treadMeshes: THREE.Mesh[] = [];
  private casing!: THREE.Mesh;
  private rim!: THREE.Mesh;
  private readonly shape = newShape();
  private readonly fleck: Fleck = { x: 0.5, z: 0.5 };
  private poured = '';
  private lifted = 0;
  private stands = 0;
  private view: ViewMode = 'solid';
  private readonly turn = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();

  constructor(look: WaterLook) {
    this.look = look;
    this.group.add(this.wheel, this.frame);
    this.wheel.add(this.spin);
    this.wheel.userData.noFit = true;
    this.group.userData.subject = SUBJECT;
    this.frame.position.set(...FRAME.at);
    this.frame.visible = false;

    // Dark glass with a line every 100 mm, which runs back under the wheel.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#6d8088';
    g.lineWidth = 2;
    g.strokeRect(0, 0, 128, 128);
    this.grid = new THREE.CanvasTexture(canvas);
    this.grid.wrapS = this.grid.wrapT = THREE.RepeatWrapping;
    this.grid.repeat.set(ROAD.width, ROAD.length);
    this.grid.colorSpace = THREE.SRGBColorSpace;
    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD.width, ROAD.length).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#25363c', map: this.grid, transparent: true, opacity: 0.4, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.road.renderOrder = 1;

    const flat = (color: string, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    this.dryPrint = tag(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flat(ROAD_WATER.dry, 0.42)), 'tyr.dry-print');
    this.dryPrint.position.y = 0.006;
    this.dryPrint.renderOrder = 4;
    this.outlined = inert(new THREE.Mesh(outOfFrame(ringGeometry()), flat(OVERLAY_WHITE, 0.95)), 5);
    // From below the road the print lies before the tyre that stands on it; from above the tyre hides it, as it should.
    for (const mesh of [this.dryPrint, this.outlined]) {
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        mesh.material.depthTest = camera.getWorldPosition(this.eye).y > this.group.getWorldPosition(this.origin).y;
      };
    }

    const foam = new THREE.MeshBasicMaterial({ color: FOAM, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    this.flecks = inert(new THREE.InstancedMesh(outOfFrame(new THREE.CircleGeometry(0.014, 8).rotateX(-Math.PI / 2)), foam, FLECKS), 3);
    this.drops = inert(new THREE.InstancedMesh(outOfFrame(new THREE.IcosahedronGeometry(0.03, 1)), new THREE.MeshStandardMaterial({ color: FOAM, emissive: FOAM, emissiveIntensity: 0.3, roughness: 0.2, transparent: true, opacity: 0.8 }), DROPS), 6);
    this.flecks.frustumCulled = this.drops.frustumCulled = false;

    const ground = new THREE.Group();
    ground.userData.noFit = true;
    ground.add(this.road, this.dryPrint, this.outlined, this.flecks, this.drops);
    this.group.add(ground);
    this.build();
  }

  /** Another type, size or depth of tread: the tyre and the water's grid, whose lines run along the grooves, are built anew. */
  setLook(look: WaterLook): void {
    const { size, depth, type } = this.look;
    if (look.type === type && look.depth === depth && look.size.widthMm === size.widthMm && look.size.aspect === size.aspect && look.size.rimIn === size.rimIn) return;
    this.look = look;
    this.build();
  }

  private build(): void {
    this.drop();
    const { type, size, depth } = this.look;
    this.line = outlineOf(size, (outerDiameterM({ ...size, speed: '' }) / 2) * 10);
    const { line } = this;
    const pattern = TREAD_PATTERNS[type];
    const deep = depth / 100;
    this.casing = tag(new THREE.Mesh(casingGeometry(line, deep), this.rubber), 'tyr.wet-tyre');
    this.treadMeshes = [tag(roundTheTyre(pitchGeometry(pattern, line, deep), this.tread, pattern.pitches), 'tyr.wet-tread')];
    const studs = studsGeometry(pattern, line);
    if (studs) this.treadMeshes.push(tag(roundTheTyre(studs, this.steel, pattern.pitches), 'tyr.wet-tread'));
    const rimWidth = 2 * line.half * RIM_SHARE;
    this.rim = tag(new THREE.Mesh(wheelGeometry(line.rim, rimWidth, Math.min(0.35, rimWidth / 2 - 0.15)), this.alloy), 'tyr.wet-wheel');
    this.spin.add(this.casing, ...this.treadMeshes, this.rim);

    this.shape.grooves = groovesOf(pattern, line.half);
    this.shape.tread = deep;
    this.shape.radius = line.radius;
    this.water = tag(new THREE.Mesh(waterGrid(this.shape.grooves, line.half), this.waterMaterial), 'tyr.water');
    this.water.renderOrder = 2;
    this.water.userData.pickLast = true;
    this.road.parent!.add(this.water);
    this.poured = '';
    this.setView(this.view);
  }

  private drop(): void {
    for (const mesh of [...this.spin.children, ...(this.water ? [this.water] : [])] as THREE.Mesh[]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    }
  }

  update(frame: WaterFrame): void {
    this.lay(frame);
    this.roll(frame);
    this.carry(frame.rolled);
    this.throw(frame);
  }

  /** The print, what of it is dry, and the water over and round it. */
  private lay({ print, dry, water }: WaterFrame): void {
    const s = this.shape;
    s.film = Math.max(LEAST_FILM, water / 100);
    s.half = print.width / 200;
    s.front = print.length / 200;
    s.dry = dry;
    this.stands = s.radius - print.sag / 100;
    const length = 2 * s.front * dry;
    this.dryPrint.visible = length > 1e-4;
    this.dryPrint.scale.set(2 * s.half, 1, Math.max(1e-4, length));
    this.dryPrint.position.z = -s.front + length / 2;
    const key = `${s.film}|${s.half}|${s.front}|${dry}`;
    if (key === this.poured) return;
    this.poured = key;
    shapeRing(this.outlined.geometry, print);
    pour(this.water.geometry, s);
  }

  /** Turns the wheel; the tread is flattened in the road's frame, whatever its turn. */
  private roll({ print, rolled }: WaterFrame): void {
    const s = this.shape;
    const angle = (rolled / this.stands) % (2 * Math.PI);
    this.spin.rotation.x = angle;
    this.wheel.position.y = this.stands + this.lifted * LIFTS;
    const u = this.flatten;
    setFlatten(u, 0, this.stands, s.radius, print, evenEdges(print));
    u.uHeadingFromHub.value.multiply(this.turn.makeRotationX(angle));
    u.uUpInHub.value.set(0, Math.cos(angle), -Math.sin(angle));
    const from = dryTo(s);
    u.uLift.value.set(s.dry < 1 ? riseOf(s) : 0, from, Math.max(1e-3, s.front - from));
    this.grid.offset.y = -(rolled % 1);
  }

  /** The foam lies on the water of the road and comes with it. */
  private carry(rolled: number): void {
    const { shape: s, fleck } = this;
    const at = this.flecks.instanceMatrix.array;
    const { width, length } = ROAD;
    for (let i = 0; i < FLECKS; i++) {
      // More of it in the wheel's own way, where there is something to see.
      fleck.x = (scatter(i, 1) - 0.5) * (i % 3 ? 2.3 * s.half : 0.94 * width);
      fleck.z = length / 2 - (((scatter(i, 2) * length + rolled) % length) + length) % length;
      carryFleck(s, fleck);
      place(at, i, 0.6 + 0.8 * scatter(i, 3), fleck.x, Math.max(0.004, 0.6 * waterAt(s, fleck.x, fleck.z)), fleck.z, 5);
    }
    this.flecks.instanceMatrix.needsUpdate = true;
  }

  /** Drops off both sides of the print, more of them the faster it rolls and the deeper the water. */
  private throw({ rolled, thrown }: WaterFrame): void {
    const s = this.shape;
    const at = this.drops.instanceMatrix.array;
    const flying = Math.round(DROPS * Math.min(1, thrown));
    this.drops.count = flying;
    this.drops.visible = flying > 0;
    for (let i = 0; i < flying; i++) {
      const along = scatter(i, 4) + rolled / (FLIGHT.rolled * (0.7 + 0.6 * scatter(i, 5)));
      const t = along - Math.floor(along);
      const side = i % 2 ? 1 : -1;
      const reach = 0.35 + 0.65 * scatter(i, 6);
      const force = 0.35 + 0.65 * thrown;
      const x = side * (s.half + 0.05 + FLIGHT.aside * reach * force * t);
      const y = s.film + 4 * FLIGHT.up * scatter(i, 7) * force * t * (1 - t);
      const z = s.front * (1.4 - 2 * scatter(i, 8)) - FLIGHT.back * t;
      place(at, i, (0.35 + 0.65 * scatter(i, 9)) * (1 - 0.5 * t), x, y, z, 1);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  setView(view: ViewMode): void {
    this.view = view;
    const glass = view === 'xray';
    this.casing.visible = this.rim.visible = view !== 'mechanism';
    for (const [material, opacity] of [[this.rubber, 0.12], [this.tread, 0.3], [this.alloy, 0.16]] as const) {
      material.transparent = glass;
      material.opacity = glass ? opacity : 1;
      material.depthWrite = !glass;
      material.needsUpdate = true;
    }
  }

  /** The wheel comes off the road, so that the print and the water under it lie open. */
  setExplode(amount: number): void {
    this.lifted = amount;
    this.wheel.position.y = this.stands + amount * LIFTS;
  }

  /** The foot of the wheel with the wedge ahead of it: a box for Stage.focus. */
  foot(): THREE.Box3 {
    return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...FOOT.at), new THREE.Vector3(...FOOT.size));
  }

  setFailure(): void {
    // Nothing of it breaks here.
  }

  dispose(): void {
    this.drop();
    disposeTree(this.group);
    for (const material of [this.rubber, this.tread, this.steel, this.alloy, this.waterMaterial]) material.dispose();
    this.flecks.dispose();
    this.drops.dispose();
    this.grid.dispose();
  }
}

/** An upright wheel's print has both its edges alike. */
const edges: { inner: Millimetres; outer: Millimetres } = { inner: 0 as Millimetres, outer: 0 as Millimetres };
const evenEdges = ({ length }: Print): PrintEdges => {
  edges.inner = edges.outer = length;
  return edges;
};

/** Writes an instance that only grows and moves; `long` stretches it along the road. */
function place(into: THREE.TypedArray, i: number, scale: number, x: number, y: number, z: number, long: number): void {
  const at = 16 * i;
  into[at] = into[at + 5] = scale;
  into[at + 10] = scale * long;
  into[at + 12] = x;
  into[at + 13] = y;
  into[at + 14] = z;
}

const span = (from: number, to: number, step: number): number[] => {
  const n = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

/** The grid of the water's surface: close under the wheel, with a line on both sides of every edge of a groove. */
function waterGrid(grooves: readonly Groove[], half: number): THREE.BufferGeometry {
  const edge = ROAD.width / 2;
  const end = ROAD.length / 2;
  const near = half + 0.6;
  const lips = grooves.flatMap(({ from, to }) => [from - 0.002, from + 0.002, to - 0.002, to + 0.002]);
  const across = [-edge, ...span(-edge, -near, 0.3), ...span(-near, near, 0.09), ...lips, ...span(near, edge, 0.3), edge].sort((a, b) => a - b);
  const along = [-end, ...span(-end, -1.3, 0.25), ...span(-1.3, 1.6, 0.04), ...span(1.6, end, 0.25), end];
  const [cols, rows] = [across.length, along.length];
  const position = new Float32Array(cols * rows * 3);
  along.forEach((z, j) => across.forEach((x, i) => {
    position[3 * (j * cols + i)] = x;
    position[3 * (j * cols + i) + 2] = z;
  }));
  const index: number[] = [];
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < cols; i++) {
    const a = j * cols + i;
    index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cols * rows * 4), 4));
  geometry.setIndex(index);
  geometry.userData = { cols, rows };
  // For the pointer; the heights change it by next to nothing.
  geometry.computeBoundingSphere();
  return geometry;
}

const blend = (open: number, wedge: number, pressed: number, foam: number, foamy: number): number => {
  const water = open + (wedge - open) * pressed;
  return water + (foam - water) * foamy;
};

/** Sets the heights and the colours of the water: the open film, the wedge that carries the tread, foam on the heap. */
function pour(geometry: THREE.BufferGeometry, s: WaterShape): void {
  const { cols, rows } = geometry.userData as { cols: number; rows: number };
  const at = geometry.getAttribute('position').array as Float32Array;
  const colour = geometry.getAttribute('color').array as Float32Array;
  // Thin water is clear, as it is on a road.
  const deep = 0.35 + 0.65 * Math.min(1, s.film / 0.05);
  for (let n = 0; n < cols * rows; n++) {
    const x = at[3 * n]!;
    const z = at[3 * n + 2]!;
    const i = n % cols;
    const j = (n - i) / cols;
    // The film ends in a wall down to the road.
    const rim = i === 0 || j === 0 || i === cols - 1 || j === rows - 1;
    const height = waterAt(s, x, z);
    const pressed = pressedAt(s, x, z);
    // A little under the rubber it carries, so that the two do not fight for the same place.
    at[3 * n + 1] = rim ? 0 : (1 - 0.2 * pressed) * height;
    const foam = (1 - pressed) * Math.min(1, Math.max(0, (height - s.film) / (1.3 * s.film)));
    colour[4 * n] = blend(FILM.r, WEDGE.r, pressed, FOAM.r, foam);
    colour[4 * n + 1] = blend(FILM.g, WEDGE.g, pressed, FOAM.g, foam);
    colour[4 * n + 2] = blend(FILM.b, WEDGE.b, pressed, FOAM.b, foam);
    // The cleared track behind the print is as clear as its water is thin.
    const cleared = Math.min(1, height / s.film);
    colour[4 * n + 3] = (cleared * HIDES.film + 0.4 * foam + (HIDES.wedge - HIDES.film) * pressed) * deep;
  }
  geometry.getAttribute('position').needsUpdate = true;
  geometry.getAttribute('color').needsUpdate = true;
}
