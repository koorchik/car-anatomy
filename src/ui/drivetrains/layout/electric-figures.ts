// The left panel of a scene of a car with a motor on each axle: how the program shares the thrust between the axles
// against the load they carry, the two motors and the four wheels side by side. Every scene of the page that drives the
// car (electric-flow-scene.ts, electric-timeline-scene.ts) writes it, each under ids of its own.

import type { ElectricReadings } from '../../../drive-layout/electric-flow.ts';
import type { DrivelineGround } from '../../../drive-layout/driveline-frame.ts';
import type { SplitMode } from '../../../drivetrain/control/motors.ts';
import type { OverlayFrame } from '../../../drive-layout/overlay-frame.ts';
import { t } from '../../../i18n/t.ts';
import { num, pct, signed } from '../words.ts';
import { loadRow, WHEEL_NAMES, WHEEL_SHORT, wheelLegend } from './flow-scene.ts';
import type { SceneHost } from './scene.ts';

/** The two shares a visitor compares: which part of the load and which part of the thrust the front axle has. */
const shareRow = (p: string, id: 'load' | 'thrust', label: string): string =>
  `<div class="dlp-load"><span>${label}</span><b id="${p}-share-${id}"></b><span class="dlp-load-bar ${id === 'thrust' ? 'dla-shaft-bar' : ''}" aria-hidden="true"><i id="${p}-share-${id}-bar"></i></span></div>`;

export const electricFiguresHtml = (p: string): string => `<h3>${t('Частка передньої осі')}</h3>
    <div class="dlp-loads">${shareRow(p, 'load', t('Навантаження'))}${shareRow(p, 'thrust', t('Сила'))}</div>
    <p class="dl-note" id="${p}-share-text"></p>
    <h3>${t('Мотори')}</h3>
    <table class="dl-table dle-motors">
      <thead><tr><th scope="col"></th><th scope="col">${t('Передній')}</th><th scope="col">${t('Задній')}</th></tr></thead>
      <tbody>${[
        ['nm', t('Момент, Н·м')],
        ['rpm', t('Оберти, об/хв')],
        ['kw', t('Потужність, кВт')],
      ]
        .map(([key, label]) => `<tr><th scope="row">${label}</th><td id="${p}-m-${key}-front"></td><td id="${p}-m-${key}-rear"></td></tr>`)
        .join('')}</tbody>
    </table>
    <h3>${t('Навантаження на осі')}</h3>
    <div class="dlp-loads">${loadRow('front', t('Передня'), p)}${loadRow('rear', t('Задня'), p)}</div>
    <h3>${t('Чотири колеса')}</h3>
    <table class="dl-table dlp-wheel-table dla-wheel-table">
      <thead><tr><th scope="col"></th>${WHEEL_SHORT.map((name, k) => `<th scope="col" title="${WHEEL_NAMES[k]!()}">${name()}</th>`).join('')}</tr></thead>
      <tbody>
        ${[
          ['nm', t('Момент, Н·м')],
          ['fx', t('Тяга, Н')],
          ['use', t('Від межі, %')],
          ['slip', t('Ковзання, м/с')],
        ]
          .map(([key, label]) => `<tr><th scope="row">${label}</th>${[0, 1, 2, 3].map((k) => `<td id="${p}-${key}-${k}"></td>`).join('')}</tr>`)
          .join('')}
      </tbody>
    </table>
    ${wheelLegend()}`;

/** Why the thrust is shared as it is now. */
export function shareText(r: ElectricReadings, mode: SplitMode): string {
  if (Number.isNaN(r.share)) return t('Мотори майже без моменту.');
  const limited = r.front.limiting || r.rear.limiting;
  if (mode !== 'load') return limited ? t('Поділ заданий, і те, чого не тримає одна вісь, друга не бере.') : t('Поділ заданий і не зважає на навантаження.');
  if (limited) return t('Вісь, що ковзає, отримує рівно стільки, скільки тримає, а решту бере друга.');
  if (r.front.full || r.rear.full) return t('Один мотор уже дає все, що може, решту бере другий.');
  return t('Сила йде за навантаженням: обидві осі наближаються до межі шин одночасно.');
}

export function writeElectricFigures(host: SceneHost, p: string, r: ElectricReadings, mode: SplitMode, slip: ArrayLike<number>, overlay: OverlayFrame, grounds: readonly DrivelineGround[]): void {
  const { put } = host;
  for (const [id, share] of [
    ['load', r.loadShare],
    ['thrust', r.share],
  ] as const) {
    put(`${p}-share-${id}`, Number.isNaN(share) ? '—' : t('{n} %', { n: pct(share) }));
    host.el(`${p}-share-${id}-bar`).style.width = `${(100 * Math.max(0, Math.min(1, Number.isNaN(share) ? 0 : share))).toFixed(1)}%`;
  }
  put(`${p}-share-text`, shareText(r, mode));
  for (const axle of ['front', 'rear'] as const) {
    const m = r[axle];
    put(`${p}-m-nm-${axle}`, num(m.nm));
    put(`${p}-m-rpm-${axle}`, num(m.rpm));
    put(`${p}-m-kw-${axle}`, num(m.powerW / 1000, Math.abs(m.powerW) < 9950 ? 1 : 0));
  }
  const scaleN = 1.25 * (r.restFrontN + r.restRearN);
  for (const [axle, now, rest] of [
    ['front', r.frontN, r.restFrontN],
    ['rear', r.rearN, r.restRearN],
  ] as const) {
    put(`${p}-load-${axle}`, t('{n} кН', { n: num(now / 1000, 1) }));
    host.el(`${p}-load-${axle}-bar`).style.width = `${((100 * now) / scaleN).toFixed(1)}%`;
    host.el(`${p}-load-${axle}-tick`).style.left = `${((100 * rest) / scaleN).toFixed(1)}%`;
    put(`${p}-load-${axle}-note`, Math.abs(now - rest) < 50 ? t('як у спокої, {n} % ваги', { n: pct(rest / (r.restFrontN + r.restRearN)) }) : t('{d} кН проти спокою на рівному', { d: signed((now - rest) / 1000, 1) }));
  }
  for (let k = 0; k < 4; k++) {
    const limit = overlay.dx[k]!;
    put(`${p}-nm-${k}`, num(overlay.shaftNm[k]!));
    put(`${p}-fx-${k}`, num(overlay.fx[k]!));
    put(`${p}-use-${k}`, limit > 1 && grounds[k] !== 'air' ? num(Math.min(100, (100 * Math.abs(overlay.fx[k]!)) / limit)) : '—');
    put(`${p}-slip-${k}`, num(slip[k]!, 1));
  }
}
