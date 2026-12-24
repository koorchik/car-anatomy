// The one 3D stage of the site: renderer, studio light, shadow floor, orbit camera, framing in the free part of the
// window, part picking and the resolution a machine can keep up with (the plan of the whole car, the stage for
// every section). Every section shows its model here through SceneModel (model-types.ts); several models at once come as
// one composed model. The pure parts are in camera-moves.ts and stage-quality.ts.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_FAR, CameraMove, DEFAULT_MOVE_S, farPlane, fitDistance, outlineDistance, presetDirection, type CameraPose, type CameraPreset, type FocusOptions, type FrameView, type Insets, type MoveOptions } from './camera-moves.ts';
import type { SceneModel, Standing } from './model-types.ts';
import { partInfo, type PartInfo } from './parts-registry.ts';
import { QualityGovernor } from './stage-quality.ts';
import { SlowOrbit } from './slow-orbit.ts';
import { placeModel, shapePoints, type Place, type StageRoom } from './stage-room.ts';

export type { CameraPreset, FocusOptions, Insets, MoveOptions } from './camera-moves.ts';
export type { StageRoom } from './stage-room.ts';

/** Studio lighting captured as an environment map, so metal has something to reflect. */
function buildStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#10262e');
  const panel = (color: string, intensity: number, w: number, h: number, x: number, y: number, z: number): void => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  panel('#fff4e4', 7, 8, 5, 0, 9, 2); // overhead softbox
  panel('#ffe2c4', 4, 3, 9, -9, 2, 4); // warm side
  panel('#a9dcf0', 3.2, 3, 9, 9, 2, -3); // cool side
  panel('#d6f1ff', 1.8, 10, 1.5, 0, 1, -9.5); // rim strip
  panel('#3e6a78', 1, 20, 20, 0, -7, 0); // floor bounce
  panel('#bcd6df', 1.5, 14, 8, 0, 1, 10); // large front fill, so metal facing the viewer isn't black
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose();
  return env;
}

/** The part under a ray hit: a merged mesh of the systems layers keeps one key per vertex, an instanced one per instance. */
export function partKeyOf(hit: THREE.Intersection): string | undefined {
  const o = hit.object;
  const table = o.userData.partOf as string[] | undefined;
  const index = (o as THREE.Mesh).geometry?.getAttribute('aPart');
  if (table && index && hit.face) return table[index.getX(hit.face.a)];
  const instances = o.userData.instanceParts as string[] | undefined;
  if (instances && hit.instanceId !== undefined) return instances[hit.instanceId];
  return o.userData.part as string | undefined;
}

/** The system a picked object belongs to: its own userData.system or its nearest ancestor's. */
export function systemOf(object: THREE.Object3D): string | null {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    const system = o.userData.system as string | undefined;
    if (system) return system;
  }
  return null;
}

/** Bounds of a model without what sits outside it on purpose (userData.noFit), such as the systems layers' hose stubs. */
export function fitBox(root: THREE.Object3D): THREE.Box3 {
  const skipped: Array<[THREE.Object3D, THREE.Object3D]> = [];
  root.traverse((o) => {
    if (o !== root && o.userData.noFit && o.parent) skipped.push([o, o.parent]);
  });
  for (const [o, parent] of skipped) parent.remove(o);
  const box = new THREE.Box3().setFromObject(root);
  for (const [o, parent] of skipped) parent.add(o);
  return box;
}

/** The corners of the box of each part of a model, from `centre`, without what sits outside it on purpose (fitBox). */
function partCorners(root: THREE.Object3D, centre: THREE.Vector3): THREE.Vector3[] {
  const corners: THREE.Vector3[] = [];
  const box = new THREE.Box3();
  const visit = (o: THREE.Object3D): void => {
    if (o !== root && o.userData.noFit) return;
    const { geometry } = o as THREE.Mesh;
    if (geometry) {
      if (o instanceof THREE.InstancedMesh) {
        o.computeBoundingBox();
        box.copy(o.boundingBox!);
      } else {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        box.copy(geometry.boundingBox!);
      }
      if (!box.isEmpty()) {
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld).sub(centre));
      }
    }
    for (const child of o.children) visit(child);
  };
  visit(root);
  return corners;
}

