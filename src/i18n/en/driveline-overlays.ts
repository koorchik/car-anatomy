// English for the legend of the drivetrain section's overlays (src/scene/driveline/overlay-legend.ts).
// The key is the Ukrainian source text (see docs/i18n.md).

import type { Dictionary } from '../english.ts';

export const DRIVELINE_OVERLAYS_EN: Dictionary = {
  '1 кН = 40 мм': '1 kN = 40 mm',
  '1 кН = {mm} мм': '1 kN = {mm} mm',
  'Сили шин': 'Tire forces',
  'поздовжня сила F_x: тяга вперед, гальмування назад': 'longitudinal force F_x: traction points forward, braking backward',
  'бічна сила F_y': 'lateral force F_y',
  'Поздовжнє ковзання шин': 'Longitudinal tire slip',
  'менше за пікове: колесо котиться майже без ковзання': 'below the peak: the wheel rolls almost freely',
  'біля піку: на прямій більшої тяги чи гальмування шина не дасть': 'near the peak: on a straight the tire has no more traction or braking to give',
  'за піком: колесо буксує або ось-ось заблокується': 'past the peak: the wheel is spinning or about to lock',
  'гальмо заблокувало колесо': 'the brake has locked the wheel',
  'Тепло муфт і гальм': 'Clutch and brake heat',
  'що яскравіше, то більша потужність тертя': 'the brighter, the more friction power',
  'Закручування валів': 'Shaft wind-up',
  'що яскравіше, то більше енергії тримає закручений вал': 'the brighter, the more energy the twisted shaft holds',
  'Кола тертя': 'Friction circles',
  'найбільша сила, яку шина дасть за цього навантаження': 'the most force the tire can give at this load',
  'шина віддає все, що має': 'the tire is giving all it has',
  'сума сил шини': 'the sum of the tire’s forces',
  'Навантаження на осі': 'Axle loads',
  'скільки несе вісь; риска — у спокої': 'what the axle carries; the tick marks the load at rest',
  'додалося проти спокою': 'gained compared with rest',
  'забрано проти спокою': 'lost compared with rest',
  'Момент рискання': 'Yaw moment',
  '1 кН·м = 500 мм дуги': '1 kN·m = 500 mm of arc',
  '1 кН·м = {mm} мм дуги': '1 kN·m = {mm} mm of arc',
  'момент M_z від різниці поздовжніх сил ліворуч і праворуч': 'the moment M_z from unequal longitudinal forces on the left and the right',
};
