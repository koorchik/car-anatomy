// The keys of the whole site (the plan of the whole car, «Клавіші»): no key is taken twice in one context, a key means
// the same wherever it is bound, and the help «?» lists every binding a visitor can reach.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contextTitle, keyCap, keyHelp, knownKey } from '../src/shell/key-help.ts';
import { keyHintHtml } from '../src/shell/key-hint.ts';
import { navBindings, navLabels } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { SHELL_KEYS, shellBindings, ShellKeys } from '../src/shell/keys.ts';
import type { KeyBinding } from '../src/shell/section.ts';
import { ENGINE_KEY_CONTEXTS, engineKeys } from '../src/ui/engines/keys.ts';
import { DESIGNER_KEY_CONTEXTS as DRIVE_DESIGNER_KEY_CONTEXTS, DRIVETRAIN_KEY_CONTEXTS, drivetrainKeys, LAYOUT_KEY_CONTEXTS, MOTION_KEY_CONTEXTS, PAIR_KEY_CONTEXTS } from '../src/ui/drivetrains/keys.ts';
import { ATTACK_KEY_CONTEXTS, attackKeys } from '../src/ui/tyres/attack-keys.ts';
import { TYRE_KEY_CONTEXTS, TYRE_PAGE_KEY_CONTEXTS, tyreKeys } from '../src/ui/tyres/keys.ts';
import { BRAKE_DESIGNER_KEY_CONTEXTS, BRAKE_KEY_CONTEXTS, brakeKeys } from '../src/ui/brakes/keys.ts';
import { STOP_KEY_CONTEXTS, stopKeys } from '../src/ui/brakes/stop/keys.ts';
import { SUSPENSION_KEY_CONTEXTS, sceneEventLabel, suspensionKeys } from '../src/ui/suspensions/keys.ts';
import { SCENES } from '../src/ui/suspensions/scenes.ts';
import { automaticDriveKeys, playbackKeys, designerDogKeys, GEAR_KEY_CONTEXTS, GEARBOX_KEY_CONTEXTS, gearboxKeys, OWN_KEY_CONTEXTS, powerSplitKeys, sequentialKeys } from '../src/ui/gearboxes/keys.ts';
import { OVERVIEW_KEY_CONTEXT, overviewKeys } from '../src/ui/car/overview-keys.ts';
import { ENGINE_CATALOGUE } from '../src/ui/engines/catalogue.ts';
import { designerTitle } from '../src/ui/engines/designer-title.ts';
import { LIFT_KEY_CONTEXT, liftKeys } from '../src/ui/car/lift-keys.ts';
import { CENTRE_KEY_CONTEXT, centreKeys } from '../src/ui/car/centre-keys.ts';
import { DRIVE_KEY_CONTEXT, driveKeys } from '../src/ui/car/drive-keys.ts';
import { LAP_KEY_CONTEXT, lapKeys } from '../src/ui/car/lap-keys.ts';
import { roadKeys } from '../src/ui/how/road-controls.ts';
import { ROAD_STEP_IDS } from '../src/ui/how/road-steps.ts';
import { gearSelectorKeys } from '../src/ui/widgets/gear-selector.ts';
import { howKeyContext, howKeys } from '../src/ui/how/how-keys.ts';
import type { HowStepId } from '../src/ui/how/steps.ts';

const noop = (): void => undefined;

/** The shell's navigation keys as on an engine catalogue page with modes and demonstrations: every one named. */
function navKeys(): KeyBinding[] {
  const nav = navBindings({ step: () => true, table: noop, mode: () => true, demos: () => true });
  const labels = navLabels(ENGINE_CATALOGUE, true, { title: 'V8', modes: [{ key: 'a', label: 'a', href: '#/', current: true }, { key: 'b', label: 'b', href: '#/', current: false }], actions: [{ key: 'demos', label: 'd', run: noop }] });
  [nav[0]!.label, nav[1]!.label, nav[2]!.label, nav[3]!.label] = [labels.step, labels.table, labels.mode, labels.demos];
  nav[0]!.hint = ENGINE_CATALOGUE.words.other();
  return nav;
}

