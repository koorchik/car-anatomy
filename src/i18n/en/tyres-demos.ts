// English of the steps of the tyres' demonstrations (src/ui/tyres/demo-steps-*.ts). It comes with the first one opened;
// the demonstrations' names, which every page's menu shows, are in tyres.ts.
export const TYRES_DEMOS_EN: Record<string, string> = {
  // The comparison's: «Seven degrees» and «A summer tire on snow».
  '{road}, {at}': '{road}, {at}',
  'Звичайні літні тримають поворот, а зимові з’їхали з дороги: тертя {summer} проти {winter}{estimate}. Що буде, коли дорога охолоне до 7 °C?':
    'Ordinary summer tires hold the bend, and the winter ones have left the road: friction {summer} against {winter}{estimate}. What happens when the road cools to 7 °C?',
  'Попереду вже зимові: {winter} проти {summer}{estimate}. У тесті шини міняються місцями десь між {low} і {high}, а в моделі — біля {cross}, тож сім градусів — не точна межа.':
    'Now the winter tires lead: {winter} against {summer}{estimate}. They change places somewhere between {low} and {high} in the test and near {cross} in the model, so seven degrees is not an exact line.',
  'Тепер з’їхали літні, а зимові тримаються: {summer} проти {winter}{estimate}. А якщо дорога висохне, зимові лишаться попереду?':
    'Now the summer tires have left the road and the winter ones hold on: {summer} against {winter}{estimate}. If the road dries, will the winter tires stay ahead?',
  'Ні: на сухому навіть за нуля літні тримають краще, {summer} проти {winter}{estimate}. На швидкості {speed} зимові з’їжджають з дороги, а літні ні.':
    'No: on a dry road summer tires grip better even at freezing, {summer} against {winter}{estimate}. At {speed} the winter tires leave the road and the summer ones do not.',
  'У теплі порядок той самий: {summer} проти {winter}{estimate}. Отже, місцями шини міняє не сам холод, а холод разом із водою.':
    'In warm weather the order is the same: {summer} against {winter}{estimate}. So what makes the tires change places is not cold alone but cold together with water.',
  'На мокрій дорозі на швидкості {speed} тримаються всі п’ять авто, і на літніх шинах теж. Уночі випав сніг: хто лишиться на дорозі?':
    'On a wet road all five cars hold at {speed}, even the one on summer tires. Snow fell overnight: which of them will stay on the road?',
  'На {speed} з’їхали лише літні: їхнє тертя {summer}, а в зимових {winter}. На снігу тримає не так гума, як канавки й ламелі протектора.':
    'At {speed} only the summer tires have left the road: their friction is {summer}, and the winter tires’ is {winter}. On snow it is less the rubber that grips than the grooves and sipes of the tread.',
  'На літніх треба їхати повільніше': 'On summer tires you have to go slower',
  'На літніх авто втримається, якщо скинути до {speed}, а на решті шин пройде тут і на {others}. А якщо сніг укатають до льоду, зимові врятують?':
    'On summer tires the car holds on if you slow to {speed}, while on the others it gets through at {others} too. And if traffic packs the snow into ice, will winter tires save the day?',
  'Ні: на льоду зимові з’їжджають уже на {speed}, їхнє тертя лише {winter}{estimate}. Тримаються фрикційні, {nordic}, і шиповані, {studded}.':
    'No: on ice the winter tires leave the road at just {speed}, because their friction is only {winter}{estimate}. The studless ones hold, at {nordic}, and so do the studded ones, at {studded}.',
  'Біля нуля лід найслизькіший, бо вкритий тонкою плівкою води, і тримаються самі шиповані: {studded} проти {nordic} у фрикційних{estimate}. Шип дістає до льоду крізь цю воду.':
    'Ice is most slippery near its melting point, because a thin film of water covers it, and only the studded tires hold: {studded} against {nordic} for the studless ones{estimate}. A stud reaches the ice through that water.',
  // A type's page: «Wider is not bigger» and «Aquaplaning».
  'Заводська шина, {width}': 'The factory tire, {width}',
  'Під навантаженням {load} кН пляма має {size}, це {area} см². Наскільки більшою вона стане, якщо взяти шину на {wider} ширшу?':
    'Under a load of {load} kN the patch measures {size}, which is {area} cm². How much bigger will it get with a tire {wider} wider?',
  'Ширша шина, {width}': 'A wider tire, {width}',
  'Анітрохи не більшою: тепер пляма {size}, а площа та сама, {area} см². У скільки разів вона стала ширшою, у стільки ж і коротшою.':
    'Not at all: the patch is now {size}, and its area is the same, {area} cm². It got shorter by the same factor as it got wider.',
  'Вузька шина, {width}': 'A narrow tire, {width}',
  'І вузька стоїть на тих самих {area} см²: {size}. Авто тримається на повітрі в шині, тож у моделі площу задають лише вага й тиск.':
    'The narrow one also stands on the same {area} cm²: {size}. The air in the tire carries the car, so in the model only the load and the pressure set the area.',
  'Менше повітря': 'Less air',
  'Це заводська шина з тиском {bar} замість {was}, і пляма виросла до {area} см². Навіщо ж тоді ширина?':
    'This is the factory tire at {bar} instead of {was}, and the patch has grown to {area} cm². So what is width good for?',
  'Навіщо потрібна ширина': 'What width is for',
  'Тертя вбік {a} проти {b} у заводської: у коротшій плямі гума ковзає менший шлях і менше гріється (оцінка). Виграш невеликий, а у воді така шина спливе раніше.':
    'Sideways friction is {a} against the factory tire’s {b}: in a shorter patch the rubber slides a shorter distance and heats up less (an estimate). The gain is small, and in water such a tire hydroplanes sooner.',
  'Тертя вбік {a} проти {b} у заводської: у коротшій плямі гума ковзає менший шлях і менше гріється (оцінка). Виграш невеликий, помітніше гострішає відгук на кермо.':
    'Sideways friction is {a} against the factory tire’s {b}: in a shorter patch the rubber slides a shorter distance and heats up less (an estimate). The gain is small; the sharper steering response is easier to feel.',
  '{n} %': '{n}%',
  'Протектор {tread}, {speed}': 'Tread {tread}, {speed}',
  'Нова шина котиться по калюжі {water}, і на дорозі ще {dry} плями (оцінка). Подвоїмо швидкість: скільки лишиться?':
    'A new tire rolls through a puddle {water} deep with {dry} of its patch still on the road (an estimate). Let’s double the speed: how much will be left?',
  'Лише {dry}, бо тиск води росте з квадратом швидкості: ця шина спливе на {floats} (оцінка). А якщо протектор стертий до законної межі?':
    'Only {dry}, because water pressure grows with the square of the speed: this tire hydroplanes at {floats} (an estimate). And if the tread is worn to the legal limit?',
  'Сухої плями немає: стерта шина спливла ще на {floats} (оцінка). Кермо повернуто, а авто їде прямо.':
    'There is no dry patch: the worn tire was already hydroplaning at {floats} (an estimate). The wheel is turned, but the car goes straight on.',
  'Рятує менша швидкість: на дорозі знову {dry} плями (оцінка). Проте в нової шини на цій швидкості було {was}.':
    'Slowing down helps: {dry} of the patch is on the road again (an estimate). Yet the new tire had {was} at this speed.',
  // The laps against the clock: «The cold slick» and «Overheating».
  'Спека, п’яте коло': 'A hot day, lap five',
  'Рахую п’ять кіл на сліках, напівсліках і зимових…': 'Calculating five laps on slicks, semi-slicks and winter tires…',
  'Гума гаряча, і коло на сліках займає {slick}, на напівсліках {semi}, на зимових {winter}. А які шини виграють одне-єдине коло холодними, коли надворі {at}?':
    'The rubber is hot, and a lap takes {slick} on slicks, {semi} on semi-slicks and {winter} on winter tires. But which wins a single lap on cold tires when it is {at} outside?',
  'Одне коло, {at}': 'One lap, {at}',
  'Рахую одне холодне коло…': 'Calculating one cold lap…',
  'У моделі знову попереду сліки: {slick}, а {next} — {behind}, хоча гума сліків має лише {at}, а працює від {from}. Справжні холодні сліки модель, мабуть, перехвалює, та що буде за десять кіл?':
    'In the model slicks lead again: {slick}, then {next}, {behind}, even though the slicks’ rubber is only at {at} and works from {from}. The model probably flatters real cold slicks, and what happens over ten laps?',
  'Перші {first}: {best}, а сліки проїхали за {slick}, бо їхня гума нагрілася лише до {at}, а працює від {from}. Чи наздоженуть вони за десять кіл?':
    'Fastest here: {first}, {best}. The slicks took {slick}: their rubber warmed only to {at} and works from {from}. Will they catch up over ten laps?',
  'Десять кіл, {at}': 'Ten laps, {at}',
  'Рахую десять кіл від холодного старту…': 'Calculating ten laps from a cold start…',
  'Ні: і на десятому колі {next} швидші на {gap} с. Гума сліків має вже {at}, але цього замало.':
    'No: on lap ten the fastest is still {next}, by {gap} s. The slicks’ rubber is already at {at}, but that is not enough.',
  'Сліки попереду від першого кола, а на десятому {next} повільніші вже на {gap} с. Гума нагрілася до {at}, тож тепер вона працює як слід.':
    'The slicks lead from the first lap, and on lap ten the runner-up, {next}, is already {gap} s slower. The rubber has warmed to {at}, so now it works as it should.',
  'Так: із {from}-го кола сліки найшвидші, а на десятому {next} повільніші на {gap} с. Їхня гума нагрілася до {at}: слікам треба кілька кіл, перш ніж їхати на час.':
    'Yes: from lap {from} on the slicks are the fastest, and on lap ten the runner-up, {next}, is {gap} s slower. The slicks’ rubber has warmed to {at}: they need a few laps before a timed one.',
  'Два кола на дорожніх шинах': 'Two laps on street tires',
  'Рахую два кола…': 'Calculating two laps…',
  'Перше коло {first}, друге {second}, і гума далі гріється. Чи буде десяте ще швидшим?':
    'The first lap is {first}, the second {second}, and the rubber keeps warming up. Will the tenth be faster still?',
  'Десяте коло': 'Lap ten',
  'Рахую десять кіл…': 'Calculating ten laps…',
  'Ні: найшвидшим було коло {best}, а десяте на {loses} с повільніше, бо гума вже нагрілася до {at}, а працює до {to} (оцінка). А якщо дорога гаряча, {road}?':
    'No: lap {best} was the fastest, and the tenth is {loses} s slower, because the rubber is already at {at} and works only up to {to} (an estimate). And if the road is hot, {road}?',
  'Те саме в спеку': 'The same on a hot day',
  'Рахую десять кіл у спеку…': 'Calculating ten laps in the heat…',
  'Тепер найшвидше коло {best}, а десяте повільніше вже на {loses} с: гума нагрілася до {at}. Чи витримає таку спеку напівслік?':
    'The fastest is now lap {best}, and the tenth is already {loses} s slower: the rubber has reached {at}. Will a semi-slick stand such heat?',
  'Напівслік у ту саму спеку': 'Semi-slicks on the same hot day',
  'Рахую ті самі кола на напівсліках…': 'Calculating the same laps on semi-slicks…',
  'Так: десяте коло майже таке саме швидке, як найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.':
    'Yes: lap ten is almost as fast as the fastest one, because the rubber is at {at} and works up to {to} (an estimate). Street tires are {gap} s slower on this lap.',
  'Так: десяте коло лише на {loses} с повільніше за найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.':
    'Yes: lap ten is only {loses} s slower than the fastest one, because the rubber is at {at} and works up to {to} (an estimate). Street tires are {gap} s slower on this lap.',
};
