// English of the steps of the tyres' demonstrations (src/ui/tyres/demo-steps-*.ts). It comes with the first one opened;
// the demonstrations' names, which every page's menu shows, are in tyres.ts.
export const TYRES_DEMOS_EN: Record<string, string> = {
  // The comparison's: «Seven degrees» and «A summer tire on snow».
  '{road}, {at}': '{road}, {at}',
  'Звичайні літні тримають поворот, а зимові з’їхали з дороги: тертя {summer} проти {winter}{estimate}. Що буде, коли дорога охолоне до 7 °C?':
    'The ordinary summer tires hold the bend and the winter ones have left the road: friction {summer} against {winter}{estimate}. What happens when the road cools to 7 °C?',
  'Попереду вже зимові: {winter} проти {summer}{estimate}. Шини міняються місцями десь між {low} і {high} за тестом, а в моделі біля {cross}, тож сім градусів — не точна межа.':
    'Now the winter tires lead: {winter} against {summer}{estimate}. They change places somewhere between {low} and {high} in the test and near {cross} in the model, so seven degrees is no exact line.',
  'Тепер з’їхали літні, а зимові тримаються: {summer} проти {winter}{estimate}. А якщо дорога висохне, зимові лишаться попереду?':
    'Now the summer tires have left the road and the winter ones hold: {summer} against {winter}{estimate}. If the road dries, will the winter tires stay ahead?',
  'Ні: на сухому навіть при нулі літні тримають краще, {summer} проти {winter}{estimate}. За {speed} зимові з’їжджають з дороги, а літні ні.':
    'No: in the dry the summer tires hold better even at freezing point, {summer} against {winter}{estimate}. At {speed} the winter tires leave the road and the summer ones do not.',
  'У теплі порядок той самий: {summer} проти {winter}{estimate}. Отже, місцями шини міняє не сам холод, а холод разом із водою.':
    'In the warm the order is the same: {summer} against {winter}{estimate}. So it is not cold alone that makes the tires change places but cold together with water.',
  'На мокрій дорозі {speed} тримають усі п’ять авто, і літні шини теж. Уночі випав сніг: хто лишиться на дорозі?':
    'On a wet road all five cars hold {speed}, the one on summer tires too. Snow fell overnight: which of them will stay on the road?',
  'За {speed} з’їхали лише літні: їхнє тертя {summer}, а в зимових {winter}. Сніг тримають не так гумою, як канавками й ламелями протектора.':
    'At {speed} only the summer tires have left the road: their friction is {summer} and the winter tires’ {winter}. Snow is held less by the rubber than by the grooves and sipes of the tread.',
  'Літнім треба їхати повільніше': 'The summer tires have to go slower',
  'Літні втримаються, якщо скинути до {speed}, а решта тут пройде й на {others}. А якщо сніг укатають до льоду, зимові врятують?':
    'The summer tires hold on if the car slows to {speed}, while the others get round at {others} too. And if traffic packs the snow into ice, will winter tires save the day?',
  'Ні: на льоду зимові з’їжджають уже за {speed}, їхнє тертя лише {winter}{estimate}. Тримаються фрикційні, {nordic}, і шиповані, {studded}.':
    'No: on ice the winter tires leave the road at just {speed}, for their friction is only {winter}{estimate}. The studless ones hold, at {nordic}, and so do the studded ones, at {studded}.',
  'Біля нуля лід найслизькіший, бо на ньому тонка вода, і тримаються самі шиповані: {studded} проти {nordic} у фрикційних{estimate}. Шип дістає до льоду крізь цю воду.':
    'Near freezing point ice is at its slipperiest, for a thin film of water lies on it, and only the studded tires hold: {studded} against {nordic} for the studless ones{estimate}. A stud reaches the ice through that water.',
  // A type's page: «Wider is not bigger» and «Aquaplaning».
  'Заводська шина, {width}': 'The factory tire, {width}',
  'Під вагою {load} кН пляма має {size}, це {area} см². Наскільки більшою вона стане, якщо взяти шину на {wider} ширшу?':
    'Under a load of {load} kN the patch measures {size}, which is {area} cm². How much bigger will it get on a tire {wider} wider?',
  'Ширша шина, {width}': 'A wider tire, {width}',
  'Анітрохи: тепер пляма {size}, а площа ті самі {area} см². У скільки разів вона стала ширшою, у стільки ж і коротшою.':
    'Not at all: the patch is now {size}, and its area is the same {area} cm². It has grown shorter by the same factor as it has grown wider.',
  'Вузька шина, {width}': 'A narrow tire, {width}',
  'І вузька стоїть на тих самих {area} см²: {size}. Авто тримає повітря в шині, тож у моделі площу задають лише вага й тиск.':
    'The narrow one stands on the same {area} cm² too: {size}. It is the air in the tire that carries the car, so in the model only the load and the pressure set the area.',
  'Менше повітря': 'Less air',
  'Заводська шина з тиском {bar} замість {was}, і пляма виросла до {area} см². Навіщо ж тоді ширина?':
    'The factory tire at {bar} instead of {was}, and the patch has grown to {area} cm². So what is width good for?',
  'Навіщо ширша': 'What width is for',
  'Тертя вбік {a} проти {b} у заводської: у коротшій плямі шлях ковзання гуми коротший, і вона менше гріється (оцінка). Виграш невеликий, а у воді така шина спливе раніше.':
    'Sideways friction is {a} against the factory tire’s {b}: in a shorter patch the rubber slides a shorter way and heats less (an estimate). The gain is small, and in water such a tire floats sooner.',
  'Тертя вбік {a} проти {b} у заводської: у коротшій плямі шлях ковзання гуми коротший, і вона менше гріється (оцінка). Виграш невеликий, помітніше гострішає відгук на кермо.':
    'Sideways friction is {a} against the factory tire’s {b}: in a shorter patch the rubber slides a shorter way and heats less (an estimate). The gain is small; the sharper answer to the steering is easier to feel.',
  '{n} %': '{n}%',
  'Протектор {tread}, {speed}': 'Tread {tread}, {speed}',
  'Нова шина котиться по калюжі {water}, і на дорозі ще {dry} плями (оцінка). Подвоїмо швидкість: скільки лишиться?':
    'A new tire rolls through {water} of water with {dry} of its patch still on the road (an estimate). Let us double the speed: how much will be left?',
  'Лише {dry}, бо вода тисне з квадратом швидкості: спливе ця шина на {floats} (оцінка). А якщо протектор стертий до законної межі?':
    'Only {dry}, for water pushes with the square of speed: this tire floats at {floats} (an estimate). And if the tread is worn to the legal limit?',
  'Сухої плями немає: стерта шина спливла ще на {floats} (оцінка). Кермо повернуто, а авто їде прямо.':
    'There is no dry patch: the worn tire was already floating at {floats} (an estimate). The steering is turned, and the car goes straight on.',
  'Рятує менша швидкість: на дорозі знову {dry} плями (оцінка). Проте нова шина на цій швидкості тримала {was}.':
    'Less speed is what helps: {dry} of the patch is on the road again (an estimate). Yet the new tire kept {was} at this speed.',
  // The laps against the clock: «The cold slick» and «Overheating».
  'Спека, п’яте коло': 'A hot day, lap five',
  'Рахую п’ять кіл на сліку, напівсліку й зимовій…': 'Working out five laps on slicks, semi-slicks and winter tires…',
  'Гума гаряча, і слік везе коло за {slick}, напівслік за {semi}, зимова за {winter}. А хто виграє одне-єдине коло на холодних шинах, коли надворі {at}?':
    'The rubber is hot, and the slicks do the lap in {slick}, the semi-slicks in {semi} and the winter tires in {winter}. But who wins one single lap on cold tires when it is {at} outside?',
  'Одне коло, {at}': 'One lap, {at}',
  'Рахую одне холодне коло…': 'Working out one cold lap…',
  'У моделі знову слік: {slick}, а {next} {behind}, хоча його гума має лише {at} і працює від {from}. Справжній холодний слік модель, мабуть, перехвалює: а що буде за десять кіл?':
    'In the model it is the slicks again: {slick}, and the {next} {behind}, though their rubber is only at {at} and works from {from}. The model probably flatters a real cold slick: and what comes over ten laps?',
  'Перші {first}, {best}, а слік привіз {slick}: його гума нагрілася лише до {at}, а працює від {from}. Чи наздожене він за десять кіл?':
    'The {first} come first, {best}, and the slicks brought {slick}: their rubber got no warmer than {at} and works from {from}. Will they catch up over ten laps?',
  'Десять кіл, {at}': 'Ten laps, {at}',
  'Рахую десять кіл від холодного старту…': 'Working out ten laps from a cold start…',
  'Ні: і на десятому колі {next} швидші на {gap} с. Гума сліка має вже {at}, але цього йому замало.':
    'No: on lap ten the {next} are still {gap} s faster. The slicks’ rubber is at {at} by now, but that is not enough for them.',
  'Слік попереду від першого кола, а на десятому {next} повільніші вже на {gap} с. Гума нагрілася до {at}, тож тепер вона працює як слід.':
    'The slicks lead from the first lap, and by lap ten the {next} are {gap} s slower. The rubber has warmed to {at}, so now it works as it should.',
  'Так: від кола {from} слік найшвидший, а на десятому {next} повільніші на {gap} с. Його гума нагрілася до {at}: слікові треба кілька кіл, перш ніж їхати на час.':
    'Yes: from lap {from} the slicks are the fastest, and on lap ten the {next} are {gap} s slower. Their rubber has warmed to {at}: slicks need a few laps before the one against the clock.',
  'Два кола на дорожніх шинах': 'Two laps on street tires',
  'Рахую два кола…': 'Working out two laps…',
  'Перше коло {first}, друге {second}, і гума далі гріється. Чи буде десяте ще швидшим?':
    'The first lap {first}, the second {second}, and the rubber goes on warming. Will the tenth be faster still?',
  'Десяте коло': 'Lap ten',
  'Рахую десять кіл…': 'Working out ten laps…',
  'Ні: найшвидшим було коло {best}, а десяте на {loses} с повільніше, бо гума має вже {at}, а працює до {to} (оцінка). А якщо дорога гаряча, {road}?':
    'No: lap {best} was the fastest, and the tenth is {loses} s slower, for the rubber is at {at} by now and works up to {to} (an estimate). And if the road is hot, {road}?',
  'Те саме в спеку': 'The same on a hot day',
  'Рахую десять кіл у спеку…': 'Working out ten laps in the heat…',
  'Найшвидше тепер коло {best}, а десяте повільніше вже на {loses} с: гума має {at}. Чи витримає таку спеку напівслік?':
    'The fastest is now lap {best}, and the tenth is already {loses} s slower: the rubber is at {at}. Will a semi-slick stand such heat?',
  'Напівслік у ту саму спеку': 'Semi-slicks on the same hot day',
  'Рахую ті самі кола на напівсліку…': 'Working out the same laps on semi-slicks…',
  'Так: десяте коло майже таке саме швидке, як найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.':
    'Yes: lap ten is almost as fast as the fastest, for the rubber is at {at} and works up to {to} (an estimate). The street tires are {gap} s slower on this lap.',
  'Так: десяте коло лише на {loses} с повільніше за найшвидше, бо гума має {at}, а працює до {to} (оцінка). Дорожні на цьому колі повільніші на {gap} с.':
    'Yes: lap ten is only {loses} s slower than the fastest, for the rubber is at {at} and works up to {to} (an estimate). The street tires are {gap} s slower on this lap.',
};
