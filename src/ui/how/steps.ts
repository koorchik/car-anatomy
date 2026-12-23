// «How a car works» (#/how[/<step>]): the ten steps of the beginner's route, from a drop of fuel to the wheel, on one
// real car (docs/superpowers/plans/2026-12-23-how-a-car-works.md). A step is data: its word in the address, its words
// on the card, the system in focus, what of it fills the picture and from where, and whether the engine turns. A pure
// module without the DOM and Three.js: the page draws the card from it before the 3D is here, and
// tests/how-steps.test.ts walks it in Node.
//
// The words are the plan's own and their numbers follow from the car's records (figures.ts, the same test).

import { t } from '../../i18n/t.ts';
import { HOW_STEP_IDS, HOW_STEP_TITLES, type HowStepId } from '../../shell/how-steps.ts';
import { formatRoute, type Route, type SectionId } from '../../shell/routes.ts';
import type { CarSystem } from '../../vehicle/car-systems.ts';

/** The car of the whole route: engine, gearbox, propshaft and final drive one behind another, and a clutch pedal. */
export const HOW_CAR = 'bmw-m3-e30';

export { HOW_STEP_IDS, type HowStepId };

/** What fills the picture on a step where the system in focus is too much of it (places.ts finds the parts). */
export type HowPlace = 'cylinder' | 'piston' | 'clutch' | 'axle' | 'rear-wheel' | 'front-spring' | 'front-brake';

/** A chip of the row «Other ways» on the card: another kind of the step's part, on its page. */
export interface HowOther {
  /** Reads on after the row's heading, so in a small letter. */
  readonly label: () => string;
  /** `#/…`. The chip shows only while the registry has the page open (others.ts). */
  readonly href: string;
  /** Shown in its place until its page is open. */
  readonly until?: HowOther;
}

export interface HowStep {
  readonly id: HowStepId;
  /** The card's heading. */
  readonly title: () => string;
  /** One thought in at most three sentences. */
  readonly text: () => string;
  /** The one thing to try on the step, without its opening word. */
  readonly try: () => string;
  /**
   * Whether what `try` asks for is on the page yet. The card shows the line only then: a visitor told to press a pedal
   * that is not there would look for it. The stage that brings a step's control turns it on.
   */
  readonly live: boolean;
  /** The system in focus: the rest of the car fades to a ghost. Null: the whole car. */
  readonly system: CarSystem | null;
  /** Fills the picture; left out, the system in focus does. */
  readonly place?: HowPlace;
  /** From the target toward the camera, in the scene's axes: +X the car's left, +Y up, +Z ahead. */
  readonly from: readonly [number, number, number];
  /** 'turning': the engine turns at the readable speed; 'rest': the part stands still. */
  readonly motion: 'turning' | 'rest';
  /** «Other ways»: other kinds of the same part, the plan's list. */
  readonly others: readonly HowOther[];
  /** The section whose whole catalogue the row ends with: 'All engines: 132'. */
  readonly all: SectionId;
}

