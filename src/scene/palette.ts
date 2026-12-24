// Every colour that carries a meaning on the site (the plan of the whole car, visual language → colours): the
// fluids and gases of the systems layers, the gases of the strokes, the power path, damage, highlights, marks, lasers
// and the force arrows. Sections take them from here, so the same thing has the same colour everywhere: the oil in the
// sump, in the oil layer and in a damper in the X-ray is one colour.
//
// The colours of the parts themselves (steel, cast aluminium, rubber, glass) are materials and stay in materials.ts.
// Plain strings without Three.js, so a legend in the interface takes them without the 3D code.
//
// The rule that keeps them apart: dashes that run in a pipe are a fluid or a gas; a part that glows shows mechanical
// power or the heat of friction. So the warm glow of a gearbox's power path never reads as hot charge air.

/** Fluids and gases of the systems layers: the colour of the running dashes, and where each turns when hot. */
export const FLUID = {
  oil: '#e8a93a',
  oilHot: '#ffd27a',
  /** The dark glow oil gives off in the sump, the sight glass and the puddles of the oil page. */
  oilGlow: '#5a3405',
  /** The oil layer's own flat surface in the sump. */
  oilSurface: '#c98a1c',
  oilSurfaceGlow: '#6a3c05',
  /** Coolant goes cold → working → overheated. */
  coolantCold: '#3fa9f5',
  coolant: '#2fd3a0',
  coolantHot: '#ff5a3c',
  fuel: '#e0559b',
  fuelHot: '#ffd0e8',
  /** The same blue as the intake stroke's gas (GAS_COLORS.intake). */
  air: '#62c6ec',
  /** Compressed and heated by a compressor. */
  airHot: '#f0a060',
  /** Charge air the intercooler has cooled again. */
  airCooled: '#bfe6ff',
} as const;

/** Sparks and glows of the systems layers' fuel and ignition. */
export const SPARK = {
  /** A spark at a plug: the default flash of a layer. */
  plug: '#cfe6ff',
  /** A coil-on-plug's own spark. */
  coil: '#9fd0ff',
  /** A diesel's glow plug. */
  glowPlug: '#ff7a2a',
} as const;

/** Gas colours by stroke, shared by piston and rotary engines. */
export const GAS_COLORS = {
  intake: '#62c6ec',
  compression: '#bfe4ff',
  flash: '#fff0c8',
  fire: '#ff7a1a',
  smoke: '#8a6a55',
  exhaust: '#6a635c',
  /** The light a combustion throws on the chamber walls. */
  flame: '#ff8a3a',
} as const;
/** The intake and the exhaust valves on a dial or a chart: the colours of their strokes in the firing diagram. */
export const VALVE_SIDES = { intake: '#62c6ec', exhaust: '#a96ca2' } as const;

/**
 * The gas inside a cylinder by its temperature, kelvin: blue while it is cold, as the intake stroke's, violet once
 * compression has warmed it, red as the exhaust, orange to pale yellow as it burns. The violet keeps the charge ahead
 * of a flame apart from the flame. The cylinder page's 3D and its legend.
 */
export const GAS_HEAT: ReadonlyArray<readonly [kelvin: number, color: string]> = [
  [300, '#3d8fd6'],
  [600, '#5a78dc'],
  [900, '#8b5fd0'],
  [1200, '#c2455c'],
  [1600, '#ea5a1a'],
  [2100, '#ff962c'],
  [2600, '#ffd070'],
];

/** The rest of the charge lighting by itself: whiter and colder than the flame, so that the two are told apart. */
export const KNOCK_FLASH = '#f3f6ff';

/** Heat on its way out of the gas into the walls round it (the cylinder page), from its first glow to its strongest. */
export const WALL_HEAT = { faint: '#ff5a1e', strong: '#ffc46a' } as const;

/** The soot in a diesel's flame: the yellow light that hides all else in it (the cylinder page). */
export const SOOT_GLOW = '#ffb648';

/** The force of the gas on the piston (the cylinder page). */
export const GAS_FORCE = '#ffffff';

/** A part that failed (markDamaged), and a part past its limit (a bump stop squeezed hard, a joint over its angle). */
export const DAMAGE = '#ff2a10';

