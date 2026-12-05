// The home page: the front door of the site. A lead about what the site is, a card for every page of the menu, the
// ready cars, demonstrations to start from and how the models are made. It is plain HTML and SVG over the page, with
// no 3D: a first visit to the empty address downloads the loader and this chunk, and the shell with Three.js comes
// only once a card is opened (src/main.ts). With the shell running, the shell shows and hides it (HomeView in app.ts).

import './home.css';
import { LANGUAGE_GROUP_LABEL, LANGUAGE_LABELS, locale, switchLocale, type Locale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { modelsAbout } from '../shell/model-note.ts';
import { artHtml, carArt, crankKeyframes, HERO_POINTS, heroArt } from './home-art.ts';
import { demos, designerCards, menuHref, partsCars, readyCars, sectionCards, type HomeCard } from './home-cards.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

function cardHtml(card: HomeCard): string {
  return `<a class="home-card${card.wide ? ' wide' : ''}" href="${esc(menuHref(card.section, card.page))}">
        <div class="card-art art-${card.art}">${artHtml(card.art)}</div>
        <div class="card-body">
          <span class="card-where">${esc(card.where)}</span>
          <h3>${esc(card.title)}</h3>
          <p>${esc(card.text)}</p>
        </div>
      </a>`;
}

/** A label over the hero's car, its stem down to the point it names (HERO_POINTS). */
function tag(point: keyof typeof HERO_POINTS, label: string, href: string): string {
  const { x, y } = HERO_POINTS[point];
  return `<a class="hero-tag tag-${point}" style="left:${((x / 220) * 100).toFixed(2)}%;top:${((y / 84) * 100).toFixed(2)}%" href="${esc(href)}">${esc(label)}</a>`;
}

export function homeHtml(): string {
  const about = modelsAbout();
  const nav = [
    [t('Авто'), menuHref('car', 'overview')],
    [t('Двигуни'), menuHref('engines', 'catalogue')],
    [t('Коробки передач'), menuHref('gearboxes', 'catalogue')],
    [t('Підвіски'), menuHref('suspensions', 'catalogue')],
  ]
    .map(([label, href]) => `<a href="${esc(href!)}">${esc(label!)}</a>`)
    .join('');
  const languages = (['uk', 'en'] as const)
    .map((language) => `<button type="button" data-lang="${language}" lang="${language}" aria-pressed="${language === locale}"${language === locale ? ' class="active"' : ''}>${LANGUAGE_LABELS[language]}</button>`)
    .join('');
  const cars = readyCars()
    .map(
      (car) => `<a class="home-car" href="#/car/${car.id}">
          ${carArt(car)}
          <span class="car-name">${esc(car.name)}</span>
          <span class="car-years">${esc(car.years)}</span>
          <span class="car-line">${esc(car.line)}</span>
        </a>`,
    )
    .join('');
  const parts = partsCars()
    .map(
      (car) => `<div class="home-car parts-car">
          ${carArt(car)}
          <span class="car-name">${esc(car.name)}</span>
          <span class="car-years">${esc(car.years)}</span>
          <span class="car-line">${esc(car.line)}</span>
          <span class="car-links">${car.links.map((link) => `<a href="${esc(link.href)}">${esc(link.label)}</a>`).join('')}</span>
        </div>`,
    )
    .join('');
  const starts = demos()
    .map(
      (demo, i) => `<li><a class="home-demo" href="${esc(demo.href)}">
          <span class="demo-n">${i + 1}</span>
          <span class="demo-title">${esc(demo.title)}</span>
          <span class="demo-text">${esc(demo.text)}</span>
        </a></li>`,
    )
    .join('');
  return `
  <header class="home-top">
    <a class="home-brand" href="#/" aria-current="page">${t('Анатомія авто')}</a>
    <nav class="home-nav" aria-label="${t('Розділи')}">${nav}</nav>
    <div class="home-lang" role="group" aria-label="${LANGUAGE_GROUP_LABEL}">${languages}</div>
  </header>
  <main class="home-main">
    <section class="home-hero">
      <div class="hero-text">
        <p class="hero-kicker">${t('Інтерактивна база знань')}</p>
        <h1 tabindex="-1">${t('Як влаштований автомобіль')}</h1>
        <p class="hero-lead">${t('Ціле авто в рентгені, а далі його двигун, коробка передач і підвіска окремо: у 3D, у русі й зі звуком. Кожну модель можна покрутити, завести, послухати й поміряти, а в конструкторах зібрати власну.')}</p>
        <div class="hero-actions">
          <a class="cta primary" href="${esc(menuHref('car', 'overview'))}">${t('Відкрити ціле авто')}</a>
          <a class="cta" href="${esc(menuHref('engines', 'catalogue'))}">${t('Почати з двигунів')}</a>
        </div>
      </div>
      <div class="hero-art">
        ${heroArt()}
        ${tag('engine', t('Двигун'), menuHref('engines', 'catalogue'))}
        ${tag('gearbox', t('Коробка'), menuHref('gearboxes', 'catalogue'))}
        ${tag('suspension', t('Підвіска'), menuHref('suspensions', 'catalogue'))}
      </div>
    </section>

    <section class="home-block" aria-labelledby="home-sections">
      <h2 id="home-sections">${t('Розділи')}</h2>
      <div class="home-grid sections-grid">${sectionCards().map(cardHtml).join('')}</div>
    </section>

    <section class="home-block" aria-labelledby="home-designers">
      <h2 id="home-designers">${t('Конструктори')}</h2>
      <p class="block-lead">${t('Зміни будь-яку цифру, і модель перерахує, що з цього вийде: потужність, розгін, міцність, поведінку на дорозі. Посилання зберігає конструкцію, тож нею легко поділитися.')}</p>
      <div class="home-grid designers-grid">${designerCards().map(cardHtml).join('')}</div>
    </section>

    <section class="home-block" aria-labelledby="home-cars">
      <h2 id="home-cars">${t('Готові авто')}</h2>
      <p class="block-lead">${t('У цих авто кожна система має свою модель і джерела. Відкрий авто в рентгені, а звідти перейди в будь-який його вузол. Помаранчевим позначено двигун і ведучі колеса.')}</p>
      <div class="home-cars">${cars}${parts}</div>
    </section>

    <section class="home-block" aria-labelledby="home-start">
      <h2 id="home-start">${t('Почати звідси')}</h2>
      <ol class="home-demos">${starts}</ol>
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
  </footer>`;
}

/** The page over the site. `warm` is called when a link of the page is about to be followed: the shell can start coming. */
export class HomePage {
  readonly root: HTMLElement;
  private scroll = 0;

  constructor(warm: () => void) {
    const root = document.createElement('div');
    root.className = 'home';
    root.id = 'home';
    root.hidden = true;
    root.innerHTML = `<style>${crankKeyframes()}</style>${homeHtml()}`;
    document.body.append(root);
    this.root = root;
    for (const button of root.querySelectorAll<HTMLButtonElement>('.home-lang button')) {
      const language = button.dataset.lang as Locale;
      if (language !== locale) button.addEventListener('click', () => switchLocale(language));
    }
    // A pointer over a link, a touch or the keyboard's focus on one: the visitor is about to leave for a page.
    const intent = (event: Event): void => {
      if ((event.target as Element | null)?.closest?.('a[href^="#/"]:not([href="#/"])')) warm();
    };
    for (const type of ['pointerover', 'touchstart', 'focusin']) root.addEventListener(type, intent, { passive: true });
  }

  /** Shows the page, where the visitor left it, or hides it. */
  show(on: boolean): void {
    if (on === !this.root.hidden) return;
    if (!on) this.scroll = this.root.scrollTop;
    this.root.hidden = !on;
    this.root.classList.remove('leaving');
    if (!on) return;
    document.documentElement.lang = locale;
    document.title = t('Анатомія авто');
    this.root.scrollTop = this.scroll;
  }

  /** A link was followed and the page it leads to is loading: the page says so until it is hidden. */
  leaving(): void {
    this.root.classList.add('leaving');
  }
}
