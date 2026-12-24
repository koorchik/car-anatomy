// English for what the scenes of the whole car and of a solid axle share: the cards of the solid axle’s parts, the links to the brakes, the note on the inertias, each scene with it.
export const SUSPENSION_CARS_EN: Record<string, string> = {
  'Гальма: звідки береться ця частка й котра вісь блокується першою': 'Brakes: where this share comes from and which axle locks first',
  'Гальма: коли під лівими й правими колесами різне покриття': 'Brakes: when the left and right wheels are on different surfaces',
  'Картер моста': 'Axle housing',
  'Сталева труба від колеса до колеса з диференціалом посередині. Обидва колеса сидять на ній жорстко, тож горб під одним нахиляє й друге, а вся вага картера з диференціалом і головною передачею ходить разом із колесами як непідресорена маса. Піввісі обертаються всередині картера.':
    'A steel tube from wheel to wheel with the differential in the middle. Both wheels sit on it rigidly, so a bump under one tilts the other too, and the whole weight of the housing with the differential and the final drive moves with the wheels as unsprung mass. The halfshafts turn inside the housing.',
  'Труба де Діона': 'De Dion tube',
  'Легка труба, що жорстко тримає обидві маточини, як картер моста, але без диференціала: його закріплено на кузові. Тому колеса лишаються паралельними, а непідресорена маса менша. Тут труба обходить диференціал ззаду.':
    'A light tube that holds both hubs rigidly, like an axle housing, but without the differential: that is mounted on the body. So the wheels stay parallel and the unsprung mass is smaller. Here the tube passes behind the differential.',
  'Нижня поздовжня тяга': 'Lower trailing link',
  'Тримає міст уздовж авто й передає на кузов силу тяги й гальмування. Хитається на сайлентблоках з обох кінців.':
    'Holds the axle fore and aft and passes the drive and braking forces to the body. It pivots on bushings at both ends.',
  'Верхня поздовжня тяга': 'Upper trailing link',
  'Разом із нижньою тягою не дає мосту провертатися від моменту на колесах. Від того, де на вигляді збоку перетинаються лінії верхніх і нижніх тяг, залежить, наскільки задок присідає під час розгону.':
    'Together with the lower link it keeps the axle from rotating under the torque at the wheels. Where the lines of the upper and lower links meet in side view sets how much the rear squats under acceleration.',
  'Поперечна тяга від кузова з одного боку до моста з другого. Тримає міст упоперек, але ходить по дузі, тож на ході зсуває міст убік. Центр крену лежить на її висоті.':
    'A lateral rod from the body on one side to the axle on the other. It locates the axle sideways, but swings in an arc, so over its travel it shifts the axle sideways. The roll center lies at its height.',
  'Коромисло на мосту й дві тяги до кузова в протилежні боки. Коли міст іде вгору чи вниз, коромисло повертається, і середина моста лишається майже на одній вертикалі, без бічного зсуву, який дає тяга Панара. Центр крену лежить на осі коромисла.':
    'A rocker on the axle and two links to the body running in opposite directions. When the axle moves up or down, the rocker turns, and the middle of the axle stays almost on one vertical line, without the sideways shift of a Panhard rod. The roll center lies at the rocker’s pivot.',
  'Ресора': 'Leaf spring',
  'Пакет зігнутих сталевих листів. Тримає вагу, працює пружиною й сама тримає міст уздовж і впоперек, тож тяг не треба. Видно, як вона прогинається на ході, а міст на ній трохи повертається.':
    'A pack of curved steel leaves. It carries the weight, works as the spring and locates the axle both fore and aft and sideways by itself, so no links are needed. You can see it flex over the travel, and the axle turn slightly on it.',
  'Сережка ресори': 'Leaf spring shackle',
  'Коротка ланка між заднім вушком ресори й кузовом. Ресора на ході змінює довжину між вушками, і сережка хитається, щоб їй не заважати.':
    'A short link between the rear eye of the leaf spring and the body. The spring changes its length between the eyes over its travel, and the shackle swings so as not to resist it.',
  'Гумова втулка у вушку тяги. Коли тяг більше, ніж треба, міст не може рухатися, не стиснувши їх, і тоді закушування беруть на себе сайлентблоки. На моделі вони тим червоніші, чим сильніше розтягнуто чи стиснуто тягу.':
    'A rubber bushing in the eye of a link. When there are more links than needed, the axle cannot move without stretching or compressing them, and then the bushings take up the bind. The site colors them red according to how far the link is stretched or compressed.',
  'Стоїть на мосту й упирається в кузов. Міст тримають тяги, тож пружина лише несе вагу й приймає удари.':
    'Sits on the axle and bears against the body. The links locate the axle, so the spring only carries the weight and takes the bumps.',
  'Нижнім вушком кріпиться до моста, верхнім до кузова. Гасить коливання кузова й підскакування важкого моста.':
    'Its lower eye is mounted on the axle and its upper eye on the body. It damps the oscillation of the body and the hop of the heavy axle.',
  'Обертається на підшипнику в кінці моста. До її фланця кріпляться гальмівний диск і колесо.':
    'Turns on a bearing at the end of the axle. The brake rotor and the wheel bolt to its flange.',
  'Закріплений на кінці моста й охоплює диск. Тиск гальмівної рідини притискає колодки до диска.':
    'Mounted on the end of the axle and straddling the rotor. Brake fluid pressure presses the pads against the rotor.',
  'Гальмо біля диференціала': 'Inboard brake',
  'Диск сидить на виході диференціала, а скоба — на його корпусі, тобто на кузові, а не в колесі. Їхня вага не ходить із колесами, тож непідресорена маса ще менша. Гальмівний момент іде до колеса через піввісь, а реакцію бере кузов, а не труба.':
    'The rotor sits on the differential’s output and the caliper on its case, that is, on the body rather than in the wheel. Their weight does not move with the wheels, so the unsprung mass is smaller still. The braking torque reaches the wheel through the halfshaft, and the body takes the reaction, not the tube.',
  'Диференціал на кузові': 'Body-mounted differential',
  'Головна передача й диференціал закріплені на кузові, а не на мосту, тож їхня вага не ходить із колесами. Момент до коліс передають піввісі з шарнірами на обох кінцях.':
    'The final drive and the differential are mounted on the body, not on the axle, so their weight does not move with the wheels. Halfshafts with joints at both ends carry the torque to the wheels.',
  'Іде від диференціала на кузові до маточини на трубі. Відстань між маточинами стала, а виходи диференціала нерухомі, тож на ході піввісь мусить трохи змінювати довжину: цю зміну бере на себе внутрішній шарнір.':
    'Runs from the differential on the body to the hub on the tube. The distance between the hubs is fixed and the differential’s outputs do not move, so over the travel the halfshaft has to change its length a little: the inner joint takes this up.',
  'Підлога над мостом і кронштейни, до яких кріпляться тяги, пружини й амортизатори.':
    'The floor above the axle and the brackets that the links, springs and shock absorbers mount to.',
  'Маса, центр мас і моменти інерції цього авто виміряла NHTSA.': 'NHTSA measured this car’s mass, center of mass and moments of inertia.',
  'Моменти інерції від виробника.': 'Moments of inertia from the maker.',
  'Моменти інерції оцінено з маси, бази й колії за середніми відношеннями шістнадцяти авто, які виміряла NHTSA.': 'Moments of inertia estimated from the mass, wheelbase and track with the mean ratios of sixteen cars NHTSA measured.',
};
