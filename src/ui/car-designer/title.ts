// What the car builder says of its page to the shell's TitleBlock (stage U9c, the plan of one layout): the h1, the line
// under it with the donor, the engine and the gearbox, then the few figures that say most and the diagnoses' verdict,
// and 'Drive' as the page's primary action when the build can go on the straight (driveProblem). The shell adds the Crumbs (the car
// section's tabs) and the designer form of ItemNav ('All cars: N', T) from the section's catalogue. Pure, so the tests
// read it in Node.

import { isFactory } from '../../car-designer/build.ts';
import type { CarDiagnostic } from '../../car-designer/diagnostics.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { drivelineName } from '../../car-designer/driveline-words.ts';
import { driveProblem, driveRoute } from '../../car-designer/routes.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { PageAction, TitleFigure, TitleState } from '../../shell/title-block.ts';
import { publishedOf, publishedText } from '../widgets/factory-model.ts';

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The figures the line under the title needs. */
export type TitlePerformance = Pick<CarPerformance, 'build' | 'donor' | 'engine' | 'gearboxKind' | 'zeroTo100S' | 'vmaxKmh' | 'lapTimeS' | 'massKg'>;

/** And what 'Drive' needs: whether the straight can take the build, and the build itself. */
export type DrivePerformance = TitlePerformance & Pick<CarPerformance, 'chassisDesign' | 'gearboxDesign' | 'line'>;

/** A lap time as m:ss.ss. */
export function lapText(s: number): string {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${fmt(rest, 2)}`;
}

/** The units of a build in a line: the engine and the gearbox. */
export function unitsOf(p: TitlePerformance): string {
  const box = { donor: t('заводська коробка'), catalogue: t('коробка з іншого авто'), design: t('коробка з конструктора'), ideal: t('ідеальна коробка') }[p.gearboxKind];
  return `${p.engine.name || t('двигун із конструктора')} · ${box}`;
}

/** The build in a line: the donor and its units. */
export const summaryOf = (p: TitlePerformance): string => `${p.donor.name} · ${unitsOf(p)}`;

/** The figures that say most and the diagnoses' verdict. */
export function headlineFigures(p: TitlePerformance, diagnoses: readonly Pick<CarDiagnostic, 'severity'>[]): TitleFigure[] {
  const fatal = diagnoses.filter((d) => d.severity === 'fatal').length;
  const warnings = diagnoses.filter((d) => d.severity === 'warning').length;
  // A car as made has the maker's figure beside the model's; why they differ is in the results.
  const factory = (figure: 'zeroTo100' | 'vmax'): string | undefined => {
    const own = isFactory(p.build) ? publishedOf(p.donor, figure) : undefined;
    return own && publishedText(own);
  };
  return [
    { label: t('0–100'), value: p.zeroTo100S === null ? '—' : t('{value} с', { value: fmt(p.zeroTo100S, 1) }), published: factory('zeroTo100') },
    { label: t('Макс.'), value: t('{value} км/год', { value: fmt(p.vmaxKmh, 0) }), published: factory('vmax') },
    { label: t('Коло'), value: lapText(p.lapTimeS) },
    { label: t('Маса'), value: t('{value} кг', { value: fmt(p.massKg, 0) }) },
    fatal ? { label: t('Небезпечно'), value: String(fatal), tone: 'bad' } : warnings ? { label: t('Увага'), value: String(warnings), tone: 'warn' } : { label: t('Діагнози'), value: t('чисто'), tone: 'ok' },
  ];
}

export interface CarDesignerTitleInput {
  /** The build's figures; null while the models have given none yet (the line waits for them). */
  perf: DrivePerformance | null;
  diagnoses: readonly Pick<CarDiagnostic, 'severity'>[];
  /** 'Drive': opens the build's drive. Offered only when the straight can take the build; else the results say why. */
  drive(target: RouteTarget): void;
}

/** The page's TitleState: the name, the line with the figures, and 'Drive' when the build can go. */
export function carDesignerTitle(input: CarDesignerTitleInput): TitleState {
  const p = input.perf;
  const sub = p ? `${esc(summaryOf(p))}${p.build.driveline ? ` · ${esc(drivelineName(p.build.driveline))}` : ''}` : undefined;
  const actions: PageAction[] = p && !driveProblem(p) ? [{ key: 'drive', label: t('Поїхати'), primary: true, run: () => input.drive(driveRoute(p.build)) }] : [];
  return { title: t('Зібрати авто'), sub, figures: p ? headlineFigures(p, input.diagnoses) : undefined, actions };
}
