// The springs scene's two pictures (suspensions plan, the springs (`springs`), steps 2–3). The chart «frequency from load»: load on
// the corner along the bottom, the body's frequency up the side, one curve per behaviour (steel, levelled air,
// levelled hydropneumatics), the steel one dashed past the load that puts the body on its bump stop, and a dot where
// the stand is now. The drawing of the element: a coil squeezed by the load, a torsion bar's arm turning, a leaf
// flattening, an air spring that keeps its height while its pressure grows, and a sphere whose membrane parts the
// nitrogen from the oil the levelling pumps in.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { LOAD_KG, type ElementId, type LoadCurve, type LoadState } from '../../suspension/springs-scene.ts';

export const SPRING_COLORS = { coil: '#ff8a6b', air: '#7fd3ff', hydro: '#ffd23d' } as const;
const PAD = { left: 34, right: 10, top: 20, bottom: 20 };

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Sizes a canvas to its box at the device's pixel ratio; returns its CSS size. */
function fit(canvas: HTMLCanvasElement): { w: number; h: number; ctx: CanvasRenderingContext2D | null } {
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(box.width));
  const h = Math.max(1, Math.round(box.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h, ctx };
}

export interface SpringsChartData {
  coil: LoadCurve;
  air: LoadCurve;
  hydro: LoadCurve;
  /** The chosen gas spring without levelling, when that is what the stand holds. */
  unlevelled: { id: 'air' | 'hydro'; curve: LoadCurve } | null;
  /** The stand now: its load and frequency, and which curve it sits on. */
  now: LoadState;
  nowLaw: 'coil' | 'air' | 'hydro';
  /** On the bump stop: the frequency the stop and the spring give, Hz (above the spring's dotted curve); null off it. */
  stopHz: number | null;
}

export class SpringsChart {
  private readonly canvas: HTMLCanvasElement;
  private data: SpringsChartData | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  set(data: SpringsChartData): void {
    this.data = data;
    this.draw();
  }

  resize(): void {
    this.draw();
  }

