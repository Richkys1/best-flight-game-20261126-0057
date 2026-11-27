// Meridian Ridge Run — tuning, places and sorties. One file, one job: every number
// the game balances on lives here, so a tune never means hunting through logic.
export const WORLD = { size: 2600, half: 1300, segments: 128, seed: 20261126 };
export const WATER_LEVEL = 26.5;

export const RUNWAY = {
  x: 0, z: 820, length: 420, width: 26, heading: 0, // heading 0 = north (-Z)
  elevation: 34, name: 'Meridian Field',
};

export const TOWN = { name: 'Kestrel Town', x: 380, z: -260 };
export const LAKE = { name: 'Mirror Lake', x: -480, z: -520, r: 190 };
export const VILLAGES = [
  { name: 'Pine Hollow', x: -620, z: -680 },
  { name: 'Crag End', x: 560, z: -880 },
  { name: 'Lakeside', x: -520, z: -320 },
];

// Ring course down the river valley, flown north from the field, then home.
export const RING_COURSE = [
  { x: -40, y: 95, z: 420 },
  { x: -180, y: 105, z: 40 },
  { x: -320, y: 115, z: -320 },
  { x: -180, y: 125, z: -620 },
  { x: 120, y: 120, z: -760 },
  { x: 380, y: 110, z: -560 },
];
export const RING_RADIUS = 16;

export const PLANE = {
  maxSpeed: 82,          // m/s at full throttle, level
  cruiseSpeed: 55,
  stallSpeed: 24,        // clean
  stallSpeedFlaps: 19,  // flaps down
  climbRate: 9,          // m/s at full throttle, best climb
  sinkRate: 6,           // m/s gliding, power off
  rollRate: 1.9,         // rad/s at full deflection
  pitchRate: 0.9,
  turnCoordination: 1.0,
  fuelCapacity: 120,     // litres
  burnPerSecond: 0.55,   // at full throttle
  gearDrag: 0.10,
  flapDrag: 0.22,
  maxDamage: 100,
  hardLandingVs: 4.5,    // m/s vertical speed that starts hurting
  crashVs: 8.0,          // m/s vertical speed that wrecks the plane
  maxBank: 1.15,         // rad
};

export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Sortie 1 — Dawn Ring Run',
    timeOfDay: 'dawn',
    briefing: 'Take off from Meridian Field at first light and thread all six rings down the river valley, then bring her home and land on the strip. Rings pay 250 each; a greased landing pays 400.',
    rings: RING_COURSE,
    drops: [],
    landHome: true,
    parSeconds: 240,
  },
  {
    id: 'supply-drop',
    name: 'Sortie 2 — Supply Drop',
    timeOfDay: 'day',
    briefing: 'Three mountain villages are snowed in and waiting on crates. Climb out, drop one crate on each marked zone — slow and level scores best — then land back at the field. A crate inside the ring pays 400.',
    rings: [],
    drops: VILLAGES,
    landHome: true,
    parSeconds: 300,
  },
  {
    id: 'night-mail',
    name: 'Sortie 3 — Night Mail',
    timeOfDay: 'dusk',
    briefing: 'Last light over the vale. Fly the mail run through four lit rings and land on the strip with the runway lights on. Fuel is tight and the dark hides the ridges — trust the instruments.',
    rings: [
      { x: -60, y: 100, z: 300 },
      { x: -260, y: 115, z: -180 },
      { x: 60, y: 125, z: -560 },
      { x: 300, y: 110, z: -420 },
    ],
    drops: [],
    landHome: true,
    parSeconds: 260,
  },
];

export const SCORE = {
  ring: 250,
  dropBullseye: 400,
  dropNear: 200,
  landingSoft: 400,
  landingOk: 200,
  fuelBonusPerLitre: 4,
  timeBonusPerSecond: 2,
};

export const COLORS = {
  grass: 0x5d8a4a,
  grassDry: 0x8a9a4e,
  rock: 0x7d7468,
  snow: 0xe8edf2,
  water: 0x2e6f8e,
  sand: 0xc2a878,
  pine: 0x2e5d33,
  pineTrunk: 0x5a4632,
  roof: 0xa34d3a,
  wall: 0xe8dcc0,
  runway: 0x3a3f46,
  runwayLine: 0xf2f2e8,
  fuselage: 0xe8e0cc,
  accent: 0x1f6f6b,
  stripe: 0xe07840,
};
