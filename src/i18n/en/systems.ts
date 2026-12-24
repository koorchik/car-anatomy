// English for the engine systems layers and their designer controls: Ukrainian source text to English.
export const SYSTEMS_EN: Record<string, string> = {
  // Designer controls
  'Оливний радіатор': 'Oil cooler',
  // Oil layer parts (src/scene/systems/parts.ts)
  'Забірник оливи': 'Oil pickup',
  'Трубка із сіткою на кінці, опущена під рівень оливи в піддоні. Через неї насос засмоктує оливу. Якщо олива відхлюпне від сітки на повороті, насос хапне повітря, і тиск упаде.':
    'A tube with a screen on its end, dipped below the oil level in the pan. The pump draws its oil through it. If the oil sloshes away from the screen in a corner, the pump gulps air and the pressure drops.',
  'Оливний насос': 'Oil pump',
  'Об’ємний насос: за кожен оберт він подає той самий об’єм оливи, тому подача росте разом з обертами. Найчастіше це героторний насос на носку колінвала, а буває і насос у піддоні з власним ланцюгом чи валиком.':
    'A positive-displacement pump: every turn it delivers the same volume of oil, so its delivery rises with rpm. Most often it is a gerotor pump on the crank nose; some engines have a pump in the pan with its own chain or shaft.',
  'Редукційний клапан': 'Pressure relief valve',
  'Пружинний клапан на виході насоса. Насос подає тим більше оливи, чим швидше крутиться, тому приблизно від 5 бар клапан відкривається і повертає надлишок на вхід насоса. Без нього на холодній оливі тиск розірвав би фільтр.':
    'A spring-loaded valve at the pump outlet. The faster the pump turns, the more oil it delivers, so at about 5 bar the valve opens and returns the surplus to the pump inlet. Without it, cold oil would burst the filter.',
  'Оливний фільтр': 'Oil filter',
  'Уся олива від насоса проходить крізь паперовий фільтр, перш ніж дістатися підшипників. Його перепускний клапан відкривається, коли фільтр забився або олива дуже густа: краще брудна олива, ніж жодної.':
    'All the oil from the pump passes through a paper filter before it reaches the bearings. Its bypass valve opens when the filter is clogged or the oil is very thick: dirty oil is better than none.',
  'Охолоджує оливу. Пластинчастий теплообмінник між фільтром і блоком віддає її тепло охолоджувальній рідині, а радіатор спереду авто — зустрічному повітрю. Самого радіатора тут не намальовано, лише патрубки до нього.':
    'Cools the oil. A plate pack between the filter and the block hands the heat to the coolant, and a cooler up front in the airflow gives it to the air. The cooler at the front of the car is not drawn here, only the lines to it.',
  'Головна оливна магістраль': 'Main oil gallery',
  'Довгий канал, просвердлений уздовж блока. Від нього короткі свердління ведуть до кожного корінного підшипника, а звідти олива йде далі в колінвал і в головку.':
    'A long passage drilled along the block. Short drillings lead from it to every main bearing, and from there the oil goes on into the crankshaft and up to the head.',
  'Канали в колінвалі': 'Crankshaft oil drillings',
  'Скісні свердління від корінних шийок до шатунних. Олива з корінного підшипника йде всередину вала й виходить на шатунній шийці, тому шатунні підшипники мащені, хоча до них не підведено жодної трубки. Свердління обертаються разом із валом.':
    'Angled drillings from the main journals to the crankpins. Oil from a main bearing enters the shaft and comes out at the crankpin, so the rod bearings are oiled although nothing is plumbed to them. The drillings turn with the shaft.',
  'Подача оливи в головку': 'Oil feed to the head',
  'Вертикальний канал піднімає оливу в головку, а там вона йде вздовж головки до шийок розподільних валів, гідрокомпенсаторів і коромисел. У двигуні зі штангами олива йде від штовхачів угору порожнистими штангами.':
    'A vertical passage takes the oil up to the head, where it runs along to the camshaft journals, the hydraulic lifters and the rockers. In a pushrod engine the oil goes from the lifters up through hollow pushrods.',
  'Форсунка охолодження поршня': 'Piston cooling jet',
  'Тонке сопло під циліндром бризкає оливою на днище поршня. Клапан у форсунці відкривається лише за тиску близько 1,5 бар, щоб на холостому ходу оливи вистачало підшипникам. Такі форсунки потрібні двигунам із наддувом і дизелям.':
    'A thin nozzle under the cylinder sprays oil at the underside of the piston crown. Its valve opens only at about 1.5 bar, so the bearings get enough oil at idle. Boosted engines and diesels need these jets.',
  'Мащення турбіни': 'Turbo oil supply',
  'Вал турбіни крутиться до 200 тисяч обертів за хвилину на плівці оливи. Тонка трубка подає оливу згори, а товста зливна йде круто вниз: олива стікає самопливом, і через будь-який підйом зливної трубки вона заллє турбіну.':
    'The turbo shaft spins at up to 200,000 rpm on a film of oil. A thin line feeds oil from above, and a fat drain falls steeply away: the oil runs out by gravity, and any rise in the drain would flood the turbo with oil.',
  'Відкачувальний насос турбіни': 'Turbo scavenge pump',
  'Якщо турбіна стоїть нижче за рівень оливи в картері, олива з неї самопливом не стече. Тоді її відкачує окремий маленький насос або окрема секція оливного насоса і повертає в картер.':
    'If the turbo sits below the oil level in the crankcase, its oil cannot drain by gravity. A small pump of its own, or a section of the oil pump, then scavenges it back to the crankcase.',
  'Злив оливи': 'Oil drain',
  'Олива з головки стікає каналами в стінках блока назад у піддон. Ці канали виходять вище від рівня оливи, щоб колінвал не збивав її в піну.':
    'Oil from the head runs back down passages in the block walls into the pan. The drains come out above the oil level so the crank does not whip it into foam.',
  'Рівень оливи': 'Oil level',
  'Олива в піддоні. Колінвал крутиться над нею, не торкаючись, а забірник насоса лежить на дні. У двигуні із сухим картером оливи в піддоні майже немає, її тримає окремий бак.':
    'The oil in the pan. The crank turns above it without touching, and the pump pickup lies near the bottom. A dry sump keeps almost no oil in the pan: a separate tank holds it.',
  'Оливний бак сухого картера': 'Dry-sump oil tank',
  'Окремий бак, куди відкачувальні ступені насоса зганяють оливу з картера. Насос тиску бере оливу з бака, тож під час перевантажень на повороті він не хапає повітря.':
    'A separate tank the scavenge stages pump the oil into from the crankcase. The pressure stage draws from the tank, so it does not gulp air under cornering loads.',
  'Охолодження ротора оливою': 'Rotor oil cooling',
  'Ротор гріється від спалахів з усіх боків, а рідина до нього не дістає. Тому жиклери в ексцентриковому валу бризкають оливою всередину ротора, і вона забирає тепло.':
    'The rotor is heated by combustion on every side, and coolant cannot reach it. So jets in the eccentric shaft spray oil inside the rotor, and the oil carries the heat away.',
  'Дозувальний оливний насос': 'Metering oil pump',
  'Маленький насос, що подає крапельки оливи прямо в камери роторного двигуна. Вона змащує апексні ущільнення і згоряє разом із сумішшю, тому роторний двигун завжди трохи витрачає оливу.':
    'A small pump that feeds drops of oil straight into the chambers of a rotary engine. It lubricates the apex seals and burns with the mixture, which is why a rotary always uses a little oil.',
  'Оливна форсунка ротора': 'Rotor oil nozzle',
  'Сопло дозувального насоса. На 13B одне стоїть у впускному каналі, друге — вгорі на корпусі ротора: олива потрапляє до ущільнень разом із сумішшю.':
    'A nozzle of the metering pump. On the 13B one sits in the intake port and another at the top of the rotor housing: the oil reaches the seals with the mixture.',
  // Coolant layer
  'Насос охолоджувальної рідини': 'Water pump',
  'Відцентровий насос: крильчатка відкидає рідину до стінок і жене її в сорочку блока. Подача росте разом з обертами. Крутить його ремінь від колінвала або ремінь чи ланцюг ГРМ.':
    'A centrifugal pump: its impeller flings the coolant outward and drives it into the water jacket. Its flow rises with rpm. A belt from the crank, or the timing belt or chain, drives it.',
  'Сорочка охолодження': 'Water jacket',
  'Порожнини в литві блока й головки навколо циліндрів і камер згоряння. Рідина йде вздовж циліндрів, піднімається крізь отвори прокладки в головку і найбільше тепла забирає біля випускних клапанів.':
    'Passages cast into the block and head around the cylinders and combustion chambers. Coolant runs along the cylinders, rises through holes in the head gasket and picks up the most heat around the exhaust valves.',
  'Термостат': 'Thermostat',
  'Восковий клапан між двигуном і радіатором. Поки рідина холодна, він закритий, і вона ходить малим колом через обвідний шланг, тож двигун прогрівається швидше. За температури близько 82 °C віск плавиться, тарілка піднімається й відкриває шлях у радіатор.':
    'A wax valve between the engine and the radiator. While the coolant is cold it stays shut and the coolant goes around the bypass circuit, so the engine warms up sooner. At about 82 °C the wax melts, the valve lifts and opens the way to the radiator.',
  'Обвідний шланг': 'Bypass hose',
  'Мале коло: поки термостат закритий, рідина з головки одразу повертається в насос, минаючи радіатор. Тепло лишається в двигуні, і він швидше доходить до робочої температури.':
    'The bypass circuit: while the thermostat is shut, coolant from the head goes straight back to the pump, bypassing the radiator. The heat stays in the engine and it reaches its working temperature sooner.',
  'Товстий шланг до радіатора: верхній несе гарячу рідину від термостата, нижній повертає охолоджену до насоса. Сам радіатор стоїть перед двигуном і тут не намальований.':
    'A fat hose to the radiator: the upper one carries hot coolant from the thermostat, the lower one brings it, now cooled, back to the pump. The radiator itself sits ahead of the engine and is not drawn here.',
  'Патрубок пічки': 'Heater hose',
  'Частина гарячої рідини йде в маленький радіатор пічки в салоні й повертається до насоса. Кран пічки зазвичай прикритий, тому потік тут слабкий. Самої пічки тут не намальовано.':
    'Some of the hot coolant goes to the small heater core in the cabin and returns to the pump. The heater valve is usually half shut, so the flow here is weak. The heater itself is not drawn.',
  'Охолодження турбіни рідиною': 'Turbo water cooling',
  'Корпус підшипників бензинової турбіни обмиває охолоджувальна рідина. Після вимкнення гарячого двигуна вона ще кипить у корпусі й сама циркулює, не даючи оливі в підшипниках закоксуватися.':
    'Coolant washes around the bearing housing of a gasoline turbo. After a hot engine is switched off it keeps boiling in the housing and circulates by itself, so the oil in the bearings does not coke.',
  'Ребра охолодження': 'Cooling fins',
  'Двигун повітряного охолодження не має сорочки з рідиною: тепло з циліндрів і головок забирають тонкі ребра, які обдуває повітря. Що більше ребер і швидший потік, то менше гріється метал.':
    'An air-cooled engine has no water jacket: thin fins blown by air carry the heat away from the cylinders and heads. The more fins and the faster the air, the cooler the metal.',
  'Вентилятор охолодження': 'Cooling fan',
  'Гонить повітря крізь ребра циліндрів і головок, навіть коли авто стоїть. У Beetle і Fiat 126 термостат стримує це повітря заслінками, доки двигун холодний, щоб той швидше прогрівся; на сайті так працюють усі двигуни з вентилятором. Тут він на носку колінвала, як у Citroën 2CV, а в Beetle і Porsche 911 він стоїть окремо, і його крутить ремінь.':
    'Blows air through the fins of the cylinders and heads, even when the car is standing still. On the Beetle and the Fiat 126 a thermostat holds that air back with flaps until the engine is warm, so it warms up faster; on this site every fan-cooled engine works that way. Here it sits on the crank nose, as on the Citroën 2CV; on the Beetle and the Porsche 911 it is mounted separately and driven by a belt.',
  'Рідина в корпусі ротора': 'Coolant in the rotor housing',
  'У роторного двигуна рідина йде каналами в стінках корпусів роторів і бічних корпусів уздовж усього двигуна. Найгарячіше місце — біля свічок, де відбуваються спалахи.':
    'In a rotary engine the coolant runs through passages in the walls of the rotor housings and side housings along the whole engine. The hottest spot is by the plugs, where combustion happens.',
  // Fuel and ignition layer
  'Трубка від бака. Електричний насос у баку гонить паливо до двигуна, а надлишок повертається назад. Бака тут не намальовано.':
    'The line from the tank. An electric pump in the tank sends fuel to the engine, and what is not used goes back. The tank is not drawn.',
  'Паливна рампа': 'Fuel rail',
  'Труба, з якої паливо під тиском розходиться по форсунках. Для впорскування у впускні канали тиск 3–4 бар, для безпосереднього — до 200 бар, у новіших двигунів — до 350, у дизельному Common Rail — до 1600–2000 бар.':
    'A pipe that holds fuel under pressure and feeds every injector. About 3–4 bar for port injection, up to 200 bar for direct injection (350 in newer engines), 1600–2000 bar in a diesel common rail.',
  'Форсунка у впускному каналі': 'Port injector',
  'Електромагнітний клапан, що бризкає паливо в канал на закритий впускний клапан. Суміш встигає випаруватись, поки клапан відкриється. Блок керування рахує, скільки мілісекунд тримати форсунку відкритою.':
    'A solenoid valve that sprays fuel into the port onto the closed intake valve. The mixture has time to evaporate before the valve opens. The control unit works out how many milliseconds to hold it open.',
  'Форсунка безпосереднього впорскування': 'Direct injector',
  'Бризкає паливо прямо в циліндр під тиском до 200 бар, у новіших двигунів до 350, найчастіше на такті впуску. Випаровуючись у циліндрі, паливо охолоджує заряд, тож стиснення можна збільшити без детонації.':
    'Sprays fuel straight into the cylinder at up to 200 bar (350 in newer engines), mostly during the intake stroke. Evaporating in the cylinder, the fuel cools the charge, which allows more compression without knock.',
  'Паливний насос високого тиску': 'High-pressure fuel pump',
  'Форсунка механічного впорскування': 'Mechanical direct injector',
  'Клапан із пружиною, який відкриває сам тиск палива, коли насос штовхне порцію по трубці. Паливо потрапляє прямо в циліндр чи камеру ротора, а електроніки тут немає.':
    'A spring-loaded valve that the fuel pressure itself opens when the pump pushes a shot down its line. The fuel goes straight into the cylinder or the rotor chamber, with no electronics involved.',
  'Насос механічного впорскування': 'Mechanical injection pump',
  'Рядний насос, як у дизеля: двигун обертає його вал, а на кожну камеру є свій плунжер і своя трубка. Скільки палива дати, задають положення педалі газу й оберти. Так безпосереднє впорскування працювало до електроніки, наприклад на гоночному Mercedes W196 1954 року.':
    'An inline pump like a diesel’s: the engine turns its shaft, and every chamber has its own plunger and its own line. The throttle position and the speed set how much fuel to give. That is how direct injection worked before electronics, for example on the 1954 Mercedes W196 Grand Prix car.',
  'Плунжерний насос на кінці розподільного вала. Кулачок штовхає плунжер, і кожен його хід дотискає паливо в рампу безпосереднього впорскування.':
    'A plunger pump on the end of a camshaft. A cam lobe pushes the plunger, and each stroke tops up the pressure in the direct-injection rail.',
  'Карбюратор': 'Carburetor',
  'Повітря прискорюється у звуженні, дифузорі, і розрідження там висмоктує паливо з поплавкової камери. Що більше повітря, то більше палива: суміш складається сама, без електроніки.':
    'Air speeds up in a narrowing, the venturi, and the low pressure there draws fuel from the float bowl. More air brings more fuel: the mixture makes itself, without electronics.',
  'Механічний паливний насос': 'Mechanical fuel pump',
  'Діафрагмовий насос на блоці, що працює від ексцентрика розподільного вала. Він подає паливо в поплавкову камеру карбюратора під невеликим тиском.':
    'A diaphragm pump on the block, worked by an eccentric on the camshaft. It feeds fuel to the carburetor float bowl at low pressure.',
  'Дозатор механічного впорскування': 'Mechanical fuel distributor',
  'У системах на зразок Bosch K-Jetronic заслінка в потоці повітря рухає плунжер дозатора, і він ділить паливо між форсунками. Форсунки бризкають безперервно, а не імпульсами.':
    'In systems like the Bosch K-Jetronic, a plate in the airflow moves the distributor plunger, which shares the fuel among the injectors. The injectors spray all the time, not in pulses.',
  'Дозувальний насос': 'Metering pump',
  'Насос, що його обертає сам двигун. Він відміряє кожному циліндру окрему порцію палива раз на цикл, а розмір порції задають положення педалі газу й оберти. Так працювало впорскування гоночних двигунів до електроніки.':
    'A pump turned by the engine itself. It measures out a separate shot of fuel for each cylinder once per cycle, and the throttle position and rpm set its size. This is how race engines injected fuel before electronics.',
  'Дизельна форсунка': 'Diesel injector',
  'Впорскує паливо в гаряче стиснене повітря біля верхньої мертвої точки, і воно спалахує саме. Сучасна форсунка робить кілька коротких упорскувань за цикл: пілотне згладжує стукіт, основне дає роботу.':
    'Injects fuel into the hot compressed air near top dead center, where it lights by itself. A modern injector makes several short shots per cycle: the pilot softens the knock, the main one does the work.',
  'Насос-форсунка': 'Unit injector',
  'Насос і форсунка в одному корпусі, по одній на циліндр. Окремий кулачок розподільного вала через коромисло тисне на плунжер і створює тиск понад 2000 бар просто над камерою.':
    'Pump and injector in one body, one per cylinder. Its own cam lobe presses the plunger through a rocker and makes over 2000 bar right above the chamber.',
  'Насос високого тиску дизеля': 'Diesel injection pump',
  'Рядний насос має по плунжеру на циліндр і окрему трубку до кожної форсунки; насос Common Rail тримає тиск у спільній рампі. Крутить його шестерня або ремінь ГРМ.':
    'An inline pump has a plunger per cylinder and its own line to each injector; a common-rail pump keeps the pressure in a shared rail. A gear or the timing belt drives it.',
  'Трубка високого тиску': 'High-pressure line',
  'Товстостінна сталева трубка від насоса до форсунки. У рядного насоса всі трубки однакової довжини, щоб імпульс тиску приходив до кожної форсунки за той самий час.':
    'A thick-walled steel line from the pump to an injector. On an inline pump they are of equal length so the pressure pulse reaches every injector in the same time.',
  'Форкамера': 'Prechamber',
  'Маленька камера в головці над циліндром. Паливо впорскується в неї, займається там і гарячим струменем вилітає в циліндр. Такий дизель працює м’якше, але холодним заводиться гірше й витрачає більше палива.':
    'A small chamber in the head above the cylinder. Fuel is injected into it, lights there and bursts into the cylinder as a hot jet. Such a diesel is smoother, but starts worse when cold and uses more fuel.',
  'Свічка розжарювання': 'Glow plug',
  'Тонкий стрижень, що розжарюється в камері під час холодного пуску дизеля. Поки стиснення ще недостатньо нагріває повітря, він допомагає паливу спалахнути.':
    'A thin rod that glows hot in the chamber when a diesel starts from cold. Until compression heats the air enough, it helps the fuel light.',
  'Свічка запалювання': 'Spark plug',
  'Іскра між її електродами підпалює суміш трохи раніше за верхню мертву точку: полум’ю потрібен час, щоб тиск піднявся саме тоді, коли поршень почне йти вниз. Кут випередження на сторінці взято з типової карти, де він залежить від обертів, навантаження й наддуву, а не з блока керування цього двигуна. У конструкторі замість закладеного в карту запасу на детонацію модель сама обчислює, наскільки пізніше дати іскру.':
    'A spark between its electrodes lights the mixture a little before top dead center: the flame needs time to spread, and with this head start the pressure rises just as the piston starts down. The angle on the page comes from a typical map based on engine speed, load and boost, not from this engine’s own control unit. In the designer the map’s own allowance for knock gives way to the retard the model computed.',
  'Розподільник запалювання': 'Distributor',
  'Обертається вдвічі повільніше за колінвал і по черзі з’єднує одну котушку з дротом кожної свічки. Бігунок під кришкою вказує на свічку, яка зараз отримає іскру.':
    'Turns at half crank speed and connects one coil in turn to each spark plug wire. The rotor arm under the cap points at the plug that gets the spark next.',
  'Високовольтний дріт': 'Spark plug wire',
  'Несе десятки тисяч вольт від котушки чи розподільника до свічки.':
    'Carries tens of thousands of volts from the coil or distributor to the plug.',
  'Свічка ротора': 'Rotor spark plug',
  'Єдина свічка на ротор. Більшість роторних двигунів має їх дві, бо камера довга й вузька, і від однієї іскри полум’я не встигає пройти її всю.':
    'The only plug of its rotor. Most rotary engines have two, because the chamber is long and narrow and the flame from a single spark does not cross it in time.',
  'Перша свічка': 'Leading plug',
  'Нижня свічка роторного двигуна. Вона дає іскру першою і запалює суміш у передній за ходом ротора частині камери.':
    'The lower plug of a rotary engine. It fires first and lights the mixture in the leading part of the chamber, the part that is ahead as the rotor turns.',
  'Друга свічка': 'Trailing plug',
  'Верхня свічка роторного двигуна. Вона іскрить трохи пізніше за першу й допалює суміш у задній частині довгої камери.':
    'The upper plug of a rotary engine. It fires slightly after the leading one and finishes burning the mixture at the rear of the long chamber.',
  'Електромагнітний клапан, що бризкає паливо в канал перед впускним вікном. Клапанів у роторного двигуна немає: вікно відкриває і закриває сама грань ротора, яка проходить повз нього. Блок керування рахує, скільки мілісекунд тримати форсунку відкритою.':
    'A solenoid valve that sprays fuel into the runner ahead of the intake port. A rotary has no valves: the rotor face sweeping past opens and closes the port itself. The control unit works out how many milliseconds to hold it open.',
  // Air layer
  'Повітряний фільтр': 'Air filter',
  'Коробка з паперовим фільтром, крізь яку двигун вдихає повітря. Забірний патрубок зазвичай бере холодне повітря подалі від гарячого двигуна.':
    'A box with a paper filter that the engine breathes through. Its snorkel usually draws in cool air well away from the hot engine.',
  'Датчик витрати повітря': 'Mass airflow sensor',
  'Що більше повітря проходить, то сильніше охолоджується нагріта плівка в потоці. Так блок керування визначає, скільки грамів повітря вдихає двигун за секунду, і дозує паливо.':
    'The more air flows past the heated film inside, the more it cools the film. From that the control unit knows how many grams of air per second the engine takes in, and meters the fuel.',
  'Дросельна заслінка': 'Throttle plate',
  'Поворотна заслінка, яку відкриває педаль газу. Вона не додає двигуну палива, а пропускає більше повітря, і вже слідом за повітрям блок керування додає паливо. У дизеля заслінки немає: його потужність регулюють кількістю палива.':
    'A turning plate that the gas pedal opens. It does not give the engine fuel; it lets in more air, and the control unit adds fuel to match. A diesel has none: it is controlled by the amount of fuel.',
  'Патрубки інтеркулера': 'To and from the intercooler',
  'Стиснене повітря виходить із компресора гарячим і йде до інтеркулера перед радіатором, а повертається охолодженим і щільнішим. Самого інтеркулера тут не намальовано.':
    'Compressed air leaves the compressor hot and goes out to the intercooler ahead of the radiator, coming back cooler and denser. The intercooler itself is not drawn.',
  'Повітропровід': 'Air intake duct',
  'Труба від повітряного фільтра до дросельної заслінки або до компресора турбіни.':
    'The pipe from the air filter to the throttle body or to the turbo compressor.',
  'Механічний нагнітач': 'Supercharger',
  'Насос, що його крутить ремінь від колінвала, нагнітає повітря у впуск. Тиск є вже на низьких обертах, але нагнітач забирає частину потужності й гріє повітря.':
    'A pump turned by a belt from the crank forces air into the intake. It gives boost from low rpm, but takes some power and heats the air.',
};
