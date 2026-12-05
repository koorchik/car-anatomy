// What the suspension designer says of its page to the shell's TitleBlock (stage U8, the plan of one layout): the h1,
// the line under it with the two layouts, the drive and the mass, then the character and the few figures that say
// most, and 'Put in the car' as the page's primary action when the visitor came from the car builder. The shell adds
// the Crumbs and ItemNav ('All suspensions: N') from the section's catalogue. Pure, so the tests read it in Node.

import { t } from '../../i18n/t.ts';
import type { PageAction, TitleState } from '../../shell/title-block.ts';
import type { ChassisPerformance } from '../../suspension/evaluate-chassis.ts';
import type { ChassisDesign } from '../../suspension-designer/design.ts';
import type { ChassisCharacter, ChassisDiagnostic } from '../../suspension-designer/diagnostics.ts';
import { fmt } from './charts.ts';
import { optionLabel } from './params.ts';

const DEG = 180 / Math.PI;
const G = 9.80665;

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** The design in a line: the two layouts, the drive, the mass. */
export function summaryOf(d: ChassisDesign): string {
  const drive = { fwd: t('передній привід'), rwd: t('задній привід'), awd: t('повний привід') }[d.drive];
  return `${optionLabel('layout', d.layoutF)} / ${optionLabel('layout', d.layoutR)} · ${drive} · ${t('{value} кг', { value: fmt(d.massKg, 0) })}`;
}

/** The character and the figures that say most, as the sub line's second row: markup. */
export function headlineHtml(perf: ChassisPerformance, character: ChassisCharacter, diagnoses: readonly ChassisDiagnostic[]): string {
  const fatal = diagnoses.filter((d) => d.severity === 'fatal').length;
  const warnings = diagnoses.filter((d) => d.severity === 'warning').length;
  const item = (label: string, value: string, cls = ''): string => `<span class="sd-hl${cls}"><small>${esc(label)}</small> ${esc(value)}</span>`;
  return [
    item(t('Характер'), character.label),
    item(t('Скідпед'), t('{value} g', { value: fmt(perf.skidpadAcc / G, 2) })),
    item(t('Недостатня'), t('{value}°/g', { value: fmt(perf.understeerPerG * DEG, 2) })),
    item(t('Частота F / R'), `${fmt(perf.axles[0].rideHz, 2)} / ${fmt(perf.axles[1].rideHz, 2)} ${t('Гц')}`),
    fatal ? item(t('Небезпечно'), String(fatal), ' sd-hl-fatal') : warnings ? item(t('Увага'), String(warnings), ' sd-hl-warn') : item(t('Діагнози'), t('чисто'), ' sd-hl-ok'),
  ].join('');
}

export interface DesignerTitleInput {
  design: ChassisDesign;
  perf: ChassisPerformance;
  character: ChassisCharacter;
  diagnoses: readonly ChassisDiagnostic[];
  /** The visitor came from the car builder (ret=car): the way back with this chassis is the page's main action. */
  inCar: boolean;
  putInCar: () => void;
}

/** The page's TitleState: the name, the line with the figures, and 'Put in the car' when it leads somewhere. */
export function designerTitle(input: DesignerTitleInput): TitleState {
  const sub = `<span class="sd-summary">${esc(summaryOf(input.design))}</span><span class="sd-headline">${headlineHtml(input.perf, input.character, input.diagnoses)}</span>`;
  const actions: PageAction[] = input.inCar ? [{ key: 'put-in-car', label: t('Поставити в авто'), primary: true, run: input.putInCar }] : [];
  return { title: t('Своя підвіска'), sub, actions };
}
