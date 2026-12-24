// What the brake designer says of its page to the shell's TitleBlock (stage B8c): the name, the line with the donor and
// its brakes, the few figures that say most, and the scenes as modes. Pure, so the tests read it in Node.

import type { BrakePerformance } from '../../../brake-designer/evaluate.ts';
import type { BrakeDesign } from '../../../brake-designer/design.ts';
import type { Severity } from '../../../brake-designer/diagnostics.ts';
import { t } from '../../../i18n/t.ts';
import type { PageAction, TitleFigure, TitleState } from '../../../shell/title-block.ts';
import { esc } from '../words.ts';
import { DESIGNER_SCENES, type DesignerSceneId } from './route.ts';
import { brakeLine, donorName, metricText, SCENE_NAMES, VERDICTS } from './words.ts';

export interface DesignerTitle {
  design: BrakeDesign;
  perf: BrakePerformance;
  worst: Severity | null;
  scene: DesignerSceneId;
  /** The address of a scene, without the design in it: the page keeps the one it shows. */
  sceneHref: (scene: DesignerSceneId) => string;
  /** Why the scene with the whole car cannot be shown for this donor. */
  noStop?: string;
  actions?: PageAction[];
}

export function designerTitle({ design, perf, worst, scene, sceneHref, noStop, actions = [] }: DesignerTitle): TitleState {
  const tone = worst === null ? 'ok' : worst === 'fatal' ? 'bad' : worst === 'warning' ? 'warn' : undefined;
  const figures: TitleFigure[] = [
    { label: t('перше гальмування'), value: metricText('firstStop', perf.first.metres) },
    { label: t('десяте'), value: metricText('tenthStop', perf.tenth.metres) },
    { value: VERDICTS[worst ?? 'clean'](), tone },
  ];
  const summary = t('{car} · спереду {front} · ззаду {rear}', { car: donorName(design.car), front: brakeLine(design, 'F'), rear: brakeLine(design, 'R') });
  return {
    title: t('Конструктор гальм'),
    sub: esc(summary),
    figures,
    modes: DESIGNER_SCENES.map((id) => ({ key: id, label: SCENE_NAMES[id](), href: sceneHref(id), current: id === scene, replace: true, ...(id === 'stop' && noStop ? { disabled: noStop } : {}) })),
    modeLabel: t('Сцена'),
    actions,
  };
}
