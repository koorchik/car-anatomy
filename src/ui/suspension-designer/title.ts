// What the suspension designer says of its page to the shell's TitleBlock (stage U8, the plan of one layout): the h1,
// the line under it with the two layouts, the drive and the mass, then the character and the few figures that say
// most, and 'Put in the car' as the page's primary action when the visitor came from the car builder. The shell adds
// the Crumbs and ItemNav ('All suspensions: N') from the section's catalogue. Pure, so the tests read it in Node.

import { t } from '../../i18n/t.ts';
import type { PageAction, TitleFigure, TitleState } from '../../shell/title-block.ts';
import type { ChassisPerformance } from '../../suspension/evaluate-chassis.ts';
import { G } from '../../suspension/forces.ts';
import type { ChassisDesign } from '../../suspension-designer/design.ts';
import type { ChassisCharacter, ChassisDiagnostic } from '../../suspension-designer/diagnostics.ts';
import { fmt } from './charts.ts';
import { optionLabel } from './params.ts';

const DEG = 180 / Math.PI;

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** The design in a line: the two layouts, the drive, the mass. */
export function summaryOf(d: ChassisDesign): string {
  const drive = { fwd: t('передній привід'), rwd: t('задній привід'), awd: t('повний привід') }[d.drive];
  return `${optionLabel('layout', d.layoutF)} / ${optionLabel('layout', d.layoutR)} · ${drive} · ${t('{value} кг', { value: fmt(d.massKg, 0) })}`;
}

/** The character and the figures that say most. */
export function headlineFigures(perf: ChassisPerformance, character: ChassisCharacter, diagnoses: readonly ChassisDiagnostic[]): TitleFigure[] {
  const fatal = diagnoses.filter((d) => d.severity === 'fatal').length;
  const warnings = diagnoses.filter((d) => d.severity === 'warning').length;
  return [
    { label: t('Характер'), value: character.label },
    { label: t('Скідпед'), value: t('{value} g', { value: fmt(perf.skidpadAcc / G, 2) }) },
    { label: t('Недостатня'), value: t('{value}°/g', { value: fmt(perf.understeerPerG * DEG, 2) }) },
    { label: t('Частота F / R'), value: `${fmt(perf.axles[0].rideHz, 2)} / ${fmt(perf.axles[1].rideHz, 2)} ${t('Гц')}` },
    fatal ? { label: t('Небезпечно'), value: String(fatal), tone: 'bad' } : warnings ? { label: t('Увага'), value: String(warnings), tone: 'warn' } : { label: t('Діагнози'), value: t('чисто'), tone: 'ok' },
  ];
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
  const actions: PageAction[] = input.inCar ? [{ key: 'put-in-car', label: t('Поставити в авто'), primary: true, run: input.putInCar }] : [];
  return { title: t('Конструктор підвіски'), sub: esc(summaryOf(input.design)), figures: headlineFigures(input.perf, input.character, input.diagnoses), actions };
}
