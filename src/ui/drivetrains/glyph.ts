// A layout's small sketch for the table: the car from above, nose up, with its engine and the axles it drives.

import { outlineOf } from '../../data/drive-layouts.ts';
import type { CarBody, CarRecord } from '../../vehicle/car.ts';

const r1 = (v: number): string => String(Math.round(v * 10) / 10);

/** A car without a mount has a motor on each axle it drives, and nothing between them. */
export function layoutGlyph(car: CarBody & Partial<Pick<CarRecord, 'mount'>>): string {
  const o = outlineOf(car);
  const k = 18;
  const w = o.widthM * k;
  const h = o.lengthM * k;
  const x = 4;
  const front = 3 + o.frontOverhangM * k;
  const rear = front + car.body.wheelbaseM * k;
  const mid = x + w / 2;
  const { mount } = car;
  const across = !mount || mount.axis === 'transverse';
  const [ew, eh] = across ? [13, 8] : [9, 12];
  const wheels = [front, rear].map((y) => [x - 1.5, x + w - 3.5].map((wx) => `<rect class="dl-g-wheel" x="${r1(wx)}" y="${r1(y - 6)}" width="5" height="12" rx="1.5"/>`).join('')).join('');
  const driven = [...(car.drive !== 'rwd' ? [front] : []), ...(car.drive !== 'fwd' ? [rear] : [])];
  const units = !mount ? driven : [mount.position === 'front' ? front + (across ? -2 : 3) : mount.position === 'mid' ? rear - 11 : rear + 9];
  const shafts = driven.map((y) => `<path class="dl-g-drive" d="${mount ? `M${r1(mid)} ${r1(units[0]!)}V${r1(y)}` : ''}M${r1(x + 1)} ${r1(y)}H${r1(x + w - 1)}"/>`).join('');
  const engines = units.map((y) => `<rect class="dl-g-engine" x="${r1(mid - ew / 2)}" y="${r1(y - eh / 2)}" width="${ew}" height="${eh}"/>`).join('');
  return `<svg class="dl-glyph" viewBox="0 0 ${r1(w + 8)} ${r1(h + 6)}" aria-hidden="true">${wheels}<rect class="dl-g-body" x="${x}" y="3" width="${r1(w)}" height="${r1(h)}" rx="9"/>${shafts}${engines}</svg>`;
}
