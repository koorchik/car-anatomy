// English for the page shell and what every page shares, the parts of the 3D models among it: Ukrainian source text to
// English. It comes with t() on every page; the engine pages' own text is in engine-ui.ts.
export const UI_EN: Record<string, string> = {
  'Інтерактивна база знань про будову автомобіля: ціле авто в рентгені, двигуни, коробки передач і підвіски в 3D. Моделі можна крутити, заводити й слухати, а в конструкторах зібрати власні.': 'An interactive guide to how cars work: the whole car in X-ray, engines, transmissions and suspensions in 3D. Rotate, start and listen to the models, and build your own in the designers.',
  // Page shell (src/shell/skeleton.ts)
  'Тривимірна модель. Перетягуй, щоб обертати, коліщатком наближай.': '3D model. Drag to rotate, scroll to zoom.',
  'Тривимірна модель: {name}. Перетягуй, щоб обертати, коліщатком наближай.': '3D model: {name}. Drag to rotate, scroll to zoom.',
  'Головна': 'Home',
  'готуємо': 'coming soon',
  'Показники': 'Performance',
  'Показати в «Показниках»': 'Show in Performance',
  'Про двигун': 'About the engine',
  'Вигляд': 'View',
  'Двигун': 'Engine',
  'Рентген': 'X-ray',
  'Механізм': 'Mechanism',
  'Швидкість': 'Speed',
  'Повільно': 'Slow',
  'Наочно': 'Visual',
  'Реально': 'Real',
  'Перетягни модель, щоб покрутити': 'Drag the model to rotate it',
  // The arrows at the edges of a dash that scrolls sideways (src/shell/dash-edges.ts)
  'Далі на панелі приладів': 'More of the dashboard',
  'Назад на панелі приладів': 'Back along the dashboard',
  'Наведи на деталь, щоб побачити назву, клацни, щоб дізнатись більше': 'Hover over a part to see its name, click to learn more',
  'У межах однієї сторінки всі двигуни показано в однаковому масштабі': 'All engines on one page are shown at the same scale',
  'Сховати': 'Hide',
  'Закрити': 'Close',
  'Закрити картку деталі': 'Close the part’s card',
  'Усі двигуни': 'All engines',
  'Знайти в таблиці': 'Search the table',
  'Групи таблиці': 'Groups of the table',
  'За запитом «{query}» нічого немає.': 'Nothing matches “{query}”.',
  'Показати всі': 'Show all',
  'Знайдено: {n}': 'Found: {n}',
  'Ця сторінка показує двигуни у 3D, а браузер не зміг увімкнути WebGL. Спробуй увімкнути апаратне прискорення або відкрий сторінку в іншому браузері.': 'This page shows engines in 3D, but the browser could not turn on WebGL. Try enabling hardware acceleration or open the page in another browser.',
  '{cm} см': '{cm} cm',
  'Торкнись будь-якої деталі, щоб дізнатися, що це': 'Tap any part to find out what it is',
  'Наведи на будь-яку деталь, щоб побачити її назву. Клацни, щоб дізнатися, що вона робить': 'Hover over any part to see its name. Click to find out what it does',
  'клацни, щоб дізнатись більше': 'click to learn more',
  'усі клавіші': 'all keys',

  // The shared layout's regions (src/shell/title-block.ts, nav.ts, catalogue-table.ts, app.ts): the title block, the
  // navigation, the table 'All …' and the loading of a section
  'Відкрий вузол нижче': 'Open one of its parts below',
  '{all}: {count}': '{all}: {count}',
  '{section}: {prev} і {next}': '{section}: {prev} and {next}',
  'Реальні приклади': 'Real examples',
  'ще {n} ▾': '{n} more ▾',
  'згорнути ▴': 'show less ▴',
  '✎ Змінити в конструкторі': '✎ Edit in the designer',
  'Режим': 'Mode',
  'Демонстрації': 'Demonstrations',
  'Попередній або наступний режим': 'Previous or next mode',
  '{title}. Анатомія авто': '{title}. Car Anatomy',
  'Завантажую…': 'Loading…',
  'Не вдалося завантажити розділ': 'Could not load the section',
  'Не вдалося завантажити цю частину сторінки': 'Could not load this part of the page',
  'Головна сторінка не завантажилася': 'The home page did not load',
  'Перевір з’єднання й спробуй ще раз або відкрий іншу сторінку:': 'Check the connection and try again, or open another page:',
  'Налаштувати': 'Setup',
  'Параметри': 'Parameters',

  // The actions every designer shares (src/i18n/designer-actions.ts), and the engine's modes on the designer's page
  'Почати з': 'Start from',
  'Випадковий': 'Random',
  'Скинути': 'Reset',
  'Копіювати посилання': 'Copy link',
  'Посилання скопійовано': 'Link copied',
  'Скопіюй з адресного рядка': 'Copy it from the address bar',
  'Зафіксувати для порівняння': 'Save for comparison',
  'Прибрати порівняння': 'Remove comparison',
  'На стенді': 'On the dyno',

  // Menu, keys, time and the lost address (src/shell/menu-model.ts, key-help.ts, time.ts, not-found.ts)
  // A designer on a phone (src/shell/params-sheet.ts)
  'Змінити параметри': 'Change parameters',
  'Параметри на весь екран': 'Parameters over the whole screen',
  'Параметри на пів екрана': 'Parameters over half the screen',
  // The first view in the car section, whichever of its pages the visitor opens first.
  'Сторінки розділу': 'Section pages',
  // The steps of the route and the way back to one (src/shell/how-steps.ts)
  'На авто: {car} · ціле авто': 'In the car: {car} · whole car',
  'Клавіші': 'Keys',
  'На кожній сторінці': 'On every page',
  'Пробіл': 'Space',
  'Наступний вигляд': 'Next view',
  'Усі клавіші': 'All keys',
  'Уповільнення': 'Slow motion',
  '{s} с': '{s} s',
  'Такої сторінки немає': 'There is no such page',
  'Цей розділ ще готуємо': 'This section is still in the works',
  'Такої сторінки немає. Анатомія авто': 'There is no such page. Car Anatomy',
  'Цей розділ ще готуємо. Анатомія авто': 'This section is still in the works. Car Anatomy',
  'Сторінки цього розділу ще не готові. Поки що можна подивитися інші:': 'The pages of this section are not ready yet. Meanwhile, have a look at the others:',
  'За цією адресою нічого немає: можливо, посилання застаріло або в ньому помилка. Ось що є на сайті:': 'There is nothing at this address: the link may be out of date or mistyped. Here is what the site has:',

  // What kind of model the site shows (src/shell/model-note.ts): the line under every panel's head and the head of its card,
  // whose text is in home.ts
  'Модель, а не копія.': 'A model, not a replica.',
  'Розрахункова модель механізму: розміри й цифри з даних виробника, форма деталей схематична.': 'A computational model of the mechanism: dimensions and figures from manufacturer data, schematic part shapes.',
  'Що це за модель': 'What kind of model this is',
  'Як і все на сайті, це розрахункова модель, а не копія конкретного авто: вона будується з кількох ключових розмірів, звірена з цифрами виробника, а форма деталей схематична.':
    'Like everything on the site, this is a computational model, not a replica of a particular car: it is built from a few key dimensions and checked against the manufacturer’s figures, and the shapes of its parts are schematic.',
  'Як влаштовані моделі на сайті': 'How the models on this site work',

  // Parts of the 3D model (parts-info.ts)
  'Шатун': 'Connecting rod',
  'Впускний клапан': 'Intake valve',
  'Випускний клапан': 'Exhaust valve',
  'Маховик': 'Flywheel',
  'Патрубок наддуву': 'Charge pipe',
  'Ротор': 'Rotor',

  // The menu (src/shell/skeleton.ts)
  // Part cards of the dyno and the valve gear (src/scene/parts-info.ts)
  'Гальмо стенда': 'Dyno absorber',
  'Фазообертач': 'Cam phaser',
  // Car names of the suspension pages that other sections link to (src/data/suspension-links.ts, loaded by the shell)
  // A car of the shell's car list and its engine (src/data/cars/luaz-969m.ts, src/data/design-engines.ts)
  'ЛуАЗ-969М': 'LuAZ-969M',
  'МеМЗ-969А': 'MeMZ-969A',
  // The shared regions under and over the stage (src/shell/tool-row.ts, time.ts, status-cards.ts, demos.ts)
  'Розібрати': 'Take apart',
  'Інструменти': 'Tools',
  'Тут модель стоїть': 'The model stands still here',
  'Двигун ледь крутиться, і звук такий самий повільний': 'The engine barely turns, and its sound is as slow',
  'Сповільнено лише картинку, щоб устежити оком': 'Only the picture is slowed, so the eye can follow',
  'Усе сповільнено настільки, щоб устежити оком': 'Everything is slowed enough for the eye to follow',
  'Після запуску двигуна швидкість буде справжня': 'True speed once the engine is started',
  'Справжня швидкість, нічого не сповільнено': 'The true speed, nothing is slowed',
  'Уся модель, як на сповільненому відео': 'The whole model, as in a slow-motion video',
  'На цій сторінці цього режиму немає': 'This page has no such mode',
  '{name} · ще {count}': '{name} · {count} more',
  '{n} з {count}': '{n} of {count}',
  'Демонстрації: {count}': 'Demonstrations: {count}',
  '{count} крок': '{count} step',
  '{count} кроки': '{count} steps',
  '{count} кроків': '{count} steps',
  'Назад': 'Back',
  'Ще раз': 'Again',
  'Далі': 'Next',
  'Попередній або наступний крок': 'Previous or next step',
  // The dash's shared widgets (src/ui/widgets/: action-column.ts, gear-selector.ts, pedal.ts, speedo.ts)
  'Газ': 'Gas',
  'Педаль газу': 'Gas pedal',
  'тисни й тримай': 'press and hold',
  'Утримувати': 'Hold',
  'Вимкнути звук': 'Mute',
  'Гучність': 'Volume',

  // Cards of the glass body shell, which most sections show (src/scene/car/body-parts.ts)
  'с. {pages}': 'p. {pages}',
};
