'use strict';
// ---------- 2D two-body orbital mechanics ----------
// Orbits are in the plane, about the system's central body at the origin.
function orbitElements(x, y, vx, vy, mu) {
  const r = Math.hypot(x, y), v2 = vx * vx + vy * vy;
  const h = x * vy - y * vx;
  const dir = h >= 0 ? 1 : -1;
  const rv = x * vx + y * vy;
  const ex = ((v2 - mu / r) * x - rv * vx) / mu, ey = ((v2 - mu / r) * y - rv * vy) / mu;
  let e = Math.hypot(ex, ey);
  if (Math.abs(e - 1) < 1e-6) e = 1 + (e >= 1 ? 1e-6 : -1e-6);
  const En = v2 / 2 - mu / r;
  const a = -mu / (2 * En);
  const w = e > 1e-7 ? Math.atan2(ey, ex) : Math.atan2(y, x);
  const nu = dir * wrapAng(Math.atan2(y, x) - w);
  const p = Math.max(h * h / mu, 1);
  return {
    a, e, w, dir, nu, p, h, mu, r,
    pe: p / (1 + e), ap: e < 1 ? p / (1 - e) : Infinity,
    period: e < 1 ? TAU * Math.sqrt(a * a * a / mu) : Infinity,
    degenerate: Math.abs(h) < 0.02 * r * Math.sqrt(mu / r)
  };
}
function meanFromNu(el, nu) {
  const e = el.e;
  if (e < 1) {
    const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
    return E - e * Math.sin(E);
  }
  const th = Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2);
  const F = Math.atanh(clamp(th, -0.999999999, 0.999999999));
  return e * Math.sinh(F) - F;
}
function nuFromMean(el, M) {
  const e = el.e;
  if (e < 1) {
    M = wrapAng(M);
    let E = e < 0.8 ? M : (M >= 0 ? PI : -PI);
    for (let i = 0; i < 50; i++) {
      const f = E - e * Math.sin(E) - M, d = 1 - e * Math.cos(E);
      const dE = f / d; E -= dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  }
  let F = Math.asinh(M / e);
  for (let i = 0; i < 60; i++) {
    const f = e * Math.sinh(F) - F - M, d = e * Math.cosh(F) - 1;
    const dF = f / d; F -= dF;
    if (Math.abs(dF) < 1e-12) break;
  }
  return 2 * Math.atan(Math.sqrt((e + 1) / (e - 1)) * Math.tanh(F / 2));
}
function meanMotion(el) { const a = Math.abs(el.a); return Math.sqrt(el.mu / (a * a * a)); }
function stateFromNu(el, nu) {
  const e = el.e, p = el.p;
  const r = p / (1 + e * Math.cos(nu));
  let px = r * Math.cos(nu), py = r * Math.sin(nu);
  const k = Math.sqrt(el.mu / p);
  let qx = -k * Math.sin(nu), qy = k * (e + Math.cos(nu));
  if (el.dir < 0) { py = -py; qy = -qy; }
  const c = Math.cos(el.w), s = Math.sin(el.w);
  return { x: px * c - py * s, y: px * s + py * c, vx: qx * c - qy * s, vy: qx * s + qy * c };
}
function propagateEl(el, dt) {
  const M = meanFromNu(el, el.nu) + meanMotion(el) * dt;
  return stateFromNu(el, nuFromMean(el, M));
}
function posOnOrbit(el, nu) { // position only, for drawing
  const r = el.p / (1 + el.e * Math.cos(nu));
  const a = el.w + el.dir * nu;
  return [r * Math.cos(a), r * Math.sin(a), r];
}
// time until true anomaly reaches target (forward)
function timeToNu(el, nuT) {
  const n = meanMotion(el);
  let dM = meanFromNu(el, nuT) - meanFromNu(el, el.nu);
  if (el.e < 1) { dM = wrap2pi(dM); }
  return dM / n;
}

// ---------- planets ----------
function sysMu(sys) { return sys.kind === 'planet' ? sys.g * sys.R * sys.R : 0; }
function rhoAt(sys, alt) {
  if (sys.kind !== 'planet' || alt > sys.atmTop) return 0;
  return sys.rho0 * Math.exp(-Math.max(alt, 0) / sys.atmH);
}
// Terrain on the sphere: sums of plane waves in random directions (smooth, wraps the whole globe).
function buildTerrain(sys) {
  const r = mkRng(hashStr(sys.id + 'terrain3'));
  sys._tf = [];
  for (let i = 0; i < 14; i++) {
    const f = 3 * Math.pow(2.07, i);
    for (let k = 0; k < 3; k++) {
      const d = vnorm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]);
      sys._tf.push({ d0: d[0], d1: d[1], d2: d[2], f, ph: r() * TAU, amp: Math.pow(0.56, i) * (i > 9 ? 1.6 : 1) * 0.62, ridge: i >= 3 && i <= 7 });
    }
  }
  sys._ports = sys.locs.filter(l => l.type === 'port');
}
// n: unit vector from the planet centre. maxOct limits detail (cheap far views).
function terrainRaw(sys, n, maxOct) {
  const tf = sys._tf, N = maxOct ? Math.min(tf.length, maxOct * 3) : tf.length;
  let h = 0;
  for (let i = 0; i < N; i++) {
    const o = tf[i];
    let s = Math.sin(o.f * (n[0] * o.d0 + n[1] * o.d1 + n[2] * o.d2) + o.ph);
    if (o.ridge) s = 1 - 2 * Math.abs(s);
    h += s * o.amp;
  }
  return h * sys.tAmp * 0.55 + sys.tBias;
}
function terrainH(sys, n, maxOct) {
  if (!sys._tf) buildTerrain(sys);
  let h = terrainRaw(sys, n, maxOct);
  if (sys.sea && h < 0) h = 0;
  for (const p of sys._ports) { // flatten around spaceports
    if (!p.u) continue;
    const dx = n[0] - p.u[0], dy = n[1] - p.u[1], dz = n[2] - p.u[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) * sys.R;
    if (d < 6000) h = lerp(p.elev, h, smooth((d - 1200) / 4800));
  }
  return h;
}
function portElev(sys, port) {
  if (!sys._tf) buildTerrain(sys);
  let h = terrainRaw(sys, port.u);
  if (sys.sea) h = Math.max(h, 0);
  return Math.max(h, 40);
}
// ---------- 3D orbits: 2D elements in the orbit plane plus a basis ----------
function orbit3(p, v, mu) {
  const r = vlen(p), e1 = vmul(p, 1 / r), h = vcross(p, v), hl = vlen(h);
  const n = hl > 1e-3 ? vmul(h, 1 / hl) : vperp(e1);
  const e2 = vcross(n, e1);
  const el = orbitElements(r, 0, vdot(v, e1), vdot(v, e2), mu);
  el.e1 = e1; el.e2 = e2; el.n = n; el.inc = Math.acos(clamp(n[2], -1, 1));
  return el;
}
function el2w(el, x, y) { return [el.e1[0] * x + el.e2[0] * y, el.e1[1] * x + el.e2[1] * y, el.e1[2] * x + el.e2[2] * y]; }
function prop3(el, dt) { const s = propagateEl(el, dt); return { p: el2w(el, s.x, s.y), v: el2w(el, s.vx, s.vy) }; }
function orbitPos3(el, nu) { const [x, y, r] = posOnOrbit(el, nu); return [el2w(el, x, y), r]; }
// the system's orbital plane: all stations, gates and spaceports lie on its great circle
function planeBasis(inc, lan) {
  const e1 = [Math.cos(lan), Math.sin(lan), 0], e2 = [-Math.cos(inc) * Math.sin(lan), Math.cos(inc) * Math.cos(lan), Math.sin(inc)];
  return { e1, e2, n: vcross(e1, e2) };
}
function trackPoint(pl, th) { return vadd(vmul(pl.e1, Math.cos(th)), vmul(pl.e2, Math.sin(th))); }
function trackDir(pl, th) { return vadd(vmul(pl.e1, -Math.sin(th)), vmul(pl.e2, Math.cos(th))); }
