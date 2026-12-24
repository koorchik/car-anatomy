// What a tap answers when a focus or a step has lit some parts and faded others (SceneModel.standing, pickFrom).

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Standing } from '../src/scene/model-types.ts';
import { pickFrom } from '../src/scene/stage.ts';
import { HighlightOverlay, isTinted } from '../src/scene/car/highlight-overlay.ts';

interface Fake {
  key: string;
  glass?: boolean;
  lit?: boolean;
  faded?: boolean;
  last?: boolean;
}

/** The part picked among these, nearest first; a faded one is transparent, as every ghost is. */
const pick = (...parts: Fake[]): string | undefined => {
  const standings = new Map<THREE.Object3D, Standing>();
  const hits = parts.map(({ key, glass, lit = false, faded = false, last }, distance) => {
    const object = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: !!glass || faded }));
    object.userData.part = key;
    if (last) object.userData.pickLast = true;
    if (lit || faded) standings.set(object, { lit, faded });
    return { object, distance, point: new THREE.Vector3() } as unknown as THREE.Intersection;
  });
  return pickFrom(hits, (key) => ({ name: key, text: '' }), (hit) => standings.get(hit.object) ?? null)?.key;
};

const body: Fake = { key: 'body', faded: true, last: true };
const ghost: Fake = { key: 'ghost', faded: true };

describe('a tap past the ghosts', () => {
  it('takes what is solid, then what is glass, before anything faded', () => {
    expect(pick(body, ghost, { key: 'gear' })).toBe('gear');
    expect(pick(body, ghost, { key: 'case', glass: true })).toBe('case');
    expect(pick(ghost, { key: 'case', glass: true }, { key: 'gear' })).toBe('gear');
  });

  it('takes the body in focus before the ghosts inside it', () => {
    expect(pick(ghost, { key: 'body', glass: true, last: true })).toBe('body');
  });

  it('names a ghost where nothing else is, the outer shell last', () => {
    expect(pick(body, ghost)).toBe('ghost');
    expect(pick(body)).toBe('body');
  });
});

describe('a tap on what is lit', () => {
  it('reaches a part lit in a faded model past the glass and the ghosts', () => {
    const flywheel: Fake = { key: 'flywheel', lit: true, faded: true };
    expect(pick(body, { key: 'bell', glass: true }, flywheel)).toBe('flywheel');
    expect(pick(flywheel, { key: 'shaft' })).toBe('flywheel');
  });

  it('does not reach through a solid part that hides it', () => {
    expect(pick({ key: 'spoke' }, { key: 'caliper', lit: true })).toBe('spoke');
  });

  it('takes the part inside a lit glass, and the glass where nothing lit is inside', () => {
    expect(pick({ key: 'case', glass: true, lit: true }, { key: 'crown', lit: true })).toBe('crown');
    expect(pick({ key: 'case', glass: true, lit: true }, { key: 'bolt' })).toBe('case');
  });
});

describe('a tint', () => {
  it('is known on its mesh, or on the instances it covers, until it is taken off', () => {
    const mesh = new THREE.Mesh();
    const many = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 3);
    const tint = new HighlightOverlay([{ mesh }, { mesh: many, instances: [1] }], '#fff');
    expect([isTinted(mesh), isTinted(mesh, undefined, tint), isTinted(many, 1), isTinted(many, 2)]).toEqual([true, false, true, false]);
    // Not drawn at no strength: a brake disc still cold is not lit.
    tint.setStrength(0);
    expect(isTinted(mesh)).toBe(false);
    tint.setStrength(0.4);
    expect(isTinted(mesh)).toBe(true);
    tint.dispose();
    expect([isTinted(mesh), isTinted(many, 1)]).toEqual([false, false]);
  });
});