/** The push of the burning gas on a piston, an arrow over the engine: the flame's own yellow-white, so it reads as the gas's. */
export const GAS_PUSH = '#ffe08a';
/** The rim of an arrow that stands on metal as light as itself. */
export const ARROW_RIM = '#3a1604';

/**
 * The five lanes of the comparison of tyres, in their order: the lane, its curve on the chart and its row in the tables.
 * Told apart by every kind of colour vision on the site's dark ground; a lane keeps its colour whatever stands in it.
 */
export const TYRE_LANE = ['#b89736', '#25966a', '#0f92f7', '#d54d1d', '#af76bc'] as const;

/** The gearbox's power path: warm orange, as bright as the share of the input power a mesh carries. */
export const POWER = '#ea6a15';

/**
 * The way of the torque walked step by step (the pair of layouts, stage W6): the step lit now, the steps behind it, and
 * the ones past a clutch or a dog that is not always closed: cold, for nothing may come through there.
 */
export const TORQUE_WAY = { now: '#ffe9a8', always: POWER, sometimes: '#4aa3df' } as const;

/** An axle's share of a car's weight on the ground under it, on the bar of the whole weight (the pair of layouts). */
export const PAIR_LOAD = { axle: '#4fd1b0', whole: '#33454d' } as const;
/** The box an engine takes and its reach ahead of the front axle, on the same scene. */
export const PAIR_ENGINE = '#a9cbff';

/**
 * Electric power in a motor, as bright as its share of the motor's most: blue while the motor draws it, green while it
 * gives it back (regeneration). Not the power path's orange, which is torque on its way through shafts and gears.
 */
export const MOTOR_POWER = { drive: '#3fa2ff', regen: '#35d96a' } as const;

/** 'Who is first' on an electric car (stage V8d): the runs with the motors' own lag, with that of friction plates and of an electromagnetic coupling. */
export const ACTUATOR_CHART = { motor: '#62c6ec', plates: '#f2c14e', coupling: '#ff8a5c' } as const;

/**
 * The two halves of a dual-clutch box (gearbox plan, demonstration 11): the odd speeds with their clutch and shaft
 * blue, the even ones amber, in the 3D, on the dash and on the charts alike.
 */
export const DCT_SIDE = { odd: '#3f8fe0', even: '#e0a030' } as const;

/** Hover highlight of a whole system in the car overview, as each section tints its own materials. */
export const HIGHLIGHT = {
  /** The engine in the car overview. */
  engine: '#ff7f50',
  gearbox: '#3d7fd9',
  /** A corner, an axle and the body shell the chassis stands in. */
  suspension: '#ffb35c',
  /** The car's own bodies: exhaust, radiator, intercooler, fuel tank. */
  ancillary: '#4fd1b0',
} as const;

/** Marks that read an angle or a position: the phaser's marks and the cam switch's pin. */
export const MARK = {
  vvt: '#ffd23f',
  vvtGlow: '#5a4300',
} as const;

/** The oil page's pickup ring when it draws air. */
export const STARVED = '#ff3b2f';

/**
 * The engine's inertia forces (balance-arrows.ts), shared with their legend. Never shown together with the
 * suspension's forces, so the two sets keep their own colours; white is a sum in both.
 */
export const BALANCE_FORCE = {
  order1: '#ffbf3c',
  order2: '#b48cff',
  rotating: '#6fa8ff',
  counterweight: '#63e28c',
  shaft: '#4fd2e0',
  net: '#ffffff',
  couple: '#ff5c93',
  /** The connecting rods drawn with the arrows. */
  rod: '#5d7c84',
} as const;

/**
 * The suspension's forces on the wheel (suspensions plan, 3D overlays; whole-car plan, force arrows: white is a sum,
 * grey a weight, yellow the tyre).
 */
export const SUSPENSION_FORCE = {
  spring: '#3ccf6e',
  damper: '#3d8bff',
  /** The bump stop is an elastic element like the spring: a paler green. */
  stop: '#a8f0c6',
  links: '#ff9b3d',
  tyre: '#ffd23d',
  weight: '#a3abb0',
} as const;

/**
 * The roll scene's load bars (suspensions plan, the roll scene, step 2): the static load and the three parts of its
 * change, through the links at once (the links' orange), through the springs and the bar once the body rolls (the
 * spring's green), and the unsprung masses' own.
 */
