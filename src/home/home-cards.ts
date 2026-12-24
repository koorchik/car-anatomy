// What the home page shows, without the DOM: a card for every section of the menu, the designers and the tools of the
// sections, the ready cars of the overview, a car whose parts have their pages before the car itself does, and
// demonstrations to try. The cards come from the sections' registry: a section that registers (an entry in
// SECTIONS and MENU_ORDER) gets its card with its catalogue's count, a link to the item it opens on and its other pages,
// and a designer or a tool page its own card, without a line here. What is written here is the words and pictures of
// the sections the site has. tests/home.test.ts checks that every section has its card with its count, every page of
// the menu a way to it, and that the cars here are those of the overview, with their records' facts.

import { t } from '../i18n/t.ts';
import type { SectionCatalogue } from '../shell/catalogue.ts';
import { allLabel } from '../shell/catalogue-table.ts';
import { menuItems, sectionLabel, tabLabel } from '../shell/menu-model.ts';
import { SECTIONS, type SectionEntry } from '../shell/registry.ts';
import { parseRoute, type Route, type SectionId } from '../shell/routes.ts';
import { CAR_BODY_SHAPE, type CarLayout } from '../ui/car/car-art.ts';

/** The pictures of the cards (home-art.ts). */
export type ArtId = 'car' | 'how' | 'engine' | 'gearbox' | 'drivetrain' | 'suspension' | 'tyre' | 'laps' | 'brake' | 'oil' | 'stop' | 'cylinder' | 'engine-designer' | 'gearbox-designer' | 'drivetrain-designer' | 'brake-designer' | 'suspension-designer' | 'car-designer';

/** The home page as a route: no section is current, and the menu's links carry no visitor context. */
export const HOME_ROUTE: Route = { section: 'home', page: 'home', path: [], query: {} };

/** A card of a page of the menu: a designer or a tool. */
export interface HomeCard {
  /** The page of the menu the card leads to: its section and its key in the registry. */
  section: SectionId;
  page: string;
  /** Where it lives in the menu, through t(): its section, and its tab when the card is not called the same. */
  where: string;
  title: string;
  /** What a visitor does there, in a sentence; empty for a page nobody has described here yet. */
  text: string;
  art?: ArtId;
  /** The way the page takes the visitor, a line of its own: the car builder's, from the parts to the drive. */
  way?: string;
}

/** A section's card: its name in the menu, what it holds, and its pages. */
export interface SectionCard {
  section: SectionId;
  /** The menu's name of the section. */
  title: string;
  /** Where the menu's item leads; null while the section has no page ('coming soon'). */
  href: string | null;
  text: string;
  art?: ArtId;
  /** The section's first page, named by its tab until the catalogue names the item it opens on, if one (catalogueSummary). */
  first: { label: string; href: string } | null;
  /** The section's other pages, in the menu's order: its designer, its tools. */
  links: { key: string; label: string; href: string }[];
}

/** What a section's catalogue adds to its card once it has come: 'All engines: 132' and the item the section opens on. */
export interface CatalogueSummary {
  all: string;
  first: string | null;
}

/** A screen that has no pointer to hover with: the words say to touch. */
const touchScreen = (): boolean => globalThis.matchMedia?.('(hover: none)').matches ?? false;

/** The words and pictures of the sections the site has. A section not here still gets its card, with its name only. */
const SECTION_LOOKS: Partial<Record<SectionId, { text: () => string; art: ArtId }>> = {
  car: {
    text: () =>
      touchScreen()
        ? t('Ціле авто в рентгені й у справжньому розмірі. Торкнися системи, наблизь її й перейди до її розділу.')
        : t('Ціле авто в рентгені й у справжньому розмірі. Наведи на систему, наблизь її й перейди до її розділу.'),
    art: 'car',
  },
  engines: {
    text: () => t('Рядні, V-подібні, опозитні й роторні, від 1 до 16 циліндрів. Заведи, послухай, постав на стенд.'),
    art: 'engine',
  },
  gearboxes: {
    text: () => t('Механіка, автомат, варіатор, з двома зчепленнями, кулачкова, гібрид. Перемикай передачі на столі або в авто.'),
    art: 'gearbox',
  },
  drivetrains: {
    text: () => t('Передній, задній і повний. Постав авто на старт на сухому чи на снігу й подивись, яке рушить першим.'),
    art: 'drivetrain',
  },
  suspensions: {
    text: () => t('Десять схем, від стійки Макферсон до штовхачів. Прокоти колесо через перешкоду, перевір крен і кермо.'),
    art: 'suspension',
  },
  tyres: {
    text: () => t('Літні, всесезонні, зимові, напівсліки й шиповані: п’ять однакових авто на одному повороті. Намочи дорогу або засип її снігом і подивись, які втримаються.'),
    art: 'tyre',
  },
  brakes: {
    text: () => t('Дискові, барабанні й рекуперативні. Загальмуй і подивись, яка вісь заблокується першою.'),
    art: 'brake',
  },
};

