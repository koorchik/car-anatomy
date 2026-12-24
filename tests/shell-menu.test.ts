// The menu (src/shell/menu-model.ts) is built from the sections' registry: a section's item is a link once it registers
// a page and says «готуємо» until then, every engine page has a tab, and «← До авто» follows car= on any page.

import { describe, expect, it } from 'vitest';
import { backToCar, backLabel, menuItems, routeEntry } from '../src/shell/menu-model.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { ENGINES, engineById } from '../src/data/engines.ts';
import { encodeDesign } from '../src/designer/codec.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { enginesPage } from '../src/ui/engines/routes.ts';
import { SumpPage } from '../src/ui/sump/sump-page.ts';

const fake = (id: SectionEntry['id'], pages: SectionEntry['pages']): SectionEntry => ({
  id,
  pages,
  load: () => Promise.reject(new Error('not in a test')),
  catalogue: () => Promise.reject(new Error('not in a test')),
  kind: () => 'catalogue',
});

describe('menu', () => {
  it('shows the sections in the plan order, with «готуємо» for those without a page and no car yet', () => {
    const items = menuItems(SECTIONS, parseRoute('#/engines/i4'));
    // Written against the registry, so a section that registers its page later does not have to edit this test.
    const ready = (id: string): boolean => (SECTIONS.find((s) => s.id === id)?.pages?.length ?? 0) > 0;
    const expected = (['car', 'engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'] as const).filter((id) => id !== 'car' || ready(id)).map((id) => [id, ready(id), id === 'engines']);
    expect(items.map((item) => [item.id, item.href !== null, item.current])).toEqual(expected);
    expect(items.find((item) => item.id === 'engines')!.href).not.toBeNull();
  });

  it('turns a section into a link once it registers a visible page, and not before', () => {
    const hidden = menuItems([...SECTIONS.filter((s) => s.id !== 'suspensions'), fake('suspensions', [])], parseRoute('#/suspensions'));
    expect(hidden.find((item) => item.id === 'suspensions')).toMatchObject({ href: null, current: false });
    // The first entry of a section wins, so the stand-ins go before the registry's own, which may have no page yet.
    const shown = menuItems([fake('gearboxes', [{ key: 'catalogue', href: '#/gearboxes/manual-rwd' }]), fake('car', [{ key: 'overview', href: '#/car' }]), ...SECTIONS], parseRoute('#/gearboxes/manual-rwd'));
    expect(shown.map((item) => item.id)).toEqual(['car', 'engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes']);
    expect(shown.find((item) => item.id === 'gearboxes')).toMatchObject({ href: '#/gearboxes/manual-rwd', current: true });
    expect(shown.find((item) => item.id === 'engines')!.current).toBe(false);
  });

  it('reaches every page of the engines from its tabs, and marks the one shown', () => {
    const tabs = (hash: string) => menuItems(SECTIONS, parseRoute(hash)).find((item) => item.id === 'engines')!.tabs;
    const pages = tabs('#/engines/i4').map((tab) => enginesPage(parseRoute(tab.href)));
    expect(pages).toEqual(['catalogue', 'designer', 'sump', 'cylinder']);
    expect(tabs('#/engines/i4').map((tab) => tab.current)).toEqual([true, false, false, false]);
    expect(tabs('#/designer/from/i4').map((tab) => tab.current)).toEqual([false, true, false, false]);
    expect(tabs('#/sump/i4?k=dry').map((tab) => tab.current)).toEqual([false, false, true, false]);
    expect(tabs('#/cylinder/i4').map((tab) => tab.current)).toEqual([false, false, false, true]);
    expect(tabs('#/engines/i4').map((tab) => tab.label)).toEqual(['Каталог', 'Конструктор двигуна', 'Олива на треку', 'Усередині циліндра']);
  });

  it('leads «Авто» to the overview of the first car, which is not the home page', () => {
    const car = menuItems(SECTIONS, parseRoute('#/car/civic-type-r-fk8?focus=engine')).find((item) => item.id === 'car');
    expect(car).toMatchObject({ label: 'Авто', href: '#/car/civic-type-r-fk8', current: true });
    expect(menuItems(SECTIONS, parseRoute('#/engines/i4')).find((item) => item.id === 'car')!.current).toBe(false);
    // The empty address is the home page, outside every section (src/home/).
    expect(routeEntry(parseRoute(''), SECTIONS)).toBeNull();
  });

  it('lets the router put the visitor context on every link', () => {
    const items = menuItems(SECTIONS, parseRoute('#/designer?ret=how-gears'), (hash) => `${hash}?ret=how-gears`);
    const engines = items.find((item) => item.id === 'engines')!;
    expect(engines.href).toBe('#/engines/v8-cross?ret=how-gears');
    expect(engines.tabs.map((tab) => tab.href)).toEqual(['#/engines/v8-cross?ret=how-gears', '#/designer?ret=how-gears', '#/sump?ret=how-gears', '#/cylinder?ret=how-gears']);
  });

  it('leads the engines’ tabs to the same engine: its oil on track, its cylinder and back to its article', () => {
    const tab = (hash: string, key: string): string => menuItems(SECTIONS, parseRoute(hash)).find((item) => item.id === 'engines')!.tabs.find((t) => t.key === key)!.href;
    expect(tab('#/engines/i4/bmw-m3-e30-s14', 'sump')).toBe('#/sump/i4/bmw-m3-e30-s14');
    expect(tab('#/engines/v10', 'cylinder')).toBe('#/cylinder/v10');
    expect(tab('#/sump/v10?k=dry', 'catalogue')).toBe('#/engines/v10');
    expect(tab('#/designer/from/i4/bmw-m3-e30-s14', 'sump')).toBe('#/sump/i4/bmw-m3-e30-s14');
    // A design of the visitor's own goes with its code, as the designer's own link to the oil page takes it.
    const code = encodeDesign(designFromSpec(engineById('v10')!));
    expect(tab(`#/designer/${code}`, 'sump')).toBe(`#/sump/design/${code}`);
    expect(tab(`#/designer/${encodeDesign(designFromSpec(engineById('r2')!))}`, 'sump')).toBe('#/sump');
    expect(tab('#/engines', 'sump')).toBe('#/sump');
    expect(tab('#/suspensions/macpherson', 'sump')).toBe('#/sump');
    for (const engine of ENGINES) {
      const href = tab(`#/engines/${engine.id}`, 'sump');
      expect(href, engine.id).toBe(engine.layout.kind === 'wankel' ? '#/sump' : `#/sump/${engine.id}`);
      if (engine.layout.kind !== 'wankel') expect(SumpPage.parse(parseRoute(href)).source, engine.id).not.toBeNull();
    }
  });

  it('leads back to the car the visitor came from, with the system of the page in focus', () => {
    expect(backToCar(parseRoute('#/designer?car=civic-type-r-fk8'))).toBe('#/car/civic-type-r-fk8?focus=engine');
    // From the car builder (ret=car) the way back is the builder, which keeps the build.
    expect(backToCar(parseRoute('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8&ret=car'))).toBe('#/car/designer');
    expect(backToCar(parseRoute('#/gearboxes/designer/abc?car=porsche-911-carrera-t-992&ret=car'))).toBe('#/car/designer');
    expect(backToCar(parseRoute('#/sump/i4?car=civic-type-r-fk8&k=dry'))).toBe('#/car/civic-type-r-fk8?focus=oil');
    expect(backToCar(parseRoute('#/gearboxes/manual-transaxle?car=civic-type-r-fk8'))).toBe('#/car/civic-type-r-fk8?focus=gearbox');
    expect(backToCar(parseRoute('#/designer'))).toBeNull();
    expect(backToCar(parseRoute('#/car/civic-type-r-fk8?car=civic-type-r-fk8'))).toBeNull();
  });

  it('says where the way back leads: the car builder from a build (ret=car), else the car', () => {
    expect(backLabel(parseRoute('#/designer/abc?car=civic-type-r-fk8&ret=car'))).toBe('← До конструктора авто');
    expect(backLabel(parseRoute('#/designer?car=civic-type-r-fk8'))).toBe('← До авто');
  });

  it('finds no section for an unknown address or for a section not built yet, so the card shows instead', () => {
    expect(routeEntry(parseRoute('#/no/such/page'), SECTIONS)).toBeNull();
    expect(routeEntry(parseRoute('#/no-such-section/x'), [SECTIONS[0]!])).toBeNull();
    expect(routeEntry(parseRoute('#/gearboxes/manual-rwd'), [SECTIONS[0]!])).toBeNull();
    expect(routeEntry(parseRoute('#/car/civic-type-r-fk8'), [SECTIONS[0]!])).toBeNull();
    for (const hash of ['#/engines/i4', '#/designer', '#/sump/i4']) expect(routeEntry(parseRoute(hash), SECTIONS)?.id, hash).toBe('engines');
  });
});
