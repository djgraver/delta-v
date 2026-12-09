'use strict';
// ---------- rendering (low-res pixel canvas, scaled up) ----------
const cv = $('cv');
const ctx = cv.getContext('2d', { alpha: false });
let W = 640, H = 360, PX = 2;
const FONT = '8px "Press Start 2P", monospace';
const STARS = [];
{ const r = mkRng(42); for (let i = 0; i < 420; i++) STARS.push({ u: r() * 2 - 1, v: r() * 2 - 1, b: r(), c: r() < 0.1 ? '#ffd8a8' : r() < 0.2 ? '#a8c8ff' : '#ffffff' }); }

function resize() {
  const iw = window.innerWidth, ih = window.innerHeight;
  PX = Math.max(2, Math.round(ih / 360));
  if (iw / PX < 420) PX = Math.max(1, Math.floor(iw / 420));
  W = Math.ceil(iw / PX); H = Math.ceil(ih / PX);
  cv.width = W; cv.height = H;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);
resize();

function txt(s, x, y, col, align, shadow) {
  ctx.font = FONT; ctx.textBaseline = 'top'; ctx.textAlign = align || 'left';
  x = Math.round(x); y = Math.round(y);
  if (shadow !== false) { ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1); }
  ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y);
}

// ---------- isometric camera ----------
// The flight plane (orbital plane) is a vertical "wall" seen from a camera turned 45 degrees and
// raised 20 degrees (lower than classic isometric). u = along the horizon, v = up (radial), z = depth (toward viewer +).
const ISO_Y = -PI / 4, ISO_E = 20 * PI / 180;
const cY = Math.cos(ISO_Y), sY = Math.sin(ISO_Y), cE = Math.cos(ISO_E), sE = Math.sin(ISO_E);
const MU = [cY, sY * sE], MV = [0, -cE], MZ = [-sY, cY * sE];
const SPR_K = 1.5; // on-screen sprite magnification
let CAM = { x: 0, y: 0, psi: 0, scale: 3, cx: 320, cy: 180 };
function rot(x, y) { const dx = x - CAM.x, dy = y - CAM.y, c = Math.cos(CAM.psi), s = Math.sin(CAM.psi); return [dx * c + dy * s, -dx * s + dy * c]; }
function uvz2s(u, v, z) { return [CAM.cx + (u * MU[0] + v * MV[0] + z * MZ[0]) / CAM.scale, CAM.cy + (u * MU[1] + v * MV[1] + z * MZ[1]) / CAM.scale]; }
function w2s(x, y, z) { const [u, v] = rot(x, y); return uvz2s(u, v, z || 0); }
// screen direction (unit) of a world-plane angle
function dirS(a) { const b = a - CAM.psi, c = Math.cos(b), s = Math.sin(b); const x = c * MU[0] + s * MV[0], y = c * MU[1] + s * MV[1], m = Math.hypot(x, y) || 1; return [x / m, y / m]; }
function angS(a) { const [x, y] = dirS(a); return Math.atan2(-y, x); } // screen angle, math sense
// put the canvas transform onto the flight plane at screen point (x,y), local x along world angle a
function decal(x, y, a, k) {
  const b = a - CAM.psi, c = Math.cos(b), s = Math.sin(b);
  ctx.setTransform((c * MU[0] + s * MV[0]) * k, (c * MU[1] + s * MV[1]) * k, (s * MU[0] - c * MV[0]) * k, (s * MU[1] - c * MV[1]) * k, x, y);
}
function resetT() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
const DARK_CACHE = {};
function darkPal(pal) { const o = {}; for (const k in pal) o[k] = shade(pal[k], -0.55); o.k = '#05030a'; o.e = '#3a2010'; o.w = '#444'; return o; }
// stacked sprite: a few darker layers behind give the hull thickness
function drawShipIso(shape, pal, x, y, a, k) {
  k = k || SPR_K;
  const spr = sprite(shape, pal), dk = sprite(shape, darkPal(pal));
  const layers = [[-3, dk], [-2, dk], [-1, dk], [0, spr]];
  for (const [dz, im] of layers) {
    decal(x + MZ[0] * dz * k, y + MZ[1] * dz * k, a, k);
    ctx.drawImage(im, -im.width / 2, -im.height / 2);
  }
  resetT();
  return spr;
}
function drawSprite(spr, x, y, a, scaleUp) { // flat screen-space sprite (title screen)
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(-a);
  const k = scaleUp || 1;
  ctx.drawImage(spr, -spr.width * k / 2, -spr.height * k / 2, spr.width * k, spr.height * k);
  ctx.restore();
}
const STRUCT_CV = { a: null, b: null };
function drawStructIso(x, y, style, t, s) {
  const k = 1.15, N = 200;
  if (!STRUCT_CV.a) for (const key of ['a', 'b']) { const c = document.createElement('canvas'); c.width = N; c.height = N; STRUCT_CV[key] = c; }
  const A = STRUCT_CV.a, B = STRUCT_CV.b, ax = A.getContext('2d'), bx = B.getContext('2d');
  ax.clearRect(0, 0, N, N); drawStructure(ax, N / 2, N / 2, style, t, 0, s);
  bx.globalCompositeOperation = 'copy'; bx.drawImage(A, 0, 0);
  bx.globalCompositeOperation = 'source-atop'; bx.fillStyle = 'rgba(8,4,16,.68)'; bx.fillRect(0, 0, N, N);
  bx.globalCompositeOperation = 'source-over';
  for (const dz of [-6, -4, -2]) { decal(x + MZ[0] * dz * k, y + MZ[1] * dz * k, CAM.psi, k); ctx.drawImage(B, -N / 2, -N / 2); }
  decal(x, y, CAM.psi, k); ctx.drawImage(A, -N / 2, -N / 2);
  resetT();
}
function poly(pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); }
// axis-aligned box in (u,v,z) camera space: shows top, front (+z) and left (-u) faces
function isoBox(u0, v0, z0, w, h, d, col) {
  const a = u0 - w / 2, b = u0 + w / 2, f = z0 + d / 2, k = z0 - d / 2, t = v0 + h;
  poly([uvz2s(a, t, k), uvz2s(b, t, k), uvz2s(b, t, f), uvz2s(a, t, f)], shade(col, 0.18));
  poly([uvz2s(a, v0, f), uvz2s(b, v0, f), uvz2s(b, t, f), uvz2s(a, t, f)], col);
  poly([uvz2s(a, v0, k), uvz2s(a, v0, f), uvz2s(a, t, f), uvz2s(a, t, k)], shade(col, -0.3));
}

