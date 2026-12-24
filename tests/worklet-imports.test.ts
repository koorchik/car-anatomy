// The audio worklet carries no text: its import graph (imports only of types left out) reaches neither src/i18n/ nor
// src/data/. The shared core (src/engine/, src/vehicle/, src/drivetrain/) imports neither either, so nothing it
// calls t() for at module level can stay Ukrainian when a section whose dictionary lacks the text loads it first,
// and VehicleLoad in the worklet can import from src/vehicle/ without pulling the translation in.

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chain, importsOf, reachable, ROOT } from './import-graph.ts';

const WORKLET = 'src/audio/worklet.ts';
const TEXT = (file: string): boolean => file.startsWith('src/i18n/') || file.startsWith('src/data/');
const CORE = ['src/engine', 'src/vehicle', 'src/drivetrain'];

const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : path.endsWith('.ts') ? [path] : [];
  });

describe('the audio worklet', () => {
  it('reaches no text', () => {
    const from = reachable(WORKLET);
    expect(from.size).toBeGreaterThan(5);
    expect([...from.keys()].filter(TEXT).map((file) => chain(from, file))).toEqual([]);
  });
});

describe('the cylinder model (src/combustion/)', () => {
  const CYLINDER = (file: string): boolean => file.startsWith('src/combustion/') || file === 'src/engine/pressure-table.ts';

  it('stays on the main thread: neither the audio worklet nor the loaded crank reaches it, only its finished table', () => {
    for (const entry of [WORKLET, 'src/engine/loaded-crank.ts', 'src/engine/torque-ripple.ts', 'src/vehicle/vehicle-load.ts']) {
      const from = reachable(entry);
      expect([...from.keys()].filter(CYLINDER).map((file) => chain(from, file)), entry).toEqual([]);
    }
    expect([...reachable('src/engine/pressure-table.ts').keys()].some(CYLINDER)).toBe(true);
  });

  it('comes to the engine catalogue with the torque chart only, in its own chunk', () => {
    const from = reachable('src/ui/engines/section.ts');
    expect([...from.keys()].filter(CYLINDER).map((file) => chain(from, file))).toEqual([]);
  });
});

describe("the pages' own worklet (stage V10b)", () => {
  it('reaches no text, no engine and no solver: it only plays the frames it is sent', () => {
    const from = reachable('src/audio/page-worklet.ts');
    expect(from.has('src/audio/page-voice.ts')).toBe(true);
    const heavy = (file: string): boolean => TEXT(file) || file.startsWith('src/engine/') || /synth\.ts$|drive\.ts$|solver\.ts$/.test(file);
    expect([...from.keys()].filter(heavy).map((file) => chain(from, file))).toEqual([]);
  });
});

describe('the shared core', () => {
  it.each(CORE)('%s imports no text', (dir) => {
    const bad = walk(dir).flatMap((file) => importsOf(file).filter((edge) => TEXT(edge.to)).map((edge) => `${file} → ${edge.to}`));
    expect(bad).toEqual([]);
  });
});
