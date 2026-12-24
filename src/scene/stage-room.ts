// Where a model stands on the stage so that the page's words do not lie over it. The shell says what stands over the
// stage (the title block's rows, the hint of the keys, the tool row) and how far the stage reaches; here the model's
// outline, as the camera sees it from where the page opens, is moved clear of them, and only where no place is large
// enough the camera steps back, a step at a time and no further than MOST_BACK. No renderer and no DOM:
// tests/stage-room.test.ts checks it in Node.

import * as THREE from 'three';

/** A box on the screen, px from the window's top left. */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What the shell knows of the stage beyond its insets. */
export interface StageRoom {
  /** The whole stage: between the side panels, under the top bar, over the dash. */
  bounds: ScreenBox;
  /** What stands over it. */
  over: readonly ScreenBox[];
}

/** How the camera sees the points: through a window this size, from this far. */
export interface Eye {
  fovDeg: number;
  width: number;
  height: number;
  distance: number;
  /** Unit vector from the target toward the camera. */
  direction: THREE.Vector3;
}

/** Where the model's centre stands, px from the middle of the window, and how many times farther the camera is. */
export interface Place {
  x: number;
  y: number;
  back: number;
  /** No words lie over it there. */
  free: boolean;
}

/**
 * The camera's steps back. Few and coarse on purpose: cars or engines compared by eye, whose outlines differ by a few
 * per cent, come to the same step and stay on one scale.
 */
export const STEPS_BACK: readonly number[] = [1, 1.09, 1.18, 1.28, 1.4, 1.55, 1.75, 2];

/** The words may lie over this much of the outline: it is drawn round the parts' boxes, whose corners are empty. */
const TOUCH = 0.025;
/** The outline may pass the stage's edges by this much of its area. */
const PAST = 0.03;
/** The raster of the places tried, px. */
const STEP_PX = 14;
/** The model keeps this far from the words, px. */
const AIR_PX = 6;

type Point = [number, number];
type Seen = [number, number, THREE.Vector3];

/** The points of a mesh that stand for its shape, at most: a car has hundreds of meshes, and one of them is its body. */
const [FEW, MANY] = [48, 600];
const samples = new WeakMap<THREE.BufferGeometry, Float32Array>();

/** Some of a geometry's vertices, spread evenly along its buffer: all of a box, every hundredth of a merged body. */
function sampled(geometry: THREE.BufferGeometry): Float32Array {
  const known = samples.get(geometry);
  if (known) return known;
  const at = geometry.getAttribute('position');
  const count = Math.min(at.count, Math.min(MANY, FEW + Math.floor(at.count / 40)));
  const out = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) {
    const k = Math.floor((i * at.count) / count);
    out.set([at.getX(k), at.getY(k), at.getZ(k)], 3 * i);
  }
  samples.set(geometry, out);
  return out;
}

/**
 * The points of a model's shape, from `centre`: of all its parts but those outside its framing (userData.noFit), or, in a
 * close-up, whose wheel runs out of the frame, of the parts that say they keep clear of the words (userData.keepClear).
 */
export function shapePoints(root: THREE.Object3D, centre: THREE.Vector3): THREE.Vector3[] {
  const own: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.keepClear) own.push(o);
  });
  const points: THREE.Vector3[] = [];
  const box = new THREE.Box3();
  const visit = (o: THREE.Object3D): void => {
    if (o !== root && !own.length && o.userData.noFit) return;
    const { geometry } = o as THREE.Mesh;
    if (geometry?.getAttribute('position')) {
      if (o instanceof THREE.InstancedMesh) {
        o.computeBoundingBox();
        box.copy(o.boundingBox!);
        if (!box.isEmpty()) for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) points.push(new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld).sub(centre));
      } else {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        // An arrow, a road: what gives an empty box asks to be left out of the framing.
        if (!geometry.boundingBox!.isEmpty()) {
          const at = sampled(geometry);
          for (let i = 0; i < at.length; i += 3) points.push(new THREE.Vector3(at[i], at[i + 1], at[i + 2]).applyMatrix4(o.matrixWorld).sub(centre));
        }
      }
    }
    for (const child of o.children) visit(child);
  };
  for (const o of own.length ? own : [root]) visit(o);
  return points;
}

