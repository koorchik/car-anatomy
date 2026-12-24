// Cause and effect in the drivetrain designer, computed rather than written down (stage V9a): run the quasi-static
// model twice, as the design stands and with one control moved, and see which figures moved and how far. Numbers and ids
// only: the page writes them out. As in the site's other designers, a change under 1 % is not worth a line. No DOM, no
// text.

import { controlsOf, triesOf, type DesignValue } from './controls.ts';
import type { DesignKey, DrivelineDesign } from './design.ts';
import { editDesign } from './edit.ts';
import { evaluateDriveline, type DrivelinePerformance, type EvaluateOptions } from './evaluate.ts';

export const DRIVE_METRICS = ['dry100', 'snow100', 'dry5s', 'snow5s', 'ice', 'pull', 'crawl', 'gas', 'windup', 'clutchHold', 'clutchReady', 'clutchHeat', 'leadLoss', 'deadRadius', 'yaw', 'efficiency', 'mass', 'frontWeight'] as const;
export type DriveMetricId = (typeof DRIVE_METRICS)[number];

export interface DriveMetric {
  id: DriveMetricId;
  value: number;
  /** The change that counts as 100 % when changes are ranked; absent: the old value itself. A figure that may be zero has its own. */
  scale?: number;
}

/** The figures a control is judged by; a figure the design does not have is left out. @source drivetrains/numerics */
export function driveMetrics(p: DrivelinePerformance): DriveMetric[] {
  const { clutch, vectoring, windup } = p;
  const all: Array<DriveMetric | null> = [
    p.dry.toHundredS === null ? null : { id: 'dry100', value: p.dry.toHundredS },
    p.snow.toHundredS === null ? null : { id: 'snow100', value: p.snow.toHundredS },
    { id: 'dry5s', value: p.dry.at5sKmh },
    { id: 'snow5s', value: p.snow.at5sKmh },
    { id: 'ice', value: 100 * p.ice.grade, scale: 20 },
    { id: 'pull', value: p.pullG },
    p.crawlKmh === null ? null : { id: 'crawl', value: p.crawlKmh },
    { id: 'gas', value: (p.gas.understeerRad * 180) / Math.PI, scale: 2 },
    { id: 'windup', value: windup.wheelNm, scale: 1000 },
    clutch && { id: 'clutchHold', value: clutch.capacityNm },
    clutch && clutch.readyS !== null ? { id: 'clutchReady', value: clutch.readyS } : null,
    clutch && clutch.readyS !== null ? { id: 'clutchHeat', value: clutch.heatW, scale: 500 } : null,
    clutch && clutch.readyS !== null ? { id: 'leadLoss', value: clutch.tyreW, scale: 500 } : null,
    vectoring ? { id: 'deadRadius', value: Math.min(200, vectoring.dead?.to ?? 0), scale: 20 } : null,
    vectoring ? { id: 'yaw', value: vectoring.yawNm, scale: 1000 } : null,
    { id: 'efficiency', value: 100 * p.efficiency },
    { id: 'mass', value: p.car.massKg },
    { id: 'frontWeight', value: 100 * p.car.frontShare },
  ];
  return all.filter((m) => m !== null);
}

export interface DriveChange {
  id: DriveMetricId;
  from: number;
  to: number;
  /** Per cent of the old value or of the metric's scale, to rank by. */
  size: number;
}

/** Changes worth a line, the biggest first. */
export function changesOf(before: readonly DriveMetric[], after: readonly DriveMetric[]): DriveChange[] {
  return before
    .flatMap((m): DriveChange[] => {
      const other = after.find((x) => x.id === m.id);
      if (!other) return [];
      const size = (100 * Math.abs(other.value - m.value)) / (m.scale ?? Math.max(Math.abs(m.value), 1e-6));
      return size < 1 ? [] : [{ id: m.id, from: m.value, to: other.value, size }];
    })
    .sort((a, b) => b.size - a.size);
}

/** What moving one control would change, without moving it. */
export function previewChange(d: DrivelineDesign, key: DesignKey, value: DesignValue, o: EvaluateOptions = {}): DriveChange[] {
  const run = (x: DrivelineDesign): DriveMetric[] => driveMetrics(evaluateDriveline(x, o));
  return changesOf(run(d), run(editDesign(d, { [key]: value })));
}

export interface DriveCause {
  key: DesignKey;
  value: DesignValue;
  change: DriveChange;
}

/**
 * What moves one figure the most from where the design stands. It runs the model for every try, tens of milliseconds in
 * all, so it gives way after each control: drive it by next() from idle time.
 * @source drivetrains/numerics
 */
export function* causesPass(d: DrivelineDesign, metric: DriveMetricId, limit = 5, o: EvaluateOptions = {}): Generator<void, DriveCause[]> {
  const base = driveMetrics(evaluateDriveline(d, o));
  const found: DriveCause[] = [];
  for (const { key, only } of controlsOf(d)) {
    if (only) continue;
    let best: DriveCause | null = null;
    for (const value of triesOf(d, key)) {
      const change = changesOf(base, driveMetrics(evaluateDriveline(editDesign(d, { [key]: value }), o))).find((c) => c.id === metric);
      if (change && (!best || change.size > best.change.size)) best = { key, value, change };
    }
    if (best) found.push(best);
    yield;
  }
  return found.sort((a, b) => b.change.size - a.change.size).slice(0, limit);
}
