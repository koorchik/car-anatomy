// What the scene of two cars writes: their short names, the captions of the marks, the rows of the left panel and the way
// of the torque told a step at a time. Pure, so the tests read the same words the page shows.

import { drivelineById } from '../../../data/drivelines.ts';
import { DRIVELINE_PAIRS, type DrivelinePair } from '../../../data/driveline-pairs.ts';
import type { PairReadings } from '../../../drive-layout/pair-rig.ts';
import type { AxleName, Driveline } from '../../../drivetrain/driveline-record.ts';
import { t } from '../../../i18n/t.ts';
import type { PairFigures, PairLabelKind } from '../../../scene/driveline/pair-model.ts';
import type { TorqueStep, TorqueStepKind } from '../../../scene/driveline/torque-path.ts';
import { formatRoute } from '../../../shell/routes.ts';
import type { WalkLink } from '../../../shell/title-block.ts';
import { num, pct, weightPct } from '../words.ts';

export const pairHref = (a: string, b: string): string => formatRoute({ section: 'drivetrains', page: 'pair', path: [a, b], query: {} });

/** A car's name without the body's code and the badge of its drive: two of them stand on one line. */
export const shortName = (name: string): string => name.replace(/ \([^)]*\)$/, '').replace(/ (quattro|Long Range AWD)$/, '');

/** The ready pairs on either side of the one shown, round the table; from any other pair, its two ends. */
export function pairWalk(shown: DrivelinePair | undefined): { prev: WalkLink; next: WalkLink } {
  const n = DRIVELINE_PAIRS.length;
  const at = shown ? DRIVELINE_PAIRS.indexOf(shown) : -1;
  const link = (i: number): WalkLink => {
    const pair = DRIVELINE_PAIRS[(i + n) % n]!;
    return { href: pairHref(pair.a, pair.b), title: pair.label() };
  };
  return at < 0 ? { prev: link(n - 1), next: link(0) } : { prev: link(at - 1), next: link(at + 1) };
}

const cm = (m: number): string => num(100 * m);

export function labelText(kind: Exclude<PairLabelKind, 'name'>, f: PairFigures): string {
  switch (kind) {
    case 'engine':
      return f.engineAheadM! >= 0 ? t('двигун: {n} см', { n: cm(f.engineAheadM!) }) : t('двигун: {n} см позаду', { n: cm(-f.engineAheadM!) });
    case 'halfshaft-left':
      return t('{n} см', { n: cm(f.halfshafts.left) });
    case 'halfshaft-right':
      return t('{n} см', { n: cm(f.halfshafts.right) });
    case 'load-front':
      return t('{n} % ваги', { n: weightPct(f.frontShare) });
    case 'load-rear':
      return t('{n} % ваги', { n: weightPct(1 - f.frontShare) });
  }
}

/** Slower than this a shaft of the car stands, rpm. */
const STANDS_RPM = 5;

export interface PairRow {
  readonly front: string;
  readonly prop: string;
  readonly losses: string;
  readonly speed: string;
}

/** A car's column of the left panel. */
export function pairRow(r: PairReadings, d: Driveline): PairRow {
  return {
    front: Number.isNaN(r.frontShare) ? '—' : t('{n} %', { n: pct(r.frontShare) }),
    prop: r.propRpm === null ? t('немає') : r.propRpm < STANDS_RPM ? t('стоїть') : propCarries(r, d) ? t('{n} об/хв, тягне', { n: num(r.propRpm) }) : t('{n} об/хв, без тяги', { n: num(r.propRpm) }),
    losses: Number.isNaN(r.lossShare) ? '—' : t('{n} % · {kw} кВт', { n: num(100 * r.lossShare, 1), kw: num(r.lossW / 1000, 1) }),
    speed: t('{v} км/год', { v: num(3.6 * r.v, 1) }),
  };
}

/** The shaft along the car turns either way: it carries only while its axle pulls. */
function propCarries(r: PairReadings, d: Driveline): boolean {
  if (d.driven !== 'both') return true;
  const far = r.propFar === 'front' ? r.frontShare : 1 - r.frontShare;
  return far > 0.02;
}

// ---- The way of the torque ----

const toAxle = (axle: AxleName | null, front: () => string, rear: () => string, plain: () => string): string => (axle === 'front' ? front() : axle === 'rear' ? rear() : plain());

/** What a step is called in the middle of a line. */
export function stepName(kind: TorqueStepKind, axle: AxleName | null): string {
  switch (kind) {
    case 'motor':
      return toAxle(axle, () => t('передній мотор'), () => t('задній мотор'), () => t('мотор'));
    case 'reduction':
      return t('редуктор');
    case 'clutch':
      return t('зчеплення');
    case 'gearbox':
      return t('коробка');
    case 'range':
      return t('роздавальна коробка');
    case 'centre':
      return t('міжосьовий диференціал');
    case 'dog':
      return t('кулачкова муфта водія');
    case 'coupling':
      return t('муфта');
    case 'through':
      return t('суцільний вал до обох осей');
    case 'transfer':
      return t('конічна пара до кардана');
    case 'shaft':
      return toAxle(axle, () => t('вал до передньої осі'), () => t('кардан до задньої осі'), () => t('вал'));
    case 'final':
      return toAxle(axle, () => t('передня головна пара'), () => t('задня головна пара'), () => t('головна пара'));
    case 'differential':
      return toAxle(axle, () => t('передній диференціал'), () => t('задній диференціал'), () => t('диференціал'));
    case 'side-clutches':
      return t('муфти задніх коліс');
    case 'decoupler':
      return t('кулачкова муфта піввісі');
    case 'halfshaft':
      return toAxle(axle, () => t('передні піввісі'), () => t('задні піввісі'), () => t('піввісі'));
    case 'hub':
      return t('колісні редуктори');
    case 'freewheel':
      return t('муфти в маточинах');
    case 'wheel':
      return toAxle(axle, () => t('передні колеса'), () => t('задні колеса'), () => t('колеса'));
  }
}

/** Where a car's torque is at a stage; empty once it is at all its wheels. */
export const stageName = (steps: readonly TorqueStep[]): string => [...new Set(steps.map((s) => stepName(s.kind, s.axle)))].join(', ');

/** The line of a step of the walk for both cars. */
export function stageLine(a: { name: string; steps: readonly TorqueStep[] }, b: { name: string; steps: readonly TorqueStep[] }): string {
  const [inA, inB] = [stageName(a.steps), stageName(b.steps)];
  if (inA === inB) return t('В обох: {steps}', { steps: inA });
  const arrived = t('уже на колесах');
  return `${a.name}: ${inA || arrived}. ${b.name}: ${inB || arrived}`;
}

/** The line under the finished picture: what the two colours of the way tell about each car. */
export const wayLine = (names: readonly [string, string], ids: readonly [string, string]): string => names.map((name, i) => `${name}: ${wayOf(drivelineById(ids[i]!)!)}`).join('. ');

function wayOf(d: Driveline): string {
  if (d.driven === 'front') return t('тягне лише передня вісь');
  if (d.driven === 'rear') return t('тягне лише задня вісь');
  const { link } = d;
  if (link?.kind === 'coupling' || link?.kind === 'dog') return link.primary === 'front' ? t('завжди тягне передня вісь') : t('завжди тягне задня вісь');
  return t('завжди тягнуть обидві осі');
}
