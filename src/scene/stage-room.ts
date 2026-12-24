// Where a model stands on the stage so that the page's words do not lie over it. The shell says what stands over the
// stage (the title block's rows, the hint of the keys, the tool row) and how far the stage reaches; here the model's
// outline, as the camera sees it from where the page opens, gets the place that costs least: near the middle of the free
// stage, as large as it was framed, with air to every edge, and with no more than a corner of it under the words. No
// renderer and no DOM: tests/stage-room.test.ts checks it in Node.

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
  /** How many times farther the camera may go for a place at most: in a desktop's window a model keeps its size, and the words lie over a little more of it. */
  mostBack?: number;
  /** The words keep off the model all but a hair, and the camera would rather step back than leave them on it (CLEAR). */
  clear?: boolean | undefined;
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
  /** Good enough to keep a model at its neighbour's scale: the words lie over little of it, and nothing of it is cut. */
  free: boolean;
}

/**
 * The camera's steps back. Few and coarse on purpose: cars or engines compared by eye, whose outlines differ by a few
 * per cent, come to the same step and stay on one scale.
 */
export const STEPS_BACK: readonly number[] = [1, 1.09, 1.18, 1.28, 1.4, 1.55, 1.75, 2];

/** The words may lie over this much of the outline: a thin corner of a model in the middle reads better than a model pressed to a side. */
export const MOST_TOUCH = 0.08;
/** The air between the model and every edge of the stage, as a share of the stage's width. */
export const EDGE = 0.03;
/**
 * What a place costs: the way off the middle of the free area in widths of the stage, a long one dearer than two short
 * ones; a camera twice as far; the whole model under words, and what is over MOST_TOUCH again; a width past the edges' air.
 */
const wayCost = (far: number): number => far * (1 + 3 * far);
const COST = { back: 2.5, touch: 1, over: 6, edge: 20 } as const;
/** The same two for a model that is to stand clear (StageRoom.clear): the share the words may lie over, and a camera twice as far. */
const CLEAR = { mostTouch: 0.02, backCost: 1 } as const;
/** The raster of the places tried, px. */
const STEP_PX = 14;
/** The model keeps this far from the words, px. */
const AIR_PX = 6;

type Point = [number, number];
type Seen = [number, number, THREE.Vector3];

/** The points of a mesh that stand for its shape, at most: a car has hundreds of meshes, and one of them is its body. */
const [FEW, MANY] = [48, 600];
/** Up to this many copies of a part stand each for itself; more of them, by the box round them all. */
const EACH = 64;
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
 * The points of a model's shape, from `centre`: of all its parts shown but those outside its framing (userData.noFit). A
 * close-up names its subject instead (userData.subject: true on a part of it, or a Box3 in the part's own axes): the
 * contact patch, the braked wheel. That stays in the middle and clear, and the rest may run behind the words and off the stage.
 */
export function shapePoints(root: THREE.Object3D, centre: THREE.Vector3): THREE.Vector3[] {
  const own: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.subject) own.push(o);
  });
  const points: THREE.Vector3[] = [];
  const box = new THREE.Box3();
  const corners = ({ min, max }: THREE.Box3, matrix: THREE.Matrix4): void => {
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) points.push(new THREE.Vector3(x, y, z).applyMatrix4(matrix).sub(centre));
  };
  const matrix = new THREE.Matrix4();
  const visit = (o: THREE.Object3D, hidden: boolean): void => {
    if ((o !== root && !own.length && o.userData.noFit) || (!hidden && !o.visible)) return;
    const { geometry } = o as Partial<THREE.Mesh>;
    if (geometry?.getAttribute('position')) {
      if (o instanceof THREE.InstancedMesh) {
        if (o.count > EACH) {
          o.computeBoundingBox();
          box.copy(o.boundingBox!);
          if (!box.isEmpty()) corners(box, o.matrixWorld);
        } else {
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          if (!geometry.boundingBox!.isEmpty()) {
            for (let i = 0; i < o.count; i++) {
              o.getMatrixAt(i, matrix);
              // Shrunk to nothing: an arrow that is not shown.
              if (Math.abs(matrix.determinant()) > 1e-9) corners(geometry.boundingBox!, matrix.premultiply(o.matrixWorld));
            }
          }
        }
      } else {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        // An arrow, a road: what gives an empty box asks to be left out of the framing.
        if (!geometry.boundingBox!.isEmpty()) {
          const at = sampled(geometry);
          for (let i = 0; i < at.length; i += 3) points.push(new THREE.Vector3(at[i], at[i + 1], at[i + 2]).applyMatrix4(o.matrixWorld).sub(centre));
        }
      }
    }
    for (const child of o.children) visit(child, hidden);
  };
  for (const o of own.length ? own : [root]) {
    if (o.userData.subject instanceof THREE.Box3) corners(o.userData.subject, o.matrixWorld);
    else visit(o, false);
  }
  // A close-up framed by a box that is not drawn, all of which it shows (the rubber block, two teeth).
  if (!points.length) for (const o of own.length ? own : [root]) visit(o, true);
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
 * The place of a model on the stage: of all places, at all the camera's steps, the one that costs least. `from` is where
 * it stands with no words over the stage, px from the middle of the window.
 */
