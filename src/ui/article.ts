// The knowledge panel: figures, explanation, and charts computed from the engine's own geometry.

import { CAR_LIST } from '../data/cars.ts';
import { ENGINES, engineFacts } from '../data/engines.ts';
import { assumedSystems, oilMark, type SystemKey } from '../data/stated-systems.ts';
import { GEARBOX_PAGE_NAMES, gearboxPageOf } from '../data/gearbox-names.ts';
import { SUSPENSION_CAR_LINKS } from '../data/suspension-links.ts';
import type { EngineFacts } from '../designer/catalogue.ts';
import { ALL_LAYERS, BalanceForces, atRpm, massesOf, roughly } from '../engine/balance-forces.ts';
import { COOLING_NAMES, FUEL_SYSTEM_NAMES } from '../designer/systems.ts';
import { SUMP_NAMES } from '../designer/lubrication.ts';
import { torqueCurve } from '../engine/cycle-torque.ts';
import { groupIntervals, type BalanceReport, type Engine } from '../engine/kinematics.ts';
import { ASPIRATION_NAMES, VALVETRAIN_NAMES } from '../data/engine-names.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { balanceLeft } from '../engine/vibration.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { pageShown } from '../shell/registry.ts';
import { carLinks, carsWithEngine, pageIndex } from '../vehicle/links.ts';
import { VALVETRAIN_FIELD_NAMES, valvetrainArticleHtml, valvetrainFigures } from './valvetrain-article.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Collapses a list of gaps to its repeating pattern, e.g. 150, 90. */
export const intervalPattern = (values: number[]): string => {
  const rounded = values.map((v) => Math.round(v * 10) / 10);
  for (let size = 1; size <= rounded.length; size++) {
    if (rounded.length % size !== 0) continue;
    const head = rounded.slice(0, size);
    if (rounded.every((v, i) => v === head[i % size])) return head.map((v) => `${num(v, v % 1 ? 1 : 0)}°`).join(', ');
  }
  return rounded.map((v) => `${v}°`).join(', ');
};

/** One rotor's chamber: the maker's figure where the facts have it, for makers round it their own way. */
const chamberCc = (engine: Engine): number => engineFacts(engine.spec.id)?.chamberCc ?? engine.displacementCc / engine.spec.cylinders;

/** The sump and its oil, saying when nobody published the capacity or its source is not the maker's. */
function oilText(s: EngineSpec): string {
  const { sump, oilL } = s.systems!;
  const text = { kind: SUMP_NAMES[sump], litres: num(oilL, oilL % 1 ? (Number.isInteger(oilL * 10) ? 1 : 2) : 0) };
  const mark = engineFacts(s.id) ? oilMark(s.id) : 'sourced';
  if (mark === 'estimate') return t('{kind}, {litres} л оливи (оцінка за об’ємом двигуна)', text);
  return mark === 'unverified' ? t('{kind}, {litres} л оливи (не звірено)', text) : t('{kind}, {litres} л оливи', text);
}

