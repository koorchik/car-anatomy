// How a visit begins, before the shell is there: the home page on the empty address, or the shell and the section of any
// other. All of it comes over the network, and the visitor does not wait for it: a link pressed after another, Back, or
// a download that fails. So each step ends by reading the address again and goes by what it says then, and nothing that
// did not come is passed over in silence. Free of the DOM, so that the tests can walk it (tests/boot.test.ts).

import { t } from '../i18n/t.ts';
import type { Route } from './routes.ts';

/** The home page as the beginning needs it. */
export interface BootHome {
  show(on: boolean): void;
  /** A link was followed and its page is loading. */
  leaving(): void;
}

export interface BootHost<T> {
  /** The address as it is now. */
  route(): Route;
  /** Settles at the next change of the address. */
  changed(): Promise<unknown>;
  home(): Promise<BootHome>;
  /** The section that opens a route, by name: two routes of one section need no second download. */
  sectionOf(route: Route): string;
  /** The shell and the section of a route. */
  load(route: Route): Promise<T>;
  /** Says that the page did not load; settles when the visitor asks to try again, or once `gone` does. */
  retry(gone: Promise<unknown>): Promise<void>;
}

/** The visitor went to another section before the one they asked for was here. */
const ELSEWHERE = Symbol('elsewhere');

/**
 * What the visit opens with, once the address names a page and that page's section is here. The address may have gone
 * back to the home page by then: the caller starts the shell, which covers it with the home page itself.
 */
export async function begin<T>(host: BootHost<T>): Promise<{ made: T; home: BootHome | null }> {
  const isHome = (route: Route): boolean => route.section === 'home';
  const same = (a: Route, b: Route): boolean => isHome(a) === isHome(b) && host.sectionOf(a) === host.sectionOf(b);
  let home: BootHome | null = null;
  for (;;) {
    const route = host.route();
    try {
      if (isHome(route)) {
        home = await host.home();
        if (!isHome(host.route())) continue;
        home.show(true);
        while (isHome(host.route())) await host.changed();
        home.leaving();
        continue;
      }
      // Another section's address came while this one was loading: that one opens the visit instead, and is asked for at
      // once. What was on its way still comes, for whoever goes back.
      const loading = host.load(route);
      let settled = false;
      const elsewhere = async (): Promise<typeof ELSEWHERE> => {
        for (;;) {
          await host.changed();
          const now = host.route();
          if (settled || (!isHome(now) && !same(now, route))) return ELSEWHERE;
        }
      };
      loading.catch(() => undefined);
      const made = await Promise.race([loading, elsewhere()]).finally(() => (settled = true));
      const now = host.route();
      if (made !== ELSEWHERE && (isHome(now) || same(now, route))) return { made, home };
    } catch (error) {
      console.error(error);
      // The visitor has gone on: the address they went to is tried next. Otherwise they say when.
      if (!same(host.route(), route)) continue;
      // The home page under the notice no longer says that a page is coming, until it is asked for again.
      home?.show(true);
      await host.retry(host.changed());
      if (!isHome(host.route())) home?.leaving();
    }
  }
}

/** Under this key the tab remembers which build it reloaded itself from. */
const RELOADED_FROM = 'chunk-reload';

/**
 * Whether a tab whose chunk did not come should reload itself. A deploy replaces every chunk, so a tab opened before it
 * asks for files that are gone, and the page anew brings the new build. Once per build (`build` is the loader's own file,
 * whose name has its hash): a tab that has reloaded and runs the same build again would only fail again, so a file that
 * cannot come never loops, however long each try takes. Not without a connection either: the browser's own error page
 * would take the place of ours. Where nothing can be remembered, never.
 */
export function reloadsForNewBuild(store: Pick<Storage, 'getItem' | 'setItem'> | null, build: string, online: boolean): boolean {
  if (!online || !store) return false;
  try {
    if (store.getItem(RELOADED_FROM) === build) return false;
    store.setItem(RELOADED_FROM, build);
    return true;
  } catch {
    return false;
  }
}

/** How many times this page's visitor has asked to try again. */
let tried = 0;

/**
 * The notice that the page did not load, over whatever there is, with the button that tries again. The second press
 * loads the whole page anew: a browser may keep a module it once failed to fetch as failed for as long as the page lives.
 */
export async function bootNotice(gone: Promise<unknown>): Promise<void> {
  const el = document.createElement('div');
  el.className = 'boot-notice';
  el.setAttribute('role', 'alert');
  el.innerHTML = `<p>${t('Сторінка не завантажилася. Перевір з’єднання й спробуй ще раз.')}</p><button type="button">${t('Спробувати ще раз')}</button>`;
  document.body.append(el);
  const pressed = new Promise<void>((done) =>
    el.querySelector('button')!.addEventListener('click', () => {
      if (++tried > 1 && navigator.onLine) location.reload();
      else done();
    }),
  );
  await Promise.race([gone, pressed]);
  el.remove();
}
