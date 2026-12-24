// The tooth's 2D figures (stage K8, demonstration 7), drawn as SVG from drivetrain/tooth-lab.ts: the string that
// unwinds from the base circle and draws the involute, the mesh in the transverse section with its line of action and
// contact points, and the counter of pairs in contact over a few pitches. The article shows them (mountTeethFigures),
// and the lab's card draws the first two (MeshFigure, StringFigure) beside its 3D pair.
//
// The figures draw in the gears' frame, millimetres with Y up, inside a group flipped to SVG's Y down. Text stays in
// HTML around them, so it never flips.

import {
  contactCount, formulaPath, generatedOutline, involuteString, LAB_DEFAULTS, labPair, losesContact, profileHalfAngle, UNDERCUT_SHOWN, wheelAngle, type LabGear, type LabPair, type ToothLabSettings,
} from '../../drivetrain/tooth-lab.ts';
import { halfToothAngle } from '../../drivetrain/gear-geometry.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DEG_PER_RAD, Degrees, Millimetres, Radians } from '../../shared/units.ts';

const SVG = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

const pathOf = (points: ArrayLike<number>): string => {
  let d = '';
  for (let i = 0; i < points.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${points[i]!.toFixed(3)} ${points[i + 1]!.toFixed(3)}`;
  return `${d}Z`;
};

/**
 * The undercut on every tooth of a gear, below the form circle: the metal the rack took from inside the involute or,
 * under the base circle, inside its radial continuation (all the room a mate's tip needs). `fill` is that sliver,
 * true to size; `mark` runs along the flank where it is cut in, drawn as a stroke of fixed width, because at 12 teeth
 * the sliver is a few hundredths of a millimetre deep and would not show. A root fillet wider than the radial line is
 * metal the tooth keeps, and stays unmarked.
 */
function undercutPaths(gear: LabGear, thinning: number): { fill: string; mark: string } {
  const g = gear.geometry;
  const tooth = gear.tooth;
  if (tooth.undercutMm < UNDERCUT_SHOWN * g.module) return { fill: '', mark: '' };
  const steps = 48;
  const ideal = (rho: number) => Math.min(halfToothAngle(g, Millimetres(Math.max(rho, g.rb))) - thinning / (2 * g.r), Math.PI / g.teeth);
  const cut = (rho: number) => Math.max(0, profileHalfAngle(g, tooth, Millimetres(rho), thinning));
  // Cut in by more than a micrometre: the radii of the waist, as runs of consecutive samples.
  const radii: number[] = [];
  for (let i = 0; i <= steps; i++) radii.push(g.rf + ((tooth.formRadius - g.rf) * i) / steps);
  const inside = radii.map((rho) => (ideal(rho) - cut(rho)) * rho > 1e-3);
  const xy = (rho: number, a: number) => `${(rho * Math.sin(a)).toFixed(3)} ${(rho * Math.cos(a)).toFixed(3)}`;
  let fill = '';
  let mark = '';
  for (let k = 0; k < g.teeth; k++) {
    const turn = (TAU * k) / g.teeth;
    for (const side of [1, -1]) {
      for (let i = 0; i <= steps; i++) {
        if (!inside[i] || (i > 0 && inside[i - 1])) continue;
        let j = i;
        while (j < steps && inside[j + 1]) j++;
        const run = radii.slice(i, j + 1);
        mark += run.map((rho, n) => `${n === 0 ? 'M' : 'L'}${xy(rho, turn + side * cut(rho))}`).join('');
        fill += run.map((rho, n) => `${n === 0 ? 'M' : 'L'}${xy(rho, turn + side * ideal(rho))}`).join('');
        fill += run.reverse().map((rho) => `L${xy(rho, turn + side * cut(rho))}`).join('') + 'Z';
      }
    }
  }
  return { fill, mark };
}

/** The mesh in the transverse section through the middle of the face, close up round the pitch point. */
export class MeshFigure {
  readonly svg: SVGSVGElement;
  private readonly world: SVGGElement;
  private pinion!: SVGGElement;
  private wheel!: SVGGElement;
  private readonly dots: SVGCircleElement[] = [];
  private readonly overlapGroup: SVGGElement;
  private lab: LabPair | null = null;
  private readonly contacts: number[] = [];
  /** Pitches round the pitch point the close-up spans across. */
  private readonly span: number;

  constructor(span = 2.4) {
    this.span = span;
    this.svg = el('svg', { class: 'gbx-teeth-fig', role: 'img', 'aria-label': t('Зачеплення в торцевому перерізі') });
    this.world = el('g', { transform: 'scale(1,-1)' }, this.svg);
    this.overlapGroup = el('g', { class: 'overlap' });
  }

  /** Draws a new pair; the frame goes on with set(). */
  show(lab: LabPair): void {
    this.lab = lab;
    const w = this.world;
    w.replaceChildren();
    const g1 = lab.pinion.geometry;
    const g2 = lab.wheel.geometry;
    const rw = g1.rb / Math.cos(lab.pair.alphaWt);
    const pitch = Math.PI * g1.mt;
    const half = this.span * pitch;
    // Square around the pitch point C on the line of centres, a little toward the pinion.
    this.svg.setAttribute('viewBox', `${(-half).toFixed(2)} ${(-(rw + half * 0.85)).toFixed(2)} ${(2 * half).toFixed(2)} ${(2 * half * 0.85).toFixed(2)}`);
    const wc = lab.pair.centre;
    el('circle', { cx: 0, cy: 0, r: g1.rb, class: 'base' }, w);
    el('circle', { cx: 0, cy: wc, r: g2.rb, class: 'base' }, w);
    this.pinion = el('g', {}, w);
    el('path', { d: pathOf(generatedOutline(g1, lab.pinion.tooth, 28, lab.thinning)), class: 'gear pinion' }, this.pinion);
    this.undercut(lab.pinion, lab.thinning, this.pinion);
    const wheelGroup = el('g', { transform: `translate(0 ${wc.toFixed(3)})` }, w);
    this.wheel = el('g', {}, wheelGroup);
    el('path', { d: pathOf(generatedOutline(g2, lab.wheel.tooth, 28, lab.thinning)), class: 'gear wheel' }, this.wheel);
    this.undercut(lab.wheel, lab.thinning, this.wheel);
    const [x1, y1] = this.onLine(0);
    const [x2, y2] = this.onLine(lab.lineLength);
    el('line', { x1, y1, x2, y2, class: 'line' }, w);
    const [a1, b1] = this.onLine(lab.pathStart);
    const [a2, b2] = this.onLine(lab.pathEnd);
    el('line', { x1: a1, y1: b1, x2: a2, y2: b2, class: 'active' }, w);
    // Where research §2.1's formula has the contact and the cut teeth cannot: a tip would touch its mate below the
    // mate's form circle, where it has no involute (with too few teeth, beyond the tangent point T1 even), so that
    // stretch is lost.
    const formula = formulaPath(lab);
    for (const [from, to] of [[formula.start, lab.pathStart], [lab.pathEnd, formula.end]] as const) {
      if (!losesContact(lab) || to - from <= 0.01 * g1.module) continue;
      const [l1, m1] = this.onLine(from);
      const [l2, m2] = this.onLine(to);
      el('line', { x1: l1, y1: m1, x2: l2, y2: m2, class: 'lost' }, w);
    }
    el('circle', { cx: 0, cy: rw, r: 0.35 * g1.module, class: 'pitch-point' }, w);
    this.dots.length = 0;
    for (let i = 0; i < 4; i++) this.dots.push(el('circle', { r: 0.42 * g1.module, class: 'contact', visibility: 'hidden' }, w));
    w.appendChild(this.overlapGroup);
    this.overlapGroup.replaceChildren();
  }

  private undercut(gear: LabGear, thinning: number, parent: SVGGElement): void {
    const { fill, mark } = undercutPaths(gear, thinning);
    if (fill) el('path', { d: fill, class: 'undercut' }, parent);
    if (mark) el('path', { d: mark, class: 'undercut-mark' }, parent);
  }

  private onLine(s: number): [number, number] {
    const lab = this.lab!;
    const g = lab.pinion.geometry;
    const t1 = -lab.pair.alphaWt;
    return [g.rb * Math.sin(t1) + s * Math.cos(t1), g.rb * Math.cos(t1) - s * Math.sin(t1)];
  }

  /** The pinion at θ, the wheel with it (its phase error included); returns the pairs in contact. */
  set(theta: number, wheelTheta: number, jammed: boolean): { section: number; face: number } {
    const lab = this.lab!;
    this.pinion.setAttribute('transform', `rotate(${(-theta * DEG_PER_RAD).toFixed(4)})`);
    this.wheel.setAttribute('transform', `rotate(${(-wheelTheta * DEG_PER_RAD).toFixed(4)})`);
    const count = jammed ? { section: 0, face: 0 } : contactCount(lab, Radians(theta), this.contacts);
    this.dots.forEach((dot, i) => {
      const s = jammed ? undefined : this.contacts[i];
      if (s === undefined) {
        dot.setAttribute('visibility', 'hidden');
        return;
      }
      const [x, y] = this.onLine(s);
      dot.setAttribute('cx', x.toFixed(3));
      dot.setAttribute('cy', y.toFixed(3));
      dot.setAttribute('visibility', 'visible');
    });
    return count;
  }

  /** Where the teeth stand in each other, mm in the gears' frame. */
  overlap(points: ReadonlyArray<readonly [number, number]>): void {
    this.overlapGroup.replaceChildren();
    const r = 0.18 * (this.lab?.pinion.geometry.module ?? 4);
    for (const [x, y] of points.slice(0, 400)) el('circle', { cx: x.toFixed(2), cy: y.toFixed(2), r, class: 'hit' }, this.overlapGroup);
  }
}

/** The string unwinding from a base circle: its free end draws the involute. */
export class StringFigure {
  readonly svg: SVGSVGElement;
  private readonly trace: SVGPathElement;
  private readonly string: SVGLineElement;
  private readonly end: SVGCircleElement;
  private readonly touch: SVGCircleElement;
  private readonly rb = 40;
  /** How far the string unwinds before it starts again, rad. */
  private readonly reach = 1.35 * Math.PI;

  constructor() {
    this.svg = el('svg', { class: 'gbx-teeth-fig', role: 'img', 'aria-label': t('Нитка змотується з основного кола й малює евольвенту'), viewBox: '-62 -118 190 166' });
    const w = el('g', { transform: 'scale(1,-1)' }, this.svg);
    el('circle', { cx: 0, cy: 0, r: this.rb, class: 'base-disc' }, w);
    el('circle', { cx: 0, cy: 0, r: 2, class: 'axis' }, w);
    // The whole involute faintly, then the part drawn so far.
    const full: number[] = [];
    for (let i = 0; i <= 80; i++) {
      const p = involuteString(Millimetres(this.rb), Radians((this.reach * i) / 80)).point;
      full.push(p[0], p[1]);
    }
    el('path', { d: pathOf(full).slice(0, -1), class: 'ghost' }, w);
    this.trace = el('path', { class: 'involute' }, w);
    this.string = el('line', { class: 'string' }, w);
    this.touch = el('circle', { r: 2.2, class: 'tangent' }, w);
    this.end = el('circle', { r: 3, class: 'pen' }, w);
    this.set(0.6);
  }

  /** Shows the string unwound by a share 0…1 of its reach. */
  set(share: number): void {
    const t = Math.max(0, Math.min(1, share)) * this.reach;
    const pts: number[] = [];
    const n = Math.max(2, Math.ceil(60 * share));
    for (let i = 0; i <= n; i++) {
      const p = involuteString(Millimetres(this.rb), Radians((t * i) / n)).point;
      pts.push(p[0], p[1]);
    }
    this.trace.setAttribute('d', pathOf(pts).slice(0, -1));
    const { point, tangent } = involuteString(Millimetres(this.rb), Radians(t));
    this.string.setAttribute('x1', tangent[0].toFixed(2));
    this.string.setAttribute('y1', tangent[1].toFixed(2));
    this.string.setAttribute('x2', point[0].toFixed(2));
    this.string.setAttribute('y2', point[1].toFixed(2));
    this.touch.setAttribute('cx', tangent[0].toFixed(2));
    this.touch.setAttribute('cy', tangent[1].toFixed(2));
    this.end.setAttribute('cx', point[0].toFixed(2));
    this.end.setAttribute('cy', point[1].toFixed(2));
  }
}

/** Pairs in contact over three pitches of the pinion, for a spur pair and a helical one, with their means. */
function counterFigure(spur: LabPair, helical: LabPair): SVGSVGElement {
  const width = 300;
  const rowH = 46;
  const svg = el('svg', { class: 'gbx-teeth-fig counter', role: 'img', 'aria-label': t('Скільки пар зубців у контакті'), viewBox: `0 0 ${width} ${2 * rowH + 18}` });
  const rows: Array<[LabPair, (c: { section: number; face: number }) => number, number, string]> = [
    [spur, (c) => c.section, spur.epsAlpha, 'spur'],
    [helical, (c) => c.face, helical.epsGamma, 'helical'],
  ];
  rows.forEach(([lab, pick, mean, cls], r) => {
    const top = 6 + r * rowH;
    const y = (n: number) => top + rowH - 10 - n * 11;
    for (let n = 0; n <= 3; n++) el('line', { x1: 24, x2: width - 4, y1: y(n), y2: y(n), class: 'grid' }, svg);
    for (let n = 1; n <= 3; n++) {
      const label = el('text', { x: 16, y: y(n) + 3, class: 'tick' }, svg);
      label.textContent = String(n);
    }
    const pitch = TAU / lab.settings.teeth;
    let d = '';
    const steps = 360;
    for (let i = 0; i <= steps; i++) {
      const x = 24 + ((width - 28) * i) / steps;
      const v = pick(contactCount(lab, Radians((3 * pitch * i) / steps)));
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y(v).toFixed(1)}`;
    }
    el('path', { d, class: `steps ${cls}` }, svg);
    el('line', { x1: 24, x2: width - 4, y1: y(mean), y2: y(mean), class: `mean ${cls}` }, svg);
  });
  return svg;
}

