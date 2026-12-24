// The brakes a car of the overview stands on (stage B7c): from its record (src/data/brake-records.ts) the shapes its
// corners draw, the words of the disc's and the calliper's cards, and the rows of the brakes' own card. A figure the
// record has no source for is called an estimate, and an option is called one. A car without a record gets nothing here:
// its corners keep the typical brake of the suspension's model, and its card says so. A build of the car builder with
// brakes of its own (stage B8d) hands them over in the record's place.

import { isUnverified, type BrakeRecord } from '../../brakes/record.ts';
import type { DiscBrake, DrumBrake, WheelBrake } from '../../brakes/spec.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { plural, t } from '../../i18n/t.ts';
import { carCorner, fitsRim } from '../brakes/car-corner.ts';
import { carDrum, carDrumLayout, drumFitsRim } from '../brakes/car-drum.ts';
import { discCorner } from '../brakes/layout.ts';
import type { PartInfo } from '../parts-info.ts';
import type { OwnBrake } from '../suspension/corner-model.ts';
import type { BodyCarId } from '../../data/ids.ts';

type Axle = 'front' | 'rear';

/** The brakes to draw and to word: a car's record, or a design, which stands on no document and has no options. */
export type DrawnBrakes = Pick<BrakeRecord, 'spec' | 'options' | 'unverified'>;
export const recordBrakes = (carId: BodyCarId): DrawnBrakes | null => brakesOf(carId) ?? null;

const num = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 1 });
const mm = (metres: number): string => num(metres * 1000);
const size = (d: DiscBrake): string => t('{d} × {w} мм', { d: mm(d.outerM), w: mm(d.thicknessM) });
const estimate = (value: string, open: boolean): string => (open ? t('{value} (оцінка)', { value }) : value);
const discSize = (record: DrawnBrakes, at: Axle, d: DiscBrake): string => estimate(size(d), isUnverified(record, `${at}.outerM`) || isUnverified(record, `${at}.thicknessM`));

const pistons = (count: number): string => plural(count, { one: t('{n} поршень'), few: t('{n} поршні'), many: t('{n} поршнів') }).replace('{n}', num(count));
/** A record gives the pistons of one side; a fixed calliper has as many on the other. */
const pistonCount = ({ calliper }: DiscBrake): number => (calliper.kind === 'fixed' ? 2 : 1) * calliper.pistonsM.length;

/** The discs the same car leaves the works with, when those it wears here are an extra. */
function standardDisc(record: DrawnBrakes, at: Axle, d: DiscBrake): DiscBrake | null {
  if (d.material !== 'carbon-ceramic') return null;
  const other = record.options.map((o) => o.spec[at]).find((b) => b.kind === 'disc' && b.material === 'iron');
  return other?.kind === 'disc' ? other : null;
}

function discText(record: DrawnBrakes, at: Axle, d: DiscBrake): string {
  const standard = standardDisc(record, at, d);
  const ribs = plural(d.vanes, { one: t('{n} лопатка'), few: t('{n} лопатки'), many: t('{n} лопаток') }).replace('{n}', num(d.vanes));
  return [
    t('Діаметр і товщина: {size}.', { size: discSize(record, at, d) }),
    d.vanes > 0
      ? t('Диск вентильований: між двома щоками {ribs}, і колесо, обертаючись, проганяє між ними повітря.', { ribs: estimate(ribs, isUnverified(record, `${at}.vanes`)) })
      : t('Диск суцільний, без каналів усередині.'),
    d.material === 'carbon-ceramic' ? t('Він із карбон-кераміки, з отворами, на алюмінієвій маточині.') : '',
    standard ? t('Кераміка на цьому авто — опція: стандартні диски чавунні, {size}.', { size: size(standard) }) : '',
    at === 'rear' && record.spec.parking.kind === 'drum-in-disc' && !isUnverified(record, 'parking.kind') ? t('У маточині диска схований барабан стоянкового гальма.') : '',
    t('Обертається разом із колесом: колодки стискають його, і тертя перетворює рух на тепло.'),
  ].filter(Boolean).join(' ');
}

function calliperText(record: DrawnBrakes, at: Axle, d: DiscBrake): string {
  const n = pistons(pistonCount(d));
  if (d.calliper.kind === 'fixed') return t('Нерухома скоба, {pistons}: порівну з обох боків диска. Вони тиснуть на обидві колодки одразу, а сама скоба прикручена до кулака й не рухається.', { pistons: n });
  const bore = isUnverified(record, `${at}.calliper.pistonsM`) ? n : `${n} ${t('{d} мм', { d: mm(d.calliper.pistonsM[0]!) })}`;
  return t('Плаваюча скоба, {pistons} з внутрішнього боку. Звідти притискається перша колодка, а корпус скоби зсувається напрямними назустріч і притягує до диска другу.', { pistons: bore });
}

const SHOES: Readonly<Record<DrumBrake['layout'], () => string>> = {
  simplex: () => t('одна колодка набіжна, друга збіжна'),
  duplex: () => t('обидві колодки набіжні'),
  'duo-servo': () => t('перша колодка притискає другу'),
};