function updateCamera(dt) {
  const P = G.ship, s = curSys();
  const r = Math.hypot(P.x, P.y);
  let psiT = s.kind === 'planet' ? Math.atan2(P.y, P.x) - PI / 2 : 0;
  const dpsi = wrapAng(psiT - R.cam.psi);
  R.cam.psi += Math.abs(dpsi) > 0.6 ? dpsi : dpsi * Math.min(1, dt * 3);
  let sc;
  if (s.kind === 'planet') sc = clamp((r - s.R) / 110, 1.5, 9000); else sc = 3;
  if (P.grounded) sc = 1.5;
  let fit = 0;
  for (const sh of R.ships) if (sh.side === 'E' && !sh.dead) { const d = Math.hypot(sh.x - P.x, sh.y - P.y); if (d < 15000) fit = Math.max(fit, Math.min(d, 2200)); }
  const T = targetState();
  if (T) { const d = Math.hypot(T.x - P.x, T.y - P.y); if (d < 25000 && (!T.ship || T.ship.side !== 'E')) fit = Math.max(fit, d); }
  if (fit) sc = Math.min(sc, Math.max(1.5, fit * 2.4 / Math.min(W, H)));
  if (fit && s.kind !== 'planet') sc = Math.max(1.5, fit * 2.4 / Math.min(W, H));
  if (fit && s.kind === 'planet' && R.hostNear) sc = Math.max(1.5, fit * 2.4 / Math.min(W, H));
  if (!R.settings.autoZoom) sc = 3;
  sc *= R.cam.zoomMul;
  R.cam.scale = Math.exp(lerp(Math.log(R.cam.scale), Math.log(sc), Math.min(1, dt * 2.5)));
}

