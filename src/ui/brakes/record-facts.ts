// A car's brakes as the article tells them: the rows of its figures, each said to be an estimate where the record has no
// source for it, and the list of those estimates in words. Everything comes from the record (src/data/brakes/<page>.ts),
// so a figure stands in one place, and a record that finds a source for a field drops the word here by itself.

import type { BrakeSpec, Calliper, DiscBrake, WheelBrake } from '../../brakes/spec.ts';
import { isUnverified, type BrakeOption, type BrakeRecord, type MeasuredStop } from '../../brakes/record.ts';
import { plural, t } from '../../i18n/t.ts';
import { KMH_PER_MPH } from '../../shared/units.ts';
import { esc, num } from './words.ts';

export type FactRow = readonly [name: string, value: string];
type Kept = Pick<BrakeOption, 'spec' | 'unverified'>;

const mm = (metres: number): string => {
  const v = metres * 1000;
  return num(v, Math.abs(v - Math.round(v)) < 1e-6 ? 0 : 1);
};

const open = (of: Kept, fields: readonly string[]): boolean => fields.some((f) => isUnverified(of, f));

/** A size, called an estimate when any of the fields it is made of has no source. */
const sure = (of: Kept, value: string, ...fields: string[]): string => (open(of, fields) ? t('{value} (оцінка)', { value }) : value);

/** What a car has rather than how much: without a source that is not an estimate but a thing we did not check. */
const known = (of: Kept, value: string, ...fields: string[]): string => (open(of, fields) ? t('{value} (не звірено)', { value }) : value);

const pistons = (count: number): string => plural(count, { one: t('{n} поршень'), few: t('{n} поршні'), many: t('{n} поршнів') }).replace('{n}', num(count));

/** A six-piston fixed calliper has three on a side. */
const pistonCount = ({ kind, pistonsM }: Calliper): number => (kind === 'fixed' ? 2 : 1) * pistonsM.length;

function calliper(of: Kept, at: 'front' | 'rear', c: Calliper): string {
  const kind = c.kind === 'fixed' ? t('нерухома') : t('плаваюча');
  const bores = `${at}.calliper.pistonsM`;
  const text = `${kind}, ${pistons(pistonCount(c))}`;
  // A bore nobody published is a number for the model, not for the article.
  if (isUnverified(of, bores)) return known(of, text, `${at}.calliper.kind`);
  const d = [...new Set(c.pistonsM.map(mm))].join(', ');
  return `${text} ${pistonCount(c) === 1 ? t('{d} мм', { d }) : t('по {d} мм', { d })}`;
}

const discSize = (d: DiscBrake): string => t('{d} × {w} мм', { d: mm(d.outerM), w: mm(d.thicknessM) });

function discs(of: Kept, at: 'front' | 'rear', d: DiscBrake): string {
  const vented = d.vanes > 0 ? t('вентильовані') : t('суцільні');
  return `${sure(of, discSize(d), `${at}.outerM`, `${at}.thicknessM`)}, ${vented}`;
}

function axleRows(of: Kept, at: 'front' | 'rear', brake: WheelBrake): FactRow[] {
  const front = at === 'front';
  if (brake.kind === 'disc') return [[front ? t('Передні диски') : t('Задні диски'), discs(of, at, brake)], [front ? t('Передня скоба') : t('Задня скоба'), calliper(of, at, brake.calliper)]];
  const shoes = { simplex: t('одна набіжна, друга збіжна'), duplex: t('обидві набіжні'), 'duo-servo': t('одна тисне на другу') }[brake.layout];
  return [
    [front ? t('Передні барабани') : t('Задні барабани'), sure(of, t('{d} × {w} мм', { d: mm(2 * brake.radiusM), w: mm(brake.widthM) }), `${at}.radiusM`, `${at}.widthM`)],
    [front ? t('Передні колодки') : t('Задні колодки'), known(of, shoes, `${at}.layout`)],
  ];
}

