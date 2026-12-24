# Наряд: походження кожної цифри й формули

Каркас готовий, гальма заповнено повністю як взірець. Лишилося дев'ять доменів. Кожен бере один агент, усі працюють паралельно. Як усе влаштовано й три приклади: `docs/sources.md`; прочитай його першим.

**Готово** — це коли `node scripts/sources.ts coverage <домен>` каже 0 у стовпчиках `open` і `code open`, `quotes <домен>` не має ненайдених цитат, а записи домену беруть `sources`, `secondary` й `unverified` через `statedOf`.

Значень не змінюй. Документ каже інше, ніж сайт, — запиши факт із `verdict: "corrects"`, дай цифрі `state … --as unverified` і назви її у звіті: що змінити, вирішує власник.

## Стан на 24.12

Усі домени, крім `tyres`, заповнено: `coverage` каже 0 без походження й у цифрах, і в коді. Лишився `tyres` (1400 цифр, 37 місць у коді): він чекає, доки вляжуться етапи шин. Таблиця нижче — стан до початку роботи.

| Домен | Гілка | Записів | З документа | Слабкі | Цифр без походження | Місць у коді (файлів) | Записів фізики чекати |
|---|---|---|---|---|---|---|---|
| `engines` | `lane/prov-engines` | 138 | 325 | 483 | 4333 | 219 (25) | 60–70 |
| `combustion` | `lane/prov-combustion` | — | — | — | — | 119 (17) | 35–40 |
| `sound` | `lane/prov-sound` | — | — | — | — | 107 (16) | 30–35 |
| `gearboxes` | `lane/prov-gearboxes` | 32 | 30 | 8 | 1458 | 529 (86) | 130–160 |
| `drivetrains` | `lane/prov-drivetrains` | 10 | 10 | 0 | 285 | 223 (59) | 60–70 |
| `suspension` | `lane/prov-suspension` | 31 | 36 | 19 | 3225 | 411 (83) | 110–130 |
| `vehicle` | `lane/prov-vehicle` | 23 | 88 | 10 | 544 | 126 (32) | 35–40 |
| `tyres` | `lane/prov-tyres` | 1 | 0 | 0 | 592 | 34 (7) | 10–15 |
| `lubrication` | `lane/prov-lubrication` | 8 | 0 | 0 | 8 | 142 (21) | 40–50 |

Для порівняння: гальма мають 5 записів, 268 цифр, 62 записи фізики й 210 міток, тобто один запис на 3–4 місця. Це не план: якщо один закон несуть десять функцій, запис один.

## Чиї файли

Усі гілки йдуть від `lane/provenance`. Кожен домен має власні файли, і нічого поза ними не міняє:

- `scripts/sources/domains/<домен>.ts`;
- `sources/facts/<вид>/…` своїх видів записів (список видів у файлі домену);
- `sources/models/<домен>.jsonl`, `sources/open/<домен>.json`;
- `src/data/stated/<вид>.ts` (пише `write`);
- `src/data` своїх видів записів: прибрати ручні списки;
- код зі списку `code` домену: **лише коментарі** з міткою `@source`;
- стаття й картки свого розділу, якщо вони читають `sources` чи `unverified`;
- тести свого розділу.

**Файл коду належить одному домену**: найдовший шлях у `code` перемагає (`src/engine/valve-control.ts` — це `combustion`, решта `src/engine` — `engines`). Команда `coverage` вже враховує це.

Спільне, де можна зіткнутися:

- **Каркас** (`scripts/sources.ts`, решта `scripts/sources/`, `src/shared/stated.ts`, `src/ui/source-links.ts`, `tests/provenance.test.ts`, `tests/sources.test.ts`) не міняй. Бракує можливості — напиши координаторові. Те, що каркас уже вміє: `notFigures`, `noneCounts`, `beside`, `applies` (чи має поле сенс у цьому записі) і `common` (наше слово про всі записи виду) у файлі домену, `checked` у факті.
- **`sources/documents/<тека>.jsonl`**: рядки лише додавай, у чужих нічого не міняй. Дві гілки, що дописали в кінець одного файла, git зведе з конфліктом: лишити обидва рядки й прибрати повтор за адресою. Спершу `node scripts/sources.ts doc <слова>`: документ часто вже є.
- **Бібліотека** одна на всіх: `add` кладе туди файл і дописує `manifest.jsonl`, а рядків інших гілок не чіпає. Git у бібліотеці агенти доменів не чіпають: після злиття всіх гілок один запускає `manifest`, `check` і комітить.
- **`docs/*-model.md`**: запис показує на заголовок (`place`). Пояснення бракує — допиши главу в документ свого домену. Документ спільний для двох доменів має господаря: `engine-designer-model.md` — `engines`, `engine-systems-model.md` — `lubrication`, `gearbox-model.md` — `gearboxes`, `suspension-model.md` — `suspension`, `vehicle-model.md` — `vehicle`. Решта дописує туди тільки нову главу в кінець. Заголовків, на які вже показують записи, не перейменовуй.
- **`CLAUDE.md`** не міняй: потрібне речення напиши у звіті.

