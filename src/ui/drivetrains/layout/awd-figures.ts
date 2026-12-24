// The left panel of a scene of a car with both axles driven: the load on each axle, how the torque divides between the
// axles and what the device between them does, and the four wheels side by side. Every scene of these pages writes it,
// each under ids of its own; what a scene shows besides (the powers) it adds itself.

import type { DrivelineGround } from '../../../drive-layout/driveline-frame.ts';
import type { OverlayFrame } from '../../../drive-layout/overlay-frame.ts';
import type { CentreMode } from '../../../drivetrain/awd-rig.ts';
import { t } from '../../../i18n/t.ts';
import { num, pct, signed } from '../words.ts';
import { loadRow, WHEEL_NAMES, WHEEL_SHORT, wheelLegend } from './flow-scene.ts';
import type { SceneHost } from './scene.ts';
import { RPM_PER_RAD_S } from '../../../shared/units.ts';

export interface FourFigures {
  frontN: number;
  rearN: number;
  restFrontN: number;
  restRearN: number;
  /** Torque in the shaft to each axle, N·m, and the speeds of the centre's outputs, rad/s. */
  frontNm: number;
  rearNm: number;
  frontOmega: number;
  rearOmega: number;
  /** What a coupling's plates can hold now, N·m; said only while a coupling stands between the axles. */
  couplingNm: number;
  /** What the clutches of the rear wheels may hold now, left and right, N·m, on a car that has them. */
  sideNm?: readonly [number, number] | null;
  /** How far each wheel's rim runs ahead of the road, m/s. */
  slip: ArrayLike<number>;
  /** Of the reductions in the hubs, 1 without them: the halfshafts carry the wheels' torque over it. */
  hubRatio: number;
}

/** Less than this in both shafts is no share to speak of, N·m: a car that only rolls still turns its gears and bearings. */
const LEAST_NM = 15;
/** And less than this in one of them is what a shaft nothing drives drags with, not the axles against each other. */
const DRAG_NM = 5;

const shaftRow = (p: string, axle: 'front' | 'rear', label: string): string =>
  `<div class="dlp-load"><span>${label}</span><b id="${p}-shaft-${axle}"></b><span class="dlp-load-bar dla-shaft-bar" aria-hidden="true"><i id="${p}-shaft-${axle}-bar"></i></span></div>`;

export const fourFiguresHtml = (p: string): string => `<h3>${t('Момент між осями')}</h3>
    <div class="dlp-loads">${shaftRow(p, 'front', t('До передньої'))}${shaftRow(p, 'rear', t('До задньої'))}</div>
    <p class="dl-note" id="${p}-shaft-text"></p>
    <h3>${t('Навантаження на осі')}</h3>
    <div class="dlp-loads">${loadRow('front', t('Передня'), p)}${loadRow('rear', t('Задня'), p)}</div>
    <h3>${t('Чотири колеса')}</h3>
    <table class="dl-table dlp-wheel-table dla-wheel-table">
      <thead><tr><th scope="col"></th>${WHEEL_SHORT.map((name, k) => `<th scope="col" title="${WHEEL_NAMES[k]!()}">${name()}</th>`).join('')}</tr></thead>
      <tbody>
        ${[
          ['nm', t('Момент, Н·м')],
          ['half', t('У піввісі, Н·м')],
          ['fx', t('Тяга, Н')],
          ['use', t('Від межі, %')],
          ['slip', t('Ковзання, м/с')],
        ]
          .map(([key, label]) => `<tr${key === 'half' ? ` id="${p}-half" hidden` : ''}><th scope="row">${label}</th>${[0, 1, 2, 3].map((k) => `<td id="${p}-${key}-${k}"></td>`).join('')}</tr>`)
          .join('')}
      </tbody>
    </table>
    ${wheelLegend()}`;

