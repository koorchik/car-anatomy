// What kind of models the site shows: computational models of mechanisms, built from a few key dimensions and checked
// against manufacturers' figures, not replicas of particular cars. Every page says so in one line under the head of its
// panel (skeleton.ts), and the line opens the card 'how the models on this site work' (models-about.ts), whose text the
// shell fetches then (app.ts). The
// articles' own sections about their model open with modelOpening(), so the site speaks with one voice. The text is in
// UI_EN, which every page has, so any section may use it.

import { t } from '../i18n/t.ts';

/** The attribute of whatever opens the card about the models; the shell listens for clicks on it anywhere. */
export const MODELS_ABOUT_ATTR = 'data-models-about';

/** The line under the panel's head on every page. */
export function modelNoteHtml(): string {
  return `<p class="model-note"><b>${t('Модель, а не копія.')}</b> ${t('Розрахункова модель механізму: розміри й цифри — з даних виробника, а форма деталей схематична.')} <button type="button" class="model-note-link" ${MODELS_ABOUT_ATTR}>${t('Що це за модель')}</button></p>`;
}

/** The sentence an article's section about its model starts with, before what is particular to that model. */
export function modelOpening(): string {
  return t('Як і все на сайті, це розрахункова модель, а не копія конкретного авто: її побудовано з кількох ключових розмірів і звірено з цифрами виробника, а форма деталей схематична.');
}
