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
import type { PageAction, TitleState } from '../../shell/title-block.ts';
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

/** The build in a line: the donor, the engine, the gearbox. */
export function summaryOf(p: TitlePerformance): string {
  const box = { donor: t('власна коробка'), catalogue: t('коробка з іншого авто'), design: t('коробка з конструктора'), ideal: t('ідеальна коробка') }[p.gearboxKind];
  return `${p.donor.name} · ${p.engine.name || t('двигун із конструктора')} · ${box}`;
}

/** The figures that say most and the diagnoses' verdict, as the sub line's second row: markup. */
export function headlineHtml(p: TitlePerformance, diagnoses: readonly Pick<CarDiagnostic, 'severity'>[]): string {
  const fatal = diagnoses.filter((d) => d.severity === 'fatal').length;
  const warnings = diagnoses.filter((d) => d.severity === 'warning').length;
  const item = (label: string, value: string, cls = '', published = ''): string => `<span class="cd-hl${cls}"><small>${esc(label)}</small> ${esc(value)}${published && ` <small class="cd-hl-published">(${esc(published)})</small>`}</span>`;
  // A car as made has the maker's figure beside the model's; why they differ is in the results.
  const factory = (figure: 'zeroTo100' | 'vmax'): string => {
    const own = isFactory(p.build) ? publishedOf(p.donor, figure) : undefined;
    return own ? publishedText(own) : '';
  };
  return [
    item(t('0–100'), p.zeroTo100S === null ? '—' : t('{value} с', { value: fmt(p.zeroTo100S, 1) }), '', factory('zeroTo100')),
    item(t('Макс.'), t('{value} км/год', { value: fmt(p.vmaxKmh, 0) }), '', factory('vmax')),
    item(t('Коло'), lapText(p.lapTimeS)),
    item(t('Маса'), t('{value} кг', { value: fmt(p.massKg, 0) })),
    fatal ? item(t('Небезпечно'), String(fatal), ' cd-hl-fatal') : warnings ? item(t('Увага'), String(warnings), ' cd-hl-warn') : item(t('Діагнози'), t('чисто'), ' cd-hl-ok'),
  ].join('');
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
  const sub = p ? `<span class="cd-summary">${esc(summaryOf(p))}${p.build.driveline ? ` · ${esc(drivelineName(p.build.driveline))}` : ''}</span><span class="cd-headline">${headlineHtml(p, input.diagnoses)}</span>` : undefined;
  const actions: PageAction[] = p && !driveProblem(p) ? [{ key: 'drive', label: t('Поїхати'), primary: true, run: () => input.drive(driveRoute(p.build)) }] : [];
  return { title: t('Зібрати авто'), sub, actions };
}
