// The words of the brake designer that the car builder says too (stage B8d): the cars and the starts by name, and what the
// model finds in a design. The rest of the designer's words stay with its page (src/ui/brakes/designer/words.ts).

import type { BrakeDiagnosis, DiagnosisId } from '../brake-designer/diagnostics.ts';
import type { BrakePreset } from '../brake-designer/presets.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { carBodyById } from './car-bodies.ts';
import type { BodyCarId } from './ids.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const inG = (g: number): string => t('{g} g', { g: num(g, 2) });

// ---- The donors and the starts ----

export const donorName = (car: BodyCarId): string => carBodyById(car)!.name;

export const IDEAS: Readonly<Record<string, { name: () => string; note: () => string }>> = {
  'gt4-drums': {
    name: () => t('GT4 на барабанах'),
    note: () => t('Барабани всередині 20-дюймових коліс GT4. Перше гальмування таке саме, бо його обмежують шини. Подивися на десяте.'),
  },
  'luaz-ceramic': {
    name: () => t('ЛуАЗ із керамікою GT4'),
    note: () => t('Керамічні диски й скоби GT4, зменшені під 13-дюймові ободи ЛуАЗ. Шини лишилися свої, тож перше гальмування коротше лише трохи. Зате десяте майже таке саме, як перше.'),
  },
  'gt4-gt3-split': {
    name: () => t('GT4 з розподілом GT3'),
    note: () => t('Гальмівну силу розподілено між осями так, як ідеально для 911 GT3 з двигуном позаду. Задні поршні для цього менші, ніж у GT4, але на межі шин навіть така сила для задньої осі завелика.'),
  },
};

const OPTIONS: Readonly<Record<string, () => string>> = { iron: () => t('чавунні диски') };

export function presetName({ id, car, option, kind }: BrakePreset): string {
  if (kind === 'idea') return IDEAS[id]!.name();
  return option === null ? donorName(car) : `${donorName(car)}, ${OPTIONS[option]?.() ?? option}`;
}

// ---- The findings ----

interface Finding {
  title: (v: Values) => string;
  text: (v: Values) => string;
  fix?: (v: Values) => string;
}
type Values = BrakeDiagnosis['values'];

const WHOSE = [() => t('Передні'), () => t('Задні')] as const;
const deg = (v: number): string => num(v);