/** The convex outline of the points as the camera sees them, px from where the target stands, y down. `kept` gets the points it goes through. */
export function outlineOf(points: readonly THREE.Vector3[], { fovDeg, height, distance, direction }: Eye, kept?: THREE.Vector3[]): Point[] {
  const focal = height / (2 * Math.tan((fovDeg * Math.PI) / 360));
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right);
  const seen: Seen[] = [];
  for (const p of points) {
    const depth = distance - p.dot(direction);
    if (depth > distance * 0.05) seen.push([(p.dot(right) * focal) / depth, (-p.dot(up) * focal) / depth, p]);
  }
  seen.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Seen[]): Seen[] => {
    const chain: Seen[] = [];
    for (const p of list) {
      while (chain.length > 1) {
        const [a, b] = [chain[chain.length - 2]!, chain[chain.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        chain.pop();
      }
      chain.push(p);
    }
    chain.pop();
    return chain;
  };
  const hull = seen.length < 3 ? seen : [...half(seen), ...half(seen.slice().reverse())];
  kept?.push(...hull.map((p) => p[2]));
  return hull.map(([x, y]) => [x, y]);
}

export function areaOf(outline: readonly Point[]): number {
  let twice = 0;
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = [outline[i]!, outline[(i + 1) % outline.length]!];
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(twice) / 2;
}

/** The area of the outline inside a box. */
export function areaInside(outline: readonly Point[], box: ScreenBox): number {
  let shape: Point[] = outline as Point[];
  const cut = (axis: 0 | 1, at: number, keep: 1 | -1): void => {
    const next: Point[] = [];
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i]!;
      const b = shape[(i + 1) % shape.length]!;
      const da = (a[axis] - at) * keep;
      const db = (b[axis] - at) * keep;
      if (da >= 0) next.push(a);
      if (da >= 0 !== db >= 0) {
        const k = da / (da - db);
        next.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      }
    }
    shape = next;
  };
  cut(0, box.left, 1);
  cut(0, box.right, -1);
  cut(1, box.top, 1);
  cut(1, box.bottom, -1);
  return shape.length < 3 ? 0 : areaOf(shape);
}

/**
 * The place of a model on the stage: where it stands without the words over it (`from`, px from the middle of the
 * window) if they leave that place free, else the nearest free one, the camera stepping back until there is one. Where
 * there is none at the last step, the place with the least of the model covered.
 */
export function placeModel(points: readonly THREE.Vector3[], eye: Eye, room: StageRoom, from: { x: number; y: number }, steps: readonly number[] = STEPS_BACK): Place {
  const { bounds } = room;
  const over = room.over.map((b) => ({ left: b.left - AIR_PX, top: b.top - AIR_PX, right: b.right + AIR_PX, bottom: b.bottom + AIR_PX }));
  let best: (Place & { wrong: number }) | null = null;
  // From farther off the outline goes through the same points, or within a pixel or two of them.
  const edge: THREE.Vector3[] = [];
  for (const back of steps) {
    const outline = back === steps[0] ? outlineOf(points, { ...eye, distance: eye.distance * back }, edge) : outlineOf(edge, { ...eye, distance: eye.distance * back });
    const area = areaOf(outline);
    if (!(area > 0)) return { ...from, back: 1, free: true };
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    /** What is wrong with the place, as shares of the outline: the words over it, and what of it is off the stage. */
    const wrongAt = (x: number, y: number): { touch: number; past: number } => {
      const at: ScreenBox = { left: eye.width / 2 + x, top: eye.height / 2 + y, right: 0, bottom: 0 };
      const local = (b: ScreenBox): ScreenBox => ({ left: b.left - at.left, right: b.right - at.left, top: b.top - at.top, bottom: b.bottom - at.top });
      const stage = local(bounds);
      const whole = minX >= stage.left && maxX <= stage.right && minY >= stage.top && maxY <= stage.bottom;
      const past = whole ? 0 : 1 - areaInside(outline, stage) / area;
      let touch = 0;
      if (past <= PAST || back === steps[steps.length - 1]) {
        for (const b of over) {
          const o = local(b);
          if (o.left < maxX && o.right > minX && o.top < maxY && o.bottom > minY) touch += areaInside(outline, o) / area;
        }
      } else touch = 1;
      return { touch, past };
    };
    const free = ({ touch, past }: { touch: number; past: number }): boolean => touch <= TOUCH && past <= PAST;
    if (free(wrongAt(from.x, from.y))) return { ...from, back, free: true };
    const reach = { x: Math.ceil((bounds.right - bounds.left) / 2 / STEP_PX), y: Math.ceil((bounds.bottom - bounds.top) / 2 / STEP_PX) };
    const middle = { x: (bounds.left + bounds.right) / 2 - eye.width / 2, y: (bounds.top + bounds.bottom) / 2 - eye.height / 2 };
    let near: (Place & { far: number }) | null = null;
    for (let i = -reach.x; i <= reach.x; i++) {
      for (let j = -reach.y; j <= reach.y; j++) {
        const x = middle.x + i * STEP_PX;
        const y = middle.y + j * STEP_PX;
        const far = Math.hypot(x - from.x, y - from.y);
        const last = back === steps[steps.length - 1];
        if (!last && near && far >= near.far) continue;
        const wrong = wrongAt(x, y);
        if (free(wrong)) {
          if (!near || far < near.far) near = { x, y, back, far, free: true };
        } else if (last) {
          const sum = wrong.touch + wrong.past + far / 1e5;
          if (!best || sum < best.wrong) best = { x, y, back, wrong: sum, free: false };
        }
      }
    }
    if (near) return { x: near.x, y: near.y, back, free: true };
  }
  return best ? { x: best.x, y: best.y, back: best.back, free: false } : { ...from, back: steps[steps.length - 1]!, free: false };
}
