// The gearbox designer on the shared regions (stage U6 of the plan of one layout): its TitleBlock in the designer's
// form («Усі коробки: N», no neighbours), «Поставити в авто» among its actions after ret=car with the way back named
// for the car builder, its panels «Показники» and «Параметри», and one gear selector for every type it builds.
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { DEFAULT_GEARBOX_DESIGN } from '../src/gearbox-designer/design.ts';
import { withGearboxType } from '../src/gearbox-designer/presets.ts';
import { backLabel, backToCar } from '../src/shell/menu-model.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { framedSizes, leftLabel, panelTabs } from '../src/shell/panels.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { titleBlockHtml } from '../src/shell/title-block.ts';
import { selectorModel, sequentialStep } from '../src/ui/gearbox-designer/dash.ts';
import { gearboxDesignerTitle } from '../src/ui/gearbox-designer/title.ts';
import { gearPositions } from '../src/ui/widgets/gear-selector.ts';

const regionsOf = (html: string): string[] => [...html.matchAll(/data-region="([a-z-]+)"/g)].map((m) => m[1]!).filter((r) => r !== 'title-block');

const gearboxes = SECTIONS.find((s) => s.id === 'gearboxes')!;
const catalogue = await gearboxes.catalogue();

describe('the gearbox designer\'s title block', () => {
  for (const hash of ['#/gearboxes/designer', '#/gearboxes/designer/from/manual-rwd', '#/gearboxes/designer?ret=car']) {
    it(`is a designer's at ${hash}: the name, its line and «Усі коробки» only`, () => {
      const route = parseRoute(hash);
      expect(gearboxes.kind(route)).toBe('designer');
      const model = { ...gearboxDesignerTitle(DEFAULT_GEARBOX_DESIGN, null), ...itemNavModel(gearboxes, catalogue, route) };
      const html = titleBlockHtml(model);
      expect(regionsOf(html)).toEqual(['title', 'sub', 'item-nav']);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain('>Своя коробка</h1>');
      expect(html).toMatch(/>Усі коробки: \d+</);
      expect(html).not.toMatch(/item-(prev|next|designer)/);
    });
  }

  it('says what the design is under its name, its car\'s markup escaped', () => {
    const state = gearboxDesignerTitle({ ...DEFAULT_GEARBOX_DESIGN, name: 'Моя <коробка>' }, null);
    expect(state.title).toBe('Моя <коробка>');
    expect(state.sub).toBe('5 передач, з проміжним валом · BMW M3 (E30) · двигун BMW M3 E30 (S14)');
    expect(titleBlockHtml(state)).toContain('Моя &lt;коробка&gt;');
  });

  it('says why a box the builder\'s car does not take cannot be put in it, in place of the button', () => {
    const put = (): void => undefined;
    const dct = withGearboxType(DEFAULT_GEARBOX_DESIGN, 'dct');
    const refused = gearboxDesignerTitle(dct, put, CARS['bmw-m3-e30']);
    expect(refused.actions).toBeUndefined();
    expect(refused.sub).toContain('Поставити цю коробку в авто не вийде: BMW M3 (E30) бере лише коробку іншої будови (з проміжним валом).');
    expect(gearboxDesignerTitle(DEFAULT_GEARBOX_DESIGN, put, CARS['bmw-m3-e30']).actions).toHaveLength(1);
    // Without the way back to a car there is nothing to refuse.
    expect(gearboxDesignerTitle(dct, null, CARS['bmw-m3-e30']).sub).not.toContain('не вийде');
  });

  it('offers «Поставити в авто» among the page\'s actions when the visitor came from the car builder', () => {
    let put = 0;
    const state = gearboxDesignerTitle(DEFAULT_GEARBOX_DESIGN, () => put++);
    expect(state.actions?.map((a) => a.label)).toEqual(['Поставити в авто']);
    state.actions![0]!.run();
    expect(put).toBe(1);
    const html = titleBlockHtml({ ...state, ...itemNavModel(gearboxes, catalogue, parseRoute('#/gearboxes/designer?ret=car')) });
    expect(regionsOf(html)).toEqual(['title', 'sub', 'item-nav', 'actions']);
  });
});

describe('the way back from a designer', () => {
  it('leads to the car builder after ret=car and says so, and to the car after car=', () => {
    const fromBuilder = parseRoute('#/gearboxes/designer?ret=car');
    expect(backToCar(fromBuilder)).toBe('#/car/designer');
    expect(backLabel(fromBuilder)).toBe('← До конструктора авто');
    const fromCar = parseRoute('#/gearboxes/manual-rwd?car=bmw-m3-e30');
    expect(backToCar(fromCar)).toMatch(/^#\/car\/bmw-m3-e30/);
    expect(backLabel(fromCar)).toBe('← До авто');
  });
});

describe('the gearbox designer\'s panels', () => {
  it('are «Показники» on the left and «Параметри» on the right, without tabs', () => {
    const spec = { kind: 'designer', left: true } as const;
    const sizes = framedSizes(spec, { right: 400, left: 340, dash: 212, rightLabel: 'x' }, catalogue.words);
    expect(sizes).toMatchObject({ right: 380, left: 320, rightLabel: 'Параметри' });
    expect(leftLabel()).toBe('Показники');
    expect(panelTabs(spec, catalogue.words)).toEqual([]);
  });
});

describe('the gearbox designer\'s gear selector', () => {
  it('is the gate R N 1…n for a box with reverse, up to the ten-speed', () => {
    const names = (n: number) => ['R', 'N', ...Array.from({ length: n }, (_, i) => String(i + 1))];
    expect(gearPositions(selectorModel(names(5), 'N'))).toEqual(names(5));
    expect(gearPositions(selectorModel(names(10), '3'))).toEqual(names(10));
  });

  it('is the sequential\'s Q ▼ / E ▲ for the dog box, through neutral below first', () => {
    const dog = withGearboxType(DEFAULT_GEARBOX_DESIGN, 'dog');
    const names = ['N', ...Array.from({ length: dog.gears }, (_, i) => String(i + 1))];
    expect(selectorModel(names, 'N').variant).toBe('sequential');
    expect(sequentialStep(names, 'N', 1)).toBe('1');
    expect(sequentialStep(names, '1', -1)).toBe('N');
    expect(sequentialStep(names, 'N', -1)).toBe('N');
    expect(sequentialStep(names, String(dog.gears), 1)).toBe(String(dog.gears));
  });
});
