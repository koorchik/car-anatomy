// English for the article of the page «Electric four-wheel drive» (src/data/drive-layouts/electric.ts).

export const DRIVETRAINS_ELECTRIC_EN: Record<string, string> = {
  'На кожній осі свій електромотор, а між осями немає жодного вала. Хто скільки тягне, вирішує програма.':
    'Each axle has an electric motor of its own, and there is no shaft between the axles. A program decides who pulls how much.',
  'Мотор стоїть біля своєї осі й крутить її диференціал через одну понижувальну передачу. Коробки, зчеплення, роздавальної коробки й кардана немає. Момент кожного мотора задає його інвертор, тож частка осі — це число в програмі, а не зубці шестерень. Програма дивиться на прискорення й ковзання коліс і щомиті перераховує поділ. Коли педаль відпущено, обидва мотори гальмують авто й повертають енергію в батарею.':
    'A motor stands at its own axle and turns that axle’s differential through a single reduction. There is no transmission, no clutch, no transfer case and no driveshaft. Each motor’s torque is set by its inverter, so an axle’s share is a number in a program, not teeth on gears. The program watches the acceleration and the slip of the wheels and keeps working the split out anew. With the pedal released both motors brake the car and return energy to the battery.',
  'Батарея лежить під підлогою, і до кожної осі від неї йде лише кабель: другий мотор додати простіше, ніж кардан. Мотор відповідає швидше за муфту, бо в нього немає дисків, які треба стиснути. Porsche пише, що її ePTM в електричному Macan відповідає на ковзання за 10 мілісекунд, приблизно вп’ятеро швидше за звичайну муфту.':
    'The battery lies under the floor, and only a cable runs from it to each axle: a second motor is easier to add than a driveshaft. A motor answers sooner than a coupling, for it has no plates to press. Porsche says that its ePTM in the electric Macan responds to slip within 10 milliseconds, around five times faster than a conventional coupling.',
  'Посібник Tesla дає передній мотор без магнітів, асинхронний, а задній — синхронний на постійних магнітах, і в обох редуктор 9:1. Вага ділиться майже порівну: 948 кг спереду й 952 кг ззаду. Чому спереду саме асинхронний, посібник не пояснює. Інженери зазвичай кажуть, що без струму такий мотор майже не гальмує, тож на рівній їзді його можна просто вимкнути. Це загальне пояснення, а не слова Tesla.':
    'Tesla’s manual lists a front motor without magnets, an induction one, and a synchronous rear motor with permanent magnets, both with a 9:1 reduction. The weight is split almost evenly: 948 kg at the front and 952 kg at the rear. The manual does not explain why the front one is an induction motor. Engineers usually say that such a motor hardly drags without current, so at a steady cruise it can simply be switched off. That is the general explanation, not Tesla’s words.',
  'Потужність моторів, 147 кВт спереду й 188 кВт ззаду, Tesla назвала американському агентству EPA саме для цього авто 2018 року. Моментів там немає: 219 і 326 Н·м узято з посібника, де він перелічує мотори, але не каже, які саме стоять у Long Range AWD, тож ми вибрали найближчі за потужністю. Диференціали в мостах вважаємо вільними. Справжнє авто ще й підгальмовує колесо, що буксує, а тут цього немає. Програма, що ділить силу за навантаженням, наша, законів Tesla ми не знаємо. Оцінено також запізнення моменту 10 мс, рекуперацію 0,2 g без педалі, найбільшу потужність, яку приймає батарея, ККД мотора з інвертором 90 %, найбільші оберти моторів, піввісі. Скільки батарея віддає, модель не обмежує. Висоту центра мас 0,46 м виведено з коефіцієнта стійкості NHTSA. Мотори Rivian, Audi й Peugeot описано за вторинними джерелами.':
    'The power of the motors, 147 kW in front and 188 kW at the rear, is what Tesla told the US agency EPA of exactly this car, of 2018. No torque is given there: 219 and 326 N·m come from the manual, which lists the motors but does not say which ones the Long Range AWD has, so we took the nearest in power. The axle differentials are taken to be open. A real car also brakes a wheel that spins, which is not done here. The program that shares the thrust by the load is ours; Tesla’s own laws are unknown to us. The 10 ms lag of the torque, the 0.2 g of regeneration with the pedal released, the most power the battery takes, the 90% efficiency of a motor with its inverter, the motors’ top speeds and the half shafts are estimates too. The model sets no limit to what the battery gives. The 0.46 m height of the center of mass is derived from NHTSA’s static stability factor. The motors of Rivian, Audi and Peugeot are described from secondary sources.',
  'Між осями нічого не крутиться: ні кардана, ні роздавальної коробки, ні міжосьового диференціала':
    'Nothing turns between the axles: no driveshaft, no transfer case, no center differential',
  'Поділ може бути будь-яким і змінюється за мілісекунди':
    'The split can be anything and changes within milliseconds',
  'Гальмують теж обидва мотори, тож енергію повертають обидві осі':
    'Both motors brake as well, so both axles return energy',
  'Вісь не отримає більше, ніж дає її власний мотор: потужність другого до неї не дійде':
    'An axle gets no more than its own motor gives: the other one’s power cannot reach it',
  'Поділ не кращий за те, як програма оцінює навантаження й зчеплення':
    'The split is only as good as the program’s estimate of the load and the grip',
  'Два мотори з інверторами й важка батарея':
    'Two motors with their inverters and a heavy battery',
  'Porsche Taycan: мотор на кожній осі. У найощаднішому режимі Range авто може їхати лише на передньому':
    'Porsche Taycan: a motor on each axle. In the thriftiest Range mode the car may drive on the front one alone',
  'Porsche Macan Electric: керування ePTM, яке відповідає на ковзання за 10 мілісекунд':
    'Porsche Macan Electric: the ePTM control, which responds to slip within 10 milliseconds',
  'Audi e-tron S 2020 року: три мотори, два з них ззаду, по одному на колесо, тож механічного диференціала там немає':
    'Audi e-tron S of 2020: three motors, two of them at the rear, one per wheel, so there is no mechanical differential there',
  'Rivian R1T Quad: чотири мотори, по одному на кожне колесо':
    'Rivian R1T Quad: four motors, one for every wheel',
  'Peugeot 3008 HYbrid4 2011 року: дизель крутить передні колеса, електромотор задні, а зв’язує їх лише дорога':
    'Peugeot 3008 HYbrid4 of 2011: a diesel turns the front wheels, an electric motor the rear ones, and only the road links them',
};
