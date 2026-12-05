// Each gearbox page's own elements (the plan of one layout, the audit's first finding). The section keeps every page
// it has visited mounted at once, in the same slots, so a lookup through the page root would find whichever page put
// an element with that id there first: the four-wheel-drive page once got the automatic's name and article. A page
// therefore gets a scope of its own: everything it adds through its slots (and the shared tool row) is recorded there,
// and its lookups search only those elements. The section hides a page's elements by the same record while another
// page shows (pages.ts). Pure DOM, no shell code, so the test drives it with a few stand-in elements.

import type { SectionContext, Slot, ToolsControl } from '../../shell/section.ts';

/** What a page looks its elements up in: its scope, or (mounted alone) the page root. */
export interface PageLookup {
  querySelector<E extends Element = HTMLElement>(selectors: string): E | null;
  querySelectorAll<E extends Element = HTMLElement>(selectors: string): Iterable<E> & ArrayLike<E>;
}

/** The elements of one page, wherever in the skeleton its slots put them. */
export class PageScope implements PageLookup {
  private readonly owned: Element[] = [];
  /** `#id` lookups found before: the frame asks for the same few readouts again and again. */
  private readonly byId = new Map<string, Element>();

  /** Records an element the page put into the page. */
  own(el: Element): void {
    this.owned.push(el);
  }

  /** The page's top-level elements still in the page. */
  get elements(): readonly Element[] {
    for (let i = this.owned.length - 1; i >= 0; i--) if (!this.owned[i]!.isConnected) this.owned.splice(i, 1);
    return this.owned;
  }

  querySelector<E extends Element = HTMLElement>(selectors: string): E | null {
    const id = /^#[\w-]+$/.test(selectors) ? selectors.slice(1) : null;
    if (id !== null) {
      const known = this.byId.get(id);
      if (known?.isConnected && known.id === id && this.contains(known)) return known as unknown as E;
    }
    for (const el of this.elements) {
      const found = el.matches(selectors) ? el : el.querySelector(selectors);
      if (found) {
        if (id !== null) this.byId.set(id, found);
        return found as unknown as E;
      }
    }
    return null;
  }

  querySelectorAll<E extends Element = HTMLElement>(selectors: string): E[] {
    const found: E[] = [];
    for (const el of this.elements) {
      if (el.matches(selectors)) found.push(el as unknown as E);
      found.push(...(Array.from(el.querySelectorAll(selectors)) as unknown as E[]));
    }
    return found;
  }

  /** Whether `el` is one of the page's, or inside one. */
  contains(el: Element): boolean {
    return this.owned.some((own) => own === el || own.contains(el));
  }
}

/** Markup or nodes as nodes, the markup parsed the way a slot parses it; the elements among them recorded in `scope`. */
function owned(scope: PageScope, content: Array<string | Node>): Node[] {
  const nodes: Node[] = [];
  for (const item of content) {
    if (typeof item === 'string') {
      const template = document.createElement('template');
      template.innerHTML = item;
      nodes.push(...Array.from(template.content.childNodes));
    } else nodes.push(item);
  }
  for (const node of nodes) if (node.nodeType === 1) scope.own(node as Element);
  return nodes;
}

/** A slot whose content is recorded as the page's. */
function scopedSlot(slot: Slot, scope: PageScope): Slot {
  return { parent: slot.parent, add: (...content) => slot.add(...owned(scope, content)) };
}

/** A gearbox page's context: the section's, with the page's own scope and slots that record into it. */
export interface GearboxPageContext extends SectionContext {
  readonly page: PageScope;
}

/** The context a page of the section mounts with: what it adds goes into `scope`. */
export function scopedContext(ctx: SectionContext, scope: PageScope): GearboxPageContext {
  const s = ctx.slots;
  const slots = {
    ...s,
    backdrop: scopedSlot(s.backdrop, scope),
    actions: scopedSlot(s.actions, scope),
    title: scopedSlot(s.title, scope),
    tools: scopedSlot(s.tools, scope),
    status: scopedSlot(s.status, scope),
    panel: scopedSlot(s.panel, scope),
    results: scopedSlot(s.results, scope),
    dash: scopedSlot(s.dash, scope),
    afterDash: scopedSlot(s.afterDash, scope),
  };
  const tools: ToolsControl = {
    explode: (onChange) => ctx.tools.explode(onChange),
    add: (...content) => ctx.tools.add(...owned(scope, content)),
    addSpeed: (...content) => ctx.tools.addSpeed(...owned(scope, content)),
  };
  return { ...ctx, slots, tools, page: scope };
}

/** Where a gearbox page looks its elements up: its own scope, or the page root when it is mounted on its own. */
export function pageLookup(ctx: SectionContext): PageLookup {
  return (ctx as Partial<GearboxPageContext>).page ?? ctx.slots.root;
}