/** What the coupling holds, in a line: its lag shows here. */
const couplingText = (f: FourFigures, mode: CentreMode): string => (mode === 'coupling' ? ` ${t('Диски стиснуто на {nm} Н·м.', { nm: num(f.couplingNm) })}` : '');

/** What the torque does between the axles, in a line. */
export function shaftText(f: Pick<FourFigures, 'frontNm' | 'rearNm' | 'frontOmega' | 'rearOmega' | 'sideNm'>, mode: CentreMode): string {
  const both = Math.abs(f.frontNm) + Math.abs(f.rearNm);
  if (both < LEAST_NM) return t('Вали майже без моменту.');
  if (f.frontNm * f.rearNm < 0 && Math.min(Math.abs(f.frontNm), Math.abs(f.rearNm)) >= DRAG_NM) return t('Осі закручують вали одна проти одної: одна тягне, другу тягнуть.');
  const apart = Math.abs(f.frontOmega - f.rearOmega) * RPM_PER_RAD_S;
  const share = t('{f} : {r}', { f: pct(Math.abs(f.frontNm) / both), r: pct(Math.abs(f.rearNm) / both) });
  if (f.sideNm) return t('Поділ {share}. Муфти задніх коліс можуть утримати {left} Н·м ліворуч і {right} Н·м праворуч.', { share, left: num(f.sideNm[0]), right: num(f.sideNm[1]) });
  if (apart > 3) return t('Поділ {share}. Швидкості валів різняться на {n} об/хв.', { share, n: num(apart) });
  return mode === 'locked' || mode === 'coupling' ? t('Поділ {share}. Вали крутяться разом, тож поділ визначають шини.', { share }) : t('Поділ {share}. Вали крутяться однаково.', { share });
}

export function writeFourFigures(host: SceneHost, p: string, f: FourFigures, mode: CentreMode, overlay: OverlayFrame, grounds: readonly DrivelineGround[]): void {
  const { put } = host;
  const scaleN = 1.25 * (f.restFrontN + f.restRearN);
  const most = Math.max(200, Math.abs(f.frontNm) + Math.abs(f.rearNm));
  for (const [axle, now, rest, nm] of [
    ['front', f.frontN, f.restFrontN, f.frontNm],
    ['rear', f.rearN, f.restRearN, f.rearNm],
  ] as const) {
    put(`${p}-load-${axle}`, t('{n} кН', { n: num(now / 1000, 1) }));
    host.el(`${p}-load-${axle}-bar`).style.width = `${((100 * now) / scaleN).toFixed(1)}%`;
    host.el(`${p}-load-${axle}-tick`).style.left = `${((100 * rest) / scaleN).toFixed(1)}%`;
    put(`${p}-load-${axle}-note`, Math.abs(now - rest) < 50 ? t('як у спокої, {n} % ваги', { n: pct(rest / (f.restFrontN + f.restRearN)) }) : t('{d} кН проти спокою на рівному', { d: signed((now - rest) / 1000, 1) }));
    put(`${p}-shaft-${axle}`, t('{nm} Н·м', { nm: num(nm) }));
    host.el(`${p}-shaft-${axle}-bar`).style.width = `${((100 * Math.abs(nm)) / most).toFixed(1)}%`;
  }
  put(`${p}-shaft-text`, shaftText(f, mode) + couplingText(f, mode));
  host.el(`${p}-half`).hidden = f.hubRatio === 1;
  for (let k = 0; k < 4; k++) {
    const limit = overlay.dx[k]!;
    put(`${p}-nm-${k}`, num(overlay.shaftNm[k]! * f.hubRatio));
    put(`${p}-half-${k}`, num(overlay.shaftNm[k]!));
    put(`${p}-fx-${k}`, num(overlay.fx[k]!));
    put(`${p}-use-${k}`, limit > 1 && grounds[k] !== 'air' ? num(Math.min(100, (100 * Math.abs(overlay.fx[k]!)) / limit)) : '—');
    put(`${p}-slip-${k}`, num(f.slip[k]!, 1));
  }
}
