// Demonstration 16 of the gearboxes plan, second half (stage K18b): feel the shunt. The car on the page rolls in first,
// then in fourth, with the foot off, and the gas goes down at once: the driveline's backlash closes with a knock, and
// the halfshafts and the propshaft's rubber coupling wind up and swing the car back and forth, slower and harder in
// first. The third step does it again with three times the backlash, as in a worn driveline. The car itself drives each
// step; the chart and the figures come from src/drivetrain/shunt-lab.ts, the same car stepped on the main thread. No DOM.

import { engineById } from '../../data/engines.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { DRIVELINE_LASH_RAD, PROPSHAFT } from '../../drivetrain/final-drive.ts';
import { SHUNT_TIP, shuntRun, type ShuntRun } from '../../drivetrain/shunt-lab.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { PAGE_LASH, scripted, standStill, wait, type CarDemo, type CarDemoStep, type DemoControls, type DemoView, type Phase } from './car-demos.ts';
import type { TraceChart, TraceLine } from './trace-chart.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** The engine speed the gas goes down at, rpm, and how far it goes down (gearbox plan: a sharp press of the gas). */
const TIP_RPM = SHUNT_TIP.rpm;
const TIP_PEDAL = SHUNT_TIP.pedal;
/** A worn driveline's backlash, times the usual [estimate: the demonstration's "larger backlash"]. */
const WORN = 3;
/** Seconds of the run the chart shows from the moment the gas goes down. */
const SHOWN_S = 1.2;
/** Upshifts on the way to fourth at this engine speed, rpm [estimate: an easy drive]. */
const UPSHIFT_RPM = 3000;

type Runs = { first: ShuntRun; fourth: ShuntRun; worn: ShuntRun };

/** The three runs of a car, kept while its drive lives: Again and Next build the demonstration anew. */
const RUNS = new WeakMap<CarDrive, Partial<Runs>>();

/** The driver's foot holding the engine near `rpm`, never past `most`. */
const hold = (v: DemoView, c: DemoControls, rpm: number, most: number): void => c.gas(Math.min(most, Math.max(0, (rpm - v.rpm) / 1500)));

/** Lift off for a moment so the backlash lies on the coasting side, press the gas at once, then stop and take neutral. */
function tipIn(): Phase[] {
  return [
    (_v, c, time) => (c.gas(0), time >= 1.2),
    (_v, c, time) => (c.gas(TIP_PEDAL), time >= 2),
    (v, c, time) => {
      c.gas(0);
      c.brake(0.8);
      return (Math.abs(v.speed) < 0.05 && time > 0.3) || time >= 8;
    },
    (_v, c) => (c.gear('N'), c.brake(0), true),
    wait(0.5),
  ];
}

/** From standing, the auto clutch pulls away in first and the foot brings the engine up to TIP_RPM. */
function inFirst(): Phase[] {
  return [
    ...standStill({ autoClutch: true, gradePct: 0 }),
    (_v, c) => (c.gear('1'), c.brake(0), true),
    (v, c, time) => {
      // No gas until the sleeve is in: the engine would only flare in neutral.
      if (v.gear === '1') hold(v, c, TIP_RPM + 600, 0.5);
      else c.gas(0);
      return (v.gear === '1' && v.shift === 'engaged' && v.rpm >= TIP_RPM) || time >= 10;
    },
  ];
}

/** From standing up through the gears into gear `top` (fourth), and the engine brought to TIP_RPM there. */
function inFourth(cd: CarDrive, top: number): Phase[] {
  const names = cd.gears.map((g) => g.name);
  let at = 0;
  return [
    ...standStill({ autoClutch: true, gradePct: 0 }),
    (_v, c) => (c.gear(names[0]!), c.brake(0), true),
    (v, c, time) => {
      const now = names[at]!;
      if (at < top && v.gear === now && v.shift === 'engaged' && v.rpm >= UPSHIFT_RPM) {
        at++;
        c.gear(names[at]!);
      }
      // Off the gas from the moment a shift is asked for until the new gear is in, so the engine does not flare while
      // the clutch opens; on it while the clutch pulls away or holds.
      if (v.gear !== names[at] || v.shift === 'opening' || v.shift === 'shifting') c.gas(0);
      else hold(v, c, at < top ? UPSHIFT_RPM + 900 : TIP_RPM + 600, 0.6);
      return (at === top && v.gear === names[top] && v.shift === 'engaged' && v.rpm >= TIP_RPM) || time >= 30;
    },
  ];
}

