// The cards of the final drive and the shafts of a build on a drive that is not its donor's (stage V9c), in place of the
// donor's: they say what the 3D shows, which stands where the drivetrain designer puts it (car-designer/designed-drive.ts).

import { t } from '../../i18n/t.ts';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import type { CarSystem } from '../../vehicle/car-systems.ts';
import type { SystemCard } from './cards.ts';

/** The donor's cards with the build's drive in them; `name`: the drive in a phrase (driveline-words.ts). */
export function withDesignedDrive(cards: Record<CarSystem, SystemCard>, assembly: CarAssembly, name: string): Record<CarSystem, SystemCard> {
  const line = assembly.lineModel?.line;
  const note = t('Де стоять ці деталі, оцінено за розмірами авто: це привід із конструктора, а не заводський.');
  const finalDrive: SystemCard = {
    ...cards['final-drive'],
    kind: name,
    rows: [],
    text: !line
      ? t('Цей привід зібрано в конструкторі: тягне лише вісь біля коробки, а її головна передача з диференціалом стоїть у картері коробки.')
      : assembly.car.drive === 'awd'
        ? t('Цей привід зібрано в конструкторі. Одна головна передача з диференціалом стоїть у картері коробки, друга — на іншій осі, а обертання до неї передає кардан.')
        : t('Цей привід зібрано в конструкторі. Тягне вісь, далека від коробки: її головна передача з диференціалом стоїть окремо, а обертання до неї передає кардан.'),
    note,
  };
  if (!line) return { ...cards, 'final-drive': finalDrive };
  return {
    ...cards,
    'final-drive': finalDrive,
    halfshafts: {
      ...cards.halfshafts,
      name: t('Кардан і піввісі'),
      kind: null,
      rows: [],
      text: t('Кардан іде від коробки до дальньої осі, а до кожного ведучого колеса йде піввісь із шарнірами рівних кутових швидкостей.'),
      note,
    },
  };
}