  private draw(): void {
    const d = this.data;
    const { w, h, ctx } = fit(this.canvas);
    if (!ctx || !d || w < 80 || h < 60) return;
    ctx.clearRect(0, 0, w, h);
    const x0 = PAD.left;
    const x1 = w - PAD.right;
    const y0 = h - PAD.bottom;
    const y1 = PAD.top;
    const all = [d.coil, d.air, d.hydro, ...(d.unlevelled ? [d.unlevelled.curve] : [])];
    let lo = Infinity;
    let hi = 0;
    for (const c of all) for (const v of c.hz) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    lo = Math.floor(lo * 10 - 1) / 10;
    hi = Math.ceil(hi * 10 + 1) / 10;
    const xOf = (kg: number): number => x0 + ((kg - LOAD_KG[0]) / (LOAD_KG[1] - LOAD_KG[0])) * (x1 - x0);
    const yOf = (hz: number): number => y0 - ((hz - lo) / (hi - lo)) * (y0 - y1);

    ctx.save();
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(180, 192, 187, 0.95)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(t('Частота кузова від вантажу, Гц'), x0, 2);
    // Grid: every 0.1 Hz (labelled every 0.2), every 100 kg.
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.1)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = lo; v <= hi + 1e-9; v += 0.1) {
      const y = Math.round(yOf(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      if (Math.round(v * 10) % 2 === 0) ctx.fillText(fmt(v, 1), x0 - 4, y);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let kg = LOAD_KG[0]; kg <= LOAD_KG[1]; kg += 100) {
      const x = Math.round(xOf(kg)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y0);
      ctx.stroke();
      // The last label ends at the axis' end: centred, the unit ran off the canvas.
      ctx.textAlign = kg === LOAD_KG[1] ? 'right' : 'center';
      ctx.fillText(kg === LOAD_KG[1] ? t('{value} кг', { value: kg }) : String(kg), kg === LOAD_KG[1] ? x + 4 : x, y0 + 3);
    }

    const line = (c: LoadCurve, color: string, width: number, dashFrom: number, dashAll = false): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      const path = (from: number, to: number, dash: number[]): void => {
        if (to <= from) return;
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = from; i <= to; i++) (i === from ? ctx.moveTo : ctx.lineTo).call(ctx, xOf(c.kg[i]!), yOf(c.hz[i]!));
        ctx.stroke();
      };
      const n = c.kg.length - 1;
      let split = n;
      while (split > 0 && c.kg[split - 1]! >= dashFrom) split--;
      if (dashAll) path(0, n, [4, 3]);
      else {
        path(0, split, []);
        path(split, n, [3, 4]);
      }
      ctx.setLineDash([]);
    };
    line(d.coil, SPRING_COLORS.coil, d.nowLaw === 'coil' ? 2.4 : 1.6, d.coil.stopKg);
    line(d.air, SPRING_COLORS.air, d.nowLaw === 'air' && !d.unlevelled ? 2.4 : 1.6, Infinity);
    line(d.hydro, SPRING_COLORS.hydro, d.nowLaw === 'hydro' && !d.unlevelled ? 2.4 : 1.6, Infinity);
    if (d.unlevelled) line(d.unlevelled.curve, SPRING_COLORS[d.unlevelled.id], 1.6, Infinity, true);

    // The stand now; under the names, whose dark edge keeps them readable where the arrow crosses them.
    const nx = xOf(d.now.loadKg);
    const ny = yOf(d.now.hz);
    if (d.stopHz !== null) {
      // On the stop the body leaves the spring's curve: an arrow up to where the stop takes it (or off the top).
      const ty = Math.max(y1 + 4, yOf(d.stopHz));
      ctx.strokeStyle = '#ff9b9b';
      ctx.fillStyle = '#ff9b9b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(nx, ny - 6);
      ctx.lineTo(nx, ty);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(nx, ty - 3);
      ctx.lineTo(nx - 4, ty + 4);
      ctx.lineTo(nx + 4, ty + 4);
      ctx.closePath();
      ctx.fill();
      // Its value goes into the title row, the one place the curves' names and the stop's label never reach.
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(t('↑ {value} Гц на відбійнику', { value: fmt(d.stopHz, 2) }), x1, 2);
    }
    // Names at the right ends of the curves, kept apart.
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const ends = [
      { y: yOf(d.coil.hz[d.coil.hz.length - 1]!), text: t('пружина, торсіон, ресора'), color: SPRING_COLORS.coil },
      { y: yOf(d.air.hz[d.air.hz.length - 1]!), text: t('пневматика з вирівнюванням'), color: SPRING_COLORS.air },
      { y: yOf(d.hydro.hz[d.hydro.hz.length - 1]!), text: t('гідропневматика'), color: SPRING_COLORS.hydro },
    ].sort((a, b) => a.y - b.y);
    let last = -Infinity;
    // A dark edge keeps a name readable where a curve runs under it.
    ctx.strokeStyle = '#0d2830';
    ctx.lineWidth = 3;
    for (const e of ends) {
      const y = Math.max(e.y - 3, last + 12, y1 + 12);
      ctx.strokeText(e.text, x1 - 2, y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, x1 - 2, y);
      last = y;
    }
    ctx.lineWidth = 1;
    // Where steel sinks onto its bump stop.
    if (Number.isFinite(d.coil.stopKg)) {
      const x = Math.round(xOf(d.coil.stopKg)) + 0.5;
      ctx.strokeStyle = 'rgba(255, 138, 107, 0.5)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Two short lines beside the mark, in the widest gap between the curves there: across the top they ran into the
      // curves' names on a phone, and low down into the steel curve where the stop comes late (the race car's).
      const at = (c: LoadCurve): number => {
        let i = 0;
        while (i < c.kg.length - 1 && c.kg[i]! < d.coil.stopKg) i++;
        return yOf(c.hz[i]!);
      };
      const edges = [y1 + 12, y0, ...all.map(at)].sort((a, b) => a - b);
      let gapTop = edges[0]!;
      let gapH = 0;
      for (let i = 1; i < edges.length; i++) {
        if (edges[i]! - edges[i - 1]! > gapH) [gapTop, gapH] = [edges[i - 1]!, edges[i]! - edges[i - 1]!];
      }
      const base = gapTop + Math.min(gapH, gapH / 2 + 15);
      const lines = [t('сталь на відбійнику'), t('пунктир — сама пружина')];
      const width = Math.max(...lines.map((l) => ctx.measureText(l).width));
      // Left of the mark when the arrow of the stand on the stop would run through the text.
      const nowX = xOf(d.now.loadKg);
      const left = d.stopHz !== null && nowX > x && nowX < x + width + 8 && x - width - 3 > x0;
      ctx.fillStyle = 'rgba(255, 170, 150, 0.9)';
      ctx.textAlign = left ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(lines[0]!, left ? x - 3 : x + 3, base - 14);
      ctx.fillText(lines[1]!, left ? x - 3 : x + 3, base - 2);
    }
    // The stand now.
    ctx.fillStyle = '#0b222a';
    ctx.strokeStyle = SPRING_COLORS[d.nowLaw];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** The element drawn at its load: `sag` the body's sag at the wheel, m. */
