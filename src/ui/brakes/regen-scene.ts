// The scene 'Regeneration' (stage B5f): the page's car brakes with its motors and its pads. The whole stop is worked out
// beforehand by the core (src/brakes/runs/blend.ts, in a worker) and played here, so the picture, the dash and the figures
// read the same numbers at any pace. Beside it stands the same stop on the pads alone, for the discs it would have
// heated. The page's code does not wait for the scene (lazy-scene.ts; its facts are in scenes.ts).
//
// Until it is told to brake, the car rolls along at the speed it will brake from.

import { modelKey } from '../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { ACCEPT_WARM, BLEND_MODES, HANDOVER_FROM, REGEN_LIMITS, acceptedW, type BlendMode } from '../../brakes/blend.ts';
import { blendDuration, newBlendMoment, sampleBlend, type BlendRecord } from '../../brakes/runs/blend-record.ts';
import { Celsius } from '../../brakes/units.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { electricCarById } from '../../data/electric-cars.ts';
import { REGEN } from '../../data/brake-regen.ts';
import { t } from '../../i18n/t.ts';
import { energyPortions, TRAVEL_S } from '../../scene/brakes/energy-flow.ts';
import { RegenModel, type RegenFrame } from '../../scene/brakes/regen-model.ts';
import type { StatusCard } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { comparePlace, showCompared } from './compare.ts';
import type { SceneBody } from './lazy-scene.ts';
import { RegenChart, regenChartHtml, regenGaugeHtml } from './regen-chart.ts';
import { footN, handoverOf, regenCurves, type Handover } from './regen-figures.ts';
import { batteryShort, handoverHtml, limitText, modeName, regenFiguresHtml, regenLegendHtml, regenNotesHtml, schemeNote } from './regen-notes.ts';
import { RegenRuns } from './regen-runner.ts';
import { Rebuild } from './rebuild.ts';
import { factoryRegen, onStopOf, padsRequest, REGEN_RANGES, regenFromQuery, regenQuery, regenRequest, type RegenNumber, type RegenSetup } from './regen-setup.ts';
import type { SceneHost } from './scene.ts';
import { inG, num, surfaceName } from './words.ts';
import './regen.css';
import type { QueryText, QueryTo } from '../../shell/routes.ts';

/** The runs are asked for this long after the last change of a slider, ms. */
const ASK_AFTER_MS = 150;
/** The hand-over is shown from this long before it, s, and slowed down so. */
const LEAD_S = 0.8;
const HANDOVER_PACE = 0.25;
/** A battery that takes less than the motors could give is told of from this shortfall on, g. */
const TOLD_G = 0.02;

const slider = (key: RegenNumber, label: string): string => {
  const { min, max, step } = REGEN_RANGES[key];
  return `<div class="brk-ctl">
      <label class="brk-ctl-head" for="brk-rg-${key}"><span>${label}</span><output id="brk-rg-${key}-value" for="brk-rg-${key}"></output></label>
      <input type="range" id="brk-rg-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-rg-${key}-note"></p>
    </div>`;
};

