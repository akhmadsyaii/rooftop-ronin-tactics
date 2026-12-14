// Rooftop Ronin — every number the game runs on lives here: the palette,
// the unit classes, the rooftop terrain, the five battles, the upgrade
// cards and the difficulties. Tuning a battle means editing this file only.

export const VIEW = { width: 1280, height: 720 };

export const BOARD = { cols: 10, rows: 7, tile: 84, x: 24, y: 84 };

export const PANEL = { x: 888, width: 368 };

export const PALETTE = {
  skyTop: '#141a3d',
  skyMid: '#232c5e',
  skyLow: '#3b3a6e',
  moon: '#f4ead2',
  moonShade: '#e3d3ac',
  farRoof: '#1b2148',
  nearRoof: '#262e5c',
  tileA: '#39406e',
  tileB: '#323a66',
  tileEdge: '#232a52',
  ridge: '#8a7a52',
  ridgeTop: '#c9b078',
  chimney: '#7a4438',
  chimneyTop: '#9a5a48',
  wet: '#2c4a7c',
  wetShine: '#7fb2e8',
  shrine: '#c73e2e',
  banner: '#e8b13c',
  paper: '#f2e7cf',
  paperDim: '#cbbd97',
  ink: '#1c2140',
  panelBg: 'rgba(18,22,48,0.92)',
  panelEdge: '#4a548c',
  player: '#2e7f86',
  playerDark: '#1d565c',
  playerTrim: '#f2e7cf',
  enemy: '#b83a2a',
  enemyDark: '#7e2619',
  enemyTrim: '#2b2033',
  boss: '#8e2434',
  gold: '#e8b13c',
  moveBlue: 'rgba(90,170,255,0.24)',
  moveEdge: '#8fd0ff',
  attackRed: 'rgba(255,84,64,0.40)',
  healGreen: 'rgba(110,230,160,0.42)',
  good: '#7ee2a0',
  bad: '#ff7a5c',
  dim: '#9aa3c7',
};

// Terrain characters used by the battle maps below.
//   .  roof tiles        R  ridge beam: +2 defence, +10 hit when striking from it
//   #  chimney: blocked, grants cover to neighbours   ~  wet tiles: move cost 2
//   S  shrine tile: mends 4 HP at the start of your phase
//   B  war banner: +2 attack while you stand under it
export const TERRAIN = {
  '.': { name: 'Roof tiles', cost: 1, def: 0, blurb: 'Plain footing.' },
  R: { name: 'Ridge beam', cost: 1, def: 2, blurb: '+2 defence, +10 hit from here.' },
  '#': { name: 'Chimney', cost: 99, def: 0, blurb: 'Blocked. Neighbours gain cover (-20 to be hit).' },
  '~': { name: 'Wet tiles', cost: 2, def: 0, blurb: 'Slippery: move cost 2, -10 hit from here.' },
  S: { name: 'Shrine tile', cost: 1, def: 0, blurb: 'Mends 4 HP at the start of your phase.' },
  B: { name: 'War banner', cost: 1, def: 0, blurb: '+2 attack while standing here.' },
};

// The five retainers. range is [min, max] in Manhattan tiles; a yumi cannot
// shoot the tile beside her, which is the positioning puzzle she brings.
export const RETAINERS = [
  {
    id: 'ronin', name: 'Jin', title: 'Ronin Swordsman', hp: 30, atk: 11, def: 2,
    mov: 4, range: [1, 1], crit: 15, dodge: 5,
    ability: 'Counterstroke: always strikes back at full strength.',
  },
  {
    id: 'yari', name: 'Sayo', title: 'Yari Spearwoman', hp: 28, atk: 9, def: 3,
    mov: 4, range: [1, 2], crit: 10, dodge: 5,
    ability: 'Long spear: strikes from two tiles away, safe from most counters.',
  },
  {
    id: 'yumi', name: 'Aoi', title: 'Yumi Archer', hp: 21, atk: 10, def: 1,
    mov: 4, range: [2, 3], crit: 15, dodge: 10,
    ability: 'Longbow: range 2-3, but cannot shoot an adjacent foe.',
  },
  {
    id: 'kunoichi', name: 'Rin', title: 'Kunoichi', hp: 23, atk: 9, def: 1,
    mov: 6, range: [1, 1], crit: 30, dodge: 20,
    ability: 'Shadow step: fastest feet on the roof, 30% crit, hard to hit.',
  },
  {
    id: 'monk', name: 'Gen', title: 'Roof Monk', hp: 24, atk: 6, def: 2,
    mov: 4, range: [1, 1], crit: 5, dodge: 5, healer: true,
    ability: 'Mend: heals an ally within 2 tiles for 13. Aura: neighbours +1 defence.',
  },
];

export const FOES = {
  ashigaru: {
    title: 'Ashigaru', hp: 20, atk: 7, def: 2, mov: 4, range: [1, 1],
    crit: 5, dodge: 0, ability: 'Spear levy holding the roofline.',
  },
  ninja: {
    title: 'Ninja', hp: 18, atk: 8, def: 1, mov: 6, range: [1, 1],
    crit: 25, dodge: 15, ability: 'Fast and cruel; crits often, slips away from blows.',
  },
  archer: {
    title: 'Rooftop Archer', hp: 16, atk: 7, def: 1, mov: 4, range: [2, 3],
    crit: 10, dodge: 5, ability: 'Keeps two tiles of tiles between you and the arrow.',
  },
  brute: {
    title: 'Oni Brute', hp: 34, atk: 10, def: 3, mov: 3, range: [1, 1],
    crit: 10, dodge: 0, ability: 'A wall of muscle. Focus fire or keep away.',
  },
  warlord: {
    title: 'Warlord Kagetsu', hp: 54, atk: 12, def: 4, mov: 3, range: [1, 2],
    crit: 15, dodge: 5, boss: true,
    ability: 'Final foe. Enrages below half health and calls two ninja once.',
  },
};

