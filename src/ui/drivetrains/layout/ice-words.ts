// What the scene 'One wheel on ice' says: its steps' captions, the line that follows each one's run and the state of the
// car. Pure, so that tests/drive-layout-ice.test.ts reads the captions beside the runs their figures come from
// (src/drive-layout/ice-rig.ts, iceFacts).

import { EDL_THRESHOLD } from '../../../drivetrain/control/brakes.ts';
import { LATE_THRESHOLD, type IceFacts, type IceReadings, type IceStepId } from '../../../drive-layout/ice-rig.ts';
import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import { KMH_PER_MPS } from '../../../shared/units.ts';

/** Below this a brake torque or a difference of speeds is the tail of a control that let go. */
const HOLDS_NM = 5;
const ALIKE_RAD = 0.5;
/** Slower than this the car stands, m/s. */
const STANDS_MS = 0.05;

export interface IceCaption {
  title: string;
  text: string;
}

/** The steps' words, in the order of iceSteps(). */
export function iceCaptions(f: IceFacts): readonly IceCaption[] {
  const passes =
    f.bias > 1
      ? t('Самоблок цього авто передає сухому колесу в {k} раза більше: до {gain} Н·м.', { k: num(f.bias, 2), gain: num(f.gainNm) })
      : t('Вільний диференціал передає сухому колесу стільки само: до {gain} Н·м.', { gain: num(f.gainNm) });
  return [
    {
      title: t('Гальмо ловить колесо, що буксує'),
      text: `${t('Рівна дорога. Щойно колесо на льоду почне крутитися на {th} рад/с швидше за середню швидкість своєї осі, EDL гальмує його, тут не сильніше ніж {brake} Н·м.', { th: num(EDL_THRESHOLD), brake: num(f.brakeNm) })} ${passes}`,
    },
    {
      title: t('Без гальма сюди не заїхати'),
      text: t('З одним колесом на льоду це авто бере до {limit} % ухилу, а з EDL до {edl} %. Тут {grade} %: з гальмом авто їде вгору, без нього сповзає.', {
        limit: num(100 * f.limit, 1),
        edl: num(100 * f.edlLimit, 1),
        grade: num(100 * f.grade),
      }),
    },
    {
      title: t('Вищий поріг: більше тепла'),
      text: t('Той самий підйом, але поріг {late} рад/с замість {th}. Коли коливання вщухають, колесо на льоду крутиться саме на стільки швидше за середню швидкість осі, а авто їде {vLate} км/год замість {v}. Диск крутиться швидше, тож на кожен метр іде більше тепла.', {
        late: num(LATE_THRESHOLD),
        th: num(EDL_THRESHOLD),
        vLate: num(KMH_PER_MPS * f.settles(LATE_THRESHOLD), 1),
        v: num(KMH_PER_MPS * f.settles(EDL_THRESHOLD), 1),
      }),
    },
  ];
}

/** What the step's run gives now, under its caption. */
export function iceResult(step: IceStepId, r: IceReadings): string {
  if (r.held) return t('Водій ще тримає авто гальмами…');
  if (step === 'catch') {
    // As the wheels draw level the torque turns round while the brake is still coming off: it gives nothing more.
    if (Math.min(r.brakeNm, r.gainNm) < HOLDS_NM) return r.heatJ > 0 ? t('Колеса зрівнялися, гальмо відпустило') : t('Зчеплення замикається…');
    return t('Гальмо {brake} Н·м дало сухому колесу {gain} Н·м', { brake: num(r.brakeNm), gain: num(r.gainNm) });
  }
  // The climb gives its heat per metre too: the step after it says that a higher threshold costs more of it.
  const per = r.x > 1 ? num(r.heatJ / r.x / 1000, 1) : null;
  if (step === 'climb') {
    const way = t('Шлях угору: з EDL {x} м, без EDL {px} м', { x: num(r.x, 1), px: num(r.plainX, 1) });
    return per === null ? way : `${way}. ${t('Гальмо: {per} кДж на метр', { per })}`;
  }
  return per === null ? t('{v} км/год', { v: num(KMH_PER_MPS * r.v, 1) }) : t('{v} км/год, {per} кДж на метр шляху', { v: num(KMH_PER_MPS * r.v, 1), per });
}

/** What the car does now, in a line under the button; `slides` names the driven wheels that spin. */
export function iceState(r: IceReadings, { going, edl, wheel, slides }: { going: boolean; edl: boolean; wheel: string; slides: string }): string {
  if (!going) return Math.abs(r.v) <= STANDS_MS ? t('Стоїть на гальмах') : t('Гальмує');
  if (r.held) return edl ? t('Водій тримає гальмо, і EDL чекає') : t('Гальма тримають авто, доки зчеплення не потягне');
  if (r.v < -0.1) return t('Тяги бракує: авто котиться назад');
  if (r.brakeNm > HOLDS_NM) return t('EDL гальмує {wheel}', { wheel: wheel.toLowerCase() });
  if (Math.abs(r.aheadRad) < ALIKE_RAD) return t('Ведучі колеса крутяться однаково');
  if (slides && edl) return t('Випередження менше за поріг: гальмо відпущене');
  return slides ? t('Буксує: {wheel}', { wheel: slides }) : t('Зчеплення ковзає й підтягує авто до двигуна');
}
