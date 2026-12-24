// Demonstration 13 of the gearboxes plan, the engine that does not depend on the car's speed (stage K15b): each step
// drives the Prius itself, as a driver would (the pedal, the brake, a fresh car standing), against what the car does,
// and then says what came of it in the model's own numbers. Step 4 holds the engine at a speed (the control's hold,
// HybridCommand 'hold') and finds where MG1 turns from forward to backward, beside where the teeth say it must:
// ω_ring = (z_s + z_r)/z_r · ω_engine. No DOM: the section shows the words and lends the controls; the tests drive the
// same steps on the car in Node (power-split-runs.ts).

import type { SplitKinematics } from '../../../drivetrain/layouts/power-split.ts';
import { mg1StillKmh } from '../../../drivetrain/power-split-view.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { CrankRpm, KMH_PER_MPS, Metres } from '../../../shared/units.ts';

/** What a step's driver sees each frame. */
export interface SplitView {
  engineRpm: number;
  /** The engine runs on its own fuel. */
  running: boolean;
  /** Road speed, m/s. */
  speed: number;
  /** MG1's and MG2's speeds and the ring's, rpm. */
  mg1Rpm: number;
  mg2Rpm: number;
  ringRpm: number;
}

/** What a step's driver may do. */
export interface SplitControls {
  pedal(value: number): void;
  brake(value: number): void;
  /** Holds the engine at this speed, rpm; null lets the control choose again. */
  hold(rpm: number | null): void;
  /** A fresh car standing still, its engine stopped (the old one runs down). */
  reset(): void;
}

export interface SplitDemoStep {
  title: string;
  text: string;
  /** Called every frame from the step's start: true once the step has done its part. */
  frame(view: SplitView, controls: SplitControls, dt: number): boolean;
  /** What came of it, as it goes and once done, in numbers; empty before there is anything to say. */
  result(): string;
}

export interface SplitDemoFacts {
  kin: SplitKinematics;
  /** Driven tyres' rolling radius, m. */
  radiusM: number;
  /** Below this road speed the control may drive on MG2 alone, km/h. */
  evMaxKmh: number;
}

/** The engine speed step 4 holds, rpm: MG1 then stands near 74 km/h, inside what the car reaches in a few seconds. */
export const HOLD_RPM = 1500;
/** The pedal of the electric pull-away: 15 % of the system's 100 kW, under the 20 kW at which the engine joins. */
export const EV_PEDAL = 0.15;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const dir = (rpm: number): string => (rpm > 30 ? t('вперед') : rpm < -30 ? t('назад') : t('майже стоїть'));

type Phase = (v: SplitView, c: SplitControls, time: number, dt: number) => boolean;

/** A driver's script as phases: each runs every frame until it returns true, then the next one starts. */
function scripted(phases: Phase[]): (v: SplitView, c: SplitControls, dt: number) => boolean {
  let at = 0;
  let time = 0;
  return (v, c, dt) => {
    while (at < phases.length) {
      if (!phases[at]!(v, c, time, dt)) {
        time += dt;
        return false;
      }
      at++;
      time = 0;
    }
    return true;
  };
}

/** A fresh car, standing, its engine at rest. */
const standStill = (): Phase[] => [
  (_v, c) => {
    c.reset();
    c.hold(null);
    c.pedal(0);
    c.brake(0);
    return true;
  },
  (v, _c, time) => time > 0.3 && Math.abs(v.engineRpm) < 30 && Math.abs(v.speed) < 0.05,
];