// Five battles across one moonlit night. Player starts are fixed tiles on
// the left; foe placements name a class and a tile. Maps are 10 wide, 7 tall.
export const BATTLES = [
  {
    name: 'Battle 1 — Market Roofs',
    intro: 'Ashigaru hold the market roofs. Take them back.',
    map: [
      '..........',
      '..R....#..',
      '....~~....',
      '.B......R.',
      '....~~....',
      '..#....R..',
      '..........',
    ],
    foes: [
      ['ashigaru', 7, 1], ['ashigaru', 8, 3], ['ashigaru', 7, 5], ['archer', 9, 2],
    ],
  },
  {
    name: 'Battle 2 — Shrine of Tiles',
    intro: 'Ninja slip over the shrine roof. The shrine tile mends wounds.',
    map: [
      '....#.....',
      '..R...~~..',
      '.....S....',
      '.#..R...#.',
      '....S.....',
      '..~~...R..',
      '.....#....',
    ],
    foes: [
      ['ashigaru', 7, 0], ['ninja', 8, 2], ['ashigaru', 7, 4],
      ['ninja', 9, 5], ['archer', 9, 1],
    ],
  },
  {
    name: 'Battle 3 — The Wet Quarter',
    intro: 'Rain-slick tiles and a brute on the ridge. Mind your footing.',
    map: [
      '..~~..#...',
      '.R.~~.....',
      '....~~..R.',
      '.B...~~...',
      '....~~..#.',
      '.#..~~....',
      '..R....B..',
    ],
    foes: [
      ['ninja', 8, 1], ['brute', 7, 3], ['ashigaru', 9, 3],
      ['archer', 9, 0], ['ninja', 8, 5], ['ashigaru', 7, 6],
    ],
  },
  {
    name: 'Battle 4 — Banner Heights',
    intro: 'War banners fly over the heights. Stand under one and strike harder.',
    map: [
      '.B....#..B',
      '...R......',
      '..#....R..',
      '....SS....',
      '..R....#..',
      '......R...',
      '.B..#....B',
    ],
    foes: [
      ['brute', 8, 2], ['ninja', 7, 0], ['archer', 9, 1], ['ashigaru', 7, 3],
      ['ninja', 8, 5], ['archer', 9, 6], ['ashigaru', 7, 6],
    ],
  },
  {
    name: 'Final Battle — Kagetsu on the Keep',
    intro: 'Warlord Kagetsu waits on the keep roof under the full moon.',
    map: [
      '....R.....',
      '..#.....#.',
      '....~~....',
      '.B..RR..B.',
      '....~~....',
      '..#.....#.',
      '....S.....',
    ],
    foes: [
      ['warlord', 8, 3], ['brute', 7, 1], ['ninja', 9, 1],
      ['archer', 9, 5], ['ninja', 7, 5], ['ashigaru', 8, 0], ['ashigaru', 8, 6],
    ],
  },
];

// Where the five retainers start every battle (left edge, spread out).
export const PLAYER_STARTS = [[1, 1], [1, 3], [0, 2], [1, 5], [0, 4]];

// One card is drafted between battles; each bends the whole warband.
export const UPGRADES = [
  { id: 'blades', name: 'Sharp Blades', text: '+1 attack for every retainer.', apply: (w) => { w.bonus.atk += 1; } },
  { id: 'armor', name: 'Lacquered Armor', text: '+1 defence for every retainer.', apply: (w) => { w.bonus.def += 1; } },
  { id: 'sandals', name: 'Swift Sandals', text: '+1 movement for every retainer.', apply: (w) => { w.bonus.mov += 1; } },
  { id: 'vitality', name: 'Deep Breath', text: '+7 max HP and mend 7 for every retainer.', apply: (w) => { w.bonus.hp += 7; w.party.forEach((u) => { u.maxHp += 7; u.hp += 7; }); } },
  { id: 'eyes', name: 'Keen Eyes', text: '+12% crit chance for every retainer.', apply: (w) => { w.bonus.crit += 12; } },
  { id: 'medic', name: 'Field Medicine', text: 'Gen mends +7 more; the warband mends 35% now.', apply: (w) => { w.bonus.heal += 7; w.party.forEach((u) => { u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.35)); }); } },
  { id: 'banner', name: 'War Banner', text: '+12 hit chance for every retainer.', apply: (w) => { w.bonus.hit += 12; } },
  { id: 'cloaks', name: 'Thick Cloaks', text: 'Foes crit your retainers 15% less often.', apply: (w) => { w.bonus.ward += 15; } },
  { id: 'secondwind', name: 'Second Wind', text: 'Fallen retainers rise at 70% HP; all mend 25%.', apply: (w) => { w.party.forEach((u) => { u.hp = Math.max(u.hp, Math.round(u.maxHp * (u.hp <= 0 ? 0.7 : 0.25)) + (u.hp > 0 ? u.hp : 0)); u.hp = Math.min(u.maxHp, u.hp); }); } },
];

export const DIFFICULTIES = [
  { id: 'novice', name: 'Novice', foeScale: 0.82, blurb: 'Foes are softer. Learn the rooftops.' },
  { id: 'warrior', name: 'Warrior', foeScale: 1.0, blurb: 'The night as it is. A fair fight.' },
  { id: 'legend', name: 'Legend', foeScale: 1.26, blurb: 'Kagetsu fields his best. Good luck.' },
];

export const RULES = {
  healAmount: 13,
  shrineHeal: 4,
  betweenBattleHeal: 0.5,
  reviveFraction: 0.45,
  coverPenalty: 20,
  baseHit: 92,
  parTurns: 55,
};
