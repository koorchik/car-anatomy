// What the demonstrations of the laps against the clock say and do, step by step (demo-list.ts): a run of the page's own
// panel and the lap the car stands on. The laps are worked out while the card is open, so a step first says what is being
// worked out, and its words come from the finished runs. Which tyre wins is not written here: the words are chosen by the
// times, as the page's own are (attack-says.ts). tests/tyres-demos.test.ts drives every run in Node.

import { t } from '../../i18n/t.ts';
import { Celsius, type Seconds } from '../../shared/units.ts';
import type { AttackLap } from '../../tyres/attack.ts';
import { treadMarks } from '../../tyres/warmth.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { SetRun } from './attack-chain.ts';
import { hottestWheel } from './attack-moment.ts';
import { clockText } from './attack-says.ts';
import { DEFAULT_ATTACK, type AttackState } from './attack-state.ts';
import type { TyreDemoId } from './demo-list.ts';
import type { TyreDemoStep } from './demo-player.ts';
import { degrees, inSentence, num } from './words.ts';

/** The visitor's own run first, then the ghosts', all finished. */
export type Runs = readonly SetRun[];
export type AttackStep = TyreDemoStep<AttackState, Runs>;

const COLD = Celsius(5);
const HOT = { air: Celsius(30), road: Celsius(45) } as const;
const MANY = 10;
/** Enough for a slick in the heat, and not yet too many for it. */
const SOME = 5;

const timeOf = (lap: AttackLap): Seconds => lap.trace.lapTime;
const lastOf = ({ result }: SetRun): AttackLap => result.laps.at(-1)!;
/** The number of its fastest lap, and how much slower the last one is. */
export function fadeOf(run: SetRun): { best: number; loses: number } {
  const times = run.result.laps.map(timeOf);
  const best = Math.min(...times);
  return { best: times.indexOf(best as Seconds) + 1, loses: times.at(-1)! - best };
}
const step = (title: string, text: string, act: Partial<AttackState>, told: (runs: Runs) => string): AttackStep => ({ title, text, act: { ...DEFAULT_ATTACK, ...act }, told });
const tenths = (s: number): string => num(s, 1);

/** The first lap from which on the visitor's own tyre is the fastest of all to the end; null while it never is. */
export function aheadFrom([own, ...others]: Runs): number | null {
  const laps = own!.result.laps;
  let from: number | null = null;
  for (let k = laps.length - 1; k >= 0 && others.every(({ result }) => timeOf(result.laps[k]!) > timeOf(laps[k]!)); k--) from = k + 1;
  return from;
}

