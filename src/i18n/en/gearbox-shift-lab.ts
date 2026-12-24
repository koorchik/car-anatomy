// The shift-quality lab's card (demonstration 10, src/ui/gearbox/shift-quality-lab.ts), shared by the gearbox pages
// that shift under load: a dictionary of its own (gearbox-shift-lab), which the chunks of the automatic page (stage
// K12b) and of the dual-clutch page (stage K13) both register, with the cases of both boxes.

export const GEARBOX_SHIFT_LAB_EN: Record<string, string> = {
  'Лабораторія': 'Lab',
  '{rpm} об/хв · {nm} Н·м': '{rpm} rpm · {nm} N·m',
  'с': 's',
  'Як перемикати': 'How to shift',
  'Провал моменту': 'Torque dip',
  'Найбільший ривок': 'Peak jerk',
  'Тривалість': 'Duration',
  'Тепло в муфтах': 'Heat in the clutches',
  'Злет обертів': 'Engine flare',
  '{j} м/с³': '{j} m/s³',
  '{kj} кДж': '{kj} kJ',
  'Модель': 'Model',
  'Прискорення, м/с²': 'Acceleration, m/s²',
  'Ривок, м/с³': 'Jerk, m/s³',
  'Провал, Н·м': 'Dip, N·m',
  'Час, с': 'Time, s',
  'Тепло, кДж': 'Heat, kJ',
  'KAIST моделював коробку з двома зчепленнями для авто масою 1600 кг і з меншим моментом, тому числа інші; порівнювати варто напрям: швидше перемикання дає більший ривок і менше тепла.':
    'KAIST simulated a dual-clutch transmission on a 1600 kg car with less torque, so the numbers differ; what is worth comparing is the trend: a quicker shift gives more jerk and less heat.',
  'Момент на виході, ривок і ковзання муфти під час перемикання': 'Output torque, jerk and clutch slip during the shift',
  'фаза моменту': 'torque phase',
  'інерційна фаза': 'inertia phase',
  'момент на виході': 'output torque',
  'ривок': 'jerk',
  'м/с³': 'm/s³',
  'ковзання муфти {id}': 'slip of clutch {id}',
  // The planetary automatic's cases.
  'Вчасно': 'On time',
  'Фаза моменту: {on} бере момент, а {off} відпускає саме тоді, коли його момент перетинає нуль. Оберти ще ті, що на {from}-й, тож момент на виході падає з рівня нижчої передачі до рівня вищої: це провал {dip} Н·м, і жодне керування його не прибере. Далі інерційна фаза: {on} ковзає й тягне двигун до обертів {to}-ї за {s} с, а двигун на цей час віддає менше моменту — рівно на стільки, скільки вивільняє інерція, тож момент на виході не підскакує.':
    'Torque phase: {on} takes the torque, and {off} lets go exactly when its torque crosses zero. The speeds are still those of gear {from}, so the output torque falls from the level of the old ratio to that of the new one: that is the dip of {dip} N·m, and no control strategy can remove it. Then the inertia phase: {on} slips and pulls the engine down to the speed of gear {to} in {s} s, and meanwhile the engine cuts its torque by exactly what the inertia releases, so the output torque does not jump.',
  'Рано': 'Early',
  '{off} відпускає на початку фази моменту, поки {on} ще не тримає. Двигуна ніщо не тримає, і він злітає на {flare} об/хв понад оберти {from}-ї передачі, а момент на виході провалюється на {dip} Н·м замість {plainDip}. Потім {on} мусить погасити злет ковзанням: {heat} кДж тепла замість {plainHeat}.':
    '{off} lets go at the start of the torque phase, before {on} holds. Nothing holds the engine back, so it flares {flare} rpm above the speed of gear {from}, and the output torque dips by {dip} N·m instead of {plainDip}. Then {on} has to absorb the flare by slipping: {heat} kJ of heat instead of {plainHeat}.',
  'Пізно': 'Late',
  '{off} тримає ще трохи після нуля, а {on} вже стискається далі: дві передачі ввімкнені разом і борються одна з одною. Момент на виході провалюється глибше, на {dip} Н·м замість {plainDip}, а муфти гріються сильніше: {heat} кДж замість {plainHeat}.':
    '{off} holds a little past zero while {on} keeps clamping harder: two gears are engaged at once and fight each other. The output torque dips deeper, by {dip} N·m instead of {plainDip}, and the clutches get hotter: {heat} kJ instead of {plainHeat}.',
  'Комфорт': 'Comfort',
  'Інерційна фаза 0,4 с замість 0,2 с: ривок {jerk} м/с³ проти {plainJerk} у звичайному перемиканні, але муфта ковзає довше й набирає {heat} кДж тепла замість {plainHeat}.':
    'An inertia phase of 0.4 s instead of 0.2 s: a jerk of {jerk} m/s³ against {plainJerk} in the ordinary shift, but the clutch slips longer and takes {heat} kJ of heat instead of {plainHeat}.',
  'Швидко': 'Quick',
  'Фаза моменту 0,08 с, інерційна 0,15 с: перемикання за {s} с, ривок {jerk} м/с³, тепла лише {heat} кДж. У KAIST та сама картина: швидше перемикання дає більший ривок і менше тепла.':
    'A torque phase of 0.08 s and an inertia phase of 0.15 s: the shift takes {s} s, the jerk is {jerk} m/s³ and the heat only {heat} kJ. KAIST found the same picture: a quicker shift gives more jerk and less heat.',
  // The dual-clutch box's cases (dctShiftCases).
  'Друга вже ввімкнена на парному валу, тож перемикання — лише обмін зчеплень. Фаза моменту: {on} стискається й бере момент, а {off} відпускає саме тоді, коли його момент перетинає нуль. Оберти ще ті, що на {from}-й, тож момент на виході падає з рівня нижчої передачі до рівня вищої: провал {dip} Н·м, але не до нуля, як у механічній коробці. Далі {on} ковзає й тягне двигун до обертів {to}-ї за {s} с, а двигун на цей час віддає менше: це «брап» у вихлопі.':
    'Second is already engaged on the even shaft, so the shift is only a swap of the clutches. Torque phase: {on} clamps and takes the torque, and {off} lets go just as its torque crosses zero. The speeds are still those of gear {from}, so the output torque falls from the level of the old ratio to that of the new one: a dip of {dip} N·m, but, unlike in a manual, not all the way to zero. Then {on} slips and pulls the engine down to the speed of gear {to} in {s} s, and meanwhile the engine gives less torque: that is the “brap” from the exhaust.',
  '{off} відпускає на початку фази моменту, поки {on} ще не тримає. Двигуна ніщо не тримає, і він злітає на {flare} об/хв понад оберти {from}-ї, а момент на виході провалюється на {dip} Н·м замість {plainDip}. Потім {on} мусить погасити злет ковзанням: {heat} кДж тепла замість {plainHeat}.':
    '{off} lets go at the start of the torque phase, before {on} holds. Nothing holds the engine back, so it flares {flare} rpm above the speed of gear {from}, and the output torque dips by {dip} N·m instead of {plainDip}. Then {on} has to absorb the flare by slipping: {heat} kJ of heat instead of {plainHeat}.',
  '{off} тримає ще трохи після нуля, а {on} вже стискається далі: обидва зчеплення замкнені на різних передачах і борються одне з одним. Момент на виході провалюється глибше, на {dip} Н·м замість {plainDip}, а диски гріються сильніше: {heat} кДж замість {plainHeat}.':
    '{off} holds a little past zero while {on} keeps clamping: both clutches are closed on different gears and fight each other. The output torque dips deeper, by {dip} N·m instead of {plainDip}, and the plates heat up more: {heat} kJ instead of {plainHeat}.',
  'Фаза моменту 0,14 с замість 0,1 с, інерційна 0,4 с замість 0,2 с: ривок {jerk} м/с³ проти {plainJerk} під час звичайного перемикання, але зчеплення ковзає довше й набирає {heat} кДж тепла замість {plainHeat}.':
    'A torque phase of 0.14 s instead of 0.1 s, an inertia phase of 0.4 s instead of 0.2 s: a jerk of {jerk} m/s³ versus {plainJerk} in an ordinary shift, but the clutch slips longer and takes {heat} kJ of heat instead of {plainHeat}.',
  'Фаза моменту 0,06 с, інерційна 0,12 с: перемикання за {s} с, ривок {jerk} м/с³, тепла лише {heat} кДж. У KAIST та сама картина: швидше перемикання дає більший ривок і менше тепла.':
    'A torque phase of 0.06 s, an inertia phase of 0.12 s: the shift takes {s} s, the jerk is {jerk} m/s³, the heat only {heat} kJ. KAIST shows the same: a quicker shift gives more jerk and less heat.',
  '{from} → {to}: {case}': '{from} → {to}: {case}',
};
