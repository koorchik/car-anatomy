// English for the drive modes (src/ui/drive-modes/), for every chunk that shows them: the scene of two cars and the drive.
// The names of the modes (Normal, Sport Plus, dynamic) are the makers' own and stay as they are.

export const DRIVE_MODES_EN: Record<string, string> = {
  'Режим': 'Mode',
  'Режим {car}': 'Mode of the {car}',
  'без режимів': 'no modes',
  '{list} й {last}': '{list} and {last}',
  'перемикання': 'the shifts',
  'муфту другої осі': 'the clutch to the second axle',
  'Режим міняє {parts}, а не повну потужність двигуна.': 'A mode changes {parts}, not the engine’s full power.',
  'відповідь педалі': 'the pedal’s response',
  'точки перемикання': 'the shift points',
  'коли коробка тримає передачу в повороті': 'when the gearbox holds a gear in a corner',
  'час перемикання': 'the shift time',
  'притиск муфти': 'the clutch’s clamping',
  'оберти холостого ходу': 'the idle speed',
  'Як саме режим це робить, виробник у числах не публікує, тож це наша оцінка: {list}.': 'How a mode does this is not published in figures, so these are our estimate: {list}.',

  // The rev counter's marks and the drive's column (src/ui/car/mode-dash.ts)
  'При такому газі: вище на {rpm} об/хв': 'At this throttle: up at {rpm} rpm',
  'При такому газі: вище на {rpm}, нижче на {down} об/хв': 'At this throttle: up at {rpm}, down at {down} rpm',
  'При такому газі вищої передачі немає': 'At this throttle there is no higher gear',
  'Коли передачі вибирає коробка, риска на тахометрі показує, де вона перемкне': 'While the gearbox picks the gears, the mark on the rev counter shows where it will shift',

  // The same pedal in two modes (src/ui/drive-modes/pedal-pair.ts)
  'Та сама педаль, {n} %: {car}': 'The same pedal, {n}%: {car}',
  'Рахуємо два заїзди…': 'Working out two runs…',
  'Заїзди не вдалося порахувати': 'The runs could not be worked out',
  'тяга': 'thrust',
  '{n} кН': '{n} kN',
  'перед': 'front',
  'зад': 'rear',
  'Момент у валу до передньої осі': 'Torque in the shaft to the front axle',
  'Момент у валу до задньої осі': 'Torque in the shaft to the rear axle',
  '{n} Н·м': '{n} N·m',
  '{n} км/год': '{n} km/h',
  'Оранжева риска показує, де коробка перемкне вгору': 'The orange mark shows where the gearbox shifts up',
};
