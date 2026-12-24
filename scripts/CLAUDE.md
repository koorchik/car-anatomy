# Скрипти

Скрипти виконує сам Node, тож правила синтаксису ті самі, що в корені. `<id>` — двигун каталогу, `[…]` — необов'язкове.

```sh
node scripts/calibrate.ts                     # перегенерувати src/audio/loudness-trim.ts
node scripts/calibrate-gears.ts               # перегенерувати src/audio/gear-trim.ts (завивання шестерень)
node scripts/calibrate-road-load.ts           # перегенерувати src/vehicle/road-load-trim.ts і друк опору авто
npm run render-audio [id...]                  # WAV у .tmp/audio і таблиця гучності
npm run render-audio -- --dyno <id...>        # WAV зі стенда: утримання, розгін, спуск
npm run render-audio -- --lap <авто...>       # WAV канонічного кола, як його грає сторінка оливи, і для порівняння з lock
node scripts/orders.ts <id> [об/хв] [газ]     # рівень кожного порядку обертів
node scripts/orders.ts <id> <об/хв> 1 --dyno  # порядки під навантаженням (--free: утримання педаллю)
node scripts/orders.ts <id> <об/хв> 1 --lap   # двигун на навантаженні кола з наддувом і свист турбіни
node scripts/page-voice.ts [авто]             # WAV голосу сторінок приводів у .tmp/audio: шини, мотори, стук люфту
node scripts/designer-table.ts                # модель конструктора проти заводських цифр
node scripts/burn-table.ts [id...]            # піковий тиск, детонація й іскра конструктора проти циклу в циліндрі
node scripts/cylinder-table.ts                # цикл у циліндрі проти джерел за обертами й час одного циклу
node scripts/load-hash.ts [частина id]        # хеш руху кожного навантаження за сталою програмою; --cost: час і байти на крок
node scripts/dyno-table.ts                    # кожен двигун на стенді: прив'язка, гальмо, турбіна
node scripts/gearbox-table.ts [id...]         # числа коробок із зубців, стани й несучі зачеплення
node scripts/sump-table.ts [id...]            # олива на треку: картер × шини × рівень оливи
node scripts/suspension-sweep.ts [damper=worn ride=-40 …]  # кінематика й чверть авто кута Макферсона в CSV у .tmp/
node scripts/suspension-templates.ts [upperAngleDeg=3 …]    # статичні числа й криві всіх незалежних шаблонів
node scripts/suspension-ride.ts [class=C speed=140 …]       # погана дорога ISO 8608 і стенд: частотна оцінка проти часу
node scripts/car-table.ts [id...]             # конструктор авто: донори проти заводських цифр, діагнози дивних заготовок
node scripts/coupling-table.ts [timeline|low|ramp]  # повний привід: таблиці «Хто перший», знижувальної ЛуАЗ і рампи для docs
node scripts/brake-table.ts                   # гальма проти вимірів: шлях, нагрів, рідина, тиск
node scripts/brake-heat.ts [car=… run=stops|descent|laps gear=3 pace=0.7 ducts=1 …]  # нагрів гальм авто: ряд зупинок, спуск, кола
node scripts/tyre-table.ts                    # типи шин проти кожного опублікованого тесту: виміряно, модель, смуга
node scripts/tyre-heat-table.ts [авто] [повітря дорога кіл]  # нагрів шин усіх типів за канонічні кола
node scripts/attack-table.ts [авто] [кіл]     # заїзд на час із теплом: п'ять типів шин у три дні
node scripts/limit-table.ts [частина назви…]   # скідпед конструктора за частками проти вільного авто й стоп зі 100 проти розділу «Гальма»; остання таблиця дає `ANTI_LOCK_HOLDS`: перевір її після зміни ABS
node scripts/snapshots.ts reference [--at next]  # еталонні знімки восьми сторінок двигунів у .tmp/snapshots
node scripts/snapshots.ts compare             # ті самі знімки поточного коду проти еталона
node scripts/nav-walk.ts --url <vite> [розділ…]   # кожен елемент і варіант каталогів: ItemNav на одній висоті, чипи у два рядки
node scripts/ux-walk.ts --port <свій> [екран…]    # контракт регіонів на всіх екранах (--url: запущений Vite)
node scripts/bundle-report.ts [--at <ref>]    # розмір кожного шматка й шляху до сторінок проти бюджету, воркет без кирилиці
node scripts/first-paint.ts --url <preview>   # повільний канал: коли видно першу картинку, назву, текст і 3D, і CLS
node scripts/sources.ts <що завгодно>         # звідки це: авто й поле, файл#символ, документ, процес; coverage, add, fact, state, write
```

## Обхід екранів і знімки

- Контракт регіонів на всіх екранах аудиту перевіряє `node scripts/ux-walk.ts --port <свій> [екран…]` поверх запущеного Vite (`--url`): знімки й зміст регіонів кладе в `.tmp/ux-walk/`. На комп'ютері він міряє й те, скільки проєкції моделі закрито назвою (`ux-model.ts`, не більше 5 %: рухома модель гойдається). `--tabs N` веде кілька вкладок одразу. Він же пробує кожен видимий елемент керування «пальцем» (`ux-reach.ts`): елемент під чужою областю чи за краєм екрана — помилка, а менший за 40 px — попередження. З `--pairs` він ходить між розділами за адресою, кожну впорядковану пару сторінок (каталог, конструктор, інструмент: `PAIR_SCREENS` у `scripts/ux-pairs.ts`), і звіряє прибуття зі свіжим завантаженням: висоту панелі приладів, низ обох панелей, верх рядка інструментів і назву правої панелі. Новий розділ додай у цей список, а після зміни того, що розділ бере в оболонки, запусти цей обхід.

`scripts/snapshots.ts` стоїть на `window.__engine.freeze`: він збирає сайт, знімає вісім сторінок двигунів на двох ширинах українською (`?lang=uk`, бо інакше мову дає оточення машини) і вимагає, щоб DOM збігся точно, а полотно відрізнялося не більше ніж у 0,05 % пікселів на ΔE понад 2. Етап оболонки знімає еталон до своїх змін (`reference --at <база>`) і порівнює після них (`compare`).
