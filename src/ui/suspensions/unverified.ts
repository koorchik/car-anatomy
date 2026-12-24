// What of a page car has no document, in the words of its article. The register lists every such figure of the design
// (src/data/stated/suspensions.ts), and most of them the page never prints: the typical points, springs, dampers and
// bars have a sentence of their own under the facts. Here are the rest.

import { t } from '../../i18n/t.ts';
import type { PageCar } from '../../suspension-designer/page-cars.ts';

type Word = (car: PageCar) => string | null;

const tyreSize: Word = () => t('розмір шин');
/** A whole scheme of links without a document stands in for one the designer has not, and the facts of the car say so. */
const oneOf = (car: PageCar, end: 'F' | 'R'): boolean => !['solidLateral', 'solidLinks'].every((key) => car.unverified.includes(`design.${key}${end}`));

/** By the field: a design's without «design.». Null where this car's article says it already, or has no such thing to say. */
const WORDS: Readonly<Record<string, Word>> = {
  kerbMassKg: () => t('маса'),
  frontShare: () => t('розподіл ваги між осями'),
  cgHeightMm: () => t('висота центра мас'),
  wheelbaseMm: () => t('колісна база'),
  trackMmF: () => t('колія спереду'),
  trackMmR: () => t('колія ззаду'),
  tyreWidthMmF: tyreSize,
  tyreWidthMmR: tyreSize,
  rimInF: tyreSize,
  rimInR: tyreSize,
  tyreAspectF: tyreSize,
  tyreAspectR: tyreSize,
  layoutF: (car) => (car.frontStandIn ? null : t('тип передньої підвіски')),
  layoutR: () => t('тип задньої підвіски'),
  kingpinOffsetMmF: () => t('плече осі повороту кулака'),
  // Asked only of a car whose rear dampers a document has upside down.
  strutDamperF: ({ design }) => (design.strutDamperR === 'inverted' ? t('чи перевернуті й передні амортизатори (у 3D вони звичайні)') : null),
  // A bar whose size is unknown is a typical one; that a car has none at all is another thing to know.
  barMmF: ({ design }) => (design.barMmF === 0 ? t('чи є передній стабілізатор') : null),
  barMmR: ({ design }) => (design.barMmR === 0 ? t('чи є задній стабілізатор') : null),
  brakeInboardR: ({ design }) => (design.brakeInboardR ? t('чи стоять задні гальма біля диференціала') : null),
  solidLateralF: (car) => (oneOf(car, 'F') ? t('що тримає передній міст упоперек') : null),
  solidLateralR: (car) => (oneOf(car, 'R') ? t('що тримає задній міст упоперек') : null),
  solidLinksF: (car) => (oneOf(car, 'F') ? t('тяги, що тримають передній міст уздовж') : null),
  solidLinksR: (car) => (oneOf(car, 'R') ? t('тяги, що тримають задній міст уздовж') : null),
  springNmmF: () => t('пружини'),
  springNmmR: () => t('пружини'),
  thirdSpringNmmF: () => t('треті пружини'),
  thirdSpringNmmR: () => t('треті пружини'),
};

/** Fields of the design the article does not print, by their names without the axle. */
const NOT_PRINTED: ReadonlySet<string> = new Set([
  // Where the engine sits and which wheels it drives nobody writes down as a thing to check.
  'engineAt', 'drive',
  // The typical points, springs, dampers and bars: the sentence under the facts.
  'kpiDeg', 'casterDeg', 'scrubMm', 'lowerArmMm', 'upperArmMm', 'upperAngleDeg', 'lowerPivotZMm', 'lowerBallZMm', 'upperBallZMm', 'svAngleDeg', 'tieRodZMm', 'tieRodDzMm', 'steerArmAhead',
  'pivotArmMm', 'pivotYMm', 'pivotDzMm', 'pivotSvDeg', 'sweepDeg', 'beamPos', 'shearDzMm', 'beamArmMm', 'beamBushInMm', 'beamBushDzMm', 'beamTorsionNmRad',
  'lowerLinkMm', 'upperLinkMm', 'linkAngleDeg', 'upperLinkAngleDeg', 'lateralZMm', 'rockerRatio', 'rockerProgressionDeg', 'diffOutputYMm', 'diffOutputDzMm',
  'camberDeg', 'toeDeg', 'springKind', 'damper', 'dampers', 'barWallMm', 'barArmMm', 'unsprungKg', 'knuckle', 'strutDamper', 'brakeInboard', 'finalDrive',
  // The rubber of old cars has a sentence of its own, and the steering a scene that says what is typical in it.
  'tyre', 'steeringGear', 'rackMmPerRev', 'variableRatio', 'boxRatio', 'dragLinkDeg', 'assist', 'ackermann', 'lockDeg',
]);

/** Each once, in the order of WORDS; a field that is neither there nor among the unprinted throws, so a new one finds its word. */
export function unverifiedWords(car: PageCar): string[] {
  const keys = new Set(car.unverified.map((path) => path.replace(/^design\./, '')));
  for (const key of keys) {
    if (!Object.hasOwn(WORDS, key) && !NOT_PRINTED.has(key) && !NOT_PRINTED.has(key.replace(/[FR]$/, ''))) throw new Error(`No word for the unverified field ${key}`);
  }
  const words = Object.entries(WORDS).flatMap(([key, word]) => (keys.has(key) ? [word(car)] : []));
  return [...new Set(words.filter((w): w is string => w !== null))];
}
