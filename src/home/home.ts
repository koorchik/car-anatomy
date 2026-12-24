// The home page: the front door of the site. The top bar every screen has, a lead about what the site is, the ready
// cars, a card for every section of the menu and its tools, the designers, questions the site answers with a model and
// demonstrations to try, and how the models are made: why in this order, docs/superpowers/plans/2026-12-05-ux-unify.md.
// It is plain HTML and SVG over the page, with no 3D: a first visit to the empty address downloads the loader and this chunk, and the shell with Three.js comes
// only once a card is opened (src/main.ts). With the shell running, the shell shows and hides it (HomeView in app.ts).

import './home.css';
import { locale } from '../i18n/locale.ts';
import { plural, t } from '../i18n/t.ts';
import { modelsAbout } from '../shell/models-about.ts';
import { SECTIONS } from '../shell/registry.ts';
import type { SectionId } from '../shell/routes.ts';
import { carArt } from '../ui/car/car-art.ts';
import { artHtml, crankKeyframes, HERO_POINTS, heroArt } from './home-art.ts';
import { catalogueSummary, demos, designerCards, menuHref, partsCars, readyCars, sectionCards, toolCards, type CatalogueSummary, type HomeCard, type SectionCard } from './home-cards.ts';
import { questionGroups, type Question, type QuestionGroup } from './home-questions.ts';
import { homeOverlaysHtml, HomeTopBar, homeTopBarHtml } from './home-top-bar.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

function cardArtHtml(art: HomeCard['art']): string {
  return art ? `<div class="card-art art-${art}">${artHtml(art)}</div>` : '';
}

function cardHtml(card: HomeCard, wide = false): string {
  return `<a class="home-card${wide ? ' wide' : ''}" href="${esc(menuHref(card.section, card.page))}">
        ${cardArtHtml(card.art)}
        <div class="card-body">
          <span class="card-where">${esc(card.where)}</span>
          <h3>${esc(card.title)}</h3>
          ${card.way ? `<p class="card-way">${esc(card.way)}</p>` : ''}
          ${card.text ? `<p>${esc(card.text)}</p>` : ''}
        </div>
      </a>`;
}

/** The link to the item a section opens on: its tab's name until the catalogue names the item. */
const firstText = (card: SectionCard, summary: CatalogueSummary | undefined): string => (summary?.first ? t('Відкрити: {item}', { item: summary.first }) : card.first!.label);

/** 'All engines: 132', the way to that very table: the shell opens it over the section's first page (data-table). */
const countHtml = (card: SectionCard, summary: CatalogueSummary): string => `<a href="${esc(card.href!)}" data-table>${esc(summary.all)}</a>`;

/**
 * A section's card: its catalogue's count over its name, what it holds, the item it opens on and its other pages. The
 * name leads where the menu's item does and covers the card; the count and the item's name come with the catalogue
 * (HomePage fills them in), and `summary` gives them at once.
 */
export function sectionCardHtml(card: SectionCard, summary?: CatalogueSummary): string {
  const title = card.href ? `<a class="card-title" href="${esc(card.href)}">${esc(card.title)}</a>` : esc(card.title);
  const count = card.href ? (summary ? countHtml(card, summary) : '') : esc(t('готуємо'));
  const links = [
    card.first ? `<a class="card-first" href="${esc(card.first.href)}">${esc(firstText(card, summary))}</a>` : '',
    ...card.links.map((link) => `<a href="${esc(link.href)}">${esc(link.label)}</a>`),
  ].join('');
  return `<article class="home-card section-card${card.href ? '' : ' soon'}" data-section="${card.section}">
        ${cardArtHtml(card.art)}
        <div class="card-body">
          <span class="card-where card-count">${count}</span>
          <h3>${title}</h3>
          ${card.text ? `<p>${esc(card.text)}</p>` : ''}
          ${links ? `<p class="card-links">${links}</p>` : ''}
        </div>
      </article>`;
}

/** The questions of a section in sight at once; the rest open under them, so that the block stays short. */
const QUESTIONS_SHOWN = 3;

function questionGroupHtml(group: QuestionGroup): string {
  const list = (questions: readonly Question[]): string => `<ul>${questions.map((q) => `<li><a href="${esc(q.href)}">${esc(q.ask())}</a></li>`).join('')}</ul>`;
  const { questions } = group;
  // One more is shown rather than hidden behind a button of the same height.
  const shown = questions.length <= QUESTIONS_SHOWN + 1 ? questions.length : QUESTIONS_SHOWN;
  const n = questions.length - shown;
  const rest = n ? `<details><summary>${esc(plural(n, { one: t('Ще {n} питання', { n }), few: t('Ще {n} питання', { n }), many: t('Ще {n} питань', { n }) }))}</summary>${list(questions.slice(shown))}</details>` : '';
  return `<div class="question-group"><h3>${esc(group.title)}</h3>${list(questions.slice(0, shown))}${rest}</div>`;
}

