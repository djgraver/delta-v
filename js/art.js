'use strict';
// ---------- pixel art: ships, stations, portraits, scenes ----------
const SHAPES = {
  wren: ['......kk........', '....kkbbk.......', '...kbbbbbkk.....', '..kbbbbbbbbkk...', 'ekddbbbbbbbbcck.', 'ekddbbbbbbbbbccw'],
  marlin: ['..kk..............', '..kbk.............', '..kbbkkk..........', 'ekdbbbbbkkkk......', 'ekddbbbbbbbbbcckk.', 'ekddbbbbbbbbbbbccw'],
  ox: ['..kkkkkkkkkkk.....', '.kbbdbbdbbdbbk....', 'ekbbdbbdbbdbbbkk..', 'ekbbbbbbbbbbbbbck.', 'ekddddddddddddbcck', 'ekbbbbbbbbbbbbbccw'],
  kestrel: ['k...............', 'kbk.............', '.kbbk...........', '..kbbkk.........', 'ekddbbbkkk......', 'ekdddbbbbbbbcck.', 'ekddbbbbbbbbbccw'],
  albatross: ['....kkkkkkkkkkkk......', '...kbcbcbcbcbcbbkk....', 'ekkbbbbbbbbbbbbbbbkk..', 'ekddbbbbbbbbbbbbbbbcck', 'ekddbbbbbbbbbbbbbbbbcw'],
  corsair: ['kkk.................', 'kbbk................', '.kbbkk..............', 'ekdbbbkkkkk.........', 'ekddbbbbbbbbkkk.....', 'ekddbbbbbbbbbbbcck..', 'ekddbbbbbbbbbbbbbccw'],
  dart: ['kk..........', 'kbkk........', 'ebbbkk......', 'edbbbbkkk...', 'edbbbbbbbck.', 'edbbbbbbbbcw'],
  brute: ['..kkkkkk........', '.kbbbbbbk.......', 'ekbddddbbkkk....', 'ekbddddbbbbbkk..', 'ekbbbbbbbbbbbck.', 'ekddbbbbbbbbbccw'],
  wasp: ['k.............', 'kk....kk......', 'ekb..kbbk.....', 'ekbbkbbbbkk...', 'ekdbbbbbbbbck.', 'ekdbbbbbbbbbcw'],
  warden: ['....kkkk....', '..kkbbbbkk..', '.kbbdddbbbk.', 'ekbdcccdbbbk', 'ekbdcwcdbbbw'],
  patrol: ['..kk..............', '..kbk.............', '..kbbkkk..........', 'ekdbbbbbkkkk......', 'ekddbbbbbbbbbcckk.', 'ekddbbbbbbbbbbbccw'],
  bastion: ['......kkkkkkkkkkkk..........', '....kkbbbbbbbbbbbbkk........', '...kbbddbbddbbddbbbbkk......', '..kbbbbbbbbbbbbbbbbbbbkkk...', 'ekkbbddddddddddddddbbbbbbkk.', 'ekdbbbbbbbbbbbbbbbbbbbbbbcck', 'ekdbbbbbbbbbbbbbbbbbbbbbbbcw'],
  pod: ['kkkk', 'kbdk'],
  missile: ['.kk..', 'ebbbw']
};
const HULL_PAL = {
  wren: { b: '#c8b48a', d: '#7a5a3a', c: '#7fe0ff' }, marlin: { b: '#e8e8f0', d: '#3a6aa8', c: '#7fe0ff' },
  ox: { b: '#a8a070', d: '#5a5a3a', c: '#7fe0ff' }, kestrel: { b: '#8a9ab8', d: '#2a3a5a', c: '#ffd166' },
  albatross: { b: '#f0f0e0', d: '#c84a3a', c: '#7fe0ff' }, corsair: { b: '#6a3a3a', d: '#ff6b4a', c: '#ffd166' }
};
const TEAM_PAL = {
  raiders: { b: '#5a4a4a', d: '#c83a3a', c: '#ffd166' }, combine: { b: '#8a6aa8', d: '#3a1a5a', c: '#ff7aff' },
  concord: { b: '#dfe8f5', d: '#3a6ab8', c: '#7fe0ff' }, clans: { b: '#8a5a3a', d: '#ff7a3a', c: '#ffd166' },
  ally: { b: '#9ab89a', d: '#3a6a3a', c: '#7fe0ff' }, neutral: { b: '#a0a0a0', d: '#5a5a5a', c: '#7fe0ff' }
};
const SPR_CACHE = {};
function sprite(shape, pal) {
  const key = shape + JSON.stringify(pal);
  if (SPR_CACHE[key]) return SPR_CACHE[key];
  const top = SHAPES[shape];
  const rows = top.concat(top.slice(0, -1).reverse());
  const w = top[0].length, h = rows.length;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const P = Object.assign({ k: '#120c1a', e: '#ff9a3a', w: '#ffffff' }, pal);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ch = rows[j][i];
    if (ch === '.') continue;
    let col = P[ch] || '#f0f';
    if (ch === 'b' && j < h / 2 - 1) col = shade(col, 0.15);
    if (ch === 'b' && j > h / 2) col = shade(col, -0.18);
    x.fillStyle = col; x.fillRect(i, j, 1, 1);
  }
  SPR_CACHE[key] = c;
  return c;
}