// ---------- flight view ----------
function renderFlight(cam) {
  const s = curSys(), P = G.ship;
  const sh0 = R.cam.shake ? R.cam.shake * cam.scale : 0;
  CAM = { x: cam.x + (Math.random() - 0.5) * sh0, y: cam.y + (Math.random() - 0.5) * sh0, psi: cam.psi, scale: cam.scale, cx: W / 2, cy: H * 0.52 };
  resetT();
  let skyK = 0;
  if (s.kind === 'planet') skyK = Math.pow(clamp(rhoAt(s, Math.hypot(CAM.x, CAM.y) - s.R) / s.rho0, 0, 1), 0.35);
  ctx.fillStyle = s.kind === 'planet' ? mixCol('#02010a', s.col.sky, skyK) : '#03020a';
  ctx.fillRect(0, 0, W, H);
  if (s.kind === 'planet' && skyK > 0.05) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, s.col.haze + Math.round(skyK * 160).toString(16).padStart(2, '0'));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (s.kind === 'deep') drawNebula(s);
  const starA = 1 - skyK * 1.6;
  if (starA > 0) {
    const c = Math.cos(CAM.psi), sn = Math.sin(CAM.psi), D = Math.hypot(W, H) * 0.6;
    for (const st of STARS) {
      const u = st.u, v = st.v;
      const x = W / 2 + (u * c + v * sn) * D, y = H / 2 - (-u * sn + v * c) * D;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      ctx.fillStyle = st.c; ctx.globalAlpha = clamp(starA, 0, 1) * (0.35 + st.b * 0.65);
      ctx.fillRect(Math.floor(x), Math.floor(y), st.b > 0.93 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  if (s.kind === 'planet') drawPlanet(s);
  // structures
  for (const l of s.locs) {
    if (l.type === 'port') continue;
    const st = locState(l), [x, y] = w2s(st.x, st.y);
    if (x < -90 || y < -90 || x > W + 90 || y > H + 90) continue;
    drawStructIso(x, y, l.type === 'gate' ? 'gate' : l.style, R.t, 1);
    txt(l.name.toUpperCase(), x, y + (l.type === 'gate' ? 36 : 32), l.type === 'gate' ? '#bfa8ff' : '#ffd27a', 'center');
  }
  // rocks (far to near)
  const rocks = [];
  for (const rk of R.rocks) { const [x, y] = w2s(rk.x, rk.y), rr = clamp(rk.rad / CAM.scale, 1.5, 70); if (x < -rr * 2 || y < -rr * 2 || x > W + rr * 2 || y > H + rr * 2) continue; rocks.push([rk, rr]); }
  for (const [rk, rr] of rocks) drawRock(rk, rr);
  // pods
  for (const p of R.pods) { const [x, y] = w2s(p.x, p.y); if (x < 0 || y < 0 || x > W || y > H) continue; isoPod(x, y, p.cr ? '#ffd166' : '#7fe0a8'); }
  // ground shadow under the player when low
  if (s.kind === 'planet' && R.mode !== 'dead') {
    const th = Math.atan2(P.y, P.x), gr = s.R + terrainH(s, th), agl = Math.hypot(P.x, P.y) - gr;
    if (agl < 1500 && agl > 0) { const [gx, gy] = w2s(gr * Math.cos(th), gr * Math.sin(th)); const w = Math.round(10 * (1 - agl / 1500)) + 4; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(Math.round(gx - w), Math.round(gy - 1), w * 2, 3); }
  }
  // particles
  for (const p of R.parts) {
    const [x, y] = w2s(p.x, p.y);
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col;
    if (p.ring) pxRing(ctx, x, y, 2 + (1 - p.life / p.max) * 5, p.col, 2);
    else ctx.fillRect(Math.floor(x), Math.floor(y), p.sz, p.sz);
  }
  ctx.globalAlpha = 1;
  for (const b of R.bolts) {
    const [x, y] = w2s(b.x, b.y), [x2, y2] = w2s(b.x - b.vx * 0.012, b.y - b.vy * 0.012);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    pxLine(ctx, x, y, x2, y2, b.col);
  }
  for (const m of R.missiles) { const [x, y] = w2s(m.x, m.y); drawShipIso('missile', { b: '#d0d0d0' }, x, y, m.ang, 1.2); }
  // ships
  const T = targetState();
  for (const sh of R.ships) {
    const [x, y] = w2s(sh.x, sh.y);
    if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
    const pal = sh.kind === 'ilsa' ? HULL_PAL.wren : sh.side === 'P' ? TEAM_PAL[sh.faction] || TEAM_PAL.ally : TEAM_PAL[sh.faction] || TEAM_PAL.raiders;
    drawShipIso(ENEMY[sh.kind].sprite, pal, x, y, sh.ang, ENEMY[sh.kind].big ? SPR_K * 1.3 : SPR_K);
    if (sh.shT < 0.25 && sh.sh > 0) pxRing(ctx, x, y, ENEMY[sh.kind].big ? 22 : 12, 'rgba(127,224,255,.8)', 1.5);
    const isT = T && T.ship === sh;
    const col = sh.side === 'E' ? '#ff4f6d' : sh.side === 'P' ? '#7fe0a8' : '#cfcfcf';
    if (isT || sh.side === 'E') {
      const w = 16; ctx.fillStyle = '#000'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 17), w, 3);
      ctx.fillStyle = '#7fe0ff'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 17), Math.round(w * sh.sh / sh.maxSh), 1);
      ctx.fillStyle = col; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 16), Math.round(w * sh.hp / sh.maxHp), 1);
    }
    if (isT) { corners(x, y, 13, '#ffd166'); txt(sh.name.toUpperCase(), x, y + 14, '#ffd166', 'center'); }
    else if ((sh.kind === 'ilsa' || sh.side === 'N') && CAM.scale < 40) txt(sh.name.toUpperCase(), x, y + 12, col, 'center');
  }
  // player
  if (R.mode !== 'dead') {
    const [x, y] = w2s(P.x, P.y);
    const spr = sprite(P.hull, HULL_PAL[P.hull]);
    if (R.eng.level > 0.05 && R.eng.thrust > 0) { // flame on the plane, behind the hull
      const L = 4 + R.eng.level * 6 * (R.eng.mode === 'pulse' ? (R.eng.pulse > 0.6 ? 1.6 : 0.4) : 1) + Math.random() * 2;
      const fc = R.eng.mode === 'jet' ? '#ffd166' : R.eng.mode === 'pulse' ? '#bfefff' : '#ff9aff';
      decal(x, y, P.ang, SPR_K); ctx.fillStyle = fc; ctx.fillRect(-spr.width / 2 - L, -1, L, 2); ctx.fillStyle = '#fff'; ctx.fillRect(-spr.width / 2 - L * 0.4, -0.5, L * 0.4, 1); resetT();
    }
    drawShipIso(P.hull, HULL_PAL[P.hull], x, y, P.ang);
    if (P.shT < 0.25 && P.sh > 0) pxRing(ctx, x, y, 13, 'rgba(127,224,255,.85)', 1.5);
    if (P.heat > 0.25) {
      const [vx, vy] = dirS(Math.atan2(P.vy, P.vx));
      const va = Math.atan2(vy, vx);
      for (let i = 0; i < 10 * Math.min(P.heat, 2); i++) {
        const a = va + (Math.random() - 0.5) * 2.2, d = 9 + Math.random() * 5;
        ctx.fillStyle = pick(Math.random, P.heat > 1 ? ['#ffffff', '#ffd166', '#ff4f6d'] : ['#ff9a3a', '#ffd166', '#ff6b4a']);
        ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1 + (Math.random() < 0.3), 1);
      }
    }
    drawMarkers(x, y);
  }
  // off-screen target indicator
  if (T) {
    const [tx, ty] = w2s(T.x, T.y);
    if (tx < 8 || ty < 8 || tx > W - 8 || ty > H - 8) {
      const a = Math.atan2(ty - CAM.cy, tx - CAM.cx), m = 18;
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-9), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-9));
      const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
      pxLine(ctx, ax, ay, ax - Math.cos(a + 0.5) * 7, ay - Math.sin(a + 0.5) * 7, '#ffd166');
      pxLine(ctx, ax, ay, ax - Math.cos(a - 0.5) * 7, ay - Math.sin(a - 0.5) * 7, '#ffd166');
      txt(fmtDist(Math.hypot(T.x - P.x, T.y - P.y)), ax - Math.cos(a) * 22, ay - Math.sin(a) * 22 - 4, '#ffd166', 'center');
    } else if (!T.ship && !(T.loc && T.loc.type === 'port')) corners(tx, ty, 28, 'rgba(255,209,102,.7)');
  }
}
function isoPod(x, y, col) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#120c1a'; ctx.fillRect(x - 3, y - 3, 6, 6);
  ctx.fillStyle = shade(col, -0.4); ctx.fillRect(x - 2, y - 1, 4, 3);
  ctx.fillStyle = col; ctx.fillRect(x - 1, y - 2, 4, 2);
  if ((R.t * 3 | 0) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(x, y - 4, 1, 1); }
}
function corners(x, y, r, col) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = col;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.fillRect(x + sx * r - (sx > 0 ? 3 : 0), y + sy * r, 4, 1); ctx.fillRect(x + sx * r, y + sy * r - (sy > 0 ? 3 : 0), 1, 4); }
}
function drawMarkers(x, y) {
  const P = G.ship;
  if (P.grounded) return;
  const v = Math.hypot(P.vx, P.vy);
  if (v > 1) {
    const [dx, dy] = dirS(Math.atan2(P.vy, P.vx)), r = 28;
    const px = x + dx * r, py = y + dy * r;
    pxRing(ctx, px, py, 3, '#7fe0a8'); ctx.fillStyle = '#7fe0a8'; ctx.fillRect(Math.round(px) - 6, Math.round(py), 3, 1); ctx.fillRect(Math.round(px) + 4, Math.round(py), 3, 1); ctx.fillRect(Math.round(px), Math.round(py) - 6, 1, 3);
    const rx = x - dx * r, ry = y - dy * r;
    pxLine(ctx, rx - 3, ry - 3, rx + 3, ry + 3, '#7fe0a8'); pxLine(ctx, rx - 3, ry + 3, rx + 3, ry - 3, '#7fe0a8');
  }
  const T = targetState();
  if (T) {
    const d = Math.hypot(T.x - P.x, T.y - P.y);
    const [tx, ty] = dirS(Math.atan2(T.y - P.y, T.x - P.x));
    ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x + tx * 36) - 1, Math.round(y + ty * 36) - 1, 3, 3);
    if (d < 80000) {
      const rvx = P.vx - T.vx, rvy = P.vy - T.vy;
      if (Math.hypot(rvx, rvy) > 0.3) {
        const [qx, qy] = dirS(Math.atan2(rvy, rvx));
        pxRing(ctx, x + qx * 21, y + qy * 21, 2, '#ff7aff'); ctx.fillStyle = '#ff7aff'; ctx.fillRect(Math.round(x + qx * 21), Math.round(y + qy * 21) - 5, 1, 2);
      }
    }
  }
  const [hx, hy] = dirS(P.ang);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x + hx * 17), Math.round(y + hy * 17), 1, 1);
}
function drawRock(rk, rr) {
  const r = mkRng(rk.seed), n = 9, ks = [];
  for (let i = 0; i < n; i++) ks.push(0.7 + r() * 0.35);
  const [u0, v0] = rot(rk.x, rk.y);
  const R0 = rk.rad, spin = rk.rot + R.t * rk.spin * 0.1;
  const layer = (z, f, col) => {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + spin; pts.push(uvz2s(u0 + Math.cos(a) * R0 * ks[i] * f, v0 + Math.sin(a) * R0 * ks[i] * f, z)); }
    poly(pts, col);
  };
  layer(-R0 * 0.55, 0.75, '#2a221e'); layer(-R0 * 0.25, 0.95, '#3a3029'); layer(0, 1, '#4a3e36'); layer(R0 * 0.3, 0.8, '#5e4e42'); layer(R0 * 0.55, 0.45, '#6e5c4c');
}
let NEB = null;
function drawNebula(s) {
  if (!NEB || NEB.id !== s.id || NEB.w !== W || NEB.h !== H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const r = mkRng(hashStr(s.id));
    for (let i = 0; i < 7; i++) {
      const gx = r() * W, gy = r() * H, gr = 60 + r() * 200;
      const g = x.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, s.neb + 'aa'); g.addColorStop(1, s.neb + '00');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    const id = x.getImageData(0, 0, W, H), d = id.data;
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) { const i = (yy * W + xx) * 4; const q = ((xx & 1) ^ (yy & 1)) ? 10 : -10; for (let k = 0; k < 3; k++) d[i + k] = clamp(Math.round((d[i + k] + q) / 24) * 24, 0, 255); }
    x.putImageData(id, 0, 0);
    NEB = { id: s.id, c, w: W, h: H };
  }
  ctx.drawImage(NEB.c, 0, 0);
}
let DITHER = {};
function ditherPat(a, b) {
  const k = a + b; if (DITHER[k]) return DITHER[k];
  const c = document.createElement('canvas'); c.width = 4; c.height = 4; const x = c.getContext('2d');
  x.fillStyle = a; x.fillRect(0, 0, 4, 4); x.fillStyle = b; x.fillRect(0, 0, 1, 1); x.fillRect(2, 2, 1, 1); x.fillRect(2, 0, 1, 1); x.fillRect(0, 2, 1, 1);
  return DITHER[k] = ctx.createPattern(c, 'repeat');
}
function surfCol(s, raw, h) {
  if (s.sea && raw < 0) return s.col.sea;
  const k = h / (s.tAmp * 1.1);
  if (k > 0.85) return s.col.snow;
  if (k > 0.5) return s.col.rock;
  return k > 0.2 ? s.col.ground2 : s.col.ground;
}

