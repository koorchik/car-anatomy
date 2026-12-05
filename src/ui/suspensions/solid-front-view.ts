// A solid axle seen from behind as a drawing, for the table of all suspensions (stage P6b): the road, both wheels on
// the axle, the axle between them, what holds it across (the Panhard rod, Watt's rods, the leaves' seats) and the roll
// centre on the car's centre line. The same classes as the corners' front view (front-view.ts), so suspensions.css
// colours it. Returns SVG text and touches no DOM.

import type { AxleSpec, SolidAxleLinkage, Vec3 } from '../../suspension/spec.ts';
import { mirrorY } from '../../suspension/vec.ts';

type P = readonly [number, number];
const f = (v: number): string => (Math.round(v * 1000) / 1000).toString();

export interface SolidFrontViewInput {
  spec: AxleSpec<SolidAxleLinkage>;
  /** Roll centre above the road at design, m. */
  rcHeightM: number;
  /** Tyre's free radius and section width, m. */
  radiusM: number;
  tyreWidthM: number;
}

export function solidFrontViewSvg(input: SolidFrontViewInput, options: { width: number; height: number; className?: string; label: string }): string {
  const { spec, radiusM: R } = input;
  const [, yW, zW] = spec.wheelCentre;
  const halfW = input.tyreWidthM / 2;
  const yMax = yW + halfW + 0.06;
  const zTop = zW + R + 0.06;
  const zBottom = -0.06;
  const w = 2 * yMax;
  const h = zTop - zBottom;
  const px = Math.round(Math.min(options.width, (options.height * w) / h));
  const height = Math.round((px * h) / w);
  // Seen from behind, the car's left is on the left.
  const X = (y: number): number => ((yMax - y) / w) * px;
  const Y = (z: number): number => ((zTop - z) / h) * height;
  const yz = (p: Vec3): P => [p[1], p[2]];
  const line = (a: P, b: P, cls: string): string => `<line class="${cls}" x1="${f(X(a[0]))}" y1="${f(Y(a[1]))}" x2="${f(X(b[0]))}" y2="${f(Y(b[1]))}"/>`;
  const dot = (p: P, r: number, cls: string): string => `<circle class="${cls}" cx="${f(X(p[0]))}" cy="${f(Y(p[1]))}" r="${r}"/>`;
  const parts: string[] = [line([yMax, 0], [-yMax, 0], 'susp-fv-road'), line([0, zBottom], [0, zTop], 'susp-fv-centre')];
  for (const s of [1, -1]) {
    const y = s * yW;
    const quad: P[] = [[y - halfW, 0], [y + halfW, 0], [y + halfW, 2 * zW], [y - halfW, 2 * zW]];
    parts.push(`<polygon class="susp-fv-wheel" points="${quad.map((p) => `${f(X(p[0]))},${f(Y(p[1]))}`).join(' ')}"/>`);
  }
  const links: Array<[P, P, string]> = [[[yW, zW], [-yW, zW], 'arm']];
  const lat = spec.linkage.lateral;
  if (lat.kind === 'panhard') links.push([yz(lat.body), yz(lat.axle), 'rod']);
  if (lat.kind === 'watt') {
    const { pivotOnAxle: p, upperBody, lowerBody, centreLinkM: c } = lat.spec;
    const up: P = [p[1], p[2] + c / 2];
    const down: P = [p[1], p[2] - c / 2];
    links.push([up, down, 'strut'], [yz(upperBody), up, 'rod'], [yz(lowerBody), down, 'rod']);
  }
  if (lat.kind === 'leaf') for (const seat of [lat.spec.axleSeat, mirrorY(lat.spec.axleSeat)]) links.push([[seat[1], seat[2]], [seat[1], zW], 'strut']);
  const contact: P = [yW, 0];
  parts.push(line(contact, [0, input.rcHeightM], 'susp-fv-rc-line'));
  parts.push(dot([0, input.rcHeightM], 4.5, 'susp-fv-rc'));
  for (const [a, b, kind] of links) parts.push(line(a, b, `susp-fv-link susp-fv-${kind}`));
  for (const [a, b] of links.slice(1)) parts.push(dot(a, 2.4, 'susp-fv-joint'), dot(b, 2.4, 'susp-fv-joint'));
  return `<svg class="susp-fv ${options.className ?? ''}" viewBox="0 0 ${px} ${height}" width="${px}" height="${height}" role="img" aria-label="${options.label}">${parts.join('')}</svg>`;
}