export const LOAD_SHARE = {
  static: SUSPENSION_FORCE.weight,
  geometric: SUSPENSION_FORCE.links,
  elastic: SUSPENSION_FORCE.spring,
  unsprung: '#c98bff',
} as const;

/** The stripe along an anti-roll bar that shows its twist (suspensions plan, the roll scene, step 1). */
export const BAR_STRIPE = '#f2c14e';

/** The roll scene's construction: the lines from the patches through the instant centres, and the roll centre, as the
 *  travel scene's front view colours them (suspensions.css, .susp-fv-ic and .susp-fv-rc). */
export const ROLL_CENTRE = { instant: '#b5e48c', roll: '#ffd25a', jack: '#ffffff' } as const;

/**
 * The beginner's route on the road (src/ui/how/road.ts): the push of the wheel on the road beside the road's push on
 * the car, which is the tyre's yellow, and the light the wheel and the body draw behind them.
 */
export const ROAD_PUSH = '#62c6ec';
export const LIGHT_TRACE = { wheel: SUSPENSION_FORCE.tyre, body: '#8fe8ff' } as const;

/** The overlays' own white: arrows whose instances carry their colour, a sum. */
export const OVERLAY_WHITE = '#ffffff';

/** The suspension's measuring lines: the camber laser, its plumb line and the schematic's axes. */
export const MEASURE = {
  laser: '#ff3b30',
  plumb: '#d8e2e6',
  /** A bush's axis, dashed. */
  bushAxis: '#ffd27a',
  /** The steering axis, dashed down to the road. */
  steerAxis: '#ff9b3d',
  /** The wheel's circle in the schematic. */
  wheel: '#9fb6bf',
} as const;

/** A steered solid axle's arcs in the steering scene's mechanism view (suspensions plan, the steering scene, step 8):
 *  the drag link's knuckle end about the pitman ball, as orange as its line on the bump-steer chart, and the track
 *  bar's axle end about its body mount. */
export const STEER_ARC = { dragLink: '#ffb36b', trackBar: '#d8e2e6' } as const;

/**
 * The drivetrain section's overlays (drivetrains plan, 3D → overlays; whole-car plan, decision 23: an overlay's colours
 * are its own and its legend names them, only white for a sum, grey for a weight and yellow for the tyre are shared).
 */
export const DRIVE_OVERLAY = {
  /** The tyre's forces: along the wheel the tyre's yellow, across it a paler one; their sum is the white dot. */
  along: SUSPENSION_FORCE.tyre,
  across: '#fff3b0',
  sum: '#ffffff',
  /** A friction circle with force to spare, and one the tyre uses up. */
  circle: '#ece6d6',
  circleFull: '#ff3b30',
  /** An axle's load, what it gained over its load at rest, and what it lost. */
  load: SUSPENSION_FORCE.weight,
  loadGained: '#4fd1b0',
  loadLost: '#4b5a60',
  loadRest: '#ece6d6',
  yaw: BALANCE_FORCE.couple,
  /** The tyre by its slip: below the peak, near it, past it, and held still by its brake. */
  slipBelow: '#2fbf5b',
  slipNear: '#ffb020',
  slipPast: '#ff3320',
  slipLocked: '#3d8bff',
  /** The energy a twisted shaft stores: violet, so it does not read as the power path's orange or as heat. */
  windUp: '#a46bff',
  /** Friction heat of a clutch or a brake, from its first glow to white hot. */
  heat: '#ff4a12',
  heatHot: '#ffd9a0',
} as const;

/** The charts of 'Who is first' (stage V7c): each axle, the car, and what the coupling's plates hold. */
export const COUPLING_CHART = { front: '#62c6ec', rear: '#ffb36b', car: '#ece6d6', plates: '#8fe07a' } as const;

/**
 * The torque-steer scene (drivetrains plan, stage V8a), on its charts and on the rack alike: the left and the right
 * wheel, the two parts of the rack force (the bend of the outer joints, and the drive force beside the kingpin axis, the
 * tyre's yellow), their sum in white, and the rack with the kingpin axes themselves.
 */
