// How each client looks: five bodies, variety by code. body = pack file; colors = palette slots
// (palette.js SLOTS); show = pack props to keep; move = pack props moved (shield to the back, helmet
// under the arm); acc = code accessories (accessories.js); snow = dusting from outside; height in m.
// Names, lines and orders live in game/data/clients.js (same ids).
const SKIN = { pale: '#eec6a8', fair: '#e2b090', warm: '#d29c78', tan: '#b8805c', brown: '#93603f', deep: '#6e452e' };

export const LOOKS = {
  // ---- villagers: plain wool, earth colours, aprons, scarves ----
  ylva: {
    body: 'Rogue_Hooded', height: 1.68, headScale: 0.56, snow: 0.75, idle: 'Idle',
    colors: { skin: SKIN.fair, hair: '#5e3a24', main: '#463a2e', second: '#6e5c44', leather: '#5a3c24', leather2: '#78583a', sleeves: '#54463a', pants: '#463e34', dark: '#342a22', plate: '#6a6a66' },
    show: [], acc: [['cloak', { color: '#5a4a3a', len: 0.85, seed: 1 }], ['furCollar', { color: '#94846e' }], ['satchel', { color: '#6a4528' }], 'pouches'],
  },
  bram: {
    body: 'Barbarian', height: 1.78, headScale: 0.55, snow: 0.5, idle: 'Idle',
    colors: { skin: SKIN.warm, hair: '#a8844f', leather: '#7a5c3e', fur: '#b8ae98', main: '#5e6c50', pants: '#54463a', trim: '#6e5c48', dark: '#40362e', plate: '#7a7a76', gold: '#9a8050' },
    show: [], acc: [['woolCap', { color: '#5a4e40' }], ['cloak', { color: '#4e5644', back: false, mlen: 0.1, seed: 2 }], ['apron', { color: '#bdb39a', kind: 'linen' }], ['scarf', { color: '#8a3a2a' }], ['belt', { color: '#4a3020' }]],
  },
  marta: {
    body: 'Mage', height: 1.6, headScale: 0.57, snow: 0.6, idle: 'Idle', fidget: 'Interact',
    colors: { skin: SKIN.warm, hair: '#aaa69e', main: '#54465a', trim: '#7a6036', cape: '#6a3a28', dark: '#3a3036', sash: '#6e6046', boots: '#46321f', plate: '#6a665e', leather: '#5a3c26' },
    show: [], acc: [['hood', { color: '#6a4430' }], ['cloak', { color: '#6a4430', len: 1.0, seed: 3 }], ['apron', { color: '#6e624c', kind: 'wool' }], ['staff', { color: '#6a4a2a' }], 'pouches'],
  },
  // ---- adventurers: leather, cloaks, packs, mismatched gear ----
  kestrel: {
    body: 'Rogue', height: 1.74, headScale: 0.55, snow: 0.45, idle: 'Idle',
    colors: { skin: SKIN.tan, hair: '#241812', main: '#2e382c', second: '#4a5a3c', leather: '#5a3a22', leather2: '#7a5030', sleeves: '#3a2a1e', pants: '#383026', dark: '#2a2420', plate: '#8a8c8a' },
    show: [], acc: [['hair', { color: '#241812', styles: ['fringe', 'braid'] }], ['cloak', { color: '#3e4a36', trim: '#6a5a40', hood: true, len: 0.95, seed: 4 }], ['quiver', { color: '#4e321e', fletch: '#c8bca4' }], 'pouches', ['belt', { color: '#2e1e12' }]],
  },
  dorn: {
    body: 'Barbarian', height: 1.85, headScale: 0.54, snow: 0.65, idle: 'Idle',
    colors: { skin: SKIN.tan, hair: '#3e2a1c', leather: '#4a3424', fur: '#7e6e58', main: '#6a2a24', pants: '#3a3430', trim: '#5a4a3a', dark: '#2e2824', plate: '#86888a', gold: '#9a7a46' },
    show: ['Barbarian_Hat'], move: { Barbarian_Round_Shield: 'back' }, acc: [['cloak', { color: '#5a2a22', fur: '#7e6e58', back: false, seed: 5 }], ['pack', { color: '#4a3a2a', roll: '#6a6048' }], ['belt', {}]],
  },
  pip: {
    body: 'Rogue', height: 1.62, headScale: 0.58, snow: 0.6, idle: 'Idle',
    colors: { skin: SKIN.pale, hair: '#b85a26', main: '#7a5a2a', second: '#3a5a66', leather: '#6a4026', leather2: '#8a6a40', sleeves: '#6e3428', pants: '#4a4a58', dark: '#3a3028', plate: '#8a8a86' },
    show: [], acc: [['kettleHelm', { color: '#8a8a84' }], ['cloak', { color: '#5e4a34', back: false, seed: 6 }], ['scarf', { color: '#a8823a' }], ['satchel', { color: '#7a5030' }], ['pack', { color: '#5e4a34', roll: '#7a3a2e' }]],
  },
  // ---- knights: plate, tabards, helms under the arm or on ----
  aldric: {
    body: 'Knight', height: 1.8, headScale: 0.55, snow: 0.5, idle: 'Idle',
    colors: { skin: SKIN.warm, hair: '#c4c0b8', plate: '#9aa0a6', leather: '#5a3a24', dark: '#3a3a3e', main: '#741c20', trim: '#d0c09a', gold: '#c8a050' },
    show: [], move: { Knight_Helmet: 'underArm' }, acc: [['hair', { color: '#c4c0b8', styles: ['fringe'] }], ['cloak', { color: '#6a1a1e', trim: '#d0b070', hood: true, len: 1.1, clasp: '#c8a050', seed: 7 }], ['tabard', { color: '#741c20', charge: '#d8b45a', device: 'tower' }], ['belt', { color: '#3a2416' }]],
  },
  corva: {
    body: 'Knight', height: 1.76, headScale: 0.56, snow: 0.8, idle: 'Idle',
    colors: { skin: SKIN.brown, hair: '#221410', plate: '#7a8088', leather: '#3a2a1e', dark: '#2a2c30', main: '#1e3858', trim: '#c4bca4', gold: '#b89048' },
    show: ['Knight_Helmet'], acc: [['cloak', { color: '#1c3352', trim: '#c4bca4', len: 1.1, seed: 8 }], ['tabard', { color: '#1e3858', charge: '#d8d6cc', device: 'star' }]],
  },
  hamish: {
    body: 'Knight', height: 1.72, headScale: 0.57, snow: 0.55, idle: 'Idle',
    colors: { skin: SKIN.pale, hair: '#8a5a2a', plate: '#a4a8aa', leather: '#6a4428', dark: '#3a3a3a', main: '#2e5630', trim: '#d4cba4', gold: '#c8a050' },
    show: [], acc: [['kettleHelm', { color: '#9a9c9c' }], ['cloak', { color: '#2a4a2c', fur: '#7a6450', len: 1.0, seed: 9 }], ['tabard', { color: '#2e5630', charge: '#e0c060', device: 'chevron' }]],
  },
  // ---- nobles: rich deep colours, fur, gold trim, jewels ----
  seraphine: {
    body: 'Mage', height: 1.72, headScale: 0.56, snow: 0.3, idle: 'Idle', fidget: 'Interact',
    colors: { skin: SKIN.pale, hair: '#1a1014', main: '#58102e', trim: '#caa24c', cape: '#2a0e1e', dark: '#2a1420', sash: '#caa24c', boots: '#2a1a14', plate: '#caa24c', leather: '#3a2018' },
    show: [], acc: [['hair', { color: '#1a1014', styles: ['bun'] }], ['cloak', { color: '#3a1028', fur: '#d2cabe', len: 1.25, clasp: '#caa24c', seed: 10 }], ['circlet', { gem: '#2f7a9a' }], ['necklace', { gem: '#2a6a8a' }], ['gloves', { color: '#2a1418', cuff: '#caa24c' }]],
  },
  osric: {
    body: 'Knight', height: 1.84, headScale: 0.54, snow: 0.45, idle: 'Idle',
    colors: { skin: SKIN.warm, hair: '#3a2a1e', plate: '#565a5e', leather: '#3a2418', dark: '#262420', main: '#1c3e2e', trim: '#cfae5c', gold: '#d8b060' },
    show: [], acc: [['furHat', { color: '#5e4a3c', top: '#1c3e2e' }], ['cloak', { color: '#1c3e2e', fur: '#5e4a3c', len: 1.25, clasp: '#d8b060', seed: 11 }], ['circlet', { points: 8, gem: '#2a8a5a', y: 0.9, R: 0.42 }], ['necklace', { gem: '#a02434' }], ['belt', { color: '#2a1a10', buckle: '#d8b060' }]],
  },
  elsbeth: {
    body: 'Rogue', height: 1.66, headScale: 0.58, snow: 0.4, idle: 'Idle', fidget: 'Interact',
    colors: { skin: SKIN.fair, hair: '#c49a58', main: '#24305a', second: '#3a2a5a', leather: '#4a3024', leather2: '#c4a050', sleeves: '#24305a', pants: '#28283a', dark: '#2a2230', plate: '#c4a050' },
    show: [], acc: [['hair', { color: '#c49a58', styles: ['fringe', 'braid'] }], ['cloak', { color: '#3a2a5a', fur: '#cec2b2', hood: true, len: 1.05, clasp: '#c4a050', seed: 12 }], ['circlet', { gem: '#8a2a6a' }], ['necklace', { gem: '#7a2a8a' }], ['gloves', { color: '#3a2a3a', cuff: '#c4a050' }]],
  },
};
for (const [id, l] of Object.entries(LOOKS)) l.id = id;

export const lookOf = (id) => LOOKS[id] || LOOKS.ylva;
