// The last step of «How a car works» on its card: one control that puts another car on the stage, a sentence about where
// the engine of the car shown stands and which wheels it drives, and the doors into the whole catalogues, each with its
// number. The sentence comes from the car's record (standsWords), so a car changed in the data changes its words. Without
// the DOM and the 3D: whole-car.ts puts the cars on the stage, page.ts wires the card, tests/how-whole.test.ts walks both.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { SectionId } from '../../shell/routes.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { addressOpen, allHref, esc, fromStep } from './others.ts';
import { HOW_CAR } from './steps.ts';
import type { CarId } from '../../data/ids.ts';

/** The cars of the last step under the names people call them by: the route's own, one with its engine behind, one that pulls. */
export const WHOLE_CARS: ReadonlyArray<{ id: CarId; name: string }> = [
  { id: HOW_CAR, name: 'BMW M3' },
  { id: 'porsche-911-carrera-t-992', name: 'Porsche 911' },
  { id: 'civic-type-r-fk8', name: 'Honda Civic' },
];

/** The step's control: which car stands there. */
export const wholeHtml = (shown: string): string =>
  `<div class="how-control how-whole">
        <div class="segmented" role="group" aria-label="${esc(t('Постав інше авто'))}" data-act="car">${WHOLE_CARS.map(({ id, name }) => `<button type="button" data-v="${id}" aria-pressed="${id === shown}">${name}</button>`).join('')}</div>
        <p class="how-stands" role="status"></p>
      </div>`;

const WHERE: Record<CarRecord['mount']['position'], Record<CarRecord['mount']['axis'], () => string>> = {
  front: { longitudinal: () => t('спереду вздовж авто'), transverse: () => t('спереду впоперек') },
  mid: { longitudinal: () => t('посередині вздовж авто'), transverse: () => t('посередині впоперек') },
  rear: { longitudinal: () => t('ззаду вздовж авто'), transverse: () => t('ззаду впоперек') },
};
const WHEELS: Record<CarRecord['drive'], () => string> = {
  fwd: () => t('на передні колеса'),
  rwd: () => t('на задні колеса'),
  awd: () => t('на всі чотири колеса'),
};

/** Where a car's engine stands and which wheels the force goes to, in one sentence from its record. */
export const standsWords = (car: Pick<CarRecord, 'name' | 'mount' | 'drive'>): string =>
  t('{car}: двигун стоїть {where}, а сила йде {wheels}.', { car: car.name, where: WHERE[car.mount.position][car.mount.axis](), wheels: WHEELS[car.drive]() });

/** The sections behind the doors with a number, in the order the route met their parts. */
export const DOOR_SECTIONS = ['engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'] as const satisfies readonly SectionId[];
export type DoorSection = (typeof DOOR_SECTIONS)[number];

const DOOR_NAMES: Record<DoorSection, () => string> = {
  engines: () => t('Двигуни'),
  gearboxes: () => t('Коробки'),
  drivetrains: () => t('Приводи'),
  suspensions: () => t('Підвіски'),
  tyres: () => t('Шини'),
  brakes: () => t('Гальма'),
};

/** 'Engines: 48'; without its number until the section's catalogue has come. */
export const doorLabel = (section: DoorSection, count: number | undefined): string =>
  count === undefined ? DOOR_NAMES[section]() : t('{section}: {count}', { section: DOOR_NAMES[section](), count: count.toLocaleString(numberLocale) });

export interface Door {
  readonly href: string;
  readonly label: string;
  /** The catalogue whose table the shell opens over the section's first page. */
  readonly table?: DoorSection;
  /** Where the door leads, for the page that changes it: its number comes later, and the overview goes by the car. */
  readonly id: DoorSection | 'overview';
}

/** The way into the overview of a car, and back to this step. */
export const overviewDoor = (car: CarId): string => fromStep(`#/car/${car}`, 'whole');

/** The doors now: a section still to come has none. The builder is not among them: it is a way on (onward.ts). `car`: the one on the stage, which its overview shows. */
export function doors(car: CarId, count: (section: DoorSection) => number | undefined, open: (hash: string) => boolean = addressOpen): Door[] {
  const tables = DOOR_SECTIONS.flatMap((section): Door[] => {
    const href = allHref(section, 'whole');
    return href && open(href) ? [{ href, label: doorLabel(section, count(section)), table: section, id: section }] : [];
  });
  const overview: Door = { href: overviewDoor(car), label: t('Огляд авто'), id: 'overview' };
  return open(overview.href) ? [...tables, overview] : tables;
}

/** The doors on the card, in place of the other steps' row «Other ways». Quiet: the numbers come after the card, a live region. */
export const doorsHtml = (car: CarId, count: (section: DoorSection) => number | undefined): string =>
  `<nav class="how-doors" aria-label="${esc(t('Каталоги й огляд авто'))}" aria-live="off">${doors(car, count)
    .map(({ href, label, table, id }) => `<a class="btn" href="${esc(href)}" data-door="${id}"${table ? ' data-table' : ''}>${esc(label)}</a>`)
    .join('')}</nav>`;
