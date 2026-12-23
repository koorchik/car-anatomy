// What the drivetrain designer says of its page to the shell's TitleBlock (stage V9b): the name, the line with the
// donor and the drive, the few figures that say most, and 'Put in the car' for a visitor from the car builder. Pure, so the tests read it in Node.

import type { Severity } from '../../../drive-layout/designer/diagnostics.ts';
import type { DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import { t } from '../../../i18n/t.ts';
import type { PageAction, TitleState } from '../../../shell/title-block.ts';
import { DESIGNER_WORDS } from '../../widgets/designer-actions.ts';
import { esc } from '../words.ts';
import { shownMetrics, type SiteTime } from './figures.ts';
import { donorName, driveText, metricText, VERDICTS } from './words.ts';

export interface DesignerTitle {
  perf: DrivelinePerformance;
  site: SiteTime;
  worst: Severity | null;
  actions?: PageAction[];
  /** The visitor came from the car builder (ret=car): what puts this drive into the build, or null for a donor the builder has not got. */
  putInCar?: (() => void) | null;
}

export function designerTitle({ perf, site, worst, actions = [], putInCar }: DesignerTitle): TitleState {
  const { design } = perf;
  const figures = shownMetrics(perf, site);
  const item = (label: string, id: (typeof figures)[number]['id']): string => {
    const m = figures.find((x) => x.id === id);
    return m ? `<span><small>${esc(label)}</small> ${esc(metricText(id, m.value))}</span>` : '';
  };
  const headline = [item(t('0–100 сухо'), 'dry100'), item(t('на снігу'), 'snow100'), item(t('колесо на льоду'), 'ice'), `<span data-severity="${worst ?? 'clean'}">${esc(VERDICTS[worst ?? 'clean']())}</span>`].join('');
  const put: PageAction[] = putInCar ? [{ key: 'put-in-car', label: DESIGNER_WORDS.putInCar(), primary: true, run: putInCar }] : [];
  const homeless = putInCar === null ? `<span class="dld-homeless">${esc(t('{car} у конструкторі авто поки немає, тож його привід там не поставити.', { car: donorName(design.donor) }))}</span>` : '';
  return { title: t('Свій привід'), sub: `<span class="dld-summary">${esc(donorName(design.donor))} · ${esc(driveText(design))}</span><span class="dld-headline">${headline}</span>${homeless}`, actions: [...put, ...actions] };
}