/** What sits under a point of the canvas. */
export interface PartPick {
  key: string;
  info: PartInfo;
  /** The system it belongs to (userData.system on it or its nearest ancestor that has one), such as a car's gearbox. */
  system: string | null;
}

/**
 * The part a ray names among its hits, nearest first: a drilling drawn over everything as it is seen, then the first
 * solid part, then the first glass one, and an outer shell that wraps everything (a car's body, userData.pickLast) only
 * when no other glass answers. Hidden objects and parts without a card are passed over.
 *
 * `standingOf` says what a focus or a step has lit or faded (SceneModel.standing). A lit part comes before the glass and
 * the ghosts in front of it, though not before a solid part that hides it from sight. A faded one answers only where
 * nothing else does: a ghost the visitor hardly sees must not take the tap meant for what stands inside it.
 */
export function pickFrom(hits: THREE.Intersection[], infoOf: (key: string) => PartInfo | null, standingOf?: (hit: THREE.Intersection) => Standing | null): PartPick | null {
  const shown = (hit: THREE.Intersection): boolean => {
    for (let obj: THREE.Object3D | null = hit.object; obj; obj = obj.parent) if (!obj.visible) return false;
    return true;
  };
  const picked = (hit: THREE.Intersection, key: string, info: PartInfo): PartPick => ({ key, info, system: systemOf(hit.object) });
  // Drillings inside a solid shaft are drawn over everything, so they are picked as they are seen.
  for (const hit of hits) {
    const key = hit.object.userData.overlay && shown(hit) ? partKeyOf(hit) : undefined;
    const info = key ? infoOf(key) : null;
    if (key && info) return picked(hit, key, info);
  }
  // A lit part seen through glass that is lit as well (a differential in its case) is the one meant: the glass waits.
  let litGlass: PartPick | null = null;
  let fallback: PartPick | null = null;
  // An outer shell that wraps everything (a car's body, userData.pickLast) answers only when no other glass does.
  let last: PartPick | null = null;
  let faded: PartPick | null = null;
  let fadedLast: PartPick | null = null;
  for (const hit of hits) {
    if (!shown(hit)) continue;
    const key = partKeyOf(hit);
    if (!key) continue;
    const info = infoOf(key);
    if (!info) continue;
    const material = (hit.object as THREE.Mesh).material as THREE.Material;
    const standing = standingOf?.(hit);
    if (standing?.lit) {
      // A part lit in a faded model is transparent only because the model is.
      if (!material.transparent || standing.faded) return picked(hit, key, info);
      litGlass ??= picked(hit, key, info);
      continue;
    }
    if (standing?.faded) {
      if (hit.object.userData.pickLast) fadedLast ??= picked(hit, key, info);
      else faded ??= picked(hit, key, info);
      continue;
    }
    if (material.transparent) {
      if (hit.object.userData.pickLast) last ??= picked(hit, key, info);
      else fallback ??= picked(hit, key, info);
      continue;
    }
    return litGlass ?? picked(hit, key, info);
  }
  return litGlass ?? fallback ?? last ?? faded ?? fadedLast;
}

/** A free height under this, px, is a low stage: a phone held sideways, or a small laptop under a tall dash. */
const LOW_STAGE_PX = 200;
/** How far back from its outline a model stands there. */
const LOW_STAGE_AIR = 1.12;
/** A camera this much nearer or farther than the stage put it, as a share, was moved by the visitor. */
const MOVED = 0.01;
/** How much farther than its frame the visitor may take the camera from a model. */
const ZOOM_OUT = 2.2;

