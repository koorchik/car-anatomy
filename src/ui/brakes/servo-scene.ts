// The scene 'Self-servo' of the drum page (stage B5c, docs/research/brakes.md §3): the open drum turns, its shoes come
// out, and the drum's friction pulls one of them on and throws the other off. The visitor picks the layout of the
// shoes in the page's panel or the disc in their place, the way the wheel turns and the friction of the linings; with the parking lever
// instead of the pedal the wheel stands and the car hangs on a slope by it.
//
// Everything is worked out live in the frame, for it is algebra alone (servo.ts, slope.ts): the scene holds one moment
// of the braking for as long as the brake is on. What is drawn and not worked out is marked [illustration].

import type { BrakeCar } from '../../brakes/balance.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import { N, Pa, type M } from '../../brakes/units.ts';
import { brakeCarOf } from '../../data/brake-cars.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { t } from '../../i18n/t.ts';
import { pressAt, type DrumSetup } from '../../scene/brakes/drum-layout.ts';
import { ServoModel, type ServoFrame } from '../../scene/brakes/servo-model.ts';
import { SHOE_FORCE } from '../../scene/palette.ts';
import type { StatusCard, StatusCardContent } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { comparePlace, showCompared } from './compare.ts';
import type { SceneBody } from './lazy-scene.ts';
import type { SceneHost } from './scene.ts';
import { ServoChart, servoChartHtml } from './servo-chart.ts';
import { cStarText, growthText, pullOf, servoFiguresHtml, servoLimits, servoName, servoStory, shoeNames } from './servo-notes.ts';
import {
  arrowForce, clampServo, discPressure, GRAB_PCT, muOf, SERVO_RANGES, servoFactory, servoFromQuery, servoQuery, servoResult, servoRig, shoesOf, type ServoBy, type ServoNumber,
  type ServoResult, type ServoRig, type ServoSetup,
} from './servo-setup.ts';
import { drawSlope, servoSlopeHtml } from './servo-slope.ts';
import { brakesFromQuery, pageBase } from './page-brakes.ts';
import { num } from './words.ts';
import './servo.css';
import type { QueryText } from '../../shell/routes.ts';

/** The car whose front disc stands in for the drum: the only one-piece iron disc with a floating calliper among the pages. */
const DISC_CAR = 'bmw-m3-e30';
/** The speed at which the wheel turns, m/s: a walk through a town at 30 km/h [illustration]. */
const ROAD_MS = 30 / 3.6;
/** Between these a wheel's turning is read by the readable mode's rule, rpm. */
const WHEEL_RPM = { slow: 60, fast: 1800 } as const;
/** How long the brake takes to come on, and off, s [illustration]. */
const ON_S = 0.9;
const OFF_S = 0.35;
/** How fast a car that the brake does not hold creeps down the slope, m/s [illustration: a real one would speed up]. */
const CREEP_MS = 0.35;
/** How soon a wheel stops once its shoe has locked itself, s [illustration]. */
const LOCK_LAG_S = 0.12;

const slider = (key: ServoNumber, label: string): string => {
  const { min, max, step } = SERVO_RANGES[key];
  return `<div class="brk-ctl" id="brk-s-${key}-ctl">
      <label class="brk-ctl-head" for="brk-s-${key}"><span>${label}</span><output id="brk-s-${key}-value" for="brk-s-${key}"></output></label>
      <input type="range" id="brk-s-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-s-${key}-note"></p>
    </div>`;
};

const segments = (id: string, label: string, options: ReadonlyArray<readonly [value: string, name: string]>): string => `<div class="brk-pick">
        <span class="brk-pick-name">${label}</span>
        <div class="segmented" id="${id}" role="group" aria-label="${label}">${options.map(([v, name]) => `<button type="button" data-v="${v}" aria-pressed="false">${name}</button>`).join('')}</div>
      </div>`;