export const FINDINGS: Readonly<Record<DiagnosisId, Finding>> = {
  weak: {
    title: () => t('Гальма заслабкі'),
    text: (v) => t('Навіть із силою 500 Н на педалі гальмівний шлях зі 100 км/год — {m} м. Стандарт FMVSS 135 дозволяє {limit} м.', { m: num(v.metres!, 1), limit: num(v.limit!) }),
    fix: () => t('Більші диски чи барабани, більші поршні або підсилювач.'),
  },
  'pedal-heavy': {
    title: () => t('Сили ноги не вистачає'),
    text: (v) => t('Із силою {n} Н на педалі гальма дають {g} g, а шини втримали б {tyre} g. Решта зчеплення лишається невикористаною.', { n: num(v.force!), g: num(v.g!, 2), tyre: num(v.tyreG!, 2) }),
    fix: () => t('Сильніший підсилювач, менший головний циліндр або більші поршні.'),
  },
  'axle-weak': {
    title: (v) => t('{whose} гальма заслабкі для своїх шин', { whose: WHOSE[v.axle as 0 | 1]() }),
    text: (v) => t('Навіть із силою {n} Н на педалі вони не використовують усього зчеплення шин, хоч на другій осі сили досить. Авто сповільнюється на {g} g, а шини втримали б {tyre} g.', { n: num(v.force!), g: num(v.g!, 2), tyre: num(v.tyreG!, 2) }),
    fix: () => t('Більший диск чи барабан або більші поршні на цій осі.'),
  },
  'pedal-long': {
    title: () => t('Педаль упирається зарано'),
    text: (v) => t('Хід головного циліндра закінчується раніше, ніж гальма дадуть 1 g: педаль пройшла {mm} мм і вперлася.', { mm: num(v.travelM! * 1000) }),
    fix: () => t('Більший головний циліндр, довший його хід або менші поршні в скобах.'),
  },
  'rear-first': {
    title: (v) => (v.z! < 0.005 ? t('Задні шини завжди ближчі до межі') : t('Від {g} першими блокуються задні', { g: inG(v.z!) })),
    text: (v) => t('Шини тримають до {tyre}. Заблоковане заднє колесо не опирається бічній силі, і авто розвертає. ABS з електронним розподілом цього не допускає, а без неї можна лише тиснути на педаль обережно.', { tyre: inG(v.tyreG!) }),
    fix: () => t('Менші поршні ззаду, більші спереду або регулятор.'),
  },
  fade: {
    title: (v) => t('Гальма слабшають від нагріву: шлях довший у {n} раза', { n: num(v.times!, 1) }),
    text: (v) => t('Перше гальмування — {a} м, десяте — {b} м. Гаряча накладка втрачає тертя, а нога вже тисне на повну силу.', { a: num(v.first!, 1), b: num(v.tenth!, 1) }),
    fix: () => t('Диски замість барабанів, більше металу або колодки, які й гарячими зберігають тертя.'),
  },
  'pedal-fade': {
    title: () => t('До десятого гальмування педаль важчає'),
    text: (v) => t('Тертя впало, і на педаль треба тиснути з силою {b} Н замість {a} Н. Гальмівний шлях від цього ще не довшає.', { a: num(v.first!), b: num(v.tenth!) }),
  },
  'disc-hot': {
    title: (v) => t('{whose} перегріваються: {c} °C після десяти гальмувань', { whose: WHOSE[v.axle as 0 | 1](), c: deg(v.temp!) }),
    text: (v) => t('Чавун гарячіший за {limit} °C: за такої температури змінює колір червона термофарба. Довго її не витримує ні диск, ні барабан.', { limit: deg(v.limit!) }),
    fix: () => t('Більший або товщий диск чи барабан, вентильований диск замість суцільного.'),
  },
  'track-hot': {
    title: (v) => t('{whose} на треку розжарюються до {c} °C', { whose: WHOSE[v.axle as 0 | 1](), c: deg(v.temp!) }),
    text: (v) => t('Це п’ять кіл траси сайту на межі шин. Для дороги це не біда, а на треку чавуну, гарячішому за {limit} °C, потрібні повітроводи й перегонові колодки.', { limit: deg(v.limit!) }),
  },
  'fluid-boils': {
    title: () => t('Рідина закипає'),
    text: (v) => t('Вона нагрівається до {c} °C, а кипить на {b} °C. Пара стискається, і педаль провалюється, хоч накладки ще тримають.', { c: deg(v.temp!), b: deg(v.boils!) }),
    fix: () => t('Свіжа рідина вищого класу або гальма, що гріються менше.'),
  },
  'descent-lost': {
    title: () => t('На довгому спуску гальма не втримують авто'),
    text: (v) => v.locks ? t('Спуск 8 % на швидкості 60 км/год без допомоги двигуна: на такій слизькій дорозі колеса однієї осі заблокуються раніше, ніж гальма зможуть утримати авто.') : t('Спуск 8 % на швидкості 60 км/год без допомоги двигуна: через {min} хв авто розганяється, хоч педаль натиснуто до підлоги.', { min: num(v.after! / 60) }),
    fix: (v) => v.locks ? t('ABS або інший розподіл гальмівної сили між осями.') : t('Більше металу в гальмах, а на справжньому спуску — нижча передача.'),
  },
  'no-booster': {
    title: () => t('Без підсилювача авто не зупинити вчасно'),
    text: (v) => t('Якщо він відмовить, гальмівний шлях зі 100 км/год буде {m} м. Стандарт дозволяє {limit} м.', { m: num(v.metres!), limit: num(v.limit!) }),
    fix: () => t('Менший головний циліндр, довший важіль педалі або більші поршні.'),
  },
  'one-circuit': {
    title: (v) => (v.circuit === 0 ? t('Без першого контуру авто майже не гальмує') : t('Без другого контуру авто майже не гальмує')),
    text: (v) => t('З одним контуром гальмівний шлях зі 100 км/год буде {m} м. Стандарт дозволяє {limit} м.', { m: num(v.metres!), limit: num(v.limit!) }),
    fix: () => t('Інший поділ на контури або сильніші гальма на осі, що лишається.'),
  },
  parking: {
    title: () => t('Ручник не тримає на ухилі'),
    text: (v) => t('Він тримає на ухилі {g} %, а стандарт вимагає {limit} %.', { g: num(100 * v.grade!), limit: num(100 * v.limit!) }),
    fix: () => t('Більша сила на важелі, більший барабан ручника або мотор на скобі.'),
  },
  'parking-tyres': {
    title: () => t('На крутому ухилі ковзають самі шини'),
    text: (v) => t('Ручник тримає лише задні колеса, а їхні шини на цій дорозі втримають авто на ухилі {g} %.', { g: num(100 * v.grade!) }),
  },
  'self-lock': {
    title: (v) => (v.axle === 2 ? t('Ручник самоклинить') : t('{whose} барабани самоклинять', { whose: WHOSE[v.axle as 0 | 1]() })),
    text: () => t('Барабан тягне колодку на себе сильніше, ніж її притискає циліндр. Досить торкнутися педалі, і колесо стає.'),
    fix: () => t('Коротша накладка, вісь колодки далі від центра, менш чіпка накладка або проста схема.'),
  },
};
