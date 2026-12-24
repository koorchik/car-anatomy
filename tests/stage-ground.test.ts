// The words over the stage read on any scene: the ground they stand on (src/shell/base.css, regions.css) holds 4.5 : 1
// for the dim ink over pure white, the lightest a road, ice or a sky can be.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './import-graph.ts';

const css = (file: string): string => readFileSync(join(ROOT, 'src/shell', file), 'utf8');
const token = (name: string): string => css('base.css').match(new RegExp(`--${name}: ([^;]+);`))![1]!;

const hex = (value: string): number[] => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
/** Relative luminance and contrast as WCAG has them. */
const luminance = (rgb: number[]): number => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]): number => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
};
/** A translucent token over a scene. */
const over = (glass: string, scene: number[]): number[] => {
  const [r, g, b, a] = token(glass).match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  return [r, g, b].map((v, i) => v * a + scene[i]! * (1 - a));
};

describe('the ground of the words over the stage', () => {
  it.each(['status-glass', 'tools-glass'])('--%s holds 4.5 : 1 for both inks over white and over black', (glass) => {
    for (const scene of [[255, 255, 255], [0, 0, 0]]) for (const ink of ['bone', 'bone-dim']) expect(contrast(hex(token(ink)), over(glass, scene)), `${ink} on ${glass} over ${scene.join()}`).toBeGreaterThanOrEqual(4.5);
  });

  it('stands behind every line that has no button’s ground of its own', () => {
    const rule = css('regions.css').match(/\.engine-name :is\(([^{]*)\{\s*background: var\(--status-glass\)/)?.[1] ?? '';
    for (const words of ['.subtabs', 'h1', '.title-sub', '.item-types', '.chip-label', '.hint', '.scale-bar']) expect(rule).toContain(words);
    expect(css('frame.css').match(/\.topbar \{[^}]*\}/)![0]).toContain('background: var(--status-glass)');
  });
});
