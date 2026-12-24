// The designer page (`#/designer`) inside the engines section: what its DesignerPage asks of the page around it.
// The designer's chunk starts here (chunks.ts): its code loads the first time the page is opened.
//
// The page stands on the shared regions (the plan of one layout, the designer's row of its matrix): the shell's
// TitleBlock carries the page's name, the design's line and figures, 'All engines: N' without neighbours and the modes 'Overview / On the
// dyno'; the right panel is 'Parameters' and the left one 'Performance', both in the shell's frame.

import { encodeDesign } from '../../designer/codec.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { sectionQuery, type Route } from '../../shell/routes.ts';
import { DesignerPage, designerAddress } from '../designer/designer-page.ts';
import { designerFigures, designerTitle } from './designer-title.ts';
import { $ } from './dom.ts';
import type { EnginesSection } from './section.ts';
import { UnreadLink } from '../widgets/unread-link.ts';

export { DesignerPage };

export class DesignerHost {
  readonly page: DesignerPage;
  private readonly section: EnginesSection;
  private lastDistress = 0;
  private lastZones: { safe: number; failure: number; cut: number } | null = null;
  /** The page stands on the shared regions now (regions()). */
  private framed = false;
  /** What the TitleBlock was last given, so that a change elsewhere in the design does not lay the page out again. */
  private titleShown = '';
  private dynoShown = false;
  private readonly unread: UnreadLink;

  constructor(section: EnginesSection) {
    this.section = section;
    const s = section;
    this.unread = new UnreadLink(s.ctx.status);
    this.page = new DesignerPage({
      showEngine(next) {
        s.showEngine(next, true);
      },
      sameShape(next) {
        s.features.sameShape(next);
      },
      heading: () => {
        this.syncHeading();
      },
      showParams: () => s.ctx.panels.reveal('right'),
      soundEngine: (next, perf) => {
        const running = s.drive.snapshot().state === 'running';
        s.drive.setEngine(next);
        // Mixture, ignition and boost change the systems' numbers without changing the model.
        s.features.systems.retune(next);
        s.features.setDynoEngine(next, { kind: 'designer', design: this.page.current, perf });
        if (running && !perf.catches) s.drive.stop();
      },
      setTrim(trim) {
        s.drive.setTrim(trim);
      },
      wreck: () => {
        s.features.dyno?.abort('broken');
        s.drive.bang();
        s.drive.setDistress(0);
        s.drive.stop();
        // A repaired engine must not start at the throttle that just killed it.
        s.dash.pedal.letGo();
        // A title, so the phone's collapsed strip names the breakdown instead of repeating its whole sentence.
        s.cards.wreck.set({ title: t('Двигун зламався'), text: this.page.wreckMessage, tone: 'bad' });
        s.cards.wreck.show(true);
        s.cards.strain.show(false);
      },
      zones: (safe, failure, cut) => {
        this.lastZones = { safe, failure, cut };
        this.applyZones();
      },
      health: (share, suffering, distress) => {
        const percent = Math.round(share * 100);
        $('health-bar').style.width = `${percent}%`;
        $('health-bar').classList.toggle('low', share < 0.35);
        $('health-value').textContent = percentText(percent);
        $('health').setAttribute('aria-valuenow', String(percent));
        if (suffering) s.cards.strain.set({ text: t('Зношується: {part}', { part: suffering.toLowerCase() }), tone: 'warn' });
        s.cards.strain.show(!!suffering);
        if (distress !== this.lastDistress) {
          this.lastDistress = distress;
          s.drive.setDistress(distress);
        }
        if (share === 1) s.cards.wreck.show(false);
      },
      showFailure(part) {
        s.model?.setFailure(part);
      },
      carCard: () => s.ctx.status.card('into-car'),
    });
    $('designer-host').append(this.page.controlsHost);
    $('results-host').append(this.page.results.root);
  }

  /** The rev limit draws the dial, exactly as in the catalogue. Zones are added on top of it. */
  applyZones(): void {
    if (!this.lastZones || !this.section.onDesigner) return;
    const { safe, failure, cut } = this.lastZones;
    this.section.dash.zones(safe, failure, cut);
  }

  /** On the dyno, or on the way there while its code loads. */
  private get onDyno(): boolean {
    const dyno = this.section.features.dyno;
    return dyno ? dyno.isActive : sectionQuery('engines', this.section.ctx.router.current.query).m === 'dyno';
  }

  /**
   * Puts the page onto the shared regions (on) or takes it off them, as the designer is opened or left for another page
   * of the section: the panels' frame, and the design's name and modes in the TitleBlock.
   */
  regions(on: boolean): void {
    const { ctx } = this.section;
    if (on === this.framed) return;
    this.framed = on;
    this.titleShown = '';
    if (!on) {
      this.unread.close();
      ctx.title.set(null);
    }
    ctx.panels.frame(on ? { kind: 'designer', left: true } : null);
    if (on) this.syncHeading();
  }

  /**
   * Each address of the designer. One that names the design on the page, or none (a mode's tab, the menu's tab), keeps
   * it: nothing is rebuilt or heard anew, and the address gets the design's code back. Another one loads its design.
   * On the page already, an address without m=dyno is the overview: the dyno comes off.
   */
  enter(route: Route): void {
    const page = this.page;
    const wasShown = page.isActive;
    const code = route.path[0];
    if (wasShown && (code === undefined || code === encodeDesign(page.current))) {
      const { router } = this.section.ctx;
      router.replace(designerAddress(page.current, router.current));
      page.intoCar.enter(router.current);
    } else {
      const design = DesignerPage.designFromRoute(route);
      page.enter(design);
      this.unread.opened(route.path, design !== null);
    }
    if (wasShown && sectionQuery('engines', route.query).m !== 'dyno') this.section.features.dropDyno();
    this.syncHeading();
  }

  /** Each frame while the page is shown: the modes follow the dyno, which its own buttons switch too. */
  frame(rpm: number, running: boolean, throttle: number, dt: number, valves: Parameters<DesignerPage['frame']>[4]): void {
    this.page.frame(rpm, running, throttle, dt, valves);
    // Only the dyno's own buttons change it between addresses, and only once its code is here: before that the address
    // says it (enter), and reading the address each frame would parse the design's long code sixty times a second.
    const dyno = this.section.features.dyno;
    if (dyno && dyno.isActive !== this.dynoShown) this.syncHeading();
  }

  syncHeading(): void {
    if (!this.framed || !this.section.onDesigner || this.section.away) return;
    const onDyno = this.onDyno;
    this.dynoShown = onDyno;
    const { intoCar } = this.page;
    const figures = designerFigures(this.page.performance, this.page.strength);
    const state = { ...designerTitle(this.page.title, this.page.summary, onDyno, figures, intoCar.actions()), ...intoCar.title() };
    const key = JSON.stringify([state, 'wayBack' in state]);
    if (key === this.titleShown) return;
    this.titleShown = key;
    this.section.ctx.title.set(state);
  }
}
