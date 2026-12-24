// English for the drive modes (src/ui/drive-modes/), for every chunk that shows them: the scene of two cars and the drive.
// The names of the modes (Normal, Sport Plus, dynamic) are the makers' own and stay as they are.

export const DRIVE_MODES_EN: Record<string, string> = {
  'Режим': 'Mode',
  'Режим {car}': '{car}: mode',
  'без режимів': 'no modes',
  '{list} й {last}': '{list} and {last}',
  'перемикання': 'the shifting',
  'муфту другої осі': 'the coupling to the second axle',
  'Режим міняє {parts}, а не повну потужність двигуна.': 'A mode changes {parts}, not the engine’s full power.',
  'відгук на педаль газу': 'the throttle response',
  'точки перемикання': 'the shift points',
  'коли коробка тримає передачу на повороті': 'when the transmission holds a gear in a corner',
  'час перемикання': 'the shift time',
  'сила стискання муфти': 'how hard the coupling clamps',
  'оберти холостого ходу': 'the idle speed',
  'поріг спрацювання ESP': 'the ESP threshold',
  'Чисел для своїх режимів виробник не публікує, тож тут наша оцінка: {list}.': 'The maker does not publish figures for its modes, so these are our estimates: {list}.',

  // The rev counter's marks and the drive's column (src/ui/car/mode-dash.ts)
  'На цьому газі: вища передача на {rpm} об/хв': 'At this throttle: upshift at {rpm} rpm',
  'На цьому газі: вища передача на {rpm}, нижча на {down} об/хв': 'At this throttle: upshift at {rpm}, downshift at {down} rpm',
  'На цьому газі вищої передачі немає': 'At this throttle there is no higher gear',
  'Риска на тахометрі покаже, на яких обертах коробка перемкне сама': 'The mark on the tachometer shows where the transmission will shift by itself',

  // The same pedal in two modes (src/ui/drive-modes/pedal-pair.ts)
  'Та сама педаль, {n} %: {car}': 'The same pedal, {n}%: {car}',
  'Рахую два заїзди…': 'Calculating two runs…',
  'Порахувати заїзди не вдалося': 'The runs could not be worked out',
  'тяга': 'thrust',
  '{n} кН': '{n} kN',
  'перед': 'front',
  'зад': 'rear',
  'Момент на валу до передньої осі': 'Torque in the shaft to the front axle',
  'Момент на валу до задньої осі': 'Torque in the shaft to the rear axle',
  '{n} Н·м': '{n} N·m',
  '{n} км/год': '{n} km/h',
  'Оранжева риска показує, де коробка перемкне вгору': 'The orange mark shows where the transmission will upshift',
};
