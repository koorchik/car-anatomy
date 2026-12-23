// The article "About this car" beside the overview (the whole-car plan, what the visitor sees, item 6): the layout and why
// it is so, the facts of the record with its sources, what could not be verified, where else on the site this car is,
// and "Other layouts": the other cars of the overview with another layout. Every figure is the record's own.

import { carById } from '../../data/cars.ts';
import { BRAKE_PAGE_OF_CAR, DIFFERENTIAL_PAGE_CAR, LAYOUT_PAGE_OF_CAR } from '../../vehicle/car-systems.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { GEARBOX_PAGE_NAMES } from '../../data/gearbox-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { carLinks, type PageIndex } from '../../vehicle/links.ts';
import { sourceLinks } from '../source-links.ts';
import { layoutLine, summaryLine } from './markup.ts';
import { measuredOnNote } from './measured-on.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A suspension page's name, as the suspension pages name themselves. */
export const suspensionPageName = (page: string): string =>
  ({ macpherson: t('Стійка Макферсон'), 'double-wishbone': t('Подвійні поперечні важелі'), multilink: t('Багаторичажна підвіска'), 'semi-trailing': t('Косі важелі') })[page] ?? page;

/** Why the car is laid out as it is: a paragraph per layout. */
function layoutText(car: CarRecord): string {
  const { position, axis } = car.mount;
  if (position === 'front' && axis === 'transverse' && car.drive === 'fwd')
    return t('Двигун стоїть поперек над передніми колесами, коробка поруч із ним, а головна передача в тому самому картері, тож від коробки одразу йдуть піввісі. Увесь силовий агрегат уміщується між передніми колесами, тому салон виходить довгим при короткому кузові, а карданного вала й заднього моста немає зовсім. Плата за це — тіснота спереду: двигун із коробкою займають ширину, куди мали б повертатися колеса, тож кут повороту коліс обмежений. Передні колеса водночас тягнуть і кермують, тож потужне авто відчуває тягу на кермі.');
  if (position === 'front' && axis === 'longitudinal' && car.drive === 'awd')
    return t('Двигун стоїть уздовж спереду, перед передньою віссю, а коробка позаду нього. У картері коробки стоїть передня головна передача з диференціалом, а з хвоста коробки міжосьовий диференціал через кардан крутить задній міст. Тягнуть усі чотири колеса, тож на слизькій дорозі й на виході з повороту авто втрачає зчеплення пізніше, але три диференціали й кардан додають маси й тертя.');
  if (position === 'front' && axis === 'longitudinal')
    return t('Двигун стоїть уздовж спереду, коробка позаду нього, а кардан несе обертання до заднього моста. Так маса розподіляється між осями рівніше, а передні колеса лише кермують, але кардан забирає місце в салоні.');
  if (position === 'rear')
    return t('Двигун стоїть ззаду, за задньою віссю, а коробка перед ним. Вага над ведучими колесами дає добре зчеплення на розгоні, але перед легкий, і авто вимагає уважності на межі.');
  if (position === 'mid')
    return t('Двигун стоїть між салоном і задньою віссю. Найважча частина авто ближче до центра мас, тож авто легко повертає, але місця для людей і багажу менше.');
  return t('Компоновка авто: де стоїть двигун і які колеса він крутить.');
}

/** What an unverified path of the record names, for the article. */
const unverifiedName = (path: string): string =>
  ({
    years: t('роки випуску'),
    massKg: t('маса авто'),
    massBasis: t('що саме включає маса'),
    'mount.front': t('куди дивиться двигун'),
    'body.frontShare': t('розподіл ваги між осями'),
    'body.cgHeightM': t('висота центра мас'),
    'body.inertia': t('моменти інерції'),
    'tyre.size': t('розмір шин'),
    'aero.cd': t('коефіцієнт аеродинамічного опору'),
    'aero.areaM2': t('площа лобової проєкції'),
    'body.trackFrontM': t('колія спереду'),
    'body.trackRearM': t('колія ззаду'),
    'dimensions.widthM': t('ширина без дзеркал'),
    'dimensions.frontOverhangM': t('звис спереду'),
    'dimensions.rearOverhangM': t('звис ззаду'),
    'dimensions.groundClearanceM': t('дорожній просвіт'),
    'dimensions.profile': t('профіль кузова'),
    'packaging.crankFront': t('де стоїть двигун'),
    'packaging.bay': t('межі моторного відсіку'),
    'packaging.exhaustExit': t('де зріз вихлопу'),
    'packaging.exhaustExit.at': t('де зріз вихлопу'),
    'packaging.fuelTank': t('де бак'),
    'packaging.radiator': t('де радіатор'),
    'packaging.intercooler': t('де інтеркулер'),
    'packaging.intercooler.at': t('де інтеркулер'),
    'published.zeroTo100S': t('розгін 0–100 км/год'),
    'published.vmaxKmh': t('максимальна швидкість'),
    'published.vmaxLimited': t('чи обмежено максимальну швидкість'),
  })[path] ?? path;

