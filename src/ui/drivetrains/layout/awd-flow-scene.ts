// The scene 'Power flow' of a page of a car with both axles driven (`?s=flow`, stage V7a): the scene of flow-scene.ts
// over the rig of the four-wheel drives (TwoAxleFlow, src/drive-layout/awd-flow.ts). The road's controls, the pace and
// the dash are the same; the strip parts at the centre, the panel has four wheels, and a row of buttons puts a whole
// axle on ice or lifts the diagonal, for this is where the devices between the axles differ. A car whose rear axle can
// leave the driveline (the second Audi Q5, stage W7) has a switch for it, which shows what the control has done until the
// visitor holds the axle one way; the hold is the scene's own and ends with it.

import { centreLevelsOf } from '../../../data/centre-levels.ts';
import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { TwoAxleFlow, type FourFlowReadings } from '../../../drive-layout/awd-flow.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { centreHold, hangingAxle, nominalSplit } from '../../../drive-layout/edit-awd.ts';
import { groundAt, type DrivelineSetup, type FourGrounds } from '../../../drive-layout/edit-driveline.ts';
import { slipState } from '../../../drive-layout/overlay-frame.ts';
import type { WheelGround } from '../../../drivetrain/diff-rig.ts';
import { t } from '../../../i18n/t.ts';
import { KMH_PER_MPS, Metres, type Seconds } from '../../../shared/units.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { num, pct, splitLabel } from '../words.ts';
import { fourFiguresHtml, writeFourFigures, type FourFigures } from './awd-figures.ts';
import { fourStrip, fourStripLabel, fourStripSvg } from './awd-strip.ts';
import { FIGURES_EVERY, MAX_STEP_S, READABLE, row, slider, WHEEL_NAMES, WHEEL_SHORT, wheelSelect } from './flow-scene.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { kw } from './strip.ts';
import { voiceColumn } from './voice.ts';

const P = 'dlf';

const PRESETS: ReadonlyArray<{ id: string; label: () => string; grounds: FourGrounds }> = [
  { id: 'dry', label: () => t('Сухо'), grounds: ['dry', 'dry', 'dry', 'dry'] },
  { id: 'snow', label: () => t('Сніг'), grounds: ['snow', 'snow', 'snow', 'snow'] },
  { id: 'front-ice', label: () => t('Перед на льоду'), grounds: ['ice', 'ice', 'dry', 'dry'] },
  { id: 'rear-ice', label: () => t('Зад на льоду'), grounds: ['dry', 'dry', 'ice', 'ice'] },
  { id: 'diagonal', label: () => t('Діагональ у повітрі'), grounds: ['air', 'dry', 'dry', 'air'] },
];

const HOLDS: ReadonlyArray<{ id: 'apart' | 'joined'; label: () => string }> = [
  { id: 'apart', label: () => t('Від’єднана') },
  { id: 'joined', label: () => t('Під’єднана') },
];

const POWERS = [
  ['engine', () => t('дає двигун')],
  ['clutch', () => t('гріє зчеплення')],
  ['gears', () => t('втрачають шестерні')],
  ['centre', () => t('гріє муфта між осями')],
  ['device', () => t('гріють самоблоки мостів')],
  ['brakes', () => t('гріє гальма')],
  ['stored', () => t('розкручує вали й колеса')],
  ['tyres', () => t('гріє шини ковзання')],
  ['push', () => t('штовхає авто')],
] as const;