const segments = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="${id}" role="group" aria-label="${label}">${ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('')}</div>
      <p class="brk-note" id="${id}-note"></p>
    </div>`;

export class RegenScene implements SceneBody {
  private host!: SceneHost;
  private action!: ActionColumn;
  private chart!: RegenChart;
  private card!: StatusCard;
  private readonly runs = new RegenRuns(() => this.arrived());
  private model: RegenModel | null = null;
  private readonly rebuild = new Rebuild();
  private factory!: RegenSetup;
  private setup!: RegenSetup;
  private record: BlendRecord | null = null;
  private handover: Handover | null = null;
  private asking = 0;
  /** The moment of the record shown, s; null while the car rolls and nobody brakes. */
  private at: number | null = null;
  private playing = false;
  /** Told to brake before the record was there: it plays as soon as it comes. */
  private eager = false;
  /** The run of this setup could not be worked out. */
  private lost = false;
  /** What the car rolled before this braking, m. */
  private rolledM = 0;
  private wheelRadiusM = 0.34;
  /** The view the scene changed for its X-ray, to give back. */
  private viewBefore: 'solid' | null = null;
  private readonly moment = newBlendMoment();
  private readonly shown: { -readonly [K in keyof RegenFrame]: RegenFrame[K] } = {
    distanceM: 0, angle: new Float64Array(WHEELS), motorN: new Float64Array(WHEELS), padsN: new Float64Array(WHEELS), motorW: [0, 0],
    surface: new Float64Array(WHEELS).fill(20), soc: 0.6, batteryC: 25, portions: [], t: -1,
  };
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  panel(): string {
    return `${slider('askG', t('Наскільки сильно гальмувати'))}
    ${slider('soc', t('Заряд батареї'))}
    ${slider('batteryC', t('Температура батареї'))}
    ${segments<BlendMode>('brk-rg-mode', t('Чим гальмуємо'), BLEND_MODES, modeName)}
    ${slider('fromKmh', t('Початкова швидкість'))}
    ${segments<SurfaceId>('brk-rg-surface', t('Дорога'), SURFACE_IDS, surfaceName)}`;
  }

  figures(): string {
    return `${comparePlace('brk-ab-regen')}
    <div id="brk-rg-figures" aria-live="polite"></div>
    <h3>${t('Педаль')}</h3>
    <p id="brk-rg-pedal"></p>
    <div id="brk-rg-handover"></div>
    ${regenLegendHtml()}
    ${regenNotesHtml()}`;
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-rg-action', label: t('Гальмувати'), primaryId: 'brk-rg-brake', more: [{ id: 'brk-rg-to-handover', label: t('Передача колодкам') }] })}
    ${regenGaugeHtml()}
    ${regenChartHtml()}
    <section class="dash-col brk-now brk-regen-now">
      <p class="brk-z"><b id="brk-rg-speed"></b><span>${t('км/год')}</span></p>
      <table class="brk-now-table">
        <tbody>
          <tr><th scope="row">${t('У батарею')}</th><td id="brk-rg-into"></td></tr>
          <tr><th scope="row">${t('Батарея прийме')}</th><td id="brk-rg-accept"></td></tr>
          <tr><th scope="row">${t('У диски')}</th><td id="brk-rg-discs"></td></tr>
          <tr><th scope="row">${t('Нога на гальмі')}</th><td id="brk-rg-foot"></td></tr>
        </tbody>
      </table>
      <p class="brk-note" id="brk-rg-limit"></p>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.chart = new RegenChart(host.ctx.slots.root, (at) => {
      this.at = at;
      this.playing = false;
    });
    this.action = new ActionColumn(host.el('brk-rg-action'), { primary: () => this.toggle() });
    host.el('brk-rg-to-handover').addEventListener('click', () => this.toHandover());
    this.card = host.ctx.status.card('brk-regen');
    this.card.show(false);
    for (const key of Object.keys(REGEN_RANGES) as RegenNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-rg-${key}`);
      input.addEventListener('input', () => this.edit({ [key]: Number(input.value) }));
    }
    onSegment(host.el('brk-rg-mode'), (v) => this.edit({ mode: v as BlendMode }));
    onSegment(host.el('brk-rg-surface'), (v) => this.edit({ surface: v as SurfaceId }));
  }

  enter(query: QueryText): void {
    const { host } = this;
    const { car, ctx } = host;
    this.factory = factoryRegen(car.id);
    this.rebuild.forget();
    this.model = null;
    this.wheelRadiusM = tyreRadiiM(car).front;
    this.at = null;
    this.playing = this.eager = false;
    this.rolledM = 0;
    this.record = this.handover = null;
    host.el<HTMLButtonElement>('brk-rg-to-handover').disabled = true;
    // The motors and the battery are inside: a car shown whole would hide what the scene is about.
    if (ctx.view.mode === 'solid') {
      this.viewBefore = 'solid';
      ctx.view.set('xray');
    }
    this.open(query);
  }

  open(query: QueryText): void {
    this.setup = regenFromQuery(query, this.factory);
    // A slider of the page's panel may be moving: only the first stop is asked for at once.
    const first = !this.rebuild.standing;
    this.showModel();
    this.apply(first ? 0 : ASK_AFTER_MS);
  }

  /** The car with the brakes it has, built anew when something drawn of them changes. */
  private showModel(): void {
    this.rebuild.want(modelKey(this.setup.brakes), () => this.build(), false);
  }

  private build(): void {
    const { host, setup } = this;
    const first = this.model === null;
    this.model = new RegenModel({ car: electricCarById(host.car.id)!, driveline: drivelineById(host.car.id)! }, brakesToSpec(setup.brakes), { phone: host.phone });
    this.model.update(this.shown);
    // From the front right and well above, over the battery in the floor.
    host.show(this.model, { home: [0.92, 0.66, -0.66], keepCamera: !first, fitScale: host.phone ? 0.95 : 0.82 });
  }

  leave(): void {
    window.clearTimeout(this.asking);
    this.runs.want([]);
    this.playing = false;
    this.card.show(false);
    this.rebuild.forget();
    this.model = null;
    const { view } = this.host.ctx;
    if (this.viewBefore && view.mode === 'xray') view.set(this.viewBefore);
    this.viewBefore = null;
  }

  /** Space brakes, as the button does; letting it go changes nothing, for the stop is played to its end. */
  press(on: boolean): void {
    if (on) this.toggle();
  }

  // ---- The stop and its playing ----

  private get duration(): number {
    return this.record ? blendDuration(this.record) : 0;
  }

  /** The button: brakes, holds the picture, goes on, and brakes anew after the end. */
  private toggle(): void {
    if (!this.record) {
      this.eager = true;
      if (this.lost) this.apply(0);
      return;
    }
    if (this.playing) this.playing = false;
    else {
      if (this.at === null || this.at >= this.duration) {
        this.rolledM = this.shown.distanceM;
        this.at = 0;
      }
      this.playing = true;
    }
  }

  private toHandover(): void {
    if (!this.handover) return;
    this.at = Math.max(0, this.handover.from - LEAD_S);
    this.playing = true;
    this.host.ctx.time.set('slowdown', HANDOVER_PACE);
  }

  private edit(change: Partial<RegenSetup>): void {
    this.setup = { ...this.setup, ...change };
    this.apply(ASK_AFTER_MS);
    this.host.record(this.address());
  }

  address(): Pick<QueryTo<'brakes'>, 'b' | 'g'> {
    return regenQuery(this.setup, this.factory, this.host.query.b);
  }

  /** Writes the setup and asks for its runs, `after` a pause. */
  private apply(after: number): void {
    this.writePanel();
    this.lost = false;
    window.clearTimeout(this.asking);
    if (this.runs.get(this.request())) this.arrived();
    else this.host.el('brk-rg-figures').classList.add('stale');
    const wanted = [this.request(), ...(this.setup.mode === 'friction' ? [] : [this.padsRequest()]), ...(this.aRequest() ? [this.aRequest()!] : [])];
    this.asking = window.setTimeout(() => this.runs.want(wanted), after);
    this.writeCompared();
  }

  /** The same stop of A's car, or null while nothing is compared. */
  private aRequest(): ReturnType<typeof regenRequest> | null {
    const { a } = this.host;
    return a && regenRequest(onStopOf(this.setup, regenFromQuery(a, this.factory)));
  }

  private writeCompared(): void {
    const place = this.host.el('brk-ab-regen');
    const request = this.aRequest();
    if (!request) {
      showCompared(place, null);
      return;
    }
    const figures = (record: BlendRecord | null): readonly string[] => {
      if (!record) return ['…', '…', '…', '…', '…'];
      const { surface, end, metres } = record.result;
      const handover = handoverOf(record);
      return [
        ...surface.map((c) => t('{n} °C', { n: num(c) })),
        end === 'stopped' ? t('{n} м', { n: num(metres, 1) }) : t('ще котиться'),
        t('{n} Н', { n: num(footN(record)) }),
        handover ? t('{n} %', { n: num(100 * handover.sag) }) : '—',
      ];
    };
    const [a, now] = [figures(this.runs.get(request)), figures(this.runs.get(this.request()))];
    showCompared(place, [t('Передні диски'), t('Задні диски'), t('Гальмівний шлях'), t('Найбільше зусилля на педалі'), t('Сповільнення просідає на')].map((label, i) => ({ label, a: a[i]!, now: now[i]! })));
  }

  private request(): ReturnType<typeof regenRequest> {
    return regenRequest(this.setup);
  }

  private padsRequest(): ReturnType<typeof regenRequest> {
    return padsRequest(this.setup);
  }

  /** A record has come: the one of this setup is shown from here on, at the same moment of the braking. */
  private arrived(): void {
    if (!this.model) return;
    const { host } = this;
    this.writeCompared();
    if (this.runs.failed(this.request()) || this.runs.get(this.request())) host.el('brk-rg-figures').classList.remove('stale');
    if (this.runs.failed(this.request())) {
      host.el('brk-rg-figures').innerHTML = `<p>${t('Не вдалося порахувати це гальмування. Зміни щось і спробуй ще раз.')}</p>`;
      // The stop before it is not this setup's: nothing is left to play, and the button tries again.
      this.lost = true;
      this.record = this.at = this.handover = null;
      this.playing = this.eager = false;
      host.el<HTMLButtonElement>('brk-rg-to-handover').disabled = true;
      return;
    }
    const record = this.runs.get(this.request());
    if (!record) return;
    if (record !== this.record) {
      const ended = this.at !== null && this.at >= this.duration;
      this.record = record;
      // A stop shown to its end stays at the end of the new one, with its last balls there.
      if (this.at !== null && (ended || this.at > this.duration)) this.at = this.duration + TRAVEL_S;
      this.handover = handoverOf(record);
      this.shown.portions = energyPortions(record);
      this.chart.draw(regenCurves(record), this.setup.askG, this.handover);
      host.el('brk-rg-handover').innerHTML = handoverHtml(this.handover, this.setup);
      host.el<HTMLButtonElement>('brk-rg-to-handover').disabled = !this.handover;
    }
    host.el('brk-rg-figures').innerHTML = regenFiguresHtml(record, this.runs.get(this.padsRequest()), this.setup, this.runs.failed(this.padsRequest()));
    if (this.eager) {
      this.eager = false;
      this.toggle();
    }
  }

  frame(dt: number): void {
    const { model, moment, record, shown } = this;
    if (!model) return;
    const { time } = this.host.ctx;
    const step = dt * (time.mode === 'slowdown' ? time.factor : 1);
    if (this.at === null) this.rolledM += this.calm.matches ? 0 : (step * this.setup.fromKmh) / 3.6;
    // The last balls are on their way for a moment after the car stands.
    else if (this.playing) this.at += step;
    const over = this.at !== null && this.at >= this.duration + TRAVEL_S;
    if (over) {
      this.at = this.duration + TRAVEL_S;
      this.playing = false;
    }
    time.clock(this.at === null ? null : Math.min(this.at, this.duration));

    if (record) sampleBlend(record, this.at ?? 0, moment);
    const braking = this.at !== null && record !== null;
    shown.distanceM = this.rolledM + (braking ? moment.x : 0);
    shown.t = this.at ?? -1;
    const angle = shown.angle as Float64Array;
    const motorW = shown.motorW as [number, number];
    motorW[0] = motorW[1] = 0;
    // The car stands: nothing is being braked any more, whatever the feet and the pads still hold.
    const moving = braking && this.at! < this.duration;
    for (let w = 0; w < WHEELS; w++) {
      angle[w] = this.rolledM / this.wheelRadiusM + (braking ? moment.angle[w]! : 0);
      (shown.motorN as Float64Array)[w] = moving ? moment.motorNm[w]! / this.wheelRadiusM : 0;
      (shown.padsN as Float64Array)[w] = moving ? moment.torqueNm[w]! / this.wheelRadiusM : 0;
      (shown.surface as Float64Array)[w] = braking ? moment.surface[w]! : 20;
      if (moving) motorW[w < RL ? 0 : 1] += Math.max(0, moment.motorNm[w]! * moment.omega[w]!);
    }
    shown.soc = braking ? moment.soc : this.setup.soc;
    shown.batteryC = this.setup.batteryC;
    model.update(shown);
    this.chart.move(this.at === null ? null : Math.min(this.at, this.duration), moving ? moment.motor : 0, moving ? moment.friction : 0, this.setup.askG);
    this.writeNow(braking, moving);
  }

  // ---- What the scene says ----

  private writePanel(): void {
    const { host, setup } = this;
    const { put } = host;
    for (const key of Object.keys(REGEN_RANGES) as RegenNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-rg-${key}`);
      const text = String(setup[key]);
      if (input.value !== text) input.value = text;
    }
    put('brk-rg-askG-value', inG(setup.askG));
    put('brk-rg-askG-note', setup.askG <= 0.25 ? t('спокійне гальмування в місті') : setup.askG <= 0.5 ? t('відчутне гальмування') : t('різке гальмування: самих моторів для нього замало'));
    put('brk-rg-soc-value', t('{n} %', { n: num(100 * setup.soc) }));
    put('brk-rg-batteryC-value', t('{n} °C', { n: num(setup.batteryC) }));
    const { battery } = REGEN[host.car.id]!;
    put('brk-rg-soc-note', t('така батарея прийме до {n} кВт (оцінка)', { n: num(acceptedW(battery, setup.soc, Celsius(setup.batteryC)) / 1000) }));
    put('brk-rg-batteryC-note', setup.batteryC < ACCEPT_WARM ? t('холодна приймає менше, ніж тепла') : t('досить тепла, щоб приймати все'));
    put('brk-rg-fromKmh-value', t('{n} км/год', { n: num(setup.fromKmh) }));
    put('brk-rg-fromKmh-note', '');
    put('brk-rg-mode-note', { motor: t('педалі гальма взагалі не торкаються'), blend: t('мотори — скільки можуть, решту — колодки'), friction: t('так, ніби моторів немає') }[setup.mode]);
    put('brk-rg-pedal', schemeNote(setup.scheme));
    put('brk-rg-surface-note', '');
    setSegment(host.el('brk-rg-mode'), setup.mode);
    setSegment(host.el('brk-rg-surface'), setup.surface);
  }

  private writeNow(braking: boolean, moving: boolean): void {
    const { host, moment, setup, record } = this;
    const { put } = host;
    const kw = (w: number): string => t('{n} кВт', { n: num(w / 1000) });
    const { battery } = REGEN[host.car.id]!;
    let discsW = 0;
    if (moving) for (let w = 0; w < WHEELS; w++) discsW += Math.max(0, moment.torqueNm[w]! * moment.omega[w]!);
    const limit = REGEN_LIMITS[moment.limit] ?? 'asked';
    put('brk-rg-speed', num(braking ? 3.6 * moment.u : setup.fromKmh));
    put('brk-rg-into', kw(moving ? moment.batteryW : 0));
    put('brk-rg-accept', kw(braking ? moment.acceptW : acceptedW(battery, setup.soc, Celsius(setup.batteryC))));
    put('brk-rg-discs', kw(discsW));
    put('brk-rg-foot', t('{n} Н', { n: num(moving ? moment.pedalN : 0) }));
    put('brk-rg-limit', moving ? t('Мотори: {why}', { why: limitText(limit, battery, setup) }) : '');

    const done = this.at !== null && this.at >= this.duration;
    this.action.setLabel(this.playing ? t('Пауза') : this.at === null ? t('Гальмувати') : done ? t('Спочатку') : t('Продовжити'), this.playing);
    this.action.setStatus(this.lost ? t('Гальмування не пораховано') : !record ? t('Рахую гальмування…') : this.at === null ? t('Авто котиться рівно') : done ? (record.result.end === 'stopped' ? t('Авто зупинилося') : t('Авто ще котиться')) : t('Гальмує'));
    this.writeCard(moving, limit);
  }

  private writeCard(moving: boolean, limit: (typeof REGEN_LIMITS)[number]): void {
    const { card, moment, setup } = this;
    const locked = moving && limit === 'anti-lock';
    // The anti-lock has the last word: a sum the road does not carry is not held level.
    const handing = moving && !locked && setup.mode === 'blend' && this.handover !== null && moment.u <= HANDOVER_FROM;
    const short = moving && limit === 'battery' && moment.asked - moment.motor > TOLD_G;
    card.show(handing || short || locked);
    if (handing)
      card.set({
        title: t('Мотори відпускають, колодки підхоплюють'),
        text: this.handover!.slipping
          ? t('Але дорога слизька: колодки ось-ось заблокують колеса.')
          : setup.scheme === 'by-wire' ? t('Сповільнення майже не змінюється, тож пасажири цього не помічають.') : t('Сповільнення на мить просідає, доки водій не натисне сильніше.'),
      });
    else if (short) {
      const why = batteryShort(REGEN[this.host.car.id]!.battery, setup);
      const alone = setup.mode === 'motor';
      card.set({
        tone: 'warn',
        title: { full: () => t('Батарея повна'), 'nearly-full': () => t('Батарея майже повна'), cold: () => t('Батарея холодна') }[why](),
        text:
          moment.acceptW <= 0
            ? alone ? t('Вона не приймає нічого, тож мотори не гальмують, і авто просто котиться.') : t('Вона не приймає нічого, тож усю роботу роблять колодки, і вся енергія стає теплом.')
            : alone ? t('Вона не приймає стільки енергії, тож мотори гальмують слабше, ніж треба.') : t('Вона не приймає стільки енергії, тож решту роботи роблять колодки, і ця енергія стає теплом.'),
      });
    } else if (locked) card.set({ tone: 'warn', title: t('Працює ABS'), text: t('Шини на межі, тож мотори відпустили колеса, і далі гальмують лише колодки.') });
  }
}
