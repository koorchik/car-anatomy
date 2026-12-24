// Where a model stands beside the page's words (src/scene/stage-room.ts): in the middle while no more than a corner of it
// is covered, moved aside a little when that is enough, and farther away only where it is not; always with air to the
// stage's edges. Two models of nearly one shape come to one scale, and a close-up is placed by its subject.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { areaInside, areaOf, EDGE, MOST_TOUCH, outlineOf, placeModel, shapePoints, STEPS_BACK, type Eye, type ScreenBox, type StageRoom } from '../src/scene/stage-room.ts';

const ORIGIN = new THREE.Vector3();
const eye: Eye = { fovDeg: 30, width: 1440, height: 900, distance: 60, direction: new THREE.Vector3(0.8, 0.4, 0.9).normalize() };
const bounds: ScreenBox = { left: 0, top: 52, right: 1060, bottom: 688 };
const box = (w: number, h: number, d: number): THREE.Vector3[] => shapePoints(new THREE.Mesh(new THREE.BoxGeometry(w, h, d)), ORIGIN);
const middle = { x: (bounds.left + bounds.right - eye.width) / 2, y: (bounds.top + bounds.bottom - eye.height) / 2 };

/** The share of the model the words lie over at a place, and of it past the stage. */
function covered(points: THREE.Vector3[], room: StageRoom, place: { x: number; y: number; back: number }): { words: number; past: number } {
  const outline = outlineOf(points, { ...eye, distance: eye.distance * place.back });
  const at = { x: eye.width / 2 + place.x, y: eye.height / 2 + place.y };
  const inside = (b: ScreenBox): number => areaInside(outline, { left: b.left - at.x, right: b.right - at.x, top: b.top - at.y, bottom: b.bottom - at.y }) / areaOf(outline);
  return { words: room.over.reduce((sum, b) => sum + inside(b), 0), past: 1 - inside(room.bounds) };
}

describe('the outline of a model', () => {
  it('is a cube’s six-cornered silhouette, as large as the camera draws it', () => {
    const outline = outlineOf(box(4, 4, 4), eye);
    expect(outline).toHaveLength(6);
    const near = areaOf(outline);
    const far = areaOf(outlineOf(box(4, 4, 4), { ...eye, distance: 2 * eye.distance }));
    expect(near / far).toBeGreaterThan(3.8);
    expect(near / far).toBeLessThan(4.6);
  });

  it('cuts a square by a box', () => {
    const square: Array<[number, number]> = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(areaInside(square, { left: 5, top: -5, right: 50, bottom: 5 })).toBeCloseTo(25, 9);
    expect(areaInside(square, { left: 11, top: 0, right: 50, bottom: 5 })).toBe(0);
  });

  it('leaves out what stands outside the framing, and takes the subject alone where the model names one', () => {
    const root = new THREE.Group();
    const shown = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const road = new THREE.Mesh(new THREE.BoxGeometry(90, 0.1, 90));
    road.userData.noFit = true;
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6));
    wheel.userData.noFit = true;
    root.add(shown, road, wheel);
    const reach = (): number => Math.max(...shapePoints(root, ORIGIN).map((p) => p.length()));
    expect(reach()).toBeCloseTo(Math.hypot(0.5, 0.5, 0.5), 6);
    wheel.userData.subject = true;
    expect(reach()).toBeCloseTo(Math.hypot(3, 3, 3), 6);
    // A part of the picture that is no mesh of its own: a box in the axes of what it is named on.
    wheel.userData.subject = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    expect(shapePoints(root, ORIGIN)).toHaveLength(8);
    expect(reach()).toBeCloseTo(Math.hypot(1, 1, 1), 6);
  });
});

