// The scene 'One wheel on ice' of a page of a car with one driven axle (`?s=ice`, stage V5e): the brakes' traction
// control (EDL) on the car's own axle. How the axle's device shares the torque is the differential page's to show, so the
// scene opens with a line that recalls it and a link there, and goes on to what the brake adds: IceRun steps the car with
// the control beside the same car without it (src/drive-layout/ice-rig.ts). The steps are a demonstration of the shell's
// (ctx.demos); outside it the visitor sets the ice, the grade, the control and its threshold himself.

import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { groundAt, SETUP_RANGES, setupBias, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { IceRun, iceFacts, iceSteps, iceUnder, type IceFacts, type IceReadings, type IceStep } from '../../../drive-layout/ice-rig.ts';
import { slipState } from '../../../drive-layout/overlay-frame.ts';
import { EDL_THRESHOLD } from '../../../drivetrain/control/brakes.ts';
import type { WheelGround } from '../../../drivetrain/diff-rig.ts';
import { t } from '../../../i18n/t.ts';
import { KMH_PER_MPS, Metres, type Seconds } from '../../../shared/units.ts';
import { phoneLayout } from '../../../shell/phone.ts';
import { SHOD_ROAD } from '../../../tyres/shoes.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { esc, num, pct } from '../words.ts';
import { groundName, WHEEL_NAMES, WHEEL_SHORT } from './flow-scene.ts';
import { iceCaptions, iceResult, iceState } from './ice-words.ts';
import { pageLinks } from './links.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { mountTyreControl, onOwnTyres, tyreControlHtml, writeTyreControl } from './tyre-control.ts';
import { voiceColumn } from './voice.ts';

/** A start lasts three seconds and more: half the speed is slow enough to follow the brake. */
const READABLE = 0.5;
/** The longest step of a slow frame, s: two cars are stepped. */
const MAX_STEP_S = 1 / 20;
/** The figures and the bars follow at this pace, s. */
const FIGURES_EVERY = 0.1;
/** What the wheel that spins may stand on; in the air it stands on the pages of four-wheel drives. */
const GROUNDS: readonly WheelGround[] = ['ice', 'snow', 'wet', 'dry'];
/** The ends of the energy bars' scale, J: the least one that holds both bars. */
const SCALES_J = [10e3, 20e3, 50e3, 100e3, 200e3, 500e3, 1e6, 2e6, 5e6];
const DEMO = 'edl';
/** The status card that recalls what the differential does alone. */
const RECALL = 'dlp-ice-recall';

const range = (key: 'grade' | 'edlThreshold', label: string): string => {
  const { min, max, step } = SETUP_RANGES[key];
  return `<label class="dl-ctl-head" for="dlp-ice-${key}"><span>${label}</span><output id="dlp-ice-${key}-value" for="dlp-ice-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dlp-ice-${key}" min="${key === 'grade' ? 0 : min}" max="${max}" step="${step}" /></span>`;
};

/** A wheel's torque in two parts: what the axle has without the brake, and the brake's. */
const torqueRow = (side: 'ice' | 'dry'): string => `<div class="dlp-ice-row">
        <span id="dlp-ice-${side}-name"></span><b id="dlp-ice-${side}-nm"></b>
        <span class="dlp-ice-bar" aria-hidden="true"><i data-part="road" id="dlp-ice-${side}-road"></i><i data-part="brake" id="dlp-ice-${side}-brake"></i>${side === 'dry' ? '<i class="dlp-load-tick" id="dlp-ice-limit"></i>' : ''}</span>
        <small id="dlp-ice-${side}-note"></small>
      </div>`;

const heatRow = (id: 'heat' | 'car', label: string): string => `<div class="dlp-ice-row">
        <span>${label}</span><b id="dlp-ice-${id}-kj"></b>
        <span class="dlp-ice-bar" aria-hidden="true"><i data-part="${id}" id="dlp-ice-${id}-bar"></i></span>
      </div>`;

export class IceScene implements LayoutScene {
  readonly id = 'ice' as const;
  readonly shoes = true;
  private host!: SceneHost;
  private run!: IceRun;
  private facts!: IceFacts;
  private steps!: readonly IceStep[];
  private action!: ActionColumn;
  private readonly pose = newDrivelineFrame();
  private readings!: IceReadings;
  private since = Number.POSITIVE_INFINITY;
  /** The car the run is of: the page may have another one by the time the scene is left. */
  private car = '';
  /** What the other scenes had of the road and the input when this one opened: they get it back. */
  private before: Pick<DrivelineSetup, 'grounds' | 'grade' | 'input'> | null = null;
  /** The visitor's setup while the demonstration plays its own, and the line under the step shown. */
  private aside: DrivelineSetup | null = null;
  private result: HTMLElement | null = null;
  /** The tallest that line has stood in this step, px. */
  private resultPx = 0;
  private step = 0;
  demo = false;
  /** The scene itself is writing the setup: no hand of the visitor's. */
  private own = false;

  dash(): string {
    return `${actionColumnHtml({ id: 'dlp-ice-action', label: t('Їхати'), primaryId: 'dlp-ice-go', more: [{ id: 'dlp-ice-restart', label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlp-sliders dlp-ice-set">
      <div class="dlp-presets" id="dlp-ice-edl-dash" role="group" aria-label="${t('Гальмо проти буксування, EDL')}">
        <button type="button" class="chip" data-v="on" aria-pressed="true">${t('З EDL')}</button><button type="button" class="chip" data-v="off" aria-pressed="false">${t('Без EDL')}</button>
      </div>
      <div>${range('grade', t('Ухил'))}</div>
      <label class="dlp-wheel"><span id="dlp-ice-ground-name"></span><select id="dlp-ice-ground">${GROUNDS.map((g) => `<option value="${g}">${groundName(g)}</option>`).join('')}</select></label>
    </section>
    <section class="dash-col dlp-ice-torque">
      <h4>${t('Момент на піввісях, Н·м')}<span id="dlp-ice-speed"></span></h4>
      ${torqueRow('ice')}
      ${torqueRow('dry')}
    </section>
    <section class="dash-col dlp-ice-energy">
      <h4>${t('Ціна гальма, кДж')}<span id="dlp-ice-power"></span></h4>
      ${heatRow('heat', t('Тепло в гальмі колеса'))}
      ${heatRow('car', t('Швидкість і висота авто'))}
      <p class="dl-note" id="dlp-ice-energy-note"></p>
    </section>`;
  }

  figures(): string {
    const rows: ReadonlyArray<[string, string]> = [
      ['v', t('Швидкість, км/год')],
      ['x', t('Шлях, м')],
      ['nm', t('Момент сухого колеса, Н·м')],
    ];
    return `<h3>${t('Те саме авто без EDL')}</h3>
    <table class="dl-table dlp-wheel-table">
      <thead><tr><th scope="col"></th><th scope="col" id="dlp-ice-head-own"></th><th scope="col">${t('без EDL')}</th></tr></thead>
      <tbody>${rows.map(([key, label]) => `<tr><th scope="row">${label}</th><td id="dlp-ice-${key}-own"></td><td id="dlp-ice-${key}-plain"></td></tr>`).join('')}</tbody>
    </table>
    <h3>${t('Керування')}</h3>
    <dl class="dl-speeds dlp-power">
      <div><dt>${t('випередження колеса, рад/с')}</dt><dd id="dlp-ice-ahead"></dd></div>
      <div><dt>${t('гальмо тримає, Н·м')}</dt><dd id="dlp-ice-brake"></dd></div>
      <div><dt>${t('гальмо гріється, кВт')}</dt><dd id="dlp-ice-kw"></dd></div>
    </dl>
    <p class="dl-note">${t('Скільки з моменту сухого колеса дало гальмо, видно з самої піввісі на льоду: її момент складається з опору льоду й опору гальма, а диференціал передає обидва однаково.')}</p>`;
  }

  panel(): string {
    return `<h3>${t('Гальмо проти буксування, EDL')}</h3>
    <div class="dl-ctl">
      <label class="check"><input type="checkbox" id="dlp-ice-edl" checked />${t('Пригальмовувати колесо, що буксує')}</label>
      <p class="dl-note" id="dlp-ice-edl-note"></p>
    </div>
    <div class="dl-ctl">
      ${range('edlThreshold', t('Поріг спрацювання'))}
      <p class="dl-note">${t('На скільки колесо має обігнати середнє своєї осі, щоб гальмо втрутилося. Менший поріг ловить раніше, більший дає колесу покрутитися.')}</p>
    </div>
    ${tyreControlHtml('dlp-ice')}`;
  }

  isStock(): boolean {
    const { setup, stock } = this.host;
    return setup.edl === stock.edl && setup.edlThreshold === stock.edlThreshold && onOwnTyres(this.host);
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el('dlp-ice-action'), { primary: () => this.toggle() });
    host.el('dlp-ice-restart').addEventListener('click', () => {
      this.run.restart();
      this.go(true);
    });
    for (const key of ['grade', 'edlThreshold'] as const) host.el<HTMLInputElement>(`dlp-ice-${key}`).addEventListener('input', (event) => host.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    host.el<HTMLInputElement>('dlp-ice-edl').addEventListener('change', (event) => host.edit({ edl: (event.target as HTMLInputElement).checked }));
    mountTyreControl(host, 'dlp-ice');
    host.el('dlp-ice-edl-dash').addEventListener('click', (event) => {
      const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      if (v) host.edit({ edl: v === 'on' });
    });
    host.el<HTMLSelectElement>('dlp-ice-ground').addEventListener('change', (event) => host.edit({ grounds: groundAt(host.setup, this.run.slots[0], (event.target as HTMLSelectElement).value as WheelGround) }));
  }

  enter(): void {
    const { host } = this;
    const { records, setup, stage } = host;
    // Another car under an open demonstration: its setup is new already, and nothing of the last car's comes back.
    this.aside = null;
    host.ctx.demos.offer([]);
    this.run = new IceRun(records, { cgHeightM: Metres(cgHeightOf(records.car).m) });
    this.readings = this.run.readings();
    this.car = records.car.id;
    this.before = { grounds: setup.grounds, grade: setup.grade, input: setup.input };
    this.edit({ grounds: iceUnder(this.run.slots[0]), grade: 0, input: 1 });
    this.facts = iceFacts(this.run);
    // The most this brake takes in the scene: both wheels' speed on the one, at the control's limit.
    stage.setBrakeScale(Math.max(1, this.facts.brakeNm * 2 * this.run.caseRad));
    const [ice, dry] = this.run.slots;
    host.put('dlp-ice-ice-name', WHEEL_NAMES[ice]!());
    host.put('dlp-ice-dry-name', WHEEL_NAMES[dry]!());
    host.put('dlp-ice-ground-name', t('Під {wheel}', { wheel: WHEEL_SHORT[ice]!() }));
    host.el('dlp-ice-ground').setAttribute('aria-label', `${t('Дорога під колесами')}: ${WHEEL_NAMES[ice]!().toLowerCase()}`);
    host.put('dlp-ice-edl-note', t('Принцип описала VW: колесо, що буксує, пригальмовують, і тягу через диференціал отримує друге. Закон керування й усі його числа тут — наші оцінки, а чи має таку функцію саме {car}, ми не звіряли.', { car: records.car.name }));
    this.recall();
    // An address with the demonstration opens it at once, and it takes the recap away: so the recap comes first.
    this.offer();
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  /** The steps, their grades and their words, for the tyres the car is on. */
  private offer(): void {
    this.facts = iceFacts(this.run);
    this.steps = iceSteps(this.facts, this.run.slots[0]);
    this.host.ctx.demos.offer([{ id: DEMO, title: t('Гальмо й диференціал'), steps: iceCaptions(this.facts), run: (step, extra) => this.play(step, extra), close: () => this.closed() }]);
  }

  leave(): void {
    const { ctx, stage, records } = this.host;
    // Another car's setup is new already: nothing of this one's goes into it.
    if (records.car.id !== this.car) this.aside = this.before = null;
    ctx.demos.offer([]);
    this.run.go(false);
    ctx.status.card(RECALL).show(false);
    stage.setBrakeScale(null);
    if (this.before) this.edit(this.before);
    this.before = null;
  }

  /** What the visitor knows from the differential's own page, in a line, with the way there. */
  private recall(): void {
    const { host } = this;
    const card = host.ctx.status.card(RECALL);
    card.set({ title: t('Вільний міст дає обом колесам момент слабшого') });
    card.el.querySelector('a')?.remove();
    const link = pageLinks(host.records).find((l) => l.id === 'differential');
    if (link) card.el.insertAdjacentHTML('beforeend', `<a href="${esc(link.href)}">${t('Як працює сам диференціал')}</a>`);
    card.show(true);
  }

  // ---- The demonstration ----

  private play(step: number, extra: HTMLElement): void {
    const { host } = this;
    this.aside ??= host.setup;
    this.step = step;
    this.resultPx = 0;
    extra.innerHTML = '<p class="dlp-ice-result" role="status"></p>';
    this.result = extra.firstElementChild as HTMLElement;
    this.edit({ ...host.stock, ...this.steps[step]!.change });
    this.run.restart();
    this.go(true);
    // The card stands where the wheel on ice is seen best: the car moves out from under it, and the recap gives it room.
    this.demo = true;
    host.ctx.status.card(RECALL).show(false);
    host.ctx.panels.relayout();
  }

  /** The card closed: the setup the visitor had comes back, unless a hand on the controls closed it. */
  private closed(): void {
    this.result = null;
    this.demo = false;
    const { aside } = this;
    this.aside = null;
    if (aside) this.edit(aside);
    this.host.ctx.status.card(RECALL).show(true);
    this.host.ctx.panels.relayout();
  }

  /** A change of the scene's own. */
  private edit(change: Partial<DrivelineSetup>): void {
    this.own = true;
    this.host.edit(change);
    this.own = false;
  }

  // ---- The run ----

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    const going = this.run.isGoing;
    this.run.apply(now);
    if (setupBias(now) !== setupBias(was) || now.device !== was.device || now.preloadNm !== was.preloadNm) this.run.restart();
    if (going) this.run.go(true);
    if (!this.own && this.aside) {
      this.aside = null;
      this.host.ctx.demos.open(null);
    }
    if (now.tyre !== was.tyre) this.offer();
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  toggle(): void {
    this.go(!this.run.isGoing);
  }

  private go(on: boolean): void {
    this.run.go(on);
    this.write();
    this.since = Number.POSITIVE_INFINITY;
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
    if (dt > 0) this.run.advance(Math.min(MAX_STEP_S, dt * factor) as Seconds);
    this.host.voice.rig(this.run.own.rig.veh, factor);
    this.run.own.frame(this.pose);
    const { stage } = this.host;
    this.run.own.overlay(stage.overlay);
    stage.draw(this.pose);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    this.run.readings(this.readings);
    this.write();
    this.writeFigures();
  }

  // ---- What the page says ----

  private write(): void {
    const { host, run } = this;
    const { setup } = host;
    const text = {
      grade: setup.grade > 0 ? t('{n} % угору', { n: pct(setup.grade) }) : t('рівно'),
      edlThreshold: t('{n} рад/с', { n: num(setup.edlThreshold, setup.edlThreshold % 1 ? 1 : 0) }) + (setup.edlThreshold === EDL_THRESHOLD ? '' : ` (${t('звичайний {n}', { n: num(EDL_THRESHOLD) })})`),
    };
    for (const key of ['grade', 'edlThreshold'] as const) {
      const input = host.el<HTMLInputElement>(`dlp-ice-${key}`);
      if (Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', text[key]);
      host.put(`dlp-ice-${key}-value`, text[key]);
    }
    host.el<HTMLInputElement>('dlp-ice-edl').checked = setup.edl;
    host.el<HTMLInputElement>('dlp-ice-edlThreshold').disabled = !setup.edl;
    for (const button of host.el('dlp-ice-edl-dash').querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String((button.dataset.v === 'on') === setup.edl));
    const select = host.el<HTMLSelectElement>('dlp-ice-ground');
    const ground = setup.grounds[run.slots[0]]!;
    if (select.value !== ground) select.value = ground;
    writeTyreControl(host, 'dlp-ice', ground === 'air' ? 'dry' : ground, SHOD_ROAD.ice);
    this.action.setLabel(run.isGoing ? t('Стоп') : t('Їхати'), run.isGoing);
    const slides = run.slots.filter((k) => slipState(host.stage.overlay, k) === 'past').map((k) => WHEEL_NAMES[k]!().toLowerCase());
    this.action.setStatus(iceState(this.readings, { going: run.isGoing, edl: setup.edl, wheel: WHEEL_NAMES[run.slots[0]]!(), slides: slides.join(', ') }));
  }

  private writeFigures(): void {
    const { host, readings: r, run } = this;
    const { put } = host;
    const { edl } = host.setup;
    host.stage.caption();
    const width = (id: string, share: number): void => {
      host.el(id).style.width = `${(100 * Math.min(1, Math.max(0, share))).toFixed(1)}%`;
    };
    // The most the dry tyre holds sits at four fifths of the bars.
    const fullNm = Math.max(1, 1.25 * r.dryHoldsNm);
    const road = Math.max(0, r.iceNm - r.brakeNm);
    const rest = Math.max(0, r.dryNm - r.gainNm);
    width('dlp-ice-ice-road', road / fullNm);
    width('dlp-ice-ice-brake', r.brakeNm / fullNm);
    width('dlp-ice-dry-road', rest / fullNm);
    width('dlp-ice-dry-brake', r.gainNm / fullNm);
    host.el('dlp-ice-limit').style.left = `${((100 * r.dryHoldsNm) / fullNm).toFixed(1)}%`;
    put('dlp-ice-ice-nm', num(r.iceNm));
    put('dlp-ice-dry-nm', num(r.dryNm));
    put('dlp-ice-ice-note', t('дорога {road} + гальмо {brake}', { road: num(r.iceNm - r.brakeNm), brake: num(r.brakeNm) }));
    put('dlp-ice-dry-note', t('сам міст {rest} + завдяки гальму {gain}', { rest: num(r.dryNm - r.gainNm), gain: num(r.gainNm) }));
    put('dlp-ice-speed', edl ? t('{v} км/год, без EDL {p}', { v: num(KMH_PER_MPS * r.v, 1), p: num(KMH_PER_MPS * r.plainV, 1) }) : t('{v} км/год', { v: num(KMH_PER_MPS * r.v, 1) }));

    const fullJ = SCALES_J.find((s) => s >= Math.max(r.heatJ, r.carJ)) ?? SCALES_J.at(-1)!;
    width('dlp-ice-heat-bar', r.heatJ / fullJ);
    width('dlp-ice-car-bar', r.carJ / fullJ);
    put('dlp-ice-heat-kj', num(r.heatJ / 1000, 1));
    put('dlp-ice-car-kj', num(r.carJ / 1000, 1));
    put('dlp-ice-power', t('гальмо {n} кВт', { n: num(r.heatW / 1000, 1) }));
    put('dlp-ice-energy-note', t('Шкала до {n} кДж, гальмо не холоне', { n: num(fullJ / 1000) }));

    put('dlp-ice-head-own', edl ? t('з EDL') : t('це авто'));
    put('dlp-ice-v-own', num(KMH_PER_MPS * r.v, 1));
    put('dlp-ice-v-plain', num(KMH_PER_MPS * r.plainV, 1));
    put('dlp-ice-x-own', num(r.x, 1));
    put('dlp-ice-x-plain', num(r.plainX, 1));
    put('dlp-ice-nm-own', num(r.dryNm));
    put('dlp-ice-nm-plain', num(r.plainDryNm));
    put('dlp-ice-ahead', num(r.aheadRad, 1));
    put('dlp-ice-brake', num(r.brakeNm));
    put('dlp-ice-kw', num(r.heatW / 1000, 1));
    if (this.result) {
      const said = run.isGoing ? iceResult(this.steps[this.step]!.id, r) : '';
      if (this.result.textContent !== said) {
        this.result.textContent = said;
        // The sheet of a phone grew with the words: the car is framed over it anew. Not back again, or it would jump.
        const px = phoneLayout() ? this.result.offsetHeight : 0;
        if (px > this.resultPx) {
          this.resultPx = px;
          host.ctx.panels.relayout();
        }
      }
    }
  }
}
