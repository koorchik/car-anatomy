// Engines of real cars that the catalogue has no page for, built in the engine designer instead (the drivetrains plan,
// stage V4b). A car record names one by `design:<code>`, the id an own engine has everywhere
// (src/gearbox-designer/engine-source.ts), so its curve is the designer's model fitted to the published figures and
// never the factory's own; every page that shows it says so. The list is light: a code, the design it stands for in
// readable form (tests/design-engines.test.ts keeps the two the same) and the facts of the published engine.
//
// No DOM. The figures' owner is the fact list, as EngineFacts is for a catalogue engine: engineFacts() answers from it.

import type { EngineFacts } from '../designer/catalogue.ts';
import type { DesignPatch } from '../designer/design.ts';
import { locale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { fromBase64Url, toBase64Url } from '../shared/base64url.ts';
import { allSources, statedOf } from '../shared/stated.ts';
import { STATED } from './stated/design-engines.ts';
import type { DesignEngineId } from './ids.ts';
import { CrankNm, CrankRpm, MetricHp } from '../shared/units.ts';

/** How an engine id names a design; engine-source.ts reads the same prefix. */
export const DESIGN_ENGINE_PREFIX = 'design:';

export interface DesignEngine {
  /** `design:<code>`: what CarRecord.engine holds. */
  id: DesignEngineId;
  /** The same design, readable: only what differs from the designer's default; the crank follows the firing order. */
  design: DesignPatch;
  firing: number[];
  /** Output trim of its sound (src/designer/loudness.ts, measureTrim at the catalogue's level), measured once: a page must not wait for it. */
  trim: number;
  /** What was published about the real engine; the model lands beside it. */
  facts: EngineFacts;
}

const MEMZ_969A_CODE =
  'eyJuYW1lIjoi0JzQtdCc0JctOTY50JAiLCJsYXlvdXQiOiJ2ZWUiLCJudW1iZXJpbmciOiJzZXF1ZW50aWFsIiwiYm9yZSI6NzYsInN0cm9rZSI6NjYsInJvZExlbmd0aCI6MTI4LCJjb21wcmVzc2lvbiI6Ny4yLCJjcmFua1ByZXNldCI6ImN1c3RvbSIsImJhbGFuY2VTaGFmdHMiOjEsInZhbHZldHJhaW4iOiJvaHYiLCJ2YWx2ZXNQZXJDeWwiOjIsImV4aGF1c3RWYWx2ZSI6MzIsImxpZnQiOjgsImludGFrZUR1cmF0aW9uIjoyNjAsImV4aGF1c3REdXJhdGlvbiI6MjYwLCJsb2JlU2VwYXJhdGlvbiI6MTEwLCJzcHJpbmdGb3JjZSI6NDAwLCJydW5uZXJMZW5ndGgiOjQwMCwicnVubmVyRGlhIjoxNiwiZnVlbCI6ImFpOTIiLCJsYW1iZGEiOjAuNzYsImlnbml0aW9uT2Zmc2V0IjotMTEsImZ1ZWxTeXN0ZW0iOiJjYXJidXJldHRvciIsImNvb2xpbmciOiJmYW4iLCJpZ25pdGlvbiI6ImRpc3RyaWJ1dG9yIiwiaGVhZGVyTGVuZ3RoIjo1MDAsImhlYWRlckRpYSI6MjksInBpcGVEaWEiOjI4LCJwaXBlTGVuZ3RoIjoyMjAwLCJjYXRhbHlzdCI6ZmFsc2UsIm11ZmZsZXJPcGVuIjowLjIsInJhc3AiOjAuMiwicG9wcyI6MCwicnBtTGltaXQiOjQ4MDAsInN3aXRjaFJwbSI6NDUwMCwidGhyb3dzIjpbWzMxNSwwXSxbMTM1LDFdLFsyMjUsMF0sWzQ1LDFdXX0';

/**
 * MeMZ-969A of the LuAZ-969M: an air-cooled 90° V4 of 76 × 66 mm with a carburettor and two valves a cylinder.
 * The plant's figures: 40 hp nominal at 4200-4400 rpm (repair manual, 1983), 42 hp gross at 4200 and 74.5 N·m gross at
 * 2700-2900 rpm (owner's manual, 1989), compression 7.2, firing order 1-3-4-2, cylinders 1 and 2 in one bank and 3 and
 * 4 in the other (fig. 8 of the owner's manual). Its breathing is the repair manual's too: heads of 34 and 32 mm, the
 * intake open from 20° before top centre to 60° after bottom centre and the exhaust from 60° before to 20° after,
 * measured at a valve clearance of 0.45 mm.
 * The centrifugal regulator's printed table (repair manual, retyped copy, pp. 207-210) puts the full-throttle spark
 * near 25° at 2700 and 34° at 4200 rpm, some 11° later than the cylinder model's best (src/combustion), and the manual
 * describes one balance shaft: through the hollow camshaft, geared 1:1 against the crank, a weight at each end
 * (pp. 31-32). The runners, the exhaust pipe and the mixture are fitted: with them the model gives 41.7 hp at 4200 rpm
 * and 75.5 N·m at 2700 rpm. The rod, the flywheel, the lift at the valve (the cam gives 6.1 mm, the rocker's ratio is
 * not printed) and the rev limit are estimates.
 */
const LUAZ_STATED = statedOf(STATED, 'luaz-969m');

export const MEMZ_969A: DesignEngine = {
  id: `${DESIGN_ENGINE_PREFIX}${MEMZ_969A_CODE}`,
  design: {
    name: t('МеМЗ-969А'),
    layout: 'vee',
    cylinders: 4,
    veeAngle: 90,
    numbering: 'sequential',
    crankPreset: 'custom',
    balanceShafts: 1,
    bore: 76,
    stroke: 66,
    rodLength: 128,
    compression: 7.2,
    blockMaterial: 'aluminium',
    flywheelKg: 9,
    valvetrain: 'ohv',
    valvesPerCyl: 2,
    intakeValve: 34,
    exhaustValve: 32,
    lift: 8,
    intakeDuration: 260,
    exhaustDuration: 260,
    lobeSeparation: 110,
    springForce: 400,
    rpmLimit: 4800,
    runnerLength: 400,
    runnerDia: 16,
    fuel: 'ai92',
    lambda: 0.76,
    ignitionOffset: -11,
    headerLength: 500,
    headerDia: 29,
    pipeDia: 28,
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
  trim: 0.402,
  facts: {
    name: t('МеМЗ-969А'),
    cars: [t('ЛуАЗ-969М')],
    years: '1979–1992',
    engineCode: t('МеМЗ-969А'),
    note: '',
    powerHp: MetricHp(40),
    powerRpm: CrankRpm(4200),
    torqueNm: CrankNm(74.5),
    torqueRpm: CrankRpm(2800),
    voiceEvidence: 'default',
    unverified: LUAZ_STATED.unverified,
    sources: allSources(LUAZ_STATED),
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