function boosterWord({ booster }: Kept['spec']): string {
  switch (booster.kind) {
    case 'none': return t('немає');
    case 'vacuum': return t('вакуумний');
    case 'line-vacuum': return booster.circuit === 0 ? t('гідровакуумний, лише в передньому контурі') : t('гідровакуумний, лише в задньому контурі');
    case 'electromechanical': return t('електромеханічний');
    case 'by-wire': return t('насос і акумулятор тиску');
  }
}

/** The rows about the brakes themselves. */
export function brakeRows(record: BrakeRecord): FactRow[] {
  const { spec } = record;
  const parking = { 'drum-in-disc': t('барабан усередині заднього диска'), 'cable-drum': t('трос на задні колодки'), calliper: t('мотор у задній скобі') }[spec.parking.kind];
  const systems = [spec.abs && 'ABS', spec.esp && 'ESP'].filter(Boolean).join(', ');
  return [
    ...axleRows(record, 'front', spec.front),
    ...axleRows(record, 'rear', spec.rear),
    ...record.options.map((option): FactRow => [optionName(option.id), optionSizes(option)]),
    [t('Контури'), known(record, spec.circuits === 'diagonal' ? t('по діагоналі') : t('передній і задній'), 'circuits')],
    [t('Підсилювач гальм'), known(record, boosterWord(spec), 'booster.kind')],
    [t('Стоянкове гальмо'), known(record, parking, 'parking.kind')],
    // Only what a car has is said: that an old one has none of them nobody writes down.
    ...(systems ? [[t('Електроніка'), known(record, systems, ...(spec.abs ? ['abs'] : []), ...(spec.esp ? ['esp'] : []))] as const] : []),
    ...record.measured.map(stopRow),
  ];
}

const optionName = (id: string): string => (id === 'iron' ? t('Чавунні диски, стандартні') : id);

function optionSizes({ spec }: BrakeOption): string {
  const [front, rear] = [spec.front, spec.rear];
  if (front.kind !== 'disc' || rear.kind !== 'disc') return '';
  return t('{front} спереду, {rear} ззаду', { front: discSize(front), rear: discSize(rear) });
}

function stopRow(stop: MeasuredStop): FactRow {
  // A round number of miles an hour is said in both.
  const mph = stop.fromKmh / KMH_PER_MPH;
  const speeds = Number.isInteger(stop.fromKmh) ? t('{from}–{to} км/год', { from: num(stop.fromKmh), to: num(stop.toKmh) }) : t('{from}–{to} км/год (від {mph} миль/год)', { from: num(stop.fromKmh), to: num(stop.toKmh), mph: num(mph) });
  const which = stop.stop && { cold: t('холодні гальма'), warm: t('теплі гальма'), mean: t('середнє з кількох') }[stop.stop];
  const metres = t('{n} м', { n: num(stop.metres, 1) });
  const shown = typeof stop.source === 'string' ? `<a href="${esc(stop.source)}" target="_blank" rel="noopener">${metres}</a>` : metres;
  const notes = [which, stop.newTyres && t('на нових сучасних шинах'), stop.tyres && esc(stop.tyres), stop.by && esc(stop.by), !stop.source && t('з уривка статті')].filter(Boolean).join(', ');
  return [t('Виміряно, {speeds}', { speeds }), notes ? `${shown} (${notes})` : shown];
}

/**
 * The estimates in words, by the last names of their paths. Null is not worth one: that an old car has no ABS, or a car
 * with an engine no regeneration, nobody writes down.
 */
