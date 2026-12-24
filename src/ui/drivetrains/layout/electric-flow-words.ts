// What a car with a motor on each axle does now, in one line under the button of its 'Power flow'
// (electric-flow-scene.ts): read off the rig's figures and the visitor's setup, so a car that stands with the pedal down
// or rolls with the motors idle is told as that. No DOM.

import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import type { ElectricSetup } from '../../../drive-layout/edit-electric.ts';
import type { ElectricReadings } from '../../../drive-layout/electric-flow.ts';
import { CRUISE_MS, EASE_MS } from '../../../drive-layout/electric-rig.ts';
import { t } from '../../../i18n/t.ts';

/** Below this the car stands, m/s. */
const STANDS_MS = 0.05;
/** Under this its speed is as good as steady, m/s². */
const STEADY = 0.1;

/** The motors the program uses may give nothing: the visitor took their torque away. An equal split gives what the weaker one can. */
export function motorsIdle({ mode, frontNm, rearNm }: ElectricSetup): boolean {
  switch (mode) {
    case 'load':
      return frontNm === 0 && rearNm === 0;
    case '50:50':
      return frontNm === 0 || rearNm === 0;
    case 'rear':
      return rearNm === 0;
    case 'front':
      return frontNm === 0;
  }
}

export interface DrivingNow {
  readonly going: boolean;
  /** Every wheel is in the air. */
  readonly hangs: boolean;
  /** A wheel in the air has run away. */
  readonly flying: boolean;
  /** The names of the wheels that spin on the ground. */
  readonly slides: readonly string[];
}

export function drivingState(r: ElectricReadings, setup: DrivelineSetup, now: DrivingNow): string {
  const electric = setup.electric!;
  const idle = motorsIdle(electric);
  const down = now.going && setup.input > 0;
  const stands = Math.abs(r.v) < STANDS_MS;
  if (now.hangs) return t('Усі колеса в повітрі: авто висить на місці');
  if (r.v < -0.1) return t('Тяги бракує: авто котиться назад');
  if (down && idle) return electric.frontNm + electric.rearNm > 0 && electric.mode === '50:50' ? t('Мотори не дають моменту: програма ділить порівну, а для одного з них задано 0 Н·м') : t('Мотори не дають моменту: для них задано 0 Н·м');
  if (r.held) return t('Гальма тримають авто, доки мотори не потягнуть');
  if (stands && !down) return now.going ? t('Педаль відпущено: авто стоїть на гальмах') : t('Стоїть на гальмах');
  if (r.recovers) return t('Мотори гальмують, енергія повертається в батарею');
  if (!down) {
    if (r.brakes) return t('Гальмує');
    if (idle) return t('Котиться: для моторів задано 0 Н·м, гальмувати нічим');
    // The slip loop holds the motors at next to nothing: their wheels hang in the air.
    if (r.front.limiting || r.rear.limiting) return t('Котиться: ведучим колесам бракує зчеплення, щоб гальмувати');
    // The torque turns within a few hundredths of a second: with a recovery set the motors are about to brake.
    return electric.regenG > 0 ? t('Мотори гальмують, енергія повертається в батарею') : t('Котиться: рекуперацію вимкнено');
  }
  if (now.flying && r.v < 0.5) return t('Момент тікає в колеса, що висять: авто стоїть');
  if (r.front.limiting && r.rear.limiting) return t('Програма тримає обидві осі на межі шин');
  if (r.front.limiting) return t('Програма тримає передню вісь на межі шин');
  if (r.rear.limiting) return t('Програма тримає задню вісь на межі шин');
  if (now.slides.length) return t('Буксує: {wheel}', { wheel: now.slides.join(', ') });
  const steady = Math.abs(r.ax) < STEADY;
  if (stands && steady && r.front.nm + r.rear.nm > 0) return t('Тяги бракує, щоб рушити з місця');
  if (r.front.full || r.rear.full) return t('Мотор дає все, що може');
  if (steady && r.v > CRUISE_MS - EASE_MS) return t('Тримає 100 км/год');
  if (steady && r.v > 1) return t('Їде рівномірно');
  return r.ax <= -STEADY ? t('Сповільнюється: тяга менша за опір') : t('Розганяється');
}
