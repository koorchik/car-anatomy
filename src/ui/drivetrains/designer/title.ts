// What the drivetrain designer says of its page to the shell's TitleBlock (stage V9b): the name, the line with the
// donor and the drive, the few figures that say most, and 'Put in the car' for a visitor from the car builder. Pure, so the tests read it in Node.

import type { Severity } from '../../../drive-layout/designer/diagnostics.ts';
import type { DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import { t } from '../../../i18n/t.ts';
import type { PageAction, TitleFigure, TitleState } from '../../../shell/title-block.ts';
import { esc } from '../words.ts';
import { shownMetrics, type SiteTime } from './figures.ts';
import { donorName, driveText, metricText, VERDICTS } from './words.ts';

export interface DesignerTitle {
  perf: DrivelinePerformance;
  site: SiteTime;
  worst: Severity | null;
  actions?: PageAction[];
  /** The car builder has not got this donor, so nothing puts the drive into a car (src/ui/widgets/into-car.ts). */
  homeless?: boolean;
}

export function designerTitle({ perf, site, worst, actions = [], homeless = false }: DesignerTitle): TitleState {
  const { design } = perf;
  const figures = shownMetrics(perf, site);
  const item = (label: string, id: (typeof figures)[number]['id']): TitleFigure[] => {
    const m = figures.find((x) => x.id === id);
    return m ? [{ label, value: metricText(id, m.value) }] : [];
  };
  const tone = worst === null ? 'ok' : worst === 'fatal' ? 'bad' : worst === 'warning' ? 'warn' : undefined;
  const headline = [...item(t('0–100 на сухому'), 'dry100'), ...item(t('на снігу'), 'snow100'), ...item(t('колесо на льоду'), 'ice'), { value: VERDICTS[worst ?? 'clean'](), tone, opens: '#dld-findings' } satisfies TitleFigure];
  const why = homeless ? `<span class="dld-homeless">${esc(t('{car} у конструкторі авто поки немає, тож його привід там не поставити.', { car: donorName(design.donor) }))}</span>` : '';
  return { title: t('Конструктор приводу'), sub: `${esc(donorName(design.donor))} · ${esc(driveText(design))}${why}`, figures: headline, actions };
}