const WORDS: Readonly<Record<string, (spec: BrakeSpec) => string | null>> = {
  outerM: () => t('діаметр дисків'),
  innerM: () => t('внутрішній край дисків'),
  thicknessM: () => t('товщина дисків'),
  cheekM: () => t('товщина стінок диска'),
  vanes: () => t('канали в диску'),
  face: () => t('чи є в дисках отвори'),
  hat: () => t('маточина диска'),
  material: () => t('матеріал дисків'),
  calliper: () => t('скоби й діаметри їхніх поршнів'),
  'calliper.pistonsM': () => t('діаметри поршнів'),
  padAreaM2: () => t('площа колодок'),
  effectiveRadiusM: () => t('радіус, на якому тиснуть колодки'),
  pad: () => t('матеріал колодок'),
  radiusM: () => t('радіус барабанів'),
  widthM: () => t('ширина накладок'),
  arcDeg: () => t('довжина накладок'),
  pivotM: () => t('місце опор колодок'),
  armM: () => t('місце опор колодок'),
  lining: () => t('матеріал накладок'),
  layout: () => t('які з колодок набіжні'),
  cylinderM: () => t('діаметри колісних циліндрів'),
  circuits: () => t('як розділено контури'),
  booster: () => t('підсилювач'),
  'booster.gain': () => t('наскільки допомагає підсилювач'),
  'booster.kneeN': () => t('наскільки допомагає підсилювач'),
  'booster.kneePa': () => t('наскільки допомагає підсилювач'),
  'booster.assistMaxN': () => t('наскільки допомагає підсилювач'),
  master: () => t('головний циліндр'),
  'master.strokeM': () => t('хід головного циліндра'),
  pedalRatio: () => t('важіль педалі'),
  rearLimiter: ({ rearLimiter }) => (rearLimiter?.by === 'pedal-spring' ? t('наскільки пружина біля педалі стримує задні гальма') : t('клапан у задньому контурі')),
  'parking.shoes': () => t('колодки стоянкового гальма'),
  'parking.pull': () => t('сила стоянкового гальма'),
  'parking.clampN': () => t('сила стоянкового гальма'),
  fluid: () => t('рідина'),
  // Fresh fluid is where a run starts, not something the car is said to have.
  'fluid.water': () => null,
  abs: (spec) => (spec.abs ? t('чи є ABS') : null),
  esp: (spec) => (spec.esp ? t('чи є ESP') : null),
  regen: (spec) => (spec.regen ? t('рекуперація') : null),
};

/** The key of WORDS an unverified path is told by: without its axle, then shorter and shorter. */
function wordKey(path: string): string | undefined {
  let key = path.replace(/^(front|rear)\./, '');
  while (!(key in WORDS)) {
    const dot = key.lastIndexOf('.');
    if (dot < 0) return undefined;
    key = key.slice(0, dot);
  }
  return key;
}

/**
 * What of the record has no source, in words, each once; a path without a word throws, so a new field finds one. A word
 * for a whole already tells its part: one axle's calliper and the other's pistons are one thing on the list.
 */
export function estimatesOf(record: Kept): string[] {
  const keys = record.unverified.map((path) => {
    const key = wordKey(path);
    if (key === undefined) throw new Error(`No word for the unverified field ${path}`);
    return key;
  });
  const words = keys.filter((key) => !keys.some((whole) => key.startsWith(`${whole}.`))).map((key) => WORDS[key]!(record.spec));
  return [...new Set(words.filter((w): w is string => w !== null))];
}

/** What the way from the foot to the road is made of, by the words' own keys. */
const PRESSED: ReadonlySet<string> = new Set([
  'calliper', 'calliper.pistonsM', 'effectiveRadiusM', 'pad', 'radiusM', 'arcDeg', 'pivotM', 'armM', 'lining', 'layout', 'cylinderM',
  'booster', 'booster.gain', 'booster.kneeN', 'booster.kneePa', 'master', 'pedalRatio',
]);

/** The estimates that the forces of the scene 'Pedal' are made of. */
export const pressEstimates = ({ spec, unverified }: Kept): string[] =>
  estimatesOf({ spec, unverified: unverified.filter((path) => !path.startsWith('parking.') && PRESSED.has(wordKey(path) ?? '')) });
