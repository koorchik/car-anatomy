// Two or three measured figures of each type of tyre for its article, each written from the rows of src/data/tyre-tests.ts
// it stands on: no number is typed here, and a row nobody has read cannot be quoted. A type with no row says so.

import { TYRE_TESTS, type Span, type TyreFigure, type TyreTest } from '../../data/tyre-tests.ts';
import { t } from '../../i18n/t.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { num } from './words.ts';

export interface TypeFact {
  /** Ids of the rows its numbers come from; all of one source. */
  readonly tests: readonly string[];
  text(): string;
}

/** The row, and its figure of the kind the sentence is about: another kind or an unread row is a mistake of the article. */
export function testOf(id: string): TyreTest {
  const test = TYRE_TESTS.find((row) => row.id === id && row.status === 'measured');
  if (!test) throw new Error(`No test that was read is called ${id}`);
  return test;
}
function figure<K extends TyreFigure['kind']>(id: string, kind: K): Extract<TyreFigure, { kind: K }> {
  const { figure: found } = testOf(id);
  if (found.kind !== kind) throw new Error(`${id} is not of the kind ${kind}`);
  return found as Extract<TyreFigure, { kind: K }>;
}

/** As many digits as the test published, no more than `most`. */
const plain = (v: number, most = 1): string => {
  const digits = [0, 1, 2].find((n) => n >= most || Math.abs(v - Number(v.toFixed(n))) < 1e-9)!;
  return num(v, digits);
};
const range = ([from, to]: Span<number>, most = 1): string => (from === to ? plain(from, most) : `${plain(from, most)}–${plain(to, most)}`);

const metres = (id: string): string => range(figure(id, 'stop').metres);
const from = (id: string): string => plain(figure(id, 'stop').fromKmh);
const gain = (id: string): string => range(figure(id, 'lapGain').percent);
const friction = (id: string): string => range(figure(id, 'friction').mu, 2);
/** How much less or more, without the sign the sentence says in words. */
const changed = (id: string): string => {
  const [a, b] = figure(id, 'change').percent.map(Math.abs) as [number, number];
  return range([Math.min(a, b), Math.max(a, b)]);
};
/** A stop beside another type's in the same test, and that other stop. */
const besideOwn = (id: string): string => range(figure(id, 'stopBeside').metres);
const besideOther = (id: string): string => plain(figure(id, 'stopBeside').otherMetres);
const road = (id: string): string => {
  const [cold, hot] = testOf(id).road!;
  return cold === hot ? t('{n} °C', { n: num(cold) }) : t('{from}…{to} °C', { from: num(cold), to: num(hot) });
};

