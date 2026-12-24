// The table of all suspensions (suspensions plan, what each page has): every layout with a page, each with its glyph — the front view
// computed from the page's own corner, with the links, the wheel and the roll centre — and short numbers: the camber
// gained over 25 mm of bump, the roll centre's height and the unsprung mass of a corner; under them the page's cars. The
// shell's table (CatalogueTable) draws the cards.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import { DEG_PER_RAD, Metres } from '../../shared/units.ts';
import { carName, solidSpec, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { beamSpec } from '../../suspension-designer/beam-page.ts';
import { axleOf } from '../../suspension-designer/design.ts';
import { newBeamSample, TwistBeamAxle } from '../../suspension/beam-kinematics.ts';
import { SolidRig } from '../../suspension/solid-rig.ts';
import { beamRearSvg } from './beam-svg.ts';
import { solidFrontViewSvg } from './solid-front-view.ts';
import { Axle, newCornerSample } from '../../suspension/kinematics.ts';
import { POSE_SIZE } from '../../suspension/solve.ts';
import { tyreVertical } from '../../vehicle/tyre-data.ts';
import { frontViewSvg } from './front-view.ts';
import { choiceHref, endLabel, pageName } from './pages.ts';
import type { CatalogueCardData, CatalogueTableData } from '../../shell/catalogue.ts';

/** Height of every glyph's box, px (suspensions.css gives .susp-glyph the same), so the names under them line up. */
const GLYPH_H = 130;
// A typographic minus, as the rest of the page writes it.
const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};

/** A twist-beam page's glyph and numbers: the beam from behind, no camber gained when both wheels rise, its roll centre
 *  and the unsprung mass of a wheel. */
function beamCard(page: SuspensionPage): { glyph: string; camberDeg: number; rcM: number; unsprungKg: number } {
  const design = page.base.design!();
  const end = page.base.end;
  const { axle: spec } = beamSpec(design, end);
  const axle = new TwistBeamAxle(spec);
  const L = newBeamSample();
  const R = newBeamSample();
  // Both wheels 25 mm up: the camber gained in heave.
  axle.measureAt(Metres(0.025), Metres(0.025), 'left', L);
  const camberDeg = L.camber * DEG_PER_RAD;
  const rest = axle.measureAt(Metres(0), Metres(0), 'left', L);
  axle.measure(rest, 'right', R);
  const a = axleOf(design, end);
  const wheel = (s: typeof L) => ({ y: s.wheelY, z: s.wheelZ, camber: s.camber, cy: s.contactY, cz: s.contactZ });
  const B = spec.linkage.bush;
  const p = 1 - spec.linkage.shearCentre[0] / B[0];
  const glyph = beamRearSvg(
    { left: wheel(L), right: wheel(R), beam: [[B[1] + p * (L.wheelY - B[1]), B[2] + p * (L.wheelZ - B[2])], [-(B[1] + p * (L.wheelY - B[1])), B[2] + p * (L.wheelZ - B[2])]], rcM: L.rcHeight, radiusM: spec.wheelCentre[2], tyreWidthM: a.tyreWidthMm / 1000, trackM: spec.track },
    150,
    GLYPH_H,
  ).replace('class="susp-fv"', 'class="susp-fv susp-glyph"');
  return { glyph, camberDeg, rcM: L.rcHeight, unsprungKg: a.unsprungKg };
}

/** A solid-axle page's glyph and numbers: the axle from behind, no camber gained in heave, its roll centre and half
 *  the axle's unsprung mass a wheel. */
function solidCard(page: SuspensionPage): { glyph: string; camberDeg: number; rcM: number; unsprungKg: number } {
  const design = page.base.design!();
  const end = page.base.end;
  const spec = solidSpec(design, end);
  const out = new SolidRig(spec).solve({ rollRad: 0, heaveM: 0.025, bumpM: 0 });
  const a = axleOf(design, end);
  const rc = new SolidRig(spec).solve({ rollRad: 0, heaveM: 0, bumpM: 0 }).left.rcHeight;
  const glyph = solidFrontViewSvg(
    { spec, rcHeightM: rc, radiusM: spec.wheelCentre[2], tyreWidthM: a.tyreWidthMm / 1000 },
    { width: 150, height: GLYPH_H, className: 'susp-glyph', label: t('Вид ззаду: {name}', { name: pageName(page.id) }) },
  );
  return { glyph, camberDeg: out.left.camber * DEG_PER_RAD, rcM: rc, unsprungKg: a.unsprungKg };
}

