// The page of the fixed caliper, on the Porsche 718 Cayman GT4 (docs/research/brakes.md §2 and §5). The car stands on its
// ceramic discs, an option; the iron ones it came with are the record's `options`. Porsche's press kit of the GT4 RS says
// why its iron discs are dimpled, what its ducts are for and what the ceramic ones are good at, and speaks of the sister
// model alone. That the first stop is the same on both is the model's (docs/brake-model.md): the tyres hold less than either
// brake can give. Its English is src/i18n/en/brakes-fixed.ts.

import type { DiscBrake } from '../../brakes/spec.ts';
import { t } from '../../i18n/t.ts';
import { ownForceShare } from '../brake-cars.ts';
import { brakesOf } from '../brake-records.ts';
import { brakePage, type BrakeArticle } from '../brakes.ts';
import { figure, millimetres } from './figures.ts';

const RECORD = brakesOf('porsche-718-cayman-gt4')!;
const [CERAMIC, IRON] = [RECORD.spec, RECORD.options.find((o) => o.id === 'iron')!.spec].map((s) => ({ front: s.front as DiscBrake, rear: s.rear as DiscBrake })) as [Record<'front' | 'rear', DiscBrake>, Record<'front' | 'rear', DiscBrake>];

export const FIXED_ARTICLE: BrakeArticle = {
  lead: () => t('Скоба прикручена до кулака намертво, а поршні стоять з обох боків диска. Коли водій тисне педаль, вони одночасно притискають обидві колодки.'),
  how: () =>
    t('Рідина з головного циліндра доходить до всіх поршнів скоби під однаковим тиском. Момент гальма дорівнює 2·μ·p·A·r: тертя колодки, тиск, площа поршнів з одного боку й радіус, на якому вони тиснуть. Тож, підбираючи поршні й диски спереду й ззаду, конструктор раз і назавжди ділить гальмівну силу між осями. Правильно поділити її для кожного гальмування не можна: що сильніше гальмує авто, то більше ваги йде на передні колеса, і то більшу частку сили вони можуть узяти.'),
  pros: [
    () => t('жорстка: поршні з обох боків тиснуть рівно, а скобі нікуди перекошуватися'),
    () => t('кілька поршнів рівномірно тиснуть на довгу колодку'),
    () => t('немає напрямних пальців, які закисають'),
  ],
  cons: [
    () => t('зовнішні поршні займають місце під спицями колеса'),
    () => t('рідина біля диска тече довшими каналами й гріється з обох боків'),
    () => t('дорожча й складніша за плаваючу'),
  ],
  why: () => t('На цьому авто видно і саму нерухому скобу, і те, як важко поділити силу між осями: свої гальма воно отримало від 911 GT3, а в того двигун іще далі позаду.'),
  car: () => t('Спереду стоять моноблочні скоби на шість поршнів, ззаду — на чотири. Диски перфоровані й складені: робоче кільце сидить на алюмінієвій маточині й вільно розширюється від тепла. На моделі стоїть карбон-кераміка (PCCB). Porsche ставила її за доплату, а стандартні диски GT4 чавунні.'),
  more: [
    {
      title: () => t('Чавун чи кераміка: перше гальмування однакове'),
      text: () =>
        t('Керамічні диски більші: {cf} проти {if} мм спереду й {cr} проти {ir} мм ззаду. Але з холодними гальмами гальмівний шлях той самий, бо обидва комплекти здатні заблокувати колеса, і межу задають шини. Різниця в іншому. Керамічний диск, за словами Porsche, важить приблизно вдвічі менше й найменше втрачає гальмівну силу під тривалим навантаженням. Тепла за одне гальмування він отримує стільки ж, а маси в ньому менше, тож і гріється він сильніше: це за нашим розрахунком.', {
          cf: millimetres(CERAMIC.front.outerM), if: millimetres(IRON.front.outerM), cr: millimetres(CERAMIC.rear.outerM), ir: millimetres(IRON.rear.outerM),
        }),
    },
    {
      title: () => t('Лунки й повітроводи GT4 RS'),
      text: () =>
        t('Це вже споріднена модель, 718 Cayman GT4 RS. Спереду в неї чавунні диски 408 мм, і на них не наскрізні отвори, а лунки. Porsche пояснює, що вони так само чистять колодки, а диск із ними витримує вищу температуру. Два повітроводи NACA в капоті спрямовують повітря до передніх гальм, щоб ті витримували тривале навантаження на треку.'),
    },
  ],
  verify: () => t('Porsche не публікує ні розподілу сили між осями, ні діаметрів поршнів. Поршні взято у двох виробників запчастин, а де саме тиснуть колодки, не каже ніхто, тож розподіл тут — наш розрахунок. Якби рахувати лише за поршнями й нашими радіусами, спереду було б тільки {own} % сили, а не {shown} %: задні гальма ще сильніші, ніж на графіку. Журнал auto motor und sport виміряв гальмівний шлях на кераміці, а Auto Zeitung не пише, на яких дисках було авто в тесті.', { own: figure(100 * ownForceShare(RECORD.car)), shown: figure(100 * brakePage('fixed')!.balance!.frontForceShare) }),
  others: [
    () => t('Porsche 911 GT3 991.2: від нього GT4 отримав свої гальма'),
    () => t('Porsche 718 Cayman GT4 RS: шість поршнів спереду й чотири ззаду, як у GT4, але чавунні диски спереду більші'),
  ],
  seeAlso: [],
};