export const RACK_FORCE = {
  left: '#4fa3ff',
  right: '#3ccf6e',
  joint: '#b48cff',
  pull: SUSPENSION_FORCE.tyre,
  sum: '#ffffff',
  linkage: '#d8e2e6',
} as const;

/**
 * The forces on a drum brake's shoes (src/scene/brakes/drum-brake.ts): the drum's pressure along the lining, the push
 * of the cylinder or the cable and of the link between floating shoes, and the drum's drag, by whether it pulls the
 * shoe further on or throws it off.
 */
export const SHOE_FORCE = {
  pressure: '#4fd2c2',
  push: '#a5e06a',
  dragOn: '#ff7a3a',
  dragOff: '#6fa8ff',
  /** A disc's drag on its pads, which neither helps nor hinders them. */
  dragPlain: '#f2efe6',
} as const;

/**
 * The brakes' fluid, and how its pressure shows (brakes plan, 3D): the same yellow-green, dark while nobody presses the
 * pedal and bright at full pressure, in the lines, the cylinders and the callipers alike.
 */
export const BRAKE_FLUID = { fluid: '#c8d35a', still: '#59622a', pressed: '#f4ff6a' } as const;

/**
 * The two circuits of the same fluid, told apart in the lines and the master cylinder (src/scene/brakes/hydraulics.ts):
 * the first in the fluid's own colour, the second in blue. Dark without pressure, bright under it.
 */
export const BRAKE_CIRCUIT = [
  { still: BRAKE_FLUID.still, pressed: BRAKE_FLUID.pressed },
  { still: '#234c6b', pressed: '#38a4ff' },
] as const;

/** What is in the lines where the fluid is not: air or its own vapour, and the bare pipe past a break. */
export const BRAKE_GAS = { gas: '#f3f8fa', drained: '#8b9195' } as const;

/** A solenoid of the brakes' valves with its current off and on, and the air the vacuum servo lets in. */
export const BRAKE_VALVE = { off: '#5d5148', on: '#ffb02e' } as const;
export const SERVO_AIR = '#9fd8ff';
/** The driver's foot on the brake pedal, to a scale of its own (src/scene/brakes/press-model.ts). */
export const FOOT_FORCE = '#ff9d5c';

/**
 * A disc by the heat of its surface as the eye sees it: iron only greys up to about 450 °C, glows dark red from about
 * 500 and orange past 700 (docs/research/brakes.md, 4). The light it gives off, by temperature in °C.
 */
export const DISC_GLOW = [
  { celsius: 450, color: '#000000' },
  { celsius: 500, color: '#4a0600' },
  { celsius: 600, color: '#a81400' },
  { celsius: 700, color: '#ec4306' },
  { celsius: 800, color: '#ff7f1f' },
  { celsius: 950, color: '#ffc765' },
] as const;

/**
 * What the screen shows of that: an iron disc's face in the stage's light, with its glow on top, read off the picture
 * (dev/models.html?m=brake-disc). A legend takes these, since the light above passes the tone mapping first.
 */
export const DISC_SEEN = [
  { celsius: 20, color: '#748286' },
  { celsius: 450, color: '#4c585c' },
  { celsius: 500, color: '#5c3e40' },
  { celsius: 600, color: '#b9181f' },
  { celsius: 700, color: '#f15d2e' },
  { celsius: 800, color: '#f5a94d' },
  { celsius: 950, color: '#f1e0ac' },
] as const;

/**
 * The same heat in false colours, so that 150 °C shows as well. Not a glow, and its legend says so: it starts blue and
 * passes green, which nothing hot ever is.
 */
export const HEAT_SCALE = [
  { celsius: 20, color: '#27346f' },
  { celsius: 100, color: '#2f6fd0' },
  { celsius: 200, color: '#27b3b0' },
  { celsius: 300, color: '#5fc957' },
  { celsius: 450, color: '#f2d33b' },
  { celsius: 600, color: '#f1852a' },
  { celsius: 750, color: '#d92b27' },
  { celsius: 950, color: '#ffe3ef' },
] as const;

/**
 * Where a brake's heat goes, an arrow each (src/scene/brakes/heat-flows.ts) and a line of the scene's own table: the air
 * through the vanes, the air along the faces, the disc's own light, the hub, the pads and the fluid behind them.
 */
