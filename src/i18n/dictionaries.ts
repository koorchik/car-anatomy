// Every English dictionary but LOADER_EN, which t.ts carries itself: its name and its module. The loader of a lazy chunk
// registers the dictionaries the chunk's code needs before the chunk itself loads (withDictionaries), and only in
// English: t() at the chunk's module level then finds its text, and a Ukrainian visitor downloads none of it.
// tests/i18n.test.ts reads this list and checks, for every file the site loads, that the dictionaries registered
// before it can run hold all of its text.

import { registerDictionary, registerRecordText, type Dictionary, type RecordTexts } from './english.ts';
import { locale } from './locale.ts';

export interface DictionaryModule {
  /** The source file, for the tests and the bundle report. */
  module: string;
  load(): Promise<Dictionary>;
}

export const DICTIONARIES = {
  /** The shell and what every page shares. withDictionaries() registers it before every chunk, whatever the call names. */
  ui: { module: 'src/i18n/en/ui.ts', load: () => import('./en/ui.ts').then((m) => m.UI_EN) },
  /** The home page: its lead, cards, cars and demonstrations (src/home/). */
  home: { module: 'src/i18n/en/home.ts', load: () => import('./en/home.ts').then((m) => m.HOME_EN) },
  /** What every section with a car on the road shares: the gear selector, the types of tyres, the body shell's cards. */
  driving: { module: 'src/i18n/en/driving.ts', load: () => import('./en/driving.ts').then((m) => m.DRIVING_EN) },
  /** The types of tires alone, for the tires' own pages. */
  'tyre-names': { module: 'src/i18n/en/tyre-names.ts', load: () => import('./en/tyre-names.ts').then((m) => m.TYRE_NAMES_EN) },
  /** The engine pages: catalogue, article, dash, systems card, and what the lazy features show before they load. */
  engines: { module: 'src/i18n/en/engine-ui.ts', load: () => import('./en/engine-ui.ts').then((m) => m.ENGINE_UI_EN) },
  /** What the rest of the site says of an engine: the cards of its model's parts and its names. The engine pages name it too. */
  'engine-common': { module: 'src/i18n/en/engine-common.ts', load: () => import('./en/engine-common.ts').then((m) => m.ENGINE_COMMON_EN) },
  /** The card of the inertia forces, which loads when they are first asked for. */
  'engine-forces': { module: 'src/i18n/en/engine-forces.ts', load: () => import('./en/engine-forces.ts').then((m) => m.ENGINE_FORCES_EN) },
  /** The labels of variable valves, which only an engine with them loads. */
  'valve-readout': { module: 'src/i18n/en/valve-readout.ts', load: () => import('./en/valve-readout.ts').then((m) => m.VALVE_READOUT_EN) },
  designer: { module: 'src/i18n/en/designer.ts', load: () => import('./en/designer.ts').then((m) => m.DESIGNER_EN) },
  presets: { module: 'src/i18n/en/presets.ts', load: () => import('./en/presets.ts').then((m) => m.PRESETS_EN) },
  dyno: { module: 'src/i18n/en/dyno.ts', load: () => import('./en/dyno.ts').then((m) => m.DYNO_EN) },
  systems: { module: 'src/i18n/en/systems.ts', load: () => import('./en/systems.ts').then((m) => m.SYSTEMS_EN) },
  lubrication: { module: 'src/i18n/en/lubrication.ts', load: () => import('./en/lubrication.ts').then((m) => m.LUBRICATION_EN) },
  /** What the rest of the site says of the oil on track. Its page names it too. */
  'lubrication-common': { module: 'src/i18n/en/lubrication-common.ts', load: () => import('./en/lubrication-common.ts').then((m) => m.LUBRICATION_COMMON_EN) },
  /** Inside the cylinder: the page, its charts and article, and the cards of its gas and flame. */
  cylinder: { module: 'src/i18n/en/cylinder.ts', load: () => import('./en/cylinder.ts').then((m) => m.CYLINDER_EN) },
  'gearbox-parts': { module: 'src/i18n/en/gearbox-parts.ts', load: () => import('./en/gearbox-parts.ts').then((m) => m.GEARBOX_PARTS_EN) },
  suspension: { module: 'src/i18n/en/suspension.ts', load: () => import('./en/suspension.ts').then((m) => m.SUSPENSION_EN) },
  /** What the rest of the site says of a suspension: the cards of its parts and its names. The suspension pages name it too. */
  'suspension-common': { module: 'src/i18n/en/suspension-common.ts', load: () => import('./en/suspension-common.ts').then((m) => m.SUSPENSION_COMMON_EN) },
  'suspension-macpherson': { module: 'src/i18n/en/suspension-macpherson.ts', load: () => import('./en/suspension-macpherson.ts').then((m) => m.SUSPENSION_MACPHERSON_EN) },
  'suspension-double-wishbone': { module: 'src/i18n/en/suspension-double-wishbone.ts', load: () => import('./en/suspension-double-wishbone.ts').then((m) => m.SUSPENSION_DOUBLE_WISHBONE_EN) },
  'suspension-multilink': { module: 'src/i18n/en/suspension-multilink.ts', load: () => import('./en/suspension-multilink.ts').then((m) => m.SUSPENSION_MULTILINK_EN) },
  'suspension-trailing-arm': { module: 'src/i18n/en/suspension-trailing-arm.ts', load: () => import('./en/suspension-trailing-arm.ts').then((m) => m.SUSPENSION_TRAILING_ARM_EN) },
  'suspension-semi-trailing': { module: 'src/i18n/en/suspension-semi-trailing.ts', load: () => import('./en/suspension-semi-trailing.ts').then((m) => m.SUSPENSION_SEMI_TRAILING_EN) },
  'suspension-swing-axle': { module: 'src/i18n/en/suspension-swing-axle.ts', load: () => import('./en/suspension-swing-axle.ts').then((m) => m.SUSPENSION_SWING_AXLE_EN) },
  'suspension-twist-beam': { module: 'src/i18n/en/suspension-twist-beam.ts', load: () => import('./en/suspension-twist-beam.ts').then((m) => m.SUSPENSION_TWIST_BEAM_EN) },
  'suspension-live-axle': { module: 'src/i18n/en/suspension-live-axle.ts', load: () => import('./en/suspension-live-axle.ts').then((m) => m.SUSPENSION_LIVE_AXLE_EN) },
  'suspension-de-dion': { module: 'src/i18n/en/suspension-de-dion.ts', load: () => import('./en/suspension-de-dion.ts').then((m) => m.SUSPENSION_DE_DION_EN) },
  'suspension-pushrod': { module: 'src/i18n/en/suspension-pushrod.ts', load: () => import('./en/suspension-pushrod.ts').then((m) => m.SUSPENSION_PUSHROD_EN) },
  /** The gearbox pages: the table, its dash, the settings panel, the article's frame and the demonstrations. */
  gearboxes: { module: 'src/i18n/en/gearbox-ui.ts', load: () => import('./en/gearbox-ui.ts').then((m) => m.GEARBOX_UI_EN) },
  /** The planetary automatic's page: its dash, lever diagram, matrix, demonstration and part cards. */
  'gearbox-automatic': { module: 'src/i18n/en/gearbox-automatic-ui.ts', load: () => import('./en/gearbox-automatic-ui.ts').then((m) => m.GEARBOX_AUTOMATIC_UI_EN) },
  /** The power-split hybrid's page: its dash, nomogram, demonstration 13, article frame and part cards. */
  'gearbox-power-split': { module: 'src/i18n/en/gearbox-power-split-ui.ts', load: () => import('./en/gearbox-power-split-ui.ts').then((m) => m.GEARBOX_POWER_SPLIT_UI_EN) },
  /** The synchronizer's lab on the manual page (demonstration 4). */
  'gearbox-synchro': { module: 'src/i18n/en/gearbox-synchro.ts', load: () => import('./en/gearbox-synchro.ts').then((m) => m.GEARBOX_SYNCHRO_EN) },
  /** The tooth lab on the manual page (demonstration 7) and the article's tooth figures. */
  'gearbox-teeth': { module: 'src/i18n/en/gearbox-teeth.ts', load: () => import('./en/gearbox-teeth.ts').then((m) => m.GEARBOX_TEETH_EN) },
  /** The CVT's page: its dash, the run's chart and figures, demonstration 12 and the part cards of its model. */
  'gearbox-cvt': { module: 'src/i18n/en/gearbox-cvt-ui.ts', load: () => import('./en/gearbox-cvt-ui.ts').then((m) => m.GEARBOX_CVT_UI_EN) },
  /** The sequential page: its dash with the lever, the ride's chart and figures, demonstration 15 and the part cards. */
  'gearbox-sequential': { module: 'src/i18n/en/gearbox-sequential-ui.ts', load: () => import('./en/gearbox-sequential-ui.ts').then((m) => m.GEARBOX_SEQUENTIAL_UI_EN) },
  /** The differential page: its dash, figures, demonstrations 6 and 17, article and the axle's and bench's part cards. */
  'gearbox-differential': { module: 'src/i18n/en/gearbox-differential-ui.ts', load: () => import('./en/gearbox-differential-ui.ts').then((m) => m.GEARBOX_DIFFERENTIAL_UI_EN) },
  /** The shift-quality lab's card (demonstration 10) with the cases of every box it runs: the automatic's and the dual-clutch box's. */
  'gearbox-shift-lab': { module: 'src/i18n/en/gearbox-shift-lab.ts', load: () => import('./en/gearbox-shift-lab.ts').then((m) => m.GEARBOX_SHIFT_LAB_EN) },
  /** The dual-clutch page: its dash, scenes and chart, demonstration 11, the shift lab's cases and its part cards. */
  'gearbox-dct': { module: 'src/i18n/en/gearbox-dct-ui.ts', load: () => import('./en/gearbox-dct-ui.ts').then((m) => m.GEARBOX_DCT_UI_EN) },
  /** The part cards of the four-wheel-drive models, which the model viewer shows; the pages are the drivetrains'. */
  'gearbox-awd': { module: 'src/i18n/en/gearbox-awd-parts.ts', load: () => import('./en/gearbox-awd-parts.ts').then((m) => m.GEARBOX_AWD_PARTS_EN) },
  'gearbox-designer': { module: 'src/i18n/en/gearbox-designer.ts', load: () => import('./en/gearbox-designer.ts').then((m) => m.GEARBOX_DESIGNER_EN) },
  /** «How a car works»: the ten steps' words, the page and «About the route» (src/ui/how/). */
  how: { module: 'src/i18n/en/how.ts', load: () => import('./en/how.ts').then((m) => m.HOW_EN) },
  /** The drivetrains section: the comparison of drives, its race, panel, chart, article and table. */
  drivetrains: { module: 'src/i18n/en/drivetrains.ts', load: () => import('./en/drivetrains.ts').then((m) => m.DRIVETRAINS_EN) },
  /** The layouts' names alone, for the sections that only name them. */
  'drive-names': { module: 'src/i18n/en/drive-names.ts', load: () => import('./en/drive-names.ts').then((m) => m.DRIVE_NAMES_EN) },
  /** The layouts' own pages (src/ui/drivetrains/layout/): their scenes, panels and the frame of the article. */
  'drivetrains-pages': { module: 'src/i18n/en/drivetrains-pages.ts', load: () => import('./en/drivetrains-pages.ts').then((m) => m.DRIVETRAINS_PAGES_EN) },
  /** The drivetrain designer's page (src/ui/drivetrains/designer/): its parameters, figures, findings and runs. */
  'drivetrains-designer': { module: 'src/i18n/en/drivetrains-designer.ts', load: () => import('./en/drivetrains-designer.ts').then((m) => m.DRIVETRAINS_DESIGNER_EN) },
  /** Two cars side by side (src/ui/drivetrains/pair/) and the ready pairs. */
  'drivetrains-pair': { module: 'src/i18n/en/drivetrains-pair.ts', load: () => import('./en/drivetrains-pair.ts').then((m) => m.DRIVETRAINS_PAIR_EN) },
  /** A page's own article, one dictionary a page (src/data/drive-layouts/<page>.ts). */
  'drivetrains-fwd': { module: 'src/i18n/en/drivetrains-fwd.ts', load: () => import('./en/drivetrains-fwd.ts').then((m) => m.DRIVETRAINS_FWD_EN) },
  'drivetrains-fr': { module: 'src/i18n/en/drivetrains-fr.ts', load: () => import('./en/drivetrains-fr.ts').then((m) => m.DRIVETRAINS_FR_EN) },
  'drivetrains-mr': { module: 'src/i18n/en/drivetrains-mr.ts', load: () => import('./en/drivetrains-mr.ts').then((m) => m.DRIVETRAINS_MR_EN) },
  'drivetrains-rr': { module: 'src/i18n/en/drivetrains-rr.ts', load: () => import('./en/drivetrains-rr.ts').then((m) => m.DRIVETRAINS_RR_EN) },
  'drivetrains-part-time': { module: 'src/i18n/en/drivetrains-part-time.ts', load: () => import('./en/drivetrains-part-time.ts').then((m) => m.DRIVETRAINS_PART_TIME_EN) },
  'drivetrains-full-time': { module: 'src/i18n/en/drivetrains-full-time.ts', load: () => import('./en/drivetrains-full-time.ts').then((m) => m.DRIVETRAINS_FULL_TIME_EN) },
  'drivetrains-centre-lsd': { module: 'src/i18n/en/drivetrains-centre-lsd.ts', load: () => import('./en/drivetrains-centre-lsd.ts').then((m) => m.DRIVETRAINS_CENTRE_LSD_EN) },
  'drivetrains-hang-on': { module: 'src/i18n/en/drivetrains-hang-on.ts', load: () => import('./en/drivetrains-hang-on.ts').then((m) => m.DRIVETRAINS_HANG_ON_EN) },
  'drivetrains-hang-on-rear': { module: 'src/i18n/en/drivetrains-hang-on-rear.ts', load: () => import('./en/drivetrains-hang-on-rear.ts').then((m) => m.DRIVETRAINS_HANG_ON_REAR_EN) },
  'drivetrains-vectoring': { module: 'src/i18n/en/drivetrains-vectoring.ts', load: () => import('./en/drivetrains-vectoring.ts').then((m) => m.DRIVETRAINS_VECTORING_EN) },
  'drivetrains-electric': { module: 'src/i18n/en/drivetrains-electric.ts', load: () => import('./en/drivetrains-electric.ts').then((m) => m.DRIVETRAINS_ELECTRIC_EN) },
  /** The tyres section: the five tyres side by side, their panel, chart and table. */
  tyres: { module: 'src/i18n/en/tyres.ts', load: () => import('./en/tyres.ts').then((m) => m.TYRES_EN) },
  /** A type of tyre close by: its page, the scene of the patch and the short articles (src/ui/tyres/type-page.ts). */
  'tyres-patch': { module: 'src/i18n/en/tyres-patch.ts', load: () => import('./en/tyres-patch.ts').then((m) => m.TYRES_PATCH_EN) },
  /** The comparison's chart of the water (src/ui/tyres/water-panel.ts). */
  'tyres-water-chart': { module: 'src/i18n/en/tyres-water-chart.ts', load: () => import('./en/tyres-water-chart.ts').then((m) => m.TYRES_WATER_CHART_EN) },
  /** The scene «Rubber» of a type's page and its parts (src/ui/tyres/rubber-scene.ts). */
  'tyres-rubber': { module: 'src/i18n/en/tyres-rubber.ts', load: () => import('./en/tyres-rubber.ts').then((m) => m.TYRES_RUBBER_EN) },
  /** Its scene of the water (src/ui/tyres/water-scene.ts, src/scene/tyres/water-parts.ts). */
  'tyres-water': { module: 'src/i18n/en/tyres-water.ts', load: () => import('./en/tyres-water.ts').then((m) => m.TYRES_WATER_EN) },
  /** The articles of the types' pages and «What is written on a tyre» (type-article.ts, marks-article.ts), which come after the page. */
  'tyres-types': { module: 'src/i18n/en/tyres-types.ts', load: () => import('./en/tyres-types.ts').then((m) => m.TYRES_TYPES_EN) },
  /** What the steps of the tyres' demonstrations say (src/ui/tyres/demo-steps-*.ts); it comes with the first one opened. */
  'tyres-demos': { module: 'src/i18n/en/tyres-demos.ts', load: () => import('./en/tyres-demos.ts').then((m) => m.TYRES_DEMOS_EN) },
  /** The comparison's article (src/ui/tyres/article.ts), which comes after the page. */
  'tyres-article': { module: 'src/i18n/en/tyres-article.ts', load: () => import('./en/tyres-article.ts').then((m) => m.TYRES_ARTICLE_EN) },
  /** The brakes section: its types of brake, the scenes that work in the frame, their panels, charts and article. */
  brakes: { module: 'src/i18n/en/brakes.ts', load: () => import('./en/brakes.ts').then((m) => m.BRAKES_EN) },
  /** The page of the stopping distance (src/ui/brakes/stop/). */
  'brakes-stop': { module: 'src/i18n/en/brakes-stop.ts', load: () => import('./en/brakes-stop.ts').then((m) => m.BRAKES_STOP_EN) },
  /** The brake designer's page (src/ui/brakes/designer/): its parameters, figures, findings, scenes and runs. */
  'brakes-designer': { module: 'src/i18n/en/brakes-designer.ts', load: () => import('./en/brakes-designer.ts').then((m) => m.BRAKES_DESIGNER_EN) },
  'brakes-fixed': { module: 'src/i18n/en/brakes-fixed.ts', load: () => import('./en/brakes-fixed.ts').then((m) => m.BRAKES_FIXED_EN) },
  'brakes-floating': { module: 'src/i18n/en/brakes-floating.ts', load: () => import('./en/brakes-floating.ts').then((m) => m.BRAKES_FLOATING_EN) },
  'brakes-drum': { module: 'src/i18n/en/brakes-drum.ts', load: () => import('./en/brakes-drum.ts').then((m) => m.BRAKES_DRUM_EN) },
  /** The scene 'Heat' of the brakes' pages (src/ui/brakes/heat-*.ts). */
  'brakes-heat': { module: 'src/i18n/en/brakes-heat.ts', load: () => import('./en/brakes-heat.ts').then((m) => m.BRAKES_HEAT_EN) },
  'brakes-blended': { module: 'src/i18n/en/brakes-blended.ts', load: () => import('./en/brakes-blended.ts').then((m) => m.BRAKES_BLENDED_EN) },
  /** The scene 'Pedal' of the brakes' pages (src/ui/brakes/press-scene.ts). */
  'brakes-press': { module: 'src/i18n/en/brakes-press.ts', load: () => import('./en/brakes-press.ts').then((m) => m.BRAKES_PRESS_EN) },
  /** The scene 'ABS' of the brakes' pages (src/ui/brakes/abs-scene.ts) and the stop without the electronics of 'Between the axles'. */
  'brakes-abs': { module: 'src/i18n/en/brakes-abs.ts', load: () => import('./en/brakes-abs.ts').then((m) => m.BRAKES_ABS_EN) },
  /** The steps of the demonstrations (src/ui/brakes/demo-steps.ts). */
  'brakes-demos': { module: 'src/i18n/en/brakes-demos.ts', load: () => import('./en/brakes-demos.ts').then((m) => m.BRAKES_DEMOS_EN) },
  /** The scene 'A split road' of the brakes' pages (src/ui/brakes/split-*.ts). */
  'brakes-split': { module: 'src/i18n/en/brakes-split.ts', load: () => import('./en/brakes-split.ts').then((m) => m.BRAKES_SPLIT_EN) },
  /** The scene 'ESP and traction' of the brakes' pages (src/ui/brakes/esp-*.ts). */
  'brakes-esp': { module: 'src/i18n/en/brakes-esp.ts', load: () => import('./en/brakes-esp.ts').then((m) => m.BRAKES_ESP_EN) },
  /** The brakes' scene 'Regeneration' with its model's part cards, for the chunk of the brakes' pages. */
  'brakes-regen': { module: 'src/i18n/en/brakes-regen.ts', load: () => import('./en/brakes-regen.ts').then((m) => m.BRAKES_REGEN_EN) },
  car: { module: 'src/i18n/en/car.ts', load: () => import('./en/car.ts').then((m) => m.CAR_EN) },
  /** What the rest of the site shares with the car's pages. They name it too. */
  'car-common': { module: 'src/i18n/en/car-common.ts', load: () => import('./en/car-common.ts').then((m) => m.CAR_COMMON_EN) },
  /** The parts of a car's body alone, for the pages that draw no more of it. */
  'car-body': { module: 'src/i18n/en/car-body.ts', load: () => import('./en/car-body.ts').then((m) => m.CAR_BODY_EN) },
  'suspension-designer': { module: 'src/i18n/en/suspension-designer.ts', load: () => import('./en/suspension-designer.ts').then((m) => m.SUSPENSION_DESIGNER_EN) },
  'car-designer': { module: 'src/i18n/en/car-designer.ts', load: () => import('./en/car-designer.ts').then((m) => m.CAR_DESIGNER_EN) },
  /** The scenes of the suspension pages, each with its code (src/ui/suspensions/scene-chunks.ts); the obstacle's words are in `suspension`. */
  'suspension-travel': { module: 'src/i18n/en/suspension-travel.ts', load: () => import('./en/suspension-travel.ts').then((m) => m.SUSPENSION_TRAVEL_EN) },
  'suspension-ride': { module: 'src/i18n/en/suspension-ride.ts', load: () => import('./en/suspension-ride.ts').then((m) => m.SUSPENSION_RIDE_EN) },
  'suspension-stands': { module: 'src/i18n/en/suspension-stands.ts', load: () => import('./en/suspension-stands.ts').then((m) => m.SUSPENSION_STANDS_EN) },
  'suspension-beam': { module: 'src/i18n/en/suspension-beam.ts', load: () => import('./en/suspension-beam.ts').then((m) => m.SUSPENSION_BEAM_EN) },
  'suspension-roll': { module: 'src/i18n/en/suspension-roll.ts', load: () => import('./en/suspension-roll.ts').then((m) => m.SUSPENSION_ROLL_EN) },
  'suspension-pitch': { module: 'src/i18n/en/suspension-pitch.ts', load: () => import('./en/suspension-pitch.ts').then((m) => m.SUSPENSION_PITCH_EN) },
  'suspension-lap': { module: 'src/i18n/en/suspension-lap.ts', load: () => import('./en/suspension-lap.ts').then((m) => m.SUSPENSION_LAP_EN) },
  'suspension-axle': { module: 'src/i18n/en/suspension-axle.ts', load: () => import('./en/suspension-axle.ts').then((m) => m.SUSPENSION_AXLE_EN) },
  'suspension-handling': { module: 'src/i18n/en/suspension-handling.ts', load: () => import('./en/suspension-handling.ts').then((m) => m.SUSPENSION_HANDLING_EN) },
  /** What several of them write, held whole by the dictionaries of those that do. */
  'suspension-cars': { module: 'src/i18n/en/suspension-cars.ts', load: () => import('./en/suspension-cars.ts').then((m) => m.SUSPENSION_CARS_EN) },
  'suspension-frf': { module: 'src/i18n/en/suspension-frf.ts', load: () => import('./en/suspension-frf.ts').then((m) => m.SUSPENSION_FRF_EN) },
  /** The steering scene of the suspension page and the cards of the steering's parts. */
  'suspension-steering': { module: 'src/i18n/en/suspension-steering.ts', load: () => import('./en/suspension-steering.ts').then((m) => m.SUSPENSION_STEERING_EN) },
  /** The legend of the drivetrain section's overlays (src/scene/driveline/overlay-legend.ts), for every chunk that shows them. */
  'driveline-overlays': { module: 'src/i18n/en/driveline-overlays.ts', load: () => import('./en/driveline-overlays.ts').then((m) => m.DRIVELINE_OVERLAYS_EN) },
  /** The drive modes (src/ui/drive-modes/), for every chunk that shows them: the scene of two cars and the drive. */
  'drive-modes': { module: 'src/i18n/en/drive-modes.ts', load: () => import('./en/drive-modes.ts').then((m) => m.DRIVE_MODES_EN) },
  /** The part cards of a driveline in its car (src/scene/driveline/parts.ts), for every chunk that shows DrivelineModel. */
  'driveline-parts': { module: 'src/i18n/en/driveline-parts.ts', load: () => import('./en/driveline-parts.ts').then((m) => m.DRIVELINE_PARTS_EN) },
  /** The self-servo scene of the drum page (src/ui/brakes/servo-*.ts). */
  'brakes-servo': { module: 'src/i18n/en/brakes-servo.ts', load: () => import('./en/brakes-servo.ts').then((m) => m.BRAKES_SERVO_EN) },
  /** The part cards of a drum brake (src/scene/brakes/drum-parts.ts), for every chunk that shows DrumBrakeModel. */
  'brake-drum': { module: 'src/i18n/en/brake-drum.ts', load: () => import('./en/brake-drum.ts').then((m) => m.BRAKE_DRUM_EN) },
  /** The part cards of the disc brake drawn at one corner (src/scene/brakes/corner-parts.ts), for every chunk that shows it. */
  'brakes-corner': { module: 'src/i18n/en/brakes-corner.ts', load: () => import('./en/brakes-corner.ts').then((m) => m.BRAKES_CORNER_EN) },
  /** The part cards of the brake hydraulics (src/scene/brakes/hydraulic-parts.ts), for every chunk that shows HydraulicsModel. */
  'brake-hydraulics': { module: 'src/i18n/en/brake-hydraulics.ts', load: () => import('./en/brake-hydraulics.ts').then((m) => m.BRAKE_HYDRAULICS_EN) },
  /** The lap against the clock of the tyres section: the cards of its 3D (src/scene/tyres/attack-parts.ts). */
  'tyres-attack': { module: 'src/i18n/en/tyres-attack.ts', load: () => import('./en/tyres-attack.ts').then((m) => m.TYRES_ATTACK_EN) },
} satisfies Record<string, DictionaryModule>;

