// The page of the drum, on the LuAZ-969M (docs/research/brakes.md §1 and §3). How its brakes are laid out is Ukrainian
// Wikipedia's, a secondary source, as is the Tavria; no size of either car's drums was found, so none is said to be
// published. How many times the leading shoe outdoes the trailing one is the core's own, for the rear drum of the record.
// English: src/i18n/en/brakes-drum.ts.

import { COLD_MU, drumShoeCStar, shoeTerms } from '../../brakes/friction.ts';
import type { DrumBrake } from '../../brakes/spec.ts';
import { t } from '../../i18n/t.ts';
import { ownForceShare } from '../brake-cars.ts';
import { brakesOf } from '../brake-records.ts';
import type { BrakeArticle } from '../brakes.ts';
import { figure } from './figures.ts';

const CAR = 'luaz-969m';

/** The torque of the leading shoe of the rear drum over the trailing one's, cold. */
export function leadingOverTrailing(): number {
  const rear = brakesOf(CAR)!.spec.rear as DrumBrake;
  const terms = shoeTerms(rear);
  const mu = COLD_MU[rear.lining];
  return drumShoeCStar(terms, mu, true, 0) / drumShoeCStar(terms, mu, true, 1);
}

export const DRUM_ARTICLE: BrakeArticle = {
  lead: () => t('Барабан крутиться разом із колесом, а дві колодки стоять усередині й розходяться до його стінки. Тертя саме допомагає притискати їх, тому на педаль можна тиснути слабше.'),
  how: () =>
    t('Кожна колодка одним кінцем тримається за опору, а другий кінець відсуває від центра колісний циліндр. Далі все залежить від того, куди крутиться барабан. Одну колодку він тягне від циліндра до опори, і тертя ще дужче притискає її до стінки: це набіжна колодка. Другу він тягне від опори до циліндра й тим відштовхує від себе: це збіжна. У моделі набіжна гальмує у {n} раза сильніше. Коли авто їде назад, колодки міняються ролями. Якщо кожній дати свій циліндр і поставити опори навхрест, набіжними вперед стануть обидві, але назад таке гальмо слабке.', { n: figure(leadingOverTrailing(), 1) }),
  pros: [
    () => t('сам себе підсилює, тож обходиться меншою силою на педалі'),
    () => t('закритий від бруду й води'),
    () => t('стоянкове гальмо просте: трос розводить ті самі колодки'),
  ],
  cons: [
    () => t('погано віддає тепло: гріється зсередини, а холоне лише зовні'),
    () => t('коли накладки перегріваються, слабшає більше, ніж диск, бо втрачає ще й власне підсилення'),
    () => t('гарячий барабан ширшає, і педаль провалюється глибше'),
  ],
  why: () => t('Луцький ЛуАЗ-969М має барабани на всіх чотирьох колесах, коротку базу й високий центр мас. На ньому найкраще видно, як під час гальмування вага йде із задньої осі.'),
  car: () =>
    t('Гідравлічний привід поділено на передній і задній контури, і гідровакуумний підсилювач стоїть лише в передньому. Якщо один контур відмовить, другий гальмує далі як запасне гальмо. Різниця між ними велика: за нашою оцінкою, передній дає {n} % усієї сили. Зазор між колодками й барабаном підводиться сам, а стоянкове гальмо механічне й діє на задні колеса.', { n: figure(100 * ownForceShare(CAR)) }),
  more: [
    {
      title: () => t('Диски спереду, барабани ззаду'),
      text: () =>
        t('Барабани на всіх колесах у легкових авто давно рідкість. Звичніша пара — диски спереду, де роботи більше, і барабани ззаду. Так зроблено в ЗАЗ-1102 «Таврія»: спереду диски з плаваючими скобами, ззаду барабани, а два контури розділено по діагоналі, тож кожен гальмує одне переднє колесо й одне заднє.'),
    },
  ],
  verify: () => t('Розмірів барабанів ЛуАЗ ми не знайшли, як і того, чи обидві передні колодки в нього набіжні. Тут стоять типові барабани для 13-дюймових коліс, і це оцінка. Опис гальм узято з української Вікіпедії, а це не першоджерело.'),
  others: [
    () => t('ЗАЗ-1102 «Таврія»: барабани лише ззаду'),
    () => t('BMW M3 E30 і Porsche 718 Cayman GT4: маленький барабан стоянкового гальма всередині заднього диска'),
  ],
  seeAlso: [
    { href: '#/suspensions/twist-beam/zaz-1102', label: () => t('Задня підвіска «Таврії»') },
    { href: '#/engines/i4/zaz-1102-memz-245', label: () => t('Двигун «Таврії»') },
  ],
  sources: [],
  secondary: ['https://uk.wikipedia.org/wiki/%D0%97%D0%90%D0%97-1102'],
};