/** The words and pictures of the designers and tools, `<section>/<key>` as the registry names their pages. */
const PAGE_LOOKS: Record<string, { title: () => string; text: () => string; art: ArtId }> = {
  'engines/sump': {
    title: () => t('Олива на треку'),
    text: () => t('Як мокрий і сухий картер тримають оливу біля забірника, поки авто їде коло.'),
    art: 'oil',
  },
  'engines/cylinder': {
    title: () => t('Усередині циліндра'),
    text: () => t('Один циліндр у розрізі, такт за тактом. Зсунь іскру й подивись, скільки роботи втратиться.'),
    art: 'cylinder',
  },
  'tyres/attack': {
    title: () => t('Коло на час'),
    text: () => t('Porsche 718 Cayman GT4 гріє шини коло за колом. Вибери тип шин, тиск і погоду й подивись, на якому колі буде найкращий час і коли гума перегріється.'),
    art: 'laps',
  },
  'brakes/stop': {
    title: () => t('Гальмівний шлях'),
    text: () => t('Чотири авто бачать перешкоду одночасно. Вибери швидкість, шини й дорогу та подивись, де зупиниться кожне.'),
    art: 'stop',
  },
  'engines/designer': {
    title: () => t('Конструктор двигуна'),
    text: () => t('Компоновка, колінвал, клапани, наддув, вихлоп: потужність, момент і надійність перераховуються одразу, а двигун можна завести й послухати.'),
    art: 'engine-designer',
  },
  'gearboxes/designer': {
    title: () => t('Конструктор коробки'),
    text: () => t('Підбери передачі й зубці, а модель порахує передатні числа, міцність, синхронізатори й масу.'),
    art: 'gearbox-designer',
  },
  'drivetrains/designer': {
    title: () => t('Конструктор приводу'),
    text: () => t('Дай справжньому авто інші ведучі осі, муфти й самоблоки, а модель порахує розгін на сухому й на снігу, підйом, який здолає авто з одним колесом на льоду, і чого все це коштує на поворотах.'),
    art: 'drivetrain-designer',
  },
  'suspensions/designer': {
    title: () => t('Конструктор підвіски'),
    text: () => t('Збери передню й задню осі з будь-яких схем і налаштувань і подивись, що з цього вийде на дорозі.'),
    art: 'suspension-designer',
  },
  'brakes/designer': {
    title: () => t('Конструктор гальм'),
    text: () => t('Постав справжньому авто інші диски, барабани, скоби чи підсилювач, а модель порахує перше й десяте гальмування, нагрів на спуску й те, яка вісь заблокується першою.'),
    art: 'brake-designer',
  },
  'car/how': {
    title: () => t('Як працює авто'),
    text: () => t('Для того, хто нічого не знає про авто: десять коротких кроків від краплі пального до колеса.'),
    art: 'how',
  },
  'car/designer': {
    title: () => t('Зібрати авто'),
    text: () => t('Постав у кузов справжнього авто двигун, коробку й підвіску з каталогів або своїх конструкторів і порахуй розгін, максимальну швидкість і час кола.'),
    art: 'car-designer',
  },
};

/** The address of a page of the menu, as the registry lists it. */
export function menuHref(section: SectionId, page: string, sections: readonly SectionEntry[] = SECTIONS): string {
  const href = sections.find((s) => s.id === section)?.pages?.find((p) => p.key === page)?.href;
  if (!href) throw new Error(`No page ${section}/${page} in the registry`);
  return href;
}

/** A card for every section of the menu, in the menu's order: the whole car first, then its parts. */
export function sectionCards(sections: readonly SectionEntry[] = SECTIONS): SectionCard[] {
  return menuItems(sections, HOME_ROUTE).map((item) => {
    const looks = SECTION_LOOKS[item.id];
    const [first, ...rest] = item.tabs;
    return {
      section: item.id,
      title: item.label,
      href: item.href,
      text: looks?.text() ?? '',
      art: looks?.art,
      first: first ? { label: first.label, href: first.href } : null,
      links: rest.map((tab) => ({ key: tab.key, label: tab.label, href: tab.href })),
    };
  });
}

/**
 * 'All engines: 132' and the name of the item the section's menu item opens on. None where that is a tool, though it has
 * an item of its own in it (the comparison of the tyres), and none for a comparison: the link keeps the tab's name.
 */
export function catalogueSummary(entry: SectionEntry, catalogue: SectionCatalogue): CatalogueSummary {
  const page = entry.pages?.[0];
  const route = page && page.key !== 'compare' ? parseRoute(page.href) : null;
  const at = route && entry.kind(route) !== 'tool' ? catalogue.locate(route) : null;
  const item = catalogue.items().find((i) => i.id === at?.item);
  return { all: allLabel(catalogue.words, catalogue.count()), first: item ? item.title() : null };
}

