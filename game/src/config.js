// Tidewater Post: sortie definitions, palettes and shared constants.
// One clear job: data only, no behaviour.

export const VIEW = { w: 1280, h: 720, focal: 720, horizon: 318 };
export const PLANE_HOME = { x: 0, y: -1080, alt: 185, heading: 0, speed: 52 };
export const RUNWAY = { x: 0, thresholdY: -1740, farY: -1280, halfWidth: 34, heading: 0 };
export const DROP_ZONE = { x: 560, y: -330, r: 130 };

export const PALETTES = {
  dawn: {
    skyTop: '#1450a0', skyMid: '#4f9fd8', skyLow: '#ffb36b', skyGlow: '#ffe3ae',
    sun: '#fff3c4', cloud: 'rgba(255,244,226,0.85)', cloudShade: 'rgba(214,150,130,0.35)',
    seaFar: '#0f5f9e', seaNear: '#12a5b8', seaDeep: '#073d6e',
    sand: '#f7dc9a', sandWet: '#e8c078', grass: '#3fae4a', grassDark: '#22703a',
    hill: '#63c74f', cliff: '#b98a5a', foam: 'rgba(255,255,255,0.75)',
    haze: 'rgba(190,214,235,0.55)', distant: '#7d9fc0',
    houseWall: '#fdf6e9', roof: '#c8503c', window: '#ffd76a',
    night: 0,
  },
  crosswind: {
    skyTop: '#0f5cb8', skyMid: '#57b6ea', skyLow: '#f2d9a0', skyGlow: '#fff0c0',
    sun: '#fff8d8', cloud: 'rgba(255,255,255,0.92)', cloudShade: 'rgba(160,190,220,0.35)',
    seaFar: '#0d66ad', seaNear: '#0fb0b4', seaDeep: '#064273',
    sand: '#f4da9c', sandWet: '#e2c07e', grass: '#37ad47', grassDark: '#1f7036',
    hill: '#5ec653', cliff: '#b98a5a', foam: 'rgba(255,255,255,0.85)',
    haze: 'rgba(185,218,240,0.45)', distant: '#7fa8c8',
    houseWall: '#fdf6e9', roof: '#c8503c', window: '#cfe8f5',
    night: 0,
  },
  lantern: {
    skyTop: '#101c3f', skyMid: '#2c3a6e', skyLow: '#b85c5e', skyGlow: '#ff9e64',
    sun: '#ffb37a', cloud: 'rgba(70,80,130,0.8)', cloudShade: 'rgba(30,36,70,0.5)',
    seaFar: '#173d63', seaNear: '#1d5f74', seaDeep: '#0d2c4a',
    sand: '#c9a877', sandWet: '#a9885c', grass: '#2c6e44', grassDark: '#1e4f30',
    hill: '#357a4a', cliff: '#7d5c3e', foam: 'rgba(220,240,255,0.6)',
    haze: 'rgba(60,80,140,0.5)', distant: '#33477a',
    houseWall: '#e8dcc4', roof: '#8e3a30', window: '#ffcf5e',
    night: 1,
  },
};

// Ring routes: [x, y, alt, kind] where kind is 'ring' or 'fuel'.
// The gold ring is always the next one; fuel rings top up the tank.
export const SORTIES = [
  {
    id: 1, name: 'Dawn Delivery', palette: 'dawn',
    brief: 'Eight rings over the archipelago. Gentle air, full tank.',
    fuel: 100, wind: 1.5, ringRadius: 46, par: 5200,
    route: [
      [-250, -650, 195, 'ring'], [-640, -430, 215, 'ring'], [-120, -120, 185, 'fuel'],
      [540, -300, 175, 'ring'], [180, 330, 235, 'ring'], [-360, 700, 205, 'fuel'],
      [240, 1060, 245, 'ring'], [640, 1460, 215, 'ring'],
    ],
  },
  {
    id: 2, name: 'Crosswind Post', palette: 'crosswind',
    brief: 'Eleven tight rings in a gusting crosswind. Mind the fuel.',
    fuel: 64, wind: 9, ringRadius: 34, par: 7800,
    route: [
      [-420, -720, 170, 'ring'], [-760, -380, 230, 'ring'], [-300, -60, 160, 'fuel'],
      [330, -520, 200, 'ring'], [700, -180, 165, 'ring'], [260, 240, 255, 'fuel'],
      [-260, 520, 185, 'ring'], [-720, 880, 240, 'ring'], [-80, 1180, 175, 'fuel'],
      [520, 1420, 230, 'ring'], [980, 1120, 195, 'ring'],
    ],
  },
  {
    id: 3, name: 'Lantern Run', palette: 'lantern',
    brief: 'Ten lit rings at dusk. Follow the lighthouse beam home.',
    fuel: 88, wind: 4, ringRadius: 40, par: 6600,
    route: [
      [-300, -680, 200, 'ring'], [-700, -360, 225, 'ring'], [-60, -40, 180, 'fuel'],
      [560, -260, 190, 'ring'], [880, 320, 220, 'ring'], [300, 640, 250, 'fuel'],
      [-420, 820, 200, 'ring'], [-60, 1240, 240, 'ring'], [560, 1620, 210, 'fuel'],
      [60, 1980, 235, 'ring'],
    ],
  },
];

export const CONTROLS = [
  ['Arrows / WASD', 'pitch and bank'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Mouse hold-drag', 'steer'],
  ['Space', 'drop parcel over the village'],
  ['1 / 2 / 3', 'choose sortie'],
  ['P pause   R restart   M mute', ''],
];