export class FourFlowScene implements LayoutScene {
  readonly id = 'flow' as const;
  private host!: SceneHost;
  private rig!: TwoAxleFlow;
  private action!: ActionColumn;
  private readonly pose = newDrivelineFrame();
  private readings!: FourFlowReadings;
  private readonly slip = [0, 0, 0, 0];
  private figuresOf!: FourFigures;
  private since = Number.POSITIVE_INFINITY;
  private untouched = true;
  private strip = { width: 0, height: 0 };

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Їхати'), primaryId: `${P}-go`, more: [{ id: `${P}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlp-sliders">
      <div>${slider('input', t('Момент на вході'), P)}<p class="dl-note" id="${P}-input-note"></p></div>
      <div>${slider('grade', t('Ухил'), P)}</div>
    </section>
    <section class="dash-col dlp-wheels">
      <h4>${t('Дорога під колесами')}</h4>
      <div class="dlp-presets" id="${P}-presets" role="group" aria-label="${t('Дорога під колесами')}">${PRESETS.map((p) => `<button type="button" class="chip" data-v="${p.id}" aria-pressed="false">${p.label()}</button>`).join('')}</div>
      <div class="dlp-wheel-grid">${[0, 1, 2, 3].map((k) => wheelSelect(k, P)).join('')}</div>
    </section>
    <section class="dash-col dlf-axle" id="${P}-axle">
      <h4>${t('Задня вісь')}</h4>
      <div class="dlp-presets" role="group" aria-label="${t('Задня вісь')}">${HOLDS.map((h) => `<button type="button" class="chip" data-hold="${h.id}" aria-pressed="false">${h.label()}</button>`).join('')}</div>
      <p class="dl-note" id="${P}-axle-note"></p>
    </section>
    <section class="dash-col dlp-strip-col dla-strip-col">
      <h4>${t('Куди йде потужність')}<span class="dla-speed" id="${P}-speed"></span></h4>
      <svg class="dla-strip" id="${P}-strip" role="img"></svg>
    </section>`;
  }

  figures(): string {
    return `${fourFiguresHtml(P)}
    <h3>${t('Потужність, кВт')}</h3>
    <dl class="dl-speeds dlp-power">
      ${POWERS.map(([id, label]) => row(`${P}-p-${id}`, id === 'device' || id === 'centre' ? `<span id="${P}-p-${id}-name">${label()}</span>` : label())).join('')}
    </dl>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-restart`).addEventListener('click', () => {
      this.rig.restart();
      this.go(true);
    });
    for (const key of ['input', 'grade'] as const) host.el<HTMLInputElement>(`${P}-${key}`).addEventListener('input', (event) => host.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    for (const k of [0, 1, 2, 3]) {
      host.el<HTMLSelectElement>(`${P}-wheel-${k}`).addEventListener('change', (event) => host.edit({ grounds: groundAt(host.setup, k, (event.target as HTMLSelectElement).value as WheelGround) }));
    }
    host.el(`${P}-presets`).addEventListener('click', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      const preset = PRESETS.find((p) => p.id === id);
      if (preset) host.edit({ grounds: preset.grounds });
    });
    host.el(`${P}-axle`).addEventListener('click', (event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('button[data-hold]')?.dataset.hold as 'apart' | 'joined' | undefined;
      const { rig } = this.rig;
      // The way it is held already: the control has it back.
      if (id) rig.setAxleHold(rig.axleHold === id ? null : id);
      this.since = Number.POSITIVE_INFINITY;
    });
    const strip = host.el(`${P}-strip`);
    new ResizeObserver(() => {
      this.strip = { width: strip.clientWidth, height: strip.clientHeight };
      this.since = Number.POSITIVE_INFINITY;
    }).observe(strip);
  }

  enter(): void {
    const { records, setup, stage } = this.host;
    this.rig = new TwoAxleFlow(records, { cgHeightM: Metres(cgHeightOf(records.car).m), levels: centreLevelsOf(records.car.id) });
    this.rig.props = stage.props;
    this.rig.apply(setup);
    this.readings = this.rig.readings();
    this.figuresOf = Object.assign(this.readings, { slip: this.slip, hubRatio: this.rig.rig.ad.rear.hubRatio ?? 1 });
    this.untouched = true;
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  leave(): void {
    this.rig.go(false);
    this.card(false);
  }

  /** The rig, for checks in the browser. */
  get flow(): TwoAxleFlow {
    return this.rig;
  }

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    const going = this.rig.isGoing;
    // The clutch has closed and the car follows the engine: another torque shows only in another start.
    const again = going && now.input !== was.input && !this.rig.readings(this.readings).clutchSlips;
    this.rig.apply(now);
    if (again) this.rig.restart();
    if (going) this.rig.go(true);
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  toggle(): void {
    this.go(!this.rig.isGoing);
  }

  private go(on: boolean): void {
    this.rig.go(on);
    if (on) this.untouched = false;
    this.write();
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  frame(dt: number): void {
    const { time } = this.host.ctx;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (dt > 0) this.rig.advance(Math.min(MAX_STEP_S, dt * factor) as Seconds);
    this.host.voice.rig(this.rig.rig.veh, factor);
    this.rig.frame(this.pose);
    const { stage } = this.host;
    this.rig.overlay(stage.overlay);
    stage.draw(this.pose);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    this.rig.readings(this.readings);
    this.write();
    this.writeFigures();
  }

  // ---- What the page says ----

  private write(): void {
    const { host, rig } = this;
    const { setup } = host;
    const text = {
      input: t('{n} % · {nm} Н·м', { n: pct(setup.input), nm: num(setup.input * rig.fullNm) }),
      grade: setup.grade < 0 ? t('{n} % униз', { n: pct(-setup.grade) }) : setup.grade > 0 ? t('{n} % угору', { n: pct(setup.grade) }) : t('рівно'),
    };
    for (const key of ['input', 'grade'] as const) {
      const input = host.el<HTMLInputElement>(`${P}-${key}`);
      if (Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', text[key]);
      host.put(`${P}-${key}-value`, text[key]);
    }
    host.put(
      `${P}-input-note`,
      host.setup.four!.creeper
        ? t('Скільки моменту двигуна пропускає зчеплення на знижувальній передачі. Двигун тримає 2000 об/хв.')
        : t('Скільки моменту двигуна пропускає зчеплення на першій передачі. Двигун тримає 2000 об/хв.'),
    );
    setup.grounds.forEach((g, k) => {
      const select = host.el<HTMLSelectElement>(`${P}-wheel-${k}`);
      if (select.value !== g) select.value = g;
    });
    for (const button of host.el(`${P}-presets`).querySelectorAll<HTMLElement>('button[data-v]')) {
      const preset = PRESETS.find((p) => p.id === button.dataset.v)!;
      button.setAttribute('aria-pressed', String(preset.grounds.every((g, k) => g === setup.grounds[k])));
    }
    this.writeAxle();
    host.put(`${P}-p-centre-name`, setup.four!.centre === 'self-locking' ? t('гріє самоблок між осями') : t('гріє муфта між осями'));
    host.put(`${P}-p-device-name`, setup.four!.car.twinClutch ? t('гріють муфти задніх коліс') : t('гріють самоблоки мостів'));
    this.action.setLabel(rig.isGoing ? t('Стоп') : t('Їхати'), rig.isGoing);
    this.action.setStatus(this.state());
    this.card(this.untouched);
  }

  /** The rear axle that can leave the driveline: where it is now, and who has decided so. */
  private writeAxle(): void {
    const { host, rig } = this;
    const { axleApart: apart, axleHold: held } = rig.rig;
    const { link } = host.records.driveline;
    const rule = link?.kind === 'coupling' ? link.coupling.decouple : undefined;
    host.el(`${P}-axle`).hidden = apart === null;
    if (apart === null) return;
    // Released on the panel, the plates are not the control's to close, and the dog stays as it was.
    const released = rig.rig.mode !== 'coupling';
    for (const button of host.el(`${P}-axle`).querySelectorAll<HTMLButtonElement>('button[data-hold]')) {
      button.setAttribute('aria-pressed', String((button.dataset.hold === 'apart') === apart));
      button.disabled = released;
    }
    host.put(
      `${P}-axle-note`,
      released
        ? t('Муфту розімкнено на вкладці «Налаштувати»: осі за нею моменту не дістається.')
        : held === null
          ? apart
            ? t('Так вирішила електроніка: газу мало, ніщо не буксує. Кардан стоїть.')
            : t('Так вирішила електроніка. Дай менше ніж {n} % моменту, і вона від’єднає вісь.', { n: pct(rule?.throttle ?? 0) })
          : t('Зараз вирішуєш ти. Натисни ще раз, щоб знову вирішувала електроніка.'),
    );
  }

  /** What the car does now, in a line under the button. */
  private state(): string {
    const { rig, readings: r } = this;
    if (rig.hangs) return t('Усі колеса в повітрі: авто висить на місці');
    if (!rig.isGoing) {
      if (Math.abs(r.v) <= 0.05) return t('Стоїть на гальмах');
      return r.v * r.ax > 0 || r.v < 0 ? t('Гальма не тримають: авто сповзає') : t('Гальмує');
    }
    if (r.v < -0.1) return t('Тяги бракує: авто котиться назад');
    if (rig.flow.engineW < -500) return t('Авто підганяє двигун: потужність іде назад');
    const slides = [0, 1, 2, 3].filter((k) => this.host.setup.grounds[k] !== 'air' && slipState(this.host.stage.overlay, k) === 'past');
    if (slides.length === 4) return t('Буксують усі чотири колеса');
    if (slides.length === 2 && slides[0] === 0 && slides[1] === 1) return t('Передня вісь буксує');
    if (slides.length === 2 && slides[0] === 2 && slides[1] === 3) return t('Задня вісь буксує');
    if (slides.length) return t('Буксує: {wheel}', { wheel: slides.map((k) => WHEEL_NAMES[k]!().toLowerCase()).join(', ') });
    const flying = [0, 1, 2, 3].filter((k) => this.host.setup.grounds[k] === 'air' && Math.abs(this.slip[k]!) > 1);
    if (flying.length && r.v < 0.5) return t('Момент тікає в колеса, що висять: авто стоїть');
    if (r.v < 0.05 && this.host.setup.input === 0) return t('Зчеплення розімкнене: моменту немає');
    if (r.held) return t('Гальма тримають авто, доки зчеплення не потягне');
    if (r.clutchSlips) return t('Зчеплення ковзає й підтягує авто до двигуна');
    return t('Зчеплення замкнулося: колеса йдуть за двигуном');
  }

  /** Before the first start: how this car divides the torque, and what to try. */
  private card(on: boolean): void {
    const card = this.host.ctx.status.card('dla-first');
    card.show(on);
    if (!on) return;
    const { four } = this.host.setup;
    const split = nominalSplit(four!);
    const hold = centreHold(four!);
    if (four!.car.partTime && hold === 'none') {
      card.set({
        title: t('Ще до старту'),
        text: t('Зараз 2WD: тягнуть лише передні колеса, а задній міст від’єднано. Рушай, потім постав передню вісь на лід і ввімкни задній міст на вкладці «Налаштувати».'),
      });
      return;
    }
    card.set({
      title: t('Ще до старту'),
      text: four!.car.twinClutch
        ? t('Вал до заднього моста крутиться завжди, а кожне заднє колесо тягне через свою муфту. Рушай і дивись, скільки забирають муфти, а потім постав передню вісь на лід.')
        : hold === 'whole'
        ? t('Обидва вали крутяться як один, тож тягне та вісь, що тримає дорогу. Рушай, а потім постав передню вісь на лід.')
        : split !== null
          ? hold === 'none'
            ? four!.centre === 'open' && four!.car.levels
              ? t('Муфту DCCD відпущено, тож шестерні лише ділять момент {split}. Рушай, постав передню вісь на лід, а потім підніми рівень DCCD на вкладці «Налаштувати».', { split: splitLabel(split) })
              : t('Шестерні між осями ділять момент {split}, хоч би що було під колесами. Рушай, а потім постав передню вісь на лід.', { split: splitLabel(split) })
            : t('Шестерні між осями ділять момент {split}, але блокування віддає більше тій осі, що тримає дорогу. Рушай, а потім постав передню вісь на лід.', { split: splitLabel(split) })
          : hangingAxle(four!) === 'front' ? t('Задня вісь тягне завжди, а передня отримує лише те, що пропустить муфта. Рушай, а потім постав задню вісь на лід.') : t('Передня вісь тягне завжди, а задня отримує лише те, що пропустить муфта. Рушай, а потім постав передню вісь на лід.'),
    });
  }

  private writeFigures(): void {
    const { host, rig, readings: r } = this;
    const { put } = host;
    host.stage.caption();
    const { bus } = rig.rig.veh;
    for (let k = 0; k < 4; k++) this.slip[k] = bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!;
    writeFourFigures(host, P, this.figuresOf, rig.rig.mode, host.stage.overlay, host.setup.grounds);
    const { flow } = rig;
    const sum = (a: Float64Array): number => a.reduce((s, v) => s + v, 0);
    const watts: Record<(typeof POWERS)[number][0], number> = {
      engine: flow.engineW, clutch: flow.clutchW, gears: flow.gearboxW + flow.finalDriveW, centre: flow.centreW, device: flow.deviceW, brakes: sum(flow.brakeW),
      stored: flow.storedW + flow.spinW, tyres: sum(flow.tyreW), push: sum(flow.pushW),
    };
    for (const [id] of POWERS) put(`${P}-p-${id}`, kw(watts[id]));
    put(`${P}-speed`, t('{v} км/год', { v: num(KMH_PER_MPS * r.v, 1) }));
    if (this.strip.width > 0) {
      const figures = fourStrip(flow, rig.rig.mode === 'self-locking');
      const svg = host.el(`${P}-strip`);
      svg.setAttribute('viewBox', `0 0 ${this.strip.width} ${this.strip.height}`);
      svg.innerHTML = fourStripSvg(figures, rig.fullW, this.strip, WHEEL_SHORT.map((name) => name()));
      svg.setAttribute('aria-label', fourStripLabel(figures));
    }
  }
}
