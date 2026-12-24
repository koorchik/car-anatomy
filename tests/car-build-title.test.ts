// A build on the road under its own name: what the page's title, tabs and panel say of it and of the car it is made of.

import { describe, expect, it } from 'vitest';
import { factoryBuild, type CarBuild } from '../src/car-designer/build.ts';
import { decodeBuild } from '../src/car-designer/codec.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { designFromSpec, editDesign } from '../src/designer/presets.ts';
import { engineById } from '../src/data/engines.ts';
import type { RouteTarget } from '../src/shell/router.ts';
import { parseRoute } from '../src/shell/routes.ts';
import type { PageMode } from '../src/shell/title-block.ts';
import { buildArticleHtml } from '../src/ui/car/build-article.ts';
import { buildTitle } from '../src/ui/car/build-title.ts';
import { carModeHref, carMode } from '../src/ui/car/modes.ts';

const E30 = 'bmw-m3-e30';
const build: CarBuild = resolveBuild({ ...factoryBuild(E30), engine: { catalogue: 'i4/zaz-1102-memz-245' } });
const perf = evaluateBuild(build);
const factory = evaluateBuild(factoryBuild(E30));
/** The donor's own tabs as the section makes them: the M3 E30 has no lap. */
const modes: PageMode[] = [
  { key: 'overview', label: 'Огляд', href: carModeHref(E30, 'overview'), current: false },
  { key: 'lift', label: 'На підйомнику', href: carModeHref(E30, 'lift'), current: false },
  { key: 'drive', label: 'Їзда', href: carModeHref(E30, 'drive'), current: true },
  { key: 'lap', label: 'Коло', href: carModeHref(E30, 'lap'), current: false, disabled: 'немає' },
];

describe('the title of a build on the road', () => {
  const opened: RouteTarget[] = [];
  const title = buildTitle(perf, modes, (target) => opened.push(target));

  it('names the build, its engine, its gearbox and its mass, not the car as made', () => {
    expect(title.title).toBe('Моя збірка: BMW M3 (E30)');
    expect(title.sub).toContain('ЗАЗ-1102 «Таврія» (МеМЗ-245) · заводська коробка · ');
    expect(title.sub).toMatch(/· 1.218 кг із водієм/);
  });

  it('says of each tab that leaves the build that it is the factory car, and keeps the drive the build’s', () => {
    expect(title.modes!.map((m) => m.label)).toEqual(['Огляд: заводське авто', 'На підйомнику: заводське авто', 'Їзда', 'Коло']);
    const drive = parseRoute(title.modes!.find((m) => m.key === 'drive')!.href);
    expect(carMode(drive)).toBe('drive');
    expect(decodeBuild(drive.path[0]!)).toEqual(build);
    expect(title.modes!.find((m) => m.key === 'overview')!.href).toBe('#/car/bmw-m3-e30');
  });

  it('leads back to the builder with the same build', () => {
    title.actions!.find((a) => a.key === 'to-builder')!.run();
    expect(opened).toHaveLength(1);
    expect([opened[0]!.section, opened[0]!.page, opened[0]!.query]).toEqual(['car', 'designer', {}]);
    expect(decodeBuild(opened[0]!.path[0]!)).toEqual(build);
  });

  it('writes a visitor’s name for the engine as text', () => {
    const design = editDesign(designFromSpec(engineById('i4/civic-type-r-k20c1')!), { name: '<b>Мій</b>', stroke: 90 });
    const p = evaluateBuild(resolveBuild({ ...factoryBuild('civic-type-r-fk8'), engine: { design } }));
    for (const html of [buildTitle(p, modes, () => {}).sub!, buildArticleHtml(p, null)]) {
      expect(html).toContain('&lt;b&gt;Мій');
      expect(html).not.toContain('<b>');
    }
  });
});

describe('the build beside the factory car in the panel', () => {
  const cells = (html: string): string[][] => [...html.matchAll(/<tr data-figure.*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<td>(.*?)<\/td>/g)].map((c) => c[1]!));

  it('gives both cars every figure, by the same models', () => {
    const rows = cells(buildArticleHtml(perf, factory));
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual(['51 к. с.', '200 к. с.']);
    for (const [mine, made] of rows) expect(mine).not.toBe(made);
  });

  it('waits for the factory car’s figures without holding back the build’s', () => {
    const rows = cells(buildArticleHtml(perf, null));
    expect(rows[0]).toEqual(['51 к. с.', '…']);
    expect(rows.every(([, made]) => made === '…')).toBe(true);
  });
});
