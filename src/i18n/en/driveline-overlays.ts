// English for the legend of the drivetrain section's overlays (src/scene/driveline/overlay-legend.ts).
// The key is the Ukrainian source text (see docs/i18n.md).

import type { Dictionary } from '../english.ts';

export const DRIVELINE_OVERLAYS_EN: Dictionary = {
  '1 кН = 40 мм': '1 kN = 40 mm',
  'Сили шин': 'Tire forces',
  'поздовжня сила F_x: тяга вперед, гальмування назад': 'longitudinal force F_x: traction points forward, braking backward',
  'бічна сила F_y': 'lateral force F_y',
  'Ковзання шин': 'Tire slip',
  'ковзання менше за пікове: шина тримає із запасом': 'slip below the peak: the tire grips with something in reserve',
  'біля піку: більшої сили шина не дасть': 'near the peak: the tire has no more force to give',
  'за піком: колесо буксує або ось-ось заблокується': 'past the peak: the wheel is spinning or about to lock',
  'гальмо заблокувало колесо': 'the brake has locked the wheel',
  'Тепло муфт і гальм': 'Heat of clutches and brakes',
  'що яскравіше, то більша потужність тертя': 'the brighter, the more friction power',
  'Закручування валів': 'Shaft wind-up',
  'що яскравіше, то більше енергії тримає закручений вал': 'the brighter, the more energy the twisted shaft holds',
  'Кола тертя': 'Friction circles',
  'найбільша сила, яку шина дасть за цього навантаження': 'the most force the tire gives at this load',
  'шина віддає все, що має': 'the tire gives all it has',
  'сума сил шини': 'the sum of the tire’s forces',
  'Навантаження на осі': 'Axle loads',
  'скільки несе вісь; риска — у спокої': 'what the axle carries; the tick is at rest',
  'додалося проти спокою': 'gained over rest',
  'забрано проти спокою': 'lost from rest',
  'Момент рискання': 'Yaw moment',
  '1 кН·м = 500 мм дуги': '1 kN·m = 500 mm of arc',
  'момент M_z, що повертає авто навколо вертикальної осі': 'the moment M_z that turns the car about its vertical axis',
};
