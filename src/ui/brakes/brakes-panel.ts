// The brakes in the panel 'Setup' of a type's page (stage B8b), over the controls of the scene shown: as made, remembered as
// A and compared, the sets a car came with at one tap, and then the parameters that act in that scene (page-brakes.ts),
// in the designer's own rows (designer/control-rows.ts). The page owns the design and the address; the panel only says
// what the visitor asked for.

import { isNumericKey } from '../../brake-designer/constraints.ts';
import type { BrakeControl } from '../../brake-designer/controls.ts';
import type { BrakeDesign, DesignKey } from '../../brake-designer/design.ts';
import type { BrakePage, BrakeSceneId } from '../../data/brakes.ts';
import { t } from '../../i18n/t.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { controlRow, make, type ControlRow, type RowHost } from './designer/control-rows.ts';
import { brakeDesignerRoute, stateFromQuery } from './designer/route.ts';
import { fullName, GROUP_NAMES, groupOf, GROUPS, madeNote, numberText, optionName, type ControlGroup } from './designer/words.ts';
import { aQuery, brakesFromQuery, brakesPatch, elsewhere, isAsMade, optionOf, pageBase, pageOptions, rememberedIn, sceneControls, withOption, type PageOption, type Query } from './page-brakes.ts';
import { readChanges } from './changes.ts';
import { editPage, pageShare, SHARE_RANGE, shareRange, splitOf, withPageShare } from './setup.ts';
import { esc, inG, pct } from './words.ts';

export interface PanelHost {
  /** The visitor's change of the brakes. */
  edit(design: BrakeDesign): void;
  asMade(): void;
  remember(on: boolean): void;
  compare(on: boolean): void;
  href(to: RouteTarget): string;
}

/** What the panel shows. */
export interface PanelState {
  readonly page: BrakePage;
  readonly scene: BrakeSceneId;
  /** Of the page, in its order, with the name each has in the tabs. */
  readonly scenes: readonly BrakeSceneId[];
  sceneName(scene: BrakeSceneId): string;
  readonly design: BrakeDesign;
  readonly query: Query;
  /** A step of a demonstration has put its own brakes on the page. */
  readonly demo: boolean;
}

/** So many rows at most stand open all together. */
const FEW = 5;
/** So many changes are named; the rest are a number. */
const NAMED = 4;
/** The option of the car as it stands on the site, where a button needs a name for null. */
const OWN = 'own';

/** What an option is called on its button. */
export function optionText({ patch }: PageOption): string {
  if (patch.booster) return patch.booster === 'by-wire' ? t('По дроту') : t('Через гідравліку');
  return patch.materialF === 'carbon-ceramic' ? t('Кераміка PCCB') : t('Чавун');
}

/** What the row of the options is called: the sets of one car, or two pedals, of which the car came with one. */
export const optionsName = (options: readonly PageOption[]): string => (options.some(({ patch }) => patch.booster) ? t('Педаль') : t('Комплектація'));

/** What there is to say of the option worn; '' once something of it was changed. */
export function optionNote(option: PageOption | undefined): string {
  if (!option) return '';
  if (option.patch.booster === 'by-wire') return t('Як у Toyota Prius: нога тисне на пружину, а тиск створює насос. Чисел для такої педалі виробники не публікують, тож тут оцінки.');
  if (option.patch.booster) return t('як у цього авто');
  return option.id === null ? t('як на моделі сайту') : t('стандартні диски GT4');
}

/** A field as it is set, in words. */
export const valueText = (d: BrakeDesign, key: DesignKey): string =>
  isNumericKey(key) ? numberText(d, key) : typeof d[key] === 'boolean' ? (d[key] ? t('так') : t('ні')) : optionName(d, key, d[key] as string | number);

/** The set worn in place of the car's own: its name says all its sizes at once. */
const wornOption = (d: BrakeDesign): PageOption | undefined => {
  const option = optionOf(d);
  return option?.id == null ? undefined : option;
};

/** What these brakes have that the car's own have not; '' for the car as made. */
export function changesText(d: BrakeDesign): string {
  const option = wornOption(d);
  const keys = (Object.keys(brakesPatch(d)) as DesignKey[]).filter((key) => !option || !(key in option.patch));
  const named = [...(option ? [optionText(option)] : []), ...keys.slice(0, NAMED).map((key) => `${fullName(key)}: ${valueText(d, key)}`)];
  return [...named, ...(keys.length > NAMED ? [t('і ще змін: {n}', { n: keys.length - NAMED })] : [])].join('; ');
}