// ---------- planets: pixel globe when far, terrain diorama when near ----------
let GLOBE = null;
// Renders only the part of the globe that is on screen, at a chunky pixel size, into a cached canvas.
function drawGlobe(s) {
  const [cx, cy] = w2s(0, 0), rp = s.R / CAM.scale;
  const ra = rp + Math.max(4, s.atmTop * 0.9 / CAM.scale);
  if (cx + ra < 0 || cx - ra > W || cy + ra < 0 || cy - ra > H) return;
  const blk = rp * 2 < 150 ? 1 : rp * 2 < 400 ? 2 : 3; // screen px per texel
  const x0 = Math.max(0, Math.floor(cx - ra)), y0 = Math.max(0, Math.floor(cy - ra)), x1 = Math.min(W, Math.ceil(cx + ra)), y1 = Math.min(H, Math.ceil(cy + ra));
  if (x1 <= x0 || y1 <= y0) return;
  const now = performance.now(), G0 = GLOBE;
  const fresh = G0 && G0.id === s.id && Math.abs(G0.rp / rp - 1) < 0.03 && Math.abs(wrapAng(G0.psi - CAM.psi)) * rp < 2 * blk &&
    G0.x0 - (cx - G0.cx) <= x0 + blk && G0.y0 - (cy - G0.cy) <= y0 + blk && G0.x1 - (cx - G0.cx) >= x1 - blk && G0.y1 - (cy - G0.cy) >= y1 - blk;
  const covered = G0 && G0.id === s.id && Math.abs(G0.rp / rp - 1) < 0.03 && G0.x0 - (cx - G0.cx) <= x0 + blk && G0.y0 - (cy - G0.cy) <= y0 + blk && G0.x1 - (cx - G0.cx) >= x1 - blk && G0.y1 - (cy - G0.cy) >= y1 - blk;
  if (!covered || (!fresh && now - G0.at > 150) || (now - G0.at > 400 && Math.abs(wrapAng(G0.psi - CAM.psi)) * rp > 0.5)) {
    const tw = Math.ceil((x1 - x0) / blk), th = Math.ceil((y1 - y0) / blk);
    const c = (G0 && G0.c.width === tw && G0.c.height === th) ? G0.c : document.createElement('canvas'); c.width = tw; c.height = th;
    const x = c.getContext('2d'), img = x.createImageData(tw, th), d = img.data;
    const L = [-0.45, 0.55, 0.7], Lm = Math.hypot(...L), cols = {}, rgb = h => cols[h] || (cols[h] = hexRgb(h));
    const [ar, ag, ab] = rgb(s.col.atm), snow = rgb(s.col.snow);
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const o = (j * tw + i) * 4;
      const X = (x0 + (i + 0.5) * blk - cx) / rp, Y = -(y0 + (j + 0.5) * blk - cy) / rp, rr = X * X + Y * Y;
      if (rr > 1) { // atmosphere halo
        const k = 1 - (Math.sqrt(rr) - 1) * rp / (ra - rp);
        if (k <= 0) { d[o + 3] = 0; continue; }
        d[o] = ar; d[o + 1] = ag; d[o + 2] = ab; d[o + 3] = Math.round(k * k * 4) / 4 * 150; continue;
      }
      const D = Math.sqrt(1 - rr);
      const Z1 = -Y * sE + D * cE, v = Y * cE + D * sE, u = X * cY + Z1 * sY, z = -X * sY + Z1 * cY;
      const lon = Math.atan2(v, u) + CAM.psi, lat = Math.asin(clamp(z, -1, 1));
      const raw = terrainRaw(s, lon + 0.5 * Math.sin(lat * 3.1 + lon * 2)) - Math.abs(lat) * s.tAmp * 0.2;
      const col = Math.abs(lat) > 1.2 ? snow : rgb(surfCol(s, raw, Math.max(raw, 0)));
      const lum = clamp((X * L[0] + Y * L[1] + D * L[2]) / Lm, 0, 1);
      const q = ((i + j) & 1) ? 0.07 : -0.07;
      const lev = Math.round(clamp(0.22 + lum * 0.95 + q, 0.12, 1.15) * 5) / 5;
      const rim = Math.pow(1 - D, 3) * 0.9;
      d[o] = clamp(col[0] * lev + ar * rim, 0, 255); d[o + 1] = clamp(col[1] * lev + ag * rim, 0, 255); d[o + 2] = clamp(col[2] * lev + ab * rim, 0, 255); d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    GLOBE = { id: s.id, rp, psi: CAM.psi, at: now, c, cx, cy, x0, y0, x1: x0 + tw * blk, y1: y0 + th * blk, blk };
  }
  const Gb = GLOBE;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(Gb.c, Math.round(Gb.x0 + cx - Gb.cx), Math.round(Gb.y0 + cy - Gb.cy), Gb.c.width * Gb.blk, Gb.c.height * Gb.blk);
}
function drawPlanet(s) {
  const D = Math.hypot(W, H) * CAM.scale;
  const camR = Math.hypot(CAM.x, CAM.y), phi = Math.atan2(CAM.y, CAM.x);
  if (D > s.R * 0.5 || camR - s.R - s.tAmp > H * CAM.scale * 0.75) { drawGlobe(s); return; }
  const span = Math.min(PI * 0.5, D / s.R * 1.3 + 0.0005), a0 = phi - span, a1 = phi + span, N = 200;
  const Dz = clamp(CAM.scale * 70, 250, 60000);
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + (a1 - a0) * i / N, raw = terrainRaw(s, a), h = terrainH(s, a), r = s.R + h;
    const [u, v] = rot(r * Math.cos(a), r * Math.sin(a));
    pts.push({ u, v, col: surfCol(s, raw, h), sea: s.sea && raw < 0 });
  }
  // top surface strips, far (large u) to near
  const order = [];
  for (let i = 0; i < N; i++) order.push(i);
  order.sort((a, b) => (pts[b].u + pts[b + 1].u) - (pts[a].u + pts[a + 1].u));
  for (const i of order) {
    const p = pts[i], q = pts[i + 1];
    const slope = (q.v - p.v) / Math.max(1, Math.abs(q.u - p.u));
    const col = p.sea ? p.col : shade(p.col, clamp(-slope * 0.6, -0.35, 0.25));
    poly([uvz2s(p.u, p.v, -Dz), uvz2s(q.u, q.v, -Dz), uvz2s(q.u, q.v, Dz), uvz2s(p.u, p.v, Dz)], col);
  }
  // back rim (haze line) and front face of the slab
  const deep = Math.max(H, W) * CAM.scale * 2;
  const earth = ditherPat(s.col.ground2, s.col.deep), water = ditherPat(shade(s.col.sea, -0.35), s.col.deep);
  for (let i = 0; i < N; i++) {
    const p = pts[i], q = pts[i + 1];
    poly([uvz2s(p.u, p.v, Dz), uvz2s(q.u, q.v, Dz), uvz2s(q.u, q.v - deep, Dz), uvz2s(p.u, p.v - deep, Dz)], p.sea ? water : earth);
  }
  ctx.fillStyle = shade(s.col.ground, 0.35);
  for (let i = 0; i < N; i++) { const p = pts[i]; const [x, y] = uvz2s(p.u, p.v, Dz); ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  if (CAM.scale < 80) drawClouds(s, a0, a1, Dz);
  if (CAM.scale < 60) for (const l of s.locs) if (l.type === 'port' && Math.abs(wrapAng(l.theta - phi)) < span) drawPort(s, l, Dz);
}
function surfUV(s, th, along) { const a = th + along / s.R, r = s.R + terrainH(s, a); return rot(r * Math.cos(a), r * Math.sin(a)); }
function drawPort(s, l, Dz) {
  const r = mkRng(hashStr(l.id + 'city'));
  const boxes = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, off = side * (200 + r() * 3200), w = 25 + r() * 60, h = 20 + r() * 180 * (1 - Math.abs(off) / 4000), d = 25 + r() * 60;
    const z = -(120 + r() * Math.min(Dz * 0.9, 2500));
    const [u, v] = surfUV(s, l.theta, off);
    boxes.push({ u, v: v - 4, z, w, h, d, col: shade('#3a3a4c', r() * 0.3 - 0.1), lit: r() });
  }
  // a few low hangars in front of the flight line
  for (let i = 0; i < 6; i++) { const off = (i - 2.5) * 900 + r() * 200, [u, v] = surfUV(s, l.theta, off); if (Math.abs(off) < 260) continue; boxes.push({ u, v: v - 4, z: 160 + r() * 300, w: 60 + r() * 50, h: 12 + r() * 14, d: 50, col: '#5a5a66', lit: 0 }); }
  const [pu, pv] = surfUV(s, l.theta, 0);
  boxes.push({ u: pu, v: pv - 6, z: 0, w: 220, h: 6, d: 180, col: '#6a6a78', pad: true });
  const [tu, tv] = surfUV(s, l.theta, -170);
  boxes.push({ u: tu, v: tv - 4, z: -60, w: 20, h: 70, d: 20, col: '#4a4a5a', tower: true });
  boxes.sort((a, b) => (-a.u + a.z) - (-b.u + b.z));
  for (const b of boxes) {
    isoBox(b.u, b.v, b.z, b.w, b.h, b.d, b.col);
    if (b.tower) isoBox(b.u, b.v + b.h, b.z, 30, 10, 30, '#3a8aa8');
    if (b.pad) {
      const blink = (R.t * 2 | 0) % 2;
      for (const du of [-100, 100]) for (const dz of [-80, 80]) { const [x, y] = uvz2s(b.u + du, b.v + b.h, dz); ctx.fillStyle = blink ? '#ff4f6d' : '#ffd166'; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 2); }
    }
    if (b.lit > 0.2 && CAM.scale < 14) { // windows on the front face
      ctx.fillStyle = s.col.city;
      const n = Math.floor(b.h / 16);
      for (let k = 1; k < n; k++) for (const fu of [-0.25, 0.15]) if (((k * 7 + fu * 10 + b.lit * 50) | 0) % 3) { const [x, y] = uvz2s(b.u + fu * b.w, b.v + k * 16, b.z + b.d / 2); ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
    }
  }
  if (CAM.scale < 25) { const [x, y] = uvz2s(pu, pv + 140, 0); txt(l.name.toUpperCase(), x, y, '#ffd27a', 'center'); }
}
function drawClouds(s, a0, a1, Dz) {
  if (s.id === 'ashfall') return;
  const slot = 0.004, i0 = Math.floor(a0 / slot), i1 = Math.ceil(a1 / slot);
  if (i1 - i0 > 400) return;
  const list = [];
  for (let i = i0; i <= i1; i++) {
    const r = mkRng(hashStr(s.id + 'c' + i));
    if (r() < 0.5) continue;
    const a = i * slot + r() * slot, h = 2500 + r() * 4500, w = 800 + r() * 2400;
    const rr = s.R + h, [u, v] = rot(rr * Math.cos(a), rr * Math.sin(a));
    const z = -(r() * Dz * 1.6) + Dz * 0.2;
    for (let k = 0; k < 3; k++) list.push({ u: u + (k - 1) * w * 0.35, v: v + (k === 1 ? 150 : 0), z: z + (r() - 0.5) * 600, w: w * (k === 1 ? 0.6 : 0.45), h: 120 + r() * 160, d: 500 + r() * 800 });
  }
  list.sort((a, b) => (-a.u + a.z) - (-b.u + b.z));
  const col = s.id === 'kessan' ? '#e8c8a0' : '#f4f8ff';
  ctx.globalAlpha = 0.85;
  for (const c of list) { const [x, y] = uvz2s(c.u, c.v, c.z); if (x < -200 || x > W + 200 || y < -100 || y > H + 100) continue; isoBox(c.u, c.v, c.z, c.w, c.h, c.d, col); }
  ctx.globalAlpha = 1;
}