export function shuntDemo(cd: CarDrive): CarDemo {
  const spec = engineById(cd.car.engine);
  if (!spec) throw new Error(`${cd.car.id}: no engine ${cd.car.engine}`);
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const fourthGear = cd.gears[3] ?? cd.gears.at(-1)!;
  const fourthName = fourthGear.name;
  const runs = (): Partial<Runs> => {
    let r = RUNS.get(cd);
    if (!r) RUNS.set(cd, (r = {}));
    return r;
  };
  // Each run is a few tenths of a second of model: computed when a card asks for it.
  const run = (key: keyof Runs): ShuntRun => {
    const r = runs();
    const options = {
      first: { gear: cd.gears[0]!.name, lashScale: PAGE_LASH },
      fourth: { gear: fourthName, lashScale: PAGE_LASH },
      worn: { gear: cd.gears[0]!.name, lashScale: WORN * PAGE_LASH },
    }[key];
    return (r[key] ??= shuntRun(records, spec, { ...options, rpm: TIP_RPM, pedal: TIP_PEDAL }));
  };

  const chart = (lines: TraceLine[], t0: number[]): TraceChart => {
    const n = t0.findIndex((x) => x > SHOWN_S);
    const cut = (values: number[]) => values.slice(0, n < 0 ? values.length : n);
    const shown = lines.map((l) => ({ ...l, values: cut(l.values) }));
    const all = shown.flatMap((l) => l.values);
    const lo = Math.min(0, ...all);
    const hi = Math.max(...all);
    return {
      t: cut(t0),
      lines: shown,
      centre: (lo + hi) / 2,
      half: ((hi - lo) / 2) * 1.15 + 0.5,
      unit: '°',
      timeUnit: t('мс'),
    };
  };
  const ms = (s: number): string => num(s * 1000);
  const ratio = (cd.gears[0]!.ratio / fourthGear.ratio) ** 2;
  const lashDeg = (DRIVELINE_LASH_RAD * 180) / Math.PI;
  // A front-drive car and a transaxle have no propshaft, and some propshafts no rubber coupling (shunt-lab.ts).
  const coupled = cd.core.springs.ids.includes(PROPSHAFT) && !!cd.drive.dynamics?.propshaft?.couplingNmPerRad;

  const first: CarDemoStep = {
    title: t('Ривок на першій'),
    text: coupled
      ? t(
          'Перша передача, близько {rpm} об/хв, газ відпущено: двигун гальмує авто, і всі зазори в трансмісії вибрано в бік гальмування. Люфт усієї трансмісії, приведений до коліс, у легковика близько {lash}° (Лагерберг і Егардт). Тепер газ різко на {pedal} %. Момент змінює знак: спершу шестерні й шліци проходять люфт і стукають, потім піввісі й гумова муфта кардана закручуються, як пружини, і авто кілька разів хитається вперед і назад. На графіку модель цього авто: закрутка піввісі й муфти в справжньому масштабі.',
          { rpm: num(TIP_RPM), lash: num(lashDeg, 1), pedal: num(TIP_PEDAL * 100) },
        )
      : t(
          'Перша передача, близько {rpm} об/хв, газ відпущено: двигун гальмує авто, і всі зазори в трансмісії вибрано в бік гальмування. Люфт усієї трансмісії, приведений до коліс, у легковика близько {lash}° (Лагерберг і Егардт). Тепер газ різко на {pedal} %. Момент змінює знак: спершу шестерні й шліци проходять люфт і стукають, потім піввісі закручуються, як пружини, і авто кілька разів хитається вперед і назад. На графіку модель цього авто: закрутка піввісі в справжньому масштабі.',
          { rpm: num(TIP_RPM), lash: num(lashDeg, 1), pedal: num(TIP_PEDAL * 100) },
        ),
    frame: scripted([...inFirst(), ...tipIn()]),
    result: () => {
      const r = run('first');
      const values = { knock: ms(r.knocks[0] ?? Number.NaN), peak: ms(r.firstPeakS), half: num(r.halfshaftPeakDeg, 1), coupling: num(r.couplingPeakDeg, 1), hz: num(r.shuntHz, 1) };
      return coupled
        ? t('Стук люфту через {knock} мс після газу, перший мах через {peak} мс. Піввісь закрутилася до {half}°, муфта до {coupling}°. Ривки {hz} Гц.', values)
        : t('Стук люфту через {knock} мс після газу, перший мах через {peak} мс. Піввісь закрутилася до {half}°. Ривки {hz} Гц.', values);
    },
    chart: () => {
      const r = run('first');
      const lines: TraceLine[] = [{ label: t('піввісь'), tone: 'main', values: r.halfshaftDeg }];
      if (r.couplingDeg.length) lines.push({ label: t('муфта кардана'), tone: 'second', values: r.couplingDeg });
      return chart(lines, r.t);
    },
  };

  const fourth: CarDemoStep = {
    title: t('Ривок на четвертій'),
    text: t(
      'Те саме на четвертій, теж близько {rpm} об/хв. Коробка тепер множить момент двигуна менше, тож піввісі закручуються слабше. А маховик і все, що крутиться з двигуном, колеса відчувають у {ratio} раза легшим, ніж на першій: інерція перераховується через квадрат передатного числа. На піввісях хитається менша маса, тому ривки частіші й м’якші.',
      { rpm: num(TIP_RPM), ratio: num(ratio, 1) },
    ),
    frame: scripted([...inFourth(cd, cd.gears.indexOf(fourthGear)), ...tipIn()]),
    result: () => {
      const r = run('fourth');
      const f = run('first');
      const values = { hz: num(r.shuntHz, 1), hz1: num(f.shuntHz, 1), half: num(r.halfshaftPeakDeg, 1), coupling: num(r.couplingPeakDeg, 1), knock: ms(r.knocks[0] ?? Number.NaN) };
      return coupled
        ? t('Ривки {hz} Гц проти {hz1} Гц на першій. Піввісь до {half}°, муфта до {coupling}°. Стук люфту через {knock} мс.', values)
        : t('Ривки {hz} Гц проти {hz1} Гц на першій. Піввісь до {half}°. Стук люфту через {knock} мс.', values);
    },
    chart: () => {
      const r = run('fourth');
      const lines: TraceLine[] = [{ label: t('піввісь'), tone: 'main', values: r.halfshaftDeg }];
      if (r.couplingDeg.length) lines.push({ label: t('муфта кардана'), tone: 'second', values: r.couplingDeg });
      return chart(lines, r.t);
    },
  };

  const worn: CarDemoStep = {
    title: t('Більший люфт'),
    text: t(
      'Знову перша, але люфт утричі більший, як у зношеної трансмісії: {worn}° на колесах замість {lash}°. Поки зазор відкритий, момент до коліс не йде і бік двигуна розганяється вільно, тож зазор закривається пізніше й з сильнішим стуком, а вже потім ідуть ривки.',
      { worn: num(lashDeg * WORN, 1), lash: num(lashDeg, 1) },
    ),
    frame: scripted([(_v, c) => (c.variant?.({ lashScale: WORN * PAGE_LASH }), true), ...inFirst(), ...tipIn()]),
    result: () => {
      const r = run('worn');
      const f = run('first');
      return t('Стук через {knock} мс замість {knock1} мс, удар {j} Дж замість {j1} Дж. Частота ривків майже та сама: {hz} Гц.', {
        knock: ms(r.knocks[0] ?? Number.NaN), knock1: ms(f.knocks[0] ?? Number.NaN), j: num(r.clunkJ, 2), j1: num(f.clunkJ, 2), hz: num(r.shuntHz, 1),
      });
    },
    chart: () => {
      const r = run('worn');
      const f = run('first');
      return chart(
        [
          { label: t('звичайний люфт'), tone: 'faint', values: f.halfshaftDeg },
          { label: t('утричі більший'), tone: 'main', values: r.halfshaftDeg },
        ],
        r.t,
      );
    },
  };

  return { id: 'shunt', title: t('Відчути ривок'), steps: [first, fourth, worn] };
}
