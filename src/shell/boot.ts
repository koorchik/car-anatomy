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
      const made = await host.load(route);
      const now = host.route();
      // Another section's address came while this one was loading: that one opens the visit instead.
      if (isHome(now) || same(now, route)) return { made, home };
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

/** The notice that the page did not load, over whatever there is, with the button that tries again. */
export async function bootNotice(gone: Promise<unknown>): Promise<void> {
  const el = document.createElement('div');
  el.className = 'boot-notice';
  el.setAttribute('role', 'alert');
  el.innerHTML = `<p>${t('Сторінка не завантажилася. Перевір з’єднання й спробуй ще раз.')}</p><button type="button">${t('Спробувати ще раз')}</button>`;
  document.body.append(el);
  await Promise.race([gone, new Promise((pressed) => el.querySelector('button')!.addEventListener('click', pressed))]);
  el.remove();
}
