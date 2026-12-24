// How close a gearbox runs to what its parts take (gearbox plan, reliability and diagnoses; stage K9b): the teeth's
// bending and contact in the weakest gear, the synchroniser's hardest shift and the clutch, each as a load where 1 is
// the limit, and a verdict in words from the worst of them, as the engine designer gives one.
//
// What 1 means differs by part, and so does what lies past it:
// - teeth: 1 is the TR-6060 MZ6's first pair at its rating (strength.ts). A gear lasts a number of full-throttle starts;
//   under FATAL_STARTS it is doomed. Teeth the site reconstructed for a real box (reconstructed.ts) get no number of
//   starts, and up to RECONSTRUCTED_SPREAD over the limit do not count against the box: that far the reconstruction
//   itself may be off;
// - synchroniser: 1 is what the lining of its rings takes (synchro.ts). Past it the rings wear and crunch, but nothing breaks
//   at once;
// - clutch: 1 is the engine's peak torque on the clutch's static capacity. Past it the clutch slips at full throttle
//   and burns: doomed.

import { BELL_HOUSING_C } from '../drivetrain/elements.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { LAUNCH_EVERY_S } from './clutch.ts';
import type { GearboxPerformance } from './evaluate.ts';
import { BENDING_LIMIT_MPA, FLANK_LIMIT_MPA, loadForStarts, startsAt, type GearStrength } from './strength.ts';

/** Full-throttle starts under which a gear counts as doomed [estimate: a few track days]. @source gearboxes/verdicts */
export const FATAL_STARTS = 100;
/**
 * How far over the limit a reconstructed box's teeth may come out before it says anything about the box: teeth picked by
 * the same rules for Tremec's published sets A–F load 0.89–1.25 at ratings their makers validated (scripts/gearbox-table.ts),
 * and the record's face widths are a guess on top of that [estimate].
 * @source gearboxes/verdicts
 */
export const RECONSTRUCTED_SPREAD = 1.5;
/** A load this little over 1 shows as 100 % and says nothing yet. @source gearboxes/verdicts */
export const OVER_LOAD = 1.005;
/** Up to this worst load a box is solid. @source gearboxes/verdicts */
const SOLID_LOAD = 0.85;

export type GearboxPart = 'teeth' | 'flanks' | 'synchro' | 'clutch' | 'clutchHeat';
export type GearboxVerdictId = 'solid' | 'rated' | 'short' | 'doomed';

export interface GearboxLimit {
  id: GearboxPart;
  name: string;
  load: number;
  /** Load past which the part fails at once (Infinity: it only wears). */
  fatalAt: number;
  detail: string;
  fix: string;
  failure: string;
}

export interface GearboxReliability {
  items: GearboxLimit[];
  worst: GearboxLimit;
  verdict: GearboxVerdictId;
  verdictName: string;
  lifeText: string;
  /** Full-throttle starts the weakest gear lasts; Infinity where its teeth do not tire or are a reconstruction. */
  starts: number;
  /** The gear whose bending counts most (worstGear), 0 when none is loaded. */
  weakestGear: number;
}

const n0 = (v: number): string => Math.round(v).toLocaleString(numberLocale);
const n1 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const n2 = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
/** Starts rounded to two significant figures: the life curve says no more. */
export const startsText = (n: number): string => {
  const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(n, 1))) - 1);
  return n0(Math.round(n / p) * p);
};

/** What a gear's tooth load counts for: a reconstructed one says nothing until it is well past the limit. */
export const countedLoad = (load: number, reconstructed: boolean): number => (reconstructed && load <= RECONSTRUCTED_SPREAD ? Math.min(1, load) : load);

const guessed = (perf: GearboxPerformance, gear: number): boolean => perf.reconstructed[gear - 1] ?? false;

/** The gear whose teeth count against the box most by bending or by contact; of equals, the higher loaded. */
export function worstGear(perf: GearboxPerformance, by: 'bending' | 'contact'): GearStrength {
  const counts = (g: GearStrength): number => countedLoad(g[by], guessed(perf, g.gear));
  return perf.strength.reduce((w, g) => (counts(g) > counts(w) || (counts(g) === counts(w) && g[by] > w[by]) ? g : w), perf.strength[0]!);
}

