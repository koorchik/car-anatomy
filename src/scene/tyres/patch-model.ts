// The wheel of the scene «Patch» (src/ui/tyres/patch-scene.ts): a tyre with its type's tread on a glass road, flattened
// over exactly the print the model works out, that print painted under it with the factory tyre's print as a ghost, and
// the forces as arrows. The wheel, the cut layers of the X-ray and the road are the suspensions' TyreModel; what is new
// stands here. Scene units (1 = 100 mm); the road is y = 0, the travel +Z, and the wheel is a left one: the car is
// towards −X.

import * as THREE from 'three';
import type { Celsius, Millimetres, Newtons, Radians } from '../../shared/units.ts';
import type { Print, PrintEdges } from '../../tyres/patch.ts';
import type { ContactPatch } from '../../vehicle/tyre-patch.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, overlayMaterial, outOfFrame } from '../arrows.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { OVERLAY_WHITE, SUSPENSION_FORCE } from '../palette.ts';
import { paintPatch } from '../suspension/patch-paint.ts';
import { TyreModel, type Carcass } from '../suspension/tyre-model.ts';
import { PATCH_PARTS } from './patch-parts.ts';
import { belowTread, casingGeometry, outlineOf, pitchGeometry, roundTheTyre, studsGeometry, TREAD_PATTERNS } from './tread-pattern.ts';
import { flattenOnRoad, flattenUniforms, setFlatten } from './flatten.ts';
import { treadColour } from './heat-colour.ts';

export interface PatchLook {
  readonly type: TyreId;
  readonly size: TyreDims;
  /** Of the tread that is left. */
  readonly depth: Millimetres;
  readonly carcass: Carcass;
}

export interface PatchFrame {
  /** Slip angle: positive turns the wheel's heading to the right of the travel. */
  readonly slip: Radians;
  /** Negative leans the top towards the car. */
  readonly camber: Radians;
  readonly print: Print;
  readonly edges: PrintEdges;
  /** Where the tread sticks and where it slides. */
  readonly contact: ContactPatch;
  readonly ghost: Print;
  readonly temperature: Celsius;
  readonly load: Newtons;
  /** The road's force on the tyre: along (positive drives) and across (positive to the wheel's right). */
  readonly along: Newtons;
  readonly across: Newtons;
}

/** Scene units of arrow for a newton: 4 kN is as long as the wheel's radius is not quite. */
const UNITS_PER_N = 1 / 2200;
const ARROW_WIDTHS = [0.055, 0.04];
/** The live print is drawn in strips across, so that its edges may differ in length. */
const STRIPS = 12;
/** The prints lie this far over the road; the ghost under the live one. */
const LIVE_Y = 0.016;
const GHOST_Y = 0.012;
const LINE = 0.028;
/** The tread stays rubber under its heat's colour. */
const RUBBER = new THREE.Color('#1b1c1e');
const HEAT_SHARE = 0.42;
/**
 * What the stage frames, scene units: the foot of the wheel, not all of it, so that the prints are large. It is the same
 * for every tyre, and so a wider or a shorter print looks it.
 */
const FRAME = { size: [3.9, 2.9, 4.4], at: [0, 0.75, 0] } as const;
/** What stays clear of the page's words: the contact patch and the foot of the tyre on it; the rest of the wheel may run behind them. */
const SUBJECT = new THREE.Box3(new THREE.Vector3(-1.4, -0.1, -1.6), new THREE.Vector3(1.4, 1, 1.6));
/** The layers of the cut that reach this far under the tread's surface are flattened with it, scene units. */
const CUT_BELOW = 0.45;

