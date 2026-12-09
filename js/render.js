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

// camera transform helpers
let CAM = { x: 0, y: 0, psi: 0, scale: 3, cx: 320, cy: 180 };
function w2s(x, y) {
  const dx = x - CAM.x, dy = y - CAM.y, c = Math.cos(CAM.psi), s = Math.sin(CAM.psi);
  const rx = dx * c + dy * s, ry = -dx * s + dy * c;
  return [CAM.cx + rx / CAM.scale, CAM.cy - ry / CAM.scale];
}
function angS(a) { return a - CAM.psi; } // world angle -> screen angle (math sense)

function drawSprite(spr, x, y, a, scaleUp) {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(-a);
  const k = scaleUp || 1;
  ctx.drawImage(spr, -spr.width * k / 2, -spr.height * k / 2, spr.width * k, spr.height * k);
  ctx.restore();
}

// ---------- flight view ----------
function updateCamera(dt) {
  const P = G.ship, s = curSys();
  const r = Math.hypot(P.x, P.y);
  let psiT = s.kind === 'planet' ? Math.atan2(P.y, P.x) - PI / 2 : 0;
  R.cam.psi += wrapAng(psiT - R.cam.psi) * Math.min(1, dt * 3);
  let sc;
  if (s.kind === 'planet') sc = clamp((r - s.R) / 110, 1.5, 4000); else sc = 3;
  if (P.grounded) sc = 1.5;
  // keep nearby action in view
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

function renderFlight(cam) {
  const s = curSys(), P = G.ship;
  CAM = { x: cam.x + (R.cam.shake ? (Math.random() - 0.5) * R.cam.shake * cam.scale : 0), y: cam.y + (R.cam.shake ? (Math.random() - 0.5) * R.cam.shake * cam.scale : 0), psi: cam.psi, scale: cam.scale, cx: W / 2, cy: H / 2 };
  // sky
  let skyK = 0;
  if (s.kind === 'planet') {
    const alt = Math.hypot(CAM.x, CAM.y) - s.R;
    skyK = Math.pow(clamp(rhoAt(s, alt) / s.rho0, 0, 1), 0.35);
  }
  ctx.fillStyle = s.kind === 'planet' ? mixCol('#02010a', s.col.sky, skyK) : '#03020a';
  ctx.fillRect(0, 0, W, H);
  if (s.kind === 'planet' && skyK > 0.05) { // gradient toward horizon
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, s.col.haze + Math.round(skyK * 160).toString(16).padStart(2, '0'));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (s.kind === 'deep') drawNebula(s);
  // stars
  const starA = 1 - skyK * 1.6;
  if (starA > 0) {
    const c = Math.cos(CAM.psi), sn = Math.sin(CAM.psi), D = Math.hypot(W, H) * 0.6;
    const ox = (CAM.x * 1e-6) % 1, oy = (CAM.y * 1e-6) % 1;
    ctx.globalAlpha = clamp(starA, 0, 1);
    for (const st of STARS) {
      let u = st.u + ox * 0.1, v = st.v + oy * 0.1;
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
    if (x < -80 || y < -80 || x > W + 80 || y > H + 80) continue;
    const style = l.type === 'gate' ? 'gate' : l.style;
    drawStructure(ctx, x, y, style, R.t, 0, 1);
    txt(l.name.toUpperCase(), x, y + (l.type === 'gate' ? 36 : 30), l.type === 'gate' ? '#bfa8ff' : '#ffd27a', 'center');
  }
  // rocks
  for (const rk of R.rocks) {
    const [x, y] = w2s(rk.x, rk.y), rr = clamp(rk.rad / CAM.scale, 1.5, 60);
    if (x < -rr || y < -rr || x > W + rr || y > H + rr) continue;
    drawRock(x, y, rr, rk);
  }
  // pods
  for (const p of R.pods) { const [x, y] = w2s(p.x, p.y); if (x < 0 || y < 0 || x > W || y > H) continue; ctx.fillStyle = '#120c1a'; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5); ctx.fillStyle = p.cr ? '#ffd166' : '#7fe0a8'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); if ((R.t * 3 | 0) % 2) { ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x), Math.round(y) - 3, 1, 1); } }
  // particles
  for (const p of R.parts) {
    const [x, y] = w2s(p.x, p.y);
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.col;
    if (p.ring) { pxRing(ctx, x, y, 2 + (1 - p.life / p.max) * 5, p.col, 2); }
    else ctx.fillRect(Math.floor(x), Math.floor(y), p.sz, p.sz);
  }
  ctx.globalAlpha = 1;
  // bolts
  for (const b of R.bolts) {
    const [x, y] = w2s(b.x, b.y), [x2, y2] = w2s(b.x - (b.vx) * 0.012, b.y - (b.vy) * 0.012);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    pxLine(ctx, x, y, x2, y2, b.col);
  }
  for (const m of R.missiles) { const [x, y] = w2s(m.x, m.y); drawSprite(sprite('missile', { b: '#d0d0d0' }), x, y, angS(m.ang)); }
  // ships
  const T = targetState();
  for (const sh of R.ships) {
    const [x, y] = w2s(sh.x, sh.y);
    if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
    const pal = sh.kind === 'ilsa' ? HULL_PAL.wren : sh.side === 'P' ? TEAM_PAL[sh.faction] || TEAM_PAL.ally : TEAM_PAL[sh.faction] || TEAM_PAL.raiders;
    drawSprite(sprite(ENEMY[sh.kind].sprite, pal), x, y, angS(sh.ang));
    if (sh.shT < 0.25 && sh.sh > 0) pxRing(ctx, x, y, ENEMY[sh.kind].big ? 18 : 10, 'rgba(127,224,255,.8)', 1.5);
    const isT = T && T.ship === sh;
    const col = sh.side === 'E' ? '#ff4f6d' : sh.side === 'P' ? '#7fe0a8' : '#cfcfcf';
    if (isT || sh.side === 'E') {
      const w = 16; ctx.fillStyle = '#000'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 15), w, 3);
      ctx.fillStyle = '#7fe0ff'; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 15), Math.round(w * sh.sh / sh.maxSh), 1);
      ctx.fillStyle = col; ctx.fillRect(Math.round(x - w / 2), Math.round(y - 14), Math.round(w * sh.hp / sh.maxHp), 1);
    }
    if (isT) { corners(x, y, 12, '#ffd166'); txt(sh.name.toUpperCase(), x, y + 13, '#ffd166', 'center'); }
    else if ((sh.kind === 'ilsa' || sh.side === 'N') && CAM.scale < 40) txt(sh.name.toUpperCase(), x, y + 11, col, 'center');
  }
  // player
  if (R.mode !== 'dead') {
    const [x, y] = w2s(P.x, P.y);
    const spr = sprite(P.hull, HULL_PAL[P.hull]);
    drawSprite(spr, x, y, angS(P.ang));
    if (P.shT < 0.25 && P.sh > 0) pxRing(ctx, x, y, 11, 'rgba(127,224,255,.85)', 1.5);
    if (R.eng.level > 0.05 && R.eng.thrust > 0) { // flame
      const a = angS(P.ang) + PI, L = 4 + R.eng.level * 6 * (R.eng.mode === 'pulse' ? (R.eng.pulse > 0.6 ? 1.6 : 0.4) : 1) + Math.random() * 2;
      const fc = R.eng.mode === 'jet' ? '#ffd166' : R.eng.mode === 'pulse' ? '#bfefff' : '#ff9aff';
      pxLine(ctx, x + Math.cos(a) * (spr.width / 2), y - Math.sin(a) * (spr.width / 2), x + Math.cos(a) * (spr.width / 2 + L), y - Math.sin(a) * (spr.width / 2 + L), fc);
    }
    if (P.heat > 0.25) { // reentry plasma
      const va = angS(Math.atan2(P.vy, P.vx));
      for (let i = 0; i < 10 * Math.min(P.heat, 2); i++) {
        const a = va + (Math.random() - 0.5) * 2.2, d = 8 + Math.random() * 5;
        ctx.fillStyle = pick(Math.random, P.heat > 1 ? ['#ffffff', '#ffd166', '#ff4f6d'] : ['#ff9a3a', '#ffd166', '#ff6b4a']);
        ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y - Math.sin(a) * d), 1 + (Math.random() < 0.3), 1);
      }
    }
    drawMarkers(x, y);
  }
  // off-screen target indicator
  if (T) {
    const [tx, ty] = w2s(T.x, T.y);
    if (tx < 8 || ty < 8 || tx > W - 8 || ty > H - 8) {
      const a = Math.atan2(ty - H / 2, tx - W / 2), m = 18;
      const ex = clamp(W / 2 + Math.cos(a) * W, m, W - m), ey = clamp(H / 2 + Math.sin(a) * H, m + 10, H - m);
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-9), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-9));
      const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
      void ex; void ey;
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 5; i++) { pxLine(ctx, ax, ay, ax - Math.cos(a + 0.5) * 7, ay - Math.sin(a + 0.5) * 7, '#ffd166'); pxLine(ctx, ax, ay, ax - Math.cos(a - 0.5) * 7, ay - Math.sin(a - 0.5) * 7, '#ffd166'); }
      const d = Math.hypot(T.x - P.x, T.y - P.y);
      txt(fmtDist(d), ax - Math.cos(a) * 20, ay - Math.sin(a) * 20 - 4, '#ffd166', 'center');
    } else if (!T.ship && !(T.loc && T.loc.type === 'port')) corners(tx, ty, 26, 'rgba(255,209,102,.7)');
  }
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
    const a = angS(Math.atan2(P.vy, P.vx)), r = 26;
    const px = x + Math.cos(a) * r, py = y - Math.sin(a) * r;
    pxRing(ctx, px, py, 3, '#7fe0a8'); ctx.fillStyle = '#7fe0a8'; ctx.fillRect(Math.round(px) - 6, Math.round(py), 3, 1); ctx.fillRect(Math.round(px) + 4, Math.round(py), 3, 1); ctx.fillRect(Math.round(px), Math.round(py) - 6, 1, 3);
    const rx = x - Math.cos(a) * r, ry = y + Math.sin(a) * r;
    pxLine(ctx, rx - 3, ry - 3, rx + 3, ry + 3, '#7fe0a8'); pxLine(ctx, rx - 3, ry + 3, rx + 3, ry - 3, '#7fe0a8');
  }
  const T = targetState();
  if (T) {
    const d = Math.hypot(T.x - P.x, T.y - P.y);
    const ta = angS(Math.atan2(T.y - P.y, T.x - P.x));
    const tx = x + Math.cos(ta) * 34, ty = y - Math.sin(ta) * 34;
    ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 3);
    if (d < 80000) {
      const rvx = P.vx - T.vx, rvy = P.vy - T.vy, rv = Math.hypot(rvx, rvy);
      if (rv > 0.3) {
        const ra = angS(Math.atan2(rvy, rvx)), qx = x + Math.cos(ra) * 20, qy = y - Math.sin(ra) * 20;
        pxRing(ctx, qx, qy, 2, '#ff7aff'); ctx.fillStyle = '#ff7aff'; ctx.fillRect(Math.round(qx), Math.round(qy) - 5, 1, 2);
      }
    }
  }
  // heading tick
  const ha = angS(P.ang);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x + Math.cos(ha) * 16), Math.round(y - Math.sin(ha) * 16), 1, 1);
}
const ROCK_SHAPES = {};
function drawRock(x, y, rr, rk) {
  const r = mkRng(rk.seed), n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rk.rot + R.t * rk.spin * 0.1; const k = 0.7 + r() * 0.35; pts.push([x + Math.cos(a) * rr * k, y + Math.sin(a) * rr * k]); }
  ctx.fillStyle = '#4a3e36'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
  if (rr > 4) { ctx.fillStyle = '#6a5a4a'; ctx.beginPath(); pts.slice(0, 5).forEach((p, i) => { const q = [lerp(p[0], x, 0.3) - 1, lerp(p[1], y, 0.3) - 1]; i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); }
  if (rr > 8) { ctx.fillStyle = '#2a221e'; ctx.fillRect(Math.round(x + rr * 0.2), Math.round(y + rr * 0.1), Math.max(2, rr / 6 | 0), Math.max(2, rr / 6 | 0)); }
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
    // dither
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
function drawPlanet(s) {
  const D = Math.hypot(W, H) * CAM.scale;
  const camR = Math.hypot(CAM.x, CAM.y), phi = Math.atan2(CAM.y, CAM.x);
  const full = D > s.R * 0.6 || camR - s.R > D * 3;
  let a0, a1, N;
  if (full) { a0 = 0; a1 = TAU; N = 360; }
  else { const span = Math.min(PI, D / s.R * 1.2 + 0.0005); a0 = phi - span; a1 = phi + span; N = 260; }
  // atmosphere bands
  if (s.atmTop) {
    const bands = [[1, 0.10], [0.55, 0.12], [0.25, 0.16]];
    for (const [f, al] of bands) {
      ctx.fillStyle = s.col.atm; ctx.globalAlpha = al * (1 - clamp((Math.hypot(CAM.x, CAM.y) - s.R) / (s.atmTop * 1.2), 0, 0.7));
      if (full) { const [cx, cy] = w2s(0, 0); ctx.beginPath(); ctx.arc(cx, cy, (s.R + s.atmTop * f) / CAM.scale, 0, TAU); ctx.fill(); }
      else {
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) { const a = a0 + (a1 - a0) * i / 60, r = s.R + s.atmTop * f; const [x, y] = w2s(r * Math.cos(a), r * Math.sin(a)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        const rin = Math.max(0, s.R - D * 2);
        for (let i = 60; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 60; const [x, y] = w2s(rin * Math.cos(a), rin * Math.sin(a)); ctx.lineTo(x, y); }
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // terrain polygon
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + (a1 - a0) * i / N;
    const raw = terrainRaw(s, a), h = terrainH(s, a);
    const r = s.R + h;
    const [x, y] = w2s(r * Math.cos(a), r * Math.sin(a));
    pts.push([x, y, surfCol(s, raw, h)]);
  }
  ctx.fillStyle = ditherPat(s.col.ground2, s.col.deep);
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  if (!full) {
    const rin = Math.max(0, s.R - D * 2);
    for (let i = 8; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 8; const [x, y] = w2s(rin * Math.cos(a), rin * Math.sin(a)); ctx.lineTo(x, y); }
  }
  ctx.closePath(); ctx.fill();
  // surface strip
  const lw = clamp(Math.round(400 / CAM.scale), 2, 6);
  ctx.lineWidth = lw;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    ctx.strokeStyle = p[2]; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
  ctx.lineWidth = 1;
  if (full) { // a few continents/oceans dots for character when far away
    return;
  }
  // close-up details: clouds, cities, pads
  const alt = camR - s.R;
  if (CAM.scale < 80) drawClouds(s, a0, a1);
  if (CAM.scale < 60) for (const l of s.locs) if (l.type === 'port' && Math.abs(wrapAng(l.theta - phi)) < (a1 - a0)) drawPort(s, l);
  void alt;
}
function radialQuad(s, th, along, w, base, hgt, col) {
  // rectangle standing on the surface at angle th + along/R, width w, from base to base+hgt
  const R0 = s.R + base, a = th + along / s.R, ux = Math.cos(a), uy = Math.sin(a), tx = -uy, ty = ux;
  const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, hgt], [-w / 2, hgt]].map(([u, v]) => w2s(ux * (R0 + v) + tx * u, uy * (R0 + v) + ty * u));
  ctx.fillStyle = col; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
  return pts;
}
function drawPort(s, l) {
  const r = mkRng(hashStr(l.id + 'city'));
  const base = l.elev;
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, off = side * (180 + r() * 3200), w = 18 + r() * 50, h = 20 + r() * 160 * (1 - Math.abs(off) / 4000);
    const c = shade('#2a2a3a', r() * 0.25);
    const pts = radialQuad(s, l.theta, off, w, base - 5, h, c);
    if (CAM.scale < 12) {
      ctx.fillStyle = s.col.city;
      const n = Math.floor(h / 14);
      for (let k = 1; k < n; k++) if (r() < 0.5) { const fx = lerp(pts[0][0], pts[3][0], k / n), fy = lerp(pts[0][1], pts[3][1], k / n); const gx = lerp(pts[1][0], pts[2][0], k / n), gy = lerp(pts[1][1], pts[2][1], k / n); ctx.fillRect(Math.round(lerp(fx, gx, 0.3)), Math.round(lerp(fy, gy, 0.3)), 1, 1); ctx.fillRect(Math.round(lerp(fx, gx, 0.7)), Math.round(lerp(fy, gy, 0.7)), 1, 1); }
    }
  }
  // pad
  radialQuad(s, l.theta, 0, 220, base - 6, 6, '#5a5a66');
  radialQuad(s, l.theta, 0, 200, base, 1.5, '#8a8a96');
  const blink = (R.t * 2 | 0) % 2;
  for (const u of [-100, 100]) radialQuad(s, l.theta, u, 6, base, 6, blink ? '#ff4f6d' : '#ffd166');
  // tower
  radialQuad(s, l.theta, -150, 14, base, 60, '#4a4a5a'); radialQuad(s, l.theta, -150, 22, base + 60, 10, '#7fe0ff');
  if (CAM.scale < 25) { const [x, y] = w2s((s.R + base + 130) * Math.cos(l.theta), (s.R + base + 130) * Math.sin(l.theta)); txt(l.name.toUpperCase(), x, y, '#ffd27a', 'center'); }
}
function drawClouds(s, a0, a1) {
  if (s.id === 'ashfall') return;
  const slot = 0.004, i0 = Math.floor(a0 / slot), i1 = Math.ceil(a1 / slot);
  if (i1 - i0 > 400) return;
  ctx.fillStyle = s.id === 'kessan' ? 'rgba(240,200,160,.55)' : 'rgba(255,255,255,.7)';
  for (let i = i0; i <= i1; i++) {
    const r = mkRng(hashStr(s.id + 'c' + i));
    if (r() < 0.55) continue;
    const a = i * slot + r() * slot, h = 2500 + r() * 4500, w = 800 + r() * 2600;
    for (let k = 0; k < 4; k++) {
      const aa = a + (k - 1.5) * w / 4 / s.R, hh = h + (r() - 0.5) * 400;
      const [x, y] = w2s((s.R + hh) * Math.cos(aa), (s.R + hh) * Math.sin(aa));
      const rad = Math.max(1, (w / 5 + r() * 200) / CAM.scale);
      if (x < -rad || x > W + rad || y < -rad || y > H + rad) continue;
      const rx = Math.round(x), ry = Math.round(y), rw = Math.round(rad), rh = Math.max(1, Math.round(rad * 0.35));
      ctx.fillRect(rx - rw, ry - rh, rw * 2, rh * 2);
      ctx.fillRect(rx - Math.round(rw * 0.6), ry - rh * 2, Math.round(rw * 1.2), rh);
      ctx.fillRect(rx - Math.round(rw * 0.25), ry - rh * 3, Math.round(rw * 0.6), rh);
    }
  }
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
  const cam = { x: r * Math.cos(a), y: r * Math.sin(a), psi: a - PI / 2 - 0.0, scale: 1000 };
  CAM = { x: cam.x, y: cam.y - 0, psi: cam.psi, scale: cam.scale, cx: W / 2, cy: H * 0.2 };
  ctx.fillStyle = '#02010a'; ctx.fillRect(0, 0, W, H);
  for (const st of STARS) { ctx.fillStyle = st.c; ctx.globalAlpha = 0.3 + st.b * 0.7; ctx.fillRect(Math.floor((st.u + 1) / 2 * W + t * 0.5 * st.b) % W, Math.floor((st.v + 1) / 2 * H), 1, 1); }
  ctx.globalAlpha = 1;
  drawPlanet(s);
  drawStructure(ctx, W * 0.72, H * 0.3, 'ring', t, 0, 1.4);
  const spr = sprite('wren', HULL_PAL.wren);
  drawSprite(spr, W * 0.3 + Math.sin(t * 0.3) * 8, H * 0.42 + Math.sin(t * 0.7) * 3, 0.15, 2);
  ctx.fillStyle = '#d68cff'; ctx.fillRect(Math.round(W * 0.3 + Math.sin(t * 0.3) * 8 - 20), Math.round(H * 0.42 + Math.sin(t * 0.7) * 3 + 2), 3, 2);
  G = saved;
}
