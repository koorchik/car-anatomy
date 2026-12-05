// What the home page shows, without the DOM: a card for every page of the menu, the ready cars of the overview, a car
// whose parts have their pages before the car itself does, and demonstrations to start from. The addresses of the
// menu's pages come from the sections' registry, so a card leads where the menu does; tests/home.test.ts checks that
// every page of the menu has its card and that the cars here are those of the overview, with their records' facts.

import { t } from '../i18n/t.ts';
import { SECTIONS } from '../shell/registry.ts';
import type { SectionId } from '../shell/routes.ts';

/** The pictures of the cards (home-art.ts). */
export type ArtId = 'car' | 'engine' | 'gearbox' | 'suspension' | 'oil' | 'engine-designer' | 'gearbox-designer' | 'suspension-designer' | 'car-designer';

export interface HomeCard {
  /** The page of the menu the card leads to: its section and its key in the registry. */
  section: SectionId;
  page: string;
  /** Where it lives in the menu, `section · tab`, through t(). */
  where: string;
  title: string;
  /** What a visitor does there, in a sentence. */
  text: string;
  art: ArtId;
  /** The card spans two columns of the grid. */
  wide?: boolean;
}

/** The address of a page of the menu, as the registry lists it. */
export function menuHref(section: SectionId, page: string): string {
  const href = SECTIONS.find((s) => s.id === section)?.pages?.find((p) => p.key === page)?.href;
  if (!href) throw new Error(`No page ${section}/${page} in the registry`);
  return href;
}

/** The sections: the whole car first, then the parts, then the oil on track. */
export function sectionCards(): HomeCard[] {
  return [
    {
      section: 'car',
      page: 'overview',
      where: `${t('Авто')} · ${t('Огляд')}`,
      title: t('Авто цілком'),
      text: t('Ціле авто в рентгені й у справжньому розмірі. Наведи на систему, наблизь її й перейди в її розділ, де та сама модель рухається й звучить. Або підніми авто на підйомник і проїдь коло траси.'),
      art: 'car',
      wide: true,
    },
    {
      section: 'engines',
      page: 'catalogue',
      where: `${t('Двигуни')} · ${t('Каталог')}`,
      title: t('Двигуни'),
      text: t('Від двоциліндрового опозитника до V12 і роторного, понад сотня справжніх двигунів. Покрути, заведи, погазуй і послухай, постав на стенд.'),
      art: 'engine',
    },
    {
      section: 'gearboxes',
      page: 'catalogue',
      where: `${t('Коробки передач')} · ${t('Каталог')}`,
      title: t('Коробки передач'),
      text: t('Механічні, автомат, варіатор, з двома зчепленнями, кулачкова, гібрид, диференціали й повний привід. Перемикай передачі на столі або в авто.'),
      art: 'gearbox',
    },
    {
      section: 'suspensions',
      page: 'catalogue',
      where: `${t('Підвіски')} · ${t('Каталог')}`,
      title: t('Підвіски'),
      text: t('Десять схем, від макферсона до штовхача, на справжніх авто. Прокоти колесо через перешкоду, поміряй крен, шину й кермо.'),
      art: 'suspension',
    },
    {
      section: 'engines',
      page: 'sump',
      where: `${t('Двигуни')} · ${t('Олива на треку')}`,
      title: t('Олива на треку'),
      text: t('Як мокрий і сухий картер тримають оливу біля забірника, поки авто їде коло: олива хлюпає, тиск падає, вкладиші зношуються.'),
      art: 'oil',
    },
  ];
}

/** The designers of the sections and the car builder. */
export function designerCards(): HomeCard[] {
  return [
    {
      section: 'engines',
      page: 'designer',
      where: `${t('Двигуни')} · ${t('Свій двигун')}`,
      title: t('Конструктор двигуна'),
      text: t('Компоновка, колінвал, клапани, наддув, вихлоп: потужність, момент і надійність перераховуються одразу, а двигун можна завести й послухати.'),
      art: 'engine-designer',
    },
    {
      section: 'gearboxes',
      page: 'designer',
      where: `${t('Коробки передач')} · ${t('Своя коробка')}`,
      title: t('Конструктор коробки'),
      text: t('Підбери передачі й зубці, а модель порахує передаточні числа, міцність, синхронізатори й масу.'),
      art: 'gearbox-designer',
    },
    {
      section: 'suspensions',
      page: 'designer',
      where: `${t('Підвіски')} · ${t('Своя підвіска')}`,
      title: t('Конструктор підвіски'),
      text: t('Збери передню й задню осі з будь-яких схем і налаштувань і подивись, що з цього вийде на дорозі.'),
      art: 'suspension-designer',
    },
    {
      section: 'car',
      page: 'designer',
      where: `${t('Авто')} · ${t('Зібрати авто')}`,
      title: t('Зібрати авто'),
      text: t('Постав у кузов справжнього авто двигун, коробку й підвіску з каталогів або своїх конструкторів і порахуй розгін, максимальну швидкість і час кола.'),
      art: 'car-designer',
    },
  ];
}

