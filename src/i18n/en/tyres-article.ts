// English of the article «About the tyres» (src/ui/tyres/article.ts), a chunk of its own that comes after the page.
export const TYRES_ARTICLE_EN: Record<string, string> = {
  'Те саме авто на п’яти різних шинах заходить у поворот радіусом {r} м з однаковою швидкістю. Кому вистачає зчеплення, той іде своєю доріжкою. Кому не вистачає, того виносить: авто їде найкрутішою дугою, яку дозволяють шини.':
    'The same car on five different sets of tires enters a bend of {r} m radius at the same speed. Whoever has the grip keeps to its lane. Whoever lacks it runs wide: the car follows the tightest arc its tires allow.',
  'Чому холод міняє переможця': 'Why the cold changes the winner',
  'Гума літніх шин на холоді твердне, і мокру дорогу вона тоді тримає гірше. Суміш зимових лишається м’якою, а ламелі зганяють воду, тому на холодному мокрому вони попереду. На теплому мокрому все навпаки. Де саме вони міняються місцями, залежить від марки: у прочитаному тесті десь між {low} і {high} °C, а {cross} °C на цій сторінці — оцінка моделі.':
    'The rubber of summer tires hardens in the cold and then holds a wet road worse. The compound of winter tires stays soft and their sipes wipe the water away, so on a cold wet road they lead. On a warm wet road it is the other way round. Where exactly they change places depends on the brand: in the test that was read, somewhere between {low} and {high} °C, and the {cross} °C of this page is an estimate of the model.',
  'На сухому зимові не виграють ніколи, навіть у мороз: м’які високі блоки з ламелями гнуться, і на дорозі працює менше гуми. Тож зимові потрібні не через саму температуру, а через холодну воду, сніг і лід.':
    'In the dry winter tires never win, not even in frost: their soft, tall, siped blocks bend, and less rubber works on the road. So winter tires are needed not for the temperature itself but for cold water, snow and ice.',
  'Як це пораховано': 'How it is computed',
  'Межа авто тут та сама, що й на колі сайту: з перенесенням ваги на зовнішні колеса. Тертя кожного типу взято з кривих на графіку: параболи навколо найкращої температури.':
    'The car’s limit here is the same as on the site’s lap, with the weight moving to the outer wheels. The friction of each type comes from the curves on the chart: parabolas about the best temperature.',
  'На сухому гуму рахуємо на 20 °C теплішою за дорогу (оцінка), а на мокрому, снігу й льоду вона має температуру дороги. Далеко від найкращої температури тертя падає не більше ніж на {n} % (теж оцінка).':
    'In the dry the rubber is taken as 20 °C warmer than the road (an estimate); on a wet road, snow and ice it has the road’s temperature. Far from the best temperature friction falls by no more than {n}% (an estimate too).',
  'Межа не йде точно за тертям: що слизькіша дорога, то менше ваги переходить на зовнішні колеса і то рівніше працюють шини. Тому напівсліки на мокрому можуть мати менше тертя, ніж всесезонні, а межу не нижчу. Модель це завищує, найбільше для напівсліків: у тертя з тестів перенесення ваги вже входить.':
    'The limit does not follow friction exactly: the more slippery the road, the less weight moves to the outer wheels and the more evenly the tires work. So semi-slicks in the wet can have less friction than all-season tires and a limit no lower. The model overstates this, most of all for semi-slicks: the friction of the tests already includes the weight transfer.',
  'Чому авто майже не міняє відповіді': 'Why the car hardly changes the answer',
  'Важче авто міцніше притискає шини, але рівно на стільки ж більше просить у них у повороті. Тому гранична швидкість майже однакова в усіх, а міняються сили під колесами: їх видно в лівій панелі.':
    'A heavier car presses its tires down harder but asks exactly as much more of them in the bend. So the limit of speed is almost the same for all, and it is the forces under the wheels that change: the left panel shows them.',
  'Що виміряно': 'What is measured',
  'Суцільна ділянка кривої лежить між температурами справжніх тестів, пунктир — оцінка. Прозора смуга показує, як розходяться шини одного типу різних марок. Кружок або стовпчик — тест: торкнися його, щоб відкрити джерело.':
    'The solid part of a curve lies between the temperatures of real tests, the dashed part is an estimate. The translucent band shows how far tires of one type but different brands lie apart. A circle or a bar is a test: tap it to open the source.',
  'Кривої сухого тертя від температури для дорожніх шин ми не знайшли: прочитані тести міряли лише теплий асфальт, а мороз — наша оцінка. І тести гальмують, а не повертають: бічне тертя вважаємо таким самим (теж оцінка).':
    'We found no curve of dry friction against temperature for road tires: the tests we read measured warm asphalt only, and frost is our estimate. The tests also brake rather than turn: friction sideways is taken to be the same (an estimate too).',
  'Чого тут немає': 'What is left out',
  'Заносу, рук водія й електроніки: це усталений поворот, а не динаміка. Поза дорогою авто просто зупиняємо, далі модель не рахує.':
    'Skids, the driver’s hands and the electronics: this is a steady turn, not dynamics. Off the road a car is simply stopped; the model goes no further.',
  'Марок: тут типи шин, а добра шина слабшого типу може обійти погану кращого.': 'Brands: these are types of tires, and a good tire of a weaker type can beat a poor one of a better type.',
  'Що дає ширина, а чого не дає': 'What width gives and what it does not',
  'Ширша шина не ставить на дорогу більше гуми. Площу плями задають вага авто й тиск у шині, тож від ширини вона лише міняє форму: стає ширшою й коротшою.':
    'A wider tire puts no more rubber on the road. The weight of the car and the pressure in the tire set the area of the patch, so the width only changes its shape: wider and shorter.',
  'Виграш на сухому є, але малий: у коротшій плямі гума менше ковзає й гріється, тож тримає трохи більше. У цьому повороті зайві 20 мм ширини дають близько 1 км/год. Помітніше міняється відгук: коротка широка пляма гостріше відповідає на кермо.':
    'There is a gain in the dry, but a small one: in a shorter patch the rubber slides and heats less, so it holds a little more. In this bend an extra 20 mm of width gives about 1 km/h. The response changes more: a short wide patch answers the steering more sharply.',
  'У воді ширина шкодить. У тесті той самий VW Golf на 195/65 R15 сплив на {narrow} км/год, а на 225/40 R18 уже на {wide}. Скільки з цього дала ширина, а скільки нижчий профіль, тест не розділяє, і модель, що знає лише ширину, дає меншу різницю.':
    'In water width does harm. In a test the same VW Golf floated at {narrow} km/h on 195/65 R15 and already at {wide} on 225/40 R18. How much of that came from the width and how much from the lower profile the test does not tell, and the model, which knows the width alone, gives a smaller difference.',
  'Вода, тиск і протектор': 'Water, pressure and tread',
  'Канавки відводять стільки води, скільки в них вміщується. Решта підіймає шину клином, і суха частина плями меншає з квадратом швидкості. Коли її не лишається, шина спливла: авто їде прямо, як не крути кермо.':
    'The grooves take away as much water as they can hold. The rest lifts the tire as a wedge, and the dry part of the patch shrinks with the square of the speed. When none is left the tire has floated: the car goes straight on however you turn the wheel.',
  'Вищий тиск видавлює воду сильніше, тож шина спливає пізніше, приблизно як корінь із тиску. Стертий протектор умикає спливання раніше, бо канавок уже майже немає. Тест TCS на 8 мм води дав для нових літніх шин 235/55 R17 від {a} до {b} км/год: це позначка на графіку.':
    'A higher pressure squeezes the water out harder, so the tire floats later, about as the root of the pressure. A worn tread floats sooner, for hardly any grooves are left. The TCS test in 8 mm of water found {a} to {b} km/h for new summer tires 235/55 R17: that is the mark on the chart.',
  'Трекові шини: коло на час': 'Track tires: laps against the clock',
  'Дорожні 200TW, напівсліки й сліки роблять для кіл, а там головне не один поворот, а тепло: гума гріється коло за колом. Постав тип на авто й подивись, на якому колі він найшвидший і коли перегрівається.': '200TW street tires, semi-slicks and slicks are made for laps, and there it is not one bend that matters but the heat: the rubber warms lap after lap. Fit a type and see on which lap it is the fastest and when it overheats.',
  '{type} на час': '{type} against the clock',
  'Ланцюг над поворотом': 'The chain over the bend',
  'Смуга над картинкою показує, що робить одна зміна: пляма, тертя, авто. Відсотки ніхто не писав: модель рахує авто до зміни й після неї. Коли передні й задні шини міняються по-різному, стоїть більша з двох змін. Посунь повзунок у панелі, і ланцюг розкаже про нього.':
    'The strip over the picture shows what one change does: the patch, the friction, the car. Nobody wrote the percentages: the model runs the car before the change and after it. Where the front and the rear tires change by different amounts, the larger change is given. Move a slider in the panel and the chain will tell about it.',
  'Впливу тиску на сухе тертя: на стенді тиск його майже не міняв. А знос на сухому враховано: стерта на 60 % літня шина тримала там приблизно на 10 % більше за нову. Те, що на снігу стерта шина тримає гірше, порівняння ще не враховує.':
    'What pressure and wear do to dry friction. On a test rig pressure hardly changed it, while a summer tire with 60% of its tread worn off held about 10% more there in the dry than a new one: this comparison does not count that yet, and “A tire up close” shows the wear.',
  'Сліду передніх коліс: насправді вони розганяють воду перед задніми. Тут задні мають ту саму воду, тож широкі задні шини спливають раніше, ніж насправді.':
    'The track of the front wheels: in reality they clear the water ahead of the rear ones. Here the rear ones meet the same water, so wide rear tires float sooner than they really do.',
  'Виміряного спливання у воді, глибшій за {mm} мм: таких тестів ми не читали, тож далі числа дає сама модель, і це груба оцінка.':
    'Floating measured in water deeper than {mm} mm: we have read no such tests, so beyond that the figures are the model’s own, and that is a rough estimate.',
  'Обода: вважаємо, що до 40 мм різниці він приймає (оцінка). Перед покупкою дивись, що дозволяє виробник.':
    'The rim: it is taken to accept up to 40 mm of difference (an estimate). Before you buy, see what the manufacturer allows.',
};