export interface ElementPicture {
  id: ElementId;
  levelled: boolean;
  state: LoadState;
  /** Body sag on the stand, m (the bump stop included), and whether the stop carries load. */
  sagM: number;
  onStop: boolean;
}

export class ElementDrawing {
  private readonly canvas: HTMLCanvasElement;
  private pic: ElementPicture | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  set(pic: ElementPicture): void {
    this.pic = pic;
    this.draw();
  }

  resize(): void {
    this.draw();
  }

  private draw(): void {
    const p = this.pic;
    const { w, h, ctx } = fit(this.canvas);
    if (!ctx || !p || w < 60 || h < 60) return;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.font = '11px "Fira Sans", sans-serif';
    const cx = w / 2;
    // The body plate sinks with the load: 1 px per mm up to a quarter of the height.
    const top = 26;
    const ground = h - 14;
    const span = ground - top;
    const sinkPx = Math.min(span * 0.35, p.sagM * 1000 * (span / 220));
    const bodyY = top + sinkPx;
    const steel = '#b8322a';
    const metal = '#8d9093';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The body above, the axle below.
    ctx.fillStyle = 'rgba(169, 171, 172, 0.35)';
    ctx.fillRect(cx - 60, bodyY - 10, 120, 10);
    ctx.fillStyle = 'rgba(180, 192, 187, 0.9)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(t('кузов'), cx - 60, bodyY - 12);
    ctx.fillStyle = 'rgba(169, 171, 172, 0.35)';
    ctx.fillRect(cx - 60, ground, 120, 6);
    const len = ground - bodyY;
    const label = (text: string, y: number, color = 'rgba(236, 230, 214, 0.95)'): void => {
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx + 48, y);
    };