/** A label over the hero's car, its stem down to the point it names (HERO_POINTS). */
function tag(point: keyof typeof HERO_POINTS, label: string, href: string): string {
  const { x, y } = HERO_POINTS[point];
  return `<a class="hero-tag tag-${point}" style="left:${((x / 220) * 100).toFixed(2)}%;top:${((y / 84) * 100).toFixed(2)}%" href="${esc(href)}">${esc(label)}</a>`;
}

/** The page. `summaries` gives the sections' catalogues at once (the tests); in the browser they come later. */
export function homeHtml(summaries: Partial<Record<SectionId, CatalogueSummary>> = {}): string {
  const about = modelsAbout();
  const cars = readyCars()
    .map(
      (car) => `<a class="home-car" href="#/car/${car.id}">
          ${carArt(car)}
          <span class="car-name">${esc(car.name)}</span>
          <span class="car-years">${esc(car.years.replace('-', '–'))}</span>
          <span class="car-line">${esc(car.line)}</span>
        </a>`,
    )
    .join('');
  const parts = partsCars()
    .map(
      (car) => `<div class="home-car parts-car">
          ${carArt(car)}
          <span class="car-name">${esc(car.name)}</span>
          <span class="car-years">${esc(car.years.replace('-', '–'))}</span>
          <span class="car-line">${esc(car.line)}</span>
          <span class="car-links">${car.links.map((link) => `<a href="${esc(link.href)}">${esc(link.label)}</a>`).join('')}</span>
        </div>`,
    )
    .join('');
  const tries = demos()
    .map((demo) => `<li><a class="home-try" href="${esc(demo.href)}">${esc(demo.title)}</a></li>`)
    .join('');
  return `
  ${homeTopBarHtml()}
  <main class="home-main">
    <section class="home-hero">
      <div class="hero-text">
        <p class="hero-kicker">${t('Інтерактивна база знань')}</p>
        <h1 tabindex="-1">${t('Як влаштований автомобіль')}</h1>
        <p class="hero-lead">${t('Каталог двигунів, коробок передач, приводів, підвісок, шин, гальм і цілих авто в 3D: покрути, запусти, послухай, поміряй. Переходь від типу до типу й порівнюй, а в конструкторах збери власне авто.')}</p>
        <div class="hero-actions">
          <a class="cta primary" href="${esc(menuHref('car', 'how'))}">${t('Як працює авто: 10 кроків')}</a>
          <a class="cta" href="${esc(menuHref('car', 'overview'))}">${t('Відкрити ціле авто')}</a>
          <a class="cta" href="${esc(menuHref('car', 'designer'))}">${t('Зібрати авто')}</a>
        </div>
      </div>
      <div class="hero-art">
        ${heroArt()}
        ${tag('engine', t('Двигун'), menuHref('engines', 'catalogue'))}
        ${tag('gearbox', t('Коробка'), menuHref('gearboxes', 'catalogue'))}
        ${tag('suspension', t('Підвіска'), menuHref('suspensions', 'catalogue'))}
      </div>
    </section>

    <section class="home-block cars-block" aria-labelledby="home-cars">
      <div class="block-head">
        <h2 id="home-cars">${t('Готові авто')}</h2>
        <p class="block-lead">${t('Відкрий авто в рентгені, а звідти перейди до будь-якого його вузла. Помаранчевим позначено двигун і ведучі колеса.')}</p>
      </div>
      <div class="home-cars">${cars}${parts}</div>
    </section>

    <section class="home-block" aria-labelledby="home-sections">
      <h2 id="home-sections">${t('Розділи')}</h2>
      <div class="home-grid sections-grid">${sectionCards()
        .map((card) => sectionCardHtml(card, summaries[card.section]))
        .join('')}${toolCards().map((card) => cardHtml(card)).join('')}</div>
    </section>

    <section class="home-block" aria-labelledby="home-designers">
      <h2 id="home-designers">${t('Конструктори')}</h2>
      <p class="block-lead">${t('Зміни будь-яку цифру, і модель порахує, що з цього вийде: потужність, розгін, міцність, поведінку на дорозі. Посилання зберігає конструкцію, тож нею легко поділитися.')}</p>
      <div class="home-grid designers-grid">${designerCards()
        .map((card) => cardHtml(card, card.section === 'car'))
        .join('')}</div>
    </section>

    <section class="home-block" aria-labelledby="home-questions">
      <h2 id="home-questions">${t('Питання')}</h2>
      <p class="block-lead">${t('Обери питання, і відкриється модель, на якій видно відповідь: рух, цифри й коротке пояснення.')}</p>
      <div class="home-questions">${questionGroups().map(questionGroupHtml).join('')}</div>
      <div class="home-tries">
        <h3>${t('Або одразу спробуй')}</h3>
        <ul>${tries}</ul>
      </div>
    </section>

    <section class="home-block home-models" aria-labelledby="home-models">
      <h2 id="home-models">${t('Як влаштовані моделі на сайті')}</h2>
      <p class="models-lead">${about.lead}</p>
      <div class="models-parts">${about.parts.map((part) => `<div><h3>${part.title}</h3><p>${part.text}</p></div>`).join('')}</div>
    </section>
  </main>
  <footer class="home-foot">
    <span class="home-brand">${t('Анатомія авто')}</span>
    <span>${t('Інтерактивна база знань про будову автомобіля. Без записів і готових 3D-файлів: рух, звук і цифри рахує модель просто в браузері.')}</span>
  </footer>
  ${homeOverlaysHtml()}`;
}

