// The car builder on the shared regions (stage U9c of the plan of one layout): what it says of its page to the shell's
// TitleBlock and the block the shell draws from it (the designer's form of ItemNav, «Усі авто: N» alone, and «Поїхати»
// as the page's primary action when the build can go), its words for the comparison shared with the other designers,
// and the way into the unit designers and back: each jump carries ret=car, and the page it opens names the way back
// for the car builder.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { diagnoseBuild } from '../src/car-designer/diagnostics.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { oddPresets } from '../src/car-designer/presets.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { carDesignerRoute, driveProblem, drivelineJump, driveRoute, engineJump, gearboxJump, suspensionJump } from '../src/car-designer/routes.ts';
import { presetById } from '../src/drive-layout/designer/presets.ts';
import type { RouteTarget } from '../src/shell/router.ts';
import { backLabel, backToCar } from '../src/shell/menu-model.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { titleBlockHtml } from '../src/shell/title-block.ts';
import { carDesignerTitle, summaryOf } from '../src/ui/car-designer/title.ts';

const regionsOf = (html: string): string[] => [...html.matchAll(/data-region="([a-z-]+)"/g)].map((m) => m[1]!).filter((r) => r !== 'title-block');

const car = SECTIONS.find((s) => s.id === 'car')!;
const catalogue = await car.catalogue();

const civic = evaluateBuild(factoryBuild('civic-type-r-fk8'));

/** A hash the way a link on the page writes it. */
/** A page that would never drive: the title must not offer it. */
const noDrive = (): void => {
  throw new Error('drove');
};

const hashOf = (target: RouteTarget): string => formatRoute({ ...target, query: Object.fromEntries(Object.entries(target.query ?? {}).filter((e): e is [string, string] => e[1] !== null)) });

