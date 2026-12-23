// The words of the page of the stopping distance that stand in more than one place: a lane's name with what it has of its
// own, the prepared comparisons, the marks of the reaction.

import { carBodyById } from '../../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../../data/vehicle-names.ts';
import { t } from '../../../i18n/t.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { num, surfaceName } from '../words.ts';
import { hasAbs, type Lane, type PresetId, type ReactionMark } from './comparison.ts';

export const carName = (id: string): string => carBodyById(id)!.name;
export const tyreName = (id: TyreId): string => TYRE_NAMES[id];

/** Tenths, or hundredths where the time has them: 0.7, but 1.25. */
export const secondsText = (s: number): string => t('{s} с', { s: num(s, Math.abs(10 * s - Math.round(10 * s)) < 1e-6 ? 1 : 2) });

export const optionName = (id: string): string => (id === 'iron' ? t('Чавунні диски') : id);

export const presetTitle = (id: PresetId | null): string =>
  id === null
    ? t('Ваше порівняння')
    : {
        cars: () => t('Чотири авто'),
        tyres: () => t('Те саме авто на різних шинах'),
        abs: () => t('З ABS і без нього'),
        heat: () => t('Холодні й гарячі гальма'),
        roads: () => t('Те саме авто на різних дорогах'),
      }[id]();

export const reactionMarkName = (id: ReactionMark): string =>
  ({
    expected: () => t('чекає на гальмування'),
    unexpected: () => t('не чекає'),
    sudden: () => t('щось вискочило'),
    design: () => t('запас для доріг'),
  })[id]();

type Tag = 'tyre' | 'surface' | 'abs' | 'hot' | 'option';

function tagsOf(lane: Lane, tags: readonly Tag[]): string[] {
  const words: Record<Tag, () => string | null> = {
    tyre: () => tyreName(lane.tyre),
    surface: () => surfaceName(lane.surface),
    abs: () => (lane.abs ? 'ABS' : hasAbs(lane.car) ? t('ABS вимкнено') : t('без ABS')),
    hot: () => (lane.hot ? t('після 10 зупинок') : t('холодні')),
    option: () => (lane.option === null ? null : optionName(lane.option)),
  };
  return tags.map((tag) => words[tag]()).filter((w): w is string => w !== null);
}

const ALL_TAGS: readonly Tag[] = ['tyre', 'surface', 'abs', 'hot', 'option'];

/** What the lanes differ in besides the car, or their tyres when they do not. */
const differing = (lanes: readonly Lane[]): readonly Tag[] => {
  const keys = { tyre: 'tyre', surface: 'surface', abs: 'abs', hot: 'hot', option: 'option' } as const;
  const found = ALL_TAGS.filter((tag) => new Set(lanes.map((l) => l[keys[tag]])).size > 1);
  return found.length ? found : ['tyre'];
};

/** Everything a lane runs with, in a line. */
export const laneNote = (lane: Lane): string => tagsOf(lane, lane.hot ? ALL_TAGS : ['tyre', 'surface', 'abs', 'option']).join(' · ');

/** Only what sets it apart from the other lanes, for a narrow place. */
export const laneMark = (lanes: readonly Lane[], i: number): string => tagsOf(lanes[i]!, differing(lanes)).join(', ');

/** A lane in a few words: its car, and first what sets it apart where the car has another lane as well. */
export function laneTag(lanes: readonly Lane[], i: number): string {
  const { car } = lanes[i]!;
  const same = lanes.filter((l) => l.car === car);
  if (same.length === 1) return carName(car);
  const mark = laneMark(same, same.indexOf(lanes[i]!));
  return same.length === lanes.length ? mark : `${mark} · ${carName(car)}`;
}
