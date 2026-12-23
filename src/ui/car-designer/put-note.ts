// What the builder says after "Put in the car" in a unit's designer, read from the build the models resolved and not
// from what was sent: a gearbox the car cannot take is refused, a unit the catalogue has is the catalogue's, and what a
// designer lets the visitor change but the car owns stays the car's.

import { noteText } from '../../car-designer/diagnostics.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { gearboxEngine } from '../../car-designer/routes.ts';
import type { CarUnit } from '../../car-designer/store.ts';
import { t } from '../../i18n/t.ts';
import { axleOf, type AxleEnd, type ChassisDesign } from '../../suspension-designer/design.ts';
import { cgHeightM } from '../../vehicle/car.ts';
import { AIR_DENSITY } from '../../vehicle/constants.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';

/** The figures a put note reads. */
export type PutPerformance = Pick<CarPerformance, 'build' | 'notes' | 'car' | 'donor' | 'engine' | 'massKg' | 'vehicle'>;

/** A box or an engine changed since moves the mass and the balance by less than this; a slider, by more. */
const MASS_SHARE = 0.01;
const SHARE = 0.01;
const HEIGHT_MM = 15;

const onSize = (d: ChassisDesign, end: AxleEnd, size: string): boolean => {
  const a = axleOf(d, end);
  const s = parseTyreSize(size);
  return Math.abs(a.tyreWidthMm - s.widthMm) < 0.01 && Math.abs(a.tyreAspect - s.aspect) < 0.01 && a.rimIn === s.rimIn;
};

/** What the unit's design says of the car that this build's car does not take. */
export function leftWithCar(p: PutPerformance, unit: CarUnit): string[] {
  if ('engine' in unit) return [];
  const { car } = p;
  const out: string[] = [];
  const d = 'gearbox' in unit ? unit.gearbox : unit.suspension;
  const moved = Math.abs(d.massKg / p.massKg - 1) > MASS_SHARE || Math.abs(d.frontShare - p.car.body.frontShare) > SHARE;
  if (moved || ('suspension' in unit && Math.abs(unit.suspension.cgHeightMm - cgHeightM(car) * 1000) > HEIGHT_MM)) out.push(t('маса й розподіл ваги'));
  if ('gearbox' in unit) {
    const g = unit.gearbox;
    const driven = car.drive === 'fwd' ? car.tyre.size : (car.tyre.sizeRear ?? car.tyre.size);
    const [a, b] = [parseTyreSize(g.tyreSize), parseTyreSize(driven)];
    if (g.tyre !== car.tyre.id || a.widthMm !== b.widthMm || a.aspect !== b.aspect || a.rimIn !== b.rimIn) out.push(t('шини'));
    if (Math.abs((g.cdA * AIR_DENSITY) / 2 / p.vehicle.roadLoad.c - 1) > SHARE) out.push(t('опір повітря'));
    if (g.engine !== gearboxEngine(p)) out.push(t('двигун'));
  } else {
    const s = unit.suspension;
    if (s.tyre !== car.tyre.id || !onSize(s, 'F', car.tyre.size) || !onSize(s, 'R', car.tyre.sizeRear ?? car.tyre.size)) out.push(t('шини'));
    if (Math.abs(s.wheelbaseMm / 1000 - car.body.wheelbaseM) > 0.001) out.push(t('колісна база'));
    if (s.drive !== car.drive) out.push(t('привід'));
  }
  return out;
}

/** The note over the parameters once the build with the unit has its figures. */
export function putNote(p: PutPerformance, unit: CarUnit): string {
  const refused = 'gearbox' in unit ? p.notes.find((n) => n.id === 'gearbox-type' || n.id === 'gearbox-axis' || n.id === 'gearbox') : undefined;
  if (refused) return noteText(refused).text;
  const held = 'engine' in unit ? p.build.engine : 'gearbox' in unit ? p.build.gearbox : p.build.suspension;
  const put =
    !held || !('design' in held)
      ? t('Вузол із конструктора такий самий, як у каталозі, тож в авто стоїть каталожний.')
      : 'engine' in unit
        ? t('В авто стоїть двигун із конструктора.')
        : 'gearbox' in unit
          ? t('В авто стоїть коробка з конструктора.')
          : t('В авто стоїть підвіска з конструктора.');
  const left = leftWithCar(p, unit);
  return left.length ? `${put} ${t('Не взято з конструктора, бо належить авто: {list}.', { list: left.join(', ') })}` : put;
}