export const HOW_STEPS: readonly HowStep[] = [
  {
    id: 'fuel',
    title: HOW_STEP_TITLES.fuel,
    text: () => t('У циліндр, металеву трубу всередині двигуна, заходить повітря, а крихітний розпилювач додає до нього бензин: на повному газі лише одну краплю. Свічка підпалює цю суміш іскрою. За дві тисячні секунди все згоряє, і розжарений газ шукає, куди розширитися.'),
    try: () => t('зменш краплю і подивись, як слабшає спалах.'),
    live: false,
    system: 'engine',
    place: 'cylinder',
    from: [-1, 0.05, 0.3],
    motion: 'turning',
    others: [
      { label: () => t('дизель, де іскри немає'), href: '#/engines/i4d' },
      { label: () => t('упорскування просто в циліндр'), href: '#/cylinder' },
    ],
    all: 'engines',
  },
  {
    id: 'piston',
    title: HOW_STEP_TITLES.piston,
    text: () => t('Тікати газу нікуди, тож він штовхає поршень униз, наче на нього стали три таких авто. Потім поршень виганяє відпрацьований газ, набирає свіже повітря, стискає його, і все починається знову.'),
    try: () => t('покрути двигун рукою і знайди мить, коли газ штовхає.'),
    live: false,
    system: 'engine',
    place: 'piston',
    from: [-1, 0.02, 0.4],
    motion: 'turning',
    others: [
      { label: () => t('лежачі поршні'), href: '#/engines/b4' },
      { label: () => t('замість поршня ротор'), href: '#/engines/r2' },
    ],
    all: 'engines',
  },
  {
    id: 'crank',
    title: HOW_STEP_TITLES.crank,
    text: () => t('Поршень рухається вгору й униз, а колесу треба обертання: стрижень і зігнутий вал роблять одне з іншого, як нога й педаль велосипеда. Кожен циліндр штовхає лише раз на два оберти. Тому їх тут чотири, і працюють вони по черзі.'),
    try: () => t('заведи двигун і натисни газ.'),
    live: false,
    system: 'engine',
    from: [-0.95, 0.12, 0.55],
    motion: 'turning',
    others: [
      { label: () => t('один циліндр'), href: '#/engines/i1' },
      { label: () => t('вісім'), href: '#/engines/v8-cross' },
      { label: () => t('шістнадцять'), href: '#/engines/w16' },
    ],
    all: 'engines',
  },
  {
    id: 'clutch',
    title: HOW_STEP_TITLES.clutch,
    text: () => t('Двигун не вміє крутитися дуже повільно: він заглухне. Тому між ним і колесами стоїть зчеплення: диск, який можна притиснути або відсунути. Поки він ковзає, колеса розкручуються плавно; коли притиснеться, двигун і колеса крутяться разом.'),
    try: () => t('повільно відпусти педаль, і диск притиснеться.'),
    live: false,
    system: 'gearbox',
    place: 'clutch',
    from: [-0.95, 0.28, 0.4],
    motion: 'turning',
    others: [
      { label: () => t('зчеплення з оливи, гідротрансформатор'), href: '#/gearboxes/automatic' },
      { label: () => t('два зчеплення'), href: '#/gearboxes/dct' },
    ],
    all: 'gearboxes',
  },
  {
    id: 'gears',
    title: HOW_STEP_TITLES.gears,
    text: () => t('Мала шестерня крутить велику повільніше, зате сильніше. На першій передачі двигун робить 12 обертів, поки колеса роблять один, тож сили вистачає, щоб рушити. На п\'ятій досить трохи більше ніж трьох, і авто їде швидко.'),
    try: () => t('перемкни передачу й порівняй, як крутяться двигун і колеса.'),
    live: false,
    system: 'gearbox',
    from: [-1, 0.28, -0.1],
    motion: 'turning',
    others: [
      { label: () => t('автомат'), href: '#/gearboxes/automatic' },
      { label: () => t('ланцюг замість шестерень'), href: '#/gearboxes/cvt' },
      { label: () => t('склади свою'), href: '#/gearboxes/designer' },
    ],
    all: 'gearboxes',
  },
  {
    id: 'differential',
    title: HOW_STEP_TITLES.differential,
    text: () => t('На повороті зовнішнє колесо їде довшим шляхом: за повне коло різниця майже 9 метрів. Диференціал крутить обидва колеса й водночас дозволяє одному обганяти друге.'),
    try: () => t('притримай одне колесо й подивись на друге.'),
    live: false,
    system: 'final-drive',
    place: 'axle',
    from: [-0.45, 0.6, -1],
    motion: 'turning',
    others: [
      { label: () => t('сила на передні колеса'), href: '#/drivetrains/fwd' },
      { label: () => t('на всі чотири'), href: '#/drivetrains/full-time' },
    ],
    all: 'drivetrains',
  },
  {
    id: 'tyre',
    title: HOW_STEP_TITLES.tyre,
    text: () => t('Колесо відштовхує дорогу назад, а дорога штовхає авто вперед. Авто тримається за неї чотирма плямами, кожна завбільшки з листівку. Попросиш у шини більше, ніж вона втримає, і колесо крутиться на місці.'),
    try: () => t('газ до підлоги на сухому, а потім на снігу.'),
    live: false,
    system: 'wheels',
    place: 'rear-wheel',
    from: [1, 0.22, -0.55],
    motion: 'rest',
    others: [
      { label: () => t('хто рушить першим'), href: '#/drivetrains' },
      { label: () => t('шина зблизька'), href: '#/suspensions/macpherson?s=tyre' },
    ],
    all: 'drivetrains',
  },
  {
    id: 'spring',
    title: HOW_STEP_TITLES.spring,
    text: () => t('Колесо підстрибує на горбі, а кузов майже спокійний: поштовх забирає пружина. Сама вона ще довго гойдала б авто, тому поруч стоїть амортизатор, який гасить рух.'),
    try: () => t('прибери амортизатор і наїдь ще раз.'),
    live: false,
    system: 'front-suspension',
    place: 'front-spring',
    from: [0.35, 0.22, 1],
    motion: 'rest',
    others: [
      { label: () => t('п\'ять важелів на колесо'), href: '#/suspensions/multilink' },
      { label: () => t('колеса на одній балці'), href: '#/suspensions/twist-beam' },
      { label: () => t('склади свою'), href: '#/suspensions/designer' },
    ],
    all: 'suspensions',
  },
  {
    id: 'brakes',
    title: HOW_STEP_TITLES.brakes,
    text: () => t('Педаль притискає колодки до диска, що крутиться разом із колесом, і рух стає теплом. Зупинка зі 100 км/год могла б закип\'ятити півтора літра води. А тримає авто зрештою шина: на снігу зупинка втричі довша.'),
    try: () => t('натискай сильніше, доки колесо не перестане крутитися.'),
    live: false,
    system: 'brakes',
    place: 'front-brake',
    from: [1, 0.2, -0.45],
    motion: 'rest',
    others: [
      { label: () => t('розділ «Гальма»'), href: '#/brakes', until: { label: () => t('як авто клює носом на гальмах'), href: '#/suspensions/macpherson?s=pitch' } },
    ],
    all: 'suspensions',
  },
  {
    id: 'whole',
    title: HOW_STEP_TITLES.whole,
    text: () => t('Увесь шлях пройдено: крапля, поршень, колінвал, зчеплення, коробка, диференціал, шина. Майже кожну з цих частин роблять по-різному, і двигун може стояти спереду, посередині чи ззаду. Тут можна роздивитися інші варіанти й скласти власне авто.'),
    try: () => t('постав інше авто: Porsche 911 чи Honda Civic.'),
    live: false,
    system: null,
    from: [0.82, 0.42, 0.92],
    motion: 'turning',
    // Its ways on are doors into the whole catalogues (stage H6).
    others: [],
    all: 'car',
  },
];

/** The place of the step an address names in the route, from 0. No word and a word nobody knows are the first step. */
export function howStepAt(path: readonly string[]): number {
  return Math.max(0, HOW_STEP_IDS.indexOf(path[0] as HowStepId));
}

/** The route of a step, for the router. */
export const howRoute = (id: HowStepId): Route => ({ section: 'car', page: 'how', path: [id], query: {} });

/** `#/how/<step>`. */
export const howHref = (id: HowStepId): string => formatRoute(howRoute(id));
