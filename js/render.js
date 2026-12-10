'use strict';
// ---------- rendering (low-res pixel canvas, scaled up) ----------
const cv = $('cv');
const ctx = cv.getContext('2d', { alpha: false });
let W = 640, H = 360, PX = 2;
const FONT = '8px Silkscreen, monospace';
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

// ---------- 3D isometric camera ----------
// An orthographic camera that sits behind-left of the ship, raised 20 degrees above the local horizon
// (lower than classic isometric). It turns with the ship's heading and keeps "up" pointing away from the planet.
const ISO_E = 20 * PI / 180, cE = Math.cos(ISO_E), sE = Math.sin(ISO_E);
const SPR_K = 1.5;
let CAM = { p: [0, 0, 0], R: [1, 0, 0], U: [0, 0, 1], L: [0, 1, 0], up: [0, 0, 1], scale: 3, cx: 320, cy: 180 };
function camBasis(up, hd) {
  const rt = vnorm(vcross(hd, up));
  const Lh = vnorm(vsub(vmul(hd, Math.SQRT1_2), vmul(rt, Math.SQRT1_2)));
  const L = vnorm(vsub(vmul(Lh, cE), vmul(up, sE)));
  const Rv = vnorm(vcross(Lh, up));
  return { L, R: Rv, U: vcross(Rv, L), Lh };
}
function p2s(p) { const dx = p[0] - CAM.p[0], dy = p[1] - CAM.p[1], dz = p[2] - CAM.p[2]; return [CAM.cx + (dx * CAM.R[0] + dy * CAM.R[1] + dz * CAM.R[2]) / CAM.scale, CAM.cy - (dx * CAM.U[0] + dy * CAM.U[1] + dz * CAM.U[2]) / CAM.scale, dx * CAM.L[0] + dy * CAM.L[1] + dz * CAM.L[2]]; }
function w2s(x, y, z) { return p2s([x, y, z || 0]); }
function e2s(e) { return p2s([e.x, e.y, e.z || 0]); }
function svec(v) { return [vdot(v, CAM.R), -vdot(v, CAM.U)]; }
function sdir(v) { const [x, y] = svec(v), m = Math.hypot(x, y); return m < 1e-6 ? [0, 0] : [x / m, y / m]; }
function decal3(x, y, ax, ay, k) { const a = svec(ax), b = svec(ay); ctx.setTransform(a[0] * k, a[1] * k, b[0] * k, b[1] * k, x, y); }
function resetT() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
function onScr(x, y, m) { return x > -m && y > -m && x < W + m && y < H + m; }
function darkPal(pal) { const o = {}; for (const k in pal) o[k] = shade(pal[k], -0.55); o.k = '#05030a'; o.e = '#3a2010'; o.w = '#444'; return o; }
// Ships are billboards turned to the projected nose direction, with darker layers stacked beneath for depth.
function drawShip3(shape, pal, x, y, fw, top, k) {
  k = k || SPR_K;
  const spr = sprite(shape, pal), dk = sprite(shape, darkPal(pal));
  const [fx, fy] = svec(fw), fm = Math.hypot(fx, fy);
  const a = fm < 0.05 ? -PI / 2 : Math.atan2(fy, fx);
  const sq = clamp(0.6 + fm * 0.4, 0.6, 1);
  const [tx, ty] = svec(top);
  const ox = -tx, oy = -ty;
  void ox; void oy;
  for (let i = 2; i >= 0; i--) {
    const im = i ? dk : spr, dx = 0, dy = i * k * 0.8;
    ctx.setTransform(Math.cos(a) * k * sq, Math.sin(a) * k * sq, -Math.sin(a) * k, Math.cos(a) * k, x + dx, y + dy);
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
function structCanvases(style, t, s) {
  const N = 200;
  if (!STRUCT_CV.a) for (const key of ['a', 'b']) { const c = document.createElement('canvas'); c.width = N; c.height = N; STRUCT_CV[key] = c; }
  const A = STRUCT_CV.a, B = STRUCT_CV.b, ax = A.getContext('2d'), bx = B.getContext('2d');
  ax.clearRect(0, 0, N, N); drawStructure(ax, N / 2, N / 2, style, t, 0, s);
  bx.globalCompositeOperation = 'copy'; bx.drawImage(A, 0, 0);
  bx.globalCompositeOperation = 'source-atop'; bx.fillStyle = 'rgba(8,4,16,.68)'; bx.fillRect(0, 0, N, N);
  bx.globalCompositeOperation = 'source-over';
  return [A, B, N];
}
// stations stand in their orbital plane: sprite x along the orbit, sprite y toward the planet
function drawStruct3(x, y, style, t, s, ax, ay, nrm) {
  const k = 1.15, [A, B, N] = structCanvases(style, t, s), [nx, ny] = svec(nrm);
  for (const dz of [-6, -4, -2]) { decal3(x + nx * dz * k, y + ny * dz * k, ax, ay, k); ctx.drawImage(B, -N / 2, -N / 2); }
  decal3(x, y, ax, ay, k); ctx.drawImage(A, -N / 2, -N / 2);
  resetT();
}
function drawStructFlat(x, y, style, t, s) { const [A, B, N] = structCanvases(style, t, s); for (const d of [3, 2, 1]) ctx.drawImage(B, x - N / 2 + d, y - N / 2 + d * 0.6); ctx.drawImage(A, x - N / 2, y - N / 2); }
function poly(pts, fill) { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); }
// a box standing on the ground at base point b, in local frame (e = east, n = north, u = up)
const BOX_FACES = [[[0, 1, 2, 3], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
function box3(b, e, n, u, w, d, h, col, light) {
  const cs = [];
  for (const [cz] of [[0], [1]]) for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cs.push(p2s(vadd(b, vadd(vadd(vmul(e, cx * w / 2), vmul(n, cy * d / 2)), vmul(u, cz * h)))));
  for (const [idx, ln] of BOX_FACES) {
    const nw = vadd(vadd(vmul(e, ln[0]), vmul(n, ln[1])), vmul(u, ln[2]));
    if (vdot(nw, CAM.L) >= 0) continue;
    const lum = ln[2] > 0 ? 0.2 : clamp(vdot(nw, light || CAM.R) * 0.25, -0.35, 0.1) - 0.05;
    poly(idx.map(i => cs[i]), shade(col, lum));
  }
}

function updateCamera(dt) {
  const P = G.ship, s = curSys(), p = P3(P);
  const up = upAt(p);
  // camera heading follows the horizontal velocity when fast, otherwise the nose
  const v = V3(P), vh = vmad(v, up, -vdot(v, up));
  let want = vlen(vh) > 250 && !R.hostNear ? vnorm(vh) : P.hd;
  let ch = R.cam.hd || want;
  ch = vmad(ch, up, -vdot(ch, up)); ch = vlen(ch) < 1e-6 ? want : vnorm(ch);
  const a = Math.atan2(vdot(vcross(ch, want), up), vdot(ch, want));
  ch = Math.abs(a) > 2.5 && !R.cam.hd ? want : vnorm(vrot(ch, up, a * Math.min(1, dt * 1.6)));
  R.cam.hd = ch; R.cam.up = up;
  let sc;
  const agl = s.kind === 'planet' ? Math.max(0, radarAlt()) : 0;
  if (s.kind === 'planet') sc = clamp(agl / 110, 1.5, 9000); else sc = 3;
  if (P.grounded) sc = 1.5;
  let fit = 0;
  for (const sh of R.ships) if (sh.side === 'E' && !sh.dead) { const d = dist3(sh, P); if (d < 15000) fit = Math.max(fit, Math.min(d, 2200)); }
  const T = targetState();
  if (T) { const d = dist3(T, P); if (d < 25000 && (!T.ship || T.ship.side !== 'E')) fit = Math.max(fit, d); }
  if (fit) sc = Math.min(sc, Math.max(1.5, fit * 2.4 / Math.min(W, H)));
  if (fit && (s.kind !== 'planet' || R.hostNear)) sc = Math.max(1.5, fit * 2.4 / Math.min(W, H));
  if (!R.settings.autoZoom) sc = 3;
  sc *= R.cam.zoomMul;
  R.cam.scale = Math.exp(lerp(Math.log(R.cam.scale), Math.log(sc), Math.min(1, dt * 2.5)));
}

// ---------- flight view ----------
function renderFlight(cam) {
  const s = curSys(), P = G.ship;
  const sh0 = R.cam.shake ? R.cam.shake * cam.scale : 0;
  const up = R.cam.up || upAt(P3(P)), hd = R.cam.hd || P.hd;
  CAM = Object.assign({ p: vadd(cam.p, vmul(rand3(), sh0 * 0.5)), up, scale: cam.scale, cx: W / 2, cy: H * 0.42 }, camBasis(up, hd));
  resetT();
  let skyK = 0;
  const camAlt = s.kind === 'planet' ? vlen(CAM.p) - s.R : Infinity;
  if (s.kind === 'planet') skyK = Math.pow(clamp(rhoAt(s, camAlt) / s.rho0, 0, 1), 0.35);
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
    const off = Math.atan2(hd[1], hd[0]) * W * 0.5 + Math.atan2(up[2], Math.hypot(up[0], up[1])) * H * 0.5;
    for (const st of STARS) {
      const x = ((st.u + 1) / 2 * W * 1.5 + off) % (W * 1.5), y = ((st.v + 1) / 2 * H + off * 0.3) % H;
      const xx = x < 0 ? x + W * 1.5 : x, yy = y < 0 ? y + H : y;
      if (xx >= W) continue;
      ctx.fillStyle = st.c; ctx.globalAlpha = clamp(starA, 0, 1) * (0.35 + st.b * 0.65);
      ctx.fillRect(Math.floor(xx), Math.floor(yy), st.b > 0.93 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  if (s.kind === 'planet') drawPlanet(s);
  // ground shadow under the player when low
  if (s.kind === 'planet' && R.mode !== 'dead' && !P.grounded) {
    const agl = radarAlt();
    if (agl < 1500 && agl > 0) { const n = vnorm(P3(P)), gp = vmul(n, s.R + terrainH(s, n)), [gx, gy] = p2s(gp); const w = Math.round(10 * (1 - agl / 1500)) + 4; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(Math.round(gx - w), Math.round(gy - 1), w * 2, 3); }
  }
  // collect everything with a depth, paint far to near
  const list = [];
  for (const l of s.locs) {
    if (l.type === 'port') continue;
    const st = locState(l), [x, y, z] = e2s(st);
    if (!onScr(x, y, 110)) continue;
    list.push({ z, f: () => {
      let ax, ay, nrm;
      if (s.kind === 'planet') { const u = vnorm(P3(st)); ax = vnorm(V3(st)); ay = vmul(u, -1); nrm = vcross(ax, u); }
      else { ax = [1, 0, 0]; ay = [0, 0, -1]; nrm = [0, 1, 0]; }
      drawStruct3(x, y, l.type === 'gate' ? 'gate' : l.style, R.t, 1, ax, ay, nrm);
      txt(l.name.toUpperCase(), x, y + (l.type === 'gate' ? 36 : 32), l.type === 'gate' ? '#bfa8ff' : '#ffd27a', 'center');
    } });
  }
  for (const rk of R.rocks) { const [x, y, z] = e2s(rk), rr = clamp(rk.rad / CAM.scale, 1.5, 70); if (onScr(x, y, rr * 2)) list.push({ z, f: () => drawRock(rk, x, y, rr) }); }
  for (const p of R.pods) { const [x, y, z] = e2s(p); if (onScr(x, y, 4)) list.push({ z, f: () => isoPod(x, y, p.cr ? '#ffd166' : '#7fe0a8') }); }
  for (const m of R.missiles) { const [x, y, z] = e2s(m); if (onScr(x, y, 10)) list.push({ z, f: () => drawShip3('missile', { b: '#d0d0d0' }, x, y, m.f, upAt(P3(m)), 1.2) }); }
  const T = targetState();
  for (const sh of R.ships) {
    const [x, y, z] = e2s(sh);
    if (!onScr(x, y, 30)) continue;
    list.push({ z, f: () => {
      const pal = sh.kind === 'ilsa' ? HULL_PAL.wren : sh.side === 'P' ? TEAM_PAL[sh.faction] || TEAM_PAL.ally : TEAM_PAL[sh.faction] || TEAM_PAL.raiders;
      const up2 = upAt(P3(sh)), top = vcross(rightOf(sh), sh.f);
      drawShip3(ENEMY[sh.kind].sprite, pal, x, y, sh.f, vlen(top) > 0.1 ? top : up2, ENEMY[sh.kind].big ? SPR_K * 1.3 : SPR_K);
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
    } });
  }
  if (R.mode !== 'dead') {
    const [x, y, z] = e2s(P);
    list.push({ z, player: true, f: () => drawPlayer(x, y) });
  }
  list.sort((a, b) => b.z - a.z);
  for (const it of list) it.f();
  // particles and bolts on top
  for (const p of R.parts) {
    const [x, y] = e2s(p);
    if (!onScr(x, y, 10)) continue;
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col;
    if (p.ring) pxRing(ctx, x, y, 2 + (1 - p.life / p.max) * 5, p.col, 2);
    else ctx.fillRect(Math.floor(x), Math.floor(y), p.sz, p.sz);
  }
  ctx.globalAlpha = 1;
  for (const b of R.bolts) {
    const [x, y] = e2s(b), [x2, y2] = w2s(b.x - b.vx * 0.012, b.y - b.vy * 0.012, b.z - b.vz * 0.012);
    if (!onScr(x, y, 20)) continue;
    pxLine(ctx, x, y, x2, y2, b.col);
  }
  if (R.mode !== 'dead') { const [x, y] = e2s(P); drawMarkers(x, y); }
  // off-screen target indicator
  if (T) {
    const [tx, ty] = e2s(T);
    if (!onScr(tx, ty, -8)) {
      const a = Math.atan2(ty - CAM.cy, tx - CAM.cx), m = 18;
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-9), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-9));
      const ax = W / 2 + Math.cos(a) * k, ay = H / 2 + Math.sin(a) * k;
      pxLine(ctx, ax, ay, ax - Math.cos(a + 0.5) * 7, ay - Math.sin(a + 0.5) * 7, '#ffd166');
      pxLine(ctx, ax, ay, ax - Math.cos(a - 0.5) * 7, ay - Math.sin(a - 0.5) * 7, '#ffd166');
      txt(fmtDist(dist3(T, P)), ax - Math.cos(a) * 22, ay - Math.sin(a) * 22 - 4, '#ffd166', 'center');
    } else if (!T.ship && !(T.loc && T.loc.type === 'port')) corners(tx, ty, 28, 'rgba(255,209,102,.7)');
    else if (T.loc && T.loc.type === 'port' && CAM.scale > 25) { corners(tx, ty, 6, '#ffd166'); txt(T.name.toUpperCase(), tx, ty + 9, '#ffd27a', 'center'); }
  }
}
function drawPlayer(x, y) {
  const P = G.ship, fw = fwdOf(P), rt = rightOf(P), top = vcross(rt, fw);
  const spr = sprite(P.hull, HULL_PAL[P.hull]);
  if (R.eng.level > 0.05 && R.eng.thrust > 0) {
    const L = 4 + R.eng.level * 6 * (R.eng.mode === 'pulse' ? (R.eng.pulse > 0.6 ? 1.6 : 0.4) : 1) + Math.random() * 2;
    const fc = R.eng.mode === 'jet' ? '#ffd166' : R.eng.mode === 'pulse' ? '#bfefff' : '#ff9aff';
    const [fx, fy] = sdir(fw), fm = Math.hypot(...svec(fw));
    const bx = x - fx * spr.width / 2 * SPR_K * clamp(0.45 + fm * 0.55, 0.45, 1), by = y - fy * spr.width / 2 * SPR_K * clamp(0.45 + fm * 0.55, 0.45, 1);
    pxLine(ctx, bx, by, bx - fx * L * SPR_K, by - fy * L * SPR_K, fc);
    pxLine(ctx, bx, by, bx - fx * L * 0.5, by - fy * L * 0.5, '#ffffff');
  }
  drawShip3(P.hull, HULL_PAL[P.hull], x, y, fw, top);
  if (P.shT < 0.25 && P.sh > 0) pxRing(ctx, x, y, 13, 'rgba(127,224,255,.85)', 1.5);
  if (P.heat > 0.25) {
    const va = Math.atan2(...(([a, b]) => [b, a])(sdir(V3(P))));
    for (let i = 0; i < 10 * Math.min(P.heat, 2); i++) {
      const a = va + (Math.random() - 0.5) * 2.2, d = 9 + Math.random() * 5;
      ctx.fillStyle = pick(Math.random, P.heat > 1 ? ['#ffffff', '#ffd166', '#ff4f6d'] : ['#ff9a3a', '#ffd166', '#ff6b4a']);
      ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1 + (Math.random() < 0.3), 1);
    }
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
  const v = V3(P);
  if (vlen(v) > 1) {
    const [dx, dy] = sdir(v), r = 28;
    const px = x + dx * r, py = y + dy * r;
    pxRing(ctx, px, py, 3, '#7fe0a8'); ctx.fillStyle = '#7fe0a8'; ctx.fillRect(Math.round(px) - 6, Math.round(py), 3, 1); ctx.fillRect(Math.round(px) + 4, Math.round(py), 3, 1); ctx.fillRect(Math.round(px), Math.round(py) - 6, 1, 3);
    const rx = x - dx * r, ry = y - dy * r;
    pxLine(ctx, rx - 3, ry - 3, rx + 3, ry + 3, '#7fe0a8'); pxLine(ctx, rx - 3, ry + 3, rx + 3, ry - 3, '#7fe0a8');
  }
  const T = targetState();
  if (T) {
    const dd = vsub(P3(T), P3(P)), d = vlen(dd);
    const [tx, ty] = sdir(dd);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x + tx * 36) - 1, Math.round(y + ty * 36) - 1, 3, 3);
    if (d < 80000) {
      const rv = vsub(v, V3(T));
      if (vlen(rv) > 0.3) { const [qx, qy] = sdir(rv); pxRing(ctx, x + qx * 21, y + qy * 21, 2, '#ff7aff'); ctx.fillStyle = '#ff7aff'; ctx.fillRect(Math.round(x + qx * 21), Math.round(y + qy * 21) - 5, 1, 2); }
    }
  }
  // guidance: a diamond where the guide wants the nose
  if (R.guide && R.guide.dir) { const [gx, gy] = sdir(R.guide.dir), qx = x + gx * 32, qy = y + gy * 32; const c = (R.t * 4 | 0) % 2 ? '#7fe0ff' : '#ffffff'; pxLine(ctx, qx - 3, qy, qx, qy - 3, c); pxLine(ctx, qx, qy - 3, qx + 3, qy, c); pxLine(ctx, qx + 3, qy, qx, qy + 3, c); pxLine(ctx, qx, qy + 3, qx - 3, qy, c); }
  const [hx, hy] = sdir(fwdOf(P));
  ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x + hx * 17), Math.round(y + hy * 17), 1, 1);
}
function drawRock(rk, x, y, rr) {
  const r = mkRng(rk.seed), n = 9, ks = [];
  for (let i = 0; i < n; i++) ks.push(0.7 + r() * 0.35);
  const spin = rk.rot + R.t * rk.spin * 0.1;
  const layer = (dy, f, col) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + spin; pts.push([x + Math.cos(a) * rr * ks[i] * f, y + dy * rr + Math.sin(a) * rr * ks[i] * f * 0.8]); } poly(pts, col); };
  layer(0.35, 0.8, '#2a221e'); layer(0.15, 0.95, '#3a3029'); layer(0, 1, '#4a3e36'); layer(-0.15, 0.8, '#5e4e42'); layer(-0.3, 0.45, '#6e5c4c');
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
function surfCol(s, raw, h, lat) {
  if (s.sea && raw < 0) return s.col.sea;
  if (lat !== undefined && Math.abs(lat) > 1.32 - h / (s.tAmp * 6)) return s.col.snow;
  const k = h / (s.tAmp * 1.1);
  if (k > 0.85) return s.col.snow;
  if (k > 0.5) return s.col.rock;
  return k > 0.2 ? s.col.ground2 : s.col.ground;
}

