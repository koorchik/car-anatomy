// A car from the side, facing right, as a line drawing: the outline of the body, where the engine sits and which wheels
// it drives. Inline SVG without the DOM and without Three.js, for the home page's ready cars and for the cards of the
// table 'All cars'. The lines and fills come with it (car-art.css); the home page's other pictures share them.

import './car-art.css';

export const r1 = (x: number): string => String(Math.round(x * 10) / 10);

export function svg(viewBox: string, body: string, className = ''): string {
  return `<svg class="art${className ? ` ${className}` : ''}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Where the engine sits and which wheels it drives: a car's small picture shows both. */
export interface CarLayout {
  engine: 'front' | 'mid' | 'rear';
  drive: 'fwd' | 'rwd' | 'awd';
  /** The outline of the body (BODIES). */
  body: 'hatch' | 'fastback' | 'sedan' | 'saloon' | 'mid-coupe';
}

/** The outline of each car the overview shows, by the shared car id: a car joining the overview gets its line here. */
export const CAR_BODY_SHAPE = {
  'civic-type-r-fk8': 'hatch',
  'porsche-911-carrera-t-992': 'fastback',
  'porsche-718-cayman-gt4': 'mid-coupe',
  'bmw-m3-e30': 'sedan',
  'subaru-wrx-sti-va': 'saloon',
} as const satisfies Record<string, CarLayout['body']>;

export interface Body {
  outline: string;
  windows: string;
  /** Wheel centres along the box. */
  rear: number;
  front: number;
  /** A wing, a scoop, an intake: lines of the body's own. */
  extra?: string;
}

/**
 * On a box 220 × 84: ground at 74, wheels of radius 14 with their centres at 60, so a unit is about 23 mm and each body
 * keeps its car's length, height, wheelbase and overhangs roughly to scale.
 */
export const BODIES: Record<CarLayout['body'], Body> = {
  // Civic Type R FK8: a long hatch with a raked screen and its wing over the tailgate.
  hatch: {
    outline:
      'M13 62 L12 45 C12 37 16 32 22 29 L30 25 C46 19 62 15 86 14 C100 13 112 14 120 17 L150 34 C170 37 190 40 202 43 C207 45 209 50 208 56 L206 63 L185 63 A19 19 0 0 0 147 63 L69 63 A19 19 0 0 0 31 63 Z',
    windows: 'M31 29 C45 23 60 19 76 18 L80 32 L34 33 Z M86 18 C100 17 110 17 116 19 L138 33 L90 33 Z',
    extra: 'M14 25 H36 M24 25 L26 30 M190 41 L200 43',
    rear: 50,
    front: 166,
  },
  // 911 (992): the engine behind the rear axle, a roof that runs in one arc down to the tail.
  fastback: {
    outline:
      'M14 61 L14 50 C14 42 18 38 26 35 C40 29 52 22 66 17 C80 13 98 12 110 14 C120 16 128 20 138 28 L150 35 C168 37 186 39 198 42 C206 44 209 49 208 56 L207 62 L184 62 A19 19 0 0 0 146 62 L79 62 A19 19 0 0 0 41 62 Z',
    windows: 'M56 28 C66 21 78 18 90 17 L94 31 L52 31 Z M100 17 C112 16 122 19 130 25 L140 32 L102 32 Z',
    extra: 'M18 40 H30',
    rear: 60,
    front: 165,
  },
  // M3 (E30): a box with an upright screen and pillar, a flat roof and the spoiler on the boot.
  sedan: {
    outline:
      'M11 62 L11 42 L16 39 L44 37 L58 35 L72 19 C74 17.5 76 17 80 17 L118 17 C121 17 123 18 125 20 L140 34 L192 37 C197 37 199 39 199 42 L199 62 L181 62 A19 19 0 0 0 143 62 L71 62 A19 19 0 0 0 33 62 Z',
    windows: 'M64 33 L75 21 L95 20 L95 33 Z M100 20 L118 20 C120 20 121 21 122 22 L133 33 L100 33 Z',
    extra: 'M12 37 L32 36',
    rear: 52,
    front: 162,
  },
  // WRX STI: a modern saloon, its big wing on the boot and the scoop on the bonnet.
  saloon: {
    outline:
      'M9 62 L9 44 C9 40 11 38 15 37 L40 34 C52 25 64 18 80 15 C96 13 112 14 122 17 C128 19 134 24 146 33 C170 36 188 39 200 42 C205 44 207 48 206 55 L205 62 L183 62 A19 19 0 0 0 145 62 L69 62 A19 19 0 0 0 31 62 Z',
    windows: 'M48 32 C58 24 68 19 82 18 L84 32 Z M90 18 C104 17 114 18 120 20 C126 23 132 28 138 32 L90 32 Z',
    extra: 'M11 25 H38 M17 25 L19 36 M32 25 L33 34 M160 36 L176 37',
    rear: 50,
    front: 164,
  },
  // 718 Cayman GT4: the engine ahead of the rear axle, an intake behind the door and a wing on stalks.
  'mid-coupe': {
    outline:
      'M14 61 L14 46 C14 42 16 40 20 39 L46 36 C58 34 68 30 78 24 C88 17 100 15 110 15 C122 15 130 19 140 27 L152 35 C170 37 188 40 199 43 C205 45 207 49 206 56 L205 62 L182 62 A19 19 0 0 0 144 62 L75 62 A19 19 0 0 0 37 62 Z',
    windows: 'M80 30 C88 22 96 19 104 19 L104 31 Z M110 19 C120 19 128 22 134 27 L140 32 L110 32 Z',
    extra: 'M12 24 H40 M20 24 L22 38 M34 24 L35 36 M78 41 C82 39 86 39 90 41 L88 48 L79 47 Z',
    rear: 56,
    front: 163,
  },
};

/** Where the engine block sits in the box, by where the car carries it. */
export const ENGINE_BOX: Record<CarLayout['engine'], (body: Body) => { x: number; y: number; w: number }> = {
  front: (b) => ({ x: b.front - 27, y: 37, w: 24 }),
  mid: (b) => ({ x: b.rear + 6, y: 35, w: 28 }),
  rear: (b) => ({ x: b.rear - 36, y: 37, w: 28 }),
};

export function wheel(x: number, driven: boolean): string {
  return `<g class="car-wheel${driven ? ' driven' : ''}" style="transform-origin:${x}px 60px">
      <circle class="${driven ? 'a-hot' : 'a-strong'} a-fill-dark" cx="${x}" cy="60" r="14" />
      <circle class="a-line" cx="${x}" cy="60" r="8" />
      <path class="a-line" d="M${x} 52 V68 M${x - 8} 60 H${x + 8}" />
    </g>`;
}

export function engineBlock(box: { x: number; y: number; w: number }): string {
  const { x, y, w } = box;
  return `<rect class="a-hot a-hot-soft" x="${x}" y="${y}" width="${w}" height="14" rx="2" />
    <path class="a-hot" d="M${r1(x + w / 3)} ${y} V${y + 14} M${r1(x + (2 * w) / 3)} ${y} V${y + 14}" />`;
}

/** A car from the side: body, windows, engine and the driven wheels marked in the ignition colour. */
export function carArt(layout: CarLayout, className = 'art-car'): string {
  const body = BODIES[layout.body];
  const block = ENGINE_BOX[layout.engine](body);
  const drives = { rear: layout.drive !== 'fwd', front: layout.drive !== 'rwd' };
  const from = r1(block.x + block.w / 2);
  // The drive from the engine to each driven axle, along the floor.
  const shafts = [drives.rear ? `M${from} 57 H${body.rear}` : '', drives.front ? `M${from} 57 H${body.front}` : ''].filter(Boolean).join(' ');
  return svg(
    '0 0 220 84',
    `
    <path class="a-ghost" d="M4 74 H216" />
    <path class="a-strong a-fill-body" d="${body.outline}" />
    <path class="a-line" d="${body.windows}" />
    ${body.extra ? `<path class="a-line" d="${body.extra}" />` : ''}
    ${wheel(body.rear, drives.rear)}
    ${wheel(body.front, drives.front)}
    ${shafts ? `<path class="a-cool" d="${shafts}" stroke-width="2.5" />` : ''}
    ${engineBlock(block)}`,
    className,
  );
}
