// Demonstration 5 of the gearboxes plan, the sound of the teeth (stage K5): the car on the page whines in its gears, and
// the steps take it apart. It opens with "Gearbox only", since under the engine the differences are hard to hear: a
// pull in second with the helical teeth, the same with the teeth cut straight, reverse, the direct gear, the foot off
// the gas, and at last the engine back with the margin that masks the gears. Every figure comes from the box on the
// page (gear-whine.ts and the shift matrix). No DOM: the section shows the words and lends the controls.

import type { AwdDrive } from '../../drivetrain/awd.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { GEAR_MARGIN_DB, helixGainDb } from '../../drivetrain/gear-whine.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { peakTorque } from '../../engine/torque-map.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { NewtonMetres } from '../../shared/units.ts';
import { gripFoot, scripted, standStill, wait, type CarDemo, type CarDemoStep, type DemoControls, type DemoView, type Phase } from './car-demos.ts';
import type { DriveSettings } from './drive-panel.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** The engine speed the texts quote the tones at, rpm. */
const TONE_RPM = 5000;
/** The first gear's pull before the shift into second, rpm. */
const INTO_SECOND_RPM = 3000;

/** A mesh that carries a gear's torque: its two gears' teeth and its tooth order of the input shaft. */
interface Tone {
  teethA: number;
  teethB: number;
  order: number;
  /** Tangential force per N·m of input torque, N. */
  force: number;
  /** Straight-cut: no axial overlap (a crown wheel does not count). */
  spur: boolean;
}

/** The meshes that carry a gear's torque, from the shift matrix. */
export function loadedTones(box: Gearbox, gear: string): Tone[] {
  const state = box.states.find((s) => s.name === gear);
  if (!state?.speeds || !state.meshLoads) return [];
  const at = new Map(box.members.map((id, i) => [id, i]));
  const teeth = new Map(box.spec.gears.map((g) => [g.id, g.teeth]));
  return box.meshes.flatMap((m, j) => {
    const force = Math.abs(state.meshLoads![j]!.force);
    if (force === 0) return [];
    const shaft = Math.abs(state.speeds![at.get(m.memberA)!]! - (m.carrier ? state.speeds![at.get(m.carrier)!]! : 0));
    return [{ teethA: teeth.get(m.a)!, teethB: teeth.get(m.b)!, order: teeth.get(m.a)! * shaft, force, spur: !m.bevel && m.geometry.epsBeta === 0 }];
  });
}

/** The gear holds with the clutch closed: the pull-away's slip is over. */
const held = (v: DemoView, gear: string): boolean => v.gear === gear && v.shift === 'engaged';