// pixel primitives (draw at integer pixels on the low-res canvas)
function pxLine(ctx, x0, y0, x1, y1, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, n = 0;
  ctx.fillStyle = col;
  while (n++ < 4000) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function pxRing(ctx, cx, cy, r, col, step) {
  ctx.fillStyle = col;
  const n = Math.max(12, Math.floor(r * 6.3 / (step || 1)));
  for (let i = 0; i < n; i++) { const a = i / n * TAU; ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1); }
}
function pxDisc(ctx, cx, cy, r, col) {
  ctx.fillStyle = col;
  for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
}

// station / structure renderer. s = size multiplier (1 = normal)
function drawStructure(ctx, x, y, style, t, rot, s) {
  s = s || 1;
  x = Math.round(x); y = Math.round(y);
  const blink = (Math.floor(t * 2) % 2) === 0;
  switch (style) {
    case 'ring': case 'ring2': {
      const R = Math.round(22 * s), a0 = t * 0.15 + rot;
      pxRing(ctx, x, y, R, '#8a90a8'); pxRing(ctx, x, y, R - 1, '#5a6078'); pxRing(ctx, x, y, R + 1, '#2a2a3a');
      if (style === 'ring2') { pxRing(ctx, x, y, R - 7, '#a8b8c8'); pxRing(ctx, x, y, R - 8, '#5a6a7a'); }
      for (let i = 0; i < 4; i++) { const a = a0 + i * PI / 2; pxLine(ctx, x, y, x + Math.cos(a) * R, y + Math.sin(a) * R, '#6a7088'); }
      for (let i = 0; i < 12; i++) { const a = a0 + i * TAU / 12; ctx.fillStyle = (i + Math.floor(t * 3)) % 4 ? '#ffd27a' : '#7fe0ff'; ctx.fillRect(Math.round(x + Math.cos(a) * R), Math.round(y + Math.sin(a) * R), 1, 1); }
      pxDisc(ctx, x, y, 4, '#b0b8c8'); pxDisc(ctx, x, y, 2, '#ffd27a');
      ctx.fillStyle = blink ? '#ff4f6d' : '#401018'; ctx.fillRect(x, y - 6, 1, 1);
      break;
    }
    case 'yard': {
      ctx.fillStyle = '#4a4038'; ctx.fillRect(x - 26, y - 3, 52, 6);
      for (let i = -26; i < 26; i += 4) { pxLine(ctx, x + i, y - 3, x + i + 4, y + 3, '#7a6a58'); }
      ctx.fillStyle = '#8a7a60'; ctx.fillRect(x - 18, y - 16, 4, 13); ctx.fillRect(x + 12, y - 14, 4, 11); ctx.fillRect(x - 4, y + 3, 4, 12);
      ctx.fillStyle = '#c8a050'; ctx.fillRect(x - 22, y - 17, 12, 2); ctx.fillRect(x + 10, y - 15, 10, 2);
      ctx.fillStyle = '#5a6a78'; ctx.fillRect(x - 6, y - 8, 12, 5);
      ctx.fillStyle = blink ? '#ffd27a' : '#806020'; ctx.fillRect(x - 25, y - 1, 2, 2); ctx.fillRect(x + 23, y - 1, 2, 2);
      ctx.fillStyle = '#ffd27a'; for (let i = -3; i < 6; i += 2) ctx.fillRect(x + i, y - 6, 1, 1);
      break;
    }
    case 'spindle': {
      ctx.fillStyle = '#6a5a7a'; ctx.fillRect(x - 2, y - 28, 4, 56);
      for (let i = -24; i <= 24; i += 12) { ctx.fillStyle = '#9a8ab0'; ctx.fillRect(x - 7, y + i - 3, 14, 6); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x - 5, y + i - 1, 2, 1); ctx.fillRect(x + 2, y + i, 2, 1); }
      ctx.fillStyle = '#d68cff'; ctx.fillRect(x - 1, y - 31, 2, 3);
      ctx.fillStyle = blink ? '#ff7aff' : '#401040'; ctx.fillRect(x - 1, y + 29, 2, 2);
      break;
    }
    case 'den': case 'rock': {
      const r = mkRng(style === 'den' ? 7 : 11);
      pxDisc(ctx, x, y, 18, '#3a3030'); pxDisc(ctx, x - 3, y - 3, 14, '#4a3e38');
      for (let i = 0; i < 10; i++) { pxDisc(ctx, x + (r() - 0.5) * 26, y + (r() - 0.5) * 26, 1 + Math.floor(r() * 3), '#2a2220'); }
      ctx.fillStyle = '#5a5050'; ctx.fillRect(x + 12, y - 2, 14, 4); ctx.fillRect(x - 26, y + 3, 10, 3);
      for (let i = 0; i < 14; i++) { ctx.fillStyle = (i + Math.floor(t * 2)) % 5 ? (style === 'den' ? '#ff7a3a' : '#ffd27a') : '#7fe0ff'; ctx.fillRect(Math.round(x + (r() - 0.5) * 24), Math.round(y + (r() - 0.5) * 24), 1, 1); }
      ctx.fillStyle = blink ? '#ff4f6d' : '#401018'; ctx.fillRect(x + 25, y - 1, 2, 2);
      break;
    }
    case 'lantern': {
      const g = ctx.createRadialGradient(x, y, 2, x, y, 40);
      g.addColorStop(0, 'rgba(255,170,90,.55)'); g.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 40, y - 40, 80, 80);
      ctx.fillStyle = '#3a2a2a'; ctx.fillRect(x - 3, y - 24, 6, 48);
      ctx.fillStyle = '#5a3a2a'; ctx.fillRect(x - 12, y - 10, 24, 20);
      ctx.fillStyle = '#ffb86a'; ctx.fillRect(x - 9, y - 7, 18, 14);
      ctx.fillStyle = '#ffe0a0'; ctx.fillRect(x - 5, y - 4, 10, 8);
      ctx.fillStyle = blink ? '#ff7a3a' : '#5a2010'; ctx.fillRect(x - 1, y - 27, 2, 2);
      break;
    }
    case 'wreck': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.4 + t * 0.01);
      ctx.fillStyle = '#4a4a52'; ctx.fillRect(-30, -6, 26, 12); ctx.fillRect(4, -5, 22, 10);
      ctx.fillStyle = '#2a2a30'; ctx.fillRect(-4, -3, 8, 6);
      ctx.fillStyle = '#6a6a78'; ctx.fillRect(-28, -6, 22, 2); ctx.fillRect(6, -5, 18, 2);
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-14, -2, 4, 5); ctx.fillRect(12, 0, 5, 4);
      ctx.fillStyle = blink ? '#7fe0a8' : '#103020'; ctx.fillRect(-20, 1, 1, 1);
      ctx.restore();
      break;
    }
    case 'choir': {
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + t * 0.05, L = 20 + 10 * Math.sin(i * 1.7);
        const pulse = 0.5 + 0.5 * Math.sin(t * 2 + i);
        pxLine(ctx, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, mixCol('#2a7a7a', '#bfffef', pulse));
        pxDisc(ctx, x + Math.cos(a) * L, y + Math.sin(a) * L, 2, mixCol('#3aa', '#eff', pulse));
      }
      pxDisc(ctx, x, y, 7, '#1a4a4a'); pxDisc(ctx, x, y, 4, mixCol('#7fe0d0', '#ffffff', 0.5 + 0.5 * Math.sin(t * 3)));
      if (G && G.flags.tap && !G.flags.tapDown) { ctx.fillStyle = '#d68cff'; ctx.fillRect(x + 9, y - 2, 10, 4); pxLine(ctx, x + 19, y, x + 30, y, blink ? '#ff7aff' : '#5a2a6a'); }
      break;
    }
    case 'gate': {
      const R = Math.round(30 * s);
      pxRing(ctx, x, y, R + 2, '#2a2a3a'); pxRing(ctx, x, y, R + 1, '#6a6a88'); pxRing(ctx, x, y, R, '#9a9ab8'); pxRing(ctx, x, y, R - 1, '#5a5a78');
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.fillStyle = '#c8c8e0'; ctx.fillRect(Math.round(x + Math.cos(a) * (R + 1)) - 1, Math.round(y + Math.sin(a) * (R + 1)) - 1, 3, 3); }
      const n = 40;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + t * 0.8, rr = (R - 3) * (0.3 + 0.7 * ((i * 37 + Math.floor(t * 8)) % 10) / 10);
        ctx.fillStyle = i % 3 ? 'rgba(127,224,255,.6)' : 'rgba(214,140,255,.7)';
        ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr), 1, 1);
      }
      break;
    }
  }
}