export const figures = (engine: Engine): Array<[string, string]> => {
  const s = engine.spec;
  const rows: Array<[string, string]> = [];
  rows.push([t('Об’єм'), t('{value} л', { value: num(engine.displacementCc / 1000, 1) })]);
  if (engine.isRotary) {
    rows.push([t('Секцій'), t('{count}, по {cc} см³', { count: s.cylinders, cc: num(chamberCc(engine)) })]);
    rows.push([t('Спалахів за оберт вала'), String(s.cylinders)]);
  } else {
    rows.push([t('Діаметр і хід'), t('{bore} × {stroke} мм', { bore: num(s.bore, s.bore % 1 ? 1 : 0), stroke: num(s.stroke, s.stroke % 1 ? 1 : 0) })]);
    rows.push([t('Порядок запалювання'), s.firingOrder.join('-')]);
    rows.push([t('Спалах кожні'), intervalPattern(engine.intervals)]);
    if (s.exhaust.groups.length > 1 && s.exhaust.groups[0]!.length > 1) {
      rows.push([t('Спалахи в одному випуску'), intervalPattern(groupIntervals(engine, s.exhaust.groups[0]!))]);
    }
    rows.push([t('Шатунних шийок'), String(engine.throws.length)]);
    rows.push([t('Клапани'), `${s.valvesPerCyl * s.cylinders}, ${engineFacts(s.id)?.sideValve ? t('у блоці збоку від циліндрів') : VALVETRAIN_NAMES[s.valvetrain]}`]);
  }
  rows.push([t('Ступінь стиснення'), `${num(s.compression, s.compression % 1 ? 1 : 0)} : 1`]);
  rows.push([t('Живлення'), s.fuel === 'diesel' ? t('дизель, {aspiration}', { aspiration: ASPIRATION_NAMES[s.aspiration] }) : t('бензин, {aspiration}', { aspiration: ASPIRATION_NAMES[s.aspiration] })]);
  if (s.systems) rows.push([t('Подача палива'), FUEL_SYSTEM_NAMES[s.systems.fuelSystem]], [t('Охолодження'), COOLING_NAMES[s.systems.cooling]]);
  if (s.systems) rows.push([t('Мащення'), oilText(s)]);
  const limit = { rpm: num(s.redlineRpm) };
  rows.push([t('Межа обертів'), engineFacts(s.id)?.unverified.includes('redline') ? t('{rpm} об/хв, оцінка', limit) : t('{rpm} об/хв', limit)]);
  rows.push(...valvetrainFigures(engine));
  return rows;
};

/** The gearbox row: the gearbox of each car with this engine, when its page can be opened (the whole-car plan's cross links). */
const gearboxRows = (s: EngineSpec): string => {
  // A variant's address (page/variant) opens with its page.
  const pages = pageIndex({ gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!) });
  return carsWithEngine(s.id, CAR_LIST)
    .flatMap((car) =>
      carLinks({ ...car, gearbox: gearboxPageOf(car) }, pages)
        .filter((link) => link.section === 'gearboxes')
        .map((link) => `<div><dt>${t('Коробка')}</dt><dd><a class="sibling" href="${link.href}">${escapeHtml(GEARBOX_PAGE_NAMES[link.target] ?? link.target)}</a>, ${escapeHtml(car.name)}</dd></div>`),
    )
    .join('');
};

/** A suspension page's name as the engine article links it; the same words as the suspension pages' own. */
const suspensionName = (page: string): string =>
  page === 'macpherson' ? t('Стійка Макферсон') : page === 'double-wishbone' ? t('Подвійні поперечні важелі') : page === 'multilink' ? t('Багаторичажна підвіска')
    : page === 'trailing-arm' ? t('Поздовжні важелі') : page === 'semi-trailing' ? t('Косі важелі') : page === 'swing-axle' ? t('Хитний міст') : page === 'twist-beam' ? t('Скручувана балка') : page;

/** The suspension row: each car with this engine on a suspension page that can be opened (suspensions plan, real cars). */
const suspensionRows = (s: EngineSpec): string =>
  SUSPENSION_CAR_LINKS.filter((link) => link.engine === s.id && pageShown('suspensions', link.page))
    .map(
      (link) =>
        `<div><dt>${t('Підвіска')}</dt><dd><a class="sibling" href="#/suspensions/${link.page}/${link.car}">${escapeHtml(suspensionName(link.page))}</a> ${link.end === 'F' ? t('спереду') : t('ззаду')}, ${escapeHtml(link.name)}</dd></div>`,
    )
    .join('');

const BAL_LABELS: Array<[keyof BalanceReport, string, string]> = [
  ['force1', t('Сила, 1-й порядок'), t('Трусить двигун з частотою обертів')],
  ['force2', t('Сила, 2-й порядок'), t('Трусить удвічі частіше за оберти')],
  ['couple1', t('Момент, 1-й порядок'), t('Гойдає двигун навколо його центра')],
  ['couple2', t('Момент, 2-й порядок'), t('Гойдає двигун удвічі частіше')],
];

