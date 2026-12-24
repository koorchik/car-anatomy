// English for what every section with a car on the road shares, and the page of an engine and the home page never show: the
// gear selector, the types of tires and their choice, the model beside the factory's figures.
import { TYRE_NAMES_EN } from './tyre-names.ts';

export const DRIVING_EN: Record<string, string> = {
  ...TYRE_NAMES_EN,
  // What a car is called and where a part of it goes
  'Повний привід': 'All-wheel drive',
  'Ціле авто': 'Whole car',
  'Поставити в авто': 'Put in the car',
  // The way of a designed part into the car (src/ui/widgets/into-car.ts)
  'Зміни ще не в авто': 'The changes are not in the car yet',
  'Поставити змінену деталь у збірку чи повернутися до неї, як була?': 'Put the changed part into the build, or go back to the build as it was?',
  'У конструкторі авто для цієї деталі немає авто, тож зміни туди не потраплять.': 'The car builder has no car for this part, so the changes cannot go there.',
  'Поставити змінене': 'Put the changes in',
  'Повернутися без змін': 'Go back without them',
  // The dash's shared widgets (src/ui/widgets/: action-column.ts, gear-selector.ts, pedal.ts, speedo.ts)
  'Передача': 'Gear',
  'Передача {n}': 'Gear {n}',
  'Задній хід': 'Reverse',
  'Нейтраль': 'Neutral',
  'Паркування': 'Park',
  'Рух уперед': 'Drive',
  'Передача вгору': 'Shift up',
  'Передача вниз': 'Shift down',
  'км/год': 'km/h',
  // The widget «factory · model» (src/ui/widgets/factory-model.ts)
  'завод': 'factory',
  'модель': 'model',
  '{value} с': '{value} s',
  '{value} м': '{value} m',
  '{value} км/год': '{value} km/h',
  '{value} (не звірено)': '{value} (not verified)',
  'Розгін 0–100 км/год': '0–100 km/h',
  'Максимальна швидкість': 'Top speed',
  'Гальмівний шлях {from}–0 км/год': 'Stopping distance from {from} km/h',
  'Гальмівний шлях {from}–0 км/год ({mph} миль/год)': 'Stopping distance from {from} km/h ({mph} mph)',
  'Водій моделі рушає обережно, без контролю старту й на типових шинах свого класу.': 'The model’s driver launches carefully, without launch control and on tires typical of the class.',
  'Водій моделі рушає обережно, на типових шинах свого класу, і перемикає по 0,25 с.': 'The model’s driver launches carefully, on tires typical of the class, and takes 0.25 s per shift.',
  'Типові шини моделі тримають уздовж дороги менше, ніж шини у випробуванні.': 'The model’s typical tires grip less under braking than the tires of the road test.',
  'Дорога в моделі рівна, а датчики коліс не помиляються, тож ABS тримає шини ближче до межі, ніж у випробуванні.': 'The model’s road is flat and its wheel sensors make no errors, so the ABS keeps the tires closer to their limit than in the road test.',
  'Виміряне — середнє з кількох зупинок поспіль, а модель гальмує один раз, холодними гальмами.': 'The measured figure is the mean of several stops in a row; the model stops once, on cold brakes.',
  'Водій «Їзди» гальмує обережно, з тим самим зчепленням шин, що й рушає; у випробуванні шини тримають більше.': 'The driver of Drive mode brakes carefully, on the same tire grip it launches with; in a road test the tires hold more.',
  'Опір руху взято з вимірів EPA, а не підібрано під цю швидкість.': 'The road load comes from EPA measurements and is not fitted to this speed.',
  'Опір руху підібрано саме під заводську швидкість, тож вони сходяться.': 'The road load is fitted to the factory speed itself, so the two agree.',
  'Опір руху пораховано з брошурного Cd і площі авто, а не з заїздів.': 'The road load is worked out from the brochure’s Cd and the car’s area, not from test runs.',
  'Заводську швидкість обмежує електроніка, а модель обмеження не має.': 'Electronics limit the factory speed, and the model has no limiter.',
  'Модель сходиться з опублікованим.': 'The model agrees with the published figure.',
  // The gearbox's random design, feminine (src/ui/gearbox-designer, src/ui/widgets/designer-actions.ts)
  'Випадкова': 'Random',
  // The types of tyre (src/data/tyre-names.ts), which the tyres, the brakes, the laps and the designers name
  // The choice of tyres of the drivetrain and gearbox scenes (src/ui/widgets/shoe.ts)
  'За погодою': 'For the weather',
  'Штатні шини авто.': 'The car’s own tires.',
  'Умовна шина для цієї дороги: {n} % сухого зчеплення штатних.': 'A notional tire for this road: {n}% of the dry grip of the car’s own.',
  'Тертя {mu} за {c} °C ({status}), для типу шин, а не марки. Крива ковзання лишається від штатних.':
    'Friction {mu} at {c} °C ({status}), for a type of tire, not a brand. The slip curve stays that of the car’s own.',
  // The groups of the types of tyres (TYRE_GROUPS, src/data/tyre-names.ts)
};