/** The page over the site. `warm` is called when a link of the page is about to be followed: the shell can start coming. */
export class HomePage {
  readonly root: HTMLElement;
  private readonly bar: HomeTopBar;
  private scroll = 0;
  /** Where the link followed leads, if to a section's table 'All …'. */
  private table: string | null = null;

  constructor(warm: () => void) {
    const root = document.createElement('div');
    root.className = 'home';
    root.id = 'home';
    root.hidden = true;
    root.innerHTML = `<style>${crankKeyframes()}</style>${homeHtml()}`;
    document.body.append(root);
    this.root = root;
    this.bar = new HomeTopBar(root);
    this.fillCatalogues();
    // A pointer over a link, a touch or the keyboard's focus on one: the visitor is about to leave for a page.
    const intent = (event: Event): void => {
      if ((event.target as Element | null)?.closest?.('a[href^="#/"]:not([href="#/"])')) warm();
    };
    for (const type of ['pointerover', 'touchstart', 'focusin']) root.addEventListener(type, intent, { passive: true });
    document.addEventListener('click', (event) => this.goHome(event));
    root.addEventListener('click', (event) => (this.table = (event.target as Element).closest('a[data-table]')?.getAttribute('href') ?? null));
  }

  /** A link home, on any page: the page starts from its top. On the page itself the address does not change, so it scrolls. */
  private goHome(event: MouseEvent): void {
    if (!(event.target as Element | null)?.closest?.('a[href="#/"]')) return;
    this.scroll = 0;
    if (!this.root.hidden) this.root.scrollTop = 0;
  }

  /** Shows the page or hides it: Back finds it where the visitor left it, a link home (goHome) at its top. */
  show(on: boolean): void {
    // Shown, or shown again: a link was followed, and Back came before its page did.
    this.root.classList.remove('leaving');
    if (on === !this.root.hidden) return;
    if (!on) this.scroll = this.root.scrollTop;
    this.root.hidden = !on;
    if (!on) return;
    document.documentElement.lang = locale;
    document.title = t('Анатомія авто');
    this.root.scrollTop = this.scroll;
  }

  /**
   * Whether the address the visitor left for is to open with its table. The shell sees to it once it runs
   * (nav.tableOn); before that the loader asks here and marks the entry.
   */
  opensTable(hash: string): boolean {
    return this.table === hash;
  }

  /** A link was followed and the page it leads to is loading: the page says so until it is hidden. */
  leaving(): void {
    this.bar.close();
    this.root.classList.add('leaving');
  }

  /**
   * The sections' counts and the items they open on, from their catalogues. Those come with the sections' chunks, which
   * the page they lead to needs anyway, so they are fetched once the page is idle; a card whose catalogue fails to come
   * keeps its name and links.
   */
  private fillCatalogues(): void {
    const fill = (): void => {
      for (const card of this.root.querySelectorAll<HTMLElement>('.section-card[data-section]')) {
        const entry = SECTIONS.find((s) => s.id === card.dataset.section);
        const model = sectionCards().find((c) => c.section === card.dataset.section);
        if (!entry || !model?.href) continue;
        entry.catalogue().then(
          (catalogue) => {
            const summary = catalogueSummary(entry, catalogue);
            card.querySelector('.card-count')!.innerHTML = countHtml(model, summary);
            const first = card.querySelector('.card-first');
            if (first) first.textContent = firstText(model, summary);
          },
          () => {},
        );
      }
    };
    if ('requestIdleCallback' in window) requestIdleCallback(fill, { timeout: 1200 });
    else setTimeout(fill, 200);
  }
}
