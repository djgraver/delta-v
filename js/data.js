'use strict';
// ---------- static game data ----------
const VERSION = 'v4';

const FACTIONS = {
  concord: { name: 'Concord Authority', short: 'Concord', col: '#6fb7ff' },
  combine: { name: 'Meridian Combine', short: 'Combine', col: '#d68cff' },
  clans: { name: 'Ashen Clans', short: 'Clans', col: '#ff8a5c' },
  raiders: { name: 'Raiders', short: 'Raiders', col: '#ff4f6d' },
  neutral: { name: 'Independent', short: 'Indep.', col: '#cfcfcf' }
};

const COMMS = [
  { id: 'food', name: 'Food Rations', base: 40 },
  { id: 'water', name: 'Water Ice', base: 28 },
  { id: 'ore', name: 'Raw Ore', base: 60 },
  { id: 'alloy', name: 'Hull Alloys', base: 150 },
  { id: 'elec', name: 'Electronics', base: 320 },
  { id: 'med', name: 'Medicine', base: 270 },
  { id: 'lux', name: 'Luxury Goods', base: 520 },
  { id: 'arms', name: 'Small Arms', base: 430 },
  { id: 'stims', name: 'Combat Stims', base: 380, illegal: true },
  { id: 'relic', name: 'Precursor Relics', base: 950, illegal: true }
];
const COMM = Object.fromEntries(COMMS.map(c => [c.id, c]));

