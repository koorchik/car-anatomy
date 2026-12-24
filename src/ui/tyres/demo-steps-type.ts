// What the demonstrations of a type's page say and do, step by step (demo-list.ts): a state of the page's own controls and
// the scene they stand in. Every figure is read from what the scene itself reads (patch-reading.ts, water-reading.ts), on
// the type of the page; tests/tyres-demos.test.ts holds the words to it on every type that has the demonstration.

import type { TyreSceneId } from '../../data/tyres.ts';
import { t } from '../../i18n/t.ts';
import { BarDifference, KmPerH, type Millimetres } from '../../shared/units.ts';
import { WIDTH_CHANGE } from '../../tyres/widths.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { TyreDemoId } from './demo-list.ts';
import type { TyreDemoStep } from './demo-player.ts';
import { readPatch, type Reading } from './patch-reading.ts';
import { patchStateOf } from './patch-state.ts';
import { allowed, type CompareState } from './state.ts';
import { asWorn, readWater, waterStateOf, type WaterReading } from './water-reading.ts';
import { bar, mm, num, speedText } from './words.ts';

export interface TypeAct {
  readonly scene: TyreSceneId;
  readonly state: CompareState;
}
export type TypeStep = TyreDemoStep<TypeAct>;

/** Of the print, cm², as the page's figures write it. */
export const areaOf = ({ print }: Pick<Reading, 'print'>): number => (print.length * print.width) / 100;
const SOFTER = BarDifference(-0.5);

/** Whether the wide tyre floats up at a lower speed than the car's own: one without grooves does not in the model. */
export function floatsSooner(type: TyreId): boolean {
  const made = waterStateOf(type, {});
  return readWater(allowed({ ...made, front: WIDTH_CHANGE.max as Millimetres })).floats < readWater(made).floats;
}

function widerNotBigger(type: TyreId): TypeStep[] {
  const made = patchStateOf(type, {});
  const wheel = (change: Partial<CompareState>) => {
    const state = allowed({ ...made, ...change });
    const reading = readPatch(state);
    return { state, reading, width: mm(reading.size.widthMm), words: { size: `${num(reading.print.length)} × ${mm(reading.print.width)}`, area: num(areaOf(reading)) } };
  };
  const factory = wheel({});
  const wide = wheel({ front: WIDTH_CHANGE.max as Millimetres });
  const narrow = wheel({ front: WIDTH_CHANGE.min as Millimetres });
  const soft = wheel({ pressure: SOFTER });
  const step = ({ state }: ReturnType<typeof wheel>, title: string, text: string): TypeStep => ({ title, text, act: { scene: 'patch', state } });
  const gain = { a: num(wide.reading.friction, 2), b: num(factory.reading.friction, 2) };
  const wider = mm(wide.reading.size.widthMm - factory.reading.size.widthMm);
  return [
    step(factory, t('Заводська шина, {width}', { width: factory.width }), t('Під навантаженням {load} кН пляма має {size}, це {area} см². Наскільки більшою вона стане, якщо взяти шину на {wider} ширшу?', { ...factory.words, load: num(factory.reading.load / 1000), wider })),
    step(wide, t('Ширша шина, {width}', { width: wide.width }), t('Анітрохи не більшою: тепер пляма {size}, а площа та сама, {area} см². У скільки разів вона стала ширшою, у стільки ж і коротшою.', wide.words)),
    step(narrow, t('Вузька шина, {width}', { width: narrow.width }), t('І вузька стоїть на тих самих {area} см²: {size}. Авто тримається на повітрі в шині, тож у моделі площу задають лише вага й тиск.', narrow.words)),
    step(soft, t('Менше повітря'), t('Це заводська шина з тиском {bar} замість {was}, і пляма виросла до {area} см². Навіщо ж тоді ширина?', { ...soft.words, bar: bar(soft.reading.pressure), was: bar(factory.reading.pressure) })),
    step(wide, t('Навіщо потрібна ширина'), floatsSooner(type)
      ? t('Тертя вбік {a} проти {b} у заводської: у коротшій плямі гума ковзає менший шлях і менше гріється (оцінка). Виграш невеликий, а у воді така шина спливе раніше.', gain)
      : t('Тертя вбік {a} проти {b} у заводської: у коротшій плямі гума ковзає менший шлях і менше гріється (оцінка). Виграш невеликий, помітніше гострішає відгук на кермо.', gain)),
  ];
}

/** The speed of the demonstration, and half of it. */
const FAST = KmPerH(70);
const HALF = KmPerH(35);

function aquaplaning(type: TyreId): TypeStep[] {
  const roll = (change: (state: CompareState) => CompareState, rolls: KmPerH) => {
    const state = allowed({ ...change(waterStateOf(type, {})), rolls });
    return { state, reading: readWater(state) };
  };
  const asMade = (state: CompareState): CompareState => state;
  const [newSlow, newFast, wornFast, wornSlow] = [roll(asMade, HALF), roll(asMade, FAST), roll(asWorn, FAST), roll(asWorn, HALF)];
  const dry = ({ dry: share }: WaterReading): string => t('{n} %', { n: num(100 * share) });
  const step = ({ state, reading }: ReturnType<typeof roll>, text: string): TypeStep => ({
    title: t('Протектор {tread}, {speed}', { tread: mm(reading.depth, 1), speed: speedText(reading.speed) }),
    text, act: { scene: 'water', state },
  });
  return [
    step(newSlow, t('Нова шина котиться по калюжі {water}, і на дорозі ще {dry} плями (оцінка). Подвоїмо швидкість: скільки лишиться?', { water: mm(newSlow.reading.water), dry: dry(newSlow.reading) })),
    step(newFast, t('Лише {dry}, бо тиск води росте з квадратом швидкості: ця шина спливе на {floats} (оцінка). А якщо протектор стертий до законної межі?', { dry: dry(newFast.reading), floats: speedText(newFast.reading.floats) })),
    step(wornFast, t('Сухої плями немає: стерта шина спливла ще на {floats} (оцінка). Кермо повернуто, а авто їде прямо.', { floats: speedText(wornFast.reading.floats) })),
    step(wornSlow, t('Рятує менша швидкість: на дорозі знову {dry} плями (оцінка). Проте в нової шини на цій швидкості було {was}.', { dry: dry(wornSlow.reading), was: dry(newSlow.reading) })),
  ];
}

export const stepsOf = (id: TyreDemoId, type: TyreId): readonly TypeStep[] => (id === 'wider-not-bigger' ? widerNotBigger(type) : id === 'aquaplaning' ? aquaplaning(type) : []);
