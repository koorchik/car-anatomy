// What the page of the differential says before its 3D is here (SectionEntry.text): its name, the line under it and its
// article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carById } from '../../../data/cars.ts';
import { driveCarById } from '../../../data/drive-cars.ts';
import { unevenness } from '../../../drivetrain/cardan.ts';
import { DIFF_DEVICES, deviceDef, type DiffDevice } from '../../../drivetrain/diff-device.ts';
import { HELICAL_TBR_ESTIMATE } from '../../../drivetrain/final-drive.ts';
import { limitGradeOf, type LimitGrade } from '../../../drivetrain/limit-grade.ts';
import { propshaftLayout, propshaftPose } from '../../../drivetrain/propshaft-pose.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { allSources } from '../../../shared/stated.ts';
import { RAD_PER_DEG } from '../../../shared/units.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../../vehicle/car-systems.ts';
import { longitudinalSpec } from '../../../vehicle/longitudinal.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { differentialArticleHtml } from './article.ts';

export function differentialWords(): { title: string; sub: string; html: string } {
  const car = carById(DIFFERENTIAL_PAGE_CAR)!;
  const { driveline, finalDrive, differential, sources, secondary } = driveCarById(DIFFERENTIAL_PAGE_CAR)!;
  const prop = propshaftLayout(driveline.propshaft!.points);
  const rig = { chassis: longitudinalSpec(car), tyre: tyreFor(car), drive: 'rwd' as const };
  const limits = Object.fromEntries(DIFF_DEVICES.map((d) => [d, limitGradeOf(rig, deviceDef(d, differential))])) as Record<DiffDevice, LimitGrade>;
  return {
    title: t('Диференціал і кардан'),
    sub: t('задній міст {car}: головна передача {ratio}, дисковий самоблок', { car: car.name, ratio: finalDrive.ratio.toLocaleString(numberLocale, { maximumFractionDigits: 2, minimumFractionDigits: 2 }) }),
    html: differentialArticleHtml({
      car: { name: car.name, years: car.years.replace('-', '–') },
      finalDrive: { ratio: finalDrive.ratio, teeth: finalDrive.teeth },
      lockPct: 100 * (differential.kind === 'plate' ? (differential.lockDrive ?? 0) : 0),
      helicalTbr: HELICAL_TBR_ESTIMATE,
      limits: { open: 100 * limits.open.grade, plate: 100 * limits.plate.grade, helical: 100 * limits.helical.grade, locked: 100 * limits.locked.grade },
      propAnglesDeg: [prop.angles[0] / RAD_PER_DEG, prop.angles[1] / RAD_PER_DEG],
      propSwingPct: (100 * unevenness((th) => propshaftPose(prop, th).speeds[1])) / 2,
      sources: allSources({ sources, secondary: secondary ?? [] }),
    }),
  };
}

export function firstText(_route: Route): FirstText {
  const { title, sub, html } = differentialWords();
  return { title, sub, panel: { heading: t('Про міст'), tabs: false, note: modelNoteHtml(), html } };
}
