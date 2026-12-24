// How much of the 3D model the page's own words lie over, for ux-walk.ts: the picture is drawn once more, small and
// without the ground, and its pixels are the model as a visitor sees it, whatever box its section frames it by. The
// title block's rows (each word and button by itself, not the block's empty corners), the status cards and the tool row
// are counted against them.

/** What stands over the model, as shares of the model's own pixels, and how large the model is. */
export interface ModelReport {
  /** Left, top, right and bottom of the model on the screen, px; of its subject, where it names one. */
  box: [number, number, number, number];
  /** Pixels for 100 mm at the model's middle: what two walks compare its size by, whatever moves in the picture. */
  scale: number;
  /** The model's pixels as a share of the stage left between the panels, over the dash. */
  fills: number;
  /** The title block's words and buttons over the model's pixels, and over its box. */
  title: number;
  titleBox: number;
  /** The title element that covers most. */
  most: string;
  cards: number;
  tools: number;
  /** The status cards or the title lie on the tool row, px². */
  meets: string[];
}

/** The largest share of the model's pixels the title may lie over on a desktop. The stage allows 8 % of the outline (MOST_TOUCH, stage-room.ts); a body drawn in thin lines has few pixels inside its own, and a model may move. */
export const TITLE_SHARE = 0.12;