/** Every context the site binds, as the shell and the sections bind them. */
function siteKeys(): ShellKeys {
  const target = { addEventListener: noop } as unknown as EventTarget;
  const keys = new ShellKeys(target, () => false);
  keys.bind(SHELL_KEYS, [...shellBindings({ close: noop, view: noop, nextView: noop, help: noop }), ...navKeys()]);
  const engines = engineKeys({ gas: noop, ignition: noop, mute: noop, layer: noop, closeHelp: () => false, lap: () => false, cycle: () => false });
  keys.bind('engines', engines.engines);
  keys.bind('engines/sump', engines.sump);
  keys.bind('engines/cylinder', engines.cylinder);
  keys.bind(DRIVETRAIN_KEY_CONTEXTS[0], drivetrainKeys({ toggle: noop }));
  keys.bind(LAYOUT_KEY_CONTEXTS[0], drivetrainKeys({ toggle: noop, mute: () => true }));
  keys.bind(DRIVE_DESIGNER_KEY_CONTEXTS[0], drivetrainKeys({ toggle: noop }));
  keys.bind(PAIR_KEY_CONTEXTS[0], drivetrainKeys({ toggle: noop }));
  keys.bind(MOTION_KEY_CONTEXTS[0], drivetrainKeys({ toggle: noop }));
  keys.bind(SUSPENSION_KEY_CONTEXTS[0], suspensionKeys({ event: () => true }));
  const gearboxes = gearboxKeys({ gas: noop, ignition: noop, mute: noop, gear: noop, brake: noop, clutch: noop });
  keys.bind('gearboxes', gearboxes.gearboxes);
  keys.bind('gearboxes/drive', gearboxes.drive);
  keys.bind(GEARBOX_KEY_CONTEXTS.designerDog[0], designerDogKeys(noop));
  // The pages with a section of their own, as their sections bind them (src/ui/gearboxes/<page>/section.ts).
  keys.bind(OWN_KEY_CONTEXTS.automatic, gearboxes.gearboxes);
  keys.bind(OWN_KEY_CONTEXTS.automaticDrive, automaticDriveKeys({ select: noop, tap: noop, brake: noop }));
  keys.bind(OWN_KEY_CONTEXTS.dct, playbackKeys({ gas: noop, ignition: noop, mute: noop }));
  keys.bind(OWN_KEY_CONTEXTS.cvt, playbackKeys({ gas: noop, ignition: noop, mute: noop }));
  keys.bind(OWN_KEY_CONTEXTS.sequential, sequentialKeys({ gas: noop, shift: noop, neutral: noop, brake: noop, ignition: noop, mute: noop }));
  keys.bind(OWN_KEY_CONTEXTS.powerSplit, powerSplitKeys({ gas: noop, ignition: noop, mute: noop, brake: noop }));
  keys.bind(TYRE_KEY_CONTEXTS[0], tyreKeys({ go: noop }));
  keys.bind(TYRE_PAGE_KEY_CONTEXTS[0], tyreKeys({ go: noop }));
  keys.bind(ATTACK_KEY_CONTEXTS[0], attackKeys({ toggle: noop, step: noop, mute: noop }));
  keys.bind(BRAKE_KEY_CONTEXTS[0], brakeKeys({ press: noop }));
  keys.bind(STOP_KEY_CONTEXTS[0], stopKeys({ toggle: noop }));
  keys.bind(BRAKE_DESIGNER_KEY_CONTEXTS[0], brakeKeys({ press: noop }));
  keys.bind(LIFT_KEY_CONTEXT, liftKeys({ gas: noop, ignition: noop, mute: noop, gear: noop, brake: noop, clutch: noop }));
  keys.bind(DRIVE_KEY_CONTEXT, driveKeys({ gas: noop, ignition: noop, mute: noop, gear: noop, brake: noop, clutch: noop, launch: noop }));
  keys.bind(CENTRE_KEY_CONTEXT, centreKeys(noop));
  keys.bind(LAP_KEY_CONTEXT, lapKeys(() => true));
  keys.bind(OVERVIEW_KEY_CONTEXT, overviewKeys(() => false));
  for (const step of ROAD_STEP_IDS) keys.bind(howKeyContext(step), roadKeys(step, noop));
  const done = (): boolean => true;
  for (const [step, bindings] of Object.entries(howKeys({ gas: done, ignition: done, mute: done, clutch: done, shift: done }))) keys.bind(howKeyContext(step as HowStepId), bindings);
  return keys;
}

