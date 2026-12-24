// The page «Inside the cylinder» (`#/cylinder`) inside the engines section: one cylinder on the stage in place of the
// engine, its own panel and dash. The page's code is a chunk of its own (chunks.ts) and loads on the first visit.
//
// A tool page on the shared regions, as the oil on track is (sump-host.ts): the shell's TitleBlock carries the page's
// name, the engine under it and its neighbours; the right panel is 'About the cylinder / Setup' in the shell's frame;
// the tool row has the views and the speeds. Leaving gives everything back: the engine's model waits off the stage.

import { t } from '../../i18n/t.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { CylinderModel } from '../../scene/cylinder/cylinder-model.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { narrowStage, phoneLayout } from '../../shell/phone.ts';
import type { StatusCard, TimeCapabilities, TimeMode, TitleState } from '../../shell/section.ts';
import type { CylinderPage } from '../cylinder/cylinder-page.ts';
import { CYLINDER } from './chunks.ts';
import { $ } from './dom.ts';
import type { EnginesSection } from './section.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Along the crank and a little from the exhaust's side and above: the cut faces the viewer and the piston's crown shows. */
const HOME: [number, number, number] = [0.2, 0.17, 1];
/** How large the chamber and the stroke stand in the free part of the stage. */
const FIT = 0.86;
/** The dash and the tool row under the stage, px: the piston's lowest place is seen over them where the window is high enough. */
const DASH = 300;
const ROW = 92;
/** The views of the camera: the whole cylinder, or the chamber close by, where the flame is. */
type Look = 'whole' | 'chamber';

export class CylinderMode {
  on = false;
  page: CylinderPage | null = null;
  private readonly section: EnginesSection;
  private viewBefore: ViewMode = 'xray';
  private timeBefore: TimeMode = 'readable';
  private forcesBefore = false;
  private explodeBefore = 0;
  private aboutBody: HTMLElement | null = null;
  /** The section's switches in the tool row, which are the engine's: put away on this page. */
  private toolsAway: HTMLElement[] = [];
  private heading: TitleState | null = null;
  /** Why the engine asked for is not shown; made when there is first something to say. */
  private card: StatusCard | null = null;
  /** The freeze the camera has gone home for (TimeControl.frozen). */
  private homedFor: FreezeOptions | null = null;
  /** The tab 'Setup' and the dash, made on the first visit: the other pages of the engines carry nothing of this one. */
  private places: { settings: HTMLElement; dash: HTMLElement } | null = null;
  /** The page's own switch in the tool row, and what it stands at. */
  private lookTool: HTMLElement | null = null;
  private look: Look = 'whole';

  /** Taken off the stage for one of another compression, and how many frames ago. */
  private readonly replaced: Array<{ model: CylinderModel; frames: number }> = [];

  constructor(section: EnginesSection) {
    this.section = section;
  }

  /**
   * A model's shaders go with the last model that uses them, and to compile them again takes a third of a second. So the
   * cylinder replaced goes only after the frame that has drawn the new one with the same shaders.
   */
  private disposeReplaced(now: boolean): void {
    while (this.replaced.length && (now || this.replaced[0]!.frames > 0)) this.replaced.shift()!.model.dispose();
    for (const old of this.replaced) old.frames++;
  }

  private makePlaces(): { settings: HTMLElement; dash: HTMLElement } {
    if (this.places) return this.places;
    const { slots } = this.section.ctx;
    slots.panel.add('<div class="panel-scroll" id="cylinder-host" tabindex="0" hidden></div>');
    slots.afterDash.add('<footer class="cylinder-dash" id="cylinder-dash" hidden></footer>');
    this.places = { settings: $('cylinder-host'), dash: $('cylinder-dash') };
    return this.places;
  }

  /** The switch of the camera's views, made on the first visit too. */
  private makeLookTool(): HTMLElement {
    if (this.lookTool) return this.lookTool;
    const box = document.createElement('div');
    box.className = 'tool';
    box.innerHTML = `<span class="tool-label">${t('Показати')}</span><div class="segmented" role="group" aria-label="${t('Показати')}"><button type="button" data-look="whole">${t('Весь циліндр')}</button><button type="button" data-look="chamber">${t('Камера згоряння')}</button></div>`;
    box.addEventListener('click', (event) => {
      const look = (event.target as Element).closest<HTMLElement>('[data-look]')?.dataset.look;
      if (look === 'whole' || look === 'chamber') this.lookAt(look);
    });
    this.lookTool = box;
    this.section.ctx.tools.add(box);
    return box;
  }

