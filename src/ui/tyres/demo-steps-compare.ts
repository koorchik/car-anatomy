// What the demonstrations of the comparison say and do, step by step (demo-list.ts). A step is a state of the page's own
// panel, and every figure of its words is read from the comparison of that state, the same the lanes are drawn from;
// tests/tyres-demos.test.ts holds the words to it. The first step of each asks, and shows nothing that answers.

import { t } from '../../i18n/t.ts';
import { Celsius, KmPerH, kmhToMps, mpsToKmh, type FrictionCoefficient } from '../../shared/units.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { compare, type Comparison, type Lane } from './compare.ts';
import type { TyreDemoStep } from './demo-player.ts';
import type { TyreDemoId } from './demo-list.ts';
import { curveOf, isMeasured } from './friction-chart.ts';
import { WET_CHANGE } from './says.ts';
import { allowed, DEFAULT_STATE, type CompareState } from './state.ts';
import { degrees, num, speedText, surfaceName } from './words.ts';

export type CompareStep = TyreDemoStep<CompareState>;

const settle = (change: Partial<CompareState>): Comparison => compare(allowed({ ...DEFAULT_STATE, ...change }));
export const laneOf = ({ lanes }: Comparison, type: TyreId): Lane => lanes.find((lane) => lane.type === type)!;
const hundredths = (mu: FrictionCoefficient): string => num(mu, 2);
/** A friction outside what the shown tests cover is told as an estimate, as the page's own words tell it. */
const estimate = ({ state, road }: Comparison, types: readonly TyreId[]): string => (types.every((type) => isMeasured(curveOf(type, state.surface), road)) ? '' : t(' (оцінка)'));
const titleOf = (surface: RoadSurfaceId, at: Celsius): string => t('{road}, {at}', { road: surfaceName(surface), at: degrees(at) });

/** The two the story is told by, in the lanes the page opens with. */
const SUMMER: TyreId = 'touring';
const WINTER: TyreId = 'winter';

function sevenDegrees(): CompareStep[] {
  const at = (surface: RoadSurfaceId, temperature: number, words: (figures: Record<'summer' | 'winter' | 'estimate' | 'speed', string>) => string): CompareStep => {
    const c = settle({ surface, temperature: Celsius(temperature) });
    return {
      title: titleOf(surface, Celsius(temperature)),
      text: words({ summer: hundredths(laneOf(c, SUMMER).friction), winter: hundredths(laneOf(c, WINTER).friction), estimate: estimate(c, [SUMMER, WINTER]), speed: speedText(c.speed) }),
      act: c.state,
    };
  };
  const change = { cross: degrees(WET_CHANGE.model), low: num(WET_CHANGE.tested[0]), high: degrees(WET_CHANGE.tested[1]) };
  return [
    at('wet', 20, (f) => t('Звичайні літні тримають поворот, а зимові з’їхали з дороги: тертя {summer} проти {winter}{estimate}. Що буде, коли дорога охолоне до 7 °C?', f)),
    at('wet', 7, (f) => t('Попереду вже зимові: {winter} проти {summer}{estimate}. У тесті шини міняються місцями десь між {low} і {high}, а в моделі — біля {cross}, тож сім градусів — не точна межа.', { ...f, ...change })),
    at('wet', 0, (f) => t('Тепер з’їхали літні, а зимові тримаються: {summer} проти {winter}{estimate}. А якщо дорога висохне, зимові лишаться попереду?', f)),
    at('dry', 0, (f) => t('Ні: на сухому навіть за нуля літні тримають краще, {summer} проти {winter}{estimate}. На швидкості {speed} зимові з’їжджають з дороги, а літні ні.', f)),
    at('dry', 20, (f) => t('У теплі порядок той самий: {summer} проти {winter}{estimate}. Отже, місцями шини міняє не сам холод, а холод разом із водою.', f)),
  ];
}

const FIVE_ON_SNOW: readonly TyreId[] = ['touring', 'allseason', 'winter', 'nordic', 'studded'];
/** The snow and the ice of the tests. */
const FROST = Celsius(-3);

function summerOnSnow(): CompareStep[] {
  const on = (surface: RoadSurfaceId, temperature: Celsius, speed: KmPerH | null = null): Comparison => settle({ surface, temperature, speed, types: FIVE_ON_SNOW });
  const wet = on('wet', Celsius(10), KmPerH(60));
  const snow = on('snow', FROST);
  const limit = (type: TyreId): KmPerH => KmPerH(Math.floor(mpsToKmh(laneOf(snow, type).limitSpeed)));
  const slow = on('snow', FROST, limit('touring'));
  const others = KmPerH(Math.min(...FIVE_ON_SNOW.filter((type) => type !== 'touring').map(limit)));
  const ice = on('ice', FROST);
  const thaw = on('ice', Celsius(0));
  const mu = (c: Comparison): Record<'summer' | 'winter' | 'nordic' | 'studded' | 'speed', string> => ({
    summer: hundredths(laneOf(c, 'touring').friction), winter: hundredths(laneOf(c, 'winter').friction), nordic: hundredths(laneOf(c, 'nordic').friction), studded: hundredths(laneOf(c, 'studded').friction),
    speed: speedText(c.speed),
  });
  const step = (c: Comparison, text: string, title = titleOf(c.state.surface, c.state.temperature)): CompareStep => ({ title, text, act: c.state });
  return [
    step(wet, t('На мокрій дорозі на швидкості {speed} тримаються всі п’ять авто, і на літніх шинах теж. Уночі випав сніг: хто лишиться на дорозі?', mu(wet))),
    step(snow, t('На {speed} з’їхали лише літні: їхнє тертя {summer}, а в зимових {winter}. На снігу тримає не так гума, як канавки й ламелі протектора.', mu(snow))),
    step(slow, t('На літніх авто втримається, якщо скинути до {speed}, а на решті шин пройде тут і на {others}. А якщо сніг укатають до льоду, зимові врятують?', { ...mu(slow), others: speedText(kmhToMps(others)) }), t('На літніх треба їхати повільніше')),
    step(ice, t('Ні: на льоду зимові з’їжджають уже на {speed}, їхнє тертя лише {winter}{estimate}. Тримаються фрикційні, {nordic}, і шиповані, {studded}.', { ...mu(ice), estimate: estimate(ice, ['winter', 'nordic', 'studded']) })),
    step(thaw, t('Біля нуля лід найслизькіший, бо вкритий тонкою плівкою води, і тримаються самі шиповані: {studded} проти {nordic} у фрикційних{estimate}. Шип дістає до льоду крізь цю воду.', { ...mu(thaw), estimate: estimate(thaw, ['studded', 'nordic']) })),
  ];
}

export const steps = (id: TyreDemoId): readonly CompareStep[] => (id === 'seven-degrees' ? sevenDegrees() : id === 'summer-on-snow' ? summerOnSnow() : []);
