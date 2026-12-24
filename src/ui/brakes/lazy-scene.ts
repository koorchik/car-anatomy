// A scene whose code and words come when it is first shown. The page builds every scene's markup as it opens, so a scene
// with much of its own (models, charts, a dictionary) would make every visitor of the brakes wait for it. The page gets
// this one instead: it answers at once what the page asks before the scene has come, keeps the places of its markup, and
// hands everything on afterwards.

import type { PanelSizes, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { SCENE_ATTR, type BrakeScene, type SceneHost } from './scene.ts';

/** What the page needs to know of a scene that has not come yet. Its words are in the pages' own dictionary. */
export type SceneFacts = Pick<BrakeScene, 'id' | 'opens' | 'overlays' | 'spaceLabel'> & { time(): TimeCapabilities };

/** What comes later. */
export type SceneBody = Omit<BrakeScene, keyof SceneFacts>;

export class LazyScene implements BrakeScene {
  readonly id: BrakeScene['id'];
  readonly opens: BrakeScene['opens'];
  private host!: SceneHost;
  private body: SceneBody | null = null;
  private mounted = false;
  private loading = false;
  /** The address the scene is shown with, null while another is. */
  private query: Readonly<Record<string, string>> | null = null;

  private readonly facts: SceneFacts;
  private readonly load: () => Promise<SceneBody>;

  constructor(facts: SceneFacts, load: () => Promise<SceneBody>) {
    this.facts = facts;
    this.load = load;
    this.id = facts.id;
    this.opens = facts.opens;
  }

  overlays(): ReturnType<NonNullable<BrakeScene['overlays']>> {
    return this.facts.overlays?.();
  }

  spaceLabel(): string | undefined {
    return this.facts.spaceLabel?.();
  }

  get demo(): BrakeScene['demo'] {
    return this.mounted && this.query ? this.body!.demo : null;
  }

  time(): TimeCapabilities {
    return this.facts.time();
  }

  panel(): string {
    return `<div data-brk-place="${this.id}-panel"></div>`;
  }

  figures(): string {
    return `<div data-brk-place="${this.id}-figures"></div>`;
  }

  /** Its columns come with it. */
  dash(): string {
    return '';
  }

  mount(host: SceneHost): void {
    this.host = host;
  }

  enter(query: Readonly<Record<string, string>>): void {
    this.query = query;
    if (this.body) this.start(this.body, query);
    else this.fetch();
  }

  open(query: Readonly<Record<string, string>>): void {
    this.query = query;
    if (this.mounted) this.body!.open(query);
  }

  address(): Record<string, string | null> {
    return this.mounted ? this.body!.address() : {};
  }

  leave(): void {
    this.query = null;
    if (this.mounted) this.body!.leave();
  }

  frame(dt: number): void {
    if (this.mounted) this.body!.frame(dt);
  }

  press(on: boolean): void {
    if (this.mounted) this.body!.press(on);
  }

  cover(viewport: Viewport): PanelSizes['cover'] {
    return this.mounted ? this.body!.cover?.(viewport) : undefined;
  }

  laidOut(): void {
    if (this.mounted) this.body!.laidOut?.();
  }

  private readonly fetch = (): void => {
    if (this.loading) return;
    this.loading = true;
    const code = this.load();
    this.host.ctx.loading.part(code, this.fetch);
    code
      .then(
        (body) => {
          this.body = body;
          // Whoever has gone to another scene meanwhile keeps that one.
          if (this.query) this.start(body, this.query);
        },
        // The shell has said so, and asks for it again (ctx.loading).
        () => undefined,
      )
      .finally(() => (this.loading = false));
  };

  private start(body: SceneBody, query: Readonly<Record<string, string>>): void {
    const first = !this.mounted;
    if (first) this.place(body);
    body.enter(query);
    body.frame(0);
    // The page was laid out before the scene could say what it keeps of the stage.
    if (first) this.host.ctx.panels.relayout();
  }

  private place(body: SceneBody): void {
    const { slots } = this.host.ctx;
    for (const part of ['panel', 'figures'] as const) slots.root.querySelector(`[data-brk-place="${this.id}-${part}"]`)!.innerHTML = body[part]();
    const dash = document.createElement('template');
    dash.innerHTML = body.dash();
    for (const col of Array.from(dash.content.children)) {
      col.setAttribute(SCENE_ATTR, this.id);
      slots.dash.add(col);
    }
    body.mount(this.host);
    this.mounted = true;
  }
}