describe('the place of a model', () => {
  const title: ScreenBox[] = [
    { left: 18, top: 60, right: 500, bottom: 190 },
    { left: 18, top: 195, right: 620, bottom: 235 },
  ];

  it('is the middle of the stage while nothing lies over it there', () => {
    expect(placeModel(box(10, 6, 14), eye, { bounds, over: [] }, middle)).toMatchObject({ ...middle, back: 1, free: true });
    expect(placeModel(box(4, 2, 4), eye, { bounds, over: title }, middle)).toMatchObject({ ...middle, back: 1 });
  });

  it('stays near the middle with a thin corner under the words rather than going clear of them', () => {
    const points = box(12, 7, 14);
    const room = { bounds, over: title };
    const place = placeModel(points, eye, room, middle);
    expect(place).toMatchObject({ back: 1, free: true });
    expect(covered(points, room, place).words).toBeLessThanOrEqual(MOST_TOUCH);
    expect(Math.hypot(place.x - middle.x, place.y - middle.y)).toBeLessThan(0.12 * (bounds.right - bounds.left));
  });

  it('keeps its air to every edge of the stage', () => {
    const air = EDGE * (bounds.right - bounds.left);
    for (const size of [[12, 7, 14], [14, 9, 14], [18, 14, 24], [30, 4, 6]] as Array<[number, number, number]>) {
      const points = box(...size);
      const place = placeModel(points, eye, { bounds, over: title }, middle);
      const outline = outlineOf(points, { ...eye, distance: eye.distance * place.back });
      const [xs, ys] = [outline.map((p) => p[0] + eye.width / 2 + place.x), outline.map((p) => p[1] + eye.height / 2 + place.y)];
      expect(Math.min(Math.min(...xs) - bounds.left, bounds.right - Math.max(...xs)), size.join(' ')).toBeGreaterThan(air - 1.5);
      expect(Math.min(Math.min(...ys) - bounds.top, bounds.bottom - Math.max(...ys)), size.join(' ')).toBeGreaterThan(air - 1.5);
    }
  });

  it('steps back only where the model would be pressed to a side or cut', () => {
    const place = placeModel(box(18, 14, 24), eye, { bounds, over: title }, middle);
    expect(place.back).toBeGreaterThan(1);
    expect(STEPS_BACK).toContain(place.back);
  });

  it('steps back no farther than the window allows, however little the words leave', () => {
    const words = [{ left: 0, top: 52, right: 1060, bottom: 420 }];
    const model = box(14, 12, 14);
    expect(placeModel(model, eye, { bounds, over: words }, middle).back).toBeGreaterThan(1.18);
    expect(placeModel(model, eye, { bounds, over: words, mostBack: 1.18 }, middle).back).toBeLessThanOrEqual(1.18);
  });

  it('keeps the words off a model that asks for it, stepping back where moving is not enough', () => {
    const words = [{ left: 0, top: 52, right: 760, bottom: 150 }];
    const model = box(8, 14, 8);
    const under = (clear: boolean): number => {
      const { x, y, back } = placeModel(model, eye, { bounds, over: words, mostBack: 1.4, clear }, middle);
      const outline = outlineOf(model, { ...eye, distance: eye.distance * back });
      const at = { x: eye.width / 2 + x, y: eye.height / 2 + y };
      return areaInside(outline, { left: -at.x, right: 760 - at.x, top: 52 - at.y, bottom: 150 - at.y }) / areaOf(outline);
    };
    expect(under(true)).toBeLessThan(0.03);
    expect(under(true)).toBeLessThanOrEqual(under(false));
  });

  it('gives neighbours of nearly one shape one scale', () => {
    const steps = [0, 1, 2, 3, 4].map((i) => placeModel(box(18 + 0.1 * i, 14, 24 - 0.1 * i), eye, { bounds, over: title }, middle).back);
    expect(new Set(steps).size).toBe(1);
  });

  it('goes to what the words leave of the stage where they leave little', () => {
    const wall: ScreenBox = { left: 0, top: 52, right: 700, bottom: 688 };
    const place = placeModel(box(12, 9, 12), eye, { bounds, over: [wall] }, middle);
    expect(place.back).toBeGreaterThan(1.2);
    expect(place.x).toBeGreaterThan(middle.x + 200);
  });
});