/** A page's card: glyph, numbers, cars. Its corner is built here, so the table costs its pages only when opened. */
function cardOf(page: SuspensionPage): CatalogueCardData {
  if (page.beam) {
    const c = beamCard(page);
    return cardData(page, c.glyph, c.camberDeg, c.rcM, c.unsprungKg);
  }
  if (page.solid) {
    const c = solidCard(page);
    return cardData(page, c.glyph, c.camberDeg, c.rcM, c.unsprungKg);
  }
  const corner = page.base.corner();
  const axle = new Axle(corner.axle);
  const pose = new Float64Array(POSE_SIZE);
  const s = newCornerSample();
  axle.tablePose(Metres(0), pose);
  axle.measure(pose, Metres(0), Metres(0), s);
  const tyre = tyreVertical(corner.tyre);
  const radius = corner.tyreRadiusM ?? tyre.freeRadiusM;
  const glyph = frontViewSvg(
    { axle, pose, sample: s, rack: 0, radiusM: radius, tyreWidthM: corner.tyreSize ? corner.tyreSize.widthMm / 1000 : tyre.widthM },
    { width: 150, height: GLYPH_H, className: 'susp-glyph', label: t('Вид спереду: {name}', { name: pageName(page.id) }) },
  );
  return cardData(page, glyph, s.camberGain * 0.025 * DEG_PER_RAD, s.rcHeight, corner.unsprungKg);
}

function cardData(page: SuspensionPage, glyph: string, camberDeg: number, rcM: number, unsprungKg: number): CatalogueCardData {
  // The page's own corner first, then each car with the axle the page shows on it and its years: every one opens.
  return {
    id: page.id,
    href: choiceHref(page.id),
    title: pageName(page.id),
    glyph,
    numbers: [
      { label: t('Зміна розвалу за 25 мм стиску'), value: `${signed(camberDeg, 2)}°` },
      { label: t('Центр крену'), value: t('{value} мм', { value: fmt(rcM * 1000, 0) }) },
      { label: t('Непідресорена маса на колесо'), value: t('{value} кг', { value: fmt(unsprungKg, 0) }) },
    ],
    links: [
      { id: page.id, href: choiceHref(page.id), title: page.base.geometry === 'measured' ? t('Виміряна JTEKT') : t('Типова'), sub: endLabel(page.base.end) },
      ...page.cars.map((car) => ({ id: car.link.car, href: choiceHref(page.id, car.link.car), title: carName(car), sub: `${car.link.both ? t('Передня й задня підвіска') : endLabel(car.link.end)} · ${car.link.years}` })),
    ],
  };
}

/** How many choices the table has, for the button: each page's own corner and each of its cars. */
export const suspensionCount = (): number => SUSPENSION_PAGES.reduce((n, page) => n + 1 + page.cars.length, 0);

/** The table: a card for every page, with its own corner and its cars. */
export function allSuspensionsTable(): CatalogueTableData {
  return {
    intro: t('Кожна компоновка зі своїми реальними авто. Значок — вид спереду, обчислений з точок кріплення: ланки, колесо, лінія від плями контакту через миттєвий центр і центр крену на середині авто.'),
    banner: {
      href: '#/suspensions/designer',
      title: t('Сконструюй свою підвіску'),
      text: t('Обери компоновку осей, пружини, амортизатори й шини і подивись, як авто поводиться на дорозі.'),
    },
    cards: SUSPENSION_PAGES.map(cardOf),
    note: t('Цифри пораховано в проєктному положенні для геометрії самої сторінки (у Макферсона її виміряла JTEKT, в інших вона типова); для скручуваної балки й мостів зміну розвалу на стиску пораховано для обох коліс разом, а значок показує вісь ззаду.'),
  };
}
