// The synchronizer's lab on the manual gearbox page (stage K4, demonstration 4, src/ui/gearboxes/synchro-lab.ts) and
// the card of its struts. Loaded with the lab's chunk.

export const GEARBOX_SYNCHRO_EN: Record<string, string> = {
  'Синхронізатор у повільному русі · {n} з {count}': 'The synchronizer in slow motion · {n} of {count}',
  'Закрити': 'Close',
  'Назад': 'Back',
  'Далі': 'Next',
  'Ще раз': 'Again',
  'Пауза': 'Pause',
  'Грати': 'Play',
  'Час перемикання': 'Shift time',
  'У сповільненні звуку немає: справжні шестерні так повільно не звучать.': 'No sound in slow motion: real gears make no sound that slowly.',
  'Фаза': 'Phase',
  'Δω на конусі': 'Δω at the cone',
  'Первинний вал': 'Input shaft',
  'Сила на муфті': 'Sleeve force',
  'Момент конуса': 'Cone torque',
  'Момент фасок': 'Chamfer torque',
  '{n} Н': '{n} N',
  '{n} Н·м': '{n} N·m',
  '{rpm} об/хв': '{rpm} rpm',
  'Хрускіт: {hz} Гц': 'Grind: {hz} Hz',
  'Запас блокування {m}: {verdict}': 'Blocking margin {m}: {verdict}',
  'кільце тримає муфту': 'the ring holds the sleeve',
  'кільце пропускає муфту зарано': 'the ring lets the sleeve through too early',
  'Синхронізація {ms} мс, усе перемикання {all} мс': 'Synchronizing {ms} ms, the whole shift {all} ms',
  'Конус крутіший за кут тертя: кільце прилипне до конуса й після перемикання.':
    'The cone is steeper than the friction angle: the ring will stick to the cone after the shift as well.',
  'Параметри': 'Parameters',
  'Напрям перемикання': 'Shift direction',
  'Угору 2→3': 'Up 2→3',
  'Униз 3→2': 'Down 3→2',
  'Кут даху фасок': 'Chamfer roof angle',
  'Кут конуса': 'Cone angle',
  'Холодна олива': 'Cold oil',
  '2→3 на {rpm} об/хв цієї коробки, униз — на тій самій швидкості авто. Кільце: один латунний конус 35 × 8 мм, тертя 0,09.':
    '2→3 at {rpm} rpm in this transmission, down at the same road speed. The ring: one brass cone of 35 × 8 mm, friction 0.09.',
  // Phases.
  'нейтраль': 'neutral',
  'переддотик': 'presynchronization',
  'синхронізація': 'synchronization',
  'розблокування': 'unblocking',
  'переліт': 'free flight',
  'включення': 'engagement',
  'увімкнено': 'engaged',
  'хрускіт': 'grind',
  // Steps.
  'Сухарі притискають кільце': 'The struts press the ring',
  'Муфта сходить із фіксатора й штовхає сухарями блокувальне кільце до конуса шестерні. Олива між конусами витискається, і в’язке тертя провертає кільце на пів кроку: тепер його зубці стоять навпроти зубців муфти.':
    'The sleeve leaves its detent and pushes the blocker ring onto the gear\'s cone with the struts. The oil between the cones squeezes out, and its viscous drag turns the ring half a step: now its teeth stand in front of the sleeve\'s teeth.',
  'Фаски впираються, муфта стоїть': 'The chamfers meet, the sleeve stops',
  'Фаски на кінцях зубців муфти лягають на фаски кільця. Далі муфта не йде: кільце притиснуте до конуса й тримає її, доки шестерня крутиться інакше, ніж вал.':
    'The chamfers on the ends of the sleeve\'s teeth come to rest on the ring\'s chamfers. The sleeve goes no further: the ring is pressed on the cone and holds it while the gear turns at another speed than the shaft.',
  'Конус вирівнює оберти': 'The cone matches the speeds',
  'Конус ковзає, і тертя гальмує шестерню разом із первинним валом, зчепленням і проміжним валом: стрілка Δω коротшає. Стовпчики праворуч — нерівність блокування. Момент конуса тримає кільце, момент фасок намагається його повернути. Обидва ростуть із силою однаково, тож поки перший більший, муфта стоїть.':
    'The cone slips, and its friction slows the gear together with the input shaft, the clutch disc and the countershaft: the Δω arrow shrinks. The bars are the blocking inequality. The cone torque holds the ring, the chamfer torque tries to turn it back. Both grow with the force alike, so while the first is larger the sleeve stays put.',
  'Кільце відходить, муфта проходить': 'The ring turns back, the sleeve gets through',
  'Оберти зрівнялися, і конус більше не тримає кільце. Фаски муфти повертають його назад на пів кроку, і муфта проходить крізь його зубці.':
    'The speeds have matched, and the cone no longer holds the ring. The sleeve\'s chamfers turn it back half a step, and the sleeve passes through its teeth.',
  'Муфта входить у вінець': 'The sleeve goes into the dog ring',
  'Муфта долітає до вінця шестерні. За цей переліт опір оливи знову трохи розвів оберти, тож фаски вінця ще раз штовхають шестерню, і муфта насувається на вінець: передачу увімкнено.':
    'The sleeve reaches the gear\'s dog ring. During this short flight the oil\'s drag has pulled the speeds a little apart again, so the dog ring\'s chamfers nudge the gear once more, and the sleeve slides over the dog ring: the gear is engaged.',
  'Сильніше, гостріше, холодніше': 'Harder, sharper, colder',
  'Спробуйте самі. Сильніший поштовх лише прискорює синхронізацію: сила є в обох моментах нерівності й скорочується, тож раніше кільце не пустить. Гостріший дах фасок (100°) порушує нерівність: кільце відходить одразу, муфта проскакує по вінцю й хрустить, і тон падає разом із Δω. Униз синхронізація довша, ніж угору: опір оливи допомагає гальмувати вал і заважає його розганяти, а холодна олива посилює різницю.':
    'Try it yourself. A harder push only speeds up the synchronizing: the force is in both torques of the inequality and cancels, so the ring does not let go any earlier. A sharper chamfer roof (100°) breaks the inequality: the ring turns aside at once, the sleeve skips over the dog ring and grinds, and the pitch falls with Δω. Down takes longer than up: the oil\'s drag helps to slow the shaft and works against speeding it up, and cold oil widens the difference.',
  // The struts' card.
  'Сухар синхронізатора': 'Synchronizer strut',
  'Підпружинений сухар у пазу маточини. Муфта, сходячи з нейтралі, штовхає ним кільце до конуса, і кільце повертається в блокувальне положення ще до того, як фаски муфти дійдуть до нього.':
    'A spring-loaded key in a slot of the hub. As the sleeve leaves neutral it pushes the ring onto the cone with it, and the ring turns into its blocking position before the sleeve\'s chamfers reach it.',
};