// Planet systems and deep-space warp locations.
// Each planet has one orbital plane (inc, lan). Spaceports sit on its ground track, so a launch
// along the track puts you straight into the stations' plane. Elsewhere you can fly anywhere.
const SYSTEMS = {
  veyra: {
    id: 'veyra', name: 'Veyra', kind: 'planet', plane: { inc: 0.32, lan: 0.4 }, faction: 'concord', danger: 0.12,
    R: 1000e3, g: 9.8, atmTop: 70e3, atmH: 7000, rho0: 1.2, tAmp: 2200, tBias: -300, sea: true,
    col: { sky: '#5d9fe0', haze: '#9fd3ff', ground: '#3f7a3a', ground2: '#2c5a2a', rock: '#7a6a58', snow: '#e8f0f5', sea: '#1f4f86', deep: '#152a1a', atm: '#7ec8ff', city: '#ffd27a' },
    desc: 'Temperate homeworld of the Concord. Oceans, green lowlands and a busy sky.',
    market: { food: -0.3, elec: -0.15, med: -0.1, ore: 0.25, water: 0.1, relic: 0.3 },
    locs: [
      { id: 'halden', name: 'Port Halden', type: 'port', theta: 0.35, faction: 'concord', services: ['bar', 'missions', 'market', 'shipyard', 'outfit'], ships: ['wren', 'marlin', 'ox'] },
      { id: 'ridgeway', name: 'Ridgeway Field', type: 'port', theta: 2.3, faction: 'combine', services: ['missions', 'market', 'bar'] },
      { id: 'saltmere', name: 'Saltmere', type: 'port', theta: 4.4, faction: 'concord', services: ['bar', 'missions', 'market'] },
      { id: 'halden_orb', name: 'Halden Orbital', type: 'station', alt: 180e3, phase: 0.9, faction: 'concord', style: 'ring', services: ['bar', 'missions', 'market', 'outfit'] },
      { id: 'cinder', name: 'Cinder Yard', type: 'station', alt: 520e3, phase: 2.6, faction: 'combine', style: 'yard', services: ['bar', 'missions', 'market', 'shipyard', 'outfit'], ships: ['wren', 'marlin', 'ox', 'kestrel', 'albatross'] },
      { id: 'veyra_gate', name: 'Veyra Gate', type: 'gate', alt: 2600e3, phase: 4.1, links: ['kessan', 'thule'] }
    ]
  },
  kessan: {
    id: 'kessan', name: 'Kessan', kind: 'planet', plane: { inc: 0.45, lan: 1.9 }, faction: 'combine', danger: 0.3,
    R: 800e3, g: 7.2, atmTop: 50e3, atmH: 5200, rho0: 0.65, tAmp: 1800, tBias: 600, sea: false,
    col: { sky: '#d89a6a', haze: '#f2c79a', ground: '#c9894f', ground2: '#a86b3a', rock: '#8a4f32', snow: '#f0d8b0', sea: '#c9894f', deep: '#3a2016', atm: '#ffb27a', city: '#ffe9a8' },
    desc: 'Dry red world run by the Meridian Combine. Ore pits, dust storms and money.',
    market: { ore: -0.4, alloy: -0.2, water: 0.6, food: 0.35, med: 0.15, lux: 0.1 },
    locs: [
      { id: 'dune_spire', name: 'Dune Spire', type: 'port', theta: 1.0, faction: 'combine', services: ['bar', 'missions', 'market'] },
      { id: 'kessan_ex', name: 'Kessan Exchange', type: 'station', alt: 140e3, phase: 3.5, faction: 'combine', style: 'spindle', services: ['bar', 'missions', 'market', 'shipyard', 'outfit'], ships: ['marlin', 'ox', 'albatross'] },
      { id: 'kessan_gate', name: 'Kessan Gate', type: 'gate', alt: 1800e3, phase: 0.5, links: ['veyra', 'ashfall'] }
    ]
  },
  thule: {
    id: 'thule', name: 'Thule', kind: 'planet', plane: { inc: 0.6, lan: 4.0 }, faction: 'concord', danger: 0.1,
    R: 1200e3, g: 10.5, atmTop: 85e3, atmH: 8500, rho0: 1.5, tAmp: 2600, tBias: -200, sea: true,
    col: { sky: '#8fb8d8', haze: '#d8ecff', ground: '#c8dcea', ground2: '#9ab4c8', rock: '#6a7a8a', snow: '#ffffff', sea: '#2a5a7a', deep: '#1a2a3a', atm: '#cfe8ff', city: '#9fe8ff' },
    desc: 'Frozen research world. Heavy gravity, thick air, Concord science labs.',
    market: { water: -0.5, med: -0.2, elec: -0.1, lux: 0.3, food: 0.25, arms: 0.1 },
    locs: [
      { id: 'frosthold', name: 'Frosthold', type: 'port', theta: 5.0, faction: 'concord', services: ['bar', 'missions', 'market'] },
      { id: 'aurora', name: 'Aurora Ring', type: 'station', alt: 260e3, phase: 1.2, faction: 'concord', style: 'ring2', services: ['bar', 'missions', 'market', 'shipyard', 'outfit'], ships: ['albatross', 'kestrel', 'marlin'] },
      { id: 'thule_gate', name: 'Thule Gate', type: 'gate', alt: 3000e3, phase: 2.2, links: ['veyra', 'ashfall'] }
    ]
  },
  ashfall: {
    id: 'ashfall', name: 'Ashfall', kind: 'planet', plane: { inc: 0.38, lan: 2.8 }, faction: 'clans', danger: 0.55,
    R: 700e3, g: 8.4, atmTop: 60e3, atmH: 6000, rho0: 1.0, tAmp: 2400, tBias: 200, sea: true,
    col: { sky: '#7a3a3a', haze: '#c86a4a', ground: '#3a2a2a', ground2: '#2a1a1a', rock: '#5a3a30', snow: '#ff8a3a', sea: '#ff5a1a', deep: '#1a0a0a', atm: '#ff7a5a', city: '#ff9a5a' },
    desc: 'Volcanic, lawless, Clan territory. Lava seas and no questions asked.',
    market: { arms: -0.25, stims: -0.35, relic: -0.1, med: 0.5, food: 0.4, water: 0.3, lux: -0.1 },
    locs: [
      { id: 'cinderhold', name: 'Cinderhold', type: 'port', theta: 2.5, faction: 'clans', services: ['bar', 'missions', 'market'] },
      { id: 'blackwake', name: 'Blackwake Den', type: 'station', alt: 200e3, phase: 5.0, faction: 'clans', style: 'den', services: ['bar', 'missions', 'market', 'shipyard', 'outfit'], ships: ['kestrel', 'corsair', 'ox'] },
      { id: 'ashfall_gate', name: 'Ashfall Gate', type: 'gate', alt: 1500e3, phase: 3.3, links: ['kessan', 'thule'] }
    ]
  },
  driftrock: {
    id: 'driftrock', name: 'Driftrock Belt', kind: 'deep', faction: 'neutral', danger: 0.45, neb: '#3a2a1a', asteroids: 90,
    desc: 'A slow river of rock between stars. Miners, claim jumpers and raiders.',
    market: { ore: -0.5, alloy: -0.15, food: 0.5, water: 0.4, med: 0.3 },
    locs: [{ id: 'pells_rest', name: "Pell's Rest", type: 'outpost', x: 0, y: 0, faction: 'neutral', style: 'rock', services: ['bar', 'missions', 'market', 'outfit'] }]
  },
  halcyon: {
    id: 'halcyon', name: 'Wreck of the Halcyon', kind: 'deep', faction: 'neutral', danger: 0, neb: '#0a1a2a', asteroids: 25,
    desc: 'A dead survey ship drifting where no gate reaches.',
    market: {},
    locs: [{ id: 'halcyon_wreck', name: 'Halcyon (wreck)', type: 'wreck', x: 0, y: 0, faction: 'neutral', style: 'wreck', services: [] }]
  },
  lantern: {
    id: 'lantern', name: 'Lantern Nebula', kind: 'deep', faction: 'clans', danger: 0.2, neb: '#3a1030', asteroids: 40,
    desc: 'A glowing cloud that hides the Clans’ free port.',
    market: { stims: -0.4, med: 0.4, arms: 0.3, food: 0.3, relic: 0.2 },
    locs: [{ id: 'hollow_lantern', name: 'Hollow Lantern', type: 'outpost', x: 0, y: 0, faction: 'clans', style: 'lantern', services: ['bar', 'missions', 'market', 'outfit'] }]
  },
  choir: {
    id: 'choir', name: 'The Choir', kind: 'deep', faction: 'neutral', danger: 0, neb: '#102a2a', asteroids: 0,
    desc: 'An alien structure older than the gates. It sings.',
    market: {},
    locs: [{ id: 'choir_core', name: 'Choir Core', type: 'relay', x: 0, y: 0, faction: 'neutral', style: 'choir', services: [] }]
  }
};
// galaxy map layout (for drawing)
const GAL_POS = { veyra: [0.32, 0.5], kessan: [0.55, 0.25], thule: [0.55, 0.78], ashfall: [0.8, 0.5], driftrock: [0.12, 0.2], halcyon: [0.92, 0.12], lantern: [0.12, 0.85], choir: [0.95, 0.9] };