export class PatchModel implements SceneModel<PatchFrame> {
  readonly group = new THREE.Group();
  readonly parts = PATCH_PARTS;
  private readonly wheel: TyreModel;
  private look: PatchLook;
  private readonly flatten = flattenUniforms();
  private readonly rubber = flattenOnRoad(new THREE.MeshStandardMaterial({ color: RUBBER, roughness: 0.85, side: THREE.DoubleSide }), this.flatten);
  private readonly tread = flattenOnRoad(new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true }), this.flatten);
  private readonly steel = flattenOnRoad(new THREE.MeshStandardMaterial({ color: '#d5dadd', metalness: 0.85, roughness: 0.3 }), this.flatten);
  /** The whole tyre of the solid view, in the wheel's frame. */
  private readonly solid = new THREE.Group();
  private readonly prints = new THREE.Group();
  private readonly live: THREE.Mesh;
  private readonly ghost: THREE.Mesh;
  private readonly ghostLine: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private readonly arrows: Arrows;
  private readonly arrowParts = { shaft: arrowShaftGeometry(), head: arrowHeadGeometry(), material: overlayMaterial(OVERLAY_WHITE) };
  private readonly forces = new THREE.Group();
  private readonly frame = new THREE.Mesh(new THREE.BoxGeometry(...FRAME.size));
  private readonly materials: THREE.Material[];
  private painted = '';
  private readonly heat = new THREE.Color();
  private readonly eye = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();

  constructor(look: PatchLook) {
    this.look = look;
    this.wheel = new TyreModel({ size: { ...look.size, speed: '' }, carcass: look.carcass }, { bare: true });
    this.wheel.wheelFrame.add(this.solid);
    this.group.add(this.wheel.group, this.prints, this.forces, this.frame);
    this.wheel.group.userData.noFit = this.prints.userData.noFit = true;
    this.group.userData.subject = SUBJECT;
    this.frame.position.set(...FRAME.at);
    this.frame.visible = false;

    // The canvas has the leading edge on its right and the wheel's left at its top, as paintPatch draws.
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const flat = (opacity: number, map: THREE.Texture | null = null): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ map, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const [liveMat, ghostMat, lineMat] = [flat(0.9, this.texture), flat(0.16), flat(0.95)];
    this.materials = [this.rubber, this.tread, this.steel, liveMat, ghostMat, lineMat, this.arrowParts.material];
    this.live = tag(new THREE.Mesh(printGeometry(), liveMat), 'susp.contact-patch');
    this.live.renderOrder = 3;
    this.ghost = inert(new THREE.Mesh(outOfFrame(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), ghostMat), 2);
    this.ghostLine = inert(new THREE.Mesh(outOfFrame(ringGeometry()), lineMat), 5);
    // From below the road the prints lie before the tyre that stands on them; from above it hides them, as it should.
    for (const mesh of [this.live, this.ghost, this.ghostLine]) {
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        (mesh.material as THREE.Material).depthTest = camera.getWorldPosition(this.eye).y > this.group.getWorldPosition(this.origin).y;
      };
    }
    this.prints.add(this.ghost, this.live, this.ghostLine);

    const { shaft, head, material } = this.arrowParts;
    this.arrows = new Arrows(shaft, head, material, [SUSPENSION_FORCE.tyre, SUSPENSION_FORCE.weight], ARROW_WIDTHS);
    this.forces.add(this.arrows.shafts, this.arrows.heads);
    this.buildTread();
    this.dressCut();
  }

  /** Another type, size, depth of tread or carcass: what differs is built anew. */
  setLook(look: PatchLook): void {
    const { size, depth, type, carcass } = this.look;
    const resized = look.size.widthMm !== size.widthMm || look.size.aspect !== size.aspect || look.size.rimIn !== size.rimIn;
    this.look = look;
    if (resized || look.carcass !== carcass) {
      this.wheel.setLook({ size: { ...look.size, speed: '' }, carcass: look.carcass });
      this.dressCut();
    }
    if (resized || look.type !== type || look.depth !== depth) this.buildTread();
  }

  private get outline() {
    return outlineOf(this.look.size, this.wheel.outerRadiusM * 10);
  }

  private buildTread(): void {
    this.dropTread();
    const { type, depth } = this.look;
    const line = this.outline;
    const pattern = TREAD_PATTERNS[type];
    const deep = depth / 100;
    const casing = tag(new THREE.Mesh(casingGeometry(line, deep), this.rubber), 'susp.tyre');
    const tread = tag(roundTheTyre(pitchGeometry(pattern, line, deep), this.tread, pattern.pitches), 'susp.tyre-tread');
    this.solid.add(casing, tread);
    const studs = studsGeometry(pattern, line);
    if (studs) this.solid.add(tag(roundTheTyre(studs, this.steel, pattern.pitches), 'susp.tyre-tread'));
    for (const mesh of this.solid.children) mesh.castShadow = true;
  }

  private dropTread(): void {
    for (const mesh of [...this.solid.children] as THREE.Mesh[]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    }
  }

  /** The layers of the X-ray lie down on the road with the tread. */
  private dressCut(): void {
    const line = this.outline;
    for (const layer of this.wheel.cutaway as readonly THREE.Mesh[]) {
      belowTread(layer.geometry, line, CUT_BELOW);
      flattenOnRoad(layer.material as THREE.Material, this.flatten);
    }
  }

  update(frame: PatchFrame): void {
    const { print, edges, contact, ghost, slip, camber, load, along, across } = frame;
    this.wheel.update({ alpha: slip, camber, patch: contact });
    const radius = this.wheel.outerRadiusM * 10;
    const loaded = radius - print.sag / 100;
    setFlatten(this.flatten, camber, loaded, radius, print, edges);
    this.prints.rotation.y = this.forces.rotation.y = -slip;
    shapePrint(this.live.geometry, print, edges);
    this.ghost.scale.set(ghost.width / 100, 1, ghost.length / 100);
    this.ghost.position.y = GHOST_Y;
    shapeRing(this.ghostLine.geometry, ghost);
    this.paint(contact);
    this.warm(frame.temperature);
    // The wheel's left is +X in its heading's frame, and the force across is counted to its right.
    this.arrows.set(0, 0, LIVE_Y, 0, -across * UNITS_PER_N, 0, along * UNITS_PER_N);
    const push = load * UNITS_PER_N;
    this.arrows.set(1, loaded * Math.sin(camber), loaded * Math.cos(camber) + push, 0, 0, -push, 0);
    this.arrows.commit();
  }

  private paint({ phi, dirY }: ContactPatch): void {
    const key = `${phi.toFixed(3)}|${dirY.toFixed(2)}`;
    if (key === this.painted) return;
    this.painted = key;
    const ctx = this.canvas.getContext('2d')!;
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);
    paintPatch(ctx, { phi, across: dirY, x0: 3, y0: 3, w: width - 6, h: height - 6, leadRight: true, lines: false });
    this.texture.needsUpdate = true;
  }

  /** The tread's colour says its temperature against the type's window; the X-ray's layer of it too. */
  private warm(at: Celsius): void {
    treadColour(this.look.type, at, this.heat);
    this.heat.lerp(RUBBER, 1 - HEAT_SHARE);
    const colour = (material: THREE.MeshStandardMaterial, glow: number): void => {
      material.color.copy(this.heat);
      material.emissive.copy(this.heat);
      material.emissiveIntensity = glow;
    };
    // The road is seen from below, where hardly any light falls.
    colour(this.tread, 0.22);
    for (const layer of this.wheel.cutaway as readonly THREE.Mesh[]) if (layer.userData.part === 'susp.tyre-tread') colour(layer.material as THREE.MeshStandardMaterial, 0.35);
  }

  /** Bounds of the whole wheel, where the stage frames only its foot. */
  whole(): THREE.Box3 {
    return new THREE.Box3().setFromObject(this.wheel.group);
  }

  setView(view: ViewMode): void {
    this.solid.visible = view === 'solid';
    this.wheel.setView(view);
  }

  setExplode(amount: number): void {
    this.wheel.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.wheel.setFailure(part);
  }

  anchors(): Record<string, THREE.Vector3> {
    return this.wheel.anchors();
  }

  dispose(): void {
    this.dropTread();
    this.arrows.dispose();
    this.wheel.dispose();
    disposeTree(this.group);
    for (const material of this.materials) material.dispose();
    this.arrowParts.shaft.dispose();
    this.arrowParts.head.dispose();
    this.texture.dispose();
  }
}

