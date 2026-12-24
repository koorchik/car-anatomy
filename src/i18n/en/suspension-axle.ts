// English for a solid axle’s rig (src/ui/suspensions/solid-scene.ts), which comes with that scene's code.
// A word that several scenes write stands in the dictionary of each.
import { SUSPENSION_CARS_EN } from './suspension-cars.ts';

export const SUSPENSION_AXLE_EN: Record<string, string> = {
  ...SUSPENSION_CARS_EN,
  'Крен кузова': 'Body roll',
  'Розвал зовнішнього колеса до дороги, °': 'Outer wheel camber to the road, °',
  'Чотири тяги й Панар': 'Four links and Panhard',
  'Три тяги й Панар': 'Three links and Panhard',
  'Чотири тяги й Ватт': 'Four links and Watt',
  'Трикутні тяги': 'Triangulated links',
  'ліва нижня тяга': 'the left lower link',
  'права нижня тяга': 'the right lower link',
  'ліва верхня тяга': 'the left upper link',
  'права верхня тяга': 'the right upper link',
  'верхня тяга': 'the upper link',
  'тяга Панара': 'the Panhard rod',
  'верхня тяга Ватта': 'the upper Watt rod',
  'нижня тяга Ватта': 'the lower Watt rod',
  'Підйом обох коліс': 'Both wheels up',
  'Горб під лівим колесом': 'Bump under the left wheel',
  'Показати закушування': 'Show the binding',
  'Рівно': 'Level',
  'Розвал зовнішнього колеса до дороги залежно від крену кузова: на мосту й на незалежній підвісці того самого авто': 'Camber of the outer wheel to the road against body roll: on the axle and on an independent suspension of the same car',
  'Міст на стенді': 'The axle on the rig',
  'Що тримає міст': 'What holds the axle',
  'Цей міст': 'This axle',
  'те саме авто на багаторичажній підвісці': 'the same car on a multilink',
  'паралельні нижнім': 'parallel to the lower ones',
  'нижні {value}°': 'lower ones {value}°',
  'Як у цього авто': 'As on this car',
  'Як у типового мосту': 'As on the typical axle',
  'типова геометрія': 'typical geometry',
  'Розвал до дороги, ліве / праве': 'Camber to the road, left / right',
  'На багаторичажній, ліве / праве': 'On a multilink, left / right',
  'Зсув моста вбік': 'Axle shift sideways',
  'Центр крену над дорогою': 'Roll center above the road',
  'Підрулювання моста': 'Axle steer',
  'Хід піввісі в шарнірі': 'Halfshaft plunge in the joint',
  'Кути шарнірів піввісі': 'Halfshaft joint angles',
  'Тяг більше, ніж свобод у моста: щоб стати так, міст мусить розтягнути чи стиснути «{rod}» на {value} мм. Цю різницю беруть на себе сайлентблоки, і на моделі вони червоніють: зараз на {share} %.':
    'There are more links than the axle has freedoms: to stand like this, the axle must stretch or squeeze «{rod}» by {value} mm. The bushings take up the difference, and on the model they turn red: {share} % now.',
  'Чотири тяги, паралельні в боковому виді, і поперечний механізм: п’ять зв’язків на чотири свободи, які треба забрати. У чистому крені обидві сторони провертають міст однаково, тож майже нічого не закушує. Додай підйом обох коліс або нахили верхні тяги, і сайлентблоки почервоніють.':
    'Four links parallel in the side view and a lateral locator: five constraints for the four freedoms to take away. In pure roll both sides turn the axle alike, so almost nothing binds. Raise both wheels or slope the upper links, and the bushings will turn red.',
  'Верхні тяги не паралельні нижнім: у крені кожна сторона просить міст провернутися на свій кут. Поки крену немає, закушування теж немає.':
    'The upper links are not parallel to the lower ones: in roll each side asks the axle to turn by an angle of its own. As long as there is no roll, there is no binding either.',
  'Ресори тримають міст і вздовж, і впоперек, тож тяг немає. На ході ресора прогинається, а міст на ній трохи провертається й зсувається.':
    'The leaf springs hold the axle both along and across the car, so there are no links. Over the travel the leaf bends, and the axle on it turns and shifts a little.',
  'Зв’язків рівно стільки, скільки свобод треба забрати: мосту лишаються підйом і крен, і він рухається, нічого не розтягуючи.':
    'There are exactly as many constraints as freedoms to take away: the axle keeps heave and roll, and it moves without stretching anything.',
  'Горб нахиляє міст з обома колесами.': 'The bump tilts the axle with both wheels.',
  'Крен не нахиляє коліс: вони стоять на мосту.': 'The roll does not tilt the wheels: they stand on the axle.',
  'Тяги закушують.': 'The links bind.',
  'крен кузова, від {lo}° до {hi}°': 'body roll, from {lo}° to {hi}°',
};