export class BrakesPanel {
  private state!: PanelState;
  private readonly host: PanelHost;
  private readonly rowHost: RowHost;
  private readonly rows = new Map<DesignKey, ControlRow>();
  private shown: readonly ControlRow[] = [];
  /** What the rows were laid out for. */
  private laid = '';
  private readonly open = new Map<ControlGroup, boolean>();
  private readonly asMade: HTMLButtonElement;
  private readonly keep: HTMLButtonElement;
  private readonly compare: HTMLButtonElement;
  private readonly aNote: HTMLElement;
  private readonly options: HTMLElement;
  private readonly share: HTMLElement;
  private readonly groups: HTMLElement;
  private readonly others: HTMLElement;
  private readonly made: HTMLElement;
  private readonly designer: HTMLAnchorElement;

  constructor(root: HTMLElement, host: PanelHost) {
    this.host = host;
    const panel = this;
    this.rowHost = {
      get design(): BrakeDesign {
        return panel.state.design;
      },
      edit: (key, value) => host.edit(editPage(panel.state.design, key, value, panel.state.page.balance)),
    };
    root.innerHTML = `<div class="brk-acts">
      <button type="button" class="btn" id="brk-as-made">${t('Заводські')}</button>
      <button type="button" class="btn" id="brk-remember"></button>
      <button type="button" class="btn" id="brk-compare">${t('Порівняти')}</button>
    </div>
    <p class="brk-note" id="brk-a-note"></p>
    <div class="brk-ctl" id="brk-options"><span class="brk-ctl-head"><span id="brk-options-name"></span></span><div class="segmented" id="brk-option" role="group" aria-labelledby="brk-options-name"></div><p class="brk-note" id="brk-option-note"></p></div>
    <div class="brk-ctl" id="brk-share">
      <label class="brk-ctl-head" for="brk-share-range"><span>${t('Частка сили на передній осі')}</span><output id="brk-share-value" for="brk-share-range"></output></label>
      <input type="range" id="brk-share-range" min="${SHARE_RANGE.min}" max="${SHARE_RANGE.max}" step="${SHARE_RANGE.step}" />
      <p class="brk-note" id="brk-share-note"></p>
      <p class="brk-note" id="brk-valve-note"></p>
    </div>
    <div id="brk-groups"></div>
    <p class="brk-note" id="brk-others"></p>
    <p class="brk-note" id="brk-made"></p>
    <p class="brk-note"><a id="brk-designer">${t('Відкрити ці гальма в конструкторі')}</a></p>`;
    const el = <T extends HTMLElement>(id: string): T => root.querySelector<T>(`#${id}`)!;
    this.asMade = el('brk-as-made');
    this.keep = el('brk-remember');
    this.compare = el('brk-compare');
    this.aNote = el('brk-a-note');
    this.options = el('brk-options');
    this.share = el('brk-share');
    this.groups = el('brk-groups');
    this.others = el('brk-others');
    this.made = el('brk-made');
    this.designer = el('brk-designer');
    this.asMade.addEventListener('click', () => host.asMade());
    this.keep.addEventListener('click', () => host.remember(!rememberedIn(this.state.query).has));
    this.compare.addEventListener('click', () => host.compare(!rememberedIn(this.state.query).compared));
    onSegment(el('brk-option'), (v) => {
      const { design } = this.state;
      const option = pageOptions(design.car).find(({ id }) => (id ?? OWN) === v);
      if (option) host.edit(withOption(design, option));
    });
    el<HTMLInputElement>('brk-share-range').addEventListener('input', (event) => {
      const { design, page } = this.state;
      host.edit(withPageShare(design, page.balance!, Number((event.target as HTMLInputElement).value)));
    });
  }

  show(state: PanelState): void {
    const before = this.state as PanelState | undefined;
    this.state = state;
    const { design, query, scene } = state;
    if (before?.page !== state.page) {
      this.made.textContent = madeNote(design.car);
      const options = pageOptions(design.car);
      this.options.hidden = options.length === 0;
      this.options.querySelector('#brk-options-name')!.textContent = optionsName(options);
      this.options.querySelector('#brk-option')!.innerHTML = options.map((o) => `<button type="button" data-v="${o.id ?? OWN}" aria-pressed="false">${esc(optionText(o))}</button>`).join('');
    }
    this.writeActions(query, design);
    const option = optionOf(design);
    setSegment(this.options.querySelector<HTMLElement>('#brk-option')!, option ? (option.id ?? OWN) : '');
    this.options.querySelector('#brk-option-note')!.textContent = optionNote(option);
    this.writeShare();
    this.layOut(sceneControls(scene, design));
    for (const row of this.shown) row.sync(design);
    this.writeOthers();
    this.designer.href = this.host.href(brakeDesignerRoute(design, stateFromQuery(query, design.car)));
  }