export class ServoScene implements SceneBody {
  private host!: SceneHost;
  private chart!: ServoChart;
  private action!: ActionColumn;
  private card!: StatusCard;
  private model: ServoModel | null = null;
  /** What the model on the stage was built for. */
  private built = '';
  /** The drum as the visitor has it, and as the car was made. */
  private rig!: ServoRig;
  private made!: ServoRig;
  private car!: BrakeCar;
  private wheelRadius!: M;
  private tyreMu = 0;
  private factory!: ServoSetup;
  private setup!: ServoSetup;
  private result!: ServoResult;
  /** What the card over the stage says once the brake is on, or null when nothing went wrong. */
  private notice: StatusCardContent | null = null;
  /** The jump of the better grip in short, for the line under the button of a phone, whose figures wait out of sight. */
  private jump = '';
  private latched = false;
  private key = false;
  /** How far the brake is on, 0 to 1: the shoes travel first, then the force grows. */
  private press01 = 0;
  /** The wheel's speed on screen, rad/s, and its angle. */
  private speed = 0;
  private angle = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly locked: [boolean, boolean] = [false, false];
  private readonly drawn: ServoFrame = { angle: 0, forward: true, travel: 0, forceN: N(0), by: 'cylinder', mu: 0, discPa: Pa(0), locked: this.locked, tilt: 0 };

  panel(): string {
    return `<div class="brk-ctl">
      ${segments('brk-s-by', t('Чим притискаємо'), [['pedal', t('Педаль')], ['hand', t('Ручник на схилі')]])}
    </div>
    ${slider('mu', t('Тертя накладки μ'))}
    ${slider('bar', t('Тиск у циліндрі'))}
    ${slider('handN', t('Сила на важелі ручника'))}
    ${slider('gradePct', t('Крутість схилу'))}`;
  }

