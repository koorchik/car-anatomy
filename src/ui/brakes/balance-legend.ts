// The legend of the balance scene: the lines of its chart, then what is drawn over the car, from the overlays' own legend.

import { t } from '../../i18n/t.ts';
import { OVERLAY_LEGEND, type LegendItem } from '../../scene/driveline/overlay-legend.ts';
import type { OverlayLayer } from '../../scene/driveline/overlays.ts';

/** The layers a braking car fills; the shafts and the yaw stay out. */
const LAYERS: readonly OverlayLayer[] = ['forces', 'circles', 'loads', 'slip', 'heat'];

const line = (kind: string, text: string, id = ''): string => `<li${id && ` id="${id}"`}><i class="brk-key" data-line="${kind}" aria-hidden="true"></i>${text}</li>`;
const swatch = ({ shape, color, text }: LegendItem): string => `<li><i class="brk-key" data-shape="${shape}" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

/** What is drawn over a braking car, here and in the designer. */
export const carLegendHtml = (): string => `<ul class="brk-legend">${OVERLAY_LEGEND.filter((g) => LAYERS.includes(g.layer))
      .flatMap((g) => g.items)
      .map(swatch)
      .join('')}</ul>`;

export const balanceLegendHtml = (): string => `<h3>${t('Лінії графіка')}</h3>
    <ul class="brk-legend">
      ${line('ideal', t('ідеальний розподіл: обидві осі використовують однакову частку свого зчеплення'))}
      ${line('split', t('скільки дають гальма цього авто'))}
      ${line('a', t('те саме для A, з яким порівнюємо'), 'brk-legend-a')}
      ${line('twin', t('ідеальна крива авто, з якого взято гальма'), 'brk-legend-twin')}
      ${line('edge', t('межа передніх шин (праворуч) і задніх (угорі) на цій дорозі'))}
      ${line('asked', t('зараз: скільки сили дають гальма'))}
      ${line('given', t('скільки її дають шини, коли колесо заблоковано'))}
    </ul>
    <p class="brk-note">${t('Похилі лінії сітки — сповільнення: сума сил обох осей.')}</p>
    <h3>${t('Що намальовано на авто')}</h3>
    ${carLegendHtml()}
    <p class="brk-note">${t('1 кН = 80 мм. Кузов клює помітніше, ніж справжній: нахил ілюстративний.')}</p>`;
