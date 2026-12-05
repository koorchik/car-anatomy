// The twist-beam page's drawings as SVG text: the roll centre against the beam's place and the axle from behind. They
// are apart from the scene (beam-scene.ts), which holds the beam's 3D model: the table of all suspensions draws the
// axle from behind too, and it comes with the section's catalogue, which the home page fetches for its counts without
// Three.js.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';

// A typographic minus, as the rest of the page writes it; no minus on a value that rounds to zero.
export const fmt = (v: number, digits: number): string =>
  (Math.abs(v) < 0.5 / 10 ** digits ? 0 : v).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** The roll centre curve and the axle from behind, as SVG text (no DOM, so a test can read it). */
export function beamChartSvg(curveMm: readonly number[], beamPos: number, wheelCentreMm: number, width: number, height: number): string {
  const pad = { l: 34, r: 8, t: 8, b: 22 };
  const top = Math.max(wheelCentreMm, ...curveMm) * 1.12;
  const x = (p: number): number => pad.l + p * (width - pad.l - pad.r);
  const y = (mm: number): number => height - pad.b - (Math.max(0, mm) / top) * (height - pad.t - pad.b);
  const pts = curveMm.map((mm, i) => `${x(i / (curveMm.length - 1)).toFixed(1)},${y(mm).toFixed(1)}`).join(' ');
  const at = Math.round(beamPos * (curveMm.length - 1));
  const rc = curveMm[Math.min(curveMm.length - 1, Math.max(0, at))]!;
  const ticks = [0, Math.round(top / 2 / 50) * 50, Math.floor(top / 50) * 50].filter((v, i, a) => a.indexOf(v) === i);
  return `<svg class="susp-fv susp-beam-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${t('Висота центра крену залежно від того, де балка з’єднує важелі')}">
    <line class="susp-fv-road" x1="${pad.l}" y1="${y(0)}" x2="${width - pad.r}" y2="${y(0)}" />
    ${ticks.map((v) => `<text class="susp-beam-tick" x="${pad.l - 4}" y="${y(v) + 3}" text-anchor="end">${fmt(v, 0)}</text>`).join('')}
    <line class="susp-beam-ref" x1="${pad.l}" y1="${y(wheelCentreMm)}" x2="${width - pad.r}" y2="${y(wheelCentreMm)}" />
    <text class="susp-beam-tick" x="${width - pad.r}" y="${y(wheelCentreMm) - 4}" text-anchor="end">${t('центр колеса')}</text>
    <polyline class="susp-beam-curve" points="${pts}" />
    <line class="susp-fv-rc-line" x1="${x(beamPos)}" y1="${y(0)}" x2="${x(beamPos)}" y2="${y(rc)}" />
    <circle class="susp-fv-rc" cx="${x(beamPos)}" cy="${y(rc)}" r="4.5" />
    <text class="susp-beam-tick" x="${pad.l}" y="${height - 6}">${t('біля опор')}</text>
    <text class="susp-beam-tick" x="${width - pad.r}" y="${height - 6}" text-anchor="end">${t('біля коліс')}</text>
  </svg>`;
}

/** One wheel as the rear view draws it, m: its centre, its camber (negative: top inward), its contact patch. */
export interface RearWheel {
  y: number;
  z: number;
  camber: number;
  cy: number;
  cz: number;
}

/** The axle from behind: the road, both wheels at their camber, the beam between the arms, the roll centre lines. */
export function beamRearSvg(
  input: { left: RearWheel; right: RearWheel; beam: [[number, number], [number, number]]; rcM: number; radiusM: number; tyreWidthM: number; trackM: number },
  width: number,
  height: number,
): string {
  const { left, right, radiusM: r, tyreWidthM: w } = input;
  const spanY = input.trackM / 2 + w;
  const spanZ = 2 * r + 0.12;
  const s = Math.min(width / (2 * spanY), height / spanZ);
  // From behind the car's left is on the left.
  const X = (y: number): number => width / 2 - y * s;
  const Y = (z: number): number => height - 6 - z * s;
  const wheel = (wh: RearWheel, side: 1 | -1): string => {
    // Up along the wheel's plane, top tilted inward for negative camber.
    const uy = side * Math.sin(wh.camber);
    const uz = Math.cos(wh.camber);
    // Across the wheel, outward.
    const ay = side * Math.cos(wh.camber);
    const az = -Math.sin(wh.camber);
    const corners = [
      [wh.y + uy * r - (ay * w) / 2, wh.z + uz * r - (az * w) / 2],
      [wh.y + uy * r + (ay * w) / 2, wh.z + uz * r + (az * w) / 2],
      [wh.y - uy * r + (ay * w) / 2, wh.z - uz * r + (az * w) / 2],
      [wh.y - uy * r - (ay * w) / 2, wh.z - uz * r - (az * w) / 2],
    ];
    return `<polygon class="susp-fv-wheel" points="${corners.map(([y, z]) => `${X(y!).toFixed(1)},${Y(z!).toFixed(1)}`).join(' ')}" />`;
  };
  const rcOn = Number.isFinite(input.rcM) && Math.abs(input.rcM) < 3;
  const [bl, br] = input.beam;
  return `<svg class="susp-fv" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${t('Вид ззаду: колеса, балка й центр крену')}">
    <line class="susp-fv-road" x1="0" y1="${Y(0)}" x2="${width}" y2="${Y(0)}" />
    <line class="susp-fv-centre" x1="${X(0)}" y1="${Y(0)}" x2="${X(0)}" y2="0" />
    ${wheel(left, 1)}${wheel(right, -1)}
    <line class="susp-fv-link" x1="${X(bl[0])}" y1="${Y(bl[1])}" x2="${X(br[0])}" y2="${Y(br[1])}" />
    ${rcOn ? `<line class="susp-fv-rc-line" x1="${X(left.cy)}" y1="${Y(left.cz)}" x2="${X(0)}" y2="${Y(input.rcM)}" /><line class="susp-fv-rc-line" x1="${X(right.cy)}" y1="${Y(right.cz)}" x2="${X(0)}" y2="${Y(input.rcM)}" /><circle class="susp-fv-rc" cx="${X(0)}" cy="${Y(input.rcM)}" r="3.5" />` : ''}
  </svg>`;
}