  figures(): string {
    return comparePlace('brk-ab-servo') + servoFiguresHtml();
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-s-action', label: t('Гальмувати'), primaryId: 'brk-s-press', more: [{ id: 'brk-s-grab', label: t('+{n} % тертя', { n: GRAB_PCT }), pressed: false }] })}
    <section class="dash-col brk-picks">
      ${segments('brk-s-kind', t('Яке гальмо'), [['drum', t('Барабан')], ['disc', t('Диск')]])}
      <div class="brk-pick">
        <span class="brk-pick-name" id="brk-s-way-name"></span>
        <div class="segmented" id="brk-s-way" role="group" aria-labelledby="brk-s-way-name"><button type="button" data-v="forward" aria-pressed="false" id="brk-s-forward"></button><button type="button" data-v="back" aria-pressed="false" id="brk-s-back"></button></div>
      </div>
    </section>
    ${servoChartHtml()}
    <section class="dash-col brk-s-now" style="--on:${SHOE_FORCE.dragOn};--off:${SHOE_FORCE.dragOff};--none:${SHOE_FORCE.dragPlain}">
      <p class="brk-z"><b id="brk-s-cstar"></b><span id="brk-s-cstar-note"></span></p>
      <div class="brk-shoe" id="brk-s-shoe-0"><span id="brk-s-name-0"></span><i class="brk-bar" aria-hidden="true"><i id="brk-s-bar-0"></i></i><b id="brk-s-share-0"></b></div>
      <div class="brk-shoe" id="brk-s-shoe-1"><span id="brk-s-name-1"></span><i class="brk-bar" aria-hidden="true"><i id="brk-s-bar-1"></i></i><b id="brk-s-share-1"></b></div>
      <p class="brk-s-jump" id="brk-s-jump"></p>
      <p class="brk-note brk-s-typical">${t('Барабан 230 мм, як у ЛуАЗ, а розміри накладок — оцінка')}</p>
    </section>
    <section class="dash-col brk-slope-col" id="brk-s-slope-col">${servoSlopeHtml()}<p id="brk-s-slope-text"></p></section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.chart = new ServoChart(host.ctx.slots.root, (mu) => this.set('mu', mu));
    this.action = new ActionColumn(host.el('brk-s-action'), { primary: () => this.latch(!this.latched) });
    this.card = host.ctx.status.card('brk-servo');
    this.card.show(false);
    for (const key of Object.keys(SERVO_RANGES) as ServoNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-s-${key}`);
      input.addEventListener('input', () => this.set(key, Number(input.value)));
    }
    window.addEventListener('blur', () => (this.key = false));
    onSegment(host.el('brk-s-kind'), (v) => this.edit({ disc: v === 'disc' }));
    onSegment(host.el('brk-s-way'), (v) => this.edit({ back: v === 'back' }));
    onSegment(host.el('brk-s-by'), (v) => this.edit({ by: v as ServoBy }));
    host.el('brk-s-grab').addEventListener('click', () => this.edit({ grab: !this.setup.grab }));
  }

  enter(query: QueryText): void {
    const { host } = this;
    const { car } = host;
    this.made = servoRig(pageBase(car.id), brakesOf(DISC_CAR)!.spec);
    this.car = brakeCarOf(car);
    this.wheelRadius = tyreRadiiM(car).rear;
    this.tyreMu = tyreGrip(car, host.page.balance?.tyre ?? car.tyre.id, 'dry').mu;
    this.factory = servoFactory(car.id, this.made);
    this.built = '';
    this.press01 = 0;
    this.speed = 0;
    // The brake comes on by itself: with the shoes at rest there is nothing yet to see.
    this.latch(true);
    this.open(query);
  }

  open(query: QueryText): void {
    this.setup = servoFromQuery(query, this.factory);
    this.rig = servoRig(this.setup.brakes, brakesOf(DISC_CAR)!.spec);
    this.apply();
    this.writeCompared();
  }

  address(): { b: string | null } {
    return { b: servoQuery(this.host.query.b, this.setup, this.factory) };
  }

  leave(): void {
    this.latch(false);
    this.key = false;
    this.card.show(false);
    this.model = null;
  }

  press(on: boolean): void {
    this.key = on;
    if (on) this.latch(false);
  }

  private latch(on: boolean): void {
    this.latched = on;
    this.nameAction();
  }

  private nameAction(): void {
    const { latched } = this;
    this.action.setLabel(latched ? t('Відпустити') : this.setup?.by === 'hand' ? t('Затягнути ручник') : t('Гальмувати'), latched);
  }

  private set(key: ServoNumber, value: number): void {
    const { min, max, step } = SERVO_RANGES[key];
    const near = Math.min(max, Math.max(min, Math.round(value / step) * step));
    this.edit({ [key]: Number(near.toFixed(3)) });
  }

  private edit(change: Partial<ServoSetup>): void {
    this.setup = clampServo({ ...this.setup, ...change }, this.factory);
    this.apply();
    this.host.record(this.address());
    this.writeCompared();
  }

  /** Works out what follows from the setup alone, and writes it. */
  private apply(): void {
    const { setup, rig, host } = this;
    this.result = servoResult(rig, setup, this.car, this.tyreMu, this.wheelRadius);
    this.build();
    const { brakes } = this.result;
    this.chart.draw(brakes, !setup.back, setup.kind);
    this.chart.move(brakes, !setup.back, setup.kind, setup.mu, setup.grab);
    this.writePanel();
    this.writeNow();
    this.notice = this.noticeOf();
    servoStory(host, rig, setup, this.result);
    this.nameAction();
  }

  /** The model for the layout, the pivot and what presses, built anew only when one of them changes. */
  private build(): void {
    const { setup, rig, host } = this;
    const { kind, pivotMm, by, disc } = setup;
    const key = [disc ? kind : JSON.stringify(rig.drum), by].join();
    if (key === this.built) return;
    const before = this.built;
    this.built = key;
    const fullForceN = arrowForce(rig, setup, this.factory, this.made);
    const drum: DrumSetup = { shoes: { ...shoesOf(rig.drum, pivotMm), layout: rig.drum.layout }, cylinderM: rig.drum.cylinderM, lever: true, disc: null, fullForceN };
    this.model = new ServoModel(disc ? 'disc' : 'drum', drum, rig.disc, host.phone);
    this.model.update(this.fill());
    // Straight at the open side, a little from the front and above, so that both shoes are seen whole.
    host.show(this.model, { home: [1, 0.16, 0.3], fitScale: host.phone ? 1 : 0.86, keepCamera: before !== '', keepScale: true });
  }

  frame(dt: number): void {
    const { host, setup, model, result } = this;
    if (!model) return;
    const on = this.latched || this.key;
    this.press01 = Math.min(1, Math.max(0, this.press01 + (on ? dt / ON_S : -dt / OFF_S)));

    const { travel, forceN } = pressAt(this.press01, result.pushN);
    const hand = setup.by === 'hand';
    const way = setup.back ? -1 : 1;
    let target = 0;
    if (hand) {
      // Before the lever is up nothing holds the car; then it stands, unless the brake is the weaker one.
      const held = result.now.locks ? travel >= 1 : forceN * result.hold.brakeNm >= result.pushN * Math.min(result.hold.needNm, result.hold.tyreNm);
      target = held ? 0 : CREEP_MS / this.wheelRadius;
    } else if (!(result.now.locks && travel >= 1)) {
      target = ROAD_MS / this.wheelRadius;
      if (host.ctx.time.mode === 'readable') target = (readableDegreesPerSecond((target * 30) / Math.PI, WHEEL_RPM.slow, WHEEL_RPM.fast) * Math.PI) / 180;
    }
    if (this.calm.matches) target = 0;
    this.speed += (way * target - this.speed) * (1 - Math.exp(-dt / LOCK_LAG_S));
    this.angle += this.speed * dt;
    model.update(this.fill());
    const told = on && travel >= 1 ? this.notice : null;
    if (told) this.card.set(told);
    this.card.show(told !== null);
    this.writeStatus(on);
  }

  private fill(): ServoFrame {
    const { drawn, setup, result, rig } = this;
    const { travel, forceN } = pressAt(this.press01, result.pushN);
    drawn.angle = this.angle;
    drawn.forward = !setup.back;
    drawn.travel = travel;
    drawn.forceN = forceN;
    drawn.by = setup.by === 'hand' ? 'cable' : 'cylinder';
    drawn.mu = muOf(setup);
    drawn.discPa = discPressure(rig.disc, forceN);
    const { locks, shoes } = result.now;
    this.locked[0] = locks && travel >= 1 && !Number.isFinite(shoes[0]);
    this.locked[1] = locks && travel >= 1 && !Number.isFinite(shoes[1]);
    drawn.tilt = setup.by === 'hand' ? Math.atan(setup.gradePct / 100) * (setup.back ? 1 : -1) : 0;
    return drawn;
  }

  // ---- What the page says ----

  private writePanel(): void {
    const { host, setup, factory, result } = this;
    const { put } = host;
    const hand = setup.by === 'hand';
    for (const key of Object.keys(SERVO_RANGES) as ServoNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-s-${key}`);
      const text = String(setup[key]);
      if (input.value !== text) input.value = text;
    }
    host.el('brk-s-bar-ctl').hidden = hand;
    host.el('brk-s-handN-ctl').hidden = !hand;
    host.el('brk-s-gradePct-ctl').hidden = !hand;
    put('brk-s-mu-value', num(setup.mu, 2));
    put('brk-s-mu-note', t('у холодної накладки десь {n} (оцінка); волога, перегрів чи олива його змінюють', { n: num(factory.mu, 2) }));
    put('brk-s-bar-value', t('{n} бар', { n: num(setup.bar) }));
    put('brk-s-bar-note', t('циліндр тисне на кожну колодку з силою {n} Н', { n: num(result.pushN) }));
    put('brk-s-handN-value', t('{n} Н', { n: num(setup.handN) }));
    put('brk-s-handN-note', t('важелі множать її на {k} (оцінка), тож на колодку йде {n} Н', { k: num(this.rig.parking.pull.ratio), n: num(result.pushN) }));
    put('brk-s-gradePct-value', t('{n} %', { n: num(setup.gradePct) }));
    put('brk-s-gradePct-note', t('за американським стандартом FMVSS 135 авто має втриматися на схилі 20 %, коли важіль тягнуть із силою до 400 Н'));
    put('brk-s-way-name', hand ? t('Авто стоїть') : t('Колесо крутиться'));
    put('brk-s-forward', hand ? t('Носом униз') : t('Уперед'));
    put('brk-s-back', hand ? t('Носом угору') : t('Назад'));
    setSegment(host.el('brk-s-kind'), setup.disc ? 'disc' : 'drum');
    setSegment(host.el('brk-s-way'), setup.back ? 'back' : 'forward');
    setSegment(host.el('brk-s-by'), setup.by);
    host.el('brk-s-grab').setAttribute('aria-pressed', String(setup.grab));
  }

  private writeNow(): void {
    const { host, setup, result } = this;
    const { put } = host;
    const { now, hold } = result;
    const forward = !setup.back;
    const finite = Number.isFinite(now.cStar) && !now.locks;
    put('brk-s-cstar', finite ? `×${num(now.cStar, 2)}` : cStarText(now.cStar, now.locks));
    put('brk-s-cstar-note', now.locks ? t('колодка затискає себе сама') : finite ? t('на 100 Н притискання — {n} Н тертя', { n: num(100 * now.cStar) }) : t('майже самоклин'));
    const names = shoeNames(setup.kind, forward);
    for (const i of [0, 1] as const) {
      const share = finite ? now.shoes[i] / now.cStar : Number.isFinite(now.shoes[i]) ? 0 : 1;
      put(`brk-s-name-${i}`, names[i]);
      put(`brk-s-share-${i}`, finite ? t('{n} %', { n: num(100 * share) }) : share ? cStarText(Infinity, now.locks) : '—');
      host.el(`brk-s-bar-${i}`).style.width = `${(100 * share).toFixed(1)}%`;
      host.el(`brk-s-shoe-${i}`).dataset.pull = pullOf(setup.kind, forward, i);
    }
    const [kind, drum, disc] = [servoName(setup.kind), growthText(result, setup, setup.kind), growthText(result, setup, 'disc')];
    this.jump = !setup.grab || !host.phone ? '' : setup.kind === 'disc' ? `${kind} ${disc}` : t('{kind} {drum}, диск {disc}', { kind, drum, disc });
    host.el('brk-s-jump').classList.toggle('on', setup.grab);
    put(
      'brk-s-jump',
      setup.kind === 'disc'
        ? t('Тертя +{n} % — і сила рівно на стільки ж', { n: GRAB_PCT })
        : t('Тертя +{n} %: {kind} {drum}, диск {disc}', { n: GRAB_PCT, kind: kind.toLocaleLowerCase(), drum, disc }),
    );
    const hand = setup.by === 'hand';
    host.el('brk-s-slope-col').hidden = !hand;
    if (hand) {
      drawSlope(host.el('brk-slope') as unknown as SVGElement, setup.gradePct / 100, forward, hold.outcome);
      put('brk-s-slope-text', t('Тримає до {n} %', { n: num(Math.floor(100 * hold.steepest)) }));
    }
  }

  /** A's drum under the same foot or hand, with the same friction. */
  private writeCompared(): void {
    const { host, factory, setup, rig } = this;
    const place = host.el('brk-ab-servo');
    if (!host.a) {
      showCompared(place, null);
      return;
    }
    const figures = (of: ServoSetup, drum: ServoRig): readonly string[] => {
      const { now, hold, lockMu } = servoResult(drum, of, this.car, this.tyreMu, this.wheelRadius);
      return [cStarText(now.cStar, now.locks), now.locks ? '∞' : t('{n} Н·м', { n: num(hold.brakeNm) }), Number.isFinite(lockMu) ? t('з μ {n}', { n: num(lockMu, 2) }) : t('ніколи')];
    };
    const then = clampServo({ ...setup, brakes: brakesFromQuery(host.a, host.car.id) }, factory);
    const a = figures(then, servoRig(then.brakes, brakesOf(DISC_CAR)!.spec));
    const now = figures(setup, rig);
    showCompared(place, [t('Самопідсилення C*'), t('Момент на колесі'), t('Самоклинення колодки')].map((label, i) => ({ label, a: a[i]!, now: now[i]! })));
  }

  private noticeOf(): StatusCardContent | null {
    const { setup, result } = this;
    const { now, hold } = result;
    if (now.locks) {
      return {
        tone: 'bad',
        title: t('Самоклинення колодки'),
        text: t('Коли тертя {n} або більше, барабан затягує колодку сам: колесо блокується, хоч би як слабко тиснули. Формула дає тут нескінченну силу, тому стрілок немає.', { n: num(result.lockMu, 2) }),
      };
    }
    if (setup.by !== 'hand' || hold.outcome === 'holds') return null;
    return hold.outcome === 'rolls'
      ? { tone: 'bad', title: t('Ручник не втримав'), text: t('Авто котиться: треба {need} Н·м на колесо, а гальмо дає {have} Н·м.', { need: num(hold.needNm), have: num(hold.brakeNm) }) }
      : { tone: 'warn', title: t('Колеса стоять, а шини ковзають'), text: t('Гальма вистачає, але на задні колеса припадає замало ваги. Сильніше тягнути важіль марно.') };
  }

  private writeStatus(on: boolean): void {
    const { setup, result, model } = this;
    this.action.setStatus(
      !on
        ? this.host.phone ? t('Натисни кнопку') : t('Натисни кнопку або тримай пробіл')
        : this.locked[0] || this.locked[1] ? t('Колесо стоїть')
        : this.jump ? this.jump
        : model!.capped ? t('Найдовші стрілки вкорочено')
        : setup.by === 'hand' ? servoLimits(result.hold.outcome) : t('Довші стрілки — більша сила'),
    );
  }
}