export const TYPE_FACTS: Readonly<Record<TyreId, readonly TypeFact[]>> = {
  touring: [
    {
      tests: ['tcs-dry-touring', 'tcs-dry-winter'],
      text: () => t('На сухому асфальті {road} зупинилась з {v} км/год за {own} м, а зимова за {other} м.', { road: road('tcs-dry-touring'), v: from('tcs-dry-touring'), own: metres('tcs-dry-touring'), other: metres('tcs-dry-winter') }),
    },
    {
      tests: ['tcs-wet7-touring', 'tcs-wet7-winter', 'tcs-wet16-touring', 'tcs-wet16-winter'],
      text: () => t('На мокрому за {cold}, щоб зупинитися з {v} км/год, їй треба {own} м, а зимовій {other} м. За {warm} навпаки: {ownWarm} і {otherWarm} м.', {
        v: from('tcs-wet7-touring'),
        cold: road('tcs-wet7-touring'), own: metres('tcs-wet7-touring'), other: metres('tcs-wet7-winter'), warm: road('tcs-wet16-touring'), ownWarm: metres('tcs-wet16-touring'), otherWarm: metres('tcs-wet16-winter'),
      }),
    },
    {
      tests: ['tcs-snow-touring', 'tcs-snow-winter'],
      text: () => t('На снігу з {v} км/год зупинилася за {own} м, а зимова за {other} м.', { v: from('tcs-snow-touring'), own: metres('tcs-snow-touring'), other: metres('tcs-snow-winter') }),
    },
  ],
  street: [
    {
      tests: ['ams-wet-street', 'ams-wet-semi'],
      text: () => t('На мокрому з {v} км/год найкраща дорожня зупинилася за {own} м, а напівсліки за {other} м.', { v: from('ams-wet-street'), own: metres('ams-wet-street'), other: metres('ams-wet-semi') }),
    },
    { tests: ['flat-trac-hot-peak'], text: () => t('На стенді перегріта шина тримала на {n} % менше, ніж холодна.', { n: changed('flat-trac-hot-peak') }) },
    { tests: ['adac25-wet-street'], text: () => t('На мокрому з {v} км/год різні марки одного розміру зупинилися за {n} м.', { v: from('adac25-wet-street'), n: metres('adac25-wet-street') }) },
  ],
  track200: [
    { tests: ['m240i-street-track200'], text: () => t('Те саме авто проходить коло на {n} % швидше, ніж на дорожніх.', { n: gain('m240i-street-track200') }) },
  ],
  semi: [
    { tests: ['i30n-street-semi'], text: () => t('Те саме авто проходить коло на {n} % швидше, ніж на дорожніх.', { n: gain('i30n-street-semi') }) },
    {
      tests: ['ams-wet-semi', 'ams-wet-street'],
      text: () => t('На мокрому з {v} км/год зупиняється за {own} м, а найкраща дорожня за {other} м.', { v: from('ams-wet-semi'), own: metres('ams-wet-semi'), other: metres('ams-wet-street') }),
    },
  ],
  slick: [
    { tests: ['i30n-semi-slick'], text: () => t('Те саме авто проходить коло на {n} % швидше, ніж на напівсліках.', { n: gain('i30n-semi-slick') }) },
    {
      tests: ['fsae-slick-cold'],
      text: () => {
        const by = figure('fsae-slick-cold', 'change').by as { tread: Span<number> };
        return t('Гоночний слік із протектором, нагрітим до {cold} °C, тримає на {n} % менше, ніж за {hot} °C.', { cold: num(by.tread[1]), hot: num(by.tread[0]), n: changed('fsae-slick-cold') });
      },
    },
    {
      tests: ['fsae-slick-pressure'],
      text: () => {
        const by = figure('fsae-slick-pressure', 'change').by as { bar: Span<number> };
        return t('Тиск {high} бар замість {low} забрав у гоночного сліка {n} % зчеплення.', { low: plain(by.bar[0], 2), high: plain(by.bar[1], 2), n: changed('fsae-slick-pressure') });
      },
    },
  ],
  allseason: [
    {
      tests: ['tcs-snow-allseason', 'tcs-snow-winter', 'tcs-snow-touring'],
      text: () => t('На снігу з {v} км/год зупиняється за {own} м. Зимовій треба {winter} м, літній {summer} м.', { v: from('tcs-snow-allseason'), own: metres('tcs-snow-allseason'), winter: metres('tcs-snow-winter'), summer: metres('tcs-snow-touring') }),
    },
    {
      tests: ['tcs-dry-allseason', 'tcs-dry-touring', 'tcs-dry-winter'],
      text: () => t('На сухому з {v} км/год зупиняється за {own} м: це між літньою ({summer} м) і зимовою ({winter} м).', { v: from('tcs-dry-allseason'), own: metres('tcs-dry-allseason'), summer: metres('tcs-dry-touring'), winter: metres('tcs-dry-winter') }),
    },
    {
      tests: ['tcs-wet7-allseason', 'tcs-wet16-allseason'],
      text: () => t('На мокрому з {v} км/год найкраща зупинилася за {best} м, найгірша за {worst} м, і за {cold}, і за {warm}.', {
        v: from('tcs-wet7-allseason'),
        best: plain(figure('tcs-wet7-allseason', 'stop').metres[0]), worst: plain(figure('tcs-wet7-allseason', 'stop').metres[1]), cold: road('tcs-wet7-allseason'), warm: road('tcs-wet16-allseason'),
      }),
    },
  ],
  winter: [
    {
      tests: ['tcs-snow-winter', 'tcs-snow-touring'],
      text: () => t('На снігу з {v} км/год зупинилася за {own} м, а літня за {other} м.', { v: from('tcs-snow-winter'), own: metres('tcs-snow-winter'), other: metres('tcs-snow-touring') }),
    },
    {
      tests: ['tcs-wet7-winter', 'tcs-wet7-touring', 'tcs-wet16-winter', 'tcs-wet16-touring'],
      text: () => t('На мокрому за {cold}, щоб зупинитися з {v} км/год, їй треба {own} м, а літній {other} м. За {warm} навпаки: {ownWarm} і {otherWarm} м.', {
        v: from('tcs-wet7-winter'),
        cold: road('tcs-wet7-winter'), own: metres('tcs-wet7-winter'), other: metres('tcs-wet7-touring'), warm: road('tcs-wet16-winter'), ownWarm: metres('tcs-wet16-winter'), otherWarm: metres('tcs-wet16-touring'),
      }),
    },
    {
      tests: ['adac-summer-winter'],
      text: () => {
        const { fromKmh, kmh } = figure('adac-summer-winter', 'stillAt');
        return t('Літо, гальмування з {v} км/год: де авто на літніх уже стоїть, на зимових воно ще їде {left} км/год.', { v: plain(fromKmh), left: plain(kmh) });
      },
    },
  ],
  nordic: [
    { tests: ['vti-ice0-nordic'], text: () => t('На льоду за {road} зимова шина, зроблена під шипи, але без них, показала тертя {mu}.', { road: road('vti-ice0-nordic'), mu: friction('vti-ice0-nordic') }) },
    { tests: ['vti-cold-nordic'], text: () => t('Та сама шина на холоднішому льоду, {road}: {mu}.', { road: road('vti-cold-nordic'), mu: friction('vti-cold-nordic') }) },
    {
      tests: ['brand-dry-nordic', 'brand-dry-winter'],
      text: () => t('На сухому асфальті зупинилася за {own} м, звичайна зимова тієї самої марки за {winter} м, а літня за {summer} м.', { own: besideOwn('brand-dry-nordic'), winter: besideOwn('brand-dry-winter'), summer: besideOther('brand-dry-nordic') }),
    },
  ],
  studded: [
    { tests: ['vti-ice0-studded', 'vti-ice0-nordic'], text: () => t('На льоду за {road} тертя {mu}, а в шини без шипів {other}.', { road: road('vti-ice0-studded'), mu: friction('vti-ice0-studded'), other: friction('vti-ice0-nordic') }) },
    { tests: ['vti-cold-studded', 'vti-cold-nordic'], text: () => t('На холоднішому льоду, {road}, різниця менша: {mu} проти {other}.', { road: road('vti-cold-studded'), mu: friction('vti-cold-studded'), other: friction('vti-cold-nordic') }) },
    { tests: ['brand-dry-studded', 'brand-dry-nordic'], text: () => t('На сухому асфальті зупинилася за {own} м, а шина без шипів тієї самої марки за {other} м.', { own: besideOwn('brand-dry-studded'), other: besideOwn('brand-dry-nordic') }) },
  ],
  offroad: [
    {
      tests: ['adac-wet-offroad'],
      text: () => {
        const { fromKmh, byMetres } = figure('adac-wet-offroad', 'stopLonger');
        return t('На мокрому з {v} км/год навіть у найкращої з восьми гальмівний шлях на {n} м довший, ніж у легкової всесезонної.', { v: plain(fromKmh), n: plain(byMetres) });
      },
    },
    { tests: ['adac-wet-offroad-worst'], text: () => t('Найгірша з них із {v} км/год зупинилася аж за {n} м.', { v: from('adac-wet-offroad-worst'), n: metres('adac-wet-offroad-worst') }) },
    { tests: ['adac-dry-offroad'], text: () => t('На сухому вісім позашляхових зупинилися за {own} м, а легкова всесезонна за {other} м.', { own: besideOwn('adac-dry-offroad'), other: besideOther('adac-dry-offroad') }) },
  ],
  classic: [],
  rain: [],
};