// ---------- planets: a pixel globe when far, a 3D terrain mesh when near ----------
function rayHitPlanet(o, d, Rp) { const b = vdot(o, d), c = vdot(o, o) - Rp * Rp, disc = b * b - c; if (disc < 0) return null; const t = -b - Math.sqrt(disc); return t > 0 ? vmad(o, d, t) : null; }
function drawPlanet(s) {
  const camR = vlen(CAM.p), camAlt = camR - s.R;
  if (camAlt > s.R * 0.05 || W * CAM.scale > s.R * 0.25) { drawGlobe(s); return; }
  const hit = rayHitPlanet(CAM.p, CAM.L, Math.min(s.R, camR - 5));
  drawTerrain(s, hit ? vnorm(hit) : vnorm(CAM.p));
}
let GLOBE = null;
function drawGlobe(s) {
  const [cx, cy] = p2s([0, 0, 0]), rp = s.R / CAM.scale;
  const ra = rp + Math.max(4, s.atmTop * 0.9 / CAM.scale);
  if (cx + ra < 0 || cx - ra > W || cy + ra < 0 || cy - ra > H) return;
  const blk = rp * 2 < 150 ? 1 : rp * 2 < 400 ? 2 : 3;
  const x0 = Math.max(0, Math.floor(cx - ra)), y0 = Math.max(0, Math.floor(cy - ra)), x1 = Math.min(W, Math.ceil(cx + ra)), y1 = Math.min(H, Math.ceil(cy + ra));
  if (x1 <= x0 || y1 <= y0) return;
  const now = performance.now(), G0 = GLOBE;
  const covered = G0 && G0.id === s.id && Math.abs(G0.rp / rp - 1) < 0.03 && G0.x0 - (cx - G0.cx) <= x0 + blk && G0.y0 - (cy - G0.cy) <= y0 + blk && G0.x1 - (cx - G0.cx) >= x1 - blk && G0.y1 - (cy - G0.cy) >= y1 - blk;
  const turned = G0 && (1 - vdot(G0.L, CAM.L)) * rp > blk * 0.5;
  if (!covered || (turned && now - G0.at > 150)) {
    const tw = Math.ceil((x1 - x0) / blk), th = Math.ceil((y1 - y0) / blk);
    const c = (G0 && G0.c.width === tw && G0.c.height === th) ? G0.c : document.createElement('canvas'); c.width = tw; c.height = th;
    const x = c.getContext('2d'), img = x.createImageData(tw, th), d = img.data;
    const Ld = vnorm(vadd(vadd(vmul(CAM.L, -0.75), vmul(CAM.U, 0.5)), vmul(CAM.R, -0.35)));
    const cols = {}, rgb = h => cols[h] || (cols[h] = hexRgb(h));
    const [ar, ag, ab] = rgb(s.col.atm), Rp = s.R;
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const o = (j * tw + i) * 4;
      const X = (x0 + (i + 0.5) * blk - cx) / rp, Y = -(y0 + (j + 0.5) * blk - cy) / rp, rr = X * X + Y * Y;
      if (rr > 1) {
        const k = 1 - (Math.sqrt(rr) - 1) * rp / (ra - rp);
        if (k <= 0) { d[o + 3] = 0; continue; }
        d[o] = ar; d[o + 1] = ag; d[o + 2] = ab; d[o + 3] = Math.round(k * k * 4) / 4 * 150; continue;
      }
      const D = Math.sqrt(1 - rr);
      const n = [CAM.R[0] * X + CAM.U[0] * Y - CAM.L[0] * D, CAM.R[1] * X + CAM.U[1] * Y - CAM.L[1] * D, CAM.R[2] * X + CAM.U[2] * Y - CAM.L[2] * D];
      const raw = terrainRaw(s, n, 7), lat = Math.asin(clamp(n[2], -1, 1));
      const col = rgb(surfCol(s, raw, Math.max(raw, 0), lat));
      const lum = clamp(vdot(n, Ld), 0, 1);
      const q = ((i + j) & 1) ? 0.07 : -0.07;
      const lev = Math.round(clamp(0.25 + lum * 0.95 + q, 0.15, 1.15) * 5) / 5;
      const rim = Math.pow(1 - D, 3) * 0.9;
      d[o] = clamp(col[0] * lev + ar * rim, 0, 255); d[o + 1] = clamp(col[1] * lev + ag * rim, 0, 255); d[o + 2] = clamp(col[2] * lev + ab * rim, 0, 255); d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    GLOBE = { id: s.id, rp, L: CAM.L.slice(), at: now, c, cx, cy, x0, y0, x1: x0 + tw * blk, y1: y0 + th * blk, blk };
  }
  const Gb = GLOBE;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(Gb.c, Math.round(Gb.x0 + cx - Gb.cx), Math.round(Gb.y0 + cy - Gb.cy), Gb.c.width * Gb.blk, Gb.c.height * Gb.blk);
}
// terrain mesh: a grid on the sphere around where the camera looks, painted far rows first
function drawTerrain(s, c0) {
  const up0 = c0, fwd = vnorm(vmad(CAM.L, up0, -vdot(CAM.L, up0))), rgt = vnorm(vcross(fwd, up0));
  const sc = CAM.scale, Rp = s.R;
  const halfW = W * sc * 0.75, near = (H - CAM.cy) * sc / sE * 1.4 + 200, far = CAM.cy * sc / sE * 1.6 + 400;
  const NX = 36, NY = 44;
  const rows = [];
  const haze = s.col.haze;
  for (let j = 0; j <= NY; j++) {
    const a = far - (far + near) * j / NY, row = [];
    for (let i = 0; i <= NX; i++) {
      const b = -halfW + 2 * halfW * i / NX;
      const n = vnorm([up0[0] + (fwd[0] * a + rgt[0] * b) / Rp, up0[1] + (fwd[1] * a + rgt[1] * b) / Rp, up0[2] + (fwd[2] * a + rgt[2] * b) / Rp]);
      const raw = terrainRaw(s, n), h = terrainH(s, n);
      const p = vmul(n, Rp + h), sp = p2s(p);
      row.push({ x: sp[0], y: sp[1], h, raw, sea: s.sea && raw < 0 && h <= 0.5, lat: Math.asin(clamp(n[2], -1, 1)) });
    }
    rows.push({ a, row });
  }
  const cell = (far + near) / NY;
  for (let j = 0; j < NY; j++) {
    const r0 = rows[j].row, r1 = rows[j + 1].row;
    const fog = clamp((rows[j].a - far * 0.35) / (far * 0.65), 0, 1) * 0.55;
    for (let i = 0; i < NX; i++) {
      const A = r0[i], B = r0[i + 1], C = r1[i + 1], D = r1[i];
      const avg = (A.h + B.h + C.h + D.h) / 4;
      let col;
      if (A.sea && B.sea && C.sea && D.sea) col = s.col.sea;
      else {
        col = surfCol(s, Math.max(A.raw, B.raw, C.raw, D.raw, avg > 0.5 ? avg : -1), avg, A.lat);
        const slope = ((B.h + C.h) - (A.h + D.h)) * 0.5 / cell * 3 + ((A.h + B.h) - (C.h + D.h)) * 0.5 / cell * 1.5;
        col = shade(col, clamp(slope * 0.5, -0.35, 0.3));
      }
      if (fog > 0.02) col = mixCol(col, haze, fog);
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  if (CAM.scale < 90 && s.id !== 'ashfall') drawClouds(s, up0, Math.max(halfW, far));
  if (CAM.scale < 60) for (const l of s.locs) if (l.type === 'port' && vangle(l.u, up0) * Rp < Math.max(far, halfW) + 5000) drawPort(s, l);
}
function drawPort(s, l) {
  const r = mkRng(hashStr(l.id + 'city'));
  const u = l.u, e = eastAt(u), n = northAt(u), dir = trackDir(s.pl, l.theta);
  const ax = vnorm(vmad(dir, u, -vdot(dir, u))), ay = vcross(u, ax);
  const items = [];
  const at = (du, dv) => { const q = vnorm(vadd(u, vadd(vmul(ax, du / s.R), vmul(ay, dv / s.R)))); return vmul(q, s.R + terrainH(s, q) - 2); };
  for (let i = 0; i < 46; i++) {
    const du = (r() - 0.5) * 6400, side = i % 2 ? 1 : -1, dv = side * (260 + r() * 1800);
    const w = 25 + r() * 60, d = 25 + r() * 60, h = 20 + r() * 180 * (1 - Math.abs(du) / 4000);
    items.push({ b: at(du, dv), w, d, h: Math.max(14, h), col: shade('#3a3a4c', r() * 0.3 - 0.1), lit: r() });
  }
  items.push({ b: at(0, 0), w: 220, d: 180, h: 6, col: '#6a6a78', pad: true });
  items.push({ b: at(-170, 120), w: 20, d: 20, h: 70, col: '#4a4a5a', tower: true });
  for (const it of items) it.z = p2s(it.b)[2];
  items.sort((a, b) => b.z - a.z);
  for (const it of items) {
    const [sx, sy] = p2s(it.b); if (!onScr(sx, sy, 120)) continue;
    box3(it.b, ax, ay, u, it.w, it.d, it.h, it.col);
    if (it.tower) box3(vmad(it.b, u, it.h), ax, ay, u, 30, 30, 10, '#3a8aa8');
    if (it.pad) {
      const blink = (R.t * 2 | 0) % 2;
      for (const du of [-100, 100]) for (const dv of [-80, 80]) { const [x, y] = p2s(vadd(vmad(it.b, u, it.h), vadd(vmul(ax, du), vmul(ay, dv)))); ctx.fillStyle = blink ? '#ff4f6d' : '#ffd166'; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 2); }
    }
    if (it.lit > 0.3 && CAM.scale < 14) {
      ctx.fillStyle = s.col.city;
      for (let k = 1; k < Math.floor(it.h / 16); k++) { const [x, y] = p2s(vmad(vmad(it.b, u, k * 16), CAM.Lh, -Math.max(it.w, it.d) * 0.5)); if ((k + (it.lit * 10 | 0)) % 3) ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
    }
  }
  if (CAM.scale < 25) { const [x, y] = p2s(vmad(at(0, 0), u, 160)); txt(l.name.toUpperCase(), x, y, '#ffd27a', 'center'); }
}
function drawClouds(s, c0, ext) {
  const cellA = 5000 / s.R; // ~5 km cells in latitude / longitude
  const lat0 = Math.asin(clamp(c0[2], -1, 1)), lon0 = Math.atan2(c0[1], c0[0]);
  const nLat = Math.ceil(ext / 5000) + 1;
  if (nLat > 40) return;
  const list = [];
  for (let i = -nLat; i <= nLat; i++) {
    const la = Math.floor(lat0 / cellA) + i, lat = la * cellA;
    if (Math.abs(lat) > 1.5) continue;
    const cw = cellA / Math.max(0.05, Math.cos(lat)), nLon = Math.min(60, Math.ceil(nLat * Math.cos(lat0) / Math.max(0.05, Math.cos(lat))) + 1);
    for (let k = -nLon; k <= nLon; k++) {
      const lo = Math.floor(lon0 / cw) + k;
      const r = mkRng(hashStr(s.id + 'c' + la + ':' + lo));
      if (r() < 0.55) continue;
      const n = unitLL(lat + r() * cellA, lo * cw + r() * cw), alt = 2500 + r() * 4500, w = 800 + r() * 2200;
      const b = vmul(n, s.R + alt), e = eastAt(n), no = northAt(n);
      for (let q = 0; q < 3; q++) list.push({ b: vadd(b, vadd(vmul(e, (q - 1) * w * 0.4 + (r() - 0.5) * 300), vmul(no, (r() - 0.5) * w * 0.6))), e, n: no, u: n, w: w * (q === 1 ? 0.6 : 0.45), d: w * (0.3 + r() * 0.3), h: 120 + r() * 160 });
    }
  }
  for (const c of list) c.z = p2s(c.b)[2];
  list.sort((a, b) => b.z - a.z);
  const col = s.id === 'kessan' ? '#e8c8a0' : '#f4f8ff';
  ctx.globalAlpha = 0.85;
  for (const c of list) { const [x, y] = p2s(c.b); if (!onScr(x, y, 200)) continue; box3(c.b, c.e, c.n, c.u, c.w, c.d, c.h, col, CAM.R); }
  ctx.globalAlpha = 1;
}

// ---------- map view (looking down on the system's orbital plane) ----------
function mapBasis() { const s = curSys(); return s.kind === 'planet' ? s.pl : { e1: [1, 0, 0], e2: [0, 1, 0], n: [0, 0, 1] }; }
function mapFit() {
  const s = curSys(), P = G.ship, B = mapBasis();
  const pr = p => Math.hypot(vdot(p, B.e1), vdot(p, B.e2));
  let ext = 30000;
  if (s.kind === 'planet') {
    ext = Math.max(s.R * 1.5, pr(P3(P)) * 1.25);
    if (R.el && R.el.e < 1) ext = Math.max(ext, R.el.ap * 1.15);
    const T = targetState(); if (T) ext = Math.max(ext, pr(P3(T)) * 1.15);
  } else { for (const rk of R.rocks) ext = Math.max(ext, pr(P3(rk)) * 1.05); ext = Math.max(ext, pr(P3(P)) * 1.2); }
  R.cam.mapScale = ext * 2 / Math.min(W, H);
  R.cam.mapX = 0; R.cam.mapY = 0;
}
function m2s(p) { const B = mapBasis(); return [W / 2 + (vdot(p, B.e1) - R.cam.mapX) / R.cam.mapScale, H / 2 - (vdot(p, B.e2) - R.cam.mapY) / R.cam.mapScale]; }
let LABELS = [];
function mlabel(t, x, y, col) {
  ctx.font = FONT; const w = ctx.measureText(t).width;
  for (const dy of [0, 10, -10, 20, -20]) {
    const r = [x, y + dy, x + w, y + dy + 9];
    if (!LABELS.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) { LABELS.push(r); txt(t, x, y + dy, col); return; }
  }
}
let MAPTEX = null;
function mapPlanetTex(s) {
  if (MAPTEX && MAPTEX.id === s.id) return MAPTEX.c;
  const N = 128, c = document.createElement('canvas'); c.width = N; c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), d = img.data, B = s.pl;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const X = (i + 0.5) / N * 2 - 1, Y = 1 - (j + 0.5) / N * 2, rr = X * X + Y * Y, o = (j * N + i) * 4;
    if (rr > 1) { d[o + 3] = 0; continue; }
    const D = Math.sqrt(1 - rr), n = vadd(vadd(vmul(B.e1, X), vmul(B.e2, Y)), vmul(B.n, D));
    const raw = terrainRaw(s, n, 7), col = hexRgb(surfCol(s, raw, Math.max(raw, 0), Math.asin(clamp(n[2], -1, 1)))), lev = 0.55 + D * 0.45;
    d[o] = col[0] * lev; d[o + 1] = col[1] * lev; d[o + 2] = col[2] * lev; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  MAPTEX = { id: s.id, c };
  return c;
}
function renderMap() {
  LABELS = [];
  const s = curSys(), P = G.ship;
  if (!R.cam.mapScale) mapFit();
  ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#140c24';
  for (let x = (W / 2) % 32; x < W; x += 32) ctx.fillRect(Math.round(x), 0, 1, H);
  for (let y = (H / 2) % 32; y < H; y += 32) ctx.fillRect(0, Math.round(y), W, 1);
  for (const st of STARS) { if (st.b > 0.6) { ctx.fillStyle = '#3a3450'; ctx.fillRect(Math.floor((st.u + 1) / 2 * W), Math.floor((st.v + 1) / 2 * H), 1, 1); } }
  if (s.kind === 'planet') {
    const [cx, cy] = m2s([0, 0, 0]), rr = s.R / R.cam.mapScale;
    ctx.fillStyle = s.col.atm; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(cx, cy, (s.R + s.atmTop) / R.cam.mapScale, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.drawImage(mapPlanetTex(s), cx - rr, cy - rr, rr * 2, rr * 2);
    ctx.strokeStyle = s.col.atm; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(cx, cy, (s.R + s.atmTop) / R.cam.mapScale, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    for (const l of s.locs) {
      if (!l.r) continue;
      ctx.strokeStyle = l.type === 'gate' ? '#5a4a8a' : (FACTIONS[l.faction] || FACTIONS.neutral).col + '66';
      ctx.beginPath(); ctx.arc(cx, cy, l.r / R.cam.mapScale, 0, TAU); ctx.stroke();
    }
  }
  for (const rk of R.rocks) { const [x, y] = m2s(P3(rk)); ctx.fillStyle = '#5a4a3a'; const z = Math.max(1, Math.round(rk.rad / R.cam.mapScale)); ctx.fillRect(Math.round(x), Math.round(y), z, z); }
  if (s.kind === 'planet' && R.el && !P.grounded) drawOrbitPath(R.el, s, '#7fe0a8', true);
  else if (s.kind === 'deep') { const [x, y] = m2s(P3(P)), [x2, y2] = m2s(vmad(P3(P), V3(P), 120)); pxLine(ctx, x, y, x2, y2, '#7fe0a8'); }
  const T = targetState();
  if (T && T.ship && s.kind === 'planet') drawOrbitPath(orbit3(P3(T), V3(T), s.mu), s, '#ff7aff', false);
  for (const l of s.locs) {
    const st = locState(l), [x, y] = m2s(P3(st));
    const isT = R.target && R.target.id === l.id;
    const col = l.type === 'gate' ? '#bfa8ff' : (FACTIONS[l.faction] || FACTIONS.neutral).col;
    if (l.type === 'gate') pxRing(ctx, x, y, 4, col);
    else if (l.type === 'port') { ctx.fillStyle = col; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    else { ctx.fillStyle = '#000'; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 7, 7); ctx.fillStyle = col; ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5); }
    if (isT) corners(x, y, 7, '#ffd166');
    mlabel(l.name, x + 7, y - 3, isT ? '#ffd166' : col);
  }
  for (const sh of R.ships) {
    if (!G.upg.scanner && dist3(sh, P) > 50000) continue;
    const [x, y] = m2s(P3(sh)); ctx.fillStyle = sh.side === 'E' ? '#ff4f6d' : sh.side === 'P' ? '#7fe0a8' : '#aaa'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
  }
  if (G.upg.scanner) for (const p of R.pods) { const [x, y] = m2s(P3(p)); ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  if (R.ca && T) {
    const [ax, ay] = m2s(R.ca.p), [bx, by] = m2s(R.ca.tp);
    pxRing(ctx, ax, ay, 3, '#ff9a3a'); pxRing(ctx, bx, by, 3, '#ff7aff');
    pxLine(ctx, ax, ay, bx, by, '#ff9a3a');
    if (R.ca.t > 3) mlabel('CA ' + fmtDist(R.ca.d) + ' in ' + fmtTime(R.ca.t), ax + 6, ay + 4, '#ff9a3a');
  }
  const [px, py] = m2s(P3(P)), B = mapBasis(), fw = fwdOf(P);
  const a = Math.atan2(vdot(fw, B.e2), vdot(fw, B.e1));
  pxLine(ctx, px + Math.cos(a) * 5, py - Math.sin(a) * 5, px + Math.cos(a + 2.5) * 4, py - Math.sin(a + 2.5) * 4, '#ffffff');
  pxLine(ctx, px + Math.cos(a) * 5, py - Math.sin(a) * 5, px + Math.cos(a - 2.5) * 4, py - Math.sin(a - 2.5) * 4, '#ffffff');
  pxLine(ctx, px + Math.cos(a + 2.5) * 4, py - Math.sin(a + 2.5) * 4, px + Math.cos(a - 2.5) * 4, py - Math.sin(a - 2.5) * 4, '#ffffff');
  if (R.el && R.el.relInc > 0.003 && s.kind === 'planet') mlabel('ORBIT TILT vs STATIONS ' + (R.el.relInc * 180 / PI).toFixed(1) + '°', 8, 8, '#ff9a3a');
  txt('MAP ' + s.name.toUpperCase() + '  M:CLOSE  WHEEL:ZOOM  DRAG:PAN  C:RESET', W / 2, 6, '#a89cc0', 'center');
}
function drawOrbitPath(el, s, col, labels) {
  const pts = [];
  let impact = null;
  const N = el.e < 1 ? 240 : 200, nuMax = el.e < 1 ? null : Math.acos(-1 / el.e) * 0.985;
  for (let i = 0; i <= N; i++) {
    const nu = el.e < 1 ? el.nu + i / N * TAU : el.nu + (nuMax - el.nu) * i / N;
    const [p, r] = orbitPos3(el, nu);
    if (r < s.R) { impact = p; break; }
    if (r > s.R * 30) break;
    pts.push(m2s(p));
  }
  ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  if (impact) { const [x, y] = m2s(impact); pxLine(ctx, x - 3, y - 3, x + 3, y + 3, '#ff4f6d'); pxLine(ctx, x - 3, y + 3, x + 3, y - 3, '#ff4f6d'); if (labels) mlabel('IMPACT', x + 5, y, '#ff4f6d'); }
  if (!labels) return;
  const pe = el.pe - s.R;
  if (!impact || pe > 0) { const [x, y] = m2s(orbitPos3(el, 0)[0]); ctx.fillStyle = '#7fe0ff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); mlabel('Pe ' + fmtDist(pe), x + 5, y - 3, pe < (s.atmTop || 0) ? '#ff9a3a' : '#7fe0ff'); }
  if (el.e < 1) { const [x, y] = m2s(orbitPos3(el, PI)[0]); ctx.fillStyle = '#ffd166'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); mlabel('Ap ' + fmtDist(el.ap - s.R), x + 5, y - 3, '#ffd166'); }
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
  if (!s._tf) buildTerrain(s);
  ctx.fillStyle = '#02010a'; ctx.fillRect(0, 0, W, H);
  for (const st of STARS) { ctx.fillStyle = st.c; ctx.globalAlpha = 0.3 + st.b * 0.7; ctx.fillRect(Math.floor((st.u + 1) / 2 * W + t * 0.5 * st.b) % W, Math.floor((st.v + 1) / 2 * H), 1, 1); }
  ctx.globalAlpha = 1;
  const a = t * 0.01, up = [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.95];
  CAM = Object.assign({ p: [0, 0, 0], up, scale: s.R / (H * 0.72), cx: W * 0.12, cy: H * 0.98 }, camBasis(vnorm(up), vperp(vnorm(up))));
  drawGlobe(s);
  drawStructFlat(W * 0.8, H * 0.2, 'ring', t, 1.3);
  const sx = W * 0.24 + Math.sin(t * 0.3) * 8, sy = H * 0.66 + Math.sin(t * 0.7) * 3;
  CAM = Object.assign({ p: [0, 0, 0], up: [0, 0, 1], scale: 1, cx: 0, cy: 0 }, camBasis([0, 0, 1], [1, 0, 0]));
  drawShip3('wren', HULL_PAL.wren, sx, sy, vnorm([1, 0, 0.15]), [0, 0, 1], 2.2);
  ctx.fillStyle = '#d68cff'; ctx.fillRect(Math.round(sx - 22), Math.round(sy + 2), 4, 2);
}
