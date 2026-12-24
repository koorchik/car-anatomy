// The legend of the drivetrain section's overlays (overlays.ts): what each colour and shape means, layer by layer, with
// the scales, for the page to list beside the scene. No three.js, so the panel takes it without the 3D code. Its English
// is the 'driveline-overlays' dictionary: a chunk that imports this names it in withDictionaries().

import { t } from '../../i18n/t.ts';
import { DRIVE_OVERLAY as COLOR } from '../palette.ts';
import type { OverlayGain, OverlayLayer } from './overlays.ts';

export interface LegendItem {
  /** What it is drawn as, for the swatch. */
  shape: 'arrow' | 'dot' | 'ring' | 'bar' | 'arc' | 'glow';
  color: string;
  text: string;
}

export interface LegendGroup {
  layer: OverlayLayer;
  /** The layer's name, for its switch. */
  name: string;
  /** The scale the layer is drawn on, where it has one. */
  scale: string | null;
  items: readonly LegendItem[];
}

/** The scale a layer has in a scene that draws it `gain` times larger (DrivelineOverlays.setGain); null: a layer it does not enlarge. */
export function gainScale(layer: OverlayLayer, gain: OverlayGain): string | null {
  if (layer === 'forces' || layer === 'circles') return t('1 кН = {mm} мм', { mm: 40 * gain.forces });
  return layer === 'yaw' ? t('1 кН·м = {mm} мм дуги', { mm: 500 * gain.yaw }) : null;
}

const force = t('1 кН = 40 мм');

/** In the order the overlays keep their layers (OVERLAY_LAYERS). */
export const OVERLAY_LEGEND: readonly LegendGroup[] = [
  {
    layer: 'forces',
    name: t('Сили шин'),
    scale: force,
    items: [
      { shape: 'arrow', color: COLOR.along, text: t('поздовжня сила F_x: тяга вперед, гальмування назад') },
      { shape: 'arrow', color: COLOR.across, text: t('бічна сила F_y') },
    ],
  },
  {
    layer: 'slip',
    name: t('Поздовжнє ковзання шин'),
    scale: null,
    items: [
      { shape: 'glow', color: COLOR.slipBelow, text: t('менше за пікове: колесо котиться майже без ковзання') },
      { shape: 'glow', color: COLOR.slipNear, text: t('біля піку: на прямій більшої тяги чи гальмування шина не дасть') },
      { shape: 'glow', color: COLOR.slipPast, text: t('за піком: колесо буксує або ось-ось заблокується') },
      { shape: 'glow', color: COLOR.slipLocked, text: t('гальмо заблокувало колесо') },
    ],
  },
  {
    layer: 'heat',
    name: t('Тепло муфт і гальм'),
    scale: null,
    items: [{ shape: 'glow', color: COLOR.heat, text: t('що яскравіше, то більша потужність тертя') }],
  },
  {
    layer: 'windUp',
    name: t('Закручування валів'),
    scale: null,
    items: [{ shape: 'glow', color: COLOR.windUp, text: t('що яскравіше, то більше енергії тримає закручений вал') }],
  },
  {
    layer: 'circles',
    name: t('Кола тертя'),
    scale: force,
    items: [
      { shape: 'ring', color: COLOR.circle, text: t('найбільша сила, яку шина дасть за цього навантаження') },
      { shape: 'ring', color: COLOR.circleFull, text: t('шина віддає все, що має') },
      { shape: 'dot', color: COLOR.sum, text: t('сума сил шини') },
    ],
  },
  {
    layer: 'loads',
    name: t('Навантаження на осі'),
    scale: force,
    items: [
      { shape: 'bar', color: COLOR.load, text: t('скільки несе вісь; риска — у спокої') },
      { shape: 'bar', color: COLOR.loadGained, text: t('додалося проти спокою') },
      { shape: 'bar', color: COLOR.loadLost, text: t('забрано проти спокою') },
    ],
  },
  {
    layer: 'yaw',
    name: t('Момент рискання'),
    scale: t('1 кН·м = 500 мм дуги'),
    items: [{ shape: 'arc', color: COLOR.yaw, text: t('момент M_z від різниці поздовжніх сил ліворуч і праворуч') }],
  },
];