/** Items joined with commas and the word for "and" before the last. */
const list = (items: string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')}${t(' і ')}${items.at(-1)}`);

const pairsText = (tones: Tone[]): string => list(tones.map((x) => `${x.teethA}/${x.teethB}`));

const tonesText = (tones: Tone[], rpm: number): string =>
  tones.map((x) => t('{a}/{b} — {hz} Гц', { a: x.teethA, b: x.teethB, hz: num((x.order * rpm) / 60) })).join(', ');

export function gearSoundDemo(cd: CarDrive | AwdDrive): CarDemo {
  const box = cd.box;
  const torque = peakTorque(cd.map).nm;
  const top = Math.min(6500, cd.map.limitRpm - 300);
  const second = loadedTones(box, '2');
  const straightDb = -helixGainDb(box, '2', torque);
  const halfDb = -helixGainDb(box, '2', NewtonMetres(torque / 2));
  // The direct gear: a gear whose power goes through no mesh (gearbox demonstration 1 finds it the same way).
  const gearStates = box.states.filter((s) => s.kind === 'gear' && (s.ratio ?? 0) > 0);
  const direct = gearStates.find((s) => s.meshLoads?.every((m) => m.power === 0));
  const below = direct ? gearStates[gearStates.indexOf(direct) - 1] : undefined;

  const heard = { rpm: 0 };
  /** Full throttle in second as far as the tyres take it, from a pull in first: the shared pull of three steps. */
  const pullInSecond = (patch: Partial<DriveSettings>): CarDemoStep['frame'] => {
    const foot = gripFoot();
    return scripted([
      ...standStill({ autoClutch: true, gradePct: 0, ...patch }),
      (_v, c) => (c.brake(0), c.clutch(0), c.gear('1'), true),
      wait(0.5),
      (v, c, _t, dt) => (foot(v, c, dt), held(v, '1') && v.rpm > INTO_SECOND_RPM ? (c.gas(0), c.gear('2'), true) : false),
      (v, c, _t, dt) => (foot(v, c, dt), held(v, '2')),
      (v, c, time, dt) => {
        foot(v, c, dt);
        heard.rpm = v.rpm;
        return v.rpm >= top || time > 8;
      },
      (_v, c) => (c.gas(0), c.brake(0.5), true),
    ]);
  };
  const atTop = (): string => (heard.rpm > 0 ? t('На {rpm} об/хв: {tones}.', { rpm: num(heard.rpm), tones: tonesText(second, heard.rpm) }) : '');

  const steps: CarDemoStep[] = [
    {
      title: t('Лише коробка: друга передача'),
      text: t(
        'Двигун прибрано зі звуку, тож чути саму коробку, як в електромобілі. Повний газ на другій. Момент несуть пари {pairs}, і кожна завиває на частоті своїх зубців: число зубців, помножене на оберти вала за секунду. На {rpm} об/хв це {tones}, і тон росте разом з обертами. Пари інших передач крутяться вхолосту й звучать тихіше.',
        { pairs: pairsText(second), rpm: num(TONE_RPM), tones: tonesText(second, TONE_RPM) },
      ),
      frame: pullInSecond({ gearOnly: true, spur: false }),
      result: atTop,
    },
    {
      title: t('Прямі зубці'),
      text: t(
        'Ті самі шестерні, але зубці прямі. Косий зубець входить у зачеплення поступово, вздовж похилої лінії, і поки одна пара виходить, наступна вже тримає. Прямий зубець входить одразу всією шириною, і жорсткість зачеплення стрибає щоразу, коли навантаження переходить з однієї пари на дві. За законом, підібраним на стенді NASA, ці шестерні на повному газі гучніші на {db} дБ, на половині газу — на {half} дБ.',
        { db: num(straightDb, 1), half: num(halfDb, 1) },
      ),
      frame: pullInSecond({ gearOnly: true, spur: true }),
      result: () => (heard.rpm > 0 ? t('Прямі зубці на другій передачі на повному газі гучніші на {db} дБ.', { db: num(straightDb, 1) }) : ''),
    },
    reverseStep(box),
  ];
  if (direct && below?.meshLoads) steps.push(directStep(direct.name, below.name, box, torque));
  steps.push(liftStep(), {
    title: t('Двигун повертається'),
    text: t(
      'Двигун знову чути. Біля вихлопу під час розгону на другій передачі шестерні на {db} дБА тихіші за двигун, і випуск майже повністю їх маскує. У салоні їхня частка більша: перегородка моторного відсіку глушить двигун, а коробка стоїть під підлогою. В електромобілі двигуна, що маскує шестерні, немає, є лише шум дороги, тому завивання там помітніше.',
      { db: num(GEAR_MARGIN_DB) },
    ),
    frame: pullInSecond({ gearOnly: false, spur: false, listen: 'exhaust' }),
    result: () => (heard.rpm > 0 ? t('Шестерні на {db} дБА тихіші за двигун біля вихлопу: саме таку гучність задано для цього розгону. Це оцінка: SMT виміряв, що навіть в електромобілі біля вуха водія тони шестерень більш ніж на 20 дБА тихіші за загальний шум, а двигун маскує їх ще сильніше.', { db: num(GEAR_MARGIN_DB) }) : ''),
  });
  return { id: 'gear-sound', title: t('Звук зубців'), steps };
}

/** Reverse: the loaded meshes, the idler between its pairs, and whether they are cut straight. */
function reverseStep(box: Gearbox): CarDemoStep {
  const tones = loadedTones(box, 'R');
  const straight = tones.filter((x) => x.spur);
  const back = { kmh: 0, rpm: 0 };
  const hold = (v: DemoView, c: DemoControls): void => c.gas(Math.min(0.5, Math.max(0, (3000 - v.rpm) / 1500)));
  return {
    title: t('Задній хід'),
    text: straight.length
      ? t(
          'Задній хід: момент іде через пари заднього ходу {pairs} з проміжною шестернею між ними, і зубці в них прямі, як у більшості механічних коробок. Тож задній хід під навантаженням завиває голосніше за передачі вперед, хоч авто й їде повільно.',
          { pairs: pairsText(straight) },
        )
      : t('Задній хід: момент іде через пари {pairs} з проміжною шестернею. Зубці заднього ходу в цій коробці косі, як і в передач уперед.', { pairs: pairsText(tones) }),
    frame: scripted([
      ...standStill({ autoClutch: true, gradePct: 0, gearOnly: true, spur: false }),
      (_v, c) => (c.brake(0), c.clutch(0), c.gear('R'), true),
      wait(0.6),
      (v, c, time) => {
        hold(v, c);
        back.kmh = Math.min(back.kmh, v.speed * 3.6);
        back.rpm = v.rpm;
        return time >= 4;
      },
      (_v, c) => (c.gas(0), c.brake(0.6), true),
    ]),
    result: () => (back.kmh < -1 ? t('Назад {kmh} км/год на {rpm} об/хв: {tones}.', { kmh: num(-back.kmh), rpm: num(back.rpm), tones: tonesText(tones, back.rpm) }) : ''),
  };
}

/** The direct gear: up to the gear below it on full throttle, then into the direct one. */
function directStep(name: string, belowName: string, box: Gearbox, torque: number): CarDemoStep {
  const belowForce = Math.max(...loadedTones(box, belowName).map((x) => x.force)) * torque;
  const foot = gripFoot();
  const order = box.states.filter((s) => s.kind === 'gear' && (s.ratio ?? 0) > 0).map((s) => s.name);
  const upTo = order.slice(0, order.indexOf(name) + 1);
  const phases: Phase[] = [
    ...standStill({ autoClutch: true, gradePct: 0, gearOnly: true, spur: false }),
    (_v, c) => (c.brake(0), c.clutch(0), c.gear(upTo[0]!), true),
    wait(0.5),
  ];
  // Up through the gears at 5000 rpm; the gear below the direct one is held two seconds, the direct one three.
  for (let k = 1; k < upTo.length; k++) {
    const from = upTo[k - 1]!;
    const into = upTo[k]!;
    if (from === belowName) phases.push((v, c, time, dt) => (foot(v, c, dt), time >= 2));
    else phases.push((v, c, _t, dt) => (foot(v, c, dt), held(v, from) && v.rpm > TONE_RPM));
    phases.push((_v, c) => (c.gas(0), c.gear(into), true));
    phases.push((v, c, _t, dt) => (foot(v, c, dt), held(v, into)));
  }
  phases.push((v, c, time, dt) => (foot(v, c, dt), time >= 3), (_v, c) => (c.gas(0), c.brake(0.4), true));
  let done = false;
  phases.push(() => ((done = true), true));
  return {
    title: t('{n}-а, пряма', { n: name }),
    text: t(
      'Розгін до {below}-ї і далі на пряму {n}-у. На {below}-й найбільш навантажена пара несе на повному газі до {kn} кН. На прямій первинний вал безпосередньо з’єднано з вторинним, і жодна пара моменту не несе: завивання майже зникає, лишається тихий шелест шестерень, що крутяться вхолосту.',
      { below: belowName, n: name, kn: num(belowForce / 1000, 1) },
    ),
    frame: scripted(phases),
    result: () => (done ? t('На прямій передачі жодне зачеплення не навантажене: на кожній парі 0 Н.') : ''),
  };
}

/** The foot off the gas: the coasting flank, a quieter and different tone at the same pitch. */
function liftStep(): CarDemoStep {
  const foot = gripFoot();
  let done = false;
  return {
    title: t('Газ скинуто'),
    text: t(
      'Третя, повний газ, потім нога сходить з педалі, і двигун гальмує авто. Тепер зубці тиснуть один на одного іншими боками, а ці боки шліфують трохи інакше. Частота та сама, бо оберти ті самі, але завивання тихшає і змінює тембр, а з газом повертається.',
    ),
    frame: scripted([
      ...standStill({ autoClutch: true, gradePct: 0, gearOnly: true, spur: false }),
      (_v, c) => (c.brake(0), c.clutch(0), c.gear('1'), true),
      wait(0.5),
      (v, c, _t, dt) => (foot(v, c, dt), held(v, '1') && v.rpm > INTO_SECOND_RPM ? (c.gas(0), c.gear('2'), true) : false),
      (v, c, _t, dt) => (foot(v, c, dt), held(v, '2') && v.rpm > 4500 ? (c.gas(0), c.gear('3'), true) : false),
      (v, c, _t, dt) => (foot(v, c, dt), held(v, '3')),
      (v, c, time, dt) => (foot(v, c, dt), time >= 2),
      (_v, c, time) => (c.gas(0), time >= 2),
      (v, c, time, dt) => (foot(v, c, dt), time >= 1.5),
      (_v, c) => (c.gas(0), c.brake(0.5), (done = true), true),
    ]),
    result: () =>
      done
        ? t('Без газу через коробку йде лише гальмування двигуном, у кілька разів менший момент, тож завивання тихшає насамперед від меншого навантаження. Коли зубці тиснуть боком гальмування, модель ще множить завивання на 0,7 і зсуває фазу другої й третьої гармонік (це оцінка).')
        : '',
  };
}