  /**
   * Brings the camera to a view; `atOnce` where the page was laid out anew and the stage has framed the whole again,
   * `sameSide` to look from where the visitor has turned the camera to.
   */
  lookAt(look: Look, atOnce = false, sameSide = false): void {
    this.look = look;
    for (const button of this.lookTool?.querySelectorAll<HTMLElement>('[data-look]') ?? []) button.setAttribute('aria-pressed', String(button.dataset.look === look));
    const { stage } = this.section.ctx;
    const model = this.page?.model;
    if (!model || !this.on) return;
    const options = { ...(sameSide ? {} : { direction: HOME }), ...(atOnce ? { durationS: 0 } : {}) };
    // On an upright phone the page's name takes the top of the stage, and the width is what bounds the picture; a demonstration's
    // sheet takes the bottom half too.
    const phone = narrowStage();
    const box = !phone ? model.chamberBox() : this.page!.inDemo ? model.chamberBox(1.25, 1.95) : model.chamberBox(2.2);
    if (look === 'chamber') stage.focus(box, options);
    else if (!atOnce) stage.focusWhole(options);
  }

  /** What stands over the stage on a desktop: the page's name on the left, and under the cylinder the tool row. */
  cover(width: number, height: number): { left: number; top: number; bottom: number } {
    return { left: Math.round(Math.min(440, width * 0.3)), top: 118, bottom: height > 820 ? DASH + ROW : 0 };
  }

  /** The page has its places: the charts take theirs, and a close look comes back after the stage framed the whole. */
  laidOut(small: boolean): void {
    this.page?.resize(small);
    this.lookAt(this.look, true);
  }

  /** The page's name at once, then the engine under it with the page's own list. */
  syncHeading(): void {
    if (this.on) this.section.ctx.title.set(this.heading ?? { title: t('Усередині циліндра') });
  }

  /** The speeds of the page, before its code is here too. */
  time(): TimeCapabilities {
    return CYLINDER.value?.cylinderTime(this.page?.rpm ?? null) ?? { modes: ['readable'] };
  }

  /** Onto the shared regions, or off them. */
  private regions(on: boolean): void {
    const s = this.section;
    const { ctx } = s;
    this.heading = null;
    if (on) this.syncHeading();
    // The bodies carry their tab only here: the frame shows every marked body once a page leaves it (sump-host.ts).
    const { settings } = this.makePlaces();
    const about = this.aboutBody;
    if (on) {
      settings.dataset.panelTab = 'settings';
      if (about) {
        about.dataset.panelTab = 'about';
        about.hidden = false;
      }
    } else {
      delete settings.dataset.panelTab;
      if (about) delete about.dataset.panelTab;
    }
    this.panelFrame(on);
    if (!on) {
      this.card?.show(false);
      settings.hidden = true;
      if (about) about.hidden = true;
    }
    const box = $('systems-tool').parentElement!;
    if (on) {
      this.toolsAway = [...box.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.hidden && !el.hasAttribute('data-section-away'));
      for (const el of this.toolsAway) el.hidden = true;
      this.makeLookTool().hidden = false;
      this.lookAt(this.look, true);
      ctx.tools.explode(null);
    } else {
      if (this.lookTool) this.lookTool.hidden = true;
      for (const el of this.toolsAway) el.hidden = false;
      this.toolsAway = [];
      ctx.tools.explode(s.onExplode);
      const slider = $<HTMLInputElement>('explode');
      slider.value = String(this.explodeBefore);
      slider.dispatchEvent(new Event('input'));
    }
  }

  private panelFrame(on: boolean): void {
    this.section.ctx.panels.frame(on ? { kind: 'catalogue', settings: true, about: t('Про циліндр'), first: 'settings' } : null);
  }

  /** In and out of the page. */
  set(on: boolean): void {
    const s = this.section;
    // Its card closes first, while the page is still there to be put back.
    if (!on) s.ctx.demos.offer([]);
    const { stage, time, panels } = s.ctx;
    const { balance } = s.features;
    this.on = on;
    document.body.classList.toggle('cylinder-mode', on);
    const { settings, dash } = this.makePlaces();
    settings.hidden = !on;
    dash.hidden = !on;
    if (on) {
      s.leaveDesigner();
      panels.frame(null);
      $('article').hidden = true;
      s.settings.root.hidden = true;
      s.features.dropDyno();
      this.forcesBefore = balance?.isOn ?? false;
      balance?.show(false);
      // The cylinder is worked out, not heard: the engine stops and waits off the stage.
      s.dash.pedal.letGo();
      s.drive.lock(null);
      s.drive.stop();
      this.explodeBefore = s.explode;
      this.timeBefore = time.mode;
      if (s.model) stage.release(s.model);
      stage.setOrbit(false);
      this.lookAtCut();
      panels.setOpen('right', !phoneLayout());
      this.regions(true);
    } else {
      this.leave();
      // Back on the stage before the catalogue loads its engine, which disposes the model it finds there.
      stage.fitScale = 0.68;
      if (s.model) s.placeModel(s.model, false);
      this.regions(false);
      if (this.forcesBefore) balance?.show(true);
      s.features.catchUp();
      stage.setOrbit(true);
    }
    s.useKeys();
    time.refresh();
    if (!on) time.open(this.timeBefore);
    s.syncSlowTool();
    panels.relayout();
  }

