// The legend of the scene 'Pedal': the two circuits' colours, the arrows with their scales, and what is drawn larger.

import { t } from '../../i18n/t.ts';
import { TRAVEL_SCALE } from '../../scene/brakes/drum-layout.ts';
import { GAP_SCALE } from '../../scene/brakes/layout.ts';
import { FOOT_SCALE, ROAD_SCALE } from '../../scene/brakes/press-model.ts';
import { BRAKE_CIRCUIT, BRAKE_GAS, DRIVE_OVERLAY, FOOT_FORCE, SERVO_AIR } from '../../scene/palette.ts';
import { MM } from '../../scene/geometry.ts';

const item = (shape: string, color: string, text: string, id = ''): string => `<li${id && ` id="${id}"`}><i class="brk-key" data-shape="${shape}" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export const pressLegendHtml = (): string => `<h3>${t('Що намальовано')}</h3>
    <ul class="brk-legend">
      ${item('line', BRAKE_CIRCUIT[0].pressed, t('перший контур: що яскравіший, то більший тиск'))}
      ${item('line', BRAKE_CIRCUIT[1].pressed, t('другий контур'))}
      ${item('line', BRAKE_GAS.gas, t('повітря в лінії'))}
      ${item('dot', SERVO_AIR, t('повітря, яке тисне на мембрану підсилювача'), 'brk-p-legend-air')}
      ${item('line', FOOT_FORCE, t('сила ноги: 100 Н = {n} мм', { n: Math.round((100 * FOOT_SCALE) / MM) }))}
      ${item('line', DRIVE_OVERLAY.along, t('сила колеса на дорозі: 1 кН = {n} мм', { n: Math.round((1000 * ROAD_SCALE) / MM) }))}
    </ul>
    <p class="brk-note">${t('Колодки й поршні скоб рухаються на частки міліметра, тож тут їхній рух збільшено в {disc} разів, а в барабанах — у {drum}. Педаль, шток і поршні головного циліндра показано зі справжнім ходом. Чотири гальма зсунуто під педаль, щоб усе було в одному кадрі.', { disc: GAP_SCALE, drum: TRAVEL_SCALE })}</p>
    <p class="brk-note">${t('Щоб перемножити ланцюжок самому: 1 бар — це 10 Н на кожен см².')}</p>`;