const LOCS = {};
for (const s of Object.values(SYSTEMS)) {
  for (const l of s.locs) { l.sys = s.id; LOCS[l.id] = l; }
  if (s.kind === 'planet') {
    s.mu = sysMu(s);
    s.pl = planeBasis(s.plane.inc, s.plane.lan);
    buildTerrain(s);
    for (const l of s.locs) {
      if (l.type === 'port') { l.u = trackPoint(s.pl, l.theta); l.elev = portElev(s, l); }
      else { l.r = s.R + l.alt; l.w = Math.sqrt(s.mu / (l.r * l.r * l.r)); }
    }
  } else s.mu = 0;
}

// ---------- ships ----------
// acc: m/s^2 at full throttle (empty hull) for jets / pulse / space drives
const HULLS = {
  wren: { name: 'Wren Skiff', price: 12000, mass: 20, cargo: 8, cabins: 2, hull: 100, shield: 50, guns: 1, fuel: 150, acc: { jet: 18.0, pulse: 24, space: 11 }, rot: 2.6, cd: 8, desc: 'Ilsa’s old skiff. Small, honest and stubborn.' },
  marlin: { name: 'Marlin Courier', price: 32000, mass: 18, cargo: 12, cabins: 4, hull: 110, shield: 70, guns: 1, fuel: 180, acc: { jet: 21.0, pulse: 31, space: 15 }, rot: 3.0, cd: 6, desc: 'Fast and slippery. Built for urgent parcels and impatient passengers.' },
  ox: { name: 'Ox Hauler', price: 48000, mass: 45, cargo: 40, cabins: 2, hull: 220, shield: 80, guns: 1, fuel: 280, acc: { jet: 16.5, pulse: 21, space: 8.5 }, rot: 1.6, cd: 14, desc: 'A flying warehouse. Slow to turn, slow to die.' },
  kestrel: { name: 'Kestrel Interceptor', price: 64000, mass: 22, cargo: 4, cabins: 0, hull: 160, shield: 140, guns: 3, fuel: 160, acc: { jet: 20.0, pulse: 30, space: 21 }, rot: 3.7, cd: 6, desc: 'Three guns, a big shield and an engine that loves corners.' },
  albatross: { name: 'Albatross Liner', price: 72000, mass: 50, cargo: 16, cabins: 12, hull: 200, shield: 120, guns: 1, fuel: 300, acc: { jet: 16.5, pulse: 21, space: 9.5 }, rot: 1.7, cd: 15, desc: 'Twelve cabins with real windows. Passengers pay well for comfort.' },
  corsair: { name: 'Corsair Gunship', price: 125000, mass: 38, cargo: 24, cabins: 4, hull: 320, shield: 230, guns: 4, fuel: 260, acc: { jet: 18.5, pulse: 27, space: 15 }, rot: 2.5, cd: 10, desc: 'Clan-built multirole brawler. Hauls, fights, intimidates.' }
};

