// The car on its slope, a drawing in the dash of the self-servo scene while the parking brake is on: a block of a car
// on a tilted road, its nose to the left as in the 3D, the rear wheels marked, for they alone hold it. When it gets
// away an arrow points down the road. The outline is of no car in particular [illustration].

import type { SlopeOutcome } from '../../brakes/slope.ts';

const W = 170;
const H = 128;

export const servoSlopeHtml = (): string => `<svg class="brk-slope" id="brk-slope" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <g id="brk-slope-tilt">
        <path class="brk-slope-road" d="M-60 90H${W + 60}"/>
        <g id="brk-slope-car">
          <path class="brk-slope-body" d="M38 76V60L44 56L62 54L72 34H124L130 54V76Z"/>
          <path class="brk-slope-glass" d="M69 54L77 39H97V54ZM102 54V39H119L123 54Z"/>
          <circle class="brk-slope-wheel" cx="57" cy="78" r="11"/><circle class="brk-slope-wheel held" cx="112" cy="78" r="11"/>
        </g>
        <path class="brk-slope-away" id="brk-slope-away" d="M60 104H104M94 97L106 104L94 111"/>
      </g>
    </svg>`;

/** Tilts the road, the nose up when `noseDown` is not, and says whether the car stands. */
export function drawSlope(svg: SVGElement, grade: number, noseDown: boolean, outcome: SlopeOutcome): void {
  const deg = (Math.atan(grade) * 180) / Math.PI;
  // The nose is on the left: up there is a turn clockwise on the screen.
  svg.querySelector('#brk-slope-tilt')!.setAttribute('transform', `rotate(${(noseDown ? -deg : deg).toFixed(1)} ${W / 2} 78)`);
  svg.querySelector('#brk-slope-away')!.setAttribute('transform', noseDown ? `matrix(-1 0 0 1 ${W} 0)` : '');
  svg.dataset.outcome = outcome;
}
