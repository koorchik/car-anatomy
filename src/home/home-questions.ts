// The questions of the home page: a visitor who comes with one ('why does a car dive when it brakes?') goes straight to
// the model that answers it. Every demonstration of the gearbox pages and every scene of the drivetrains', suspensions'
// and brakes' pages has a question here, by the address that opens it (?demo=, ?s=); the engines have theirs by what
// the page shows over the engine. tests/home-questions.test.ts holds the list to the pages' own lists, which this file
// cannot import: they bring the sections' data and text, and the home page comes without them.
//
// The first of a section's questions are the ones in sight, so the plainest stand first.

import { t } from '../i18n/t.ts';
import { sectionLabel } from '../shell/menu-model.ts';
import type { SectionId } from '../shell/routes.ts';

export interface Question {
  ask: () => string;
  href: string;
  /** Its scene is planned and no page shows it yet: the question waits. The stage that makes the scene takes this off. */
  soon?: true;
}

/** Every question, by the section whose page answers it. */
export const QUESTIONS: Readonly<Record<Exclude<SectionId, 'car'>, readonly Question[]>> = {
  engines: [
    { ask: () => t('Чому рядна четвірка вібрує?'), href: '#/engines/i4?l=forces' },
    // Its answer is a sound: `l=` takes off the arrows and the layers another question left on.
    { ask: () => t('Звідки у V8 бурчання?'), href: '#/engines/v8-cross?l=' },
    { ask: () => t('Куди дівається олива на повороті?'), href: '#/sump' },
    { ask: () => t('Як олива доходить до підшипників?'), href: '#/engines/i4?l=oil' },
  ],
  gearboxes: [
    { ask: () => t('Що робить зчеплення, коли авто рушає?'), href: '#/gearboxes/manual-rwd?demo=pull-away' },
    { ask: () => t('Чому автомат не глухне, коли авто стоїть?'), href: '#/gearboxes/automatic?demo=converter' },
    { ask: () => t('Навіщо колесам однієї осі крутитися по-різному?'), href: '#/gearboxes/differential?demo=diff' },
    { ask: () => t('Чому шестерні крутяться навіть у нейтралі?'), href: '#/gearboxes/manual-rwd?demo=always-turning' },
    { ask: () => t('Як синхронізатор зрівнює оберти перед увімкненням передачі?'), href: '#/gearboxes/manual-rwd?demo=synchro' },
    { ask: () => t('Чому зубці шестерень саме такої форми?'), href: '#/gearboxes/manual-rwd?demo=teeth' },
    { ask: () => t('Чому після перемикання падають оберти?'), href: '#/gearboxes/manual-rwd?demo=shifting' },
    { ask: () => t('Навіщо маховику пружини всередині?'), href: '#/gearboxes/manual-rwd?demo=dmf' },
    { ask: () => t('Чому авто смикається, коли різко додати газу?'), href: '#/gearboxes/manual-rwd?demo=shunt' },
    { ask: () => t('Чому коробка виє?'), href: '#/gearboxes/manual-rwd?demo=gear-sound' },
    { ask: () => t('Хто швидше перемикає механіку: водій чи робот?'), href: '#/gearboxes/manual-rwd/bmw-m3-e46?demo=smg' },
    { ask: () => t('Як автомат робить вісім передач із чотирьох планетарних рядів?'), href: '#/gearboxes/automatic?demo=matrix' },
    { ask: () => t('Від чого залежить, м’яко чи з ривком перемикає автомат?'), href: '#/gearboxes/automatic?demo=shift' },
    { ask: () => t('Як варіатор обходиться без передач?'), href: '#/gearboxes/cvt?demo=belt' },
    { ask: () => t('Навіщо коробці два зчеплення?'), href: '#/gearboxes/dct?demo=next' },
    { ask: () => t('Що відчуває водій, коли зчеплення міняються ролями?'), href: '#/gearboxes/dct?demo=lab' },
    { ask: () => t('Чому оберти двигуна гібрида не залежать від швидкості авто?'), href: '#/gearboxes/power-split?demo=split' },
    { ask: () => t('Чому мотоцикл перемикає передачі без зчеплення?'), href: '#/gearboxes/sequential?demo=dogs' },
    { ask: () => t('Чому карданний шарнір крутить вал нерівномірно?'), href: '#/gearboxes/differential?demo=cardan' },
  ],
  drivetrains: [
    { ask: () => t('Авто з яким приводом рушить на снігу першим?'), href: '#/drivetrains?g=snow' },
    { ask: () => t('Як авто рушає, коли одне ведуче колесо на льоду?'), href: '#/drivetrains/fwd?s=ice&demo=edl' },
    { ask: () => t('Куди поїде авто, якщо додати газу на повороті?'), href: '#/drivetrains/fr?s=corner&demo=corner' },
    { ask: () => t('Яким шляхом тяга йде від двигуна до коліс?'), href: '#/drivetrains/fr?s=flow' },
    { ask: () => t('До якої швидкості авто з повним приводом розганяється краще?'), href: '#/drivetrains/fwd?s=launch&demo=launch' },
    { ask: () => t('Чому кермо тягне вбік на повному газі?'), href: '#/drivetrains/fwd?s=steer' },
    { ask: () => t('Чи рушить авто з повним приводом, коли передні колеса на льоду?'), href: '#/drivetrains/centre-lsd?s=ice' },
    { ask: () => t('Чому позашляховик застрягає з одним колесом у повітрі?'), href: '#/drivetrains/full-time?s=air' },
    { ask: () => t('Чому із заблокованим повним приводом авто впирається на крутому повороті?'), href: '#/drivetrains/part-time?s=tight-turn' },
    { ask: () => t('Навіщо позашляховику знижена передача?'), href: '#/drivetrains/part-time?s=low' },
    { ask: () => t('Чому момент ділять 41 на 59, а не навпіл?'), href: '#/drivetrains/centre-lsd?s=split' },
    { ask: () => t('Коли муфта підключає другу вісь?'), href: '#/drivetrains/hang-on?s=timeline' },
    { ask: () => t('Як привід допомагає авто повернути?'), href: '#/drivetrains/vectoring?s=vector&demo=vector' },
  ],
  suspensions: [
    { ask: () => t('Чому авто хилиться на повороті?'), href: '#/suspensions/macpherson?s=roll' },
    { ask: () => t('Чому авто клює носом на гальмах?'), href: '#/suspensions/macpherson?s=pitch' },
    { ask: () => t('Що робить підвіска, коли колесо наїжджає на перешкоду?'), href: '#/suspensions/macpherson?s=bump' },
    { ask: () => t('Чому авто виносить назовні повороту?'), href: '#/suspensions/macpherson?s=handling' },
    { ask: () => t('Чи краще тримає жорстка підвіска на поганій дорозі?'), href: '#/suspensions/macpherson?s=road' },
    { ask: () => t('Чому внутрішнє колесо повертає крутіше за зовнішнє?'), href: '#/suspensions/macpherson?s=steering' },
    { ask: () => t('Чому порожнє авто трясе більше, ніж завантажене?'), href: '#/suspensions/macpherson?s=springs' },
    { ask: () => t('Чому колесо нахиляється, коли підвіска стискається?'), href: '#/suspensions/double-wishbone?s=travel' },
    { ask: () => t('На якій частоті колесо починає стрибати?'), href: '#/suspensions/macpherson?s=shaker' },
    { ask: () => t('Що змінює активна підвіска на тій самій дорозі?'), href: '#/suspensions/macpherson?s=active' },
    { ask: () => t('Чому на нерозрізному мосту одне колесо нахиляє друге?'), href: '#/suspensions/live-axle?s=axle' },
    { ask: () => t('Скільки зчеплення лишається в кожної шини на колі?'), href: '#/suspensions/macpherson?s=lap' },
  ],
  tyres: [
    { ask: () => t('Чому зимові шини влітку тримають гірше?'), href: '#/tyres?g=dry' },
    { ask: () => t('Чому шина тримає, лише коли трохи ковзає?'), href: '#/tyres/street?s=patch' },
  ],
  brakes: [
    // On the M3 of this page: the fixed caliper's Cayman GT4 is the exception, its rear brakes are too strong for it.
    { ask: () => t('Чому передні гальма сильніші за задні?'), href: '#/brakes/floating?s=balance' },
    { ask: () => t('Чому гальма слабшають, коли перегріються?'), href: '#/brakes/fixed?s=heat' },
    { ask: () => t('Як нога зупиняє авто вагою понад тонну?'), href: '#/brakes/floating?s=press' },
    { ask: () => t('Що робить ABS, коли педаль тремтить?'), href: '#/brakes/fixed?s=abs' },
    { ask: () => t('Чому барабан гальмує сильніше, ніж на нього тиснуть?'), href: '#/brakes/drum?s=servo' },
    { ask: () => t('Куди тягне авто, коли праві колеса на льоду?'), href: '#/brakes/fixed?s=mu-split' },
    { ask: () => t('Куди дівається енергія, коли гальмує електромобіль?'), href: '#/brakes/blended?s=regen' },
    { ask: () => t('Як гальмо одного колеса повертає авто на дорогу?'), href: '#/brakes/fixed?s=esp' },
  ],
};

export interface QuestionGroup {
  section: SectionId;
  /** The menu's name of the section. */
  title: string;
  questions: readonly Question[];
}

/** The questions the site answers now, by section. */
export function questionGroups(): QuestionGroup[] {
  return (Object.entries(QUESTIONS) as [keyof typeof QUESTIONS, readonly Question[]][])
    .map(([section, questions]) => ({ section, title: sectionLabel(section), questions: questions.filter((q) => !q.soon) }))
    .filter((group) => group.questions.length > 0);
}
