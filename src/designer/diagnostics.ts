// Turns the numbers into plain explanations: what went wrong, why, and what would help.
// Nothing here blocks a design. An engine may be strange or doomed, it just gets told so.

import { balance, buildEngine } from '../engine/kinematics.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { Millimetres } from '../shared/units.ts';
import { isBoosted, isRotary, isTurbo, type Design } from './design.ts';
import { HARD_RETARD, LONG_RETARD } from './burn.ts';
import { FUELS, exhaustLimitC } from './fuels.ts';
import { COLD_IGNITION_K, CRUISE_KW, chargerEfficiency, compressorOutletK, dieselHaste, lateBurn, smokeLambda, type Performance } from './physics.ts';
import { designToSpec } from './to-spec.ts';
import { lubricationFigures } from './lubrication-figures.ts';
import { valvetrainDiagnostics } from './valvetrain-diagnostics.ts';

export type Severity = 'fatal' | 'warning' | 'note';

/**
 * Crank axis over the pan's floor beyond which the engine can't sit low in its vehicle, mm (estimate). In a car the room
 * under the crank is what the road leaves: a little more than the deepest car pan of the catalogue takes, the W12's with
 * 260 mm. A crankcase too big for a car stands in a truck, whose frame leaves room in proportion.
 * @source engines/diagnosis-bounds
 */
export const deepPanMm = (bore: Millimetres, stroke: Millimetres): Millimetres => Millimetres(Math.max(270, 2.2 * (stroke / 2 + 0.55 * bore)));
/** Oil over the pickup's bell at the limiter on a level road below which a pan is short of oil (estimate). @source engines/diagnosis-bounds */
export const LOW_OIL_MM = Millimetres(20);

export interface Diagnostic {
  id: string;
  severity: Severity;
  title: string;
  text: string;
  fix?: string;
}

const round = (v: number, step = 100): string => (Math.round(v / step) * step).toLocaleString(numberLocale);

/** Residual shake figures after balance shafts. Same units as kinematics' balance report. */
export function designBalance(d: Design, perf: Performance): { force1: number; force2: number; couple1: number; couple2: number } {
  if (isRotary(d)) return { force1: 0, force2: 0, couple1: 0, couple2: 0 };
  const b = balance(buildEngine(designToSpec(d, perf)));
  const first = d.balanceShafts >= 1 ? 0 : 1;
  const second = d.balanceShafts >= 2 ? 0 : 1;
  return { force1: b.force1 * first, force2: b.force2 * second, couple1: b.couple1 * first, couple2: b.couple2 * second };
}

