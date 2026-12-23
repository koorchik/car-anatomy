// The home page's pictures: line drawings in the site's colours, as inline SVG, so the page needs no 3D and no file
// of its own to show them. A picture stands still until its card is hovered or focused; then CSS plays it (home.css),
// and with reduced motion it never moves. The slider-crank's keyframes are computed here, so the piston and the rod
// move as a real crank drives them. No text: labels, where a picture has them, come in from the caller through t().

import type { ArtId, CarLayout } from './home-cards.ts';

const r1 = (x: number): string => String(Math.round(x * 10) / 10);

function svg(viewBox: string, body: string, className = ''): string {
  return `<svg class="art${className ? ` ${className}` : ''}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** A spur gear centred on 0,0 with its first tooth on the +x axis. */
function gearPath(teeth: number, pitch: number, depth: number): string {
  const outer = pitch + depth * 0.5;
  const root = pitch - depth * 0.6;
  const step = (Math.PI * 2) / teeth;
  const points: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    // Root, flank up, tip, flank down: a tooth a little narrower at its tip.
    for (const [da, rad] of [
      [-0.5, root],
      [-0.26, outer],
      [0.26, outer],
      [0.5, root],
    ] as const) {
      const ang = a + da * step * 0.92;
      points.push(`${r1(Math.cos(ang) * rad)},${r1(Math.sin(ang) * rad)}`);
    }
  }
  return `M${points.join('L')}Z`;
}

// ---------------------------------------------------------------------------------------------------------------
// The engine: one cylinder, cut across, on a crank that turns.

const CRANK = { x: 120, y: 100, r: 16, rod: 46 };

/** Piston and rod at the crank's angle from top dead centre, clockwise. */
function sliderCrank(theta: number): { pin: number; rod: number } {
  const { r, rod, y } = CRANK;
  const s = r * Math.sin(theta);
  const pin = y - (r * Math.cos(theta) + Math.sqrt(rod * rod - s * s));
  return { pin, rod: (-Math.asin(s / rod) * 180) / Math.PI };
}

/** Keyframes of the piston and the rod, every 15° of the crank, so the straight lines between them stay close. */
export function crankKeyframes(): string {
  const piston: string[] = [];
  const rod: string[] = [];
  const atTop = sliderCrank(0).pin;
  for (let deg = 0; deg <= 360; deg += 15) {
    const { pin, rod: angle } = sliderCrank((deg * Math.PI) / 180);
    const at = `${r1((deg / 360) * 100)}%`;
    piston.push(`${at}{transform:translateY(${r1(pin - atTop)}px)}`);
    rod.push(`${at}{transform:translateY(${r1(pin - atTop)}px) rotate(${r1(angle)}deg)}`);
  }
  return `@keyframes art-piston{${piston.join('')}}@keyframes art-rod{${rod.join('')}}`;
}

function engineArt(): string {
  const { x, y, r } = CRANK;
  const top = sliderCrank(0).pin;
  return svg(
    '0 0 240 140',
    `
    <path class="a-line" d="M98 16 V80 M142 16 V80 M92 16 H148 M98 80 L84 94 Q78 104 84 114 Q94 128 120 128 Q146 128 156 114 Q162 104 156 94 L142 80" />
    <path class="a-ghost" d="M84 114 H156" />
    <path class="a-cool" d="M106 16 V9 M101 9 H111" />
    <path class="a-hot" d="M134 16 V9 M129 9 H139" />
    <path class="a-strong" d="M120 16 V6" />
    <g class="spin-crank" style="transform-origin:${x}px ${y}px">
      <path class="a-line a-fill-dim" d="M${x - 20} ${y + 5} A20 20 0 0 0 ${x + 20} ${y + 5} L${x + 7} ${y - r} A7 7 0 0 0 ${x - 7} ${y - r} Z" />
      <circle class="a-strong" cx="${x}" cy="${y}" r="5" />
      <circle class="a-hot a-hot-fill" cx="${x}" cy="${y - r}" r="4" />
      <path class="a-hot" d="M${x} ${y} V${y - r}" />
    </g>
    <g class="move-rod" style="transform-origin:${x}px ${r1(top)}px">
      <path class="a-hot" d="M${x} ${r1(top)} V${r1(top + CRANK.rod)}" stroke-width="5" />
    </g>
    <g class="move-piston">
      <rect class="a-strong a-fill-dark" x="101" y="${r1(top - 12)}" width="38" height="22" rx="2" />
      <path class="a-line" d="M101 ${r1(top - 6)} H139 M101 ${r1(top - 2)} H139" />
      <circle class="a-strong" cx="${x}" cy="${r1(top)}" r="3" />
    </g>
    <rect class="flash" x="99" y="17" width="42" height="${r1(top - 12 - 17)}" />`,
    'art-engine',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The gearbox: a pair in mesh and a third gear on the layshaft.

function gearboxArt(): string {
  const big = { x: 92, y: 74, teeth: 18, pitch: 36 };
  const small = { x: big.x + 36 + 24, y: 74, teeth: 12, pitch: 24 };
  return svg(
    '0 0 240 140',
    `
    <path class="a-ghost" d="M20 74 H220 M${big.x} 20 V128 M${small.x} 36 V112" />
    <g class="spin-a" style="transform-origin:${big.x}px ${big.y}px">
      <path class="a-hot" transform="translate(${big.x} ${big.y})" d="${gearPath(big.teeth, big.pitch, 7)}" />
      <circle class="a-line" cx="${big.x}" cy="${big.y}" r="22" />
      <circle class="a-strong" cx="${big.x}" cy="${big.y}" r="7" />
      <path class="a-line" d="M${big.x} ${big.y - 22} V${big.y - 7} M${big.x} ${big.y + 7} V${big.y + 22} M${big.x - 22} ${big.y} H${big.x - 7} M${big.x + 7} ${big.y} H${big.x + 22}" />
    </g>
    <g class="spin-b" style="transform-origin:${small.x}px ${small.y}px">
      <path class="a-strong" transform="translate(${small.x} ${small.y}) rotate(15)" d="${gearPath(small.teeth, small.pitch, 7)}" />
      <circle class="a-line" cx="${small.x}" cy="${small.y}" r="12" />
      <circle class="a-cool" cx="${small.x}" cy="${small.y}" r="5" />
    </g>`,
    'art-gearbox',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The suspension: a MacPherson corner seen from the front, rolling over a bump.

function coil(x: number, top: number, bottom: number, turns: number, width: number): string {
  const step = (bottom - top) / (turns * 2);
  let d = `M${x} ${top}`;
  for (let i = 0; i < turns * 2; i++) d += ` L${x + (i % 2 ? -width : width)} ${r1(top + step * (i + 0.5))}`;
  return `${d} L${x} ${bottom}`;
}

function suspensionArt(): string {
  return svg(
    '0 0 240 140',
    `
    <path class="a-line" d="M76 12 H106 M106 12 L120 20 H214 M170 96 H214 M176 96 V108 H214" />
    <g class="move-bump"><path class="a-line" d="M-60 126 H40 Q52 114 64 126 H300" /></g>
    <g class="move-spring" style="transform-origin:91px 22px">
      <path class="a-cool" d="${coil(91, 22, 54, 5, 9)}" />
    </g>
    <path class="a-strong" d="M91 12 V40" stroke-width="3" />
    <g class="move-arm" style="transform-origin:180px 102px">
      <path class="a-strong" d="M180 102 L92 108" stroke-width="4" />
      <circle class="a-line" cx="180" cy="102" r="4" />
    </g>
    <g class="move-wheel">
      <rect class="a-strong a-fill-dark" x="28" y="44" width="38" height="80" rx="12" />
      <path class="a-line" d="M36 58 V110 M58 58 V110 M66 84 H78" />
      <path class="a-hot" d="M91 40 V70 M80 66 L92 66 L94 108 L82 106 Z" stroke-width="3" />
      <circle class="a-line" cx="92" cy="108" r="3.5" />
    </g>`,
    'art-suspension',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The drivetrains: the same car from above on three lanes, driven by its front, its rear and all its wheels, and as far
// along as each gets it in the same time.

function drivetrainArt(): string {
  const car = (y: number, go: number, driven: readonly number[]): string => {
    const wheel = (x: number, on: boolean): string => [y - 11, y + 11].map((w) => `<path class="${on ? 'a-hot' : 'a-line'}" d="M${x - 6} ${w} H${x + 6}" stroke-width="5" />`).join('');
    const arrow = (x: number): string => `<path class="a-hot" d="M${x} ${y} H${x + 17} M${x + 11} ${y - 5} L${x + 17} ${y} L${x + 11} ${y + 5}" stroke-width="3" />`;
    return `<g class="move-lane" style="--go:${go}px">
      ${[24, 60].map((x) => wheel(x, driven.includes(x))).join('')}
      <rect class="a-strong" x="8" y="${y - 12}" width="66" height="24" rx="9" />
      ${driven.map(arrow).join('')}
    </g>`;
  };
  return svg(
    '0 0 240 140',
    `
    <path class="a-ghost" d="M4 47 H236 M4 93 H236 M78 6 V134" />
    <path class="a-line" d="M228 6 V134" stroke-dasharray="6 6" />
    ${car(24, 62, [60])}
    ${car(70, 96, [24])}
    ${car(116, 140, [24, 60])}`,
    'art-drivetrain',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The oil on track: a sump cut across, its oil sloshing away from the pickup in a corner.

function oilArt(): string {
  return svg(
    '0 0 240 140',
    `
    <defs><clipPath id="art-sump-clip"><path d="M58 52 H182 L172 118 Q170 124 164 124 H76 Q70 124 68 118 Z" /></clipPath></defs>
    <path class="a-ghost" d="M70 52 Q70 20 120 18 Q170 20 170 52" />
    <circle class="a-line" cx="120" cy="40" r="14" />
    <g clip-path="url(#art-sump-clip)">
      <g class="move-oil" style="transform-origin:120px 104px">
        <path class="a-oil" d="M30 98 Q75 94 120 98 T210 98 V160 H30 Z" />
      </g>
    </g>
    <path class="a-strong" d="M58 52 H182 L172 118 Q170 124 164 124 H76 Q70 124 68 118 Z" />
    <path class="a-cool" d="M132 40 V96 Q132 112 120 112 H112" stroke-width="3" />
    <path class="a-cool" d="M104 106 H114 V118 H104 Z" />
    <g class="move-g"><path class="a-hot" d="M196 34 H222 M214 27 L222 34 L214 41" stroke-width="3" /></g>`,
    'art-oil',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Inside the cylinder: the flame from the plug over the piston, and the loop of the pressure with its dot.

function cylinderArt(): string {
  return svg(
    '0 0 240 140',
    `
    <path class="a-fill-dim" d="M28 24 H98 V62 H28 Z" />
    <g clip-path="url(#art-cylinder-clip)"><circle class="a-hot-soft" cx="63" cy="22" r="33" /><circle class="a-hot" cx="63" cy="22" r="33" /></g>
    <defs><clipPath id="art-cylinder-clip"><path d="M28 24 H98 V62 H28 Z" /></clipPath></defs>
    <path class="a-strong" d="M28 134 V24 H98 V134" />
    <path class="a-line" d="M63 4 V28 M58 28 H68" />
    <path class="a-strong" d="M31 62 H95 V96 H31 Z" />
    <path class="a-line" d="M31 70 H95 M31 77 H95" />
    <path class="a-cool" d="M63 86 L72 134" stroke-width="3" />
    <path class="a-line" d="M126 14 V122 H228" />
    <path class="a-fill-body" d="M138 104 C140 40 142 24 148 24 C160 26 172 90 216 104 C190 112 160 116 138 104 Z" />
    <path class="a-hot" d="M138 104 C140 40 142 24 148 24 C160 26 172 90 216 104 C190 112 160 116 138 104 Z" stroke-width="2.5" />
    <circle class="a-strong" cx="156" cy="42" r="5" />`,
    'art-cylinder',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Cars from the side, facing right: the outline of the body, where the engine sits and which wheels it drives.

interface Body {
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
const BODIES: Record<CarLayout['body'], Body> = {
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
const ENGINE_BOX: Record<CarLayout['engine'], (body: Body) => { x: number; y: number; w: number }> = {
  front: (b) => ({ x: b.front - 27, y: 37, w: 24 }),
  mid: (b) => ({ x: b.rear + 6, y: 35, w: 28 }),
  rear: (b) => ({ x: b.rear - 36, y: 37, w: 28 }),
};

function wheel(x: number, driven: boolean): string {
  return `<g class="car-wheel${driven ? ' driven' : ''}" style="transform-origin:${x}px 60px">
      <circle class="${driven ? 'a-hot' : 'a-strong'} a-fill-dark" cx="${x}" cy="60" r="14" />
      <circle class="a-line" cx="${x}" cy="60" r="8" />
      <path class="a-line" d="M${x} 52 V68 M${x - 8} 60 H${x + 8}" />
    </g>`;
}

function engineBlock(box: { x: number; y: number; w: number }): string {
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

/** Where the hero's labels point, on the hatch's box: the engine, the gearbox and the rear spring. */
export const HERO_POINTS = {
  engine: { x: 151, y: 37 },
  gearbox: { x: 129, y: 44 },
  suspension: { x: 50, y: 34 },
} as const;

/** The big car of the lead: the hatch in X-ray with its systems in colour, its wheelbase measured under it. */
export function heroArt(): string {
  const b = BODIES.hatch;
  const block = ENGINE_BOX.front(b);
  return svg(
    '0 0 220 84',
    `
    <path class="a-ghost" d="M2 74 H218" />
    <path class="a-ghost" d="M${b.rear} 77 V81 M${b.front} 77 V81 M${b.rear} 79 H${b.front}" />
    <path class="a-strong a-fill-body" d="${b.outline}" />
    <path class="a-line" d="${b.windows}" />
    <path class="a-line" d="${b.extra}" />
    <path class="a-line dashed" d="M58 46 H92 V54 H58 Z" />
    <path class="a-line" d="M78 40 C80 36 86 34 90 36" />
    <path class="a-exhaust" d="M${block.x + 6} 52 C140 62 120 66 96 66 L40 66 C30 66 24 64 18 62" />
    <path class="a-cool" d="${coil(b.rear, 32, 47, 4, 3.5)}" />
    <path class="a-cool" d="${coil(b.front, 33, 47, 4, 3.5)}" />
    <path class="a-cool" d="M203 46 V58" stroke-width="2.5" />
    ${wheel(b.rear, false)}
    ${wheel(b.front, true)}
    <rect class="a-strong a-fill-dark" x="123" y="44" width="12" height="11" rx="1.5" />
    <path class="a-cool" d="M129 57 H${b.front}" stroke-width="2.5" />
    ${engineBlock(block)}`,
    'art-car art-hero',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The whole car's card: the car small, a system in focus, and that system drawn large: from the car to its part.

function wholeCarArt(): string {
  const b = BODIES.hatch;
  const big = { x: 240, y: 70, teeth: 16, pitch: 30 };
  const small = { x: big.x + 30 + 18, y: 70, teeth: 10, pitch: 18 };
  return svg(
    '0 0 320 140',
    `
    <g transform="translate(6 36) scale(0.78)">
      <path class="a-ghost" d="M2 74 H218" />
      <path class="a-strong a-fill-body" d="${b.outline}" />
      <path class="a-line" d="${b.windows}" />
      <path class="a-line" d="${b.extra}" />
      ${wheel(b.rear, false)}
      ${wheel(b.front, true)}
      <rect class="a-strong a-fill-dark" x="123" y="44" width="12" height="11" rx="1.5" />
      ${engineBlock(ENGINE_BOX.front(b))}
      <circle class="a-hot focus-ring" cx="140" cy="46" r="20" />
    </g>
    <path class="a-ghost" d="M126 30 L${big.x - 34} 26 M126 58 L${big.x - 30} 112" />
    <circle class="a-line a-fill-dim" cx="${big.x + 14}" cy="70" r="62" />
    <g class="spin-a" style="transform-origin:${big.x}px ${big.y}px">
      <path class="a-hot" transform="translate(${big.x} ${big.y})" d="${gearPath(big.teeth, big.pitch, 6)}" />
      <circle class="a-line" cx="${big.x}" cy="${big.y}" r="18" />
      <circle class="a-strong" cx="${big.x}" cy="${big.y}" r="6" />
    </g>
    <g class="spin-b" style="transform-origin:${small.x}px ${small.y}px">
      <path class="a-strong" transform="translate(${small.x} ${small.y}) rotate(18)" d="${gearPath(small.teeth, small.pitch, 6)}" />
      <circle class="a-cool" cx="${small.x}" cy="${small.y}" r="5" />
    </g>`,
    'art-whole',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The designers: the part on a drawing board beside three sliders that move as the card is hovered.

function sliders(x: number): string {
  return [0, 1, 2]
    .map(
      (i) => `
    <path class="a-ghost slider-track" d="M${x} ${44 + i * 26} H${x + 64}" />
    <g class="move-knob knob-${i}"><circle class="${i === 1 ? 'a-hot a-hot-fill' : 'a-strong a-fill-dark'}" cx="${x + [22, 40, 14][i]!}" cy="${44 + i * 26}" r="5" /></g>`,
    )
    .join('');
}

function boardGrid(): string {
  let d = '';
  for (let x = 20; x < 240; x += 20) d += `M${x} 8 V132 `;
  for (let y = 12; y < 140; y += 20) d += `M8 ${y} H232 `;
  return `<path class="a-grid" d="${d}" />`;
}

function engineDesignerArt(): string {
  return svg(
    '0 0 240 140',
    `${boardGrid()}
    <path class="a-strong a-fill-dark" d="M44 104 L30 60 L54 52 L70 92 L86 52 L110 60 L96 104 Z" />
    <path class="a-hot" d="M40 76 L56 70 M84 70 L100 76" stroke-width="3" />
    <circle class="a-line" cx="70" cy="104" r="12" />
    <circle class="a-hot a-hot-fill" cx="70" cy="92" r="3" />
    ${sliders(148)}`,
    'art-designer',
  );
}

function gearboxDesignerArt(): string {
  const ratios = [3.4, 2.2, 1.6, 1.25, 1, 0.82];
  const bars = ratios
    .map((ratio, i) => `<rect class="${i === 2 ? 'a-hot a-hot-soft' : 'a-strong a-fill-dark'} bar bar-${i}" style="transform-origin:0 112px" x="${32 + i * 16}" y="${r1(112 - ratio * 24)}" width="10" height="${r1(ratio * 24)}" rx="1.5" />`)
    .join('');
  return svg('0 0 240 140', `${boardGrid()}<path class="a-line" d="M26 112 H130" />${bars}${sliders(148)}`, 'art-designer');
}

/** A car's drive from above: the engine ahead, the shaft to a clutch before the rear axle, and one wheel that pulls. */
function drivetrainDesignerArt(): string {
  const wheel = (x: number, y: number, hot = false): string => `<rect class="${hot ? 'a-hot a-hot-soft' : 'a-strong a-fill-dark'}" x="${x - 13}" y="${y - 6}" width="26" height="12" rx="3" />`;
  return svg(
    '0 0 240 140',
    `${boardGrid()}
    <path class="a-line" d="M108 30 V110 M36 30 V110" />
    <path class="a-hot" d="M96 70 H62" stroke-width="3" />
    <rect class="a-strong a-fill-dark" x="94" y="56" width="26" height="28" rx="3" />
    <rect class="a-hot a-hot-soft" x="50" y="62" width="12" height="16" rx="2" />
    <circle class="a-strong a-fill-dark" cx="36" cy="70" r="9" />
    ${wheel(108, 28)}${wheel(108, 112)}${wheel(36, 28)}${wheel(36, 112, true)}
    ${sliders(148)}`,
    'art-designer',
  );
}

function suspensionDesignerArt(): string {
  return svg(
    '0 0 240 140',
    `${boardGrid()}
    <rect class="a-strong a-fill-dark" x="22" y="40" width="26" height="70" rx="9" />
    <path class="a-hot" d="M56 52 L58 98" stroke-width="3" />
    <g class="move-upper" style="transform-origin:118px 50px"><path class="a-strong" d="M118 50 L56 52" stroke-width="3" /><circle class="a-hot a-hot-fill" cx="56" cy="52" r="4" /></g>
    <path class="a-strong" d="M120 102 L58 98" stroke-width="3" />
    <circle class="a-line a-fill-dark" cx="118" cy="50" r="4" />
    <circle class="a-line a-fill-dark" cx="120" cy="102" r="4" />
    <circle class="a-hot a-hot-fill" cx="58" cy="98" r="4" />
    ${sliders(148)}`,
    'art-designer',
  );
}

function carDesignerArt(): string {
  const b = BODIES.sedan;
  return svg(
    '0 0 240 140',
    `${boardGrid()}
    <g transform="translate(10 44)">
      <path class="a-line a-fill-body" d="${b.outline}" />
      <g class="drop drop-0"><rect class="a-hot a-hot-soft" x="148" y="38" width="28" height="14" rx="2" /></g>
      <g class="drop drop-1"><rect class="a-strong a-fill-dark" x="130" y="42" width="14" height="10" rx="1.5" /></g>
      <g class="drop drop-2"><path class="a-cool" d="${coil(b.rear, 32, 46, 3, 4)} ${coil(b.front, 32, 46, 3, 4)}" /></g>
      ${wheel(b.rear, true)}
      ${wheel(b.front, false)}
    </g>
    <path class="a-ghost" d="M178 30 V60 M164 44 L178 60 L192 44" />`,
    'art-designer art-car-designer',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The tyres: five of them from the front, each with its own tread, and a bend one of them does not hold.

function tyreArt(): string {
  const treads = [
    // Ribs and slanted grooves, the summer tyre's.
    'M-7 -34 V34 M0 -34 V34 M7 -34 V34 M-13 -20 L-7 -26 M13 -20 L7 -26 M-13 4 L-7 -2 M13 4 L7 -2 M-13 28 L-7 22 M13 28 L7 22',
    // Blocks, the winter one's.
    'M0 -34 V34 M-13 -24 L0 -16 L13 -24 M-13 -8 L0 0 L13 -8 M-13 8 L0 16 L13 8 M-13 24 L0 32 L13 24',
    // The two grooves of a semi-slick.
    'M-5 -34 V34 M5 -34 V34',
  ];
  const tyre = (x: number, tread: string, hot: boolean): string => `<g transform="translate(${x} 66)">
      <rect class="${hot ? 'a-hot' : 'a-strong'} a-fill-dark" x="-15" y="-36" width="30" height="72" rx="8" />
      <path class="${hot ? 'a-hot' : 'a-line'}" d="${tread}" />
    </g>`;
  return svg(
    '0 0 240 140',
    `${tyre(38, treads[0]!, false)}${tyre(82, treads[1]!, true)}${tyre(126, treads[2]!, false)}
    <path class="a-line" d="M160 126 C160 74 186 38 232 30 M184 126 C184 88 202 62 232 56" />
    <path class="a-hot" d="M172 126 C172 92 168 62 152 28" stroke-dasharray="6 5" />
    <path class="a-cool" d="M176 126 C176 80 196 50 232 43" />
    <path class="a-ghost" d="M12 104 H148" />`,
    'art-tyre',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The brake: a drilled disc that turns between the pads of its caliper.

function brakeArt(): string {
  const holes: string[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    const r = [35, 42, 49][i % 3]!;
    holes.push(`<circle class="a-line" cx="${r1(Math.cos(a) * r)}" cy="${r1(Math.sin(a) * r)}" r="1.6" />`);
  }
  const bolts = Array.from({ length: 5 }, (_, i) => `<circle class="a-strong" cx="${r1(Math.cos((i * Math.PI * 2) / 5) * 14)}" cy="${r1(Math.sin((i * Math.PI * 2) / 5) * 14)}" r="2.6" />`);
  return svg(
    '0 0 240 140',
    `<g transform="translate(112 70)">
      <circle class="a-ghost" r="66" />
      <g class="spin-a">
        <circle class="a-strong" r="56" />
        <circle class="a-line" r="29" />
        <circle class="a-line" r="21" />
        <circle class="a-line" r="6" />
        ${holes.join('')}${bolts.join('')}
      </g>
      <path class="a-hot a-fill-dark" d="M28 -56 A63 63 0 0 1 28 56 L14 28 A31 31 0 0 0 14 -28 Z" stroke-width="3" />
      <circle class="a-hot" cx="39" cy="-29" r="7" /><circle class="a-hot" cx="47" cy="0" r="8" /><circle class="a-hot" cx="39" cy="29" r="7" />
      <path class="a-cool" d="M63 0 H104 V-40 H128" />
    </g>`,
    'art-brake',
  );
}

/** «How a car works»: a drop of fuel, a piston on its crank, a pair of gears and the wheel, joined by the power's way. */
function howArt(): string {
  const steps = [30, 84, 146, 206];
  return svg(
    '0 0 240 140',
    `
    <path class="a-ghost" d="M4 112 H236" />
    <path class="a-cool" d="M44 80 H62 M106 80 H118 M172 80 H182" stroke-dasharray="4 4" />
    <path class="a-hot a-hot-soft" d="M${steps[0]} 56 C${steps[0]! + 16} 78 ${steps[0]! + 14} 94 ${steps[0]} 94 C${steps[0]! - 14} 94 ${steps[0]! - 16} 78 ${steps[0]} 56 Z" />
    <path class="a-strong" d="M70 34 V74 M98 34 V74 M70 34 H98" />
    <rect class="a-line a-fill-dark" x="72" y="46" width="24" height="14" rx="2" />
    <path class="a-line" d="M84 54 L92 88" />
    <circle class="a-line" cx="84" cy="92" r="14" />
    <circle class="a-hot a-hot-fill" cx="92" cy="88" r="3" />
    <circle class="a-strong a-fill-dark" cx="134" cy="80" r="11" stroke-dasharray="4 2.6" />
    <circle class="a-strong a-fill-dark" cx="158" cy="80" r="17" stroke-dasharray="4 2.6" />
    <circle class="a-hot a-fill-dark" cx="${steps[3]}" cy="88" r="24" />
    <circle class="a-line" cx="${steps[3]}" cy="88" r="14" />
    <path class="a-line" d="M${steps[3]} 74 V102 M${steps[3]! - 14} 88 H${steps[3]! + 14}" />`,
    'art-how',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// The stopping distance: three cars from above that saw the obstacle together, each with its way behind it, dashed
// while the driver reacted and solid where it braked. The last one goes on past the place where the first stands.

function stopArt(): string {
  const [nose, pedal] = [62, 96];
  const car = (y: number, end: number, locked: boolean): string => {
    const wheels = [18, 50].flatMap((x) => [y - 11, y + 11].map((w) => `<path class="${locked ? 'a-hot' : 'a-line'}" d="M${x - 5} ${w} H${x + 5}" stroke-width="5" />`)).join('');
    return `<path class="a-cool" d="M${nose} ${y} H${pedal}" stroke-width="3" stroke-dasharray="5 7" />
    <path class="${locked ? 'a-line' : 'a-cool'}" d="M${pedal} ${locked ? `${y - 7} H${end} M${pedal} ${y + 7}` : y} H${end}" stroke-width="4" />
    <g class="move-lane" style="--go:${end - nose}px">
      ${wheels}
      <rect class="a-strong a-fill-dark" x="4" y="${y - 12}" width="58" height="24" rx="9" />
      <path class="a-hot" d="M5 ${y - 7} V${y - 3} M5 ${y + 3} V${y + 7}" stroke-width="3" />
    </g>`;
  };
  return svg(
    '0 0 240 140',
    `
    <path class="a-ghost" d="M4 47 H236 M4 93 H236" />
    <path class="a-ghost" d="M${pedal} 6 V134" />
    <path class="a-line" d="M152 6 V134" stroke-dasharray="6 6" />
    ${car(24, 152, false)}
    ${car(70, 186, false)}
    ${car(116, 230, true)}`,
    'art-stop',
  );
}

const ARTS: Record<ArtId, () => string> = {
  car: wholeCarArt,
  how: howArt,
  engine: engineArt,
  gearbox: gearboxArt,
  drivetrain: drivetrainArt,
  suspension: suspensionArt,
  tyre: tyreArt,
  brake: brakeArt,
  oil: oilArt,
  cylinder: cylinderArt,
  stop: stopArt,
  'engine-designer': engineDesignerArt,
  'gearbox-designer': gearboxDesignerArt,
  'drivetrain-designer': drivetrainDesignerArt,
  'suspension-designer': suspensionDesignerArt,
  'car-designer': carDesignerArt,
};

export function artHtml(id: ArtId): string {
  return ARTS[id]();
}