describe('the car builder in the TitleBlock', () => {
  it('is a designer page: ItemNav has «Усі авто: N» and nothing to step to', () => {
    for (const hash of ['#/car/designer', '#/car/designer/from/bmw-m3-e30', hashOf(carDesignerRoute(factoryBuild('bmw-m3-e30')))]) {
      const route = parseRoute(hash);
      expect(car.kind(route), hash).toBe('designer');
      const { nav, variants } = itemNavModel(car, catalogue, route);
      if (!nav) throw new Error('no ItemNav');
      expect(nav.prev).toBeUndefined();
      expect(nav.next).toBeUndefined();
      expect(nav.designer).toBeUndefined();
      expect(variants).toBeUndefined();
      expect(nav.all.text).toBe(`Усі авто: ${catalogue.count()}`);
    }
  });

  it('draws the name, the line with the figures, ItemNav and «Поїхати» as the primary action when the build can go', () => {
    const route = parseRoute('#/car/designer');
    const drove: RouteTarget[] = [];
    const state = carDesignerTitle({ perf: civic, diagnoses: diagnoseBuild(civic), drive: (target) => drove.push(target) });
    const html = titleBlockHtml({ ...state, ...itemNavModel(car, catalogue, route) });
    expect(regionsOf(html)).toEqual(['title', 'sub', 'item-nav', 'actions']);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html.match(/<h1\b[^>]*>([^<]*)</)![1]).toBe('Зібрати авто');
    expect(html.match(/<nav class="item-nav"[^>]*>(.*?)<\/nav>/)![1]).not.toMatch(/item-(prev|next|designer)/);
    expect(html).toContain('<button class="btn primary" type="button" data-action="drive">Поїхати</button>');
    state.actions![0]!.run();
    // The drive of the build shown, the address the overview's drive mode reads.
    expect(drove).toEqual([driveRoute(civic.build)]);
  });

  it('offers no «Поїхати» for a build the drive cannot take', () => {
    // The straight's driver cannot shift a dog box yet (driveProblem): the title then offers no drive.
    const dog = { ...civic, gearboxDesign: { ...civic.gearboxDesign, type: 'dog' as const } };
    expect(driveProblem(dog)).toBe('gearbox');
    const html = titleBlockHtml({ ...carDesignerTitle({ perf: dog, diagnoses: diagnoseBuild(civic), drive: noDrive }), ...itemNavModel(car, catalogue, parseRoute('#/car/designer')) });
    expect(regionsOf(html)).toEqual(['title', 'sub', 'item-nav']);
  });

  it('says the donor, the engine and the gearbox, then the figures that say most and the verdict', () => {
    const state = carDesignerTitle({ perf: civic, diagnoses: diagnoseBuild(civic), drive: noDrive });
    expect(state.sub).toContain(summaryOf(civic));
    expect(summaryOf(civic)).toMatch(/ · заводська коробка$/);
    for (const label of ['0–100', 'Макс.', 'Коло', 'Маса']) expect(state.figures?.map((f) => f.label)).toContain(label);
    // A build the diagnoses call dangerous says so in the line: the W16 in the Civic breaks its gearbox.
    const odd = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'w16' } }));
    expect(titleBlockHtml(carDesignerTitle({ perf: odd, diagnoses: diagnoseBuild(odd), drive: noDrive }))).toMatch(/data-tone="bad"[^>]*><small>Небезпечно:<\/small> [1-9]/);
    // Before the models have given a figure, the name stands alone.
    expect(regionsOf(titleBlockHtml(carDesignerTitle({ perf: null, diagnoses: [], drive: noDrive })))).toEqual(['title']);
  });

  it('says which wheels the build drives once they are not the donor\'s own', () => {
    const sub = (driveline?: unknown): string => carDesignerTitle({ perf: evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', driveline })), diagnoses: [], drive: noDrive }).sub!;
    expect(sub()).not.toContain('привід');
    expect(sub({ design: presetById('civic-awd-30-70')!.design() })).toContain('повний привід 30:70');
    expect(sub({ driven: 'rear' })).toContain('задній привід');
  });

  it('escapes the names it puts into the line', () => {
    const named = { ...civic, engine: { ...civic.engine, name: 'Мій <двигун>' } };
    expect(carDesignerTitle({ perf: named, diagnoses: [], drive: noDrive }).sub).toContain('Мій &lt;двигун&gt;');
  });

  it('draws no title, navigation or «Поїхати» of its own: the shell has them (the plan of one layout, rule 4)', () => {
    const dir = 'src/ui/car-designer';
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      expect(source, file).not.toMatch(/cd-title|cd-drive"|cd-copy|open-table|<h1/);
      expect(source, file).not.toMatch(/slots\.(title|tools)\.add/);
    }
  });
});

describe('the way into the unit designers and back', () => {
  const builds = [
    ['the Civic as made', civic],
    ['an odd build', evaluateBuild(oddPresets()[0]!.build)],
  ] as const;

  it.each(builds)('%s: every jump carries ret=car and the donor, and the page it opens leads back to the builder', (_name, p) => {
    const jumps = [engineJump(p), gearboxJump(p), drivelineJump(p), suspensionJump(p)].filter((j): j is RouteTarget => j !== null);
    expect(jumps.length).toBeGreaterThanOrEqual(3);
    for (const jump of jumps) {
      const route = parseRoute(hashOf(jump));
      expect(route.section).toBe(jump.section);
      expect(route.page).toBe('designer');
      expect(route.query.ret).toBe('car');
      expect(route.query.car).toBe(p.donor.id);
      expect(backToCar(route)).toBe('#/car/designer');
      expect(backLabel(route)).toBe('← До конструктора авто');
    }
  });

  it('names the way back for the car after car= alone, and offers none on the builder itself', () => {
    expect(backLabel(parseRoute('#/suspensions/designer?car=civic-type-r-fk8'))).toBe('← До авто');
    expect(backToCar(parseRoute('#/car/designer?ret=car'))).toBeNull();
  });
});
