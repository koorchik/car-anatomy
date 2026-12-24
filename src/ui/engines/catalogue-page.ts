// The catalogue (`#/engines/<page>[/<variant>]`): an engine of a layout and the real engines beside it. Its neighbours,
// the chips of the real engines and 'All engines' are the shell's, from the section's catalogue (catalogue.ts).

import { engineById, pageChoices } from '../../data/engines.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { ASPIRATION_NAMES } from '../../data/engine-names.ts';
import { articleHtml } from '../article.ts';
import { TORQUE } from './chunks.ts';
import { $ } from './dom.ts';
import { catalogueEngineId, DEFAULT_ENGINE } from './routes.ts';
import type { EnginesSection } from './section.ts';
import { phoneLayout } from '../../shell/phone.ts';

export class CataloguePage {
  private readonly section: EnginesSection;

  constructor(section: EnginesSection) {
    this.section = section;
  }

  /** The engine the address asks for. */
  resolveEngine(): Engine {
    const wanted = catalogueEngineId(this.section.ctx.router.current);
    // A variant that no longer exists falls back to its page rather than to another engine.
    const spec = (wanted && (engineById(wanted) ?? engineById(wanted.split('/')[0]!))) || engineById(DEFAULT_ENGINE)!;
    return buildEngine(spec);
  }

  /** How much bigger the largest engine of this page is. Size goes as the cube root of displacement, near enough to frame by. */
  pageFrameScale(next: Engine): number {
    const largest = Math.max(...pageChoices(next.spec.id).map((c) => buildEngine(engineById(c.id)!).displacementCc));
    return Math.cbrt(largest / next.displacementCc);
  }

  /** Puts an engine of the catalogue on the page, heard and drawn. */
  load(next: Engine, keepRunning: boolean, keepCamera = false): void {
    const s = this.section;
    const { slots } = s.ctx;
    s.drive.setEngine(next);
    s.showEngine(next, keepCamera);
    // Each catalogue engine starts warm: the usual picture. A cold start is the visitor's own choice.
    s.features.systems.reset('warm');
    s.features.setDynoEngine(next, { kind: 'catalogue' });
    const spec = s.engine.spec;
    const asp = spec.aspiration === 'na' ? '' : `, ${ASPIRATION_NAMES[spec.aspiration]}`;
    s.setHeading(spec.title, `${spec.example}${asp}`);
    $('article').innerHTML = articleHtml(s.engine);
    $('article').scrollTop = 0;
    this.drawTorque(next);
    slots.table.open(false);
    s.settings.setDesigner(`#/designer/from/${spec.id}`);
    if (!keepRunning) s.visualTheta = 0;
  }

  /** The article's torque chart, once its code is here; the article may have changed by then, and its place with it. */
  private drawTorque(engine: Engine): void {
    const slot = $('article').querySelector('.torque-slot');
    if (!slot) return;
    if (TORQUE.value) TORQUE.value.drawTorque(slot, engine);
    else void TORQUE.load().then((code) => slot.isConnected && code.drawTorque(slot, engine));
  }

  /** Another address in the catalogue. */
  enter(): void {
    const s = this.section;
    const next = this.resolveEngine();
    const now = s.engine;
    if (next.spec.id !== now.spec.id) {
      // Within one layout the camera stays where it is, so one engine next to another shows its real size.
      this.load(next, true, next.spec.id.split('/')[0] === now.spec.id.split('/')[0]);
      if (phoneLayout()) s.setPanel(false);
    } else {
      s.ctx.slots.table.open(false);
    }
  }
}
