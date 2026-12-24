// The figures of a design as the page writes them (stage V9b): the rows of the table, the changes under a control, and
// what waits for the site's own 0–100 km/h. The rule of one figure per car (drivetrains plan, decision 18): the donor as
// made shows the site's time, a design that time times the model's ratio, and until the site's time is known the page
// shows no time on a dry road at all. Pure.

import { changesOf, driveMetrics, type DriveChange, type DriveMetric, type DriveMetricId, DRIVE_METRICS } from '../../../drive-layout/designer/sensitivity.ts';
import type { DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import { esc, num } from '../words.ts';
import { METRICS, metricText } from './words.ts';
import type { Seconds } from '../../../shared/units.ts';

/** The site's 0–100 of the donor: undefined while it is worked out, null for a car that does not get there. */
export type SiteTime = Seconds | null | undefined;

/** The figures that may be shown while the site's time is not here yet. */
export const shownMetrics = (p: DrivelinePerformance, site: SiteTime): DriveMetric[] => driveMetrics(p).filter((m) => site !== undefined || m.id !== 'dry100');

export interface FigureRow {
  id: DriveMetricId;
  name: string;
  /** The design's figure, the compared design's; null: it has none. */
  now: string | null;
  was: string | null;
  /** The figure moved by a hundredth or more. */
  moved: boolean;
}

/** The table's rows: every figure the design or the compared one has, in the model's order. */
export function figureRows(now: readonly DriveMetric[], was: readonly DriveMetric[] | null): FigureRow[] {
  const text = (list: readonly DriveMetric[] | null, id: DriveMetricId): string | null => {
    const m = list?.find((x) => x.id === id);
    return m ? metricText(id, m.value) : null;
  };
  const moved = new Set(was ? readChanges(was, now).map((c) => c.id) : []);
  return DRIVE_METRICS.flatMap((id): FigureRow[] => {
    const row = { id, name: METRICS[id].name, now: text(now, id), was: text(was, id) };
    if (row.now === null && row.was === null) return [];
    return [{ ...row, moved: moved.has(id) || (was !== null && (row.now === null) !== (row.was === null)) }];
  });
}

/** 'better', 'worse' or neither, for the colour of a change. */
export function changeTone({ id, from, to }: Pick<DriveChange, 'id' | 'from' | 'to'>): 'better' | 'worse' | null {
  const { more } = METRICS[id];
  return more === null || from === to ? null : to > from === more ? 'better' : 'worse';
}

/** The changes a visitor can read: a figure that moved by less than its last digit has not moved. */
export const readChanges = (before: readonly DriveMetric[], after: readonly DriveMetric[]): DriveChange[] =>
  changesOf(before, after).filter(({ id, from, to }) => metricText(id, from) !== metricText(id, to));

/** From one figure to another, the unit said once. */
export const changeText = ({ id, from, to }: DriveChange): string => `${num(from, METRICS[id].digits)} → ${metricText(id, to)}`;

/** The changes a control made, biggest first: markup. */
export const effectsHtml = (changes: readonly DriveChange[], limit = 5): string =>
  `<ul class="dld-effects">${changes
    .slice(0, limit)
    .map((c) => `<li><span>${esc(METRICS[c.id].name)}</span> <b data-tone="${changeTone(c) ?? ''}">${esc(changeText(c))}</b></li>`)
    .join('')}</ul>`;