/** Where the engine sits and which wheels it drives: the car's small picture shows both. */
export interface CarLayout {
  engine: 'front' | 'mid' | 'rear';
  drive: 'fwd' | 'rwd' | 'awd';
  /** The outline of the body (home-art.ts). */
  body: 'hatch' | 'fastback' | 'sedan' | 'saloon' | 'mid-coupe';
}

export interface ReadyCar extends CarLayout {
  /** The shared car id (src/data/cars/). */
  id: string;
  /** The maker's name, the same in every language. */
  name: string;
  years: string;
  /** The engine, gearbox and drive in a line. */
  line: string;
}

/** The cars of the overview (src/ui/car/overview-cars.ts), in its order: every system of each has its model. */
export function readyCars(): ReadyCar[] {
  return [
    { id: 'civic-type-r-fk8', name: 'Honda Civic Type R (FK8)', years: '2017–2021', engine: 'front', drive: 'fwd', body: 'hatch', line: t('2.0 турбо, рядна четвірка · механіка · передній привід') },
    { id: 'porsche-911-carrera-t-992', name: 'Porsche 911 Carrera T (992)', years: '2022–2024', engine: 'rear', drive: 'rwd', body: 'fastback', line: t('3.0 бітурбо, опозитна шістка · механіка · задній привід') },
    { id: 'bmw-m3-e30', name: 'BMW M3 (E30)', years: '1986–1989', engine: 'front', drive: 'rwd', body: 'sedan', line: t('2.3, рядна четвірка · механіка · задній привід') },
    { id: 'subaru-wrx-sti-va', name: 'Subaru WRX STI', years: '2014–2021', engine: 'front', drive: 'awd', body: 'saloon', line: t('2.5 турбо, опозитна четвірка · механіка · повний привід') },
  ];
}

/** A car not on the overview yet whose parts already have their pages. */
export interface PartsCar extends CarLayout {
  id: string;
  name: string;
  years: string;
  line: string;
  links: ReadonlyArray<{ label: string; href: string }>;
}

export function partsCars(): PartsCar[] {
  return [
    {
      id: 'porsche-718-cayman-gt4',
      name: 'Porsche 718 Cayman GT4',
      years: '2020–2023',
      engine: 'mid',
      drive: 'rwd',
      body: 'mid-coupe',
      line: t('В огляді його ще немає, але вузли вже мають свої сторінки.'),
      links: [
        { label: t('Двигун 4.0'), href: '#/engines/b6/porsche-718-gt4-4-0' },
        { label: t('Коробка PDK'), href: '#/gearboxes/dct/porsche-718-cayman-gt4' },
        { label: t('Задня підвіска'), href: '#/suspensions/macpherson/porsche-718-cayman-gt4' },
        { label: t('Олива на треку'), href: '#/sump/b6/porsche-718-gt4-4-0' },
      ],
    },
  ];
}

export interface Demo {
  title: string;
  text: string;
  href: string;
}

/** Demonstrations that show a page at its most telling, to start from. */
export function demos(): Demo[] {
  return [
    {
      title: t('Чому хрестовий V8 не трясе'),
      text: t('Заведи V8 і ввімкни «Сили інерції»: многокутник покаже, які сили гасять одна одну, а що лишається противагам.'),
      href: '#/engines/v8-cross',
    },
    {
      title: t('Макферсон на перешкоді'),
      text: t('Колесо переїжджає перешкоду в уповільненні: видно хід стійки, зміну розвалу й силу в шині.'),
      href: '#/suspensions/macpherson?s=bump',
    },
    {
      title: t('BMW M3 E30: коробка в авто'),
      text: t('Getrag 265 між справжнім двигуном і колесами: рушай, перемикай і слухай шестерні.'),
      href: '#/gearboxes/manual-rwd?m=drive',
    },
    {
      title: t('Олива на сліках'),
      text: t('На сліках перевантаження більші: подивись, де на колі олива відходить від забірника.'),
      href: '#/sump?t=slick',
    },
    {
      title: t('Коло на Porsche 911'),
      text: t('Коло траси зі звуком, тиском оливи, перевантаженнями й колами тертя шин.'),
      href: '#/car/porsche-911-carrera-t-992?m=lap',
    },
  ];
}
