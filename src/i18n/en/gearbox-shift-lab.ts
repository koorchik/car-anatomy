// The shift-quality lab's card (demonstration 10, src/ui/gearbox/shift-quality-lab.ts), shared by the gearbox pages
// that shift under load. Spread into each such page's dictionary: the automatic page's now (stage K12b), the
// dual-clutch page's with stage K13.

export const GEARBOX_SHIFT_LAB_EN: Record<string, string> = {
  'Як перемикати': 'How to shift',
  'Провал моменту': 'Torque dip',
  'Найбільший ривок': 'Peak jerk',
  'Тривалість': 'Duration',
  'Тепло в муфтах': 'Heat in the clutches',
  'Злет обертів': 'Engine flare',
  'Якість перемикання · {from} → {to}': 'Shift quality · {from} → {to}',
  '{j} м/с³': '{j} m/s³',
  '{kj} кДж': '{kj} kJ',
  'Модель': 'Model',
  'Прискорення, м/с²': 'Acceleration, m/s²',
  'Ривок, м/с³': 'Jerk, m/s³',
  'Провал, Н·м': 'Dip, N·m',
  'Час, с': 'Time, s',
  'Тепло, кДж': 'Heat, kJ',
  'KAIST моделював коробку з двома зчепленнями на авто 1600 кг з меншим моментом, тому числа інші; порівнювати варто напрям: швидше перемикання дає більший ривок і менше тепла.':
    'KAIST simulated a dual-clutch transmission on a 1600 kg car with less torque, so the numbers differ; what compares is the direction: a quicker shift gives more jerk and less heat.',
  'Момент на виході, ривок і ковзання муфти під час перемикання': 'Output torque, jerk and clutch slip during the shift',
  'фаза моменту': 'torque phase',
  'інерційна фаза': 'inertia phase',
  'момент на виході': 'output torque',
  'ривок': 'jerk',
  'м/с³': 'm/s³',
  'ковзання муфти {id}': 'slip of clutch {id}',
  // The planetary automatic's cases.
  'Вчасно': 'On time',
  'Фаза моменту: {on} бере момент, а {off} відпускає саме тоді, коли його момент перетинає нуль. Оберти ще ті, що на {from}-й, тож момент на виході падає з першого числа на друге: це провал {dip} Н·м, і жодне керування його не прибере. Далі інерційна фаза: {on} ковзає й тягне двигун до обертів {to}-ї за {s} с, а двигун на цей час віддає менше моменту рівно на те, що вивільняє інерція, тож момент на виході не підскакує.':
    'Torque phase: {on} takes the torque, and {off} lets go exactly when its torque crosses zero. The speeds are still those of gear {from}, so the output torque falls from the first ratio to the second: that is the dip of {dip} N·m, and no control can remove it. Then the inertia phase: {on} slips and pulls the engine down to the speed of gear {to} in {s} s, and meanwhile the engine gives less torque by exactly what the inertia releases, so the output torque does not jump.',
  'Рано': 'Early',
  '{off} відпускає на початку фази моменту, поки {on} ще не тримає. Двигун нічим не тримається і злітає на {flare} об/хв понад оберти {from}-ї передачі, а момент на виході провалюється до {dip} Н·м замість {plainDip}. Потім {on} мусить погасити злет ковзанням: {heat} кДж тепла замість {plainHeat}.':
    '{off} lets go at the start of the torque phase, while {on} does not hold yet. Nothing holds the engine and it flares {flare} rpm above the speed of gear {from}, and the output torque dips by {dip} N·m instead of {plainDip}. Then {on} has to absorb the flare by slipping: {heat} kJ of heat instead of {plainHeat}.',
  'Пізно': 'Late',
  '{off} тримає ще трохи після нуля, а {on} вже стискається далі: дві передачі ввімкнені разом і борються одна з одною. Момент на виході провалюється глибше, на {dip} Н·м замість {plainDip}, а муфти гріються сильніше: {heat} кДж замість {plainHeat}.':
    '{off} holds a little past the zero while {on} keeps clamping harder: two gears are engaged at once and fight each other. The output torque dips deeper, by {dip} N·m instead of {plainDip}, and the clutches get hotter: {heat} kJ instead of {plainHeat}.',
  'Комфорт': 'Comfort',
  'Повільніша фаза моменту й інерційна фаза 0,4 с: ривок лише {jerk} м/с³, але муфта ковзає довше й набирає {heat} кДж тепла.':
    'A slower torque phase and an inertia phase of 0.4 s: the jerk is only {jerk} m/s³, but the clutch slips longer and takes {heat} kJ of heat.',
  'Швидко': 'Quick',
  'Фаза моменту 0,08 с, інерційна 0,15 с: перемикання за {s} с, ривок {jerk} м/с³, тепла лише {heat} кДж. У KAIST та сама картина: швидше перемикання дає більший ривок і менше тепла.':
    'A torque phase of 0.08 s and an inertia phase of 0.15 s: the shift takes {s} s, the jerk is {jerk} m/s³ and the heat only {heat} kJ. KAIST found the same picture: a quicker shift gives more jerk and less heat.',
};