/** A card for each page of the menu of this kind (entry.kind): the designers, or the tools such as the oil on track. */
function pageCards(kind: 'designer' | 'tool', sections: readonly SectionEntry[]): HomeCard[] {
  return sections.flatMap((entry) =>
    (entry.pages ?? [])
      .filter((page) => entry.kind(parseRoute(page.href)) === kind)
      .map((page) => {
        const key = `${entry.id}/${page.key}`;
        const looks = PAGE_LOOKS[key];
        const tab = tabLabel(key) ?? page.key;
        const title = looks?.title() ?? tab;
        return { section: entry.id, page: page.key, where: title === tab ? sectionLabel(entry.id) : `${sectionLabel(entry.id)} · ${tab}`, title, text: looks?.text() ?? '', art: looks?.art };
      }),
  );
}

/** What each section's designer gives the car builder, as its way names it. */
const PART_WORDS: Partial<Record<SectionId, () => string>> = {
  engines: () => t('двигун'),
  gearboxes: () => t('коробка'),
  drivetrains: () => t('привід'),
  suspensions: () => t('підвіска'),
  brakes: () => t('гальма'),
};

/** 'engine + transmission + drivetrain + suspension → a car → drive': the parts whose designers the site has. */
function buildWay(parts: readonly HomeCard[]): string {
  const words = parts.flatMap((card) => PART_WORDS[card.section]?.() ?? []);
  return t('{parts} → авто → поїхати', { parts: words.join(' + ') });
}

/** The car builder first, where every part meets, then the sections' designers in the registry's order. */
export function designerCards(sections: readonly SectionEntry[] = SECTIONS): HomeCard[] {
  const cards = pageCards('designer', sections);
  const parts = cards.filter((card) => card.section !== 'car');
  return [...cards.filter((card) => card.section === 'car').map((card) => ({ ...card, way: buildWay(parts) })), ...parts];
}

/**
 * The sections' tools: pages beside a catalogue that walk their own list, such as the oil on track. The page a section
 * opens on has the section's own card already (the comparison of the tyres).
 */
export function toolCards(sections: readonly SectionEntry[] = SECTIONS): HomeCard[] {
  return pageCards('tool', sections).filter(({ section, page }) => sections.find((entry) => entry.id === section)?.pages?.[0]?.key !== page);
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
    { id: 'civic-type-r-fk8', name: 'Honda Civic Type R (FK8)', years: '2017–2021', engine: 'front', drive: 'fwd', body: CAR_BODY_SHAPE['civic-type-r-fk8'], line: t('2.0 турбо, рядна четвірка · механіка · передній привід') },
    { id: 'porsche-911-carrera-t-992', name: 'Porsche 911 Carrera T (992)', years: '2022–2024', engine: 'rear', drive: 'rwd', body: CAR_BODY_SHAPE['porsche-911-carrera-t-992'], line: t('3.0 бітурбо, опозитна шістка · механіка · задній привід') },
    { id: 'porsche-718-cayman-gt4', name: 'Porsche 718 Cayman GT4', years: '2020–2024', engine: 'mid', drive: 'rwd', body: CAR_BODY_SHAPE['porsche-718-cayman-gt4'], line: t('4.0, опозитна шістка · PDK · задній привід') },
    { id: 'bmw-m3-e30', name: 'BMW M3 (E30)', years: '1986–1989', engine: 'front', drive: 'rwd', body: CAR_BODY_SHAPE['bmw-m3-e30'], line: t('2.3, рядна четвірка · механіка · задній привід') },
    { id: 'subaru-wrx-sti-va', name: 'Subaru WRX STI', years: '2014–2021', engine: 'front', drive: 'awd', body: CAR_BODY_SHAPE['subaru-wrx-sti-va'], line: t('2.5 турбо, опозитна четвірка · механіка · повний привід') },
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
  // Every car with pages for its parts is on the overview now; a new one waits here until its systems all have models.
  return [];
}

export interface Demo {
  title: string;
  href: string;
}

/** Pages at their most telling, to try at once. The route for a beginner is the page's main button, so it is not here. */
export function demos(): Demo[] {
  return [
    { title: t('Чому хрестовий V8 не трясе'), href: '#/engines/v8-cross?l=forces' },
    { title: t('Макферсон на перешкоді'), href: '#/suspensions/macpherson?s=bump' },
    { title: t('BMW M3 E30: коробка в авто'), href: '#/gearboxes/manual-rwd?m=drive' },
    { title: t('Олива на сліках'), href: '#/sump?t=slick' },
    { title: t('Коло на Porsche 911'), href: '#/car/porsche-911-carrera-t-992?m=lap' },
  ];
}