/** The forces in newtons at the rev limit, and the way to the arrows on the model. */
const forcesAtRedline = (engine: Engine): string => {
  const bf = new BalanceForces(engine, massesOf(engine.spec));
  const rpm = engine.spec.redlineRpm;
  const n = (perOmega2: number): string => num(roughly(atRpm(perOmega2, rpm)));
  const left = bf.left();
  const peak = bf.peaks(ALL_LAYERS);
  const force = left.includes('force1') || left.includes('force2');
  const couple = left.includes('couple1') || left.includes('couple2');
  // What the model leaves, not what reaches the mounts: a real engine may have a balance shaft that the spec does not carry.
  const after = bf.shafts.length ? t('після противаг колінвала й балансирних валів') : t('після противаг колінвала');
  const values = { rpm: num(rpm), piston: n(bf.pistonPeak), force: n(peak.force), couple: n(peak.couple), after };
  const text = engine.isRotary
    ? t('На межі обертів ({rpm} об/хв) кожен ротор тягне вал убік із силою {force} Н.', { rpm: num(rpm), force: n(bf.primary) })
    : force && couple
      ? t('На межі обертів ({rpm} об/хв) сила інерції одного поршня сягає {piston} Н, а {after} лишається до {force} Н сили й {couple} Н·м моменту.', values)
      : force
        ? t('На межі обертів ({rpm} об/хв) сила інерції одного поршня сягає {piston} Н, а {after} лишається до {force} Н сили.', values)
        : couple
          ? t('На межі обертів ({rpm} об/хв) сила інерції одного поршня сягає {piston} Н, а {after} лишається до {couple} Н·м моменту.', values)
          : bf.higherLeft()
            ? t('На межі обертів ({rpm} об/хв) сила інерції одного поршня сягає {piston} Н, а {after} 1-й і 2-й порядки гасять одне одного. Лишаються лише слабкі вищі порядки, до {force} Н.', values)
            : t('На межі обертів ({rpm} об/хв) сила інерції одного поршня сягає {piston} Н, але {after} всі вони гасять одна одну.', values);
  // The card's force polygon shows what the bars and figures only state: which forces cancel and which are left.
  const polygon = engine.isRotary
    ? ''
    : ` ${t('Чому так, видно в картці сил поруч із моделлю: многокутник складає сили голова до хвоста й замикається лише там, де вони гасять одна одну, а слово під ним каже, як хитає двигун те, що лишилось.')}`;
  return `<p>${text}${polygon} <button type="button" class="btn forces-show" data-show-forces>${t('Показати сили на моделі й на схемі')}</button></p>`;
};

const balanceChart = (engine: Engine): string => {
  if (engine.isRotary) {
    return `<p class="note">${t('Ротор обертається, а не рухається туди-сюди, і зрівноважується противагами на ексцентриковому валу. Вільних сил майже немає, тому тут графіка немає.')}</p>${forcesAtRedline(engine)}`;
  }
  const b = balanceLeft(engine);
  const counted = engine.spec.tuning?.balanceShafts ?? 0;
  const shafts = counted === 2 ? ` ${t('Балансирні вали тут теж враховано.')}` : counted === 1 ? ` ${t('Балансирний вал тут теж враховано.')}` : engineFacts(engine.spec.id)?.balancerNotDrawn ? ` ${t('Справжній двигун має ще балансирний вал, якого тут не враховано, тож трусить він менше.')}` : '';
  const max = 3;
  const rows = BAL_LABELS.map(([key, name, hint]) => {
    const value = b[key];
    const zero = value < 0.01;
    const width = Math.min(100, (value / max) * 100);
    return `<div class="bar-row" title="${hint}">
      <span class="bar-name">${name}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${width.toFixed(1)}%"></span></span>
      <span class="bar-value">${zero ? '0' : num(value, 2)}</span>
    </div>`;
  }).join('');
  return `<div class="bars">${rows}</div>
    <p class="note">${t('Пораховано з геометрії цього двигуна. Одиниця: сила інерції одного поршня. Моменти поділено ще й на відстань між циліндрами. Частину першого порядку, яку можуть прибрати противаги колінвала, вже вилучено.')}${shafts}</p>
    ${forcesAtRedline(engine)}`;
};