  private writeActions(query: Query, design: BrakeDesign): void {
    const { has, compared } = rememberedIn(query);
    this.asMade.disabled = !this.state.demo && isAsMade(query);
    this.keep.textContent = has ? t('Забути A') : t('Запам’ятати як A');
    this.compare.setAttribute('aria-pressed', String(compared));
    const a = aQuery(query);
    const changes = a && changesText(brakesFromQuery(a, design.car));
    this.aNote.textContent = a ? t('A: {what}', { what: changes || t('гальма як із заводу') }) : has ? t('A збережено: «Порівняти» знову покаже її поруч.') : '';
  }

  private writeShare(): void {
    const { scene, page, design } = this.state;
    const { balance } = page;
    this.share.hidden = scene !== 'balance' || !balance;
    if (this.share.hidden || !balance) return;
    const el = <T extends HTMLElement>(id: string): T => this.share.querySelector<T>(`#${id}`)!;
    const range = el<HTMLInputElement>('brk-share-range');
    const { min, max } = shareRange(design, balance);
    const share = pageShare(design, balance);
    // The ends stand on steps, or a step from them would not be a whole one.
    range.min = String(Math.ceil(min / SHARE_RANGE.step - 1e-6) * SHARE_RANGE.step);
    range.max = String(Math.floor(max / SHARE_RANGE.step + 1e-6) * SHARE_RANGE.step);
    range.value = String(share);
    el('brk-share-value').textContent = t('{n} %', { n: pct(share) });
    const own = pageShare(pageBase(design.car), balance);
    el('brk-share-note').textContent = `${share === own ? balance.how() : t('у цього авто {n} %', { n: pct(own) })}. ${design.brakeR === 'drum' ? t('Повзунок змінює колісні циліндри задніх гальм') : t('Повзунок змінює поршні задніх гальм')}`;
    const { valve } = splitOf({ brakes: design }, balance);
    // The electronics are the scene's own switch under this panel, and a valve has nothing left to do beside them.
    const ebd = !this.state.demo && readChanges(this.state.query.b).ebd === true;
    el('brk-valve-note').textContent = ebd && design.limiter ? t('Силу ззаду регулює EBD, тож регулятор тут нічого не змінює.') : valve.kind === 'limiter' ? t('Регулятор стримує задні гальма, починаючи з {g}.', { g: inG(valve.kneeG) }) : design.limiter ? t('Задні гальма стримує пружина біля педалі: вона діє навіть за найлегшого натиску, тож уже врахована в частці.') : '';
  }

  /** The rows by groups, laid out anew only when other controls apply. */
  private layOut(controls: readonly BrakeControl[]): void {
    const laid = `${this.state.scene} ${controls.map((c) => c.key).join()}`;
    if (laid === this.laid) return;
    this.laid = laid;
    this.shown = controls.map((c) => {
      const row = this.rows.get(c.key) ?? controlRow(this.rowHost, c, 'brk-d-');
      this.rows.set(c.key, row);
      return row;
    });
    const few = controls.length <= FEW;
    // The rows move to new groups, and a row that is moved lets go of the keyboard.
    const held = this.groups.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    this.groups.replaceChildren(
      ...GROUPS.flatMap((group) => {
        const rows = this.shown.filter((row) => groupOf(row.control.key) === group);
        if (rows.length === 0) return [];
        const box = make('details', 'bkd-group');
        box.open = this.open.get(group) ?? (few || group === 'F');
        const name = make('summary', '', GROUP_NAMES[group]());
        name.addEventListener('click', () => this.open.set(group, !box.open));
        box.append(name, ...rows.map((row) => row.root));
        return [box];
      }),
    );
    if (held?.isConnected) held.focus({ preventScroll: true });
  }

  /** What was changed in another scene stays on the car, and has no row in this one. */
  private writeOthers(): void {
    const { state } = this;
    const { design, scene, scenes } = state;
    // The set worn stands on its button above, whatever the scene.
    const option = wornOption(design);
    const list = elsewhere(design, scene, scenes).filter(({ key }) => !option || !(key in option.patch));
    this.others.textContent = list.length ? t('Змінено також: {list}. У дужках — сцена, де це змінюють.', { list: list.map(({ key, scene: at }) => `${fullName(key)} (${state.sceneName(at)})`).join(', ') }) : '';
  }
}
