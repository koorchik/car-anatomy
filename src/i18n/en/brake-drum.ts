// English of the cards of a drum brake's parts (src/scene/brakes/drum-parts.ts).
// The key is the Ukrainian source text (see docs/i18n.md). Names other dictionaries have too carry the same English.

import type { Dictionary } from '../english.ts';

export const BRAKE_DRUM_EN: Dictionary = {
  'Справжній хід — менше ніж міліметр, тож тут його збільшено: ×{n}.': 'The real travel is less than a millimeter, so it is drawn larger here: ×{n}.',
  'Гальмівний барабан': 'Brake drum',
  'Чавунна чаша, що крутиться разом із колесом. Колодки притискаються до неї зсередини. Гріється теж зсередини, а холоне лише зовні, тому барабан віддає тепло гірше за диск. Від нагріву він ширшає й відходить від колодок, і хід педалі довшає. Тут його розрізано з боку колеса.': 'A cast-iron bowl that turns with the wheel. The shoes press on it from inside. It heats up from the inside too but cools only from the outside, so a drum sheds heat less readily than a rotor. Heat also makes it expand away from the shoes, and the pedal travel gets longer. Here it is cut open on the wheel side.',
  'Маточина диска з барабаном усередині': 'Rotor hat with a drum inside',
  'Маточина заднього гальмівного диска зсередини працює як маленький барабан. У ньому стоять окремі колодки ручника, а робочі гальма тиснуть на сам диск зовні. Тож ручник не залежить від рідини й тримає авто, навіть коли гідравліка відмовила.': 'The middle of the rear brake rotor works as a small drum on the inside. It holds separate parking brake shoes, while the service brakes press on the rotor itself from outside. So the parking brake does not depend on the fluid and holds the car even when the hydraulics have failed.',
  'Маточина': 'Hub',
  'Тримає барабан і колесо: на її шпильки надягають обидва, а гайки колеса стискають їх разом.': 'Carries the drum and the wheel: both slide onto its studs, and the lug nuts clamp them together.',
  'Опорний щит': 'Backing plate',
  'Нерухомий диск за колодками, прикручений до цапфи або балки моста. На ньому стоять циліндр і опора колодок, він сприймає весь гальмівний момент і закриває барабан від бруду.': 'A stationary plate behind the shoes, bolted to the stub axle or the axle housing. It carries the cylinder and the shoe anchor, takes all of the braking torque and keeps dirt out of the drum.',
  'Гальмівна колодка': 'Brake shoe',
  'Сталева дуга з накладкою, яка відходить назовні й треться об барабан.': 'A steel arc with a lining that moves outward and rubs on the drum.',
  'Фрикційна накладка': 'Friction lining',
  'Матеріал, який треться об барабан і стирається. Тиск на неї нерівномірний: біля опори колодка майже не рухається й тисне слабко, а далі від неї — сильніше. Довжина стрілок показує цей тиск уздовж дуги.': 'The material that rubs on the drum and wears away. The pressure on it is uneven: near its anchor the shoe hardly moves and presses lightly, further away it presses harder. The length of the arrows shows this pressure along the arc.',
  'Колісний циліндр': 'Wheel cylinder',
  'Тиск рідини виштовхує поршні, а вони розсувають колодки. Поршень невеликий, бо барабан допомагає собі сам: тертя дотискає колодку, і сили від педалі йому треба менше, ніж дисковому гальму.': 'Fluid pressure pushes the pistons out, and they spread the shoes. The piston is small because a drum helps itself: friction pulls the shoe further on, so it needs less force from the pedal than a disc brake.',
  'Розтискач ручника': 'Parking brake expander',
  'Важілець, який трос тягне за один кінець: він розпирає кінці обох колодок. Рідини тут немає, лише трос від важеля в салоні або від електромотора.': 'A small lever that the cable pulls by one end: it forces the ends of both shoes apart. There is no fluid here, only a cable from the lever in the cabin or from an electric motor.',
  'Опора колодок': 'Shoe anchor',
  'Об неї впираються колодки, коли барабан тягне їх за собою. Уся сила тертя йде з накладок сюди, а звідси через щит у підвіску.': 'The shoes brace against it when the drum drags them along. All of the friction force passes from the linings into it, and from there through the backing plate into the suspension.',
  'Регулятор зазору': 'Clearance adjuster',
  'Накладки стираються, і шлях колодок до барабана ставав би дедалі довшим. Регулятор тримає їх близько: розпірку подовжують зірочкою або повертають ексцентрик. Багато барабанних гальм роблять це самі.': 'The linings wear, and the shoes would have to travel further and further to the drum. The adjuster keeps them close: either a strut is lengthened by its star wheel or an eccentric cam is turned. Many drum brakes adjust themselves.',
  'Стяжна пружина': 'Return spring',
  'Відводить колодки від барабана, щойно відпустили педаль, і повертає поршні в циліндр. Без неї набіжна колодка так і волоклася б по барабану.': 'Pulls the shoes off the drum as soon as the pedal is released, and pushes the pistons back into the cylinder. Without it the leading shoe would keep dragging on the drum.',
  'Притискач колодки': 'Shoe hold-down',
  'Штифт із чашкою й пружинкою. Він притискає колодку до щита, щоб вона не хиталася вбік, але дозволяє їй відходити назовні.': 'A pin with a cup and a small spring. It holds the shoe against the backing plate so that it does not wobble sideways, but lets it move outward.',
  'Важіль ручника': 'Parking brake lever',
  'Сидить на одній колодці. Коли трос тягне його низ, він через розпірку відсуває другу колодку, а сам відштовхує свою. Тож ручник бере ті самі колодки, що й педаль, але без рідини.': 'It sits on one of the shoes. When the cable pulls its lower end, it pushes the other shoe away through the strut and its own shoe back the other way. So the parking brake uses the same shoes as the pedal, but no fluid.',
  'Трос ручника': 'Parking brake cable',
  'Сталевий трос в оболонці від важеля в салоні або від мотора. Він тягне лише в один бік, а назад усе повертають пружини.': 'A steel cable in a casing from the lever in the cabin or from a motor. It only pulls one way; the springs bring everything back.',
  'Обидві колодки стоять на опорі знизу, а циліндр розсуває їх угорі. Набіжну колодку барабан тягне за собою й притискає ще сильніше, а збіжну відштовхує. Коли авто їде назад, вони міняються ролями, тому таке гальмо тримає однаково в обидва боки.': 'Both shoes pivot on an anchor at the bottom, and the cylinder spreads them at the top. The drum drags the leading shoe along and presses it on even harder, and pushes the trailing one off. In reverse they swap roles, so this brake holds equally well both ways.',
  'Кожна колодка має свій циліндр, а спирається на циліндр сусідньої. Коли авто їде вперед, барабан дотискає обидві, тож гальмо сильне. Коли авто їде назад, він обидві відштовхує, і гальмо тримає майже втричі слабше, тому дуплекс ставили спереду.': 'Each shoe has its own cylinder and rests against the cylinder of the other. Going forward, the drum pulls both of them on, so the brake is strong. In reverse it pushes both off, and the brake is almost three times weaker, which is why duplex brakes were fitted at the front.',
  'Колодки не мають своєї опори: унизу їх з’єднує розпірка. Барабан тягне першу, вона через розпірку притискає другу, а друга впирається в палець угорі. Гальмо підсилює себе двічі й працює в обидва боки, але дуже залежить від тертя накладок.': 'The shoes have no anchor of their own: a link joins them at the bottom. The drum drags the first one, which presses the second through the link, and the second braces against the pin at the top. The brake boosts itself twice and works both ways, but it depends heavily on the friction of the linings.',
};
