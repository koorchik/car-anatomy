// What the engine pages say of themselves in the shell's TitleBlock (ctx.title.set): the name, the line under it and
// the page's modes 'Overview / On the dyno'. The shell adds the Crumbs, ItemNav, the variants' chips and the keys.
// Pure, so the tests check the modes' addresses in Node.

import { t } from '../../i18n/t.ts';
import { formatRoute, type Route, type QueryOf } from '../../shell/routes.ts';
import type { PageMode } from '../../shell/title-block.ts';

/**
 * The value of `m` that asks for the overview: the dyno off. An address without `m` changes nothing, so that the dyno
 * stays on from one engine to the next; the page rewrites this value away once it is off (features.ts).
 */
export const OVERVIEW_MODE = 'overview';

/** The route with `m` set to `mode`, or without it. Every other key stays: the layers, the way back to the car. */
function withMode(route: Route, mode: QueryOf<'engines'>['m'] | null): string {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(route.query)) if (key !== 'm') query[key] = value;
  if (mode) query.m = mode;
  return formatRoute({ ...route, query });
}

/**
 * The modes of a catalogue page: the overview and the dyno, the one shown marked. They swap the history entry, as the
 * dyno's button did before them: an address without m= leaves the dyno on, so Back to an entry of the overview would
 * keep the dyno and write m=dyno over that entry, and Back would seem to do nothing.
 */
export function engineModes(route: Route, dyno: boolean): PageMode[] {
  return [
    { key: 'overview', label: t('Огляд'), href: withMode(route, dyno ? OVERVIEW_MODE : null), current: !dyno, replace: true },
    { key: 'dyno', label: t('На стенді'), href: withMode(route, 'dyno'), current: dyno, replace: true },
  ];
}
