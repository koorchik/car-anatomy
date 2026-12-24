// The article's chart of the crank torque through one cycle at full load. A chunk of its own: the curve comes from the
// cylinder model (src/engine/cycle-torque.ts), which the catalogue does not need before the visitor reads that far.

import { engineDesign, engineFacts } from '../data/engines.ts';
import { FUELS } from '../designer/fuels.ts';
import { catalogueTorqueMap } from '../designer/torque-map.ts';
import { torqueCurve } from '../engine/cycle-torque.ts';
import { conditionsOf } from '../engine/pressure-table.ts';
import type { Engine } from '../engine/kinematics.ts';
import { t } from '../i18n/t.ts';
import type { JoulesPerKg } from '../shared/units.ts';
import { num } from './article-format.ts';

const curves = new Map<string, number[]>();

/** The engine at its published torque, on the fuel and mixture of its design. Counted once: it takes some cycles. */
function fullLoadCurve(engine: Engine): number[] {
  const { id } = engine.spec;
  let curve = curves.get(id);
  if (!curve) {
    const design = engineDesign(id);
    const facts = engineFacts(id);
    const petrol = design && !FUELS[design.fuel].diesel ? FUELS[design.fuel] : null;
    curve = torqueCurve(engine, {
      ...conditionsOf(catalogueTorqueMap(engine.spec)),
      nm: facts?.torqueNm,
      rpm: facts?.torqueRpm,
      lambda: design?.lambda,
      fuel: petrol ? { airPerFuel: petrol.afr, heat: (petrol.lhv * 1e6) as JoulesPerKg, octane: petrol.octane } : undefined,
    });
    curves.set(id, curve);
  }
  return curve;
}

function torqueHtml(engine: Engine): string {
  const curve = fullLoadCurve(engine);
  const w = 340;
  const h = 96;
  const pad = { l: 2, r: 2, t: 8, b: 16 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  let min = -1;
  let max = 2;
  for (let i = 0; i < curve.length; i++) {
    min = Math.min(min, curve[i]!);
    max = Math.max(max, curve[i]!);
  }
  const y = (v: number): number => pad.t + plotH - ((v - min) / (max - min)) * plotH;
  const x = (i: number): number => pad.l + (i / (curve.length - 1)) * plotW;
  const points: string[] = [];
  for (let i = 0; i < curve.length; i++) points.push(`${x(i).toFixed(1)},${y(curve[i]!).toFixed(1)}`);
  const zero = y(0);
  const mean = y(1);
  const cycleLabel = engine.isRotary ? t('1080° вала') : t('720° вала');
  const words = { peak: num(Math.max(...curve), 1), min: num(Math.min(...curve), 1) };
  const note = engine.isRotary
    ? t('Момент на валу за цикл, відносно середнього: пік {peak}, мінімум {min}. Повний газ, спрощена модель тиску в камері. Що рівніша лінія, то легший маховик потрібен двигуну.', words)
    : t('Момент на валу за цикл, відносно середнього: пік {peak}, мінімум {min}. Повний газ на обертах найбільшого моменту, тиск із моделі циліндра, без інерції поршнів. Що рівніша лінія, то легший маховик потрібен двигуну.', words);
  return `<svg viewBox="0 0 ${w} ${h}" class="torque-chart" role="img" aria-label="${t('Обертальний момент за цикл. Найбільше значення становить {max} середнього, найменше — {min}.', { max: words.peak, min: words.min })}">
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${zero}" y2="${zero}" class="axis" />
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${mean}" y2="${mean}" class="grid-dash" />
    <polyline points="${points.join(' ')}" class="torque-line" />
    <text x="${w - pad.r}" y="${mean - 4}" text-anchor="end" class="chart-label">${t('середнє')}</text>
    <text x="${pad.l}" y="${zero - 4}" class="chart-label">0</text>
    <text x="${pad.l}" y="${h - 3}" class="chart-label">0°</text>
    <text x="${w - pad.r}" y="${h - 3}" text-anchor="end" class="chart-label">${cycleLabel}</text>
  </svg>
  <p class="note">${note}</p>`;
}

/** Fills the article's place for the chart (articleHtml leaves it empty). */
export function drawTorque(slot: Element, engine: Engine): void {
  slot.innerHTML = torqueHtml(engine);
}
