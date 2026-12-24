// What the variable valve gear does wrong, in plain words. Like the rest of the diagnostics it forbids
// nothing: a cam switch at the wrong speed still works, it just leaves torque behind.

import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { isRotary, type Design } from './design.ts';
import type { Diagnostic } from './diagnostics.ts';
import type { Performance } from './physics.ts';
import { deactivationSets, parkCam, reliefLimit, remainingIntervals } from './valvetrain.ts';

const rpm = (v: number): string => (Math.round(v / 100) * 100).toLocaleString(numberLocale);

/** @source combustion/valvetrain-warnings */
export function valvetrainDiagnostics(d: Design, perf: Performance): Diagnostic[] {
  const out: Diagnostic[] = [];
  const vt = perf.valvetrain;
  if (!vt || isRotary(d)) return out;
  const add = (id: string, severity: Diagnostic['severity'], title: string, text: string, fix?: string): void => {
    out.push({ id, severity, title, text, fix });
  };

  if (d.camSwitch !== 'none') {
    if (vt.crossoverRpm === null) {
      add('switch-useless', 'note', t('Високий кулачок нічого не дає'), t('На жодних обертах високий кулачок не дає більше моменту, ніж низький, тож перемикання тільки додає деталей.'), t('Збільш фазу чи підйом основного кулачка або зменш низький.'));
      // Two curves that lie on each other cross anywhere: under a hundredth of the peak torque there is nothing to move the change for.
    } else if (Math.abs(d.switchRpm - vt.crossoverRpm) > 600 && vt.switchDeficitNm > Math.max(1, 0.01 * perf.peakTorque.torqueNm)) {
      const early = d.switchRpm < vt.crossoverRpm;
      // The low exhaust lobe of a turbo engine keeps one cylinder's blowdown out of its neighbour. The model counts no such
      // help, so it sees the high lobe pull earlier than it does and cannot call the change late.
      if (early || d.camSwitch !== 'exhaust' || d.charger !== 'turbo') add(
        early ? 'switch-early' : 'switch-late',
        'warning',
        early ? t('Кулачки перемикаються зарано') : t('Кулачки перемикаються запізно'),
        t('Перемикання стоїть на {at} об/хв, а криві моменту двох кулачків перетинаються на {cross} об/хв. Між ними двигун втрачає до {nm} Н·м.', { at: rpm(d.switchRpm), cross: rpm(vt.crossoverRpm), nm: Math.round(vt.switchDeficitNm) }),
        t('Постав перемикання ближче до {cross} об/хв.', { cross: rpm(vt.crossoverRpm) }),
      );
    }
  }

  if (d.camPhaser !== 'none' && vt.reliefMm > 0.8 * reliefLimit(d)) {
    add('relief-deep', 'note', t('Глибокі виїмки в поршні'), t('Щоб клапан не вдарив поршень у крайньому положенні фазообертача, у днищі потрібні виїмки {mm} мм. Вони псують форму камери, тому виробники рідко дають фазообертачу більше 50–70°.', { mm: vt.reliefMm.toFixed(1) }), t('Менший діапазон фазообертача або менший підйом.'));
  }
  if (d.camPhaser !== 'none' && parkCam(d).events.overlap > 40) {
    add('phaser-idle', 'note', t('Фазообертач не врятує холостий хід'), t('Навіть у вихідному положенні клапани перекриваються на {deg}°, тож на холостому ходу частина газів повертається у впуск.', { deg: Math.round(parkCam(d).events.overlap) }), t('Більший кут між кулачками або коротші фази.'));
  }

  if (d.deactivation !== 'none') {
    for (const set of deactivationSets(d)) {
      const gaps = remainingIntervals(d, set);
      const low = Math.min(...gaps);
      const high = Math.max(...gaps);
      if (high - low > 60) {
        add('deact-uneven', 'warning', t('Після вимкнення циліндрів спалахи нерівні'), t('Коли циліндри {list} відпочивають, решта спалахує через {low}°…{high}°, і двигун трусить. Виробники вимикають кожен другий циліндр за порядком запалювання на колінвалі з рівними спалахами, тож решта спалахує рівно.', { list: set.join(', '), low: Math.round(low), high: Math.round(high) }), t('З колінвалом, що дає рівні спалахи, решта циліндрів теж спалахуватиме рівно.'));
        break;
      }
    }
    if (perf.cruise.reachable && perf.cruise.activeCylinders === d.cylinders) {
      add('deact-unused', 'note', t('За рівномірної їзди циліндри не вимикаються'), t('За рівномірної їзди половині циліндрів бракує сили або вимкнення нічого не заощаджує, тож блок керування лишає працювати всі. Вимкнення спрацює хіба що за ще меншого навантаження.'));
    }
  }

  if (!isRotary(d) && perf.effectiveCompression < 0.8 * d.compression) {
    add('atkinson', 'note', t('Цикл Аткінсона'), t('Впуск закривається так, що ступінь стиснення лише {eff} : 1, а ступінь розширення повний, {geo} : 1. Детонації менше, ККД вищий, але момент на літр нижчий.', { eff: perf.effectiveCompression.toFixed(1), geo: d.compression.toFixed(1) }));
  }
  return out;
}
