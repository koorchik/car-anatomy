// The words and numbers the drivetrains section writes in more than one place.

import type { DriveLayoutGroup, J1952 } from '../../data/drive-layouts.ts';
import type { LaunchLane, LimitedBy } from '../../drive-layout/launch-bound.ts';
import type { RaceRuns } from '../../drive-layout/launch-replay.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';

export const num = (v: number, digits = 0): string => (Number(v.toFixed(digits)) === 0 ? 0 : v).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** A lag in seconds: thousandths only where it has them, 0.1 s is "0.10" and 0.045 s "0.045". */
export const lagText = (s: number): string => num(s, Math.abs(s * 100 - Math.round(s * 100)) < 1e-6 ? 2 : 3);

/** With its sign: +1.2, −0.4, 0.0. */
export const signed = (v: number, digits = 1): string => {
  const r = Number(v.toFixed(digits));
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${num(Math.abs(r), digits)}`;
};

/** Two times nearer than this read the same even in hundredths, s. */
export const TIE_S = 0.005;

/** A difference of two times, s: tenths, but hundredths for one that tenths would call nothing. */
export const signedGap = (s: number): string => signed(s, Math.abs(s) < 0.05 && Math.abs(s) >= TIE_S ? 2 : 1);

/** How much sooner or later than the car's own drive a lane reaches 100 km/h, or in a word why there is no such figure. */
export function deltaText({ runs, deltaS, full }: Pick<RaceRuns, 'runs' | 'deltaS' | 'full'>, i: number): string {
  const { to100KmhS, overturned, spun } = runs[i]!;
  if (overturned) return t('перекид');
  if (spun) return t('розвернуло');
  if (to100KmhS === null) return full ? t('не дійшло') : t('не дійде');
  const d = deltaS[i];
  return d === null || d === undefined ? t('дійде') : t('{d} с', { d: signedGap(d) });
}

/** Beside the speeds up to which the all-wheel drive leads, on the comparison page and in the launch scene alike. */
export const closedFormNote = (): string => t('Це рахує проста формула: шини рівно на піку зчеплення, коробка ідеальна, потужність завжди найбільша. У заїзді двигун розкручується на кожній передачі заново, тож там прискорення зрівнюються на інших швидкостях.');

/** What broke a race off before its end, as sentences for the line under it; empty when every car drove on. */
export function brokenOff({ runs }: Pick<RaceRuns, 'runs'>): string[] {
  return [
    ...(runs.some((r) => r.overturned) ? [t('З таким центром мас одне з авто перекидається назад: далі його заїзду немає.')] : []),
    ...(runs.some((r) => r.spun) ? [t('Одне з авто під час розгону розвертає: далі його заїзду немає.')] : []),
  ];
}

/** Why the car's own drive has no 0–100 of these conditions in the full run; empty when it has one. */
export function ownShortText({ runs, full }: Pick<RaceRuns, 'runs' | 'full'>, own: number): string {
  const { to100KmhS, overturned, spun } = runs[own]!;
  if (!full || to100KmhS !== null) return '';
  if (overturned) return t('За вибраних умов авто з власним приводом перекидається назад і до 100 не розганяється.');
  return spun ? t('За вибраних умов авто з власним приводом під час розгону розвертає, і до 100 воно не розганяється.') : t('За вибраних умов авто з власним приводом за час заїзду до 100 не розігналося.');
}

export const pct = (share: number): string => num(100 * share);

/** A share of the weight as its record has it: 44, but 53.3 and 56.5. */
export const weightPct = (share: number): string => num(100 * share, Math.abs(100 * share - Math.round(100 * share)) < 0.05 ? 0 : 1);

/** The fixed split as front to rear, 41:59. */
export const splitLabel = (front: number): string => `${Math.round(100 * front)}:${100 - Math.round(100 * front)}`;

export const laneName = (lane: LaunchLane, splitFront: number): string =>
  ({
    fwd: () => t('Передній'),
    rwd: () => t('Задній'),
    split: () => t('Повний {split}', { split: splitLabel(splitFront) }),
    ideal: () => t('Повний ідеальний'),
  })[lane]();

export const limitWord = (by: LimitedBy): string =>
  ({
    front: () => t('передні шини'),
    rear: () => t('задні шини'),
    both: () => t('усі чотири разом'),
    lift: () => t('передок відривається'),
  })[by]();

export const surfaceName = (id: RoadSurfaceId): string =>
  ({
    dry: () => t('Сухо'),
    wet: () => t('Мокро'),
    snow: () => t('Сніг'),
    ice: () => t('Лід'),
  })[id]();

export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A label whose unit, its last word, stays whole when a narrow column wraps it: a line may break after the slash of m/s. */
export const unitWhole = (label: string): string => label.replace(/\S+$/, (unit) => `<span class="dlp-unit">${unit}</span>`);

/** Plain text whose km/h stays whole at the end of a line: a word joiner after the slash of a unit. */
export const unitsWhole = (text: string): string => text.replace(/(\p{L}\/)(?=\p{L})/gu, '$1\u2060');

/** The two groups of the section's navigation. */
export const groupName = (group: DriveLayoutGroup): string => (group === 'one-axle' ? t('Один ведучий міст') : t('Повний привід'));

/** A four-wheel drive's class by SAE J1952, as it stands under the layout's name: the class alone, for the text of its subclasses was not read. */
export const j1952Name = ({ cls }: J1952): string =>
  ({
    'part-time': () => t('клас J1952: part-time, другу вісь підключає водій'),
    'full-time': () => t('клас J1952: full-time, обидві осі тягнуть завжди'),
    'on-demand': () => t('клас J1952: on-demand, друга вісь за потреби'),
  })[cls]();