// ---------- portraits ----------
const SKINS = ['#f5d8c8', '#f0c8a8', '#e8b898', '#d8a888', '#c89878', '#b88060', '#a8724a', '#8a5a3a', '#6b4430', '#4a2e20'];
const HAIRC = ['#1a1a24', '#3a2a1a', '#6a4a2a', '#c83a2a', '#e8c890', '#d8d8e8', '#9a9aa8', '#2a4a8a', '#7a2a7a', '#e87a2a'];
const CLOTH = ['#1a7a7a', '#5a2a7a', '#7a4a2a', '#3a4a6a', '#8a8a3a', '#5a1a1a', '#2a5a3a', '#c8a070', '#3a3a3a', '#e0782a'];
const BGS = ['#2a3a5a', '#3a1a3a', '#1a2a4a', '#2a1a3a', '#3a2a1a', '#1a3a3a', '#2a2a1a', '#3a1a1a'];
function randPortrait(seed, human) {
  const r = mkRng(seed);
  const vosk = r() < 0.12 && !human;
  return {
    species: vosk ? 'vosk' : 'human', skin: vosk ? pick(r, ['#6a9a6a', '#5a8a9a', '#8a9a5a']) : pick(r, SKINS),
    hair: pick(r, HAIRC), style: pick(r, ['short', 'long', 'bun', 'mohawk', 'bald', 'slick', 'helmet', 'wrap', 'short', 'long']),
    beard: r() < 0.25 ? 'full' : r() < 0.15 ? 'stub' : 'none', eye: pick(r, ['#2a1a10', '#2a6a4a', '#3a5a8a', '#4a6a3a', '#5a3a1a']),
    cloth: pick(r, CLOTH), bg: pick(r, BGS), extra: pick(r, ['none', 'none', 'none', 'scar', 'earring', 'cybereye', 'eyepatch', 'visor', 'glasses'])
  };
}
function drawPortrait(cv, p, talking) {
  const ctx = cv.getContext('2d');
  const S = 32, img = ctx.createImageData(S, S), D = img.data;
  const buf = new Array(S * S).fill(null);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < S && y < S && c) buf[y * S + x] = c; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < S && y < S) ? buf[y * S + x] : null;
  // background with dithered vignette
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = (y / S) * 0.5 + (((x + y) & 1) ? 0.05 : 0);
    set(x, y, shade(p.bg, -v * 0.6 + 0.1));
  }
  const skin = p.skin, skD = shade(skin, -0.22), skL = shade(skin, 0.15);
  const vosk = p.species === 'vosk';
  // shoulders
  for (let y = 25; y < S; y++) for (let x = 3; x < 29; x++) {
    const edge = Math.abs(x - 16) > 11 - (y - 25) * 0.7 ? false : true;
    if (Math.abs(x - 16) <= 8 + (y - 25) * 1.6) set(x, y, x > 19 ? shade(p.cloth, -0.25) : p.cloth);
    void edge;
  }
  for (let x = 13; x <= 19; x++) set(x, 25, shade(p.cloth, 0.25));
  // neck
  for (let y = 21; y < 26; y++) for (let x = 13; x <= 18; x++) set(x, y, x > 16 ? skD : skin);
  // head
  const hx = 16, hy = 14, rx = vosk ? 8 : 7, ry = vosk ? 10 : 9;
  const inHead = (x, y) => ((x - hx + 0.5) / rx) ** 2 + ((y - hy + 0.5) / ry) ** 2 <= 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (inHead(x, y)) set(x, y, x >= 19 ? skD : x <= 11 ? skL : skin);
  if (vosk) { for (let y = 4; y < 12; y += 2) for (let x = 12; x < 21; x++) if (inHead(x, y)) set(x, y, shade(skin, -0.3)); }
  // ears
  if (!vosk) { set(8, 14, skD); set(8, 15, skD); set(24, 14, skD); set(24, 15, skD); }
  // hair
  const H = p.hair, HD = shade(H || '#000', -0.3);
  if (!vosk) switch (p.style) {
    case 'short': for (let y = 4; y < 10; y++) for (let x = 8; x < 25; x++) if (inHead(x, y + 1) || (y < 9 && inHead(x, y + 2))) set(x, y, y < 6 ? shade(H, 0.15) : H); for (let y = 10; y < 13; y++) { set(9, y, H); set(23, y, HD); } break;
    case 'long': for (let y = 3; y < 10; y++) for (let x = 7; x < 26; x++) if (inHead(x, y + 1) || inHead(x, y + 2)) set(x, y, H); for (let y = 10; y < 26; y++) { set(7, y, H); set(8, y, H); set(24, y, HD); set(25, y, HD); } break;
    case 'bun': for (let y = 4; y < 10; y++) for (let x = 8; x < 25; x++) if (inHead(x, y + 1)) set(x, y, H); for (let y = 0; y < 5; y++) for (let x = 13; x < 20; x++) if ((x - 16) ** 2 + (y - 2.5) ** 2 < 9) set(x, y, HD); break;
    case 'mohawk': for (let y = 1; y < 9; y++) for (let x = 14; x < 19; x++) set(x, y, y < 3 ? shade(H, 0.2) : H); for (let y = 6; y < 12; y++) { set(9, y, shade(skin, -0.1)); set(23, y, shade(skin, -0.3)); } break;
    case 'slick': for (let y = 4; y < 10; y++) for (let x = 8; x < 25; x++) if (inHead(x, y + 1)) set(x, y, (x + y) % 4 === 0 ? shade(H, 0.3) : H); for (let y = 9; y < 12; y++) set(23, y, H); break;
    case 'helmet': for (let y = 2; y < 11; y++) for (let x = 6; x < 27; x++) if (inHead(x, y + 1) || inHead(x, y + 3)) set(x, y, y === 9 || y === 10 ? '#3a3a3a' : x > 19 ? '#6a6a78' : '#9a9aa8'); set(10, 5, '#ffffff'); break;
    case 'wrap': for (let y = 3; y < 11; y++) for (let x = 7; x < 26; x++) if (inHead(x, y + 1) || inHead(x, y + 2)) set(x, y, (y % 3) ? H : shade(H, -0.2)); for (let y = 11; y < 24; y++) { set(7, y, H); set(25, y, HD); } break;
    case 'bald': set(12, 6, skL); set(13, 6, skL); break;
  }
  // eyes
  const ey = 14;
  const eyeW = vosk ? '#ffd23a' : '#f0f0f0';
  set(11, ey, eyeW); set(12, ey, p.eye); set(19, ey, p.eye); set(20, ey, eyeW);
  if (vosk) { set(11, ey - 1, p.eye); set(12, ey - 1, eyeW); set(19, ey - 1, eyeW); set(20, ey - 1, p.eye); }
  // brows
  if (!vosk) { const bc = p.style === 'bald' ? shade(skin, -0.4) : shade(H || '#333', -0.2); set(10, 12, bc); set(11, 12, bc); set(12, 12, bc); set(19, 12, bc); set(20, 12, bc); set(21, 12, bc); }
  // nose & mouth
  set(16, 16, skD); set(16, 17, skD); set(15, 17, shade(skin, -0.1));
  const mc = vosk ? shade(skin, -0.45) : shade(skin, -0.35);
  if (talking) { set(14, 19, mc); set(15, 19, '#3a1010'); set(16, 19, '#3a1010'); set(17, 19, mc); set(15, 20, mc); set(16, 20, mc); }
  else { for (let x = 14; x <= 18; x++) set(x, 19, mc); }
  // beard
  if (p.beard === 'full') for (let y = 17; y < 24; y++) for (let x = 9; x < 24; x++) if (inHead(x, y) && !(y === 19 && x >= 14 && x <= 18)) set(x, y, (x + y) % 3 ? H : shade(H, -0.2));
  if (p.beard === 'stub') for (let y = 18; y < 23; y++) for (let x = 10; x < 23; x++) if (inHead(x, y) && (x + y) % 2 && y !== 19) set(x, y, shade(skin, -0.3));
  // extras
  switch (p.extra) {
    case 'scar': set(21, 11, '#c86a6a'); set(21, 12, '#c86a6a'); set(20, 13, '#c86a6a'); set(21, 16, '#c86a6a'); break;
    case 'earring': set(24, 16, '#ffd166'); set(24, 17, '#ffd166'); break;
    case 'cybereye': set(19, ey, '#ff2a2a'); set(20, ey, '#ff9a9a'); set(18, 13, '#8a8a9a'); set(21, 13, '#8a8a9a'); set(18, 15, '#8a8a9a'); set(21, 15, '#8a8a9a'); set(22, 14, '#5a5a6a'); break;
    case 'eyepatch': for (let x = 10; x <= 13; x++) set(x, ey, '#101010'); set(11, ey - 1, '#101010'); set(12, ey + 1, '#101010'); for (let x = 8; x < 25; x++) if (x < 10 || x > 13) set(x, 11 + Math.round((x - 8) * 0.0), x % 2 ? '#202020' : null); break;
    case 'visor': for (let x = 9; x <= 23; x++) { set(x, ey, '#7fe0ff'); set(x, ey - 1, '#3a8aa8'); } break;
    case 'glasses': [10, 11, 12, 13].forEach(x => { set(x, ey - 1, '#d0d0e0'); set(x, ey + 1, '#d0d0e0'); }); [18, 19, 20, 21].forEach(x => { set(x, ey - 1, '#d0d0e0'); set(x, ey + 1, '#d0d0e0'); }); set(14, ey, '#d0d0e0'); set(15, ey, '#d0d0e0'); set(16, ey, '#d0d0e0'); set(17, ey, '#d0d0e0'); break;
    case 'monocle': set(18, ey - 1, '#ffd166'); set(21, ey - 1, '#ffd166'); set(18, ey + 1, '#ffd166'); set(21, ey + 1, '#ffd166'); set(22, ey + 2, '#ffd166'); set(22, ey + 4, '#ffd166'); break;
  }
  // outline: darken background pixels touching the head/body
  const out = buf.slice();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inHead(x, y)) {
      if (inHead(x + 1, y) || inHead(x - 1, y) || inHead(x, y + 1) || inHead(x, y - 1)) {
        const c = get(x, y);
        if (c === shade(p.bg, -((y / S) * 0.5 + (((x + y) & 1) ? 0.05 : 0)) * 0.6 + 0.1)) out[y * S + x] = '#0a0610';
      }
    }
  }
  for (let i = 0; i < S * S; i++) {
    const c = hexRgb(out[i] || '#000');
    let [r, g, b] = c;
    if (p.static && ((i * 7 + Math.floor(Date.now() / 120)) % 11 === 0)) { r = g = b = 200; }
    if (p.static && Math.floor(i / S) % 2 === 0) { r *= 0.7; g *= 0.85; b *= 0.85; }
    D[i * 4] = r; D[i * 4 + 1] = g; D[i * 4 + 2] = b; D[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- docked scene backdrop (160x72) ----------
function drawScene(cv, loc, t) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.imageSmoothingEnabled = false;
  const sys = SYSTEMS[loc.sys], col = sys.col || { sky: '#000', ground: '#333', atm: '#88f', city: '#ffd27a', haze: '#ccc', sea: '#246' };
  const r = mkRng(hashStr(loc.id));
  if (loc.type === 'port') {
    for (let y = 0; y < H; y++) { ctx.fillStyle = mixCol(shade(col.sky, -0.3), col.haze, y / H); ctx.fillRect(0, y, W, 1); }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(255,255,255,.35)'; const cx = (r() * W + t * 3 * (i % 2 ? 1 : 0.6)) % (W + 30) - 15; ctx.fillRect(Math.round(cx), Math.round(6 + r() * 18), 14 + Math.floor(r() * 10), 2); }
    ctx.fillStyle = shade(col.ground, -0.2); for (let x = 0; x < W; x++) { const h = 10 + Math.sin(x * 0.05 + 1) * 4 + Math.sin(x * 0.13) * 2; ctx.fillRect(x, H - 22 - h, 1, h + 22); }
    for (let i = 0; i < 30; i++) { const bx = Math.floor(r() * W), bw = 4 + Math.floor(r() * 9), bh = 8 + Math.floor(r() * 28); ctx.fillStyle = shade('#2a2a3a', r() * 0.2); ctx.fillRect(bx, H - 16 - bh, bw, bh); ctx.fillStyle = col.city; for (let wy = H - 14 - bh; wy < H - 18; wy += 3) for (let wx = bx + 1; wx < bx + bw - 1; wx += 2) if (r() < 0.4) ctx.fillRect(wx, wy, 1, 1); }
    ctx.fillStyle = '#3a3a44'; ctx.fillRect(0, H - 16, W, 16); ctx.fillStyle = '#5a5a66'; ctx.fillRect(W / 2 - 40, H - 17, 80, 3);
    ctx.fillStyle = (Math.floor(t * 2) % 2) ? '#ff4f6d' : '#ffd166'; ctx.fillRect(W / 2 - 40, H - 18, 2, 1); ctx.fillRect(W / 2 + 38, H - 18, 2, 1);
    const sp = sprite(G.ship.hull, HULL_PAL[G.ship.hull]);
    ctx.save(); ctx.translate(W / 2, H - 18 - sp.width / 2); ctx.rotate(-PI / 2); ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
  } else {
    ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { ctx.fillStyle = r() < 0.2 ? '#ffd' : '#889'; ctx.fillRect(Math.floor(r() * W), Math.floor(r() * 40), 1, 1); }
    if (sys.kind === 'planet') { pxDisc(ctx, W * 0.35, 150, 120, col.ground); pxDisc(ctx, W * 0.35 - 5, 152, 118, shade(col.ground, 0.1)); ctx.fillStyle = col.atm; for (let a = 0; a < 600; a++) { const ang = PI + a / 600 * PI; ctx.fillRect(Math.round(W * 0.35 + Math.cos(ang) * 121), Math.round(150 + Math.sin(ang) * 121), 1, 1); } }
    else { const g = ctx.createRadialGradient(W * 0.6, 20, 2, W * 0.6, 20, 120); g.addColorStop(0, sys.neb || '#223'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    // interior frame
    ctx.fillStyle = '#1a1424'; ctx.fillRect(0, 0, W, 4); ctx.fillRect(0, 40, W, H - 40); ctx.fillRect(0, 0, 4, H); ctx.fillRect(W - 4, 0, 4, H);
    for (let x = 0; x < W; x += 32) ctx.fillRect(x, 0, 4, 42);
    ctx.fillStyle = '#2a2038'; ctx.fillRect(0, 42, W, 3);
    ctx.fillStyle = '#3a2a2a'; ctx.fillRect(20, 55, W - 40, 6); ctx.fillStyle = '#5a3a2a'; ctx.fillRect(20, 54, W - 40, 2);
    const glow = loc.faction === 'clans' ? '#ff7a3a' : loc.faction === 'combine' ? '#d68cff' : '#7fe0ff';
    ctx.fillStyle = glow; for (let x = 24; x < W - 20; x += 10) ctx.fillRect(x, 46, 4, 1);
    for (let i = 0; i < 10; i++) { const px = 28 + i * 28 + Math.floor(r() * 8); ctx.fillStyle = '#0c0812'; ctx.fillRect(px, 44, 6, 10); ctx.fillRect(px + 1, 40, 4, 4); }
    for (let i = 0; i < 4; i++) { ctx.fillStyle = '#4a3a2a'; ctx.fillRect(4 + i * 6, H - 10, 5, 6); }
  }
}
