// EMBERLAP tuning: every number and colour the game runs on, in one place.
// The view is a fixed 1280x800 logical canvas; the circuit sits in a 2600x2000 canyon
// the camera crosses, following the player's car.

export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The canyon floor the circuit is carved into. */
export const WORLD = { width: 2600, height: 2000 };

export const RACE = {
  /** Laps in one grand prix. */
  laps: 3,
  /** Cars on the grid: the player plus three rivals. */
  cars: 4,
  /** Checkpoint gates per lap: a lap only counts when every gate was passed in order. */
  checkpoints: 8,
  /** Seconds of 3-2-1 before the lights go out. */
  countdown: 3.4,
};

export const TRACK = {
  /** Half the road's width: the asphalt runs this far either side of the centreline. */
  halfWidth: 58,
  /** Spline subdivisions between neighbouring control points. */
  samplesPerSegment: 26,
  /** A car further than this from the centreline is off the road, on gravel. */
  gravelBeyond: 58,
  /** Progress only accrues within this corridor of the centreline, so cutting the infield gains nothing. */
  corridor: 150,
};

export const CAR = {
  /** Collision and drawing radius. */
  radius: 19,
  /** Top speed on asphalt, world units per second (shown to the player as ~226 km/h). */
  maxSpeed: 452,
  /** Top reverse speed. */
  maxReverse: 105,
  /** Engine pull, units per second squared. */
  accel: 300,
  /** Brake strength when the driver pushes against the motion. */
  brake: 430,
  /** Coasting and air drag: forward speed lost per second, as a fraction plus a flat term. */
  drag: 0.32,
  rollDrag: 7,
  /** Steering lock at a standstill, radians; it tightens away as speed builds. */
  maxSteer: 0.58,
  /** Bicycle-model wheelbase the heading turns on. */
  wheelbase: 36,
  /** Lateral grip: how fast sideways slide dies on asphalt, per second. */
  grip: 8.5,
  /** Grip while the car is sliding hard (fast steering at speed): the drift. */
  gripDrift: 4.6,
  /** Speed above which hard steering starts to slide the tail. */
  driftSpeed: 215,
  /** Gravel: top speed, extra drag and grip out on the stones. */
  gravelMaxSpeed: 150,
  gravelDrag: 2.6,
  gravelGrip: 5.2,
};

/** The four cars: the player's ember machine and three named rivals. */
export const DRIVERS = [
  { name: 'YOU', number: 7, body: '#ff6a26', dark: '#c24312', stripe: '#fff3df', ai: null },
  { name: 'SABLE', number: 3, body: '#17b6a7', dark: '#0d7d73', stripe: '#eafffb', ai: { skill: 0.965, offset: -20, nerve: 0.9 } },
  { name: 'KIRO', number: 11, body: '#7a5cff', dark: '#4c34ad', stripe: '#efeaff', ai: { skill: 0.945, offset: 16, nerve: 1.0 } },
  { name: 'PETRA', number: 21, body: '#e8b71c', dark: '#a37f0d', stripe: '#fffbe8', ai: { skill: 0.925, offset: 0, nerve: 0.8 } },
];

export const PALETTE = {
  sand: '#dcbd85',
  sandDark: '#cda96e',
  sandLight: '#ecd3a0',
  rock: '#b3613c',
  rockDark: '#8a4225',
  rockLight: '#cf7f52',
  rockShadow: '#74402a',
  asphalt: '#4b4b54',
  asphaltDark: '#3c3c44',
  shoulder: '#a9805a',
  kerbRed: '#cf3527',
  kerbWhite: '#f4ecd9',
  lineWhite: 'rgba(244, 236, 217, 0.55)',
  gravel: '#b99a68',
  cactus: '#3e7d46',
  cactusDark: '#2c5c33',
  panel: 'rgba(24, 16, 10, 0.74)',
  panelEdge: 'rgba(255, 196, 110, 0.35)',
  text: '#fdf6e3',
  muted: '#d9c9a3',
  accent: '#ffb03a',
  ember: '#ff6a26',
  good: '#7dd069',
  bad: '#e5484d',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best finish is kept between visits (this browser only). */
export const BEST_KEY = 'emberlap.best';