/** The live print: strips across it, its corners set by shapePrint. */
function printGeometry(): THREE.BufferGeometry {
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= STRIPS; i++) {
    uv.push(0, i / STRIPS, 1, i / STRIPS);
    if (i < STRIPS) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STRIPS + 1) * 6), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

function shapePrint(geometry: THREE.BufferGeometry, { width }: Print, { inner, outer }: PrintEdges): void {
  const at = geometry.getAttribute('position');
  for (let i = 0; i <= STRIPS; i++) {
    const share = i / STRIPS;
    const half = (inner + (outer - inner) * share) / 200;
    const x = ((share - 0.5) * width) / 100;
    at.setXYZ(2 * i, x, LIVE_Y, -half);
    at.setXYZ(2 * i + 1, x, LIVE_Y, half);
  }
  at.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/** The ghost's outline: a frame of an even line, its corners set by shapeRing. */
export function ringGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
  geometry.setIndex([0, 1, 2, 3].flatMap((i) => {
    const j = (i + 1) % 4;
    return [i, j, j + 4, i, j + 4, i + 4];
  }));
  return geometry;
}

export function shapeRing(geometry: THREE.BufferGeometry, { width, length }: Pick<Print, 'width' | 'length'>): void {
  const at = geometry.getAttribute('position');
  const [x, z] = [width / 200, length / 200];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, k], n) => {
    at.setXYZ(n, i! * x, GHOST_Y, k! * z);
    at.setXYZ(n + 4, i! * (x - LINE), GHOST_Y, k! * (z - LINE));
  });
  at.needsUpdate = true;
}