/** The helical pair of the counter figure: the lab's pair at 25°. */
const HELICAL: ToothLabSettings = { ...LAB_DEFAULTS, helix: Degrees(25) };

/**
 * Fills the figure placeholders of the article in `root` and animates them while they are on screen. The animation
 * stops by itself once the article is redrawn and the figures leave the page.
 */
export function mountTeethFigures(root: HTMLElement): void {
  const holders = [...root.querySelectorAll<HTMLElement>('[data-teeth-fig]')];
  if (!holders.length) return;
  let lab: LabPair | null = null;
  const pair = (): LabPair => (lab ??= labPair(LAB_DEFAULTS));
  const visible = new Set<Element>();
  let string: StringFigure | null = null;
  let mesh: MeshFigure | null = null;
  let countLabel: HTMLElement | null = null;
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
    if (visible.size) start();
  });
  // Figures are cut and drawn the first time they come into view: the gears take a few tens of milliseconds.
  const fill = (holder: HTMLElement): void => {
    if (holder.dataset.filled) return;
    holder.dataset.filled = '1';
    const kind = holder.dataset.teethFig;
    if (kind === 'string') {
      string = new StringFigure();
      holder.prepend(string.svg);
    } else if (kind === 'mesh') {
      mesh = new MeshFigure(2.6);
      mesh.show(pair());
      holder.prepend(mesh.svg);
      countLabel = holder.querySelector<HTMLElement>('[data-teeth-count]');
    } else if (kind === 'counter') {
      const spur = pair();
      const helical = labPair(HELICAL);
      holder.prepend(counterFigure(spur, helical));
      const caption = holder.querySelector<HTMLElement>('[data-teeth-counter]');
      if (caption) {
        caption.textContent = t('Кількість пар у контакті протягом трьох кроків зубців. Угорі прямозуба пара 19/30: у середньому ε_α = {a}. Унизу та сама пара з нахилом 25° на всій ширині вінця: ε_γ = {g}.', {
          a: num(spur.epsAlpha, 2),
          g: num(helical.epsGamma, 2),
        });
      }
    }
  };
  let running = false;
  let last = 0;
  let clock = 0;
  const frame = (now: number): void => {
    if (!holders[0]!.isConnected) {
      observer?.disconnect();
      running = false;
      return;
    }
    if (!visible.size && observer) {
      running = false;
      return;
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    string?.set((clock % 5) / 4);
    if (mesh && lab) {
      // A tooth every two seconds.
      const theta = (clock / 2) * (TAU / lab.settings.teeth);
      const c = mesh.set(theta, wheelAngle(lab, theta as Radians), false);
      if (countLabel) {
        countLabel.textContent = t('Лінія зачеплення (синя), її робоча ділянка (помаранчева) і пари в контакті: зараз {n}, у середньому ε_α = {e}.', {
          n: c.section,
          e: num(lab.epsAlpha, 2),
        });
      }
    }
    requestAnimationFrame(frame);
  };
  const start = (): void => {
    for (const h of holders) if (!observer || visible.has(h)) fill(h);
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  if (observer) for (const h of holders) observer.observe(h);
  else start();
}