/** What makes the teeth of this gear stronger: first has a module of its own (lowModule), except in a dog box. */
export const teethFix = (perf: GearboxPerformance, gear: number): string =>
  gear === 1 && !perf.dogs
    ? t('Ширший зубець, грубіший модуль першої, більша міжосьова відстань або менше число першої.')
    : t('Ширший зубець, грубіший модуль передач або більша міжосьова відстань.');

/** @source gearboxes/verdicts */
export function assessGearbox(perf: GearboxPerformance): GearboxReliability {
  const weakest = worstGear(perf, 'bending');
  const flank = worstGear(perf, 'contact');
  const flankMesh = flank.meshes.reduce((w, m) => (!w || m.contact > w.contact ? m : w), flank.meshes[0]);
  const teeth = (pair: [number, number] | undefined): string => (pair ? `${pair[0]}/${pair[1]}` : '—');
  const done = perf.synchro.shifts.filter((s) => !s.fails);
  const hardest = done.reduce((w, s) => (!w || s.load > w.load ? s : w), done[0]);
  const c = perf.clutch;
  const guess = (gear: number): boolean => guessed(perf, gear);
  const roughly = (gear: number): string => (guess(gear) ? ` ${t('Розміри зубців реконструйовано, тож це лише приблизна оцінка.')}` : '');
  const heat = c.hotPlateC === null ? null : (c.hotPlateC - BELL_HOUSING_C) / (c.facingLimitC! - BELL_HOUSING_C);
  const { limits } = perf.synchro;
  const items: GearboxLimit[] = [
    {
      id: 'teeth',
      name: t('Згин зубців'),
      load: weakest.bending,
      fatalAt: loadForStarts(FATAL_STARTS),
      detail: t('Найслабша пара {teeth} на {gear}-й передачі: у корені зубця {stress} МПа з допустимих {limit} за моменту {torque} Н·м.', {
        teeth: teeth(weakest.weakest?.teeth), gear: weakest.gear, stress: n0(weakest.weakest?.bendingMpa ?? 0), limit: n0(BENDING_LIMIT_MPA), torque: n0(weakest.torqueNm),
      }) + (weakest.torqueNm < perf.peakTorqueNm - 0.5 ? ` ${t('Більшого моменту на цій передачі не пропустять шини або зчеплення.')}` : '') + roughly(weakest.gear),
      fix: teethFix(perf, weakest.gear),
      failure: t('Відламало зубець на {gear}-й передачі.', { gear: weakest.gear }),
    },
    {
      id: 'flanks',
      name: t('Контакт зубців'),
      load: flank.contact,
      fatalAt: Infinity,
      detail: t('Пара {teeth} на {gear}-й передачі: на робочій поверхні {stress} МПа з допустимих {limit}. Якщо межу перевищено, поверхня викришується.', {
        teeth: teeth(flankMesh?.teeth), gear: flank.gear, stress: n0(flankMesh?.contactMpa ?? 0), limit: n0(FLANK_LIMIT_MPA),
      }) + roughly(flank.gear),
      fix: t('Ширший зубець або більша міжосьова відстань.'),
      failure: t('Поверхню зубців викришило: коробка завиває й тріщить.'),
    },
    {
      id: 'synchro',
      name: t('Синхронізатор'),
      load: perf.synchro.load,
      fatalAt: Infinity,
      detail: hardest
        ? t('Найважче перемикання {from}→{to}: {energy} Дж/мм² і {power} Вт/мм² на конусі проти {eLimit} і {pLimit}, які витримує така накладка.', {
          from: hardest.from, to: hardest.to, energy: n2(hardest.energyJPerMm2), power: n2(hardest.powerWPerMm2), eLimit: n2(limits.energyJPerMm2), pLimit: n2(limits.powerWPerMm2),
        })
        : t('Синхронізаторів немає.'),
      fix: t('Більше конусів або ближчі числа передач.'),
      failure: t('Кільця синхронізатора стерлися: передачі вмикаються з хрускотом.'),
    },
    {
      id: 'clutch',
      name: t('Зчеплення'),
      load: 1 / c.margin,
      fatalAt: 1,
      detail: t('Тримає {capacity} Н·м при піковому моменті {torque} Н·м: запас {margin}.', { capacity: n0(c.staticNm), torque: n0(perf.peakTorqueNm), margin: n2(c.margin) }),
      fix: t('Більший диск, сильніше притискання, другий диск або керамічна накладка.'),
      failure: t('Зчеплення ковзає й горить на повному газі.'),
    },
    // A wet pack hands its heat to the oil, which is not modelled.
    ...(heat === null ? [] : [{
      id: 'clutchHeat' as const,
      name: t('Нагрів зчеплення'),
      load: Math.min(heat, 10),
      fatalAt: Infinity,
      detail: Number.isFinite(heat)
        ? t('Під час рушання з 2000 об/хв диск отримує {kj} кДж тепла за {s} с. Якщо рушати так щоразу через {every} с, натискний диск нагріється до {hot} °C, а накладка витримує близько {limit} °C.', {
          kj: n0(c.launchJ / 1000), s: n1(c.launchS), every: LAUNCH_EVERY_S, hot: n0(c.hotPlateC!), limit: n0(c.facingLimitC!),
        })
        : t('Із цією передачею авто з 2000 об/хв не рушає: зчеплення лише ковзає.'),
      fix: t('Коротша перша або головна передача, більший диск.'),
      failure: t('Накладка перегрілася: зчеплення тхне горілим і втрачає тертя.'),
    }]),
  ];
  // A dog box has no synchroniser to judge.
  if (!Number.isFinite(perf.synchro.blocking)) items.splice(items.findIndex((i) => i.id === 'synchro'), 1);
  const fatal = items.filter((i) => i.load > i.fatalAt);
  const counts = (i: GearboxLimit): number =>
    i.id === 'teeth' ? countedLoad(i.load, guess(weakest.gear)) : i.id === 'flanks' ? countedLoad(i.load, guess(flank.gear)) : i.load;
  const worst = fatal[0] ?? items.reduce((w, i) => (counts(i) > counts(w) ? i : w), items[0]!);
  const starts = Math.min(Infinity, ...perf.strength.filter((g) => !guess(g.gear)).map((g) => startsAt(g.bending)));
  const load = counts(worst);
  const verdict: GearboxVerdictId = fatal.length ? 'doomed' : load <= SOLID_LOAD ? 'solid' : load <= OVER_LOAD ? 'rated' : 'short';
  const names: Record<GearboxVerdictId, string> = {
    solid: t('Надійна'),
    rated: t('На межі розрахунку'),
    short: t('Обмежений ресурс'),
    doomed: t('Приречена'),
  };
  let lifeText: string;
  if (verdict === 'solid') lifeText = t('Сотні тисяч кілометрів');
  else if (verdict === 'rated' && worst.id === 'teeth' && Number.isFinite(starts)) lifeText = t('Близько {starts} стартів на повному газі', { starts: startsText(starts) });
  else if (verdict === 'rated') lifeText = t('Як серійна коробка за свого розрахункового моменту');
  else if (verdict === 'doomed') {
    if (worst.id === 'clutch') lifeText = t('Зчеплення ковзає вже на піковому моменті');
    else if (!Number.isFinite(starts)) lifeText = t('Зубці не витримають такого моменту');
    else if (starts < 1.5) lifeText = t('Зламається з першого ж старту');
    else if (starts < 10) lifeText = t('Зламається за кілька стартів');
    else lifeText = t('Зламається за кілька десятків стартів');
  }
  else if (worst.id === 'teeth' && Number.isFinite(starts)) lifeText = t('Близько {starts} стартів на повному газі', { starts: startsText(starts) });
  else lifeText = t('Швидко зношується: {part}', { part: worst.name.toLowerCase() });
  return { items, worst, verdict, verdictName: names[verdict], lifeText, starts, weakestGear: weakest.weakest ? weakest.gear : 0 };
}
