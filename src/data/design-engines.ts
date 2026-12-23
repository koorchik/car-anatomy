// Engines of real cars that the catalogue has no page for, built in the engine designer instead (the drivetrains plan,
// stage V4b). A car record names one by `design:<code>`, the id an own engine has everywhere
// (src/gearbox-designer/engine-source.ts), so its curve is the designer's model fitted to the published figures and
// never the factory's own; every page that shows it says so. The list is light: a code, the design it stands for in
// readable form (tests/design-engines.test.ts keeps the two the same) and the facts of the published engine.
//
// No DOM. The figures' owner is the fact list, as EngineFacts is for a catalogue engine: engineFacts() answers from it.

import type { EngineFacts } from '../designer/catalogue.ts';
import type { Design } from '../designer/design.ts';
import { locale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { fromBase64Url, toBase64Url } from '../shared/base64url.ts';

/** How an engine id names a design; engine-source.ts reads the same prefix. */
export const DESIGN_ENGINE_PREFIX = 'design:';

export interface DesignEngine {
  /** `design:<code>`: what CarRecord.engine holds. */
  id: string;
  /** The same design, readable: only what differs from the designer's default; the crank follows the firing order. */
  design: Partial<Design>;
  firing: number[];
  /** Output trim of its sound (src/designer/loudness.ts, measureTrim at the catalogue's level), measured once: a page must not wait for it. */
  trim: number;
  /** What was published about the real engine; the model lands beside it. */
  facts: EngineFacts;
}

const MEMZ_969A_CODE =
  'eyJuYW1lIjoi0JzQtdCc0JctOTY50JAiLCJsYXlvdXQiOiJ2ZWUiLCJudW1iZXJpbmciOiJzZXF1ZW50aWFsIiwiYm9yZSI6NzYsInN0cm9rZSI6NjYsInJvZExlbmd0aCI6MTI4LCJjb21wcmVzc2lvbiI6Ny4yLCJjcmFua1ByZXNldCI6ImN1c3RvbSIsInZhbHZldHJhaW4iOiJvaHYiLCJ2YWx2ZXNQZXJDeWwiOjIsImludGFrZVZhbHZlIjozMSwiZXhoYXVzdFZhbHZlIjoyOCwibGlmdCI6OCwiaW50YWtlRHVyYXRpb24iOjI0MCwiZXhoYXVzdER1cmF0aW9uIjoyMjAsImxvYmVTZXBhcmF0aW9uIjoxMDYsInNwcmluZ0ZvcmNlIjo0MDAsInJ1bm5lckxlbmd0aCI6NDAwLCJydW5uZXJEaWEiOjE2LCJmdWVsIjoiYWk5MiIsImxhbWJkYSI6MC43OCwiaWduaXRpb25PZmZzZXQiOi0xMCwiZnVlbFN5c3RlbSI6ImNhcmJ1cmV0dG9yIiwiY29vbGluZyI6ImZhbiIsImlnbml0aW9uIjoiZGlzdHJpYnV0b3IiLCJoZWFkZXJMZW5ndGgiOjUwMCwiaGVhZGVyRGlhIjoyOSwicGlwZURpYSI6MzQsInBpcGVMZW5ndGgiOjIyMDAsImNhdGFseXN0IjpmYWxzZSwibXVmZmxlck9wZW4iOjAuMiwicmFzcCI6MC4yLCJwb3BzIjowLCJycG1MaW1pdCI6NDgwMCwic3dpdGNoUnBtIjo0NTAwLCJ0aHJvd3MiOltbMzE1LDBdLFsxMzUsMV0sWzIyNSwwXSxbNDUsMV1dfQ';

/**
 * MeMZ-969A of the LuAZ-969M: an air-cooled 90° V4 of 76 × 66 mm with a carburettor and two valves a cylinder.
 * Published: 40 hp at 4100-4300 rpm, 7.6 kgf·m (74.5 N·m) at 2700-2900 rpm, compression 7.2, firing order 1-3-4-2.
 * Nothing about its breathing was published, so the valves, cams, runners, mixture and spark below are fitted to those
 * two points: the model gives 42 hp at 4290 rpm and 80 N·m at 2650 rpm. The bore and stroke (1198 cm³) are the
 * maker's; the rod, the flywheel and the rev limit are estimates. Which cylinder
 * wears which number is a guess too: 1 and 2 stand in one bank here, and even firing then asks for four pins in two planes.
 */
export const MEMZ_969A: DesignEngine = {
  id: `${DESIGN_ENGINE_PREFIX}${MEMZ_969A_CODE}`,
  design: {
    name: t('МеМЗ-969А'),
    layout: 'vee',
    cylinders: 4,
    veeAngle: 90,
    numbering: 'sequential',
    crankPreset: 'custom',
    bore: 76,
    stroke: 66,
    rodLength: 128,
    compression: 7.2,
    blockMaterial: 'aluminium',
    flywheelKg: 9,
    valvetrain: 'ohv',
    valvesPerCyl: 2,
    intakeValve: 31,
    exhaustValve: 28,
    lift: 8,
    intakeDuration: 240,
    exhaustDuration: 220,
    lobeSeparation: 106,
    springForce: 400,
    rpmLimit: 4800,
    runnerLength: 400,
    runnerDia: 16,
    fuel: 'ai92',
    lambda: 0.78,
    ignitionOffset: -10,
    headerLength: 500,
    headerDia: 29,
    pipeDia: 34,
    pipeLength: 2200,
    catalyst: false,
    muffler: 'road',
    mufflerOpen: 0.2,
    rasp: 0.2,
    pops: 0,
    fuelSystem: 'carburettor',
    cooling: 'fan',
    ignition: 'distributor',
  },
  firing: [1, 3, 4, 2],
  trim: 0.413,
  facts: {
    name: t('МеМЗ-969А'),
    cars: [t('ЛуАЗ-969М')],
    years: '1979–1992',
    engineCode: t('МеМЗ-969А'),
    note: '',
    powerHp: 40,
    powerRpm: 4200,
    torqueNm: 74.5,
    torqueRpm: 2800,
    voiceEvidence: 'default',
    unverified: ['rodLength', 'intakeValve', 'exhaustValve', 'intakeDuration', 'exhaustDuration', 'runnerLength', 'runnerDia', 'rpmLimit', 'flywheelKg'],
    sources: ['https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969%D0%9C'],
  },
};

export const DESIGN_ENGINES: readonly DesignEngine[] = [MEMZ_969A];

export const designEngineById = (id: string): DesignEngine | undefined => DESIGN_ENGINES.find((e) => e.id === id);

/**
 * A design's code under the engine's name in the page's language: a link of the designer carries the name, and the id
 * holds the Ukrainian one.
 */
const codeInLocale = (id: string): string => {
  const code = id.slice(DESIGN_ENGINE_PREFIX.length);
  const own = designEngineById(id);
  if (!own || locale === 'uk') return code;
  return toBase64Url(JSON.stringify({ ...(JSON.parse(fromBase64Url(code)) as object), name: own.facts.name }));
};

/** The hash route of an engine: its catalogue page, or the engine designer opened on the design. */
export const engineHref = (id: string): string => (id.startsWith(DESIGN_ENGINE_PREFIX) ? `#/designer/${codeInLocale(id)}` : `#/engines/${id}`);
