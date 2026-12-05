// What kind of models the site shows: computational models of mechanisms, built from a few key dimensions and checked
// against manufacturers' figures, not replicas of particular cars. Every page says so in one line under the head of its
// panel (skeleton.ts), and the line opens the card 'how the models on this site work' that the shell keeps (app.ts). The
// articles' own sections about their model open with modelOpening(), so the site speaks with one voice. The text is in
// UI_EN, which every page has, so any section may use it.

import { t } from '../i18n/t.ts';

/** The attribute of whatever opens the card about the models; the shell listens for clicks on it anywhere. */
export const MODELS_ABOUT_ATTR = 'data-models-about';

/** The line under the panel's head on every page. */
export function modelNoteHtml(): string {
  return `<p class="model-note"><b>${t('Модель, а не копія.')}</b> ${t('Розрахункова модель механізму: розміри й цифри з даних виробника, форма деталей схематична.')} <button type="button" class="model-note-link" ${MODELS_ABOUT_ATTR}>${t('Що це за модель')}</button></p>`;
}

/** The sentence an article's section about its model starts with, before what is particular to that model. */
export function modelOpening(): string {
  return t('Як і все на сайті, це розрахункова модель, а не копія конкретного авто: вона будується з кількох ключових розмірів, звірена з цифрами виробника, а форма деталей схематична.');
}

/** The card about the models in parts: its lead, then each heading with its paragraph. The home page lays them out its own way. */
export interface ModelsAbout {
  lead: string;
  parts: ReadonlyArray<{ title: string; text: string }>;
}

export function modelsAbout(): ModelsAbout {
  return {
    lead: t('Модель, а не копія. Усе на сайті — розрахункові моделі механізмів: розміри, з яких вони будуються, і цифри, з якими їх звірено, взяті з даних виробника, а форма деталей схематична. Модель показує, як і чому механізм працює, але не відтворює конкретне авто до гвинтика. Це модель в інженерному сенсі, а не зменшена мініатюра.'),
    parts: [
      { title: t('Що рахується'), text: t('Кінематика колінвала, клапанів, шестерень і важелів; сили інерції й вібрації; звук, синтезований із подій у циліндрах і трубах випуску без жодного запису; олива в піддоні на колі траси; трансмісія від маховика до коліс; шасі з перенесенням ваги й шинами. Цифри, графіки, звук і рух на екрані виходять із цих формул, а не з підставлених вручну таблиць.') },
      { title: t('Що спрощено'), text: t('3D — параметрична схема: її будують кілька ключових розмірів (діаметр і хід, колісна база, точки кріплення важелів), а деталі мають узагальнену форму, не скопійовану з заводських креслень. Де виробник не публікує точок кріплення чи інших розмірів, узято типову геометрію. Оцінки без першоджерела так і позначено: «не звірено».') },
      { title: t('Звідки цифри'), text: t('З даних виробника й першоджерел: технічних характеристик, сервісних матеріалів, наукових статей. Посилання стоять у статті кожної сторінки. Формули калібруються лише сталими, спільними для всіх двигунів і авто, без поправок під окрему цифру, тому розбіжність моделі із заводськими даними видно, а не сховано. Чого виробник не публікує, те виводиться з опублікованих цифр (так опір повітря виходить із максимальної швидкості) або береться типовим і позначається.') },
    ],
  };
}

/** The body of the card about the models. */
export function modelsAboutHtml(): string {
  const { lead, parts } = modelsAbout();
  return `
        <p class="lead">${lead}</p>${parts.map((part) => `
        <h3>${part.title}</h3>
        <p>${part.text}</p>`).join('')}`;
}