// ---------- map view ----------
function mapFit() {
  const s = curSys();
  let ext = 30000;
  if (s.kind === 'planet') {
    ext = s.R * 1.5;
    const P = G.ship; ext = Math.max(ext, Math.hypot(P.x, P.y) * 1.25);
    if (R.el && R.el.e < 1) ext = Math.max(ext, R.el.ap * 1.15);
    const T = targetState(); if (T) ext = Math.max(ext, Math.hypot(T.x, T.y) * 1.15);
  }
  else { for (const rk of R.rocks) ext = Math.max(ext, Math.hypot(rk.x, rk.y) * 1.05); ext = Math.max(ext, Math.hypot(G.ship.x, G.ship.y) * 1.2); }
  R.cam.mapScale = ext * 2 / Math.min(W, H);
  R.cam.mapX = 0; R.cam.mapY = 0;
}
function m2s(x, y) { return [W / 2 + (x - R.cam.mapX) / R.cam.mapScale, H / 2 - (y - R.cam.mapY) / R.cam.mapScale]; }
let LABELS = [];
function mlabel(t, x, y, col) {
  ctx.font = FONT; const w = ctx.measureText(t).width;
  for (const dy of [0, 10, -10, 20, -20]) {
    const r = [x, y + dy, x + w, y + dy + 9];
    if (!LABELS.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) { LABELS.push(r); txt(t, x, y + dy, col); return; }
  }
}
function renderMap() {
  LABELS = [];
  const s = curSys(), P = G.ship, sc = R.cam.mapScale;
  if (!sc) mapFit();
  ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, W, H);
  // grid
  ctx.fillStyle = '#140c24';
  for (let x = (W / 2) % 32; x < W; x += 32) ctx.fillRect(Math.round(x), 0, 1, H);
  for (let y = (H / 2) % 32; y < H; y += 32) ctx.fillRect(0, Math.round(y), W, 1);
  for (const st of STARS) { if (st.b > 0.6) { ctx.fillStyle = '#3a3450'; ctx.fillRect(Math.floor((st.u + 1) / 2 * W), Math.floor((st.v + 1) / 2 * H), 1, 1); } }
  if (s.kind === 'planet') {
    const [cx, cy] = m2s(0, 0);
    ctx.fillStyle = s.col.atm; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(cx, cy, (s.R + s.atmTop) / R.cam.mapScale, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = s.col.sea !== s.col.ground ? s.col.sea : s.col.ground2; ctx.beginPath(); ctx.arc(cx, cy, s.R / R.cam.mapScale, 0, TAU); ctx.fill();
    // continents
    const rr = s.R / R.cam.mapScale;
    if (rr > 6) {
      ctx.fillStyle = s.col.ground;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) { const a = i / 180 * TAU; const raw = terrainRaw(s, a); const k = raw > 0 || !s.sea ? 1 : 0.86; const [x, y] = m2s(Math.cos(a) * s.R * k, Math.sin(a) * s.R * k); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = s.col.ground2; ctx.beginPath(); ctx.arc(cx, cy, rr * 0.6, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = s.col.atm; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(cx, cy, (s.R + s.atmTop) / R.cam.mapScale, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // station orbits
    for (const l of s.locs) {
      if (!l.r) continue;
      ctx.strokeStyle = l.type === 'gate' ? '#5a4a8a' : (FACTIONS[l.faction] || FACTIONS.neutral).col + '66';
      ctx.beginPath(); ctx.arc(cx, cy, l.r / R.cam.mapScale, 0, TAU); ctx.stroke();
    }
  }
  // rocks
  for (const rk of R.rocks) { const [x, y] = m2s(rk.x, rk.y); ctx.fillStyle = '#5a4a3a'; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(rk.rad / R.cam.mapScale)), Math.max(1, Math.round(rk.rad / R.cam.mapScale))); }
  // player orbit
  if (s.kind === 'planet' && R.el && !P.grounded) drawOrbitPath(R.el, s, '#7fe0a8', true);
  else if (s.kind === 'deep') { const [x, y] = m2s(P.x, P.y), [x2, y2] = m2s(P.x + P.vx * 120, P.y + P.vy * 120); pxLine(ctx, x, y, x2, y2, '#7fe0a8'); }
  // target orbit (ships)
  const T = targetState();
  if (T && T.ship && s.kind === 'planet') { const tel = orbitElements(T.x, T.y, T.vx, T.vy, s.mu); drawOrbitPath(tel, s, '#ff7aff', false); }
  // locations
  for (const l of s.locs) {
    const st = locState(l), [x, y] = m2s(st.x, st.y);
    const isT = R.target && R.target.id === l.id;
    const col = l.type === 'gate' ? '#bfa8ff' : (FACTIONS[l.faction] || FACTIONS.neutral).col;
    if (l.type === 'gate') { pxRing(ctx, x, y, 4, col); }
    else if (l.type === 'port') { ctx.fillStyle = col; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    else { ctx.fillStyle = '#000'; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 7, 7); ctx.fillStyle = col; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5); }
    if (isT) corners(x, y, 7, '#ffd166');
    mlabel(l.name, x + 7, y - 3, isT ? '#ffd166' : col);
  }
  // ships
  for (const sh of R.ships) {
    const d = Math.hypot(sh.x - P.x, sh.y - P.y);
    if (!G.upg.scanner && d > 50000) continue;
    const [x, y] = m2s(sh.x, sh.y); ctx.fillStyle = sh.side === 'E' ? '#ff4f6d' : sh.side === 'P' ? '#7fe0a8' : '#aaa'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
  }
  if (G.upg.scanner) for (const p of R.pods) { const [x, y] = m2s(p.x, p.y); ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  // closest approach
  if (R.ca && T) {
    const [ax, ay] = m2s(R.ca.px, R.ca.py), [bx, by] = m2s(R.ca.tx, R.ca.ty);
    pxRing(ctx, ax, ay, 3, '#ff9a3a'); pxRing(ctx, bx, by, 3, '#ff7aff');
    pxLine(ctx, ax, ay, bx, by, '#ff9a3a');
    if (R.ca.t > 3) mlabel('CA ' + fmtDist(R.ca.d) + ' in ' + fmtTime(R.ca.t), ax + 6, ay + 4, '#ff9a3a');
  }
  // player icon
  const [px, py] = m2s(P.x, P.y);
  const a = P.ang;
  ctx.fillStyle = '#fff';
  pxLine(ctx, px + Math.cos(a) * 5, py - Math.sin(a) * 5, px + Math.cos(a + 2.5) * 4, py - Math.sin(a + 2.5) * 4, '#ffffff');
  pxLine(ctx, px + Math.cos(a) * 5, py - Math.sin(a) * 5, px + Math.cos(a - 2.5) * 4, py - Math.sin(a - 2.5) * 4, '#ffffff');
  pxLine(ctx, px + Math.cos(a + 2.5) * 4, py - Math.sin(a + 2.5) * 4, px + Math.cos(a - 2.5) * 4, py - Math.sin(a - 2.5) * 4, '#ffffff');
  txt('MAP ' + s.name.toUpperCase() + '  M:CLOSE  WHEEL:ZOOM  DRAG:PAN  C:RESET', 8, H - 12, '#a89cc0', 'left');
}
function drawOrbitPath(el, s, col, labels) {
  const pts = [];
  let impact = null;
  if (el.e < 1) {
    for (let i = 0; i <= 240; i++) {
      const nu = el.nu + i / 240 * TAU;
      const [x, y, r] = posOnOrbit(el, nu);
      if (r < s.R) { impact = [x, y]; break; }
      pts.push(m2s(x, y));
    }
  } else {
    const nuMax = Math.acos(-1 / el.e) * 0.985;
    for (let i = 0; i <= 200; i++) {
      const nu = el.nu + (nuMax - el.nu) * i / 200;
      const [x, y, r] = posOnOrbit(el, nu);
      if (r < s.R) { impact = [x, y]; break; }
      if (r > s.R * 30) break;
      pts.push(m2s(x, y));
    }
  }
  ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  if (impact) { const [x, y] = m2s(impact[0], impact[1]); pxLine(ctx, x - 3, y - 3, x + 3, y + 3, '#ff4f6d'); pxLine(ctx, x - 3, y + 3, x + 3, y - 3, '#ff4f6d'); if (labels) mlabel('IMPACT', x + 5, y, '#ff4f6d'); }
  if (!labels) return;
  // Ap / Pe
  const [pex, pey] = posOnOrbit(el, 0);
  const pe = el.pe - s.R;
  if (!impact || pe > 0) { const [x, y] = m2s(pex, pey); ctx.fillStyle = '#7fe0ff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); mlabel('Pe ' + fmtDist(pe), x + 5, y - 3, pe < (s.atmTop || 0) ? '#ff9a3a' : '#7fe0ff'); }
  if (el.e < 1) { const [apx, apy] = posOnOrbit(el, PI); const [x, y] = m2s(apx, apy); ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); mlabel('Ap ' + fmtDist(el.ap - s.R), x + 5, y - 3, '#ffd166'); }
}

// ---------- transit (gate / warp) ----------
function renderTransit() {
  const tr = R.transit, k = tr.t / tr.dur;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const n = 200, r = mkRng(7);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d0 = r() * Math.max(W, H) * 0.6, sp = (0.3 + r()) * k * k * 600;
    const d = (d0 + sp) % (Math.max(W, H) * 0.7), L = 2 + sp * 0.08 * (tr.how === 'gate' ? 1 : 2);
    pxLine(ctx, W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, W / 2 + Math.cos(a) * (d + L), H / 2 + Math.sin(a) * (d + L), tr.how === 'gate' ? (i % 3 ? '#7fe0ff' : '#d68cff') : (i % 3 ? '#ffffff' : '#ffd166'));
  }
  if (tr.how === 'gate') pxRing(ctx, W / 2, H / 2, 10 + k * Math.max(W, H), '#bfefff');
  txt((tr.how === 'gate' ? 'GATE TRANSIT → ' : 'WARP FOLD → ') + SYSTEMS[tr.to].name.toUpperCase(), W / 2, H / 2 - 4, '#ffffff', 'center');
}