const WEAPONS = {
  laser: { name: 'Pulse Laser', price: 0, dmg: 8, rate: 0.17, speed: 950, life: 1.5, col: '#ff6b4a' },
  burst: { name: 'Burst Cannon', price: 7000, dmg: 5, rate: 0.075, speed: 1100, life: 1.2, spread: 0.035, col: '#ffd166' },
  rail: { name: 'Rail Lance', price: 18000, dmg: 42, rate: 0.85, speed: 2600, life: 1.3, col: '#7fe0ff' }
};

const UPGRADES = [
  { id: 'engine', name: 'Engine Tuning', levels: [8000, 22000], desc: '+25% / +50% thrust on every drive.' },
  { id: 'shield', name: 'Shield Generator', levels: [6000, 16000], desc: '+50% / +100% shield strength, faster recharge.' },
  { id: 'armor', name: 'Armor Plating', levels: [4000, 12000], desc: '+30% / +60% hull integrity.' },
  { id: 'heat', name: 'Heat Shield', levels: [3000, 9000], desc: 'Cuts reentry heating by 40% / 70%.' },
  { id: 'tank', name: 'Auxiliary Tank', levels: [3500], desc: '+40% fuel capacity.' },
  { id: 'pod', name: 'Cargo Pods', levels: [5000, 11000], desc: '+6 / +12 tons of cargo space.' },
  { id: 'missile', name: 'Missile Rack', levels: [9000], desc: 'Homing missiles (F). Holds 6, restock at any station.' },
  { id: 'warp', name: 'Warp Drive', levels: [15000], desc: 'Folds space to reach places beyond the gates (J). Uses warp cells.' },
  { id: 'dock', name: 'Docking Computer', levels: [4500], desc: 'Autopilot that flies the final approach for you (L near a station).' },
  { id: 'scanner', name: 'Deep Scanner', levels: [2500], desc: 'Shows contacts and cargo pods on the map; longer targeting range.' },
  { id: 'hold', name: 'Shielded Hold', levels: [6000], desc: 'Hides contraband from Concord customs scans.' }
];
const UPG = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

// AI ship classes
const ENEMY = {
  dart: { name: 'Dart', hp: 45, sh: 20, acc: 24, rot: 3.6, gun: 'laser', rate: 0.85, dmgMul: 0.75, bounty: 600, sprite: 'dart' },
  brute: { name: 'Brute', hp: 150, sh: 60, acc: 13, rot: 1.9, gun: 'burst', rate: 0.3, dmgMul: 0.7, bounty: 1400, sprite: 'brute' },
  wasp: { name: 'Wasp', hp: 60, sh: 35, acc: 20, rot: 3.0, gun: 'laser', rate: 1.0, dmgMul: 0.75, missiles: 2, bounty: 1000, sprite: 'wasp' },
  warden: { name: 'Warden Drone', hp: 70, sh: 50, acc: 18, rot: 3.2, gun: 'laser', rate: 0.75, dmgMul: 0.85, bounty: 900, sprite: 'warden' },
  patrol: { name: 'Patrol Cutter', hp: 110, sh: 80, acc: 18, rot: 2.6, gun: 'laser', rate: 0.6, dmgMul: 0.9, bounty: 0, sprite: 'patrol' },
  bastion: { name: 'Tap Bastion', hp: 700, sh: 350, acc: 5, rot: 0.8, gun: 'burst', rate: 0.22, dmgMul: 0.8, missiles: 6, bounty: 8000, sprite: 'bastion', big: true },
  ilsa: { name: 'Ilsa (Wren II)', hp: 260, sh: 160, acc: 22, rot: 3.4, gun: 'rail', rate: 1.8, dmgMul: 0.6, bounty: 0, sprite: 'wren' },
  trader: { name: 'Freighter', hp: 120, sh: 40, acc: 8, rot: 1.4, gun: null, rate: 9, dmgMul: 0, bounty: 0, sprite: 'ox' }
};

const SERVICES = { fuel: 3, repair: 14, cell: 450, missile: 160, toll: 150 };