/** The address of the page of a car's layout in the drivetrains section, or null while the car has none open. */
export function drivetrainHref(car: CarRecord, pages: PageIndex): string | null {
  const page = LAYOUT_PAGE_OF_CAR[car.id];
  return page && pages.has('drivetrains', page) ? `#/drivetrains/${page}` : null;
}

/** The link to that page, by which wheels the car drives. */
const DRIVE_LINK: Record<CarRecord['drive'], () => string> = {
  fwd: () => t('Привід: передній'),
  rwd: () => t('Привід: задній'),
  awd: () => t('Привід: повний'),
};

/**
 * A car with another layout: its overview, and from the words of its layout the page of that layout. The drive alone
 * would not do: three cars with driven rear wheels lead to three pages.
 */
function otherRow(car: CarRecord, pages: PageIndex): string {
  const href = drivetrainHref(car, pages);
  const line = summaryLine(car);
  const layout = layoutLine(car);
  // The line opens with the layout's words; the mass follows them.
  const summary = href ? `<a class="sibling" href="${href}">${layout}</a>${line.slice(layout.length)}` : line;
  return `<li><a class="sibling" href="#/car/${escapeHtml(car.id)}">${escapeHtml(car.name)}</a>: ${summary}</li>`;
}

/** The brakes' page that stands on this car, by its type of calliper: the page's own title. */
const BRAKE_LINK: Record<string, () => string> = {
  fixed: () => t('Гальма: нерухома скоба'),
  floating: () => t('Гальма: плаваюча скоба'),
};

/** The pages of this car in the sections, as links. */
export function sectionLinks(car: CarRecord, pages: PageIndex): string[] {
  // Behind the gearbox comes the page of the car's layout, with all that stands between the gearbox and the wheels
  // (stage V11a), and then the differential page, which has one car's rear axle and propshaft.
  const drive: string[] = [];
  const layout = drivetrainHref(car, pages);
  if (layout) drive.push(`<a class="sibling" href="${layout}">${DRIVE_LINK[car.drive]()}</a>`);
  if (car.id === DIFFERENTIAL_PAGE_CAR && pages.has('gearboxes', 'differential')) drive.push(`<a class="sibling" href="#/gearboxes/differential">${t('Задній міст і кардан')}</a>`);
  const links = carLinks(car, pages)
    .filter((link) => link.section !== 'car')
    .map((link) => {
      const text = {
        // A catalogue page without a variant (the WRX STI's b4) has no engine code: its example names the engine.
        engines: () => t('Двигун: {name}', { name: escapeHtml(engineFacts(car.engine)?.engineCode ?? engineById(car.engine)?.example ?? car.engine) }),
        sump: () => t('Олива на треку'),
        gearboxes: () => t('Коробка: {name}', { name: escapeHtml(GEARBOX_PAGE_NAMES[link.target] ?? link.target) }),
        suspensions: () => `${link.axles === 'both' ? t('Підвіска спереду й ззаду') : link.axles === 'front' ? t('Підвіска спереду') : t('Підвіска ззаду')}: ${escapeHtml(suspensionPageName(link.target))}`,
        drivetrains: () => '',
        brakes: () => '',
        car: () => '',
      }[link.section]();
      return `<a class="sibling" href="${escapeHtml(link.href)}">${text}</a>`;
    });
  // After the gearbox's link, or after the engine's and the oil's when the gearbox has no page of its own.
  const gearbox = links.findIndex((l) => l.includes('#/gearboxes/')) + 1;
  const after = gearbox > 0 ? gearbox : links.filter((l) => l.includes('#/engines/') || l.includes('#/sump/')).length;
  const page = BRAKE_PAGE_OF_CAR[car.id];
  const brakes = page && pages.has('brakes', page) ? [`<a class="sibling" href="#/brakes/${page}">${(BRAKE_LINK[page] ?? (() => t('Гальма')))()}</a>`] : [];
  return [...links.slice(0, after), ...drive, ...links.slice(after), ...brakes];
}