/** What the linings rub on across, and how wide they are. */
const drumSize = (record: DrawnBrakes, at: Axle, d: DrumBrake): string =>
  estimate(t('{d} × {w} мм', { d: mm(2 * d.radiusM), w: mm(d.widthM) }), isUnverified(record, `${at}.radiusM`) || isUnverified(record, `${at}.widthM`));

const drumPartsOf = (record: DrawnBrakes, at: Axle, d: DrumBrake): OwnBrake['parts'] => ({
  disc: {
    name: t('Гальмівний барабан'),
    text: [
      t('Внутрішній діаметр і ширина накладок: {size}.', { size: drumSize(record, at, d) }),
      t('Чавунна чаша, що крутиться разом із колесом. Колодки розходяться всередині й притискаються до неї, а тепло виходить лише назовні, тож холоне барабан повільніше за диск.'),
    ].join(' '),
  } satisfies PartInfo,
  calliper: {
    name: t('Щит із колодками'),
    text: [
      t('Нерухомий щит закриває барабан із боку авто. На ньому закріплено колодки, їхню опору й робочий циліндр, {d} мм.', { d: mm(d.cylinderM) }),
      t('Схема колодок: {shoes}.', { shoes: SHOES[d.layout]() }),
      at === 'rear' && record.spec.parking.kind === 'cable-drum' ? t('Трос ручного гальма розводить ті самі колодки.') : '',
    ].filter(Boolean).join(' '),
  } satisfies PartInfo,
});

const partsOf = (record: DrawnBrakes, at: Axle, d: DiscBrake): OwnBrake['parts'] => ({
  disc: { name: t('Гальмівний диск'), text: discText(record, at, d) } satisfies PartInfo,
  calliper: { name: t('Гальмівна скоба, або супорт'), text: calliperText(record, at, d) } satisfies PartInfo,
});

/**
 * Whether brakes go into wheels of these rim radii, m. A car's own always go into its own wheels; the car builder can
 * put smaller ones on, and then the whole car stands on the typical brakes, and its card says why.
 */
export function brakesFit(brakes: DrawnBrakes | null, rims: Readonly<Record<Axle, number>>): boolean {
  const spec = brakes?.spec;
  return !spec || (['front', 'rear'] as const).every((axle) => {
    const input = discCorner(spec, axle);
    return input ? fitsRim(input, rims[axle]) : drumFitsRim(carDrumLayout(spec, axle)!, rims[axle]);
  });
}

/** The brakes of a car for its chassis model; empty for a car nobody has a record of. */
export function ownBrakes(record: DrawnBrakes | null): { front?: OwnBrake; rear?: OwnBrake } {
  if (!record) return {};
  const at = (axle: Axle): OwnBrake => {
    const input = discCorner(record.spec, axle);
    if (input) return carCorner(input, partsOf(record, axle, input.brake));
    return carDrum(carDrumLayout(record.spec, axle)!, drumPartsOf(record, axle, record.spec[axle] as DrumBrake));
  };
  return { front: at('front'), rear: at('rear') };
}

export interface BrakeWords {
  /** Discs or drums, and which callipers, in a word or two. */
  kind: string;
  /** What a drum's own words are said for: some axle has one, or both. */
  drums: 'none' | 'some' | 'all';
  rows: Array<[label: string, value: string]>;
  /** Said when the discs shown are an extra. */
  option: string | null;
}

/** The brakes' own card in figures; null without a record. */
export function brakeWords(record: DrawnBrakes | null): BrakeWords | null {
  if (!record) return null;
  const { front, rear } = record.spec;
  const disc = (at: Axle, d: DiscBrake): string => `${discSize(record, at, d)}, ${d.vanes > 0 ? t('вентильовані') : t('суцільні')}`;
  const calliper = (d: DiscBrake): string => `${d.calliper.kind === 'fixed' ? t('нерухома') : t('плаваюча')}, ${pistons(pistonCount(d))}`;
  const rows = (at: Axle, b: WheelBrake): BrakeWords['rows'] => {
    if (b.kind === 'drum') return [[at === 'front' ? t('Передні барабани') : t('Задні барабани'), drumSize(record, at, b)], [at === 'front' ? t('Передні колодки') : t('Задні колодки'), SHOES[b.layout]()]];
    return [[at === 'front' ? t('Передні диски') : t('Задні диски'), disc(at, b)], [at === 'front' ? t('Передня скоба') : t('Задня скоба'), calliper(b)]];
  };
  const drums = [front, rear].filter((b) => b.kind === 'drum').length;
  const standard = ([['front', front], ['rear', rear]] as const).map(([at, b]) => (b.kind === 'disc' ? standardDisc(record, at, b) : null));
  return {
    kind: front.kind === 'drum' ? (rear.kind === 'drum' ? t('барабанні') : t('барабани спереду, диски ззаду'))
      : rear.kind === 'drum' ? t('диски спереду, барабани ззаду')
      : front.calliper.kind === 'fixed' ? t('дискові, нерухомі скоби') : t('дискові, плаваючі скоби'),
    drums: drums === 0 ? 'none' : drums === 2 ? 'all' : 'some',
    rows: [...rows('front', front), ...rows('rear', rear)],
    option: standard[0] && standard[1] ? t('Диски тут керамічні, це опція. Стандартні чавунні: {front} спереду, {rear} ззаду.', { front: size(standard[0]), rear: size(standard[1]) }) : null,
  };
}