    if (p.id === 'coil') {
      const turns = 7;
      ctx.strokeStyle = steel;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i <= turns * 2; i++) {
        const y = bodyY + (len * i) / (turns * 2);
        const x = i === 0 || i === turns * 2 ? cx : cx + (i % 2 ? 26 : -26);
        (i === 0 ? ctx.moveTo : ctx.lineTo).call(ctx, x, y);
      }
      ctx.stroke();
    } else if (p.id === 'torsion') {
      // Seen along the bar: the bar's end on the body, an arm to the axle that turns as the body sinks.
      const pivot = { x: cx - 34, y: bodyY + 14 };
      const end = { x: cx + 30, y: ground - 4 };
      ctx.strokeStyle = metal;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(end.x, Math.max(pivot.y + 6, end.y));
      ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 11, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#0b222a';
      ctx.lineWidth = 2;
      const turn = Math.atan2(end.y - pivot.y, end.x - pivot.x);
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x + 10 * Math.cos(turn), pivot.y + 10 * Math.sin(turn));
      ctx.stroke();
      label(t('торсіон закручується'), pivot.y - 2);
    } else if (p.id === 'leaf') {
      // A stack of leaves whose arch flattens under the load.
      const arch = Math.max(0, len * 0.55 - sinkPx * 0.9);
      ctx.strokeStyle = steel;
      ctx.lineWidth = 3;
      const mid = bodyY + len * 0.2;
      for (let k = 0; k < 4; k++) {
        const half = 62 - k * 12;
        ctx.beginPath();
        ctx.moveTo(cx - half, mid + 4 * k);
        ctx.quadraticCurveTo(cx, mid + 4 * k + arch * 2, cx + half, mid + 4 * k);
        ctx.stroke();
      }
      ctx.strokeStyle = metal;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, mid + arch + 12);
      ctx.lineTo(cx, ground);
      ctx.stroke();
    } else if (p.id === 'air') {
      // A rolling-lobe bellows: its height is the body's, its shade the pressure.
      const share = Math.min(1, (p.state.gaugePa || 0) / 16e5);
      ctx.fillStyle = `rgba(127, 211, 255, ${0.18 + 0.55 * share})`;
      ctx.strokeStyle = '#2b2f31';
      ctx.lineWidth = 3;
      const lobes = 2;
      const lobeH = (len - 30) / lobes;
      ctx.beginPath();
      ctx.moveTo(cx - 22, bodyY);
      for (let k = 0; k < lobes; k++) ctx.quadraticCurveTo(cx - 52, bodyY + lobeH * (k + 0.5), cx - 22, bodyY + lobeH * (k + 1));
      ctx.lineTo(cx + 22, bodyY + lobeH * lobes);
      for (let k = lobes; k > 0; k--) ctx.quadraticCurveTo(cx + 52, bodyY + lobeH * (k - 0.5), cx + 22, bodyY + lobeH * (k - 1));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = metal;
      ctx.fillRect(cx - 14, bodyY + lobeH * lobes, 28, ground - bodyY - lobeH * lobes);
      label(t('{value} бар', { value: fmt(p.state.gaugePa / 1e5, 1) }), bodyY + lobeH * 0.6);
      if (p.levelled && p.state.loadKg > 0) label(t('+ повітря від компресора'), bodyY + lobeH * 1.4, SPRING_COLORS.air);
    } else {
      // A Citroën sphere on its strut: nitrogen above the membrane, oil below, and the strut's oil column.
      const r = Math.min(34, len * 0.3);
      const sy = bodyY + r + 4;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, sy, r, 0, 2 * Math.PI);
      ctx.clip();
      const gas = Number.isFinite(p.state.gasShare) ? p.state.gasShare : 1;
      // The membrane sits where the gas takes its share of the sphere (a half sphere at the empty corner).
      const membraneY = sy - r + 2 * r * (gas * 0.5);
      ctx.fillStyle = 'rgba(127, 211, 255, 0.45)';
      ctx.fillRect(cx - r, sy - r, 2 * r, membraneY - (sy - r));
      ctx.fillStyle = 'rgba(255, 210, 61, 0.6)';
      ctx.fillRect(cx - r, membraneY, 2 * r, sy + r - membraneY);
      ctx.strokeStyle = '#2b2f31';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - r, membraneY);
      ctx.quadraticCurveTo(cx, membraneY + 6, cx + r, membraneY);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#2b2f31';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, sy, r, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 210, 61, 0.6)';
      ctx.fillRect(cx - 9, sy + r, 18, ground - sy - r);
      ctx.strokeStyle = metal;
      ctx.strokeRect(cx - 9, sy + r, 18, ground - sy - r);
      label(t('азот {value} бар', { value: fmt(p.state.gaugePa / 1e5, 0) }), sy - r * 0.5);
      label(t('олива'), sy + r * 0.6, SPRING_COLORS.hydro);
      if (p.levelled && p.state.oilShare > 0.005) label(t('+ олива від насоса'), sy + r + 16, SPRING_COLORS.hydro);
    }
    // The bump stop, touched or not.
    if (p.onStop) {
      ctx.fillStyle = '#ff9b9b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(t('відбійник стиснуто'), cx, 4);
    }
    ctx.restore();
  }
}