/** Over the article while a build is on the road: the article is the donor's, whatever stands in the build. */
export const buildNoteHtml = (): string =>
  `<p class="note">${t('На дорозі збірка, а ця стаття про авто, з якого її зроблено. Двигун, привід і маса збірки можуть бути інші: їх називає картка «Їзда» над сценою.')}</p>`;

export function carArticleHtml(car: CarRecord, pages: PageIndex): string {
  const rows: Array<[string, string]> = [[t('Компоновка'), summaryLine(car)]];
  rows.push([t('Роки'), escapeHtml(car.years)]);
  rows.push([t('Маса'), car.massBasis === 'kerb' ? t('{kg} кг, споряджена', { kg: num(car.massKg) }) : t('{kg} кг', { kg: num(car.massKg) })]);
  const d = car.dimensions;
  if (d) rows.push([t('Довжина, ширина, висота'), t('{l} × {w} × {h} мм', { l: num(d.lengthM * 1000), w: num(d.widthM * 1000), h: num(d.heightM * 1000) })]);
  rows.push([t('Колісна база'), t('{mm} мм', { mm: num(car.body.wheelbaseM * 1000) })]);
  rows.push([t('Шини'), escapeHtml(car.tyre.sizeRear ? `${car.tyre.size} / ${car.tyre.sizeRear}` : car.tyre.size)]);
  const facts = engineFacts(car.engine);
  if (facts?.powerHp) rows.push([t('Потужність'), t('{hp} к.с.', { hp: num(facts.powerHp) })]);
  const p = car.published;
  rows.push([t('Максимальна швидкість'), t('{kmh} км/год', { kmh: num(p.vmaxKmh) })]);
  if (p.zeroTo100S !== null) rows.push([t('Розгін 0–100 км/год'), t('{s} с', { s: num(p.zeroTo100S, 1) })]);
  const links = sectionLinks(car, pages);
  const others = OVERVIEW_CARS.map((id) => carById(id)!).filter((other) => other.id !== car.id && summaryLine(other) !== summaryLine(car));
  const measured = measuredOnNote(car);
  return `<h3>${escapeHtml(car.name)}</h3>
    <p class="lead">${layoutText(car)}</p>
    <dl class="figures">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p class="note">${t('Клацни систему на моделі або кнопку під назвою: камера наблизиться до неї, решта авто поблідне, а картка покаже її числа й поведе в її розділ саме з цим авто.')}</p>
    ${links.length ? `<h3>${t('Це авто в розділах')}</h3><ul class="car-links">${links.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}
    ${others.length ? `<h3>${t('Як ще буває')}</h3><ul class="car-links">${others.map((o) => otherRow(o, pages)).join('')}</ul>` : ''}
    <p class="note">${t('Точки компоновки (де стоять двигун, бак, радіатор, зріз вихлопу) і профіль кузова виробники здебільшого не публікують: їх оцінено за кресленнями й фотографіями.')}</p>
    ${measured ? `<p class="note">${escapeHtml(measured)}</p>` : ''}
    ${car.unverified.length ? `<p class="verify">${t('Не звірено: {list}.', { list: car.unverified.map(unverifiedName).join(', ') })}</p>` : ''}
    ${car.sources.length ? `<p class="note small">${t('Джерела: {list}.', { list: sourceLinks(car.sources) })}</p>` : ''}
    ${car.secondary.length ? `<p class="note small">${t('Преса, каталоги й енциклопедії: {list}.', { list: sourceLinks(car.secondary) })}</p>` : ''}`;
}
