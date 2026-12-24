// Where a model stands beside the page's words (src/scene/stage-room.ts): where it stood when nothing is over it, moved
// aside when there is room for that, and farther away only where there is not; two models of nearly one shape come to one
// scale, and a model that fits nowhere gets the place with the least of it covered.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { areaInside, areaOf, outlineOf, placeModel, shapePoints, STEPS_BACK, type Eye, type ScreenBox, type StageRoom } from '../src/scene/stage-room.ts';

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

  it('leaves out what stands outside the framing, unless the model names what keeps clear', () => {
    const root = new THREE.Group();
    const shown = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const road = new THREE.Mesh(new THREE.BoxGeometry(90, 0.1, 90));
    road.userData.noFit = true;
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6));
    wheel.userData.noFit = true;
    root.add(shown, road, wheel);
    const reach = (): number => Math.max(...shapePoints(root, ORIGIN).map((p) => p.length()));
    expect(reach()).toBeCloseTo(Math.hypot(0.5, 0.5, 0.5), 6);
    wheel.userData.keepClear = true;
    expect(reach()).toBeCloseTo(Math.hypot(3, 3, 3), 6);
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

  it('is beside or under the title, at the same size, where the stage has the room', () => {
    const points = box(14, 9, 14);
    const room = { bounds, over: title };
    expect(covered(points, room, { ...middle, back: 1 }).words).toBeGreaterThan(0.03);
    const place = placeModel(points, eye, room, middle);
    expect(place).toMatchObject({ back: 1, free: true });
    expect(covered(points, room, place).words).toBeLessThan(0.03);
    expect(covered(points, room, place).past).toBeLessThan(0.04);
  });

  it('steps back only where no place at that size is free', () => {
    const points = box(18, 14, 24);
    const room = { bounds, over: title };
    const place = placeModel(points, eye, room, middle);
    expect(place.back).toBeGreaterThan(1);
    expect(STEPS_BACK).toContain(place.back);
    expect(place.free).toBe(true);
    expect(covered(points, room, place).words).toBeLessThan(0.03);
  });

  it('gives neighbours of nearly one shape one scale', () => {
    const steps = [0, 1, 2, 3, 4].map((i) => placeModel(box(18 + 0.1 * i, 14, 24 - 0.1 * i), eye, { bounds, over: title }, middle).back);
    expect(new Set(steps).size).toBe(1);
  });

  it('covers least where the words leave no free place at all', () => {
    const wall: ScreenBox = { left: 0, top: 52, right: 900, bottom: 688 };
    const place = placeModel(box(12, 9, 12), eye, { bounds, over: [wall] }, middle);
    expect(place.free).toBe(false);
    expect(place.back).toBe(STEPS_BACK.at(-1));
    expect(place.x).toBeGreaterThan(middle.x);
  });
});