/** How a model arrives on the stage. */
export interface ModelOptions {
  /** Direction from the model toward the camera when the view is reset; the stage's own three-quarter view if left out. */
  home?: readonly [number, number, number];
  /** Keep the camera's angle: the same page's next model. */
  keepCamera?: boolean;
  /**
   * With keepCamera, stay at the same distance too, so that a smaller model looks smaller. It only refits if the new
   * model stops fitting or would be lost in the frame.
   */
  keepScale?: boolean;
  /** How much larger than this model to frame for: the biggest model it is compared with on its page. */
  frameScale?: number;
  /** How tightly the model fills the free area (Stage.fitScale); the current one if left out. */
  fitScale?: number;
  /** On a stage taller than it is wide, stand back until no part of the model is past its sides (a phone held upright). */
  wholeWidth?: boolean;
}

/** Where the shadow floor lies, and how wide it is. */
export interface Ground {
  /** Height of the ground, scene units: lower for a rig that stands below the model's own base. */
  y: number;
  /** Side of the floor, scene units; left out, it follows the framed radius. */
  size?: number;
}

/** Framed radius up to which the floor, the shadow and the key light's reach stay as they are for an engine. */
const GROUND_RADIUS = 10;
const FLOOR_SIZE = 60;
const KEY_OFFSET = new THREE.Vector3(5, 9, 6);

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly canvas: HTMLCanvasElement;
  private readonly floor: THREE.Mesh;
  private readonly key: THREE.DirectionalLight;
  private model: SceneModel<unknown> | null = null;
  /** Things beside the engine that do not shake with it, such as a dyno. Framed and picked with the model. */
  readonly extras = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  /** The words over the stage and how far it reaches (resize); null: the insets are all there is, as on a phone. */
  private room: StageRoom | null = null;
  /** Where the camera's target stands, px from the middle of the window, and where a move of the camera takes it. */
  private spot = { x: 0, y: 0 };
  private spotMove: { from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
  private width = 1;
  private height = 1;
  private readonly quality = new QualityGovernor();
  private groundSize: number | null = null;
  /** A camera move under way (setCameraPreset, focus); null when the camera rests or the visitor holds it. */
  private move: CameraMove | null = null;
  private reducedMotion = false;
  private readonly orbiting: SlowOrbit;
  /** Held still for a snapshot: the resolution stays put and the orbit does not pick itself back up. */
  private frozen = false;
  /** How tightly the model fills the free area. Below 1 it may reach under the panels when turned. */
  fitScale = 0.68;
  private frameScale = 1;
  private wholeWidth = false;
  /** The distance the shell framed the model at: another one is the visitor's own. */
  private framedAt = 0;
  /** The model stands at the last one's scale, to be compared with it. */
  private neighbours = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.environment = buildStudioEnv(this.renderer);
    this.scene.environmentIntensity = 0.95;

    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, CAMERA_FAR);
    this.camera.position.set(6, 3.2, 7);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.addEventListener('start', () => {
      this.orbiting.grab();
      // The visitor takes the camera: a move under way stops where it is.
      this.move = null;
    });
    this.controls.addEventListener('end', () => {
      this.orbiting.letGo(performance.now());
    });

    this.key = new THREE.DirectionalLight('#fff1e0', 2.1);
    this.key.position.set(5, 9, 6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 5;
    this.scene.add(this.key);
    const rim = new THREE.DirectionalLight('#a7dcf0', 0.85);
    rim.position.set(-6, 3, -6);
    this.scene.add(rim);

    // A unit square scaled to the floor's size, which follows the framed radius (fit).
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.42, color: '#04141a' }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.02;
    this.floor.scale.set(FLOOR_SIZE, FLOOR_SIZE, 1);
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.scene.add(this.extras);

    const motion = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reducedMotion = motion?.matches ?? false;
    this.orbiting = new SlowOrbit(this.controls, this.reducedMotion);
    motion?.addEventListener('change', (event) => {
      this.reducedMotion = event.matches;
      this.orbiting.reduce(event.matches);
    });
  }

  /**
   * Where the shadow floor lies: lower for a rig that stands below the model's own base. The floor and the shadow
   * follow the framed radius unless `size` fixes the floor's side.
   */
  setGround(ground: Ground): void {
    this.groundSize = ground.size ?? null;
    this.floor.position.y = ground.y - 0.02;
    if (this.groundSize !== null) this.floor.scale.set(this.groundSize, this.groundSize, 1);
  }

  /** Whether the key light casts shadows on the floor (setShadows). */
  get shadows(): boolean {
    return this.renderer.shadowMap.enabled;
  }

  /**
   * Turns the floor's shadow on or off: off, the shadow pass and the floor are not drawn (a whole car on a phone). The
   * light's castShadow goes with it, so every material is rebuilt for the change of lights.
   */
  setShadows(on: boolean): void {
    if (on === this.renderer.shadowMap.enabled) return;
    this.renderer.shadowMap.enabled = on;
    this.key.castShadow = on;
    this.floor.visible = on;
  }

  /** The resolution drawn now, as a share of the device's: 1, 0.8 or 0.6. A section may draw less detail below 1. */
  get qualityLevel(): number {
    return this.quality.scale;
  }

  /**
   * The window's size and what of it is free. With `room` the model also stands clear of the page's words over the
   * stage (stage-room.ts): moved off the middle of the free area, and farther away only where that is not enough.
   */
  resize(width: number, height: number, insets: Insets, room: StageRoom | null = null): void {
    const same = this.width === width && this.height === height && (['left', 'right', 'top', 'bottom'] as const).every((side) => this.insets[side] === insets[side]);
    this.insets = insets;
    this.room = room;
    if (same && room && this.model && this.keptRoom()) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applyPixelRatio();
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.lookAt(this.middle);
    this.fit(false);
  }

  /**
   * Only the words over the stage are others now: a camera the visitor has moved nearer or away stays his, and a model
   * shown at its neighbour's scale (setModel's keepScale) keeps it while a place on the stage is free for it.
   */
  private keptRoom(): boolean {
    const distance = this.camera.position.distanceTo(this.controls.target);
    if (!this.move && Math.abs(distance / this.framedAt - 1) > MOVED) return true;
    if (!this.neighbours) return false;
    const box = this.framedBox()!;
    const centre = box.getBoundingSphere(new THREE.Sphere()).center;
    const place = this.place(() => this.outlinePoints(centre, 1), this.pose().direction, distance, [1]);
    if (!place.free) return false;
    this.lookAt(place);
    return true;
  }

  /** The middle of the free area, px from the window's. */
  private get middle(): { x: number; y: number } {
    const { left, right, top, bottom } = this.insets;
    return { x: (left - right) / 2, y: (top - bottom) / 2 };
  }

  /** Shifts the view so that the target sits at `spot`, not behind the panels. */
  private lookAt(spot: { x: number; y: number }): void {
    this.spot = { x: spot.x, y: spot.y };
    this.camera.setViewOffset(this.width, this.height, -spot.x, -spot.y, this.width, this.height);
    this.camera.updateProjectionMatrix();
  }

  /** Where a model of these points (from its centre) goes, framed at `distance`: clear of the words over the stage. */
  private place(points: () => THREE.Vector3[], direction: THREE.Vector3, distance: number, steps?: readonly number[]): Place {
    if (!this.room) return { ...this.middle, back: 1, free: true };
    return placeModel(points(), { fovDeg: this.camera.fov, width: this.width, height: this.height, distance, direction }, this.room, this.middle, steps);
  }

  /** The points of the model and of what stands beside it, from `centre`, as large as the largest it is compared with. */
  private outlinePoints(centre: THREE.Vector3, scale = this.frameScale): THREE.Vector3[] {
    const beside = this.extras.children.some((c) => c.visible) ? shapePoints(this.extras, centre) : [];
    return [...shapePoints(this.model!.group, centre), ...beside].map((p) => p.multiplyScalar(scale));
  }

  private applyPixelRatio(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * this.quality.scale);
  }

  /** Direction the camera looks from when a new engine appears. */
  private homeDirection = new THREE.Vector3(0.82, 0.42, 0.92).normalize();

  /** Pixels on screen for one world unit (100 mm) at the depth of the engine. */
  get pixelsPerUnit(): number {
    const distance = this.camera.position.distanceTo(this.controls.target);
    return this.height / (2 * distance * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  /**
   * Puts a model on the stage in place of the last one, which is disposed. The section keeps it updated each frame.
   * Without keepCamera the camera goes to the model's home view.
   */
  setModel(model: SceneModel<unknown>, options: ModelOptions = {}): void {
    const { home, keepCamera = false, keepScale = false, frameScale = 1, fitScale } = options;
    this.frameScale = frameScale;
    this.wholeWidth = options.wholeWidth ?? false;
    if (fitScale !== undefined) this.fitScale = fitScale;
    this.homeDirection.set(...(home ?? [0.82, 0.42, 0.92])).normalize();
    if (this.model) {
      this.scene.remove(this.model.group);
      this.model.dispose();
    }
    this.model = model;
    this.scene.add(model.group);
    this.fit(!keepCamera, keepCamera && keepScale);
    model.group.updateMatrixWorld(true);
  }

  /**
   * Takes a model off the stage without disposing it, when its section gives the stage to another one and keeps the
   * model for coming back. A model not on the stage is left alone.
   */
  release(model: SceneModel<unknown>): void {
    if (this.model !== model) return;
    this.scene.remove(model.group);
    this.model = null;
  }

  /** The model's bounds with the extras beside it, as framing sees them. */
  private framedBox(): THREE.Box3 | null {
    if (!this.model) return null;
    this.model.group.updateMatrixWorld(true);
    const box = fitBox(this.model.group);
    if (this.extras.children.some((c) => c.visible)) box.union(new THREE.Box3().setFromObject(this.extras));
    return box;
  }

  /** Camera distance that frames a sphere of this radius in the free part of the window. */
  private fittedDistance(radius: number): number {
    return fitDistance(radius, this.frameView, this.fitScale);
  }

  private get frameView(): FrameView {
    return { fovDeg: this.camera.fov, width: this.width, height: this.height, insets: this.insets };
  }

  /**
   * Camera distance that frames the model on the stage, its sphere about `centre`: as fitDistance has it, but no nearer
   * than its whole width needs on a stage taller than wide (ModelOptions.wholeWidth), and near enough on a low one to
   * fill it, whose height a flat model's sphere would leave empty.
   */
  private modelDistance(radius: number, centre: THREE.Vector3, direction: THREE.Vector3): number {
    const fitted = this.fittedDistance(radius * this.frameScale);
    const { left, right, top, bottom } = this.insets;
    const freeW = this.width - left - right;
    const freeH = this.height - top - bottom;
    const outline = (all: boolean): number => outlineDistance(partCorners(this.model!.group, centre), direction, this.frameView, all) * this.frameScale;
    if (freeH < LOW_STAGE_PX && freeW > freeH) return Math.min(fitted, outline(true) * LOW_STAGE_AIR);
    return this.wholeWidth && freeW < freeH ? Math.max(fitted, outline(false)) : fitted;
  }

  /** Frames the current model in the free part of the window. */
  fit(resetAngle: boolean, keepScale = false): void {
    const box = this.framedBox();
    if (!box) return;
    this.move = null;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    // Fit using the smaller free side, scaled to the full frustum.
    const target = sphere.center.clone();
    const direction = resetAngle
      ? this.homeDirection.clone()
      : this.camera.position.clone().sub(this.controls.target).normalize();
    const near = this.modelDistance(sphere.radius, target, direction);
    const place = this.place(() => this.outlinePoints(target), direction, near);
    const fitted = near * place.back;
    const current = this.camera.position.distanceTo(this.controls.target);
    const kept = keepScale && current > fitted * 0.8 && current < fitted * 1.8;
    const distance = kept ? current : fitted;
    // A model that keeps the last one's scale keeps its place too, or the two could not be compared by eye.
    if (!kept) this.lookAt(place);
    this.framedAt = distance;
    this.neighbours = kept;
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(direction, distance);
    this.controls.minDistance = sphere.radius * 0.6;
    this.controls.maxDistance = Math.max(fitted * ZOOM_OUT, distance);
    this.setFar(farPlane(this.controls.maxDistance, sphere.radius * Math.max(1, this.frameScale)));

    // Up to an engine's radius the floor, the shadow's reach and the key light stand as they always have; a bigger
    // frame (a car, up to a radius of 2.6 m) scales them with it. The light keeps its direction, so nothing shades
    // differently.
    const reach = Math.max(1, sphere.radius / GROUND_RADIUS);
    if (this.groundSize === null) this.floor.scale.set(FLOOR_SIZE * reach, FLOOR_SIZE * reach, 1);
    const s = sphere.radius * 1.7;
    const cam = this.key.shadow.camera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 0.5 * reach;
    cam.far = 40 * reach;
    cam.updateProjectionMatrix();
    this.key.position.copy(target).addScaledVector(KEY_OFFSET, reach);
    this.key.target.position.copy(target);
    this.key.target.updateMatrixWorld();
    this.controls.update();
  }

  /** Where the camera stands now. */
  private pose(): CameraPose {
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    return { target, direction: offset.clone().normalize(), distance: offset.length() };
  }

  private setFar(far: number): void {
    if (far === this.camera.far) return;
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  /** Starts a move to `to`, or jumps there with prefers-reduced-motion or no duration. */
  private moveTo(to: CameraPose, options: MoveOptions, spot: { x: number; y: number } = this.spot): void {
    const durationS = this.reducedMotion ? 0 : (options.durationS ?? DEFAULT_MOVE_S);
    // A chosen view holds: the slow orbit picks itself back up only after the visitor has left the page alone a while.
    this.orbiting.grab();
    this.orbiting.letGo(performance.now());
    // The controls clamp the camera's distance every frame; a close look at one part of a big model may be nearer
    // than the whole model allows, and the move should end where it was sent.
    this.controls.minDistance = Math.min(this.controls.minDistance, to.distance);
    this.controls.maxDistance = Math.max(this.controls.maxDistance, to.distance);
    // As far as setModel would open it for that distance, or the ground beyond the model is cut off.
    this.setFar(Math.max(this.camera.far, farPlane(to.distance * ZOOM_OUT, 0)));
    this.move = new CameraMove(this.pose(), to, durationS);
    this.spotMove = { from: this.spot, to: { x: spot.x, y: spot.y } };
    if (durationS === 0) this.stepMove(0);
  }

  private stepMove(dt: number): void {
    const move = this.move;
    if (!move) return;
    move.step(dt, this.camera.position, this.controls.target);
    const { from, to } = this.spotMove!;
    if (from.x !== to.x || from.y !== to.y) this.lookAt({ x: from.x + (to.x - from.x) * move.share, y: from.y + (to.y - from.y) * move.share });
    if (move.done) {
      this.move = null;
      this.orbiting.letGo(performance.now());
    }
  }

  /** Looks at the model from the front, the side, above, or its home view, at the distance the camera has now. */
  setCameraPreset(name: CameraPreset, options: MoveOptions = {}): void {
    const { target, distance } = this.pose();
    this.moveTo({ target, direction: presetDirection(name, this.homeDirection), distance }, options);
  }

  /**
   * Brings a part of the model, such as one system of a car, to fill the free area, from where the camera looks now or
   * from `direction` where the page names one.
   */
  focus(box: THREE.Box3, options: FocusOptions = {}): void {
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const { center } = sphere;
    const direction = this.focusDirection(options);
    const near = this.fittedDistance(sphere.radius);
    const { min, max } = options.subject ?? box;
    const corners = (): THREE.Vector3[] => [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new THREE.Vector3(x, y, z).sub(center))));
    const place = this.place(corners, direction, near);
    this.moveTo({ target: center.clone(), direction, distance: near * place.back }, options, place);
  }

  /** Goes back from a close look (focus) to the whole model framed as setModel frames it, from where the
   *  camera looks now or, with `home`, from where the model opens. */
  focusWhole(options: FocusOptions & { home?: boolean } = {}): void {
    const box = this.framedBox();
    if (!box || box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const direction = options.home ? presetDirection('home', this.homeDirection) : this.focusDirection(options);
    const near = this.modelDistance(sphere.radius, sphere.center, direction);
    const place = this.place(() => this.outlinePoints(sphere.center), direction, near);
    this.moveTo({ target: sphere.center.clone(), direction, distance: near * place.back }, options, place);
  }

  /** The direction a focus looks from: the one asked for, else the camera's own now. */
  private focusDirection(options: FocusOptions): THREE.Vector3 {
    return options.direction ? new THREE.Vector3(...options.direction).normalize() : this.pose().direction;
  }

  /** True while the camera is on its way to a view. */
  get moving(): boolean {
    return this.move !== null;
  }

  /** Whether the slow orbit is allowed (setOrbit), so that a section can give back what it found. */
  get orbit(): boolean {
    return this.orbiting.allowed;
  }

  /** Allows the slow orbit or forbids it. With prefers-reduced-motion it stands still even where it is allowed. */
  setOrbit(enabled: boolean): void {
    this.orbiting.allow(enabled);
  }

  /**
   * Holds the picture still for a snapshot: the resolution at `quality` of the device's, the orbit as asked and the
   * camera at the page's home. Null lets go: the orbit and the slow-machine fallback work as before.
   */
  freeze(options: { quality: number; orbit: boolean } | null): void {
    if (!options) {
      if (!this.frozen) return;
      this.frozen = false;
      this.controls.enableDamping = true;
      this.orbiting.hold(null);
      return;
    }
    this.frozen = true;
    this.orbiting.hold(options.orbit);
    // Without damping the controls drop what is left of a drag or of the orbit at once instead of drifting on.
    this.controls.enableDamping = false;
    this.controls.update(0);
    this.quality.set(options.quality);
    this.applyPixelRatio();
    this.renderer.setSize(this.width, this.height, false);
    this.fit(true);
  }

  /** The card of a part: the model's own words first, then the registry's. */
  private infoOf(key: string): PartInfo | null {
    return this.model?.parts?.[key] ?? partInfo(key);
  }

  /** The part at a pointer position, or null. Ignores the transparent shell when something solid is behind it. */
  pick(clientX: number, clientY: number): PartPick | null {
    if (!this.model) return null;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.model.group, this.extras], true);
    const { model } = this;
    return pickFrom(hits, (key) => this.infoOf(key), model.standing && ((hit) => model.standing!(hit.object, hit.instanceId)));
  }

  render(dtSeconds: number): void {
    // Picks the slow orbit back up after the viewer has left the model alone for a while.
    this.orbiting.step(performance.now());
    this.stepMove(dtSeconds);
    this.controls.update(dtSeconds);
    // A step less resolution when a machine can't keep up, and a step back once it can; a frozen page holds its own.
    // The step comes before the frame is drawn: resizing the canvas clears it, and a canvas resized after drawing
    // shows that empty buffer for a frame, so the whole model blinked out at every step.
    if (!this.frozen && this.quality.frame(dtSeconds)) {
      this.applyPixelRatio();
      this.renderer.setSize(this.width, this.height, false);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
