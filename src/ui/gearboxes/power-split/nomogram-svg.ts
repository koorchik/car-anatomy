// The nomogram of the power-split box (demonstration 13; research §12): the split set's lever with MG1 on the sun, the
// engine on the carrier and the ring, and the reduction set's lever mirrored onto the same ring column, with its carrier
// pinned at zero (bolted to the case) and MG2 on its sun. Columns stand at distances proportional to the teeth
// (nomogram.ts), speed is upward in rpm on one scale for all, so each set's three points lie on one straight line. The
// colours are the 3D model's (power-split-colors.ts). Optional arrows at MG1, the engine and MG2 show their torques,
// up toward positive speed: an arrow pointing the way its point lies from zero drives (a motor), one toward zero brakes
// (a generator). A point past the scale stands at its edge, hollow, while the levers keep their true slope (clipped to
// the plot), so the three points stay on one line; MG1's speed limit is marked on its column.

import type { SplitKinematics } from '../../../drivetrain/layouts/power-split.ts';
import { ENGINE_CARRIER, MG1_ROTOR, MG2_ROTOR, REDUCTION_CARRIER, RING } from '../../../drivetrain/layouts/power-split.ts';
import { levers } from '../../../drivetrain/nomogram.ts';
import { splitMemberSpeeds } from '../../../drivetrain/power-split-view.ts';
import type { Gearbox } from '../../../drivetrain/topology.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { POWER_SPLIT_COLORS } from '../../../scene/gearbox/power-split-colors.ts';
import { CrankRadPerS, RadPerS, RPM_PER_RAD_S } from '../../../shared/units.ts';

const W = 340;
const H = 300;
const TOP = 16;
const BOTTOM = 48;
const LEFT = 40;
const RIGHT = 14;
/** The speeds the scale holds, rpm: MG1 to its limit both ways, MG2 backward to its limit as the car goes forward. */
const RANGE: [number, number] = [-14000, 11000];

const num = (v: number): string => (Math.round(v) || 0).toLocaleString(numberLocale);

export interface NomogramInput {
  box: Gearbox;
  kin: SplitKinematics;
  engineRpm: number;
  /** The output's (differential case's) speed, rad/s. */
  outputOmega: number;
  /** Torques, N·m, and the most each gives, for the arrows; absent: no arrows. */
  torques?: { mg1: number; engine: number; mg2: number } | null;
  limits?: { mg1: number; engine: number; mg2: number };
  /** MG1's speed limit, rpm, marked on its column; absent: no mark. */
  mg1MaxRpm?: number;
}

interface Column {
  member: string;
  x: number;
  label: string;
  color: string;
}

/** The columns' places: the split lever on the left, the reduction lever mirrored to the right of the ring. */
export function nomogramColumns(box: Gearbox): Column[] {
  const all = levers(box);
  const split = all.find((l) => l.nodes[1].member === ENGINE_CARRIER);
  const reduction = all.find((l) => l.nodes[1].member === REDUCTION_CARRIER);
  if (!split || !reduction) throw new Error(`${box.spec.id}: the nomogram needs the split and the reduction set`);
  const w1 = (W - LEFT - RIGHT) * 0.6;
  const w2 = W - LEFT - RIGHT - w1;
  const xRing = LEFT + w1;
  return [
    { member: MG1_ROTOR, x: LEFT, label: 'MG1', color: POWER_SPLIT_COLORS.mg1 },
    { member: ENGINE_CARRIER, x: LEFT + w1 * split.nodes[1].pos, label: t('Двигун'), color: POWER_SPLIT_COLORS.engine },
    { member: RING, x: xRing, label: t('Коронна'), color: POWER_SPLIT_COLORS.ring },
    // Mirrored: the ring at the shared column, the held carrier (1 − pos) of the lever's width away, MG2 at its end.
    { member: REDUCTION_CARRIER, x: xRing + w2 * (1 - reduction.nodes[1].pos), label: t('Водило 2'), color: POWER_SPLIT_COLORS.held },
    { member: MG2_ROTOR, x: xRing + w2, label: 'MG2', color: POWER_SPLIT_COLORS.mg2 },
  ];
}

/** Height of a speed on the plot, px; unclamped, for the levers' slope. */
const yRaw = (rpm: number): number => TOP + ((RANGE[1] - rpm) / (RANGE[1] - RANGE[0])) * (H - TOP - BOTTOM);
const clampRpm = (rpm: number): number => Math.max(RANGE[0], Math.min(RANGE[1], rpm));
const y = (rpm: number): number => yRaw(clampRpm(rpm));

