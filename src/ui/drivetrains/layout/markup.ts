// What the layout pages put into the shell's slots: the labels of the shafts over the stage, the panel's 'Setup' and
// 'About the drive', the left panel with the legend of the overlays, whose rows are their switches. The scenes add their
// own parts of the dash and of the left panel (scene.ts).

import { t } from '../../../i18n/t.ts';
import { OVERLAY_LEGEND, type LegendItem } from '../../../scene/driveline/overlay-legend.ts';
import type { OverlayLayer } from '../../../scene/driveline/overlays.ts';
import { fourPanelHtml } from './awd-panel.ts';
import { electricPanelHtml } from './electric-panel.ts';
import { SCENE_ATTR, type LayoutScene } from './scene.ts';
import { setupPanelHtml } from './setup-panel.ts';

export const labelsHtml = (): string => '<div class="dlp-shafts" id="dlp-shafts" aria-hidden="true"></div>';

/** Turns the overlays off and on as a whole; the legend has a switch for each. */
export const toolsHtml = (): string => `<label class="tool dlp-overlays" title="${t('Сили й навантаження')}"><span class="tool-label">${t('Сили')}</span><input type="checkbox" id="dlp-overlays" checked /></label>`;

export const panelHtml = (scenes: ReadonlyMap<string, LayoutScene>): string => `<div class="panel-scroll" id="dlp-setup" data-panel-tab="settings" tabindex="0">${[...scenes].map(([key, s]) => (s.panel ? `<div ${SCENE_ATTR}="${key}">${s.panel()}</div>` : '')).join('')}${fourPanelHtml()}${electricPanelHtml()}<div id="dlp-setup-own">${setupPanelHtml()}</div>
  </div>
  <div class="panel-scroll" id="dlp-about" data-panel-tab="about" tabindex="0"></div>`;

const swatch = ({ shape, color, text }: LegendItem): string => `<li><i class="dlp-swatch" data-shape="${shape}" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

/**
 * Off until the visitor asks: the wind-up lights the same shafts as the power, and two glows on one shaft read as
 * neither.
 */
const OFF_AT_FIRST: ReadonlySet<OverlayLayer> = new Set<OverlayLayer>(['windUp']);

const legendHtml = (): string => `<h3>${t('Що намальовано')}</h3>
    ${OVERLAY_LEGEND.map(
      ({ layer, name, scale, items }) => `<div class="dlp-legend">
      <label class="check"><input type="checkbox" data-layer="${layer}"${OFF_AT_FIRST.has(layer) ? '' : ' checked'} />${name}</label>
      <ul>${items.map(swatch).join('')}</ul>
      ${scale ? `<p class="dl-note" id="dlp-scale-${layer}">${scale}</p>` : ''}
    </div>`,
    ).join('')}
    <p class="dl-note">${t('Помаранчеві вали передають потужність: що більша вона, то яскравіше.')}</p>`;

/** Each scene's part under the key of its module (scenes.ts), which says whose part it is. */
export const resultsHtml = (scenes: ReadonlyMap<string, LayoutScene>): string => `<div class="panel-scroll dlp-results" id="dlp-results" tabindex="0">
    ${[...scenes].map(([key, s]) => `<div ${SCENE_ATTR}="${key}">${s.figures()}</div>`).join('')}
    <div id="dlp-legend">${legendHtml()}</div>
  </div>`;
