// Porsche 718 Cayman GT4 (982): what the suspension knows of it beyond the shared car record (stage C8c).
//
// Porsche's US technical specifications for the 2020 GT4 (primary): a lightweight spring-strut front axle and an
// enhanced lightweight spring-strut rear axle, each with an anti-roll bar and some chassis mounts on ball joints; the
// ride height 30 mm lower than the other 718s; electromechanical steering with a ratio of 17.06:1
// on centre "to 13.15:1" (which we read as at the lock) and a turning circle of 37.5 ft (11.43 m).
// Porsche's 2020 press kit (primary) adds that the upside-down dampers and the longitudinal and transverse control arms
// come from the 911 GT3 and that the rear knuckles are the GT4's own. Its chassis page says so of the rear axle in so
// many words ("Spring struts are also used on the reinforced lightweight rear axle. Here too, both the upside-down shock
// absorbers and the longitudinal and transverse control arms are taken from the GT3"), so the rear struts are inverted.
// Of the front it says only "a lightweight spring-strut suspension, designed for extreme loads"; Porsche's GT4 RS page
// has the GT4's front axle from the 911 GT3 RS (991.2) without naming its dampers. The front may well be inverted too,
// but no source says so: it stays conventional and unverified. The rear struts are unsteered: a toe link holds
// each rear wheel where the front has its tie rod. That 37.5 ft is the diameter the outer front tyre's outer edge
// traces (kerb to kerb) is our reading of the US sheet, as for the 911. The hardpoints are not published: both corners
// are typical geometry (src/suspension/car-chassis.ts).

import type { ChassisCar } from '../../suspension/car-chassis.ts';

/** 37.5 ft in metres. */
const TURNING_CIRCLE_M = 37.5 * 0.3048;

export const PORSCHE_718_CAYMAN_GT4: ChassisCar = {
  car: 'porsche-718-cayman-gt4',
  front: { layout: 'macpherson', knuckle: 'plain' },
  rear: { layout: 'macpherson', knuckle: 'plain', damper: 'inverted' },
  turning: { kind: 'kerb-diameter', m: TURNING_CIRCLE_M },
  steering: { ratioCentre: 17.06, ratioLock: 13.15 },
  antiRollBars: { front: true, rear: true },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
    'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/fahrwerk-und-regelsysteme.html',
  ],
  unverified: ['turning.kind', 'front.damper'],
};