/** The diagram for the engine and the output at these speeds. */
export function powerSplitNomogramSvg(f: NomogramInput): string {
  const { box } = f;
  const cols = nomogramColumns(box);
  const speeds = splitMemberSpeeds(box, CrankRadPerS(f.engineRpm / RPM_PER_RAD_S), RadPerS(f.outputOmega)).map((w) => w * RPM_PER_RAD_S);
  const at = (member: string): number => speeds[box.members.indexOf(member)]!;
  let svg = `<svg class="nomogram gbp-nomogram-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Номограма швидкостей')}">`;
  svg += `<defs><clipPath id="gbp-nm-plot"><rect x="${LEFT - 6}" y="${y(RANGE[1])}" width="${W - RIGHT - LEFT + 10}" height="${y(RANGE[0]) - y(RANGE[1])}"/></clipPath></defs>`;
  // The scale: every 5000 rpm, zero stronger.
  for (let v = -10000; v <= 10000; v += 5000) {
    svg += `<line class="${v === 0 ? 'nm-zero' : 'nm-grid'}" x1="${LEFT - 6}" x2="${W - RIGHT + 4}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`;
    svg += `<text class="nm-axis" x="${LEFT - 9}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${v === 0 ? '0' : `${v / 1000}k`}</text>`;
  }
  svg += `<text class="nm-axis" x="4" y="${TOP - 4}">${t('об/хв')}</text>`;
  // Columns and their names; the held carrier is pinned at zero by the case.
  for (const c of cols) {
    svg += `<line class="nm-column" x1="${c.x.toFixed(1)}" x2="${c.x.toFixed(1)}" y1="${TOP}" y2="${H - BOTTOM + 4}"/>`;
    const row = c.member === ENGINE_CARRIER || c.member === REDUCTION_CARRIER ? 30 : 17;
    svg += `<text class="nm-label" x="${c.x.toFixed(1)}" y="${H - BOTTOM + row}" text-anchor="middle" fill="${c.color}">${c.label}</text>`;
  }
  const held = cols.find((c) => c.member === REDUCTION_CARRIER)!;
  const y0 = y(0);
  // The case under the held carrier: a bar with short hatches below it.
  let ground = `M${(held.x - 10).toFixed(1)} ${(y0 + 7).toFixed(1)}h20`;
  for (let i = 0; i < 5; i++) ground += `M${(held.x - 10 + 4 * i).toFixed(1)} ${(y0 + 10.5).toFixed(1)}l3-3.5`;
  svg += `<path class="nm-ground" d="${ground}"/>`;
  if (f.mg1MaxRpm !== undefined) {
    for (const v of [f.mg1MaxRpm, -f.mg1MaxRpm]) {
      if (v > RANGE[1] || v < RANGE[0]) continue;
      svg += `<line class="nm-limit" x1="${LEFT - 5}" x2="${LEFT + 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"><title>${t('Межа MG1: {rpm} об/хв', { rpm: num(Math.abs(v)) })}</title></line>`;
    }
  }
  // The two levers: straight lines through their three points, at their true slope even past the scale.
  const point = (member: string): [number, number] => [cols.find((c) => c.member === member)!.x, y(at(member))];
  const line = (a: string, b: string, cls: string): string => {
    const x1 = cols.find((c) => c.member === a)!.x;
    const x2 = cols.find((c) => c.member === b)!.x;
    return `<line class="${cls}" clip-path="url(#gbp-nm-plot)" x1="${x1.toFixed(1)}" y1="${yRaw(at(a)).toFixed(1)}" x2="${x2.toFixed(1)}" y2="${yRaw(at(b)).toFixed(1)}"/>`;
  };
  svg += line(MG1_ROTOR, RING, 'nm-lever');
  svg += line(RING, MG2_ROTOR, 'nm-lever nm-lever-2');
  // Torque arrows.
  if (f.torques && f.limits) {
    const arrow = (member: string, nm: number, most: number, color: string): void => {
      const share = Math.max(-1, Math.min(1, nm / Math.max(most, 1e-6)));
      if (Math.abs(share) < 0.04) return;
      const [x, yy] = point(member);
      const len = 12 + 30 * Math.abs(share);
      const dir = share > 0 ? -1 : 1;
      const tip = yy + dir * len;
      const xx = x + 9;
      svg += `<g class="nm-torque" stroke="${color}" fill="${color}"><line x1="${xx.toFixed(1)}" y1="${yy.toFixed(1)}" x2="${xx.toFixed(1)}" y2="${(tip - dir * 5).toFixed(1)}"/><path d="M${(xx - 4).toFixed(1)} ${(tip - dir * 6).toFixed(1)}L${xx.toFixed(1)} ${tip.toFixed(1)}L${(xx + 4).toFixed(1)} ${(tip - dir * 6).toFixed(1)}z"/></g>`;
    };
    arrow(MG1_ROTOR, f.torques.mg1, f.limits.mg1, POWER_SPLIT_COLORS.mg1);
    arrow(ENGINE_CARRIER, f.torques.engine, f.limits.engine, POWER_SPLIT_COLORS.engine);
    arrow(MG2_ROTOR, f.torques.mg2, f.limits.mg2, POWER_SPLIT_COLORS.mg2);
  }
  // The points and their speeds.
  for (const c of cols) {
    const [x, yy] = point(c.member);
    const off = clampRpm(at(c.member)) !== at(c.member);
    const paint = off ? `style="fill:none;stroke:${c.color};stroke-width:2"` : `fill="${c.color}"`;
    svg += `<circle class="nm-node${off ? ' nm-off' : ''}" cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="5" ${paint}><title>${c.label}: ${num(at(c.member))}</title></circle>`;
    if (c.member === REDUCTION_CARRIER) continue;
    const anchor = c.member === MG1_ROTOR ? 'start' : c.member === MG2_ROTOR ? 'end' : 'middle';
    const dx = c.member === MG1_ROTOR ? 8 : c.member === MG2_ROTOR ? -8 : 0;
    const above = yy > TOP + 14;
    svg += `<text class="nm-value" x="${(x + dx).toFixed(1)}" y="${(above ? yy - 9 : yy + 16).toFixed(1)}" text-anchor="${anchor}">${num(at(c.member))}</text>`;
  }
  return `${svg}</svg>`;
}