/** The stacks of contexts the pages put in use, the shell's last, as ShellKeys.stack gives them; the shell's alone too. */
const STACKS: ReadonlyArray<readonly string[]> = [
  ...Object.values(ENGINE_KEY_CONTEXTS).map((contexts) => [...contexts, SHELL_KEYS]),
  // Every gearbox page has the section's own context under its own (src/ui/gearboxes/pages.ts), a page without keys too.
  ...[...Object.values(GEARBOX_KEY_CONTEXTS), []].map((contexts) => [...contexts, SHELL_KEYS]),
  [OWN_KEY_CONTEXTS.automatic, SHELL_KEYS],
  [OWN_KEY_CONTEXTS.automaticDrive, OWN_KEY_CONTEXTS.automatic, SHELL_KEYS],
  [OWN_KEY_CONTEXTS.dct, SHELL_KEYS],
  [OWN_KEY_CONTEXTS.cvt, SHELL_KEYS],
  [OWN_KEY_CONTEXTS.sequential, SHELL_KEYS],
  [OWN_KEY_CONTEXTS.powerSplit, SHELL_KEYS],
  [...DRIVETRAIN_KEY_CONTEXTS, SHELL_KEYS],
  [...LAYOUT_KEY_CONTEXTS, SHELL_KEYS],
  [...DRIVE_DESIGNER_KEY_CONTEXTS, SHELL_KEYS],
  [...PAIR_KEY_CONTEXTS, SHELL_KEYS],
  [...MOTION_KEY_CONTEXTS, SHELL_KEYS],
  [...SUSPENSION_KEY_CONTEXTS, SHELL_KEYS],
  [...TYRE_KEY_CONTEXTS, SHELL_KEYS],
  [...TYRE_PAGE_KEY_CONTEXTS, SHELL_KEYS],
  [...ATTACK_KEY_CONTEXTS, SHELL_KEYS],
  [...BRAKE_KEY_CONTEXTS, SHELL_KEYS],
  [...STOP_KEY_CONTEXTS, SHELL_KEYS],
  [...BRAKE_DESIGNER_KEY_CONTEXTS, SHELL_KEYS],
  [OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  [LIFT_KEY_CONTEXT, OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  [howKeyContext('crank'), SHELL_KEYS],
  [howKeyContext('clutch'), SHELL_KEYS],
  [howKeyContext('gears'), SHELL_KEYS],
  [howKeyContext('differential'), SHELL_KEYS],
  [DRIVE_KEY_CONTEXT, OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  [LIFT_KEY_CONTEXT, CENTRE_KEY_CONTEXT, OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  [DRIVE_KEY_CONTEXT, CENTRE_KEY_CONTEXT, OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  [LAP_KEY_CONTEXT, OVERVIEW_KEY_CONTEXT, SHELL_KEYS],
  ...ROAD_STEP_IDS.map((step) => [howKeyContext(step), SHELL_KEYS]),
  [SHELL_KEYS],
];

const shellCaps = (help: ReturnType<typeof keyHelp>): string[] => help.find((g) => g.context === SHELL_KEYS)!.rows.flatMap((row) => row.caps);

const contextsOf = (keys: ShellKeys): string[] => [...new Set(keys.bindings().map((b) => b.context))];

describe('keys of the site', () => {
  it('takes no key twice in one context', () => {
    const keys = siteKeys();
    for (const context of contextsOf(keys)) {
      const codes = keys.of(context).flatMap((b) => b.codes);
      expect(new Set(codes).size, context).toBe(codes.length);
    }
  });

  it('gives a key of the shell no other meaning in a section', () => {
    const keys = siteKeys();
    const shell = new Map(keys.of(SHELL_KEYS).flatMap((b) => b.codes.map((code) => [code, b.label] as const)));
    for (const { context, binding } of keys.bindings()) {
      if (context === SHELL_KEYS || binding.label === null) continue;
      for (const code of binding.codes) {
        // The first view's name follows the section (Section.solidLabel), and where there are gears the digits are the
        // gears, as on a gate (the views go by V there); every other key keeps the shell's meaning.
        if ((GEAR_KEY_CONTEXTS.includes(context) || context === LIFT_KEY_CONTEXT || context === DRIVE_KEY_CONTEXT) && /^Digit/.test(code)) continue;
        // Esc closes the topmost thing, and in the car overview that is the system in focus (the plan's table of keys).
        if (context === OVERVIEW_KEY_CONTEXT && code === 'Escape') continue;
        // The automatic's lever has D for Drive (the plan's table of keys), over the demonstrations' D.
        if (context === OWN_KEY_CONTEXTS.automaticDrive && code === 'KeyD') continue;
        if (shell.has(code) && code !== 'Digit1') expect(binding.label, `${context} ${code}`).toBe(shell.get(code));
      }
    }
  });

  it('lists every binding in the help, under the first context that has its key', () => {
    const keys = siteKeys();
    const listed = new Set<KeyBinding>();
    for (const stack of STACKS) {
      const help = keyHelp(stack, (context) => keys.of(context));
      const rows = help.flatMap((group) => group.rows.map((row) => ({ context: group.context, ...row })));
      const taken = new Set<string>();
      for (const context of stack) {
        for (const binding of keys.of(context)) {
          const free = binding.codes.filter((code) => !taken.has(code));
          free.forEach((code) => taken.add(code));
          if (binding.label === null || !free.length) continue;
          const row = rows.find((r) => r.context === context && r.label === binding.label);
          expect(row, `${stack.join(' > ')}: ${binding.label}`).toBeDefined();
          for (const code of free) expect(row!.caps, binding.label).toContain(keyCap(code));
          listed.add(binding);
        }
      }
      // Nothing in the help that no binding of the stack says.
      for (const row of rows) expect(keys.of(row.context).some((b) => b.label === row.label), row.label).toBe(true);
    }
    // Every binding with a label is in the help of some page: none is bound for nothing.
    for (const { context, binding } of keys.bindings()) {
      if (binding.label !== null) expect(listed.has(binding), `${context}: ${binding.label}`).toBe(true);
    }
  });

  it('prints every key of the site the way it is printed on the key', () => {
    const keys = siteKeys();
    for (const { binding } of keys.bindings()) for (const code of binding.codes) expect(knownKey(code), code).toBe(true);
    expect(['KeyS', 'Digit4', 'ArrowLeft', 'Escape', 'Slash'].map(keyCap)).toEqual(['S', '4', '←', 'Esc', '?']);
  });

  it('hears the route’s own keys while a slider of its card has the focus, and leaves the arrows to the slider', () => {
    const slider = Object.assign(new EventTarget(), { tagName: 'INPUT', type: 'range' });
    const keys = new ShellKeys(slider, () => false);
    const heard: string[] = [];
    const note = (name: string) => (): boolean => heard.push(name) > 0;
    for (const [step, bindings] of Object.entries(howKeys({ gas: note('gas'), ignition: note('start'), mute: note('mute'), clutch: note('clutch'), shift: note('shift') }))) {
      keys.bind(howKeyContext(step as HowStepId), bindings);
    }
    const press = (code: string): void => void slider.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, key: code }));
    keys.use([howKeyContext('clutch')]);
    for (const code of ['KeyC', 'KeyM', 'ArrowUp']) press(code);
    keys.use([howKeyContext('crank')]);
    for (const code of ['KeyS', 'KeyM', 'Space', 'ArrowUp']) press(code);
    expect(heard).toEqual(['clutch', 'mute', 'start', 'mute', 'gas']);
  });

  it('lets a key held back by a page hide what the contexts under it would do', () => {
    const keys = siteKeys();
    const sump = keyHelp([...ENGINE_KEY_CONTEXTS.sump, SHELL_KEYS], (context) => keys.of(context));
    const caps = sump.flatMap((group) => group.rows.flatMap((row) => row.caps));
    // On the oil page the lap owns the layers' digits and S: the layers and the ignition are not offered. Its tool row
    // has the views, so 1 2 3 are the shell's there as everywhere.
    for (const cap of ['4', '7', 'S']) expect(caps, cap).not.toContain(cap);
    expect(shellCaps(sump)).toEqual(expect.arrayContaining(['1', '2', '3']));
    expect(sump[0]!.rows.map((row) => row.caps)).toContainEqual(['Пробіл']);
    // Two keys for the gas share one row.
    const catalogue = keyHelp([...ENGINE_KEY_CONTEXTS.catalogue, SHELL_KEYS], (context) => keys.of(context));
    expect(catalogue[0]!.rows.find((row) => row.caps.includes('↑'))?.caps).toEqual(['Пробіл', '↑']);
  });

  it('leaves the arrows to the panel when it is focused, so its article scrolls', () => {
    const steps: number[] = [];
    const arrows = navBindings({ step: (d) => (steps.push(d), true), table: noop, mode: () => true, demos: () => true }).find((b) => b.codes.includes('ArrowRight'))!;
    const press = (target: unknown) => {
      let prevented = false;
      const event = { code: 'ArrowRight', target, preventDefault: () => (prevented = true) } as unknown as KeyboardEvent;
      return { handled: arrows.down(event) !== false, prevented };
    };
    expect(press({ closest: () => ({}) })).toEqual({ handled: false, prevented: false });
    expect(press({ closest: () => null })).toEqual({ handled: true, prevented: true });
    expect(press(null)).toEqual({ handled: true, prevented: true });
    expect(steps).toEqual([1, 1]);
  });

  it('leaves the arrows to a pedal, an open list and the tabs of the panel in focus, too', () => {
    const steps: number[] = [];
    const arrows = navBindings({ step: (d) => (steps.push(d), true), table: noop, mode: () => true, demos: () => true }).find((b) => b.codes.includes('ArrowRight'))!;
    for (const role of ['slider', 'listbox', 'tablist', 'menu']) {
      const target = { closest: (selector: string) => (selector.includes(`[role="${role}"]`) ? {} : null) };
      expect(arrows.down({ code: 'ArrowRight', target, preventDefault: noop } as unknown as KeyboardEvent), role).toBe(false);
    }
    expect(steps).toEqual([]);
  });

  it('puts the foot on the brake from a slider too, and leaves Space to a checkbox', () => {
    // What Space itself works is the shell's to know (tests/shell-keys.test.ts); the section only asks to be heard on a slider.
    let down: (event: unknown) => void = noop;
    const keys = new ShellKeys({ addEventListener: (type: string, handler: (event: unknown) => void) => void (type === 'keydown' && (down = handler)) } as unknown as EventTarget, () => false);
    const feet: boolean[] = [];
    keys.bind(BRAKE_DESIGNER_KEY_CONTEXTS[0], brakeKeys({ press: (on) => void feet.push(on) }));
    keys.use(BRAKE_DESIGNER_KEY_CONTEXTS);
    const press = (type: string): number => {
      feet.length = 0;
      down({ code: 'Space', key: ' ', target: { tagName: 'INPUT', type, closest: () => null }, preventDefault: noop });
      return feet.length;
    };
    expect(['range', 'checkbox', 'text'].map(press)).toEqual([1, 0, 0]);
  });

  it('gives the suspension pages the scenes on [ and ] from the shell, Space for the event and V for the views', () => {
    const keys = siteKeys();
    const help = keyHelp([...SUSPENSION_KEY_CONTEXTS, SHELL_KEYS], (context) => keys.of(context));
    const rows = help.flatMap((group) => group.rows);
    // ↑ ↓ are no scene any more: where there is no gas they do nothing.
    expect(rows.find((row) => row.caps.includes('↑'))).toBeUndefined();
    expect(keys.of(SUSPENSION_KEY_CONTEXTS[0]).flatMap((b) => b.codes)).toEqual(['Space']);
    expect(rows.find((row) => row.caps.includes('['))?.caps).toEqual(['[', ']']);
    expect(rows.find((row) => row.caps.includes('←'))).toBeDefined();
    expect(rows.find((row) => row.caps.includes('V'))).toBeDefined();
    expect(rows.find((row) => row.caps.includes('Пробіл'))).toBeDefined();
  });

  it('in the car the digits are the gears and V the views; the gas, the start and the mute are the engine pages\' keys', () => {
    const keys = siteKeys();
    const drive = keyHelp([...GEARBOX_KEY_CONTEXTS.drive, SHELL_KEYS], (context) => keys.of(context));
    const own = drive.find((g) => g.context === 'gearboxes/drive')!.rows;
    expect(own.find((row) => row.caps.includes('1'))?.caps).toEqual(['1', '2', '3', '4', '5']);
    // 6 to 8 are gears too, held back from the views, though the help does not list them.
    expect(keys.of('gearboxes/drive').some((b) => b.label === null && b.codes.includes('Digit8'))).toBe(true);
    expect(shellCaps(drive)).not.toContain('6');
    expect(own.flatMap((row) => row.caps)).toEqual(expect.arrayContaining(['R', 'N', 'B', 'C']));
    // The shell's views by number are not offered in the car, V is.
    expect(shellCaps(drive)).not.toContain('2');
    expect(shellCaps(drive)).toContain('V');
    const engines = new Map(keys.of('engines').flatMap((b) => b.codes.map((code) => [code, b.label] as const)));
    for (const binding of keys.of('gearboxes')) for (const code of binding.codes) expect(binding.label, code).toBe(engines.get(code));
  });

  it('opens the table of everything a section has on T, named after the section, on every section alike', async () => {
    for (const entry of SECTIONS) {
      const catalogue = await entry.catalogue();
      expect(navLabels(catalogue, true, null).table, entry.id).toMatch(/^Усі /);
      expect(navLabels(catalogue, false, null).step, entry.id).toBeNull();
    }
    // A page without modes or demonstrations leaves [ ] and D out of its help.
    expect(navLabels(ENGINE_CATALOGUE, true, { title: 'V8' })).toMatchObject({ mode: null, demos: null });
  });

  it('gives the engine designer T and [ ] but not ← →: it is no item of the catalogue', () => {
    const engines = SECTIONS.find((s) => s.id === 'engines')!;
    for (const hash of ['#/designer', '#/designer/from/v8-cross']) {
      const walks = engines.kind(parseRoute(hash)) === 'catalogue';
      const labels = navLabels(ENGINE_CATALOGUE, walks, designerTitle('Мій двигун', '2,0 л', false));
      expect(labels, hash).toEqual({ step: null, table: 'Усі двигуни', mode: 'Попередній або наступний режим', demos: null });
    }
  });

  it('gives the cylinder page Space and , . for its cycle, and holds back the engine it does not run', () => {
    const own = siteKeys().of('engines/cylinder');
    const label = (code: string) => own.find((b) => b.codes.includes(code))?.label;
    expect(label('Space')).toBe('Крутити або зупинити');
    expect(label('Comma')).toBe('На градус назад або вперед');
    for (const code of ['ArrowUp', 'KeyS', 'KeyM', 'Digit4']) expect(label(code), code).toBeNull();
    expect(SECTIONS.find((s) => s.id === 'engines')!.kind(parseRoute('#/cylinder/i4'))).toBe('tool');
  });

  it('gives the oil page , and . for the lap, Space and M for its playback and sound, and the shell ← → for its engines', () => {
    const keys = siteKeys();
    const own = keys.of('engines/sump');
    const label = (code: string) => own.find((b) => b.codes.includes(code))?.label;
    expect(label('Comma')).toBe('На 5 с назад або вперед');
    expect(label('Period')).toBe('На 5 с назад або вперед');
    expect(label('Space')).toBe('Поїхали або пауза');
    expect(label('KeyM')).toBe('Вимкнути звук');
    expect(own.some((b) => b.codes.includes('ArrowLeft') || b.codes.includes('ArrowRight'))).toBe(false);
    // The gas is held back with the layers and the ignition: the lap drives the engine.
    expect(own.find((b) => b.codes.includes('ArrowUp'))?.label).toBeNull();
    // The help says it: , . under the page, ← → under the shell as another engine of the page's list.
    const help = keyHelp([...ENGINE_KEY_CONTEXTS.sump, SHELL_KEYS], (context) => keys.of(context));
    expect(help.find((g) => g.context === 'engines/sump')!.rows.find((row) => row.caps.includes(','))?.caps).toEqual([',', '.']);
    expect(help.find((g) => g.context === SHELL_KEYS)!.rows.find((row) => row.caps.includes('←'))?.label).toBe('Попередній або наступний двигун');
    // Its page is a tool page that walks its own list (TitleState.walk): ← → are named after the engines there.
    const engines = SECTIONS.find((s) => s.id === 'engines')!;
    const route = parseRoute('#/sump/b6/porsche-718-gt4-4-0');
    expect(engines.kind(route)).toBe('tool');
    const walk = { prev: { href: '#/sump/a', title: 'A' }, next: { href: '#/sump/b', title: 'B' } };
    expect(navLabels(ENGINE_CATALOGUE, true, { title: 'Олива на треку', walk }).step).toBe('Попередній або наступний двигун');
    // The lap's seek and play go through the page: a key it does not take goes on to the contexts under it.
    const taken: string[] = [];
    const sump = engineKeys({ gas: noop, ignition: noop, mute: noop, layer: noop, closeHelp: () => false, lap: (event) => (taken.push(event.code), event.code !== 'KeyM'), cycle: () => false }).sump;
    const press = (code: string) => sump.find((b) => b.codes.includes(code))!.down({ code, preventDefault: noop } as unknown as KeyboardEvent);
    expect([press('Comma'), press('Period'), press('KeyM')]).toEqual([true, true, false]);
    expect(taken).toEqual(['Comma', 'Period', 'KeyM']);
  });

  it('gives the gearbox designer «Усі коробки» on T and no neighbours on ← →, with the table\'s keys of its own', async () => {
    const entry = SECTIONS.find((s) => s.id === 'gearboxes')!;
    const route = parseRoute('#/gearboxes/designer?ret=car');
    expect(entry.kind(route)).toBe('designer');
    const labels = navLabels(await entry.catalogue(), entry.kind(route) === 'catalogue', { title: 'Конструктор коробки', actions: [{ key: 'put-in-car', label: 'Поставити в авто', run: () => undefined }] });
    expect(labels).toEqual({ step: null, table: 'Усі коробки', mode: null, demos: null });
    // The designer's dash is the shared widgets', its keys the table's: S starts, M mutes, Space and ↑ are the gas.
    const keys = siteKeys();
    const table = new Map(keys.of('gearboxes').flatMap((b) => b.codes.map((code) => [code, b.label] as const)));
    expect([...table.keys()]).toEqual(expect.arrayContaining(['KeyS', 'KeyM', 'Space', 'ArrowUp']));
    expect(table.get('KeyM')).toBe('Вимкнути звук');
    // Its dog box shows Q ▼ / E ▲ on the lever, so the help lists E and Q under «Конструктор коробки», with the same words as
    // the sequential page's, over the table's keys.
    const shifted: number[] = [];
    for (const b of designerDogKeys((direction) => shifted.push(direction))) b.down({ code: b.codes[0] } as unknown as KeyboardEvent);
    expect(shifted).toEqual([1, -1]);
    const help = keyHelp([...GEARBOX_KEY_CONTEXTS.designerDog, SHELL_KEYS], (context) => keys.of(context));
    expect(help[0]).toMatchObject({ title: 'Конструктор коробки', rows: [{ caps: ['E'], label: 'Передача вгору' }, { caps: ['Q'], label: 'Передача вниз' }] });
    expect(help[1]!.rows.map((r) => r.label)).toContain('Запустити двигун');
  });

  it('leaves the car overview only Esc, back from a system in focus; the cars, the table and the modes are the shell’s', () => {
    const keys = siteKeys();
    expect(keys.of(OVERVIEW_KEY_CONTEXT).map((b) => b.codes)).toEqual([['Escape']]);
    let focused = true;
    const [esc] = overviewKeys(() => {
      const was = focused;
      focused = false;
      return was;
    });
    const event = {} as KeyboardEvent;
    // Esc leaves the focus first, then goes on to the shell (the part's card, the table).
    expect(esc!.down!(event)).toBe(true);
    expect(esc!.down!(event)).toBe(false);
    const help = keyHelp([OVERVIEW_KEY_CONTEXT, SHELL_KEYS], (context) => keys.of(context));
    const caps = help.flatMap((g) => g.rows.flatMap((row) => row.caps));
    for (const cap of ['←', '→', 'T', '[', ']']) expect(caps, cap).toContain(cap);
    expect(help.find((g) => g.context === OVERVIEW_KEY_CONTEXT)!.rows.flatMap((row) => row.caps)).toEqual(['Esc']);
  });

  it('binds ← → T [ ] D only in the shell, from the registry', () => {
    // The automatic's lever has D for Drive, as the plan's table of keys has it.
    const ALLOWED = ['src/ui/gearboxes/keys.ts KeyD'];
    const SHELL_ONLY = ['ArrowLeft', 'ArrowRight', 'KeyT', 'BracketLeft', 'BracketRight', 'KeyD'];
    const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : name.endsWith('.ts') ? [join(dir, name)] : []));
    const found: string[] = [];
    for (const file of files('src')) {
      if (file === join('src', 'shell', 'nav.ts')) continue;
      for (const m of readFileSync(file, 'utf8').matchAll(/codes:\s*\[([^\]]*)\]/g)) {
        for (const code of SHELL_ONLY) if (m[1]!.includes(`'${code}'`)) found.push(`${file} ${code}`);
      }
    }
    expect(found.filter((f) => !ALLOWED.includes(f))).toEqual([]);
    const keys = siteKeys();
    for (const code of SHELL_ONLY) expect(keys.of(SHELL_KEYS).some((b) => b.codes.includes(code)), code).toBe(true);
  });

  it('names Space after what it does in the suspension scene shown, and leaves it out where the scene has no event', () => {
    const space = suspensionKeys({ event: () => true }).find((b) => b.codes.includes('Space'))!;
    // The page opens on the obstacle, the first scene of a corner page.
    expect(space.label).toBe('Наїхати на перешкоду');
    expect(sceneEventLabel('roll')).toBe('Різко повернути');
    // The rigs wait for the visitor's slider: Space does nothing there, so the help does not offer it.
    for (const scene of ['travel', 'shaker', 'springs', 'axle', 'steering'] as const) expect(sceneEventLabel(scene), scene).toBeNull();
    const named = SCENES.filter((s) => sceneEventLabel(s) !== null);
    expect(new Set(named.map((s) => sceneEventLabel(s))).size, 'each event its own name but the restarts').toBe(named.length - 1);
  });

  it('leaves ← → T [ ] D to the shell on the engine pages, which keep their own Space, ↑, S, M and 4–7', () => {
    const keys = siteKeys();
    const codes = keys.of('engines').flatMap((b) => b.codes);
    for (const code of ['ArrowLeft', 'ArrowRight', 'KeyT', 'BracketLeft', 'BracketRight', 'KeyD']) expect(codes, code).not.toContain(code);
    expect(codes).toEqual(expect.arrayContaining(['Space', 'ArrowUp', 'KeyS', 'KeyM', 'Digit4', 'Digit5', 'Digit6', 'Digit7']));
  });

  it('leaves ← → T [ ] D to the shell on the lift and the drive, whose gears are the gear selector\'s keys', () => {
    const keys = siteKeys();
    const selector = gearSelectorKeys({ variant: 'manual', gears: 8, current: 'N' }, { select: noop });
    for (const context of [LIFT_KEY_CONTEXT, DRIVE_KEY_CONTEXT]) {
      const bound = keys.of(context);
      const codes = bound.flatMap((b) => b.codes);
      for (const code of ['ArrowLeft', 'ArrowRight', 'KeyT', 'BracketLeft', 'BracketRight', 'KeyD']) expect(codes, `${context} ${code}`).not.toContain(code);
      // The digits, R and N under the selector's names; Space and ↑ the gas, S the start, M the sound, B and C the pedals.
      for (const key of selector) expect(bound.find((b) => b.codes.join() === key.codes.join())?.label, `${context} ${key.codes[0]}`).toBe(key.label);
      expect(codes).toEqual(expect.arrayContaining(['Space', 'ArrowUp', 'KeyS', 'KeyM', 'KeyB', 'KeyC']));
    }
    // L, the run 0–100–0, is the drive's alone.
    expect(keys.of(DRIVE_KEY_CONTEXT).flatMap((b) => b.codes)).toContain('KeyL');
    expect(keys.of(LIFT_KEY_CONTEXT).flatMap((b) => b.codes)).not.toContain('KeyL');
  });

  it('lists − and + for the levels of the centre lock on the lift and in the drive of a car that has them, and only there', () => {
    const keys = siteKeys();
    const help = (contexts: readonly string[]) => keyHelp([...contexts, OVERVIEW_KEY_CONTEXT, SHELL_KEYS], (context) => keys.of(context));
    for (const mode of [LIFT_KEY_CONTEXT, DRIVE_KEY_CONTEXT]) {
      const group = help([mode, CENTRE_KEY_CONTEXT]).find((g) => g.context === CENTRE_KEY_CONTEXT)!;
      expect(group).toEqual({ context: CENTRE_KEY_CONTEXT, title: 'Міжосьовий диференціал', rows: [{ caps: ['−', '+'], label: 'Блокування міжосьового диференціала: слабше або сильніше' }] });
      expect(help([mode]).flatMap((g) => g.rows.flatMap((row) => row.caps))).not.toContain('−');
    }
    // [ and ] keep walking the page's modes there, as on every page.
    expect(shellCaps(help([DRIVE_KEY_CONTEXT, CENTRE_KEY_CONTEXT]))).toEqual(expect.arrayContaining(['[', ']']));
    const steps: number[] = [];
    const [key] = centreKeys((by) => steps.push(by));
    for (const code of ['Equal', 'Minus']) key!.down({ code } as KeyboardEvent);
    expect(steps).toEqual([1, -1]);
  });

  it('plays the car\'s lap with the oil page\'s keys: Space, , and ., M', () => {
    const keys = siteKeys();
    const names = (context: string) => new Map(keys.of(context).flatMap((b) => b.codes.map((code) => [code, b.label] as const)));
    const lap = names(LAP_KEY_CONTEXT);
    const sump = names('engines/sump');
    for (const code of ['Space', 'Comma', 'Period', 'KeyM']) expect(lap.get(code), code).toBe(sump.get(code));
    for (const code of ['ArrowLeft', 'ArrowRight', 'KeyT', 'BracketLeft', 'BracketRight', 'KeyD']) expect(lap.has(code), code).toBe(false);
  });

  it('gives one key one name in every context that binds it', () => {
    // Space is the gas where there is an engine and the scene's event where there is none (the plan's table of keys);
    // Esc goes back from a car's system; , and . go back and on by the page's own step, seconds of a lap or a degree of
    // the crank.
    const ALLOWED = new Set(['Space', 'Escape', 'Comma', 'Period']);
    const keys = siteKeys();
    const names = new Map<string, Set<string>>();
    for (const { context, binding } of keys.bindings()) {
      if (binding.label === null) continue;
      for (const code of binding.codes) {
        // The digits are the views in the shell and the gears where there are gears (the views go by V there).
        if (/^Digit/.test(code) && (GEAR_KEY_CONTEXTS.includes(context) || context === LIFT_KEY_CONTEXT || context === DRIVE_KEY_CONTEXT)) continue;
        if (code === 'Digit1') continue;
        if (context === OWN_KEY_CONTEXTS.automaticDrive && code === 'KeyD') continue;
        names.set(code, (names.get(code) ?? new Set()).add(binding.label));
      }
    }
    const clashes = [...names].filter(([code, labels]) => labels.size > 1 && !ALLOWED.has(code)).map(([code, labels]) => `${code}: ${[...labels].join(' / ')}`);
    expect(clashes).toEqual([]);
  });

  it('gives one key and name one short hint over the stage, wherever it is bound', () => {
    const keys = siteKeys();
    const hints = new Map<string, Set<string>>();
    const add = (code: string, label: string, hint: string | undefined) => {
      const key = `${code} ${label}`;
      hints.set(key, (hints.get(key) ?? new Set()).add(hint ?? label.toLocaleLowerCase()));
    };
    for (const { binding } of keys.bindings()) if (binding.label) for (const code of binding.codes) add(code, binding.label, binding.hint);
    expect([...hints].filter(([, set]) => set.size > 1).map(([key, set]) => `${key}: ${[...set].join(' / ')}`)).toEqual([]);
  });

  it('heads every group of the help with a name from the menu, never a context’s id', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : name.endsWith('.ts') ? [join(dir, name)] : []));
    const contexts = new Set(contextsOf(siteKeys()));
    // The pages that bind their own context inside their section's code.
    for (const file of files('src')) for (const m of readFileSync(file, 'utf8').matchAll(/(?:KEY_CONTEXT|DRIVE_CONTEXT) = '([a-z/-]+)'/g)) contexts.add(m[1]!);
    for (const context of contexts) {
      const title = contextTitle(context);
      expect(title, context).not.toBe(context);
      expect(title, context).not.toMatch(/[a-z]+\/[a-z]+/);
      expect(title, context).not.toBe('Ця сторінка');
    }
  });

  it('builds the hint over the stage from the keys in use, and says nothing before a page puts any in use', () => {
    const keys = siteKeys();
    const hint = (stack: readonly string[]) => keyHintHtml(stack, (context) => keys.of(context));
    const engines = hint([...ENGINE_KEY_CONTEXTS.catalogue, SHELL_KEYS]);
    expect(engines).toContain('<kbd>Пробіл</kbd> газ, <kbd>S</kbd> запуск, <kbd>←</kbd> <kbd>→</kbd> інший двигун, <kbd>?</kbd> усі клавіші');
    // Read on an earlier visit, it is the line of keys alone.
    const brief = keyHintHtml([...ENGINE_KEY_CONTEXTS.catalogue, SHELL_KEYS], (context) => keys.of(context), false, true);
    expect(brief).not.toBe(engines);
    expect(engines.endsWith(brief)).toBe(true);
    expect(brief).not.toContain('<br');
    // On the oil page the lap holds S back: the hint offers no start there.
    expect(hint([...ENGINE_KEY_CONTEXTS.sump, SHELL_KEYS])).not.toContain('<kbd>S</kbd>');
    expect(engines).toContain('<kbd>?</kbd> усі клавіші');
    // A suspension page has no start: its hint does not offer one.
    expect(hint([...SUSPENSION_KEY_CONTEXTS, SHELL_KEYS])).not.toContain('<kbd>S</kbd>');
    expect(keyHintHtml(null)).toBe('');
    // A touch screen has no keys and no pointer to hover with.
    const touch = keyHintHtml([...ENGINE_KEY_CONTEXTS.catalogue, SHELL_KEYS], (context) => keys.of(context), true);
    expect(touch).toContain('Торкнись');
    expect(touch).not.toMatch(/<kbd>|клацни/);
  });

  it('shifts the automatic in the car on E and Q, as the sequential, and never on + or −', () => {
    const keys = siteKeys();
    const drive = keys.of(OWN_KEY_CONTEXTS.automaticDrive);
    const codes = drive.flatMap((b) => b.codes);
    expect(codes).toEqual(expect.arrayContaining(['KeyP', 'KeyR', 'KeyN', 'KeyD', 'KeyE', 'KeyQ', 'KeyB']));
    // No key anywhere shifts on + or −: they are the centre lock's levels alone.
    for (const { context, binding } of keys.bindings()) if (context !== CENTRE_KEY_CONTEXT) for (const code of ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract']) expect(binding.codes, code).not.toContain(code);
    const label = (context: string, code: string) => keys.of(context).find((b) => b.codes.includes(code))?.label;
    for (const code of ['KeyE', 'KeyQ', 'KeyN']) expect(label(OWN_KEY_CONTEXTS.automaticDrive, code), code).toBe(label(OWN_KEY_CONTEXTS.sequential, code));
    const taps: number[] = [];
    const lever = automaticDriveKeys({ select: noop, tap: (d) => taps.push(d), brake: noop });
    for (const code of ['KeyE', 'KeyQ']) lever.find((b) => b.codes.includes(code))!.down({ code, preventDefault: noop } as unknown as KeyboardEvent);
    expect(taps).toEqual([1, -1]);
    // The help names the automatic's lever under its page.
    const help = keyHelp([OWN_KEY_CONTEXTS.automaticDrive, OWN_KEY_CONTEXTS.automatic, SHELL_KEYS], (context) => keys.of(context));
    expect(help[0]!.title).toBe('Гідромеханічний автомат в авто');
    expect(help[0]!.rows.map((row) => row.caps.join(' '))).toEqual(expect.arrayContaining(['E', 'Q', 'P', 'D']));
  });

  it('gives the dual-clutch page the gas on Space and ↑, the start on S and the sound on M', () => {
    const keys = siteKeys();
    const dct = new Map(keys.of(OWN_KEY_CONTEXTS.dct).flatMap((b) => b.codes.map((code) => [code, b.label] as const)));
    expect(dct.get('Space')).toBe('Газ');
    expect(dct.get('ArrowUp')).toBe('Газ');
    expect(dct.get('KeyS')).toBe('Запустити двигун');
    expect(dct.get('KeyM')).toBe('Вимкнути звук');
    const help = keyHelp([OWN_KEY_CONTEXTS.dct, SHELL_KEYS], (context) => keys.of(context));
    expect(help[0]).toMatchObject({ title: 'Коробка з двома зчепленнями' });
    const gas: boolean[] = [];
    const space = playbackKeys({ gas: (on) => gas.push(on), ignition: noop, mute: noop }).find((b) => b.codes.includes('Space'))!;
    space.down({ code: 'Space', repeat: false, preventDefault: noop } as unknown as KeyboardEvent);
    space.up!({ code: 'Space', preventDefault: noop } as unknown as KeyboardEvent);
    expect(gas).toEqual([true, false]);
  });
});