const torqueSvg = (engine: Engine): string => {
  const curve = torqueCurve(engine, engineFacts(engine.spec.id)?.torqueNm ?? null);
  const w = 340;
  const h = 96;
  const pad = { l: 2, r: 2, t: 8, b: 16 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  let min = -1;
  let max = 2;
  for (let i = 0; i < curve.length; i++) {
    min = Math.min(min, curve[i]!);
    max = Math.max(max, curve[i]!);
  }
  const y = (v: number): number => pad.t + plotH - ((v - min) / (max - min)) * plotH;
  const x = (i: number): number => pad.l + (i / (curve.length - 1)) * plotW;
  const points: string[] = [];
  for (let i = 0; i < curve.length; i++) points.push(`${x(i).toFixed(1)},${y(curve[i]!).toFixed(1)}`);
  const zero = y(0);
  const mean = y(1);
  const cycleLabel = engine.isRotary ? t('1080° вала') : t('720° вала');
  return `<svg viewBox="0 0 ${w} ${h}" class="torque-chart" role="img" aria-label="${t('Обертальний момент за цикл. Найбільше значення {max} середнього, найменше {min}.', { max: num(Math.max(...curve), 1), min: num(Math.min(...curve), 1) })}">
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${zero}" y2="${zero}" class="axis" />
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${mean}" y2="${mean}" class="grid-dash" />
    <polyline points="${points.join(' ')}" class="torque-line" />
    <text x="${w - pad.r}" y="${mean - 4}" text-anchor="end" class="chart-label">${t('середнє')}</text>
    <text x="${pad.l}" y="${zero - 4}" class="chart-label">0</text>
    <text x="${pad.l}" y="${h - 3}" class="chart-label">0°</text>
    <text x="${w - pad.r}" y="${h - 3}" text-anchor="end" class="chart-label">${cycleLabel}</text>
  </svg>
  <p class="note">${t('Момент на валу за цикл, відносно середнього: пік {peak}, мінімум {min}. Повний газ, спрощена модель тиску в камері, без інерції поршнів. Що рівніша лінія, то легший маховик потрібен двигуну.', { peak: num(Math.max(...curve), 1), min: num(Math.min(...curve), 1) })}</p>`;
};

const list = (items: string[]): string => items.map((t) => `<li>${escapeHtml(t)}</li>`).join('');

export const siblingsOf = (spec: EngineSpec): EngineSpec[] => ENGINES.filter((e) => e.cylinders === spec.cylinders && e.id !== spec.id.split('/')[0]);

export const FIELD_NAMES: Record<string, string> = {
  intakeDuration: t('тривалість впуску'), bore: t('діаметр'), stroke: t('хід'), compression: t('ступінь стиснення'), rodLength: t('довжину шатуна'), valvesPerCyl: t('кількість клапанів'),
  valvetrain: t('привод клапанів'), charger: t('тип наддуву'), boostBar: t('тиск наддуву'), directInjection: t('тип упорскування'), blockMaterial: t('матеріал блока'),
  fuel: t('паливо'), years: t('роки випуску'), redline: t('межу обертів'), idle: t('холостий хід'), powerHp: t('потужність'), powerRpm: t('оберти потужності'), torqueNm: t('момент'), torqueRpm: t('оберти моменту'),
  firingOrder: t('порядок запалювання'), numbering: t('нумерацію циліндрів'), veeAngle: t('кут розвалу'), firingIntervals: t('інтервали спалахів'), exhaust: t('характер вихлопу'),
  rotorR: t('радіус ротора'), rotorE: t('ексцентриситет'), rotorWidth: t('ширину ротора'),
  fuelSystem: t('систему живлення'), cooling: t('тип охолодження'), oilCooler: t('оливний радіатор'), pistonJets: t('охолодження поршнів оливою'), sparkPlugs: t('кількість свічок'), ignition: t('систему запалювання'), glowPlugs: t('свічки розжарювання'), oilPump: t('привід оливного насоса'), oilFilter: t('оливний фільтр'),
  sump: t('тип мащення'), oilL: t('об’єм оливи'),
  flywheelKg: t('масу маховика'), engineCode: t('код двигуна'),
  ...VALVETRAIN_FIELD_NAMES,
};

/** The same hardware in the nominative, for the list of what was taken as typical. */
const ASSUMED_NAMES: Partial<Record<SystemKey, string>> = {
  ignition: t('система запалювання'), sparkPlugs: t('кількість свічок'), oilCooler: t('оливний радіатор'), pistonJets: t('форсунки, що охолоджують поршні'), oilPump: t('привід оливного насоса'),
};

/** What this engine's exhaust is set to, in words, so the difference between engines of a page can be read as well as heard. */
function voiceText(s: EngineSpec): string {
  const open = s.exhaust.open;
  const silencer = open < 0.25 ? t('тихий дорожній випуск') : open < 0.45 ? t('звичайний дорожній випуск') : open < 0.7 ? t('спортивний випуск') : t('майже прямий гоночний випуск');
  const parts = [silencer];
  const turbo = s.aspiration === 'turbo' || s.aspiration === 'twin-turbo' || s.aspiration === 'quad-turbo';
  if (turbo) parts.push(s.turboWhine >= 0.8 ? t('гучний свист турбіни') : s.turboWhine >= 0.3 ? t('чутний свист турбіни') : t('свист турбіни ледь чутний'));
  if (turbo && s.fuel !== 'diesel') parts.push(s.blowoff >= 0.8 ? t('скид тиску в атмосферу') : s.blowoff > 0 ? t('тихий скид тиску') : t('скид тиску назад у впуск, без пшику'));
  // Two manifolds into one turbine are apart only as far as the turbine.
  if (s.exhaust.groups.length > 1) parts.push(s.aspiration === 'turbo' && s.layout.kind !== 'inline' ? t('випускні колектори рядів сходяться в одній турбіні') : t('випускні групи розділені'));
  if (s.fuel !== 'diesel') parts.push(s.pops >= 0.7 ? t('часті прострели') : s.pops >= 0.3 ? t('заводські прострели у спортивному режимі') : s.pops > 0 ? t('зрідка хлопки на скиданні газу') : t('без прострелів'));
  return t('Голос: {parts}.', { parts: parts.join(', ') });
}

/** The block about this exact engine, with the real figures it's compared against. */
const VOICE_EVIDENCE: Record<EngineFacts['voiceEvidence'], string> = {
  sourced: t('Свист, скид тиску й прострели взято з оглядів цього авто.'),
  pops: t('Прострели взято зі слів виробника. Про свист і скид тиску окремих свідчень не знайшлося, тому для них узято тихе значення, типове для заводського авто.'),
  owner: t('Свист, скид тиску й прострели взято зі слів власника цього авто.'),
  estimate: t('Свист, скид тиску й прострели оцінено за типом двигуна: окремих оглядів про це не знайшлося.'),
  default: t('Окремих свідчень про свист, скид тиску й прострели не знайшлося, тому взято тихе значення, типове для заводського авто.'),
};

function factsHtml(facts: EngineFacts, voice: string, rotary: boolean, assumed: string[]): string {
  const line = [facts.cars.join(', '), facts.years, facts.engineCode].filter(Boolean).join('; ');
  const figure = (value: number | null, unit: string, rpm: number | null): string =>
    value === null ? '' : rpm === null ? `${num(value)} ${unit}` : t('{value} {unit} при {rpm} об/хв', { value: num(value), unit, rpm: num(rpm) });
  const figures = [figure(facts.powerHp, t('к.с.'), facts.powerRpm), figure(facts.torqueNm, t('Н·м'), facts.torqueRpm)].filter(Boolean).join(', ');
  const about = [line, t('Заводські дані: {figures}', { figures })].filter(Boolean).join('. ');
  // Most rods come from the layout's usual ratio, so one sentence says it rather than a field in every list.
  const rod = rotary || facts.rodLengthSourced ? '' : ` ${t('Довжину шатуна оцінено за типовим для цієї компоновки відношенням до ходу.')}`;
  const unknown = facts.unverified.filter((f) => rod === '' || f !== 'rodLength').map((f) => FIELD_NAMES[f]).filter(Boolean);
  const verify = unknown.length || rod ? `<p class="verify">${unknown.length ? t('Не вдалося звірити з першоджерелом: {fields}.', { fields: unknown.join(', ') }) : ''}${rod}</p>` : '';
  const typical = assumed.length ? `<p class="verify">${t('У джерелах цього немає, тож узято типове для такого двигуна: {fields}.', { fields: assumed.join(', ') })}</p>` : '';
  const sources = facts.sources.length
    ? `<p class="note small">${t('Джерела: {links}', { links: facts.sources.slice(0, 5).map((url, i) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') })}</p>`
    : '';
  return `<h3>${escapeHtml(facts.name)}</h3>
    ${facts.note ? `<p>${escapeHtml(facts.note)}</p>` : ''}
    ${facts.sideValve ? `<p class="note">${t('Такої головки сайт поки не малює: модель показує замість неї головку зі штангами, а канали в розрахунку звужено, щоб потужність збіглася зі справжньою.')}</p>` : ''}
    ${facts.sumpNote ? `<p class="note">${escapeHtml(facts.sumpNote)}</p>` : ''}
    <p>${escapeHtml(voice)} <span class="note small">${VOICE_EVIDENCE[facts.voiceEvidence]}</span></p>
    <p class="note">${escapeHtml(about)}.</p>${verify}${typical}${sources}`;
}

export function articleHtml(engine: Engine): string {
  const s = engine.spec;
  const a = s.article;
  const siblings = siblingsOf(s);
  const compare = siblings.length
    ? `<h3>${t('Порівняй звук')}</h3>
       <p class="note">${t('Двигун продовжить працювати на тих самих обертах.')}</p>
       <div class="sibling-list">${siblings.map((o) => `<a class="sibling" href="#/engines/${o.id}">${escapeHtml(o.title)}</a>`).join('')}</div>`
    : '';
  const verify = s.verifyNote ? `<p class="verify">${escapeHtml(s.verifyNote)}</p>` : '';
  const facts = engineFacts(s.id);
  const isVariant = s.id.includes('/');
  return `
    ${isVariant ? '' : `<p class="lead">${escapeHtml(a.lead)}</p>`}
    <dl class="figures">${figures(engine)
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`)
      .join('')}${gearboxRows(s)}${suspensionRows(s)}</dl>
    ${verify}
    ${engine.isRotary ? '' : `<p class="note">${t('{link}: як олива в піддоні поводиться на треку і чи дістане її насос.', { link: `<a class="sibling" href="#/sump/${s.id}">${t('Мащення на треку')}</a>` })}</p>`}
    ${facts ? factsHtml(facts, voiceText(s), engine.isRotary, assumedSystems(s).map((key) => ASSUMED_NAMES[key]!)) : ''}
    <p>${t('{link} і подивитись, що зміниться.', { link: `<a class="sibling" href="#/designer/from/${s.id}">${t('Відкрити цей двигун у конструкторі')}</a>` })}</p>
    ${valvetrainArticleHtml(engine)}
    ${isVariant ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2><p class="lead">${escapeHtml(a.lead)}</p>` : ''}
    <h3>${t('Як це влаштовано')}</h3>
    <p>${escapeHtml(a.how)}</p>
    <h3>${isVariant ? t('Чому так звучить ця компоновка') : t('Чому він так звучить')}</h3>
    <p>${escapeHtml(a.sound)}</p>
    ${compare}
    <h3>${t('Вібрації')}</h3>
    ${balanceChart(engine)}
    <h3>${t('Рівномірність моменту')}</h3>
    ${torqueSvg(engine)}
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(a.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(a.cons)}</ul></div>
    </div>
    <h3>${t('Де трапляється')}</h3>
    <ul class="cars">${list(a.cars)}</ul>
    <p class="note small">${t('Цифри наведено для двигуна {example}. Звук синтезовано з кута колінвала, без записів справжнього двигуна, тому це модель, а не запис.', { example: escapeHtml(s.example) })}</p>
  `;
}