// ---------- characters (portrait specs) ----------
// skin, hair colour, hair style, eyes, clothes, background, extras
const CHARS = {
  oki: { name: 'Okonkwo Bram', title: 'Dock Chief, Port Halden', p: { skin: '#6b4430', hair: '#c8c8c8', style: 'bald', beard: 'full', eye: '#2a1a10', cloth: '#e0782a', bg: '#2a3a5a', extra: 'none' } },
  tamsin: { name: 'Tamsin Holt', title: 'Owner, the Low Orbit bar', p: { skin: '#f0c8a8', hair: '#c83a2a', style: 'bun', eye: '#2a6a4a', cloth: '#1a7a7a', bg: '#3a1a3a', extra: 'earring' } },
  dace: { name: 'Foreman Dace', title: 'Cinder Yard', p: { skin: '#c89878', hair: '#3a2a1a', style: 'helmet', eye: '#3a3a6a', cloth: '#8a8a3a', bg: '#3a2a1a', extra: 'scar' } },
  varn: { name: 'Sela Varn', title: 'Commander, Concord Authority', p: { skin: '#e8b898', hair: '#1a1a24', style: 'short', eye: '#3a5a8a', cloth: '#dfe8f5', bg: '#1a2a4a', extra: 'cybereye' } },
  arbeth: { name: 'Quill Arbeth', title: 'Director, Meridian Combine', p: { skin: '#d8b098', hair: '#d8d8e8', style: 'slick', eye: '#5a2a6a', cloth: '#5a2a7a', bg: '#2a1a3a', extra: 'monocle' } },
  quay: { name: 'Marisol Quay', title: 'Logistics, Dune Spire', p: { skin: '#a8724a', hair: '#e8c890', style: 'wrap', eye: '#3a2a1a', cloth: '#c8a070', bg: '#5a3a20', extra: 'none' } },
  rook: { name: 'Rook', title: 'Captain, Ashen Clans', p: { skin: '#b88060', hair: '#ff5a2a', style: 'mohawk', eye: '#1a1a1a', cloth: '#5a1a1a', bg: '#2a0a0a', extra: 'eyepatch' } },
  lisk: { name: 'Dr. Yeva Lisk', title: 'Gate Physicist, Aurora Ring', p: { skin: '#f5d8c8', hair: '#f0f0f8', style: 'long', eye: '#3a7a9a', cloth: '#e8f0f0', bg: '#1a3a4a', extra: 'glasses' } },
  ilsa: { name: 'Ilsa Marr', title: 'Your mentor', p: { skin: '#d8a888', hair: '#9a9aa8', style: 'short', eye: '#4a6a3a', cloth: '#7a4a2a', bg: '#2a2a3a', extra: 'scar' } },
  pell: { name: 'Old Pell', title: "Pell's Rest", p: { skin: '#c8a080', hair: '#e8e8e8', style: 'helmet', beard: 'full', eye: '#3a3a3a', cloth: '#5a6a5a', bg: '#2a2a1a', extra: 'none' } },
  ussk: { name: 'Ussk the Patient', title: 'Information broker, Blackwake Den', p: { species: 'vosk', skin: '#6a9a6a', eye: '#ffd23a', cloth: '#3a2a5a', bg: '#1a2a1a', extra: 'none' } },
  traffic: { name: 'Traffic Control', title: 'Automated', p: { skin: '#8a8a8a', hair: '#3a3a3a', style: 'helmet', eye: '#7fe0ff', cloth: '#3a4a5a', bg: '#0a1a2a', extra: 'visor' } },
  rec: { name: 'Ilsa Marr (recording)', title: 'Halcyon log', p: { skin: '#d8a888', hair: '#9a9aa8', style: 'short', eye: '#4a6a3a', cloth: '#7a4a2a', bg: '#0a2a2a', extra: 'scar', static: true } },
  rand: { name: 'Local', title: '', p: null }
};

// barflies with random chatter (portraits generated from seed)
const RUMORS = [
  'They say the gates hum at a different pitch these days. Old haulers can hear it.',
  'Ore is dirt cheap on Kessan and the Driftrock miners will practically pay you to take it.',
  'Thule pays well for food. Nobody grows anything on an ice ball.',
  'Medicine sells for a fortune at Blackwake Den. The Clans patch up a lot of holes.',
  'Raiders love a lazy orbit. Keep your shields up between the gate and the station.',
  'Burn at periapsis, raise the apoapsis. Burn at apoapsis, raise the periapsis. That’s all orbital flying is.',
  'Coming in from orbit? Point retrograde and let the air do the braking. Just not too steeply.',
  'The Combine buys Precursor relics through back doors. Concord customs will seize them on sight.',
  'If you miss a station, don’t chase it. Drop lower, go faster, and let it come round to you.',
  'Heard a Combine survey ship went missing out past the gates. Halcyon, I think.',
  'A pulse thruster sounds like a heartbeat with a grudge.',
  'Passengers tip well if you don’t cook them on reentry.',
  'Gate tolls went up again. Concord says it’s for maintenance. Ha.',
  'Clan pilots won’t shoot at you if they like you. Making them like you is the hard part.'
];
