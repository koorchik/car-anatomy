// What the engine designer's page says to the shell's TitleBlock (the plan of one layout): the design's name, its line,
// and the modes 'Overview / On the dyno'. The shell adds the Crumbs and 'All engines: N', and no neighbours: the
// designer is no item of the catalogue. Pure, so the tests read it in Node.

import { t } from '../../i18n/t.ts';
import type { PageMode, TitleState } from '../../shell/title-block.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The designer's modes: the address of each says only the mode, the design stays the one on the page (DesignerHost.enter). */
export function designerModes(onDyno: boolean): PageMode[] {
  return [
    { key: 'overview', label: t('Огляд'), href: '#/designer', current: !onDyno },
    { key: 'dyno', label: t('На стенді'), href: '#/designer?m=dyno', current: onDyno },
  ];
}

/** What the designer says of its page to the shell's TitleBlock. */
export function designerTitle(name: string, summary: string, onDyno: boolean): TitleState {
  return { title: name, sub: esc(summary), modes: designerModes(onDyno) };
}
