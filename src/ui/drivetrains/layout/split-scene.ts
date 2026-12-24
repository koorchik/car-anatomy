// The scene 'Why 41:59' (`?s=split`, stage V7b): on the chart the traction bound for every split of the torque with the
// best one marked, in the 3D the same car pulling away with the centre the visitor puts in: its own gears at the
// slider's split, the same locked by the DCCD, or an Audi's self-locking device on the STI's chassis. The bound and the
// run are split-run.ts; the slider of the height of the centre of mass and the split are the page's own setup, so the
// panel and the other scenes show the same figures.

import { centreLevelsOf } from '../../../data/centre-levels.ts';
import { cgHeightOf, LAYOUT_CARS, scenesOf } from '../../../data/drive-layouts.ts';
import type { FourFlowReadings } from '../../../drive-layout/awd-flow.ts';
import { CENTRE_DEVICES, centreDevice, type CentreDeviceId } from '../../../drive-layout/centre-devices.ts';
import { newDrivelineFrame, type CentreBody } from '../../../drive-layout/driveline-frame.ts';
import { FOUR_RANGES } from '../../../drive-layout/edit-awd.ts';
import { SETUP_RANGES, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { centreRange, curveG, SPLIT_ROADS, SPLIT_RPM, SplitRun, type SplitCentre, type SplitResult, type SplitRoad } from '../../../drive-layout/split-run.ts';
import { t } from '../../../i18n/t.ts';
import { Metres, MetricHp, type Seconds } from '../../../shared/units.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { layoutHref } from '../pages.ts';
import { esc, num, pct, splitLabel, weightPct } from '../words.ts';
import { fourFiguresHtml, writeFourFigures, type FourFigures } from './awd-figures.ts';
import { FIGURES_EVERY, MAX_STEP_S, READABLE } from './flow-scene.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { SplitChart } from './split-chart.ts';
import { voiceColumn } from './voice.ts';

const P = 'dls';
const CENTRES: readonly SplitCentre[] = ['free', 'locked', ...CENTRE_DEVICES.map((d) => d.id)];
const isAudi = (c: SplitCentre): c is CentreDeviceId => c !== 'free' && c !== 'locked';
/** The best split and the car's own read as one when they are this near: our estimates of the weight and its height are no better. */
const SAME = 0.03;

const ROADS: Record<SplitRoad, () => string> = {
  dry: () => t('Сухо'),
  snow: () => t('Сніг'),
  'front-ice': () => t('Перед на льоду'),
  'rear-ice': () => t('Зад на льоду'),
};

const NAMES: Record<SplitCentre, () => string> = {
  free: () => t('Вільні шестерні'),
  locked: () => t('DCCD замкнено'),
  'torsen-t1': () => t('Torsen T-1, 1986'),
  'self-locking': () => t('Планетарний, 2005'),
  'crown-gear': () => t('Коронний, 2010'),
};

const chip = (kind: 'road' | 'centre', id: string, label: string): string => `<button type="button" class="chip" data-${kind}="${id}" aria-pressed="false">${label}</button>`;

const slider = (id: string, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="dl-ctl">
      <label class="dl-ctl-head" for="${P}-${id}"><span>${label}</span><output id="${P}-${id}-value" for="${P}-${id}"></output></label>
      <input type="range" id="${P}-${id}" min="${min}" max="${max}" step="${step}" />
    </div>`;

export class SplitScene implements LayoutScene {
  readonly id = 'split' as const;
  readonly centres: readonly CentreBody[] = CENTRE_DEVICES.flatMap((d) => (d.body ? [d.body] : []));
  private host!: SceneHost;
  private run!: SplitRun;
  private action!: ActionColumn;
  private chart!: SplitChart;
  private readonly pose = newDrivelineFrame();
  private readings!: FourFlowReadings;
  private readonly slip = [0, 0, 0, 0];
  private figuresOf!: FourFigures;
  /** The runs on this road with these masses, by the centre. */
  private readonly results = new Map<SplitCentre, SplitResult>();
  private since = Number.POSITIVE_INFINITY;
  /** The car has pulled away once: another centre or road shows its own run at once. */
  private started = false;

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Рушити'), primaryId: `${P}-go`, ...voiceColumn() })}
    <section class="dash-col dls-set">
      <div class="dlp-presets" id="${P}-roads" role="group" aria-label="${t('Дорога')}">${(Object.keys(SPLIT_ROADS) as SplitRoad[]).map((id) => chip('road', id, ROADS[id]())).join('')}</div>
      ${slider('split', t('Поділ шестерень'), FOUR_RANGES.split)}
      ${slider('cg', t('Висота центра мас'), SETUP_RANGES.cgHeightM)}
    </section>
    <section class="dash-col dls-centres" id="${P}-centres">
      <h4>${t('Між осями')}</h4>
      <div class="dlp-presets" role="group" aria-label="${t('Міжосьовий STI')}">${chip('centre', 'free', NAMES.free())}${chip('centre', 'locked', NAMES.locked())}</div>
      <p class="dl-note">${t('Пристрій Audi на шасі STI, модель')}. <a href="${esc(layoutHref('centre-lsd', 'audi-q5-8r'))}">${t('Справжній Audi: Q5 2008 року')}</a></p>
      <div class="dlp-presets" role="group" aria-label="${t('Пристрій Audi на шасі STI, модель')}">${CENTRE_DEVICES.map((d) => chip('centre', d.id, NAMES[d.id]())).join('')}</div>
    </section>
    <section class="dash-col dls-chart-col">
      <h4>${t('Межа розгону залежно від поділу перед : зад')}</h4>
      <canvas id="${P}-chart" role="img"></canvas>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Межа розгону тут')}</h3>
    <dl class="dl-speeds" id="${P}-limits">
      ${['best', 'own', 'even'].map((id) => `<div><dt id="${P}-${id}-name"></dt><dd id="${P}-${id}"></dd></div>`).join('')}
    </dl>
    <h3>${t('Скільки отримує передня вісь')}</h3>
    <div class="dls-rows">${CENTRES.map(
      (c) => `<div class="dls-row" id="${P}-row-${c}"><span>${NAMES[c]()}</span><b id="${P}-range-${c}"></b>
        <span class="dls-bar" aria-hidden="true"><i class="dls-band" id="${P}-band-${c}"></i><i class="dls-best" id="${P}-best-${c}"></i><i class="dls-live" id="${P}-live-${c}" hidden></i></span>
        <small id="${P}-run-${c}"></small></div>`,
    ).join('')}</div>
    <p class="dl-note">${t('Синє: куди пристрій може зсунути поділ. Помаранчева риска: найкращий поділ на цій дорозі. Світла: що вийшло в заїзді.')} ${t('Двигун тут тримає {rpm} об/хв, а зчеплення пропускає трохи більше моменту, ніж утримають шини, якщо двигун стільки дає.', { rpm: num(SPLIT_RPM) })}</p>
    <h3>${t('Друга причина: поворот')}</h3>
    <p class="dl-note" id="${P}-corner"></p>
    ${fourFiguresHtml(P)}`;
  }

  /** The devices between the axles are in the dash here. */
  ownDevices(): string {
    return t('Пристрій між осями, поділ і дорогу в цій сцені вибирають на панелі приладів.');
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-roads`).addEventListener('click', (event) => {
      const road = (event.target as HTMLElement).closest<HTMLElement>('button[data-road]')?.dataset.road as SplitRoad | undefined;
      if (road && road !== this.run.road) this.put(this.run.centre, road);
    });
    host.el(`${P}-centres`).addEventListener('click', (event) => {
      const centre = (event.target as HTMLElement).closest<HTMLElement>('button[data-centre]')?.dataset.centre as SplitCentre | undefined;
      if (centre && centre !== this.run.centre) this.put(centre, this.run.road);
    });
    host.el<HTMLInputElement>(`${P}-split`).addEventListener('input', (event) => {
      // The slider is the open gears' own, so it puts them back.
      const split = Number((event.target as HTMLInputElement).value);
      if (this.run.centre !== 'free') this.run.set(host.setup, 'free', this.run.road);
      host.edit({ four: { split } });
    });
    host.el<HTMLInputElement>(`${P}-cg`).addEventListener('input', (event) => host.edit({ cgHeightM: Metres(Number((event.target as HTMLInputElement).value)) }));
    const canvas = host.el<HTMLCanvasElement>(`${P}-chart`);
    this.chart = new SplitChart(canvas);
    new ResizeObserver(() => {
      this.chart.resize();
      this.since = Number.POSITIVE_INFINITY;
    }).observe(canvas);
  }

  enter(): void {
    const { records, setup, stage } = this.host;
    const { car } = records;
    this.run = new SplitRun(records, { cgHeightM: Metres(cgHeightOf(car).m), levels: centreLevelsOf(car.id), powerHp: MetricHp(LAYOUT_CARS[car.id]!.powerHp) });
    this.run.flow.props = stage.props;
    this.run.set(setup, 'free', 'dry');
    this.readings = this.run.flow.readings();
    this.figuresOf = Object.assign(this.readings, { slip: this.slip, hubRatio: records.driveline.rear?.hubRatio ?? 1 });
    this.results.clear();
    this.started = false;
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  leave(): void {
    this.run.go(false);
    this.host.ctx.status.card(P).show(false);
  }

  /** The run, for checks in the browser. */
  get split(): SplitRun {
    return this.run;
  }

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    const { run } = this;
    // The split is the open gears' alone; anything else changes every run made so far.
    const four = { ...now.four!, split: 0 };
    if (now.cgHeightM === was.cgHeightM && now.frontShare === was.frontShare && JSON.stringify(four) === JSON.stringify({ ...was.four!, split: 0 })) this.results.delete('free');
    else this.results.clear();
    run.set(now, run.centre, run.road);
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  /** Another centre or another road; once the visitor has seen a run, the next one starts by itself. */
  private put(centre: SplitCentre, road: SplitRoad): void {
    if (road !== this.run.road) this.results.clear();
    this.run.set(this.host.setup, centre, road);
    if (this.started) this.run.go(true);
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  toggle(): void {
    this.run.go(!this.run.isGoing);
    if (this.run.isGoing) this.started = true;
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
    const { host, run } = this;
    const { time } = host.ctx;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    const going = run.isGoing;
    if (dt > 0) run.advance(Math.min(MAX_STEP_S, dt * factor) as Seconds);
    if (going) host.voice.rig(run.flow.rig.veh, factor);
    run.frame(this.pose);
    run.flow.overlay(host.stage.overlay);
    host.stage.draw(this.pose);
    if (going && run.over) {
      if (run.result) this.results.set(run.centre, run.result);
      this.since = Number.POSITIVE_INFINITY;
    }
    if (going) this.draw();
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    run.flow.readings(this.readings);
    this.write();
    this.writeFigures();
    this.draw();
  }

  // ---- What the page says ----

  private draw(): void {
    const { run, host, results } = this;
    // A run that is over stands at its hardest moment, as its line in the panel says.
    const live = run.over ? run.result : run.isGoing ? { share: run.share, thrust: run.thrust, g: run.accelG } : null;
    this.chart.draw({
      curve: run.curve,
      factory: host.stock.four!.split,
      split: run.centre === 'free' ? run.split : null,
      range: centreRange(run.centre, run.split),
      live,
      past: [...results].flatMap(([c, r]) => (c === run.centre && live ? [] : [r])),
    });
  }

  private write(): void {
    const { host, run } = this;
    const { setup, stock, put } = host;
    const { cgHeightM: h } = setup;
    const { split } = run;
    const own = stock.four!.split;
    const text = {
      split: split === own ? t('{split}, як у STI', { split: splitLabel(split) }) : splitLabel(split),
      cg: h === stock.cgHeightM ? t('{h} м, як у STI', { h: num(h, 2) }) : t('{h} м', { h: num(h, h === Number(h.toFixed(2)) ? 2 : 3) }),
    };
    for (const [id, value] of [['split', split], ['cg', h]] as const) {
      const input = host.el<HTMLInputElement>(`${P}-${id}`);
      if (Number(input.value) !== value) input.value = String(value);
      input.setAttribute('aria-valuetext', text[id]);
      put(`${P}-${id}-value`, text[id]);
    }
    for (const button of host.el(`${P}-roads`).querySelectorAll<HTMLElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.road === run.road));
    for (const button of host.el(`${P}-centres`).querySelectorAll<HTMLElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.centre === run.centre));
    this.action.setLabel(run.isGoing ? t('Стоп') : run.over ? t('Ще раз') : t('Рушити'), run.isGoing);
    this.action.setStatus(this.state());
    const card = host.ctx.status.card(P);
    card.show(true);
    card.set({ title: run.centre === 'free' ? t('Чому 41:59') : NAMES[run.centre](), text: run.engineShort ? `${this.told()} ${t('На першій передачі двигун дає менше, ніж тут тримають шини, тож точка заїзду лежить нижче від кривої.')}` : this.told() });
  }

  /** What the car does now, in a line under the button. */
  private state(): string {
    const { run } = this;
    const { result } = run;
    if (run.over && result) return t('Заїзд скінчено. Найдужче авто тягнуло за поділу {split}: {g} g', { split: splitLabel(result.share), g: num(result.g, 2) });
    if (!run.isGoing) return run.time > 0 ? t('Пауза') : t('Стоїть на старті');
    return Number.isFinite(run.share) ? t('Зараз поділ {split}, розгін {g} g', { split: splitLabel(run.share), g: num(run.accelG, 2) }) : t('Зчеплення замикається');
  }

  /** What the road, the masses and the centre make of it, from the figures shown. */
  private told(): string {
    const { run, host } = this;
    const { curve, road, centre } = run;
    const { setup, stock } = host;
    const own = stock.four!.split;
    const best = splitLabel(curve.best);
    const alike = road === 'dry' || road === 'snow';
    if (centre === 'locked') {
      return alike
        ? t('Блокування вирівнює швидкості осей, тож поділ сам іде за навантаженням і виходить близьким до найкращого, {best}. Навпіл воно не ділить.', { best })
        : t('Блокування вирівнює швидкості осей, і поділ сам іде за тим, що тримають шини: найкращий тут {best}. Навпіл воно не ділить.', { best });
    }
    if (isAudi(centre)) {
      const [least, most] = centreRange(centre, run.split);
      const device = t('Пристрій Audi на шасі STI, модель. Шестерні дають передній осі {n} %, а блокування може зсунути цю частку в межах від {least} до {most} %.', { n: pct(centreDevice(centre).frontShare), least: pct(least), most: pct(most) });
      const fits = curve.best >= least && curve.best <= most;
      return `${device} ${fits ? t('Найкращого поділу, {best}, він досягає сам.', { best }) : t('Найкращий тут {best}, тож пристрій упирається в {limit} %.', { best, limit: pct(curve.best < least ? least : most) })}`;
    }
    if (!alike) return t('Вільні шестерні тримають свій поділ {split}, хоч найкращий тут {best}: вісь на льоду ковзає, а друга не отримує більше. Постав блокування.', { split: splitLabel(run.split), best });
    const [ownG, evenG] = [curveG(curve, own), curveG(curve, 0.5)];
    const figures = { best, own: splitLabel(own), ownG: num(ownG, 2), evenG: num(evenG, 2) };
    if (road === 'snow' && curve.best > own + SAME && evenG > ownG) return t('На снігу розгін слабкий, вага лишається спереду, і найкращий поділ зсувається вперед: {best}. Там 50:50 дає {evenG} g, а {own} лише {ownG} g.', figures);
    // The estimates are ours only until the visitor moves them.
    const ours = setup.cgHeightM === stock.cgHeightM && setup.frontShare === stock.frontShare;
    if (road === 'dry' && ours && Math.abs(curve.best - own) <= SAME) {
      return t('За наших оцінок ваги спереду ({phi} %) і висоти центра мас ({h} м) оптимум — {best}, поруч із {own}; зміни висоту центра мас.', { phi: weightPct(setup.frontShare), h: num(setup.cgHeightM, 2), best, own: figures.own });
    }
    if (best === figures.own) return t('Найкращий поділ і тут {best}, як у STI: до {bestG} g.', { best, bestG: num(curve.bestG, 2) });
    return t('Найкращий поділ тепер {best}: до {bestG} g. {own} дає {ownG} g.', { ...figures, bestG: num(curve.bestG, 2) });
  }

  private writeFigures(): void {
    const { host, run } = this;
    const { put } = host;
    const { curve } = run;
    host.stage.caption();
    const { bus } = run.flow.rig.veh;
    for (let k = 0; k < 4; k++) this.slip[k] = bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!;
    writeFourFigures(host, P, this.figuresOf, run.flow.rig.mode, host.stage.overlay, run.flow.setup.grounds);
    const own = host.stock.four!.split;
    const g = (v: number): string => t('{g} g', { g: num(v, 2) });
    // Two rows of one split would differ only by what its label rounds away.
    const same = splitLabel(curve.best) === splitLabel(own);
    put(`${P}-best-name`, same ? t('{split}, найкращий, як у STI', { split: splitLabel(own) }) : t('{split}, найкращий', { split: splitLabel(curve.best) }));
    put(`${P}-best`, g(curve.bestG));
    host.el(`${P}-own`).parentElement!.hidden = same;
    put(`${P}-own-name`, t('{split}, шестерні STI', { split: splitLabel(own) }));
    put(`${P}-own`, g(curveG(curve, own)));
    put(`${P}-even-name`, splitLabel(0.5));
    put(`${P}-even`, g(curveG(curve, 0.5)));
    for (const c of CENTRES) {
      const here = c === run.centre;
      const [least, most] = centreRange(c, run.split);
      const result = this.results.get(c) ?? (here ? run.result : null);
      const share = here && run.isGoing ? run.share : (result?.share ?? Number.NaN);
      host.el(`${P}-row-${c}`).toggleAttribute('data-on', here);
      put(`${P}-range-${c}`, c === 'locked' ? t('як тримають шини') : least === most ? t('{n} %', { n: pct(least) }) : t('{least}–{most} %', { least: pct(least), most: pct(most) }));
      const band = host.el(`${P}-band-${c}`).style;
      band.left = `${100 * least}%`;
      band.width = `max(3px, ${(100 * (most - least)).toFixed(1)}%)`;
      host.el(`${P}-best-${c}`).style.left = `${(100 * curve.best).toFixed(1)}%`;
      const mark = host.el(`${P}-live-${c}`);
      mark.hidden = !Number.isFinite(share);
      if (!mark.hidden) mark.style.left = `${(100 * Math.min(1, Math.max(0, share))).toFixed(1)}%`;
      put(
        `${P}-run-${c}`,
        here && run.isGoing ? (Number.isFinite(share) ? t('зараз {n} %', { n: pct(share) }) : t('рушає')) : result ? t('у заїзді {n} %, до {g} g', { n: pct(result.share), g: num(result.g, 2) }) : t('заїзду ще не було'),
      );
    }
    host.el(`${P}-chart`).setAttribute(
      'aria-label',
      t('Межа розгону залежно від поділу. Найкращий поділ {best}, {bestG} g; {own} дає {ownG} g, 50:50 дає {evenG} g.', {
        best: splitLabel(curve.best), bestG: num(curve.bestG, 2), own: splitLabel(own), ownG: num(curveG(curve, own), 2), evenG: num(curveG(curve, 0.5), 2),
      }),
    );
    const id = host.page.id;
    const why = t('Кожен ньютон тяги забирає в осі бічну силу. Поділ із перевагою задньої осі лишає передній більше на поворот, тож під газом авто менше виносить назовні, а завелика перевага вже закручує його.');
    const link = scenesOf(id).includes('corner') ? ` <a href="${layoutHref(id)}?s=corner">${t('Подивитися на повороті')}</a>` : '';
    const corner = host.el(`${P}-corner`);
    if (corner.dataset.for !== id + link) {
      corner.dataset.for = id + link;
      corner.innerHTML = why + link;
    }
  }
}
