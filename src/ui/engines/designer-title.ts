// What the engine designer's page says to the shell's TitleBlock (the plan of one layout): the design's name, its line,
// the modes 'Overview / On the dyno' and 'Put in the car' (src/ui/widgets/into-car.ts). The shell adds the Crumbs and 'All engines: N', and no neighbours: the
// designer is no item of the catalogue. Pure, so the tests read it in Node.

import { t } from '../../i18n/t.ts';
import type { PageAction, PageMode, TitleState } from '../../shell/title-block.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The designer's modes: the address of each says only the mode, the design stays the one on the page (DesignerHost.enter).
 * They make no history entry: the designer's edits make none, so an older entry would hold the design as it was before
 * them, and Back from the dyno would undo them.
 */
export function designerModes(onDyno: boolean): PageMode[] {
  return [
    { key: 'overview', label: t('Огляд'), href: '#/designer', current: !onDyno, replace: true },
    { key: 'dyno', label: t('На стенді'), href: '#/designer?m=dyno', current: onDyno, replace: true },
  ];
}

/** What the designer says of its page to the shell's TitleBlock. */
export function designerTitle(name: string, summary: string, onDyno: boolean, actions: PageAction[] = []): TitleState {
  return { title: name, sub: esc(summary), modes: designerModes(onDyno), actions };
}
