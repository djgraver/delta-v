'use strict';
// Headless flight tests: node tools/flight-test.js [ascent|dock|entry|moon] [ship]
const path = require('path'), S = path.join(__dirname, '../js/sim/'); for (const f of ['core', 'terrain', 'world', 'ship', 'nav']) require(S + f + '.js');
const DV = globalThis.DV, { V, Q, Nav, Sim, Orbit } = DV, km = x => (x / 1000).toFixed(1);
const T = module.exports = {};
T.newSim = (ship, o) => { const s = new Sim(DV.makeStats(ship || 'wren', o && o.up)); s.others = Object.values(DV.STATIONS); s.cargo = o && o.cargo || 0; return s; };
// steer nose to a direction the way a pilot would: through the stick
T.steer = (s, dir) => { const b = Q.inv(s.q, dir), a = Math.atan2(b[2], b[1]), c = Math.atan2(b[0], b[1]); s.in.p = DV.clamp(-a * 3 - -s.w[0] * -2.2 * -1, -1, 1); s.in.p = DV.clamp(-(a * 3 - s.w[0] * 2.2), -1, 1); s.in.y = DV.clamp(c * 3 + s.w[2] * 2.2, -1, 1); };
T.ascent = (s, port, st, log) => {
  s.t = DV.nextWindow(st, 0) - 170 < 0 ? 0 : DV.nextWindow(st, 0); s.t -= 190; s.placeOnPad(DV.PORTS[port]); s.target = st; let next = 0; const dt = 1 / 30, t0 = s.t; let maxq = 0, last = '';
  while (s.t - t0 < 1500 && !s.dead) {
    const D = Nav.director(s, { st, alt: 200e3 }); if (D.done) break; if (D.mode !== s.mode) { s.mode = D.mode; if (log) console.log('  mode', D.mode, 'at', km(s.alt), 'km', (s.f.mach || 0).toFixed(1), 'M  fuel', km(s.fuel)); } s.thr = D.thr; if (D.dir) T.steer(s, D.dir); if (s.alt > 300) s.gearCmd = 0; s.advance(dt); if (s.f.q > maxq) maxq = s.f.q;
    if (log && s.t - t0 > next) { next += 40; const o = s.orbit(); console.log('  T+' + String(Math.round(s.t - t0)).padStart(4), 'h', km(s.alt), 'V', V.len(s.surfVel()).toFixed(0), 'M', (s.f.mach || 0).toFixed(1), 'q', km(s.f.q || 0), 'pit', D.pit && (D.pit * 57.3).toFixed(0), 'g', s.gfelt.toFixed(2), 'Ap', km(o.ra - s.body.R), 'Pe', km(o.rp - s.body.R), 'fuel', km(s.fuel), 'heat', (s.f.ht || 0).toFixed(2), 'str', (s.f.stress || 0).toFixed(2), D.text === last ? '' : D.text); last = D.text; }
  }
  const o = s.orbit(); console.log('ASCENT', s.s.id, 'cargo', s.cargo, s.dead ? 'DEAD ' + s.dead : 'ok', 'T+', Math.round(s.t - t0), 'Ap', km(o.ra - s.body.R), 'Pe', km(o.rp - s.body.R), 'inc err', (V.angle(o.W, st.orbit.W) * 57.3).toFixed(2), 'fuel t', km(s.fuel), 'hull', s.hull.toFixed(0), 'maxq', km(maxq), 'maxG', s.maxG.toFixed(1), 'dv left', (2000 * 9.81 * Math.log(s.mass / (s.mass - s.fuel))).toFixed(0)); s.in.p = s.in.y = 0; s.thr = 0; return !s.dead;
};
const run = (s, dt, sec, f) => { const e = s.t + sec; while (s.t < e && !s.dead && !s.docked) { if (f && f() === false) break; s.advance(dt); } };
// fly a planned burn: warp close, point, burn through the node
T.exec = (s, n, log) => {
  if (!n) { console.log('  no plan'); return false; } s.node = n; s.mode = s.body.atm || n.size > 60 ? 'vac' : 'vac'; s.thr = 0; s.in.p = s.in.y = 0; const bt = Nav.burnTime(s, n.size); let lead = bt / 2 + 25;
  while (s.t < n.t - lead && !s.dead) { const left = n.t - lead - s.t; s.warp = left > 4000 ? 7 : left > 400 ? 6 : left > 30 ? 4 : 0; if (s.canRail()) s.warp = 2; s.advance(1 / 30, left); } s.warp = 0; s.setSas('node'); run(s, 1 / 30, n.t - bt / 2 - s.t); let prev = 1e9;
  run(s, 1 / 30, 900, () => { const l = V.len(n.left); if (l < .06 || (l > prev && l < 2)) return false; prev = l; s.thr = DV.clamp(l / (s.f.Tmax / s.mass || 5) / 1.5, .02, 1); }); s.thr = 0; s.setSas('hold'); s.node = null; const o = s.orbit(); console.log('  BURN', n.label, n.size.toFixed(1), 'm/s', bt.toFixed(0) + 's  ->', km(o.rp - s.body.R), 'x', km(o.ra - s.body.R), 'left', V.len(n.left).toFixed(2), 'fuel', km(s.fuel)); return true;
};
// close in from a few km and dock with thrusters only
T.approach = (s, log) => {
  let tick = 0; const F = Q; s.setSas('dock'); s.rollLock = true; s.warp = 0; s.gearCmd = 0; const st = s.target; let phase = 0; const t0 = s.t, m0 = s.mono;
  while (!s.docked && !s.dead && s.t - t0 < 6000) {
    const T0 = s.targetState(), tip = V.add(s.r, V.mul(s.nose(), s.s.nose)), e = V.sub(tip, T0.pp), n = T0.n, ax = V.dot(e, n), lat = V.perp(e, n), L = V.len(lat); let vw = [0, 0, 0]; const spin = st.spin ? V.cross(T0.w, V.sub(s.r, T0.pp)) : [0, 0, 0]; void spin;
    let goal; if (ax < 40 && L > 6) goal = V.add(T0.pp, V.add(V.mul(n, ax < 5 ? 120 : 120), V.mul(V.norm(lat), ax < 60 ? 130 : 0))); else if (L > Math.max(.12, ax * .04)) goal = V.add(T0.pp, V.mul(n, Math.max(ax, 60 > ax ? ax : 60))); else goal = T0.pp;
    const d = V.sub(goal, tip), D = V.len(d), sp = Math.min(Math.sqrt(2 * .05 * D) * .7, ax < 25 && L < 3 ? .22 : ax < 80 ? 1.2 : 12); vw = V.add(V.mul(V.norm(d), sp), T0.pv); if (goal !== T0.pp && ax < 60) { } const dv = V.sub(vw, s.v), b = Q.inv(s.q, dv), A = s.s.rcs / s.mass; const c = x => DV.clamp(x / A / .4, -1, 1); s.in.x = c(b[0]); s.in.u = c(b[1]); s.in.z = c(b[2]); s.advance(1 / 30); if (log && s.t > tick) { tick = s.t + 60; console.log('   ax', ax.toFixed(1), 'lat', L.toFixed(2), 'rel', V.len(V.sub(s.v, T0.v)).toFixed(2), 'mono', s.mono.toFixed(0)); }
    for (const e of s.ev.splice(0)) if (log || e.type === 'dock' || e.type === 'bump') console.log('  *', e.type, e.why || '', e.cl != null ? 'v ' + e.cl.toFixed(3) + ' lat ' + e.lat.toFixed(3) + ' ang ' + (e.ang * 57.3).toFixed(2) : '');
  }
  s.in.x = s.in.u = s.in.z = 0; console.log('DOCK', st.name, s.docked ? 'ok' : 'FAILED', 'in', Math.round(s.t - t0), 's, mono used', (m0 - s.mono).toFixed(0), 'kg', s.dead || ''); return !!s.docked;
};
T.rendezvous = (s, log) => {
  const st = s.target; const c = Nav.PLAN.circ(s, 'ap'); if (c && c.size > 8) T.exec(s, c); const pl = Nav.planes(s.orbit(), st.orbit.W); console.log('  rel inc', (pl.inc * 57.3).toFixed(3)); if (pl.inc > .004) T.exec(s, Nav.PLAN.plane(s)); let t0 = Date.now(); const n = Nav.PLAN.transfer(s); if (!n) { console.log('no transfer'); return false; } console.log('  transfer', n.size.toFixed(1), 'm/s in', ((n.t - s.t) / 60).toFixed(0), 'min, arrive +', ((n.arrive - n.t) / 60).toFixed(0), 'min, vrel', n.vrel.toFixed(0), 'plan ms', Date.now() - t0); T.exec(s, n);
  let ca = Nav.closest(s.orbit(), s.t, st.orbit, 0, s.t, 6000); console.log('  closest', km(ca.d), 'km in', ((ca.t - s.t) / 60).toFixed(0), 'min'); run(s, 1 / 30, 30); const k = Nav.PLAN.correct(s); if (k) T.exec(s, k); ca = Nav.closest(s.orbit(), s.t, st.orbit, 0, s.t, 6000); console.log('  closest', ca.d.toFixed(0), 'm'); T.exec(s, Nav.PLAN.match(s)); console.log('  dist', V.len(V.sub(s.targetState().r, s.r)).toFixed(0), 'm'); return T.approach(s, log);
};
T.entry = (s, port, log) => {
  const P = DV.PORTS[port], n = Nav.PLAN.deorbit(s, P); console.log('  deorbit', n.size.toFixed(0), 'm/s in', ((n.t - s.t) / 60).toFixed(0), 'min, aim miss', km(n.miss), 'cross', km(n.cross)); T.exec(s, n); const c0 = s.cargo; void c0; s.setSas('entry'); s.aoaCmd = 1.08; let next = 0, t0 = s.t, mx = [0, 0, 0, 0]; s.maxG = 0;
  while (!s.dead && !s.landed && s.t - t0 < 6000) {
    const im = Nav.impact(s), tgt = DV.toInertial(s.body, P.d, s.t), up = s.up, agl = s.f.agl == null ? 1e6 : s.f.agl, vs = s.surfVel(), vz = V.dot(vs, up), ground = V.dist(V.mul(tgt, s.body.R), V.mul(up, s.body.R)); if (s.t > next && log) { next = s.t + (s.alt > 1.2e5 ? 600 : s.alt < 3000 ? 5 : 60); console.log('  t', Math.round(s.t - t0), 'h', km(s.alt), 'V', V.len(vs).toFixed(0), 'vz', vz.toFixed(0), 'g', s.gfelt.toFixed(1), 'tb', s.tb.toFixed(0), 'tt', s.tt.toFixed(0), 'q', km(s.f.q || 0), 'str', (s.f.stress || 0).toFixed(2), 'aoa', ((s.f.aoa || 0) * 57.3).toFixed(0), 'to pad', km(ground), 'impact miss', im && km(V.dist(im.d, P.d) * s.body.R), 'aoaCmd', (s.aoaCmd * 57.3).toFixed(0), 'hull', s.hull.toFixed(0)); }
    if (s.alt > 112e3) { s.warp = 5; s.advance(1 / 30); continue; } s.warp = 0; mx = [Math.max(mx[0], s.f.hb || 0), Math.max(mx[1], s.f.ht || 0), Math.max(mx[2], s.gfelt), Math.max(mx[3], s.f.stress || 0)];
    if (im) { const dF = DV.toFixed(s.body, up, s.t), e = V.sub(P.d, im.d), dir = V.norm(V.perp(V.sub(im.d, dF), dF)), al = V.dot(e, dir) * s.body.R, side = V.dot(e, V.cross(dF, dir)) * s.body.R; if (V.dist(im.d, dF) * s.body.R > 3000) { s.aoaCmd = DV.clamp(1.12 - al / 90e3 * (s.alt > 40e3 ? 1 : 6), .75, 1.5); s.bank = DV.clamp(side / 12e3, -.8, .8); } }
    const a = s.s.air.T * .95 / s.mass - 9.81, stop = vz * vz / (2 * a); if (agl < stop * 1.10 + 700 && vz < -5 || s.flip) { s.flip = true; s.mode = 'air'; s.setSas('hold'); s.gearCmd = 1; const h = V.perp(vs, up); const want = -Math.min(Math.sqrt(2 * a * .72 * Math.max(0, agl - 1.5)), 60) - 1.6; const nose = V.norm(V.add(V.mul(up, 1), V.mul(h, -.05))); s.hold = Q.look(nose, s.dorsal()); const tilt = V.dot(s.nose(), up); s.thr = tilt > .6 ? DV.clamp((9.81 + (want - vz) * 1.4) * s.mass / s.f.Tmax / tilt, 0, 1) : 0; }
    s.advance(1 / 30); for (const e of s.ev.splice(0)) if (log) console.log('  *', JSON.stringify(e)); }
  console.log('ENTRY', s.landed ? 'LANDED at ' + s.landed.port + ' miss ' + (s.landed.miss || 0).toFixed(0) + ' m' : 'LOST ' + s.dead, 'hull', s.hull.toFixed(0), 'belly', mx[0].toFixed(2), 'top', mx[1].toFixed(2), 'g', mx[2].toFixed(1), 'stress', mx[3].toFixed(2), 'fuel', km(s.fuel)); return !!s.landed;
};
if (require.main === module) {
  const what = process.argv[2] || 'ascent', ship = process.argv[3] || 'wren', cargo = +(process.argv[4] || 2000), st = DV.STATIONS[process.argv[5] || 'halden_orb'], port = process.argv[6] || 'halden'; const s = T.newSim(ship, { cargo });
  if (what === 'ascent') T.ascent(s, port, st, true); if (what === 'entry') { s.t = 3e4; s.target = st; const o = Orbit.at(st.orbit, s.t); s.r = o.r; s.v = o.v; s.fuel = 4000; s.landed = null; s.others = []; T.entry(s, port, true); } if (what === 'dock') { T.ascent(s, port, st, false); T.rendezvous(s, true); }
}