export function powerSplitDemo(f: SplitDemoFacts): SplitDemoStep[] {
  // 1. Pulling away on MG2 alone.
  const ev = { done: false, time: 0, maxEngine: 0, kmh: 0, mg1: 0, mg2: 0 };
  const pullAway: SplitDemoStep = {
    title: t('Рушання на електриці'),
    text: t('Педаль трохи натиснута. Колеса тягне лише MG2, а двигун стоїть. На номограмі точка двигуна лежить на нулі, тож пряма від коронної через неї опускає MG1 нижче нуля: він вільно крутиться назад, без моменту.'),
    frame: scripted([
      ...standStill(),
      (v, c, time, dt) => {
        c.pedal(EV_PEDAL);
        ev.time = time + dt;
        // The first moment's jolt of MG2 nudges the free carrier by a few rpm; after it the engine stands.
        if (time > 1) ev.maxEngine = Math.max(ev.maxEngine, v.engineRpm);
        ev.kmh = v.speed * KMH_PER_MPS;
        ev.mg1 = v.mg1Rpm;
        ev.mg2 = v.mg2Rpm;
        return v.speed * KMH_PER_MPS >= 20 || time > 14;
      },
      // The foot comes off: the car coasts on MG2's recovery instead of gathering speed under the result.
      (_v, c) => {
        c.pedal(0);
        return (ev.done = true);
      },
    ]),
    result: () =>
      ev.time > 1
        ? t('{kmh} км/год за {s} с. Двигун: найбільше {engine} об/хв, тобто стоїть. MG1: {mg1} об/хв, {dir}; MG2: {mg2} об/хв.', {
            kmh: num(ev.kmh),
            s: num(ev.time, 1),
            engine: num(ev.maxEngine),
            mg1: num(Math.abs(ev.mg1)),
            dir: dir(ev.mg1),
            mg2: num(Math.abs(ev.mg2)),
          })
        : '',
  };

  // 2. MG1 starts the engine: no starter.
  const start = { caught: -1, engine: 0, mg1: 0, time: 0 };
  const startStep: SplitDemoStep = {
    title: t('Пуск двигуна мотором MG1'),
    text: t('Авто їде на електриці, і педаль натискаємо сильніше: водій просить більше, ніж має давати сам MG2, і керування запускає двигун. Стартера немає. MG1 упирається в коронну, яку тримає авто, крутить водило й розганяє колінвал до холостих обертів, і лише тоді подається паливо.'),
    frame: scripted([
      ...standStill(),
      (v, c) => {
        c.pedal(EV_PEDAL);
        return v.speed * KMH_PER_MPS >= 20;
      },
      (v, c, time, dt) => {
        c.hold(null);
        c.pedal(0.6);
        start.time = time + dt;
        if (v.running && start.caught < 0) start.caught = time;
        if (start.caught >= 0) {
          start.engine = v.engineRpm;
          start.mg1 = v.mg1Rpm;
        }
        return start.caught >= 0 && time - start.caught > 1.5;
      },
      (_v, c) => {
        c.pedal(0.25);
        return true;
      },
    ]),
    result: () =>
      start.caught >= 0
        ? t('Двигун завівся через {s} с після натискання, без стартера. Тепер він крутиться на {engine} об/хв, а MG1 тримає його реакцію: {mg1} об/хв, {dir}.', {
            s: num(start.caught, 1),
            engine: num(start.engine),
            dir: dir(start.mg1),
            mg1: num(Math.abs(start.mg1)),
          })
        : start.time > 0
          ? t('MG1 розкручує двигун…')
          : '',
  };

  // 3. Cruising: the engine always runs above the electric speed, slowly; MG1 near zero or backward.
  const target = 90;
  const cruise = { kmh: 0, engine: 0, ring: 0, mg1: 0, held: 0 };
  const cruiseStep: SplitDemoStep = {
    title: t('Рівномірна їзда'),
    text: t('Вище {kmh} км/год двигун працює завжди. Щоб їхати рівно, треба небагато потужності, тож двигун крутиться повільно, а коронна швидко: пряма номограми лягає майже горизонтально, і MG1 стоїть біля нуля або крутиться назад.', { kmh: num(f.evMaxKmh) }),
    frame: scripted([
      (v, c) => {
        c.hold(null);
        c.brake(0);
        c.pedal(0.5);
        return v.speed * KMH_PER_MPS >= target - 2;
      },
      (v, c, time, dt) => {
        // The driver's foot keeps the speed: a little more pedal when slower, a little less when faster.
        c.pedal(Math.max(0, Math.min(0.5, 0.1 + 0.06 * (target / KMH_PER_MPS - v.speed))));
        cruise.held = time + dt;
        cruise.kmh = v.speed * KMH_PER_MPS;
        cruise.engine = v.engineRpm;
        cruise.ring = v.ringRpm;
        cruise.mg1 = v.mg1Rpm;
        return time > 5;
      },
    ]),
    result: () =>
      cruise.held > 1
        ? t('{kmh} км/год: двигун {engine} об/хв, коронна {ring} об/хв, MG1 {mg1} об/хв, {dir}.', {
            kmh: num(cruise.kmh),
            engine: num(cruise.engine),
            ring: num(cruise.ring),
            mg1: num(Math.abs(cruise.mg1)),
            dir: dir(cruise.mg1),
          })
        : '',
  };

  // 4. MG1 changes direction where the teeth say: the engine held, the car gathering speed.
  const calcKmh = mg1StillKmh(f.kin, CrankRpm(HOLD_RPM), Metres(f.radiusM));
  const ringStill = (-f.kin.mg1[0] / f.kin.mg1[1]) * f.kin.ring * HOLD_RPM;
  // Where MG1 crossed zero, and the engine's speed there: the teeth's answer is taken at that speed, so what is left
  // between the two is the tyres' slip alone, not the hold's small error.
  const cross = { kmh: Number.NaN, engine: HOLD_RPM, last: Number.NaN, lastKmh: 0, lastEngine: HOLD_RPM, mg1: 0 };
  const crossStep: SplitDemoStep = {
    title: t('MG1 змінює напрям'),
    text: t('Тепер двигун тримаємо на {hold} об/хв і рушаємо з місця. Пряма номограми повертається навколо точки двигуна: що швидше коронна, то нижче MG1. Коли коронна крутиться в (30 + 78)/78 раза швидше за двигун, тобто на {ring} об/хв, MG1 стоїть: це {kmh} км/год. Далі він крутиться назад і вже не дає струму, а бере його.', {
      hold: num(HOLD_RPM),
      ring: num(ringStill),
      kmh: num(calcKmh, 1),
    }),
    frame: scripted([
      ...standStill(),
      (v, c) => {
        c.hold(HOLD_RPM);
        c.pedal(0.6);
        // Only once the engine runs at the held speed does MG1's sign say anything about the set.
        const settled = v.running && Math.abs(v.engineRpm - HOLD_RPM) < 0.02 * HOLD_RPM;
        const kmh = v.speed * KMH_PER_MPS;
        if (settled && cross.last > 0 && v.mg1Rpm <= 0) {
          const share = cross.last / (cross.last - v.mg1Rpm);
          cross.kmh = cross.lastKmh + share * (kmh - cross.lastKmh);
          cross.engine = cross.lastEngine + share * (v.engineRpm - cross.lastEngine);
        }
        cross.last = settled ? v.mg1Rpm : Number.NaN;
        cross.lastKmh = kmh;
        cross.lastEngine = v.engineRpm;
        cross.mg1 = v.mg1Rpm;
        return !Number.isNaN(cross.kmh) || kmh > 150;
      },
      (_v, _c, time) => time > 2,
      (_v, c) => {
        c.hold(null);
        c.pedal(0);
        return true;
      },
    ]),
    result: () =>
      Number.isNaN(cross.kmh)
        ? ''
        : t('На {kmh} км/год MG1 зупинився й почав крутитися назад; за розрахунком із зубців це мало статися на {calc} км/год. Різниця — ковзання шин ведучих коліс.', {
            kmh: num(cross.kmh, 1),
            calc: num(mg1StillKmh(f.kin, CrankRpm(cross.engine), Metres(f.radiusM)), 1),
          }),
  };

  // 5. Hard acceleration: the engine goes to high revs at once and holds them while the car gathers speed.
  const floor = { time: 0, kmh: 0, engine: 0, at40: Number.NaN, engine40: 0 };
  const floorStep: SplitDemoStep = {
    title: t('Різкий розгін'),
    text: t('Педаль до підлоги з місця. Двигун одразу виходить на високі оберти й тримає їх, поки авто розганяється, як на варіаторі. Стримує його лише MG1: на малій швидкості двигун не може крутитися швидше, ніж дозволяють оберти MG1.'),
    frame: scripted([
      ...standStill(),
      (v, c, time, dt) => {
        c.pedal(1);
        floor.time = time + dt;
        floor.kmh = v.speed * KMH_PER_MPS;
        floor.engine = v.engineRpm;
        if (Number.isNaN(floor.at40) && floor.kmh >= 40) {
          floor.at40 = time;
          floor.engine40 = v.engineRpm;
        }
        return time > 9;
      },
      (_v, c) => {
        c.pedal(0);
        return true;
      },
    ]),
    result: () =>
      Number.isNaN(floor.at40)
        ? floor.time > 0
          ? t('{kmh} км/год, двигун {engine} об/хв', { kmh: num(floor.kmh), engine: num(floor.engine) })
          : ''
        : t('На 40 км/год (за {s} с) двигун уже на {engine40} об/хв; за {t} с — {kmh} км/год, двигун {engine} об/хв.', {
            s: num(floor.at40, 1),
            engine40: num(floor.engine40),
            t: num(floor.time, 0),
            kmh: num(floor.kmh),
            engine: num(floor.engine),
          }),
  };

  return [pullAway, startStep, cruiseStep, crossStep, floorStep];
}