## Порядок роботи

1. `coverage <домен>` → список записів і файлів. Для запису: `node scripts/sources.ts <запис>` показує кожне поле і його стан.
2. **Цифри.** Спершу те, що вже є в реєстрі (`search`, `doc`), потім коментарі у файлі запису, `verifyNote` і `docs/research/*`: там часто вже сказано, звідки цифра. Далі те, що чесно є оцінкою, — `state … --as estimate`. Інтернет — останній: лише для опублікованих цифр, яких бракує, один запит за раз, без логінів, і завжди через `add`.
3. **Фізика.** Читай главу моделі й код поруч. Записуй закон, а не функцію: `claims` — формула чи число одним реченням, `valid` — де чинне й що відкинуто. Потім мітки.
4. **Сторінка.** `stated: true` у видах домену, `write`, `statedOf` у записах, прибрати ручні списки.
5. `write`, `quotes <домен>`, тести: `tests/provenance.test.ts`, `tests/sources.test.ts`, `tests/i18n.test.ts` і тести розділу; `npx tsc --noEmit`, `npm run lint`. Наприкінці `node scripts/bundle-report.ts`.

## На що дивитися всім

- **Збіг числа — ще не джерело.** Кожну цифру прочитай у документі на названій сторінці. Скрипт може знайти кандидатів, але не вирішити.
- `found` пиши в одиницях документа. Для слова (`front-rear`, `drum`) `found` — точне слово сайту, а слова документа йдуть у `quote`. Чого порівняти не можна (креслення, графік), за те факт ручається через `was`: значення, яке він підтверджує.
- **Не закривай боргу одним рядком.** `state <запис> design --as estimate` покриє все, але це неправда для половини полів, і тест цього не побачить. Рядок покриває лише поля з однією й тією самою підставою, а `note` каже, на що спирається оцінка. Підстава «оцінка» без пояснення не годиться.
- Обчислене (`derived`) має `from` і `by`. `by` — формула кількома знаками або id запису фізики.
- `estimate` — це ми вибрали число; `unverified` — твердження про справжній предмет, якого ніхто не підтвердив (чи є в авто ESP).
- **`unverified` тепер довший**, ніж ручний список: туди йде все, що не має документа. Стаття, яка перелічує незвірене, має показувати лише поля, цифри яких вона пише; слова для них лежать у словнику розділу.
- **`unverified` читає й код**, не лише сторінка (список нижче по доменах). Після переходу на `statedOf` порівняй числа до й після: змінилося бодай одне — модель прочитала новий список.
- Імена в ручних списках бувають короткі (`teeth`, `powerHp`, `redline`), а реєстр пише повні шляхи (`design.rpmLimit`). Тому або перекладай шлях у слово на сторінці, як `WORDS` у `src/ui/brakes/record-facts.ts`, або порівнюй шляхи.
- Кілька чисел моделі колись звіряли з російським авто. Документа за ними бути не може: це `estimate` або `unverified`, і саме авто ніде не називаємо. Відомі: `mainTarget` у `src/gearbox-designer/design.ts`, μ `classic` 0,8 (`TYRE_MU`), гумова муфта E30 5 кН·м/рад.
- Мітка — один рядок у вже наявному коментарі перед функцією, сталою, полем чи методом. Кроки, лічильники, коди режимів — `<домен>/numerics` (один запис на домен).
- Тест у записі має справді доводити закон. Такого тесту немає — напиши малий тест або чесно постав `estimate`.
- Записи, що їх читає воркер, імпортують `src/data/stated/<вид>.ts` без `t()`. Назви документів українською чи російською потрапляють туди, лише якщо документ не має адреси; воркет кирилиці не терпить, і це покаже `bundle-report`.
- Документ із файлом на прямому посиланні (Google Drive, `/download/`) і сторінкою для людей: сторінку клади в `page`.

## Домени

### 1. `engines` — двигуни й конструктор двигуна