export function placeModel(points: readonly THREE.Vector3[], eye: Eye, room: StageRoom, from: { x: number; y: number }, steps: readonly number[] = STEPS_BACK): Place {
  const { bounds, mostBack = Infinity } = room;
  const { mostTouch, backCost } = room.clear ? CLEAR : { mostTouch: MOST_TOUCH, backCost: COST.back };
  const over = room.over.map((b) => ({ left: b.left - AIR_PX, top: b.top - AIR_PX, right: b.right + AIR_PX, bottom: b.bottom + AIR_PX }));
  const width = Math.max(1, bounds.right - bounds.left);
  const air = EDGE * width;
  // The nearest places first: the cost of the way alone then ends the search.
  const reach = { x: Math.ceil(width / STEP_PX), y: Math.ceil((bounds.bottom - bounds.top) / STEP_PX) };
  const offsets: Array<{ dx: number; dy: number; far: number }> = [];
  for (let i = -reach.x; i <= reach.x; i++) for (let j = -reach.y; j <= reach.y; j++) offsets.push({ dx: i * STEP_PX, dy: j * STEP_PX, far: wayCost((Math.hypot(i, j) * STEP_PX) / width) });
  offsets.sort((a, b) => a.far - b.far);
  let best: (Place & { cost: number }) | null = null;
  // From farther off the outline goes through the same points, or within a pixel or two of them.
  const edge: THREE.Vector3[] = [];
  for (const back of steps) {
    if (best && back > mostBack) break;
    const outline = back === steps[0] ? outlineOf(points, { ...eye, distance: eye.distance * back }, edge) : outlineOf(edge, { ...eye, distance: eye.distance * back });
    const area = areaOf(outline);
    if (!(area > 0)) return { ...from, back: 1, free: true };
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const stepped = backCost * (back - steps[0]!);
    for (const { dx, dy, far } of offsets) {
      if (best && stepped + far >= best.cost) break;
      const x = from.x + dx;
      const y = from.y + dy;
      const at = { x: eye.width / 2 + x, y: eye.height / 2 + y };
      const past = Math.max(0, bounds.left + air - at.x - minX) + Math.max(0, at.x + maxX + air - bounds.right) + Math.max(0, bounds.top + air - at.y - minY) + Math.max(0, at.y + maxY + air - bounds.bottom);
      let cost = stepped + far + (COST.edge * past) / width;
      if (best && cost >= best.cost) continue;
      let touch = 0;
      for (const b of over) {
        const o: ScreenBox = { left: b.left - at.x, right: b.right - at.x, top: b.top - at.y, bottom: b.bottom - at.y };
        if (o.left < maxX && o.right > minX && o.top < maxY && o.bottom > minY) touch += areaInside(outline, o) / area;
      }
      cost += COST.touch * touch + COST.over * Math.max(0, touch - mostTouch);
      if (!best || cost < best.cost) best = { x, y, back, cost, free: touch <= 1.5 * mostTouch && past <= air };
    }
  }
  return best ? { x: best.x, y: best.y, back: best.back, free: best.free } : { ...from, back: steps[0]!, free: false };
}