/**
 * The English of the engine and gearbox records (src/data/engines.ts, src/data/gearboxes/), which keep their Ukrainian
 * as plain data: whole articles by a record's id, not t()'s pairs. A chunk that imports the records names their text
 * beside its dictionaries, and the data module swaps it in as it loads (recordText), before anything reads a record.
 */
export const RECORD_TEXTS: { [K in keyof RecordTexts]: { module: string; load(): Promise<RecordTexts[K]> } } = {
  'engine-records': { module: 'src/i18n/en/engine-records.ts', load: () => import('./en/engine-records.ts').then((m) => m.ENGINE_RECORDS_EN) },
  'gearbox-records': { module: 'src/i18n/en/gearbox-records.ts', load: () => import('./en/gearbox-records.ts').then((m) => m.GEARBOX_RECORDS_EN) },
};

export type DictionaryName = keyof typeof DICTIONARIES;
export type RecordTextName = keyof RecordTexts;

const isRecordText = (name: DictionaryName | RecordTextName): name is RecordTextName => name in RECORD_TEXTS;

async function fetchRecordText<K extends RecordTextName>(name: K): Promise<() => void> {
  const text = await RECORD_TEXTS[name].load();
  return () => registerRecordText(name, text);
}

/**
 * Loads a chunk after its dictionaries. Name every dictionary the chunk's code needs, those of the section around it
 * included: the loader may start the chunk alongside its section. UI_EN comes before every chunk and is not named.
 * `load` must be `() => import('…')` written out, so that the test of the dictionaries can follow it.
 */
export async function withDictionaries<T>(names: readonly (DictionaryName | RecordTextName)[], load: () => Promise<T>): Promise<T> {
  if (locale === 'en') {
    const register = await Promise.all(
      (['ui', ...names] as const).map(async (name) => {
        if (isRecordText(name)) return fetchRecordText(name);
        const dict = await DICTIONARIES[name].load();
        return () => registerDictionary(name, dict);
      }),
    );
    for (const add of register) add();
  }
  return load();
}