export const HEAT_WAY = { vanes: '#62c6ec', air: '#bfe6ff', light: '#ff7d9c', hub: '#b39cff', pads: '#e0a96a', fluid: BRAKE_FLUID.fluid } as const;

/** The curves of the scene 'Heat' over time: the disc through and on its face, the pedal and the braking, and a remembered set beside them. */
export const HEAT_CURVE = { bulk: '#ff7a1a', surface: '#ffd2a1', pedal: '#ff7d9c', decel: '#62c6ec', remembered: '#b8c4cf' } as const;

/** The discs of the two axles beside each other in one chart: the front ones take the most of the heat. */
export const DISC_AXLE = { front: HEAT_CURVE.bulk, rear: '#62c6ec' } as const;

/**
 * Temperature paint, as track mechanics put it on a disc (AP Racing, docs/research/brakes.md, 4): each dab turns once
 * at its temperature and never back.
 */
export const HEAT_PAINT = [
  { celsius: 430, fresh: '#2f9e4a', turned: '#f1f0ea' },
  { celsius: 560, fresh: '#f07a1c', turned: '#f4d435' },
  { celsius: 610, fresh: '#c9202b', turned: '#f1f0ea' },
] as const;

/** What lies on the road of the brakes' scenes over the asphalt, by the surface chosen: the wet's dark sheen, snow, ice, loose stones. */
export const ROAD_FILM = { wet: '#274a5c', snow: '#eef3f6', ice: '#a9dcf0', gravel: '#9a8f7e' } as const;

/** The ways of two cars over a split road (src/scene/brakes/split-model.ts) and on its plan: this stop's, and the one it is laid beside. */
export const SPLIT_TRACE = { now: '#ff7a1a', other: '#f4e9c8' } as const;

/**
 * The scene 'ESP and traction' (src/scene/brakes/esp-model.ts), on its charts too: the turn the steering asks for beside
 * the car's own, the wheel the unit brakes, the cones of the moose test, and the bend the car was on.
 */
export const ESP_COLOUR = { asked: '#7fd3ff', turns: SPLIT_TRACE.now, wheel: '#ff4fa3', cone: '#ff8c2a', guide: '#ece6d6' } as const;

/**
 * Standing water under a tyre (src/scene/tyres/water-model.ts), in its chart and over it: the film on the road, the wedge
 * that carries the tread, the foam and the drops; `dry` is the part of the patch that still stands on the road, the green
 * of the tread that sticks.
 */
export const ROAD_WATER = { film: '#3d8fc4', wedge: '#4fc3ff', foam: '#e6f6ff', dry: '#43c46b' } as const;

/** The mark a locked wheel leaves on the road. */
export const SKID_MARK = '#101315';

/** The lamps at the tail of a car that brakes, on the flat pictures of a stop. */
export const STOP_LAMP = '#ff3320';

/** The most the tyre could give under the wheel now, behind the force it does give (src/scene/brakes/abs-corner.ts). */
export const GRIP_LIMIT = '#ece6d6';

/**
 * A tread by its temperature against its type's window (src/scene/tyres/heat-colour.ts): each lighter than the one
 * before, so that the three are told apart in greys and by an eye that mixes red and green.
 */
export const TYRE_HEAT = { cold: '#2448b8', working: '#178a4e', overheated: '#ff8248' } as const;

/** The scene «Rubber»: where a tread block rests on the road, and the water between it and ice. */
export const RUBBER_SCENE = { touch: '#ffd23d', water: '#3f9fe0' } as const;

/** The ghosts of the laps against the clock, on the road, in the strip of laps and in the words: the seats in order. */
export const TYRE_GHOST: readonly string[] = ['#f2c14e', '#62c6ec', '#c98bff'];

/**
 * Who slows the car in the brakes' scene 'Regeneration', in its column, its chart, its arrows and its balls of energy: the
 * motors in the green of a motor that gives back, the pads in the red of friction's heat.
 */
export const BRAKING_SHARE = { motor: MOTOR_POWER.regen, friction: DRIVE_OVERLAY.heat } as const;

/** The battery in the floor: how full it is, and the frost over a cold one. */
export const TRACTION_BATTERY = { charge: '#4f9d8c', case: '#b9cbd3', cold: '#8fd6ff' } as const;
