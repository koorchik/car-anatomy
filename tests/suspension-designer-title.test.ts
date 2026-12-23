// The suspension designer on the shared regions (stage U8): what it says of its page to the shell's TitleBlock, and
// the block the shell draws from it. A designer's ItemNav has «Усі підвіски: N» alone (no neighbours, no link to
// itself), the line under the name carries the character and the figures, and «Поставити в авто» is the page's primary
// action only for a visitor who came from the car builder.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { titleBlockHtml } from '../src/shell/title-block.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { evaluateSteering } from '../src/suspension/evaluate-steering.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import { chassisCharacter, diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { chassisPreset } from '../src/suspension-designer/presets.ts';
import { chassisToSpec } from '../src/suspension-designer/to-spec.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { headlineRows } from '../src/ui/suspension-designer/results.ts';
import { designerTitle, summaryOf } from '../src/ui/suspension-designer/title.ts';

const regionsOf = (html: string): string[] => [...html.matchAll(/data-region="([a-z-]+)"/g)].map((m) => m[1]!).filter((r) => r !== 'title-block');

const suspensions = SECTIONS.find((s) => s.id === 'suspensions')!;
const catalogue = await suspensions.catalogue();

function titleOf(design: ChassisDesign, inCar: boolean) {
  const spec = chassisToSpec(design);
  const perf = evaluateChassis(spec);
  const steering = evaluateSteering(spec);
  const diagnoses = diagnoseChassis(design, perf, steering);
  return designerTitle({ design, perf, character: chassisCharacter(perf), diagnoses, inCar, putInCar: () => undefined });
}

describe('the suspension designer in the TitleBlock', () => {
  it('is a designer page: ItemNav has «Усі підвіски: N» and nothing to step to', () => {
    for (const hash of ['#/suspensions/designer', '#/suspensions/designer/from/hot-hatch', '#/suspensions/designer?ret=car']) {
      const route = parseRoute(hash);
      expect(suspensions.kind(route)).toBe('designer');
      const { nav, variants } = itemNavModel(suspensions, catalogue, route);
      if (!nav) throw new Error('no ItemNav');
      expect(nav.prev).toBeUndefined();
      expect(nav.next).toBeUndefined();
      expect(nav.designer).toBeUndefined();
      expect(variants).toBeUndefined();
      expect(nav.all.text).toBe(`Усі підвіски: ${catalogue.count()}`);
    }
  });

  it('draws the name, the line with the figures and ItemNav, and «Поставити в авто» only from the car builder', () => {
    const route = parseRoute('#/suspensions/designer');
    const block = (inCar: boolean): string => titleBlockHtml({ ...titleOf(DEFAULT_CHASSIS, inCar), ...itemNavModel(suspensions, catalogue, route) });
    expect(regionsOf(block(false))).toEqual(['title', 'sub', 'item-nav']);
    expect(regionsOf(block(true))).toEqual(['title', 'sub', 'item-nav', 'actions']);
    const html = block(true);
    expect(html.match(/<h1\b[^>]*>([^<]*)</)![1]).toBe('Конструктор підвіски');
    expect(html.match(/<nav class="item-nav"[^>]*>(.*?)<\/nav>/)![1]).not.toMatch(/item-(prev|next|designer)/);
    expect(html).toContain('<button class="btn primary" type="button" data-action="put-in-car">Поставити в авто</button>');
  });

  it('says the layouts, the drive and the mass, then the character and the figures that say most', () => {
    const state = titleOf(DEFAULT_CHASSIS, false);
    expect(state.title).toBe('Конструктор підвіски');
    expect(state.sub).toContain(summaryOf(DEFAULT_CHASSIS));
    for (const label of ['Характер', 'Скідпед', 'Недостатня', 'Частота F / R']) expect(state.figures?.map((f) => f.label)).toContain(label);
    // The same figure in «Показники» beside it reads the same, to the last digit.
    const row = (id: string): string => headlineRows(evaluateChassis(chassisToSpec(DEFAULT_CHASSIS)), null).find((r) => r[0] === id)![2];
    const figure = (label: string): string => state.figures!.find((f) => f.label === label)!.value;
    expect(figure('Скідпед')).toBe(row('skidpad'));
    expect(row('understeer')).toContain(figure('Недостатня'));
    // A design the diagnoses call dangerous says so in the line.
    const odd = editChassis(chassisPreset('corvair-swing-axle')!.design(), { barMmR: 20, tyreWidthMmF: 225 });
    expect(titleBlockHtml(titleOf(odd, false))).toMatch(/data-tone="bad"><small>Небезпечно<\/small> [1-9]/);
  });

  it('draws no navigation, title or explode slider of its own: the shell has them (the plan of one layout, rule 4)', () => {
    const dir = 'src/ui/suspension-designer';
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(join(dir, file), 'utf8');
      expect(source, file).not.toMatch(/sd-catalogue|sd-explode|sd-put-in-car|open-table|susp-(prev|next)|<h1/);
      expect(source, file).not.toMatch(/slots\.(title|tools)\.add/);
    }
  });
});
