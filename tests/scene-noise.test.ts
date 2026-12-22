// Two shots of one scene must match (CLAUDE.md, «Перевірка в браузері»; scripts/snapshots.ts), so nothing in the 3D
// may draw from Math.random: surface noise takes the fixed-seed sequence of src/scene/materials.ts.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seeded } from '../src/scene/materials.ts';

const SCENE = join(import.meta.dirname, '../src/scene');

describe('noise in the scene', () => {
  it('never comes from Math.random', () => {
    const files = readdirSync(SCENE, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => readFileSync(join(SCENE, file), 'utf8').includes('Math.random'))).toEqual([]);
  });

  it('repeats its sequence for a seed, within [0, 1), and differs between seeds', () => {
    const draw = (seed: number): number[] => {
      const random = seeded(seed);
      return Array.from({ length: 1000 }, random);
    };
    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(1));
    expect(draw(3).every((v) => v >= 0 && v < 1)).toBe(true);
  });
});
