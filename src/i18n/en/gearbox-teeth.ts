// The tooth lab on the manual gearbox page (stage K8, demonstration 7, src/ui/gearboxes/teeth-lab.ts) and the
// article's tooth figures (teeth-figures.ts). Loaded with the lab's chunk and with the figures' chunk.

export const GEARBOX_TEETH_EN: Record<string, string> = {
  'Шестірня': 'Pinion',
  'Менша шестерня пари, із заданими кількістю зубців, зміщенням і нахилом. Її зубці нарізала рейка, тож якщо зубців замало, рейка підрізала їх біля основи.':
    'The smaller gear of the pair, with the tooth count, profile shift and helix angle you set. Its teeth were cut by a rack, so if there are too few of them, the rack has undercut them at the root.',
  'Колесо': 'Wheel',
  'Більша шестерня пари, 30 зубців. Вона бере зміщення шестірні з протилежним знаком, тож міжосьова відстань не змінюється.':
    'The larger gear of the pair, 30 teeth. It takes the pinion’s shift with the opposite sign, so the center distance stays the same.',
  'Вал': 'Shaft',
  'Вал, на якому сидить шестерня.': 'The shaft the gear sits on.',
  'Основне коло': 'Base circle',
  'Коло, з якого змотується нитка, що малює евольвенту. Нижче нього евольвенти немає.':
    'The circle the string unwinds from as it draws the involute. There is no involute below it.',
  'Лінія зачеплення': 'Line of action',
  'Спільна дотична до двох основних кіл. Зубці торкаються лише на ній, і сила між ними йде вздовж неї. Помаранчева ділянка — там, де обидва профілі евольвентні: тут пара справді в контакті.':
    'The common tangent of the two base circles. The teeth touch only on it, and the force between them acts along it. The orange stretch is where both profiles are involute: there a pair really is in contact.',
  'Лінія контакту': 'Contact line',
  'Де зараз торкаються зубці. У прямозубої пари це відрізок уздовж усього зубця, у косозубої він іде навскіс, і пар у контакті більше.':
    'Where the teeth touch now. On a spur pair it runs along the whole tooth; on a helical pair it slants across, and more pairs are in contact.',
  'Нитка малює евольвенту': 'A string draws the involute',
  'Намотай на коло нитку й змотуй її натягнутою: кінець нитки малює евольвенту. Це коло називають основним. Нитка завжди перпендикулярна до кривої, тож дві евольвенти тиснуть одна на одну вздовж однієї прямої, і пара крутиться рівно.':
    'Wind a string around a circle and unwind it, keeping it taut: its end draws an involute. That circle is the base circle. The string is always perpendicular to the curve, so two involutes push on each other along one straight line, and the pair turns smoothly.',
  'Зубці торкаються лише на спільній дотичній до двох основних кіл (синя лінія). Точка контакту біжить нею від вершини зубця колеса до вершини зубця шестірні (помаранчева ділянка). Поки одна пара не вийшла, наступна вже ввійшла: у контакті то одна, то дві пари, у середньому ε_α = {e}.':
    'The teeth touch only on the common tangent of the two base circles (the blue line). The contact point runs along it from the tip of the wheel’s tooth to the tip of the pinion’s (the orange stretch). Before one pair leaves, the next has come in: sometimes one pair is in contact, sometimes two; ε_α = {e} on average.',
  'Замало зубців: підрізання': 'Too few teeth: undercut',
  'Коли зубців лише 12, вершина зубця колеса мала б торкатися шестірні нижче основного кола, де евольвенти немає. Рейка, що нарізає шестірню, там і вирізає метал: зубець має талію (червоне), евольвента починається вище, і в контакті в середньому {e} пари замість {iso} за формулою. Підрізаний зубець ще й слабший біля основи.':
    'With 12 teeth the tip of the wheel’s tooth wants to touch the pinion below its base circle, where there is no involute. The rack that cuts the pinion removes metal right there: the tooth gets a waist (red), the involute starts higher, and {e} pairs are in contact on average instead of {iso} by the formula. An undercut tooth is also weaker at the root.',
  'Зміщення профілю': 'Profile shift',
  'Відсунь рейку від осі на x модулів, і вона наріже ті самі 12 зубців товщими біля основи й тоншими на вершині. Із x = (17 − 12)/17 = {x} талії немає, а перекриття знову {e}. Колесо бере зміщення −{x}, тож міжосьова відстань та сама.':
    'Move the rack x modules away from the axis and it cuts the same 12 teeth thicker at the root and thinner at the tip. With x = (17 − 12)/17 = {x} the waist is gone and the contact ratio is {e} again. The wheel takes a shift of −{x}, so the center distance stays the same.',
  'Кут нахилу': 'Helix angle',
  'Косий зубець заходить у зачеплення поступово, від одного торця до другого: лінії контакту йдуть навскіс. На всій ширині вінця в контакті в середньому {g} пари: ε_γ = ε_α + ε_β = {a} + {b}. Жорсткість зачеплення майже не скаче від зубця до зубця, і пара завиває на {db} дБ тихіше за прямозубу.':
    'A helical tooth comes into mesh gradually, from one face to the other: the contact lines slant. Across the whole face width {g} pairs are in contact on average: ε_γ = ε_α + ε_β = {a} + {b}. The mesh stiffness hardly varies from tooth to tooth, and the pair whines {db} dB quieter than a spur pair.',
  'Помилка фази': 'Phase error',
  'Постав колесо зі зсувом на пів кроку, і зубець стане на зубець: колеса заклинить. Червоні точки — там, де контури заходять один в одного. Зазору між зубцями вистачає лише на одну-дві соті кроку. У простій парі зубець сам знаходить западину, але шестерню, зачеплену з кількома одразу (сателіти, два проміжні вали), збирають за мітками: там фазу треба витримати.':
    'Set the wheel half a pitch off and tooth lands on tooth: the gears bind. The red dots are where the outlines run into each other. The backlash between the teeth allows for only one or two hundredths of a pitch. In a simple pair a tooth finds its space by itself, but a gear in mesh with several at once (planets, twin countershafts) is assembled to timing marks: there the phase must be held.',
  'Спробуй самі': 'Try it yourself',
  'Менше зубців — менше перекриття й раніше підрізання. Додатне зміщення прибирає підрізання, але загострює вершину. Нахил додає перекриття по ширині. «Реально» крутить шестірню на {rpm} об/хв і дає почути, як пара завиває: тон дорівнює кількості зубців, помноженій на оберти за секунду.':
    'Fewer teeth mean a lower contact ratio and undercutting sooner. A positive shift removes the undercut but sharpens the tip. A helix adds contact ratio across the face width. “Real” turns the pinion at {rpm} rpm and lets you hear the pair whine: the tone is the tooth count times the revolutions per second.',
  '{e} (за формулою {iso})': '{e} ({iso} by the formula)',
  'стоїть': 'stands still',
  '{hz} Гц': '{hz} Hz',
  'Робоча ділянка коротша, ніж за формулою (червоний відрізок лінії зачеплення): вершина зубця мала б торкатися зубця парного колеса там, де в того немає евольвенти.':
    'The active stretch is shorter than the formula says (the red stretch of the line of action): a tooth tip would have to touch its mate where the mate has no involute.',
  'Підрізання: рейка вирізала метал біля основи зубця (червоне).': 'Undercut: the rack has cut metal away at the root of the tooth (red).',
  'Вершина загострена: бічні поверхні зубця сходяться нижче кола вершин.': 'Pointed tip: the tooth’s flanks meet below the tip circle.',
  'Вершина затонка: {s} модуля, а треба щонайменше {min}.': 'Tip too thin: {s} of a module; at least {min} is needed.',
  'Колеса заклинило: зубці колеса стоять на зубцях шестірні.': 'The gears bind: the wheel’s teeth sit on top of the pinion’s.',
  '{n} кроку': '{n} of a pitch',
  'Пауза': 'Pause',
  'Грати': 'Play',
  '{s} у перерізі, {f} на всій ширині': '{s} in cross-section, {f} across the full width',
  'Закрити': 'Close',
  'лінія зачеплення': 'line of action',
  'робоча ділянка': 'active stretch',
  'контакт': 'contact',
  'підрізання, перетин': 'undercut, overlap',
  'Пар у контакті': 'Pairs in contact',
  'ε_γ, середнє': 'ε_γ, average',
  'Тон зубців': 'Tooth tone',
  'Звук — у режимі «Реально».': 'Sound plays in “Real” mode.',
  'Зубців у шестірні, z': 'Pinion teeth, z',
  'Зміщення профілю, x': 'Profile shift, x',
  'без підрізання': 'no undercut',
  'Кут нахилу, β': 'Helix angle, β',
  'Помилка фази колеса': 'Wheel phase error',
  'Модуль {m} мм, кут профілю 20°, ширина вінця {b} мм, колесо на {z} зубців. Шестірня крутиться за годинниковою стрілкою й веде колесо.':
    'Module {m} mm, pressure angle 20°, face width {b} mm, wheel with {z} teeth. The pinion turns clockwise and drives the wheel.',
  'Назад': 'Back',
  'Ще раз': 'Again',
  'Далі': 'Next',
  'Зачеплення в торцевому перерізі': 'The mesh in the transverse section',
  'Нитка змотується з основного кола й малює евольвенту': 'A string unwinds from the base circle and draws the involute',
  'Скільки пар зубців у контакті': 'How many pairs of teeth are in contact',
  'Кількість пар у контакті протягом трьох кроків зубців. Угорі прямозуба пара 19/30: у середньому ε_α = {a}. Унизу та сама пара з нахилом 25° на всій ширині вінця: ε_γ = {g}.':
    'Pairs in contact over three tooth pitches. Top: the spur pair 19/30, ε_α = {a} on average. Bottom: the same pair with a 25° helix, across the whole face width: ε_γ = {g}.',
  'Лінія зачеплення (синя), її робоча ділянка (помаранчева) і пари в контакті: зараз {n}, у середньому ε_α = {e}.':
    'The line of action (blue), its active stretch (orange) and the pairs in contact: {n} now, ε_α = {e} on average.',
};
