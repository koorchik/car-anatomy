// The oil-on-track page (`#/sump`) inside the engines section: its own panel, dash and live card, the X-ray with the oil
// layer on. The page's code is a chunk of its own (chunks.ts) and loads the first time the page is visited.
//
// The page stands on the shared regions as a tool page of the engines (the plan of one layout, the oil's row of its
// matrix): the shell's TitleBlock carries 'Oil on track', the engine and car under it, and ItemNav walks the page's
// own list of engines in their cars (walk.ts) with 'All engines'; the right panel is 'About oil / Setup' in the shell's
// frame; the live readout is a status card; the tool row has the views, and the speeds stand inactive with their
// reason, because the lap keeps its own clock (×1 and ×¼ in the dash).

import { levelWhenIdle } from '../../designer/engine-level.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { SystemLayer } from '../../scene/systems/layer.ts';
import { t } from '../../i18n/t.ts';
import type { StatusCard, TitleState } from '../../shell/section.ts';
import { lapTraceSpec } from '../../vehicle/lap-trace-load.ts';
import type { SumpHost, SumpPage } from '../sump/sump-page.ts';
import { SUMP } from './chunks.ts';
import { $ } from './dom.ts';
import type { EnginesSection } from './section.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class SumpMode {
  on = false;
  page: SumpPage | null = null;
  /** The oil layer's own flat surface, once it has given way to the page's sloshing oil. */
  flattenedLayer: SystemLayer | null = null;
  readonly host: SumpHost;
  private readonly section: EnginesSection;
  private oilLayerBefore = false;
  /** The force arrows are about the crank, not the oil: they are put away on the oil page and come back after it. */
  private forcesBefore = false;
  /** The view and the explode slider before the page, given back on leaving it. */
  private viewBefore: ViewMode = 'xray';
  private explodeBefore = 0;
  /** The page wants its engine heard: a start that lands after the page has gone or gone quiet is dropped. */
  private soundWanted = false;
  /** The torque map the lap-trace load on the crank was built for, or null while none is on it. */
  private lapMap: EngineTorqueMap | null = null;
  /** The live card of the oil over the stage, made with the page. */
  private card: StatusCard | null = null;
  /** The panel's tab 'About oil', made with the page (the tab 'Setup' is the skeleton's #sump-host). */
  private aboutBody: HTMLElement | null = null;
  /** The section's switches in the tool row (the layers, the vibrations) this page put away, given back on leaving. */
  private toolsAway: HTMLElement[] = [];
  /** What the page says of itself in the TitleBlock once its code has said the engine and car, with its own list. */
  private heading: TitleState | null = null;

  constructor(section: EnginesSection) {
    this.section = section;
    const s = section;
    this.host = {
      showEngine: (next, keepCamera) => {
        s.drive.setEngine(next);
        s.showEngine(next, keepCamera);
        // An engine from the designer has no loudness of its own.
        levelWhenIdle(next, (step) => s.ctx.idle.add(step), () => this.on && s.engine === next, (_, trim) => s.drive.setTrim(trim));
        if (!keepCamera) this.lookAtOil();
        return s.model!;
      },
      heading: (title, sub, walk) => {
        this.heading = { title, sub: esc(sub), walk };
        this.syncHeading();
      },
      status: (content, more) => {
        const card = this.card;
        if (!card) return;
        card.set(content);
        // The card writes its title and line anew when they change: the further lines go back under them.
        if (more.parentElement !== card.el) card.el.append(more);
      },
      volume: {
        get: () => s.ctx.audio.level.volume,
        set: (value) => s.ctx.audio.level.setVolume(value),
        // The page's sound button is its sound on and off: switched on it must not stay silent under a mute left on.
        unmute: () => s.ctx.audio.level.setMuted(false),
      },
      // The lap drives the engine under load (lap-trace-load.ts), not through drive.lock: the locked path has no boost.
      sound: (lap) => {
        const drive = s.drive;
        const was = this.soundWanted;
        this.soundWanted = lap !== null;
        if (lap === null) {
          this.dropLapLoad();
          drive.lock(null);
          drive.setPedal(0);
          drive.stop();
          return;
        }
        const state = drive.snapshot().state;
        if (!drive.wantsRunning || state === 'off' || state === 'stopping') {
          s.demoMode = false;
          // The page may have been left, or the sound switched off, while the audio was starting.
          void drive.startWhenReady(() => this.soundWanted && this.on);
        }
        if (!was) drive.lock(null);
        if (lap === 'idle') {
          // The car stands: the engine idles on its own with the pedal up.
          if (this.lapMap) drive.loadCommand({ kind: 'lap-trace', action: 'off' });
          drive.setPedal(0);
          return;
        }
        if (lap.map !== this.lapMap) {
          this.lapMap = lap.map;
          drive.setTorqueMap(lap.map);
          drive.setLoad(lapTraceSpec(lap.map));
        }
        drive.setPedal(lap.throttle);
        drive.loadCommand({ kind: 'lap-trace', action: 'follow', rpm: lap.rpm, rate: lap.rate, throttle: lap.throttle });
      },
      oilSupply(share) {
        s.features.systems.sim.oilSupply = share;
      },
      showFailure(part) {
        s.model?.setFailure(part);
      },
    };
  }

  /** Takes the lap-trace load off the crank, if the page put one there. */
  private dropLapLoad(): void {
    if (!this.lapMap) return;
    this.lapMap = null;
    this.section.drive.setLoad(null);
    this.section.drive.setTorqueMap(null);
  }

  /** Looks at the bottom half of the engine, where the oil is: the oil page's home view. */
  lookAtOil(): void {
    const stage = this.section.ctx.stage;
    const drop = 0.15 * stage.camera.position.distanceTo(stage.controls.target) * Math.tan((stage.camera.fov * Math.PI) / 360);
    stage.controls.target.y -= drop;
    stage.camera.position.y -= drop;
  }

  /**
   * Puts the page onto the shared regions (on) or takes it off them: the TitleBlock in place of the section's own name
   * and buttons, the panel's frame with its two tabs, the status card, and the tool row without the section's switches
   * and 'Take apart', which are the catalogue's.
   */
  private regions(on: boolean): void {
    const s = this.section;
    const { ctx } = s;
    // The page's name stands at once, before its code is here to say the engine.
    this.heading = null;
    if (on) this.syncHeading();
    // The tabs' bodies carry their tab only on this page: the frame shows every marked body once a page leaves it.
    const settings = $('sump-host');
    const about = this.aboutBody;
    if (on) {
      settings.dataset.panelTab = 'settings';
      if (about) {
        about.dataset.panelTab = 'about';
        // Hidden when the page was left: shown again for the frame, which then hides it if 'Setup' is the tab chosen.
        about.hidden = false;
      }
    } else {
      delete settings.dataset.panelTab;
      if (about) delete about.dataset.panelTab;
    }
    // Named before the section's words are here and the frame takes over, so the panel does not read as the catalogue's.
    if (on) ctx.slots.panelTitle.textContent = t('Про оливу');
    ctx.panels.frame(on ? { kind: 'catalogue', settings: true, about: t('Про оливу') } : null);
    if (!on) {
      // The frame gives back the bodies its tabs hid: this page's stay away with it.
      settings.hidden = true;
      if (about) about.hidden = true;
    }
    this.card?.show(on);
    // The layers keep the oil on and the lap holds the crank: their switches and the slider are the catalogue's.
    const box = $('systems-tool').parentElement!;
    if (on) {
      this.toolsAway = [...box.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.hidden && !el.hasAttribute('data-section-away'));
      for (const el of this.toolsAway) el.hidden = true;
      ctx.tools.explode(null);
    } else {
      for (const el of this.toolsAway) el.hidden = false;
      this.toolsAway = [];
      ctx.tools.explode(s.onExplode);
      // The slider comes back at the value the visitor left it at, and the model with it.
      const slider = $<HTMLInputElement>('explode');
      slider.value = String(this.explodeBefore);
      slider.dispatchEvent(new Event('input'));
    }
  }

  /**
   * The page's name in the TitleBlock: 'Oil on track' at once, then the engine and car with the page's own list. The
   * section redraws the TitleBlock on its own occasions (EnginesSection.publishTitle) and asks this page for its words.
   */
  syncHeading(): void {
    if (this.on) this.section.ctx.title.set(this.heading ?? { title: t('Олива на треку') });
  }

  /** In and out of the page. */
  set(on: boolean): void {
    const s = this.section;
    const { stage, view, time, panels } = s.ctx;
    const { balance, systems } = s.features;
    this.on = on;
    document.body.classList.toggle('sump-mode', on);
    for (const id of ['sump-host', 'sump-dash']) $(id).hidden = !on;
    if (on) {
      if (s.onDesigner) {
        s.designer?.page.leave();
        s.designer?.regions(false);
        s.onDesigner = false;
        document.body.classList.remove('designer-mode');
        $('designer-host').hidden = true;
        $('results-panel').hidden = true;
        $('health').hidden = true;
      }
      // Out of the catalogue's frame first, which shows again the body its tabs hid; then the catalogue's bodies away, so
      // that this page's frame (regions) neither shows nor hides them.
      panels.frame(null);
      $('article').hidden = true;
      s.settings.root.hidden = true;
      // The lap puts its own load on the crank (lap-trace-load.ts), in place of the dyno's.
      s.features.dropDyno();
      this.forcesBefore = balance?.isOn ?? false;
      balance?.show(false);
      // The lap works the pedal and lets it go on leaving: a held pedal would come back showing a throttle the engine no longer gets.
      s.dash.pedal.letGo();
      s.drive.stop();
      this.viewBefore = view.mode;
      this.explodeBefore = s.explode;
      s.explode = 0;
      s.model?.setExplode(0);
      systems.setExplode(0);
      stage.fitScale = 0.6;
      // The oil stays in view: no slow orbit here.
      stage.setOrbit(false);
      view.set('xray');
      this.oilLayerBefore = systems.isOn('oil');
      if (!this.oilLayerBefore) systems.toggle('oil', false);
      panels.setOpen('right', window.innerWidth > 860);
      this.regions(true);
    } else {
      this.page?.leave();
      this.soundWanted = false;
      this.dropLapLoad();
      s.drive.lock(time.mode === 'slow' ? s.slowRpm : null);
      // The next engine is built with these; the explode slider comes back with its value (regions).
      view.set(this.viewBefore);
      this.regions(false);
      if (!this.oilLayerBefore && systems.isOn('oil')) systems.toggle('oil', false);
      systems.sim.oilSupply = 1;
      if (this.forcesBefore) balance?.show(true);
      s.features.catchUp();
      stage.fitScale = 0.68;
      stage.setOrbit(true);
    }
    // Space plays the lap here and , . move through it; the layer keys and the ignition stay off. The speeds stand
    // inactive here (EnginesSection.time) and come back after.
    s.useKeys();
    s.ctx.time.refresh();
    s.syncSlowTool();
    panels.relayout();
  }

  /** Each address of the page: loads its code the first time, then hands it the route. */
  enter(): void {
    const s = this.section;
    const code = SUMP.load();
    if (!this.page) s.ctx.loading.part(code);
    code.then(({ SumpPage }) => {
      // Another section may be shown by now: the page is made when its address is opened again.
      if (!this.on || s.away) return;
      if (!this.page) {
        const { slots, status } = this.section.ctx;
        this.page = new SumpPage(this.host);
        $('sump-host').append(this.page.settings);
        $('sump-dash').append(this.page.dash);
        const about = document.createElement('div');
        about.className = 'panel-scroll';
        about.id = 'sump-about';
        about.tabIndex = 0;
        about.dataset.panelTab = 'about';
        about.append(this.page.about);
        slots.panel.add(about);
        this.aboutBody = about;
        this.card = status.card('sump');
        this.card.el.classList.add('sump-card');
        this.card.show(true);
        // The frame came before the tab did: it shows the tab chosen now.
        this.section.ctx.panels.frame({ kind: 'catalogue', settings: true, about: t('Про оливу') });
      }
      this.page.enter(this.section.ctx.router.current);
      this.section.ctx.panels.relayout();
    }, () => undefined);
  }
}