- Записи: `engines/*` (137), `design-engines/*`. Дані: `src/data/engines.ts`, `src/data/engine-variants.ts`, `src/data/design-engines.ts`. Код: `src/engine`, `src/designer`, найбільше `physics.ts` (63), `dyno-load.ts` (21), `constraints.ts` (16), `crank.ts`, `envelope.ts`, `kinematics.ts` (по 13).
- Документи: `docs/engine-designer-model.md` (183 рядки); у бібліотеці press, encyclopedia, теки виробників.
- Найбільший обсяг цифр. Половина його однакова для всіх двигунів і не є фактом: `factory.revTimeS`, `factory.rough`, `design.rasp`, `headerLength`, `pipeLength`, `mufflerOpen`, клапани, тривалості. Для них — `common` у файлі домену з підставою, а запис із власним документом сам переважить. Решта (діаметр, хід, стиснення, потужність, момент, роки, код) потребує документа: 483 цифри стоять лише на слабких джерелах, переважно на Вікіпедії, і `encyclopedia` каже, де вже є краще.
- `voiceEvidence` — вже готовий стан для свисту, скиду й прострелів. `unverified` тут короткі слова, їх читають `src/ui/article.ts`, `src/data/stated-systems.ts` (`oilMark`) і тести каталогу.
- Почни з двигунів, що стоять в авто сайту (`src/data/cars/`), а не за абеткою.

### 2. `combustion` — клапани, змінні фази, цикл у циліндрі

- Записів даних немає: поля клапанів у двигунах заповнює `engines`, туди не пиши. Код: `src/combustion`, `src/designer/valvetrain*.ts`, `src/engine/{valve-control,cylinder-of,cycle-torque,torque-ripple}.ts`.
- Документи: `docs/in-cylinder-model.md` (192), `docs/research/in-cylinder.md`; тека `research` (Woschni, дисоціація).
- Багато формул мають справжні джерела з номерами рівнянь: став номер у `at`. `reference.ts` (12) — виміряні криві для звірки: це дані для `calibrated`, а не закони.

### 3. `sound` — звук

- Записів даних немає. Код: `src/audio`, `src/designer/loudness.ts`, `src/drivetrain/{gear-whine,gear-rattle,motor-sound}.ts`, `src/gearbox-designer/mesh-sound.ts`; найбільше `gear-voice.ts` (26), `page-voice.ts` (15), `tyre-voice.ts` (13).
- Глав про звук у моделях майже немає: опис у `CLAUDE.md` і коментарях. Напиши `docs/sound-model.md` і додай його в `docs` домену.
- Чесний `basis` тут здебільшого `estimate` (рівні міксу) або `calibrated` (`loudness-trim.ts`, `gear-trim.ts` зі скриптами `calibrate.ts`, `calibrate-gears.ts`). Закони — лише кінематика порядків, фільтри, довжини труб.

### 4. `gearboxes` — коробки й трансмісія

- Записи: `gearboxes/*` (23), `drive-cars`, `automatic-cars`, `cvt-cars`, `hybrid-cars`, `bikes`. Код: `src/drivetrain` без файлів `drivetrains` і `sound`, `src/gearbox-designer`, чотири навантаження в `src/vehicle`. Найбільше: `control/automatic.ts` (38), `elements.ts` (26), `gearbox-designer/constraints.ts` (22), `control/ths.ts` (19), `tooth-lab.ts` (18).
- Документи: `docs/gearbox-model.md` (907), `docs/research/gearboxes.md`, `verifyNote` кожного запису.
- 1243 з 1458 цифр — опис компоновки `layout.desc`: зубці, модулі, зсуви. Опубліковано здебільшого лише передаточне число, тож `published.ratios` — з документа, а зубці — `derived` (`from: ["published.ratios"]`, `by: "gearboxes/tooth-pick"`). Опубліковані зубці — з документа поіменно.
- `src/gearbox-designer/reconstructed.ts` читає `unverified.includes('teeth')`: слово має лишитися або код має читати шлях.
- Найбільший код. Якщо забагато для одного, поділи за файлами `src/drivetrain/**` і `src/gearbox-designer/**`: файл `sources/models/gearboxes.jsonl` тоді веде один із двох.

### 5. `drivetrains` — приводи й повний привід

- Записи: `awd-cars`, `drivelines`, статті `src/data/drive-layouts`. Код: `src/drive-layout`, файли `src/drivetrain/*`, названі в домені, і п'ять `control/*`.
- Документи: `docs/drivetrain-layout-model.md` (1272), `docs/research/drivetrains.md`, `docs/research/awd-layouts.md`.
- `driveline-record.ts` перейменовує шляхи `unverified`, коли переводить `DriveCar` і `AwdCar` в один опис. Пороги муфт — спільна оцінка `DECOUPLE_ESTIMATE`: одна на всі авто, тож `common` або той самий `by`.
- Статті приводів мають власні списки джерел (`article.sources`): вид `articles/drive-layouts`.