function coldSlick(): AttackStep[] {
  const three = { tyre: 'slick' as TyreId, ghosts: ['semi', 'winter'] as readonly TyreId[] };
  const cold = { ...three, air: COLD, road: COLD };
  return [
    step(t('Спека, п’яте коло'), t('Рахую п’ять кіл на сліках, напівсліках і зимових…'), { ...three, ...HOT, laps: SOME, lap: SOME - 1 }, (runs) => {
      const [slick, semi, winter] = runs.map((run) => clockText(timeOf(lastOf(run)), 1));
      return t('Гума гаряча, і коло на сліках займає {slick}, на напівсліках {semi}, на зимових {winter}. А які шини виграють одне-єдине коло холодними, коли надворі {at}?', { slick: slick!, semi: semi!, winter: winter!, at: degrees(COLD) });
    }),
    step(t('Одне коло, {at}', { at: degrees(COLD) }), t('Рахую одне холодне коло…'), { ...cold, laps: 1, lap: 0 }, (runs) => {
      const [slick] = runs;
      const fastest = runs.reduce((a, b) => (timeOf(lastOf(b)) < timeOf(lastOf(a)) ? b : a));
      const next = runs.filter((run) => run !== slick).reduce((a, b) => (timeOf(lastOf(b)) < timeOf(lastOf(a)) ? b : a));
      const words = {
        first: inSentence(fastest.settings.tyre), next: inSentence(next.settings.tyre), best: clockText(timeOf(lastOf(fastest)), 1), slick: clockText(timeOf(lastOf(slick!)), 1), behind: clockText(timeOf(lastOf(next)), 1),
        at: degrees(hottestWheel(lastOf(slick!)).tread), from: degrees(treadMarks('slick').from),
      };
      return fastest === slick
        ? t('У моделі знову попереду сліки: {slick}, а {next} — {behind}, хоча гума сліків має лише {at}, а працює від {from}. Справжні холодні сліки модель, мабуть, перехвалює, та що буде за десять кіл?', words)
        : t('Перші {first}: {best}, а сліки проїхали за {slick}, бо їхня гума нагрілася лише до {at}, а працює від {from}. Чи наздоженуть вони за десять кіл?', words);
    }),
    step(t('Десять кіл, {at}', { at: degrees(COLD) }), t('Рахую десять кіл від холодного старту…'), { ...cold, laps: MANY, lap: MANY - 1 }, (runs) => {
      const [slick, ...others] = runs;
      const from = aheadFrom(runs);
      const mine = timeOf(lastOf(slick!));
      const next = others.reduce((a, b) => (timeOf(lastOf(b)) < timeOf(lastOf(a)) ? b : a));
      const words = { from: num(from ?? 0), next: inSentence(next.settings.tyre), gap: tenths(Math.abs(timeOf(lastOf(next)) - mine)), at: degrees(hottestWheel(lastOf(slick!)).tread) };
      if (from === null) return t('Ні: і на десятому колі {next} швидші на {gap} с. Гума сліків має вже {at}, але цього замало.', words);
      return from === 1
        ? t('Сліки попереду від першого кола, а на десятому {next} повільніші вже на {gap} с. Гума нагрілася до {at}, тож тепер вона працює як слід.', words)
        : t('Так: із {from}-го кола сліки найшвидші, а на десятому {next} повільніші на {gap} с. Їхня гума нагрілася до {at}: слікам треба кілька кіл, перш ніж їхати на час.', words);
    }),
  ];
}

function overheat(): AttackStep[] {
  const street = { tyre: 'street' as TyreId, ghosts: [] as readonly TyreId[] };
  const facts = (run: SetRun) => {
    const { best, loses } = fadeOf(run);
    return { best: num(best), loses: tenths(loses), at: degrees(hottestWheel(lastOf(run)).tread), to: degrees(treadMarks(run.settings.tyre).to) };
  };
  return [
    step(t('Два кола на дорожніх шинах'), t('Рахую два кола…'), { ...street, laps: 2, lap: 0 }, ([run]) => {
      const [first, second] = run!.result.laps;
      return t('Перше коло {first}, друге {second}, і гума далі гріється. Чи буде десяте ще швидшим?', { first: clockText(timeOf(first!)), second: clockText(timeOf(second!)) });
    }),
    step(t('Десяте коло'), t('Рахую десять кіл…'), { ...street, laps: MANY, lap: MANY - 1 }, ([run]) =>
      t('Ні: найшвидшим було коло {best}, а десяте на {loses} с повільніше, бо гума вже нагрілася до {at}, а працює до {to} (оцінка). А якщо дорога гаряча, {road}?', { ...facts(run!), road: degrees(HOT.road) })),
    step(t('Те саме в спеку'), t('Рахую десять кіл у спеку…'), { ...street, ...HOT, laps: MANY, lap: MANY - 1 }, ([run]) =>
      t('Тепер найшвидше коло {best}, а десяте повільніше вже на {loses} с: гума нагрілася до {at}. Чи витримає таку спеку напівслік?', facts(run!))),
    step(t('Напівслік у ту саму спеку'), t('Рахую ті самі кола на напівсліках…'), { tyre: 'semi', ghosts: ['street'], ...HOT, laps: MANY, lap: MANY - 1 }, ([semi, road]) => {
      const words = { ...facts(semi!), gap: tenths(timeOf(lastOf(road!)) - timeOf(lastOf(semi!))) };
      return Number(fadeOf(semi!).loses.toFixed(1)) === 0
        ? t('Так: десяте коло майже таке саме швидке, як найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.', words)
        : t('Так: десяте коло лише на {loses} с повільніше за найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.', words);
    }),
  ];
}

export const steps = (id: TyreDemoId): readonly AttackStep[] => (id === 'cold-slick' ? coldSlick() : id === 'overheat' ? overheat() : []);