/** Read in the page: a ModelReport, or null where no model is drawn. */
export const MODEL_PROBE = `(() => {
  const stage = window.__app?.stage;
  const root = stage?.model?.group;
  if (!root || document.querySelector('#stage')?.checkVisibility() === false) return null;
  // The ground runs to the horizon under every title: what is flat and outside the framing is not the model.
  const hidden = [];
  const flat = (o) => {
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    // A road that says nothing of its bounds (road-show.ts) is ground too.
    if (g.boundingBox.isEmpty()) return true;
    const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const s = b.getSize(b.min.clone());
    return s.y < 0.12 * Math.max(s.x, s.z);
  };
  // The lift and the dyno the model stands on are the hall's, not the model's.
  const within = (o, group) => { for (let p = o; p; p = p.parent) if (p === group) return true; return false; };
  const outside = (o) => { for (let p = o; p; p = p.parent) { if (p.userData.noFit) return true; if (p === root) return false; } return true; };
  stage.scene.traverse((o) => { if ((o.isMesh || o.isLine) && o.visible && (o === stage.floor || within(o, stage.extras) || (outside(o) && flat(o)))) hidden.push(o); });
  for (const o of hidden) o.visible = false;
  const W = Math.round(innerWidth / 4);
  const H = Math.round(innerHeight / 4);
  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  const pen = small.getContext('2d', { willReadFrequently: true });
  stage.renderer.render(stage.scene, stage.camera);
  pen.drawImage(stage.renderer.domElement, 0, 0, W, H);
  for (const o of hidden) o.visible = true;
  stage.renderer.render(stage.scene, stage.camera);
  const alpha = pen.getImageData(0, 0, W, H).data;
  const css = getComputedStyle(document.documentElement);
  const px = (name) => parseFloat(css.getPropertyValue(name)) || 0;
  const free = { left: px('--left-w'), right: innerWidth - px('--panel-w'), top: document.querySelector('.topbar').getBoundingClientRect().bottom, bottom: innerHeight - (parseFloat(getComputedStyle(document.body).getPropertyValue('--dash-h')) || 0) };
  // A close-up names its subject (stage-room.ts): the rest of the model may run behind the words, so only what stands there counts.
  const named = [];
  root.traverse((o) => { if (o.userData.subject) named.push(o); });
  const outlines = named.map((o) => {
    const s = o.userData.subject;
    const b = s === true ? stage.framedBox().setFromObject(o) : s;
    const at = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = b.min.clone().set(x, y, z);
      if (s !== true) p.applyMatrix4(o.matrixWorld);
      p.project(stage.camera);
      at.push([((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]);
    }
    return at;
  });
  // Inside the convex outline of eight corners: from no side of the point are all of them on the other side.
  const within8 = (at, x, y) => {
    const turns = at.map(([a, b]) => Math.atan2(b - y, a - x)).sort((a, b) => a - b);
    return turns.every((t, i) => (i + 1 < turns.length ? turns[i + 1] - t : turns[0] + 2 * Math.PI - t) < Math.PI);
  };
  const on = (x, y) => alpha[(y * W + x) * 4 + 3] > 90 && (!outlines.length || outlines.some((at) => within8(at, x * 4 + 2, y * 4 + 2)));
  let count = 0;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let y = Math.ceil(free.top / 4); y < free.bottom / 4 && y < H; y++) for (let x = Math.ceil(free.left / 4); x < free.right / 4 && x < W; x++) {
    if (!on(x, y)) continue;
    count++;
    box[0] = Math.min(box[0], x * 4); box[1] = Math.min(box[1], y * 4); box[2] = Math.max(box[2], x * 4 + 4); box[3] = Math.max(box[3], y * 4 + 4);
  }
  if (!count) return null;
  const shown = (el) => !!el && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const words = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; };
  /** The model's pixels and the pixels of its box under a list of boxes. */
  const under = (list) => {
    const seen = new Set();
    let pixels = 0;
    let inBox = 0;
    for (const b of list) for (let y = Math.max(0, Math.floor(b.top / 4)); y < b.bottom / 4 && y < H; y++) for (let x = Math.max(0, Math.floor(b.left / 4)); x < b.right / 4 && x < W; x++) {
      const k = y * W + x;
      if (seen.has(k)) continue;
      seen.add(k);
      if (on(x, y)) pixels++;
      if (x * 4 >= box[0] && x * 4 < box[2] && y * 4 >= box[1] && y * 4 < box[3]) inBox++;
    }
    return { pixels, inBox };
  };
  const items = [...document.querySelectorAll('.engine-name :is(h1, p, a, button, .item-types, .chip-label)')].filter((el) => shown(el) && !el.closest('.visually-hidden, .sr-only'));
  const rects = (el) => (el.matches('h1, p, .item-types, .chip-label') ? words(el) : [el.getBoundingClientRect()]);
  let most = { name: '', pixels: 0 };
  for (const el of items) {
    const { pixels } = under(rects(el));
    if (pixels > most.pixels) most = { name: (el.className || el.tagName) + ' «' + el.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40) + '»', pixels };
  }
  const title = under(items.flatMap(rects));
  const cardBoxes = [...document.querySelectorAll('#status-cards .status-card')].filter(shown).map((el) => {
    // A long column scrolls: what its list hides is not over anything.
    const [card, list] = [el.getBoundingClientRect(), el.parentElement.getBoundingClientRect()];
    return { left: card.left, right: card.right, top: Math.max(card.top, list.top), bottom: Math.min(card.bottom, list.bottom) };
  }).filter((b) => b.bottom > b.top);
  const row = document.querySelector('.tool-row');
  const rowBox = shown(row) ? row.getBoundingClientRect() : null;
  const share = (n) => Math.round((n / count) * 1000) / 1000;
  const meets = [];
  const meet = (b, what) => { const w = Math.min(b.right, rowBox.right) - Math.max(b.left, rowBox.left); const h = Math.min(b.bottom, rowBox.bottom) - Math.max(b.top, rowBox.top); if (w > 1 && h > 1 && !meets.includes(what)) meets.push(what); };
  if (rowBox) {
    for (const el of items) for (const b of rects(el)) meet(b, 'title');
    for (const b of cardBoxes) meet(b, 'cards');
    const callout = document.querySelector('.parts-callout');
    if (shown(callout)) meet(callout.getBoundingClientRect(), 'hint');
  }
  const cells = ((free.right - free.left) * (free.bottom - free.top)) / 16;
  return {
    box,
    scale: Math.round(stage.pixelsPerUnit * 10) / 10,
    fills: Math.round((count / cells) * 1000) / 1000,
    title: share(title.pixels),
    titleBox: Math.round((title.inBox * 16 * 1000) / ((box[2] - box[0]) * (box[3] - box[1]))) / 1000,
    most: most.name,
    cards: share(under(cardBoxes).pixels),
    tools: share(rowBox ? under([rowBox]).pixels : 0),
    meets,
  };
})()`;

/** What is wrong with the room the model has: the title over it, a card or the title over the tool row. */
export function judgeModel(r: ModelReport, phone: boolean): string[] {
  const wrong: string[] = [];
  if (!phone && r.title > TITLE_SHARE) wrong.push(`the title covers ${Math.round(r.title * 100)} % of the model (${r.most})`);
  if (r.meets.length) wrong.push(`over the tool row: ${r.meets.join(', ')}`);
  return wrong;
}