// ---------- title backdrop ----------
function renderTitleBg(t) {
  const s = SYSTEMS.veyra;
  const a = 0.3 + t * 0.004, r = s.R + 260000;
  const saved = G;
  if (!G) { G = { sys: 'veyra', ship: { x: 0, y: 0, vx: 0, vy: 0 }, flags: {}, upg: {} }; }
  CAM = { x: r * Math.cos(a), y: r * Math.sin(a), psi: a - PI / 2, scale: 1500, cx: W * 0.42, cy: H * 0.32 };
  ctx.fillStyle = '#02010a'; ctx.fillRect(0, 0, W, H);
  for (const st of STARS) { ctx.fillStyle = st.c; ctx.globalAlpha = 0.3 + st.b * 0.7; ctx.fillRect(Math.floor((st.u + 1) / 2 * W + t * 0.5 * st.b) % W, Math.floor((st.v + 1) / 2 * H), 1, 1); }
  ctx.globalAlpha = 1;
  CAM.psi = a * 0.2; drawGlobe(s);
  drawStructIso(W * 0.8, H * 0.2, 'ring', t, 1.3);
  const sx = W * 0.24 + Math.sin(t * 0.3) * 8, sy = H * 0.66 + Math.sin(t * 0.7) * 3;
  CAM.psi = 0; drawShipIso('wren', HULL_PAL.wren, sx, sy, 0.15, 2.2);
  decal(sx, sy, 0.15, 2.2); ctx.fillStyle = '#d68cff'; ctx.fillRect(-14, -1, 4, 2); resetT();
  G = saved;
}