### 6. `suspension` — підвіска, кермо, шасі

- Записи: `suspensions/*` (24), `chassis/*` (5), `steering-examples` (2). Код: `src/suspension`, `src/suspension-designer`; найбільше `templates/solid-axle.ts` (26), `moose.ts` (17), `constraints.ts` (14).
- Документи: `docs/suspension-model.md` (1173), `docs/research/suspensions.md`; тека `research`.
- 3180 цифр — повні дизайни: у кожному авто поля всіх компоновок, навіть тих, яких воно не має (верхній важіль на стійці). Почни з `applies` у файлі домену: дає число лише те поле, яке показує `controls.ts` для цієї осі. Далі `common` для типової геометрії шаблонів. Виміряні точки є лише в JTEKT.
- `ex.unverified.includes('gear')` у `steering-cars.ts` вирішує, чи показувати авто в сцені керма. `COMPLIANCE_ILLUSTRATIVE` — `calibrated` на частку GM do Brasil.

### 7. `vehicle` — авто, коло, опір руху

- Записи: `cars` (21), `electric-cars`, `surfaces`. Код: `src/vehicle` без шин, навантажень коробок і `brake-share.ts`; `src/car-designer`.
- Документи: `docs/vehicle-model.md` (551); теки press, adac, nhtsa, epa, transport-canada.
- **Пильнуй `published.vmaxKmh`**: `roadLoadCoeffs` і `scenario.ts` беруть опір руху за тим, чи є `published.vmaxKmh` або `published.vmaxLimited` в `unverified`. Стан цих полів має лишитися тим самим, інакше зміниться опір, коло й звук. Після переходу запусти `node scripts/calibrate-road-load.ts`: `road-load-trim.ts` не має змінитися.
- `roadLoad.a/b/c` — рядок EPA, документ уже є. `mount.*` — `derived` або `estimate` (де в авто стоїть двигун), `dimensions.profile`, `packaging.*` — здебільшого виміри по фото: `estimate`.
- Записи авто читають усі розділи, тож зміни в `CarRecord` не роби, лише `sources`, `secondary`, `unverified`.

### 8. `tyres` — шини

- Запис один: `tyres` (`src/vehicle/tyre-data.ts`). Код: дев'ять файлів `src/vehicle/tyre*.ts` і `car-tyre.ts`.
- Документи: `docs/research/tyres.md`, `docs/suspension-model.md` і `docs/vehicle-model.md` (глави про шини); `software/chrono-*`, тека `tyres`.
- 592 цифри — це здебільшого коефіцієнти двох файлів Chrono та чотири набори з них. Не пиши їх поіменно: факт на `MF_185_80R14`, `SEDAN_PAC02`, `TYRE_FILES` із `checked` на тест, що звіряє їх із `tests/fixtures/chrono-tyres` (`tests/suspension-tyre.test.ts`). `semi` і `slick` — похідні: `derived` від цих наборів.
- Найменший домен; якщо лишиться час, його агент може взяти `lubrication`.

### 9. `lubrication` — мащення, охолодження й системи

- Записи: `sump-cars` (8, по одному полю `well`). Код: `src/lubrication` (найбільше `constants.ts`, 35), `src/systems` (`thermal.ts` 20, `sump.ts` 17, `fuel.ts` і `oil.ts` по 14), `src/designer/{systems,lubrication,lubrication-figures}.ts`.
- Документи: `docs/lubrication-model.md` (128), `docs/engine-systems-model.md` (168).
- Сталі картера калібруються лише глобально, цілі — в `tests/lubrication-run.test.ts`, скрипт `sump-table.ts`: `calibrated` із `data` і `script`. Фактів про оливу двигунів (`systems` у каталозі) не чіпай: вони належать `engines`.

## Гальма після інших гілок

Готове для гальм стосується того, що є в `lane/provenance`: злито `lane/fa-brakes` і `lane/sources`. Гілки `lane/fx-brakes`, `lane/br-*`, `next-brakes` писалися раніше. Коли їх зливати:

1. У записах і статтях бери їхні значення, але без їхніх `sources`, `secondary` й `unverified`.
2. `node scripts/sources.ts write` назве цифри й файли, що стали без походження. Дай кожній документ або `state`, новим сталим — мітку й запис.
3. `baseline brakes` запускай, лише якщо це справді неможливо відразу: він знову дозволяє борг.

Те саме стосується будь-якої старшої гілки з новими записами чи формулами.