  /** Another section comes: the page waits, its cylinder off the stage, and the views are as the page found them. */
  leave(): void {
    const { stage, view } = this.section.ctx;
    this.page?.leave();
    this.disposeReplaced(true);
    if (this.page?.model) stage.release(this.page.model);
    view.set(this.viewBefore);
  }

  /** Back from another section. */
  back(): void {
    this.lookAtCut();
    this.place();
  }

  /** Cut metal reads better than glass where the gas itself is what one looks through. */
  private lookAtCut(): void {
    const { view } = this.section.ctx;
    this.viewBefore = view.mode;
    view.set('solid');
  }

  frame(dt: number, frozen: FreezeOptions | null): void {
    // The engine's labels have nothing to point at.
    this.section.features.valves?.withhold(true);
    if (!this.page?.model) return;
    this.disposeReplaced(false);
    this.page.frame(dt, frozen);
    if (frozen && frozen !== this.homedFor) {
      this.section.ctx.stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      this.lookAt(this.look, true);
    }
    this.homedFor = frozen;
  }

  /** The page's cylinder on the stage again, after another section had it. */
  place(): void {
    const model = this.page?.model;
    if (!model) return;
    model.setView(this.section.ctx.view.mode);
    this.section.ctx.stage.setModel(model, { home: HOME, fitScale: FIT });
    this.lookAt(this.look, true);
  }

  /** Each address of the page: loads its code the first time, then hands it the route. */
  enter(): void {
    const s = this.section;
    const code = CYLINDER.load();
    if (!this.page) s.ctx.loading.part(code);
    code.then(({ CylinderPage }) => {
      if (!this.on || s.away) return;
      const { ctx } = s;
      if (!this.page) {
        this.page = new CylinderPage(
          {
            idle: ctx.idle,
            time: ctx.time,
            level: ctx.audio.level,
            show: (model, before, same) => {
              // The one before may wait off the stage, where the stage would never dispose it.
              if (before) {
                ctx.stage.release(before);
                this.replaced.push({ model: before, frames: 0 });
              }
              model.setView(ctx.view.mode);
              ctx.stage.setModel(model, { home: HOME, fitScale: FIT, keepCamera: same, keepScale: same });
              // The stage has framed the whole cylinder again: a close look at the chamber comes back, from where it was taken.
              this.lookAt(this.look, true, same);
            },
            heading: (title, sub, walk) => {
              this.heading = { title, sub: esc(sub), walk };
              this.syncHeading();
            },
            closeUp: (on) => {
              const was = this.look === 'chamber';
              if (was !== on || phoneLayout()) this.lookAt(on ? 'chamber' : 'whole');
              return was;
            },
            go: (to, inPlace) => (inPlace ? ctx.router.swap(to) : ctx.router.push(to)),
            refused: (why) => {
              if (!why && !this.card) return;
              this.card ??= ctx.status.card('cylinder');
              if (why) this.card.set({ text: why });
              this.card.show(why !== null);
            },
          },
          s.reducedMotion,
        );
        const { settings, dash } = this.makePlaces();
        settings.append(this.page.settings);
        dash.append(this.page.dash);
        const about = document.createElement('div');
        about.className = 'panel-scroll';
        about.id = 'cylinder-about';
        about.tabIndex = 0;
        about.dataset.panelTab = 'about';
        about.append(this.page.about);
        ctx.slots.panel.add(about);
        this.aboutBody = about;
        // The frame came before this tab did: it shows the tab chosen now.
        this.panelFrame(true);
      }
      const shown = this.page.model;
      this.page.enter(ctx.router.current);
      // The same cylinder as on the last visit waited off the stage.
      if (shown === this.page.model) this.place();
      ctx.time.refresh();
      ctx.panels.relayout();
      // Last: an address with ?demo= opens its card at once, on a page that is all there.
      ctx.demos.offer(this.page.demos());
    }, () => undefined);
  }
}