/** @source engines/diagnosis-bounds */
export function diagnose(d: Design, perf: Performance): Diagnostic[] {
  const out: Diagnostic[] = [];
  const add = (id: string, severity: Severity, title: string, text: string, fix?: string): void => {
    out.push({ id, severity, title, text, fix });
  };
  const fuel = FUELS[d.fuel];
  const rotary = isRotary(d);
  const worstKnock = perf.points.reduce((a, b) => (b.knockSeverity > a.knockSeverity ? b : a), perf.points[0]!);
  const mostRetard = perf.points.reduce((a, b) => (b.knockRetard > a.knockRetard ? b : a), perf.points[0]!);
  const hottest = perf.points.reduce((a, b) => (b.egtC > a.egtC ? b : a), perf.points[0]!);
  const highestPressure = perf.points.reduce((a, b) => (b.peakPressureBar > a.peakPressureBar ? b : a), perf.points[0]!);
  const atLimit = perf.points[perf.points.length - 1]!;

  if (fuel.diesel && perf.coldCompressionK < COLD_IGNITION_K) {
    add('no-ignition', 'fatal', t('Дизель не заведеться'), t('При стисненні {ratio} : 1 повітря нагрівається лише до {temp} °C, а цього замало, щоб паливо спалахнуло саме.', { ratio: d.compression, temp: Math.round(perf.coldCompressionK - 273) }), t('Підніми ступінь стиснення приблизно до 13–14 або вище.'));
  }
  if (perf.peakTorque.torqueNm <= 0) {
    add('no-torque', 'fatal', t('Двигун не може крутити сам себе'), t('Втрати на тертя й прокачування більші за роботу згоряння на всіх обертах, тому після стартера він зупиняється.'), t('Найчастіше допомагають більший об’єм, вище стиснення або менше обмежень на впуску й випуску.'));
  }
  if (!rotary && perf.rodFailureRpm < d.rpmLimit) {
    add('rod-failure', 'fatal', t('Шатуни не витримають після {rpm} об/хв', { rpm: round(perf.rodFailureRpm) }), t('На межі обертів сила інерції дає в шатуні близько {stress} МПа. Двигун зруйнується, якщо доведеш його до цих обертів.', { stress: Math.round(perf.rodStressMpa) }), t('Зменш хід або межу обертів, полегши поршень чи постав титанові шатуни.'));
  } else if (!rotary && perf.rodFailureRpm < d.rpmLimit * 1.12) {
    add('rod-margin', 'warning', t('Запас міцності шатунів малий'), t('Руйнування очікується близько {rpm} об/хв, лише трохи вище межі обертів.', { rpm: round(perf.rodFailureRpm) }), t('Менший хід або легший поршень дадуть більший запас.'));
  }
  if (rotary && perf.failureRpm < d.rpmLimit) {
    add('rotor-failure', 'fatal', t('Ротор не витримає після {rpm} об/хв', { rpm: round(perf.failureRpm) }), t('Відцентрова сила ротора навантажує ексцентрик і підшипники.'), t('Зменш межу обертів або ексцентриситет.'));
  }
  if (!rotary && perf.valveClearance < 0) {
    const phased = d.camPhaser !== 'none';
    add('valve-hit', 'fatal', t('Клапан б’є по поршню'), phased ? t('У крайньому положенні фазообертача клапан заходить на {depth} мм туди, де вже стоїть поршень, навіть із виїмками в днищі. Такий двигун погне клапани вже на першому оберті.', { depth: Math.abs(perf.valveClearance).toFixed(1) }) : t('Під час перекриття фаз клапан заходить на {depth} мм туди, де вже стоїть поршень. Такий двигун погне клапани вже на першому оберті.', { depth: Math.abs(perf.valveClearance).toFixed(1) }), phased ? t('Менший діапазон фазообертача, менше стиснення чи менший підйом.') : t('Зменш ступінь стиснення, підйом або тривалість фаз, або збільш кут між кулачками.'));
  } else if (!rotary && perf.valveClearance < 1.2) {
    add('valve-close', 'warning', t('Клапан майже торкається поршня'), t('Мінімальний зазор лише {gap} мм, а на нагрітому двигуні він ще менший.', { gap: perf.valveClearance.toFixed(1) }));
  }
  if (!rotary && perf.floatRpm < d.rpmLimit) {
    add('valve-float', 'warning', t('Клапани зависають після {rpm} об/хв', { rpm: round(perf.floatRpm) }), t('Пружина вже не встигає повертати клапан услід за кулачком, тому наповнення різко падає і крива на графіку обривається.'), t('Жорсткіша пружина, менший підйом або ширші фази допоможуть.'));
  }
  if (!rotary && atLimit.pistonSpeed > 28) {
    add('piston-speed', 'warning', t('Поршень рухається надто швидко: {speed} м/с', { speed: atLimit.pistonSpeed.toFixed(1) }), t('Середня швидкість понад 25 м/с властива гоночним двигунам, а понад 28 м/с швидко зношує кільця й підшипники.'), t('Зменш хід або межу обертів.'));
  }
  if (worstKnock.knockSeverity > 1.1 || mostRetard.knockRetard >= HARD_RETARD) {
    add('knock', 'fatal', t('Сильна детонація близько {rpm} об/хв', { rpm: round(worstKnock.knockSeverity > 1.1 ? worstKnock.rpm : mostRetard.rpm) }), rotary ? t('Паливо вибухає до приходу фронту полум’я навіть із максимально пізнім запалюванням. Апексні ущільнення такого довго не витримають.') : t('Паливо вибухає до приходу фронту полум’я навіть із максимально пізнім запалюванням. Поршень і прокладка такого довго не витримають.'), t('Вище октанове число, менше стиснення чи наддуву або кращий інтеркулер.'));
  } else if (mostRetard.knockRetard >= (isBoosted(d) ? LONG_RETARD.boosted : LONG_RETARD.aspirated)) {
    add('knock-limited', 'warning', t('Через детонацію запалювання зсунуто пізніше на {deg}°', { deg: mostRetard.knockRetard }), t('Близько {rpm} об/хв блок керування запалює суміш пізніше, щоб не було детонації. Двигун цілий, але дає менше моменту й гріється сильніше.', { rpm: round(mostRetard.rpm) }), t('Вище октанове число або менше стиснення повернуть утрачений момент.'));
  }
  const haste = dieselHaste(d, d.rpmLimit);
  if (haste > 0.1) {
    add(
      'diesel-late',
      'warning',
      t('Після {rpm} об/хв паливо не встигає догоріти', { rpm: round(d.rpmLimit / (1 + haste)) }),
      t('Паливо має ще випаруватися й змішатися з повітрям, і що ширший циліндр, то довше це триває. На {rpm} об/хв воно догоряє вже під час розширення: пропадає {loss} % роботи, а гази гарячіші.', { rpm: round(d.rpmLimit), loss: Math.round((1 - lateBurn(haste)) * 100) }),
      t('Нижча межа обертів або менший діаметр циліндра.'),
    );
  }
  if (fuel.diesel && d.lambda < smokeLambda(d, d.rpmLimit)) {
    add('smoke', 'warning', t('Двигун сильно чадить'), t('При λ = {lambda} дизелю бракує повітря: паливо згоряє не повністю, а з труби йде чорний дим.', { lambda: d.lambda.toFixed(2) }), t('На цих обертах дизелю потрібно λ не менше {lambda}.', { lambda: smokeLambda(d, d.rpmLimit).toFixed(2) }));
  }
  const pressureWarn = fuel.diesel ? 225 : 150;
  const pressureFatal = fuel.diesel ? 300 : 200;
  const pressureBar = { bar: Math.round(highestPressure.peakPressureBar) };
  const pressureTitle = rotary ? t('Тиск у камері {bar} бар', pressureBar) : t('Тиск у циліндрі {bar} бар', pressureBar);
  if (highestPressure.peakPressureBar > pressureFatal) {
    add('cylinder-pressure', 'fatal', pressureTitle, rotary ? t('Такого не витримають ні апексні ущільнення, ні корпус. Двигун зруйнується від першого ж повного газу.') : t('Такого не витримає ні прокладка головки, ні поршень. Двигун зруйнується від першого ж повного газу.'), t('Зменш наддув або ступінь стиснення.'));
  } else if (highestPressure.peakPressureBar > pressureWarn) {
    add('cylinder-pressure-high', 'warning', pressureTitle, rotary ? t('Це багато для такого двигуна: ротор, ущільнення й підшипники треба робити значно міцнішими.') : t('Це багато для такого двигуна: блок, шатуни й підшипники треба робити значно міцнішими.'));
  }
  if (!fuel.diesel && d.lambda > 1.25) {
    add('lean-misfire', 'warning', t('Суміш надто бідна'), t('Бензинова суміш при такому λ горить повільно й нерівно: можливі пропуски спалахів, а потужності значно менше.'), t('Для найбільшої потужності тримай λ близько 0,88, для економії близько 1,05.'));
  }
  if (!fuel.diesel && d.lambda < 0.78) {
    add('too-rich', 'note', t('Суміш багатша, ніж потрібно'), t('Суміш уже багатша, ніж для найбільшої потужності, тож додаткове паливо не додає моменту. Воно просто летить у випуск і охолоджує циліндр.'));
  }
  if (hottest.egtC > exhaustLimitC(fuel.diesel)) {
    add('egt', 'warning', t('Вихлопні гази {temp} °C', { temp: Math.round(hottest.egtC) }), rotary ? t('Випускне вікно, турбіна й каталізатор такого довго не витримають.') : t('Випускні клапани, турбіна й каталізатор такого довго не витримають.'), fuel.diesel ? t('Менше палива на те саме повітря, тобто більше λ, знизить температуру.') : t('Трохи багатша суміш або менший наддув знизять температуру.'));
  }
  if (isTurbo(d)) {
    // Only what the turbine itself adds: a choked pipe further along is a different problem.
    const overBoost = (p: (typeof perf.points)[number]): number => p.backpressureBar - p.pipeBackBar - p.boostBar;
    const worstBack = perf.points.reduce((a, b) => (overBoost(b) > overBoost(a) ? b : a), perf.points[0]!);
    if (overBoost(worstBack) > 1) {
      add('turbo-small', 'warning', t('Турбіна замала для такого двигуна'), t('На {rpm} об/хв тиск перед турбіною на {bar} бар вищий за наддув, і двигун уже задихається.', { rpm: round(worstBack.rpm), bar: overBoost(worstBack).toFixed(1) }), t('Більша турбіна підніме верхню потужність, але запізнюватиметься на низах.'));
    }
    const spooled = perf.points.find((p) => p.boostBar > d.boostBar * 0.85);
    if (!spooled) {
      add('turbo-big', 'warning', t('Турбіна не виходить на заданий наддув'), t('Вихлопних газів не вистачає, щоб розкрутити її до цільового тиску на жодних обертах.'), t('Менша турбіна розкрутиться раніше.'));
    } else if (spooled.rpm > d.rpmLimit * 0.62) {
      add('turbo-lag', 'note', t('Наддув з’являється лише після {rpm} об/хв', { rpm: round(spooled.rpm) }), t('Турбіна розрахована на більший потік, тому на низах двигун працює майже як атмосферний.'), t('Менша турбіна розкрутиться раніше, але на верхах давитиме сильніше.'));
    }
  }
  if (isBoosted(d) && d.intercooler < 0.3 && d.boostBar > 0.5) {
    add('no-intercooler', 'note', t('Інтеркулера майже немає'), t('Стиснене повітря гаряче й менш щільне, а ризик детонації вищий.'), t('Навіть простий інтеркулер дає помітний приріст.'));
  }
  const blownRatio = 1 + d.boostBar;
  if (d.charger === 'roots' && blownRatio > 2.2) {
    const eff = chargerEfficiency('roots', blownRatio);
    add(
      'blower-ratio',
      'warning',
      t('Для нагнітача Roots це завеликий тиск'),
      t('Він не стискає повітря всередині, а проштовхує його проти тиску в колекторі. За ступеня підвищення тиску {ratio} корисними лишаються {eff} % роботи, решта гріє повітря до {temp} °C, а колінвал платить за все.', { ratio: blownRatio.toFixed(1), eff: Math.round(eff * 100), temp: Math.round(compressorOutletK(blownRatio, eff) - 273) }),
      t('Для тиску понад 1,2 бар краще підходить відцентровий нагнітач або турбіна.'),
    );
  }
  // At the rev limit, not at peak power: peak power itself slides down the range as breathing gets worse.
  if (atLimit.machIndex > 0.72) {
    const breathing = t('Індекс Маха на впуску на межі обертів — {mach}, а наповнення падає вже після 0,6. На високих обертах двигун просто задихається.', { mach: atLimit.machIndex.toFixed(2) });
    if (rotary) add('valve-choke', 'warning', t('Впускне вікно не встигає пропускати повітря'), breathing, t('Ширший патрубок, менший ексцентриситет або нижча межа обертів.'));
    else add('valve-choke', 'warning', t('Клапани не встигають пропускати повітря'), breathing, t('Більші клапани, більший підйом або більше клапанів на циліндр.'));
  }
  if (atLimit.runnerMach > 0.72) {
    add('runner-choke', 'warning', t('Впускний патрубок завузький'), t('Повітря в ньому рухається зі швидкістю {mach} Маха, і значна частина тиску йде на подолання опору.', { mach: atLimit.runnerMach.toFixed(2) }), t('Ширший патрубок прибере ці втрати.'));
  }
  // With a turbo the turbine's own pressure is judged above; here only what follows it counts.
  const exhaustLoss = (p: (typeof perf.points)[number]): number => (isTurbo(d) ? p.pipeBackBar : p.backpressureBar);
  const worstExhaust = perf.points.reduce((a, b) => (exhaustLoss(b) > exhaustLoss(a) ? b : a), perf.points[0]!);
  if (exhaustLoss(worstExhaust) > 0.35) {
    add('exhaust-choke', 'warning', t('Випуск душить двигун'), rotary ? t('Протитиск вихлопної системи сягає {bar} бар. Ротор витрачає потужність, щоб виштовхнути гази.', { bar: exhaustLoss(worstExhaust).toFixed(2) }) : t('Протитиск вихлопної системи сягає {bar} бар. Поршень витрачає потужність, щоб виштовхнути гази.', { bar: exhaustLoss(worstExhaust).toFixed(2) }), rotary ? t('Ширша труба або відкритіший глушник.') : t('Ширша труба, відкритіший глушник, більший випускний клапан або окрема труба на кожен ряд.'));
  }
  const ratio = d.rodLength / d.stroke;
  if (!rotary && ratio < 1.45) {
    add('short-rod', 'note', t('Шатун короткий відносно ходу'), t('Співвідношення {ratio}: шатун сильніше притискає поршень до стінки, а вібрації другого порядку зростають.', { ratio: ratio.toFixed(2) }));
  }
  if (!rotary) {
    const shake = designBalance(d, perf);
    const total = shake.force1 + shake.force2 + shake.couple1 * 0.6 + shake.couple2 * 0.5;
    if (total > 2.2) {
      add('shake', 'warning', t('Двигун сильно трусить'), t('Сили інерції поршнів майже не гасять одна одну. На своїх опорах такий двигун довго не протримається.'), t('Спробуй рівні спалахи, інший кут розвалу або балансирні вали.'));
    } else if (total < 0.05) {
      add('balanced', 'note', t('Двигун зрівноважений майже ідеально'), t('Сили й моменти першого та другого порядку взаємно гасяться.'));
    }
    const iv = perf.firingIntervals;
    if (iv.length > 1) {
      const low = Math.min(...iv);
      const high = Math.max(...iv);
      if (high - low > 60) {
        add('uneven', 'note', t('Спалахи нерівні'), t('Проміжки між спалахами — від {low}° до {high}°. Це дає характерний ритм, але навантажує вал крутильними коливаннями.', { low: Math.round(low), high: Math.round(high) }));
      }
    }
    if (d.cylinders <= 2 && d.flywheelKg < 7) {
      add('light-flywheel', 'note', t('Маховик замалий для такої кількості циліндрів'), t('Між спалахами вал суттєво сповільнюється, тому на холостому ходу двигун трясеться або глохне.'), t('Важчий маховик згладжує оберти, але сповільнює їхній набір.'));
    }
    if (perf.events.overlap > 70) {
      add('overlap', 'note', t('Велике перекриття клапанів'), t('Двигун добре дихає на високих обертах, а на низьких частина суміші йде прямо у випуск. Холостий хід нерівний, а витрата більша.'));
    }
  }
  if (!rotary) {
    const lube = lubricationFigures(d);
    if (lube.crankHeightMm > deepPanMm(d.bore, d.stroke)) {
      add('deep-pan', 'warning', t('Глибокий піддон'), t('Вісь колінвала стоїть на {mm} мм над дном піддона: двигун доведеться посадити вище, інакше піддон зачепить дорогу.', { mm: Math.round(lube.crankHeightMm) }), t('Менше оливи або сухий картер з окремим баком.'));
    }
    if (lube.immersionMm < LOW_OIL_MM) {
      add('low-oil', 'warning', t('Замало оливи'), t('Навіть на прямій на межі обертів забірник лише на {mm} мм під оливою: решта в головках і на стінках.', { mm: Math.max(0, Math.round(lube.immersionMm)) }), t('Більше оливи, глибший піддон або сухий картер.'));
    }
  }
  if (!perf.cruise.reachable) {
    add('weak', 'note', t('Цей двигун не тримає 100 км/год'), t('Щоб тримати 100 км/год, звичайному авто потрібно близько {kw} кВт, а він стільки не дає навіть на {rpm} об/хв. Легкому авто на менших швидкостях цього вистачить.', { kw: CRUISE_KW, rpm: round(perf.cruise.rpm) }));
  }
  out.push(...valvetrainDiagnostics(d, perf));
  const order: Record<Severity, number> = { fatal: 0, warning: 1, note: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
