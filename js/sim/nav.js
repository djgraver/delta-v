'use strict';
// Navigation: launch guidance, Lambert transfers, closest approach, plane changes, deorbit aim, lunar transfers.
(function (G) {
  const DV = G.DV, { V, Q, Orbit, clamp, lerp, smooth, TAU } = DV; const D2R = Math.PI / 180;

  // ---------- Lambert (universal variables) ----------
  function stumpff(z) { if (z > 1e-6) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * s * s)]; } if (z < -1e-6) { const s = Math.sqrt(-z); return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (s * s * s)]; } return [.5, 1 / 6]; }
  function lambert(r1, r2, tof, mu, W) {
    const R1 = V.len(r1), R2 = V.len(r2), c = clamp(V.dot(r1, r2) / (R1 * R2), -1, 1); let dn = Math.acos(c); if (V.dot(V.cross(r1, r2), W) < 0) dn = TAU - dn;
    const A = Math.sin(dn) * Math.sqrt(R1 * R2 / (1 - Math.cos(dn))); if (Math.abs(A) < 1) return null; let lo = -40, hi = 39.4, z = 0, y = 0, C, S;
    for (let i = 0; i < 60; i++) { z = (lo + hi) / 2;[C, S] = stumpff(z); y = R1 + R2 + A * (z * S - 1) / Math.sqrt(C); if (y < 0) { lo = z; continue; } const x = Math.sqrt(y / C), t = (x * x * x * S + A * Math.sqrt(y)) / Math.sqrt(mu); if (t < tof) lo = z; else hi = z; if (hi - lo < 1e-9) break; }
    if (y <= 0) return null; const f = 1 - y / R1, g = A * Math.sqrt(y / mu), gd = 1 - y / R2; return { v1: V.mul(V.sub(r2, V.mul(r1, f)), 1 / g), v2: V.mul(V.sub(V.mul(r2, gd), r1), 1 / g), dn };
  }

  // orbital frame at a state: prograde, normal, radial-out
  const frame = (r, v) => { const p = V.norm(v), n = V.norm(V.cross(r, v)); return { p, n, r: V.cross(p, n) }; };
  const toFrame = (d, f) => [V.dot(d, f.p), V.dot(d, f.n), V.dot(d, f.r)];
  const fromFrame = (a, f) => V.add(V.add(V.mul(f.p, a[0]), V.mul(f.n, a[1])), V.mul(f.r, a[2]));
  // node: absolute time and delta-v in the orbital frame
  function makeNode(sim, t, a, label) { const s = Orbit.at(sim.orbit(), t - sim.t), f = frame(s.r, s.v), dv = fromFrame(a, f); return { t, a: a.slice(), dv, left: dv.slice(), size: V.len(dv), label, r: s.r }; }
  function afterNode(sim, node) { const s = Orbit.at(sim.orbit(), node.t - sim.t); return Orbit.from(s.r, V.add(s.v, node.dv), sim.body.mu); }
  function burnTime(sim, dv) { const e = DV.engineAt(sim.s, sim.mode === 'air' ? 'vac' : sim.mode, sim.f.rho || 0, 0), ve = e.isp * 9.80665, m = sim.mass; return e.T > 1 ? m * ve / e.T * (1 - Math.exp(-dv / ve)) : Infinity; }

  // Long burns cover a real arc of the orbit, so the leftover velocity is re-aimed during the burn at the point the
  // planned path was going to reach (Lambert steering, as flown on real upper stages).
  function steerBurn(sim, n) {
    if (!n.goal || !n.lit || sim.t - (n.st || 0) < .4) return; n.st = sim.t; const L = lambert(sim.r, n.goal.r, n.goal.t - sim.t, sim.body.mu, n.goal.W); if (!L) return; const d = V.sub(L.v1, sim.v); if (V.len(d) < V.len(n.left) * 1.6 + 8 && V.len(d) > .2) n.left = d;
  }
  const aimAt = (sim, n, t) => { const s = Orbit.at(sim.orbit(), n.t - sim.t), o = Orbit.from(s.r, V.add(s.v, n.dv), sim.body.mu), dn = t - n.t; n.goal = { r: Orbit.at(o, dn).r, t, W: o.W }; return n; };

  // ---------- closest approach between two orbits over the next `span` seconds ----------
  function closest(o1, t1, o2, t2, t, span) {
    const f = x => V.dist(Orbit.at(o1, x - t1).r, Orbit.at(o2, x - t2).r); let bi = 0, bd = 1e18; const N = 160; for (let i = 0; i <= N; i++) { const d = f(t + span * i / N); if (d < bd) { bd = d; bi = i; } }
    let a = t + span * Math.max(0, bi - 1) / N, b = t + span * Math.min(N, bi + 1) / N; for (let i = 0; i < 38; i++) { const m = a + (b - a) * .382, n = a + (b - a) * .618; if (f(m) < f(n)) b = n; else a = m; } const T = (a + b) / 2, s1 = Orbit.at(o1, T - t1), s2 = Orbit.at(o2, T - t2); return { t: T, d: V.dist(s1.r, s2.r), v: V.dist(s1.v, s2.v), r1: s1.r, r2: s2.r };
  }

  function planes(o, Wt) { const c = V.cross(o.W, Wt), l = V.len(c), inc = Math.asin(clamp(l, 0, 1)) + (V.dot(o.W, Wt) < 0 ? Math.PI / 2 : 0); if (l < 1e-6) return { inc: 0 }; const n = V.mul(c, 1 / l); const nu = Math.atan2(V.dot(n, o.Q), V.dot(n, o.P)); return { inc, an: Orbit.timeToNu(o, nu), dn: Orbit.timeToNu(o, nu + Math.PI), nuA: nu }; }

  // engine for a powered descent: the efficient drive unless the ship is too heavy for it
  const landMode = sim => sim.body.atm ? 'air' : sim.s.vac.T / sim.mass > 5.2 ? 'vac' : 'pulse';

  const PLAN = {
    circ(sim, at) { const o = sim.orbit(), tb = at === 'pe' ? o.tPe : o.tAp; if (!isFinite(tb)) return null; const s = Orbit.at(o, tb), R = V.len(s.r), W = o.W, vc = V.mul(V.cross(W, V.mul(s.r, 1 / R)), Math.sqrt(sim.body.mu / R)); return makeNode(sim, sim.t + tb, toFrame(V.sub(vc, s.v), frame(s.r, s.v)), at === 'pe' ? 'Circularise at periapsis' : 'Circularise at apoapsis'); },
    plane(sim) { const o = sim.orbit(), T = sim.target; if (!T || !T.orbit) return null; const p = planes(o, T.orbit.W); if (p.inc < 2e-4) return null; const k = p.an < 40 ? 'dn' : p.dn < 40 ? 'an' : p.an < p.dn ? 'an' : 'dn', tb = p[k], s = Orbit.at(o, tb), f = frame(s.r, s.v); const u = V.norm(s.r), vh = V.perp(s.v, u), vr = V.sub(s.v, vh), sp = V.len(vh), dir = V.norm(V.cross(T.orbit.W, u)); return makeNode(sim, sim.t + tb, toFrame(V.sub(V.add(vr, V.mul(dir, sp)), s.v), f), 'Match orbital plane'); },
    transfer(sim) {
      const T = sim.target; if (!T) return null; if (T.id === 'sable' || (T.body && T.body !== sim.body)) return sim.body.id === 'veyra' ? PLAN.moon(sim) : PLAN.home(sim); if (!T.orbit) return null; const o = sim.orbit(), mu = sim.body.mu, tt = 0; if (o.e >= 1) return null;
      // search departure and flight time for the cheapest pair of burns
      const syn = Math.abs(TAU / (o.n - T.orbit.n)), th = Math.PI * Math.sqrt(Math.pow((o.a + T.orbit.a) / 2, 3) / mu), span = Math.min(syn * 1.05, 40 * o.T) + o.T; let best = null; const lead = 75; const ev = (tb, tf) => { const s = Orbit.at(o, tb), q = Orbit.at(T.orbit, sim.t + tb + tf - tt), L = lambert(s.r, q.r, tf, mu, o.W); if (!L) return null; const d1 = V.sub(L.v1, s.v), a = V.len(d1), b = V.len(V.sub(q.v, L.v2)); const oo = Orbit.from(s.r, L.v1, mu); if (oo.rp < sim.body.R + (sim.body.atm ? 125e3 : 12e3) && tf > 0) { const nu1 = oo.nu, end = nu1 + L.dn; if (nu1 < 0 || end > TAU) if (oo.rp < sim.body.R + (sim.body.atm ? 110e3 : 9e3)) return null; } return { tb, tf, d1, c: a + b * .85 + tb * 1.2e-3, s, a, b }; };
      // look closely at the next few laps, coarsely further out, then polish the best few candidates
      const late = sim.deadline ? sim.deadline - 3600 - sim.t : 1e18, wt = sim.deadline ? 9e-3 : 3e-3, L0 = []; const cost = e => { if (e) e.c += e.tb * (wt - 1.2e-3) + Math.max(0, e.tb + e.tf - late) * .2; return e; }; const near = Math.min(span, 6 * o.T); const go = (tb, step) => { let b = null; for (let k = 0; k < 9; k++) { const e = cost(ev(tb, th * (.62 + .055 * k))); if (e && (!b || e.c < b.c)) b = e; } if (b) { b.h = step; L0.push(b); } };
      for (let t = 0; t < near; t += o.T / 40) go(lead + t, o.T / 40); const st2 = Math.max(o.T / 36, (span - near) / 260); for (let t = near; t < span; t += st2) go(lead + t, st2); if (!L0.length) return null; L0.sort((a, b) => a.c - b.c);
      for (const c0 of L0.slice(0, 7)) { let c = c0, hb = c0.h, hf = th * .055; for (let it = 0; it < 26; it++) { let imp = false; for (const [a, b] of [[hb, 0], [-hb, 0], [0, hf], [0, -hf]]) { const e = c.tb + a > lead * .8 ? cost(ev(c.tb + a, c.tf + b)) : null; if (e && e.c < c.c) { c = e; imp = true; } } if (!imp) { hb *= .5; hf *= .5; } } if (!best || c.c < best.c) best = c; }
      const n = makeNode(sim, sim.t + best.tb, toFrame(best.d1, frame(best.s.r, best.s.v)), 'Transfer to ' + T.name); n.arrive = n.t + best.tf; n.vrel = best.b; return aimAt(sim, n, n.arrive);
    },
    // aim beside the station, square to the arrival velocity, so that a late braking burn slides past instead of into it
    correct(sim) {
      const T = sim.target; if (!T || !T.orbit || T.body !== sim.body) return T && (T.id === 'sable' || T.body && T.body.id === 'sable') ? PLAN.midcourse(sim) : PLAN.trim(sim); const o = sim.orbit(), ca = closest(o, sim.t, T.orbit, 0, sim.t + 60, Math.min(o.T || 9000, 9000)), lead = 45, off = T.R + 190, tf = ca.t - sim.t - lead; if (tf < 120) return null;
      const s1 = Orbit.at(o, ca.t - sim.t), q1 = Orbit.at(T.orbit, ca.t), vr = V.sub(s1.v, q1.v), up = V.norm(q1.r), side = V.norm(V.len(vr) > 1 ? V.perp(up, V.norm(vr)) : up); const aim = q => V.mad(q.r, side, -off); let best = null; const s = Orbit.at(o, lead);
      for (let k = -6; k <= 6; k++) { const f = tf * (1 + k * .02), q = Orbit.at(T.orbit, sim.t + lead + f), L = lambert(s.r, aim(q), f, sim.body.mu, o.W); if (!L) continue; const d = V.sub(L.v1, s.v), c = V.len(d); if (!best || c < best.c) best = { c, d, f }; } if (!best || best.c < .05) return null; const n = makeNode(sim, sim.t + lead, toFrame(best.d, frame(s.r, s.v)), 'Course correction'); n.arrive = n.t + best.f; return n;
    },
    match(sim) { const T = sim.target; if (!T || !T.orbit || T.body !== sim.body) return null; const o = sim.orbit(), ca = closest(o, sim.t, T.orbit, 0, sim.t + 5, Math.min(o.T || 7000, 7000)); const s = Orbit.at(o, ca.t - sim.t), q = Orbit.at(T.orbit, ca.t), n = makeNode(sim, ca.t, toFrame(V.sub(q.v, s.v), frame(s.r, s.v)), 'Match velocity'); n.match = true; n.miss = ca.d; return n; },
    // retrograde burn that brings periapsis down so that a 62 degree entry carries the ship to the port
    deorbit(sim, port) {
      const o = sim.orbit(), B = sim.body; if (o.e >= 1) return null; const T = port || DV.PORTS.halden; if (T.body !== B) return null; if (!B.atm) return PLAN.descend(sim, T); const pe = B.R + 42e3; let best = null, range = 0, dur = 0;
      const ev = (tb, full) => {
        const s = Orbit.at(o, tb), f = frame(s.r, s.v); let lo = 5, hi = 900; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, oo = Orbit.from(s.r, V.mad(s.v, f.p, -m), B.mu); if (oo.rp > pe) lo = m; else hi = m; } const dv = (lo + hi) / 2, oo = Orbit.from(s.r, V.mad(s.v, f.p, -dv), B.mu), nu = Orbit.nuAtRadius(oo, B.R + 108e3); if (nu == null) return null; const te = Orbit.timeToNu(oo, -nu), e = Orbit.at(oo, te), t1 = sim.t + tb + te, W = oo.W, u = V.norm(e.r);
        if (full || !range) { const L = fly(sim, e.r, e.v, t1, { aoa: 62 * D2R, hEnd: 1700 }); if (!L) return null; range = V.angle(u, DV.toInertial(B, L.d, L.t)); dur = L.t - t1; }
        const tgt = DV.toInertial(B, T.d, t1 + dur), ip = V.rot(u, W, range), a = V.dot(tgt, V.cross(W, u)), b = V.dot(tgt, u); let along = Math.atan2(a, b) - range; along = DV.wrapPi(along); return { tb, dv, along: along * B.R, cross: Math.asin(clamp(V.dot(tgt, W), -1, 1)) * B.R, miss: V.angle(ip, tgt) * B.R };
      };
      const span = Math.min(17 * o.T, 100000), n = Math.ceil(span / 60); for (let i = 0; i < n; i++) { const e = ev(120 + i * 60); if (e) { const k = Math.max(0, Math.abs(e.along) - 250e3) + Math.max(0, Math.abs(e.cross) - 90e3) * 3 + i * 90; if (!best || k < best.k) { best = e; best.k = k; } } } if (!best) return null;
      for (let it = 0; it < 5; it++) { const w = (o.n - B.omega) * B.R, e = ev(best.tb, true); if (!e) break; const e2 = ev(Math.max(60, best.tb + e.along / w), true); if (!e2) break; best = e2; if (Math.abs(e2.along) < 500) break; }
      const N = makeNode(sim, sim.t + best.tb, [-best.dv, 0, 0], 'Deorbit for ' + T.name); N.miss = best.miss; N.cross = best.cross; N.along = best.along; return N;
    },
    // airless descent: drop periapsis to 14 km, one braking distance short of the pad
    descend(sim, T) {
      const o = sim.orbit(), B = sim.body, rp = B.R + 14e3, acc = sim.s[landMode(sim)].T / sim.mass, vp0 = Math.sqrt(2 * B.mu / rp - 2 * B.mu / (rp + o.a)), brake = .82 * vp0 * vp0 / acc / B.R; let best = null; const N = 900, span = Math.min(o.T * 40, 60 * 86400);
      const ev = tb => { const s = Orbit.at(o, tb), f = frame(s.r, s.v), ra = V.len(s.r), vp = Math.sqrt(B.mu * (2 / ra - 2 / (rp + ra))), dv = V.len(s.v) - vp, oo = Orbit.from(s.r, V.mad(s.v, f.p, -dv), B.mu), te = oo.tPe, e = Orbit.at(oo, te), tgt = DV.toInertial(B, T.d, sim.t + tb + te + 200), u = V.norm(e.r), a = Math.atan2(V.dot(tgt, V.cross(oo.W, u)), V.dot(tgt, u)); return { tb, dv, along: DV.wrapPi(a - brake) * B.R, cross: Math.asin(clamp(V.dot(tgt, oo.W), -1, 1)) * B.R }; };
      const m = Math.ceil(span / (o.T / 40)); for (let i = 0; i < Math.min(m, 1600); i++) { const e = ev(90 + i * o.T / 40), k = Math.max(0, Math.abs(e.along) - 250e3) * 2 + Math.max(0, Math.abs(e.cross) - 8e3) * 6 + i * 60; if (!best || k < best.k) { best = e; best.k = k; } } void N;
      for (let it = 0; it < 6; it++) { const e = ev(Math.max(60, best.tb + best.along / ((o.n - B.omega) * B.R))); best = e; if (Math.abs(e.along) < 300) break; } const n = makeNode(sim, sim.t + best.tb, [-best.dv, 0, 0], 'Descent for ' + T.name); n.miss = Math.abs(best.along); n.cross = best.cross; return n;
    },
    // injection to Sable: prograde burn whose patched path passes ~110 km above the surface
    moon(sim) {
      const o = sim.orbit(), M = DV.BODIES.sable, mu = sim.body.mu; if (sim.body.id !== 'veyra' || o.e >= 1) return null; let best = null; const goal = M.R + 110e3;
      const ev = (tb, dv, dn) => { const s = Orbit.at(o, tb), f = frame(s.r, s.v), oo = Orbit.from(s.r, V.add(s.v, fromFrame([dv, dn, 0], f)), mu); if (oo.ra < M.orbit.a * .9 && oo.e < 1) return null; const enc = encounter(oo, sim.t + tb, 6 * 86400); if (!enc) { const ca = closestMoon(oo, sim.t + tb); return { tb, dv, dn, c: 5e7 + ca }; } return { tb, dv, dn, enc, c: Math.abs(enc.o.rp - goal) + (V.dot(enc.o.W, M.orbit.W) > 0 ? 0 : 0) + dv * 20 }; };
      const rp = o.a, vt = Math.sqrt(mu * (2 / rp - 2 / (rp + M.orbit.a))) - Math.sqrt(mu / rp);
      // a coasting path stays in the plane of the parking orbit, so leave when Sable will be crossing that plane on arrival
      let w0 = 0; for (let w = 0; w < 18 * 86400; w += 7200) if (Math.abs(V.dot(DV.bodyPos(M, sim.t + w + 4.8 * 86400), o.W)) < 1.4e7) { w0 = w; break; }
      for (let i = 0; i < 48; i++) for (const k of [0, 25]) { const e = ev(w0 + 120 + o.T * i / 48, vt + k, 0); if (e && (!best || e.c < best.c)) best = e; } if (!best) return null; let h = [o.T / 48, 12, 12]; for (let it = 0; it < 90; it++) { let imp = false; for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) { const p = [best.tb, best.dv, best.dn]; p[a] += sg * h[a]; if (p[0] < 90) continue; const e = ev(...p); if (e && e.c < best.c) { best = e; imp = true; } } if (!imp) h = h.map(x => x * .55); if (h[1] < 1e-4) break; }
      const n = makeNode(sim, sim.t + best.tb, [best.dv, best.dn, 0], 'Injection to Sable'); n.enc = best.enc; if (n.enc) aimAt(sim, n, n.enc.t); return n;
    },
    // small burn now that moves periapsis to a chosen radius, for the least delta-v
    trim(sim, rp) {
      const o = sim.orbit(), B = sim.body; rp = rp || B.R + (B.atm ? 200e3 : 110e3); const lead = 60, s = Orbit.at(o, lead), f = frame(s.r, s.v); let best = null; if (V.dot(s.r, s.v) > 0 && o.e >= 1) return null;
      for (let k = 0; k < 24; k++) { const a = k * TAU / 24, u = fromFrame([Math.cos(a), 0, Math.sin(a)], f), g = x => Orbit.from(s.r, V.mad(s.v, u, x), B.mu).rp - rp; const g0 = g(0); let hi = .5; while (hi < 900 && g(hi) * g0 > 0) hi *= 1.6; if (hi >= 900) continue; let lo = 0; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (g(m) * g0 > 0) lo = m; else hi = m; } if (!best || hi < best.x) best = { x: hi, a }; }
      return best && best.x > .05 ? makeNode(sim, sim.t + lead, [best.x * Math.cos(best.a), 0, best.x * Math.sin(best.a)], 'Trim periapsis to ' + Math.round((rp - B.R) / 1000) + ' km') : null;
    },
    // correction on the way to Sable
    midcourse(sim) {
      const o = sim.orbit(), M = DV.BODIES.sable; if (sim.body.id !== 'veyra') return PLAN.trim(sim); const goal = M.R + 110e3, lead = 90, s = Orbit.at(o, lead), f = frame(s.r, s.v), t0 = sim.t + lead;
      const ev = a => { const oo = Orbit.from(s.r, V.add(s.v, fromFrame(a, f)), sim.body.mu), enc = encounter(oo, t0, 8 * 86400); return { a, enc, c: (enc ? Math.abs(enc.o.rp - goal) + tilt(enc) * 3e6 : 5e7 + closestMoon(oo, t0)) + V.len(a) * 3000 }; };
      const Wt = sim.target && sim.target.body === M && sim.target.orbit ? sim.target.orbit.W : null, tilt = e => Wt ? Math.acos(clamp(V.dot(e.o.W, Wt), -1, 1)) : 0;
      let best = null, h = 8; for (const s0 of [[0, 0, 0], [0, 22, 0], [0, -22, 0], [0, 0, 22], [0, 0, -22], [15, 0, 0], [-15, 0, 0]]) { let b = ev(s0), k = 8; for (let it = 0; it < 26; it++) { let imp = false; for (let i = 0; i < 3; i++) for (const g of [-1, 1]) { const p = b.a.slice(); p[i] += g * k; const e = ev(p); if (e.c < b.c) { b = e; imp = true; } } k *= imp ? 1.15 : .5; } if (!best || b.c < best.c) best = b; } h = 2; for (let it = 0; it < 120 && h > 1e-4; it++) { let imp = false; for (let i = 0; i < 3; i++) for (const g of [-1, 1]) { const p = best.a.slice(); p[i] += g * h; const e = ev(p); if (e.c < best.c) { best = e; imp = true; } } h *= imp ? 1.15 : .5; } if (!best.enc || V.len(best.a) < .05) return null; const n = makeNode(sim, t0, best.a, 'Course correction'); n.enc = best.enc; return n;
    },
    // from Sable orbit back to an entry corridor at Veyra
    home(sim) {
      const o = sim.orbit(), M = sim.body, mu = M.mu, P = DV.BODIES.veyra; if (M.id !== 'sable' || o.e >= 1) return null; const goal = P.R + 200e3; let best = null;
      const ev = (tb, dv) => { const s = Orbit.at(o, tb), f = frame(s.r, s.v), oo = Orbit.from(s.r, V.mad(s.v, f.p, dv), mu); if (oo.e <= 1) return null; const nu = Orbit.nuAtRadius(oo, M.soi); if (nu == null) return null; const te = Orbit.timeToNu(oo, nu), e = Orbit.at(oo, te), T = sim.t + tb + te, h = Orbit.from(V.add(e.r, DV.bodyPos(M, T)), V.add(e.v, DV.bodyVel(M, T)), P.mu); return { tb, dv, h, c: Math.abs(h.rp - goal) + dv * 60 }; };
      const ve = Math.sqrt(2 * mu / o.a) - Math.sqrt(mu / o.a); for (let i = 0; i < 120; i++) for (const k of [40, 90, 160, 240, 330]) { const e = ev(90 + o.T * i / 120, ve + k); if (e && (!best || e.c < best.c)) best = e; } if (!best) return null; let h = [o.T / 120, 20]; for (let it = 0; it < 80; it++) { let imp = false; for (let a = 0; a < 2; a++) for (const g of [-1, 1]) { const p = [best.tb, best.dv]; p[a] += g * h[a]; if (p[0] < 60) continue; const e = ev(...p); if (e && e.c < best.c) { best = e; imp = true; } } if (!imp) h = h.map(x => x * .55); if (h[1] < 1e-4) break; } const n = makeNode(sim, sim.t + best.tb, [best.dv, 0, 0], 'Departure for Veyra'); n.home = best.h; return n;
    }
  };
  function closestMoon(o, t0) { const M = DV.BODIES.sable; let b = 1e18; for (let i = 0; i <= 90; i++) { const t = i * 5200; const d = V.dist(Orbit.at(o, t).r, DV.bodyPos(M, t0 + t)); if (d < b) b = d; } return b; }
  // first entry into Sable's sphere of influence: returns the orbit relative to Sable
  function encounter(o, t0, span) {
    const M = DV.BODIES.sable; if (o.e < 1 && o.ra < M.orbit.a - M.soi) return null; const f = t => V.dist(Orbit.at(o, t).r, DV.bodyPos(M, t0 + t)) - M.soi; const N = 130; let p = f(0); if (p < 0) return null; for (let i = 1; i <= N; i++) { const t = span * i / N, d = f(t); if (d < 0) { let a = span * (i - 1) / N, b = t; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (f(m) < 0) b = m; else a = m; } const s = Orbit.at(o, b); return { t: t0 + b, o: Orbit.from(V.sub(s.r, DV.bodyPos(M, t0 + b)), V.sub(s.v, DV.bodyVel(M, t0 + b)), M.mu) }; } p = d; } return null;
  }

  // ---------- flight director ----------
  // Returns {dir, mode, thr, text, lamp} describing what a good pilot would do now.
  function director(sim, goal) {
    const B = sim.body, up = sim.up, alt = sim.alt, g = B.mu / V.len2(sim.r), vs = sim.surfVel(), VS = V.len(vs), vz = V.dot(sim.v, up); const o = sim.orbit(), hT = goal && goal.alt || (B.atm ? 200e3 : 60e3);
    const st = goal && goal.st, W = st && st.orbit && st.body === B ? st.orbit.W : null; let hz;
    { const r = V.len(sim.r), vc = Math.sqrt(B.mu / r); if (W) { const pr = V.cross(W, up); const cr = V.dot(up, W) * r, vh = V.perp(sim.v, up); const want = V.add(V.mul(pr, vc), V.mul(W, clamp(-cr / 260, -260, 260))); hz = V.norm(V.perp(V.sub(want, vh), up)); if (V.dot(hz, pr) < .2) hz = pr; } else { const az = 90 * D2R, n = V.norm(V.perp([0, 0, 1], up)), e = V.cross(n, up); hz = V.add(V.mul(n, Math.cos(az)), V.mul(e, Math.sin(az))); const h = V.perp(sim.v, up); if (V.len(h) > 900) hz = V.norm(h); } }
    const D = { hz, up }; const mk = pit => V.add(V.mul(hz, Math.cos(pit)), V.mul(up, Math.sin(pit)));
    const pe = o.rp - B.R, ap = o.ra - B.R; D.ap = ap; D.pe = pe;
    if (!B.atm) { // vacuum ascent: clear the terrain, build speed sideways, coast to the top, round it off
      const hp = goal && goal.alt || 30e3, agl = alt - (sim.f.gh || 0), acc = sim.s.vac.T / sim.mass, A = sim.asc = sim.asc && sim.asc.t0 === sim.met ? sim.asc : { t0: sim.met, coast: false }; if (pe > 12e3) { D.done = true; D.text = 'Stable orbit'; return D; } D.mode = 'vac'; let pit;
      if (ap >= hp && agl > 800) A.coast = true; if (A.coast && ap < hp * .6 && !A.burn) A.coast = false;
      if (!A.coast) { if (agl < 260) { pit = Math.PI / 2; D.text = 'Straight up to clear the terrain'; } else { const vt = clamp((hp * .55 - agl) / 45, 25, 90), need = g - V.len2(V.perp(sim.v, up)) / V.len(sim.r) + (vt - vz) / 8; pit = Math.asin(clamp(need / acc, -.1, .9)); D.text = 'Pitch over and build speed along the surface'; } D.dir = mk(pit); D.pit = pit; D.thr = 1; return D; }
      const vA = Math.sqrt(Math.max(0, B.mu * (2 / o.ra - 1 / o.a))), vC = Math.sqrt(B.mu / o.ra), tb = Math.max(0, vC - vA) / acc, tA = o.tAp > o.T / 2 ? o.tAp - o.T : o.tAp; if (tA > tb * .55 + 2 && !A.burn) { D.thr = 0; D.dir = mk(0); D.pit = 0; D.text = 'Engines off. Coast to apoapsis, burn in ' + Math.max(0, Math.round(tA - tb * .5)) + ' s'; return D; }
      A.burn = true; const geff = g - V.len2(V.perp(sim.v, up)) / V.len(sim.r); pit = Math.asin(clamp((geff - vz / 40) / acc, -.4, .6)); D.thr = 1; D.pit = pit; D.dir = mk(pit); D.text = 'Burn at the horizon until the orbit closes'; return D;
    }
    const air = DV.engineAt(sim.s, 'air', sim.f.rho || 1.225, sim.f.mach || 0), aA = air.T / sim.mass; let pit;
    const h = alt / 1000;
    if (pe > 128e3) { D.done = true; D.text = 'Stable orbit'; return D; }
    const A = sim.asc = sim.asc && sim.asc.t0 === sim.met ? sim.asc : { t0: sim.met, coast: false, pulse: false };
    if (ap >= hT * .93 && h > 60) A.coast = true; if (A.coast && ap < hT * .72) A.coast = false;
    if (!A.coast) {
      const prog = [[0, 90], [.35, 88], [1.2, 80], [3, 66], [6, 50], [10, 35], [14, 25], [18, 19], [23, 17], [30, 18], [45, 17], [60, 14], [80, 10], [120, 6]]; let i = 1; while (i < prog.length - 1 && prog[i][0] < h) i++; pit = lerp(prog[i - 1][1], prog[i][1], clamp((h - prog[i - 1][0]) / (prog[i][0] - prog[i - 1][0]), 0, 1)) * D2R;
      const airOK = !A.pulse && aA > g * .5 && h < 31 && !(sim.f.mach > 6.4); if (!airOK) A.pulse = true; D.mode = airOK ? 'air' : 'pulse';
      if (D.mode === 'pulse') { const aT = sim.s.pulse.T / sim.mass, vh = V.len(V.perp(sim.v, up)), geff = g - vh * vh / V.len(sim.r); const vzT = clamp((hT * .9 - alt) / 150, 40, 760), need = geff + (vzT - vz) / 30; const p2 = Math.asin(clamp(need / aT, -.12, .75)); pit = h < 34 ? Math.max(p2, 17 * D2R) : p2;
        // raise the nose no faster than the air allows: the thinner it gets, the further from the airflow the ship may point
        if (VS > 300) pit = Math.min(pit, Math.asin(clamp(V.dot(vs, up) / VS, -1, 1)) + clamp(9 * 14e3 / Math.max(sim.f.q || 0, 100), 6, 90) * D2R); }
      D.thr = 1; const vv = V.dot(vs, up); if (h < 45 && sim.f.q > 47e3) { D.thr = .55; D.lamp = 'q'; } if (h < .12) { pit = Math.PI / 2; } D.pit = pit; D.dir = mk(pit); void vv;
      D.text = h < .35 ? 'Vertical climb' : D.mode === 'air' ? 'Follow the pitch marker, let the air engines work' : 'Pulse drive: burn until apoapsis reads ' + Math.round(hT / 1000) + ' km';
      return D;
    }
    // coast to apoapsis, then raise periapsis
    const acc = sim.s.vac.T / sim.mass, vA = Math.sqrt(B.mu * (2 / o.ra - 1 / o.a)), vC = Math.sqrt(B.mu / o.ra), need = Math.max(0, vC - vA), tb = need / acc; D.mode = alt > 72e3 ? 'vac' : 'pulse'; const tA = o.tAp > o.T / 2 ? o.tAp - o.T : o.tAp; D.tb = tb; D.tA = tA;
    if (tA > tb * .56 + 2 && !A.burn) { D.thr = 0; D.pit = 0; D.dir = mk(0); D.text = 'Engines off. Coast to apoapsis, burn in ' + Math.max(0, Math.round(tA - tb * .5)) + ' s'; return D; }
    A.burn = true; const vzNow = vz; const geff = g - V.len2(V.perp(sim.v, up)) / V.len(sim.r); pit = Math.asin(clamp((geff - vzNow / 55) / acc, -.3, .5)); D.thr = 1; D.pit = pit; D.dir = mk(pit); D.text = 'Burn at the horizon until periapsis clears 128 km'; return D;
  }

  // ---------- landing prediction: fly the path forward with the lift and drag of the commanded attitude ----------
  // o: {aoa, bank} for a belly-first ship, or nothing for a plain ballistic fall
  function fly(sim, r, v, t, o) {
    const B = sim.body, S = sim.s, m = sim.mass; r = r.slice(); v = v.slice(); const t0 = t; let sL = 0, sD = S.area * .8, sb = 0, cb = 1; const hEnd = o && o.hEnd || 60; if (o) { const a = o.aoa == null ? 62 * D2R : o.aoa, c = Math.cos(a), s = Math.sin(a), N = S.plan * s * (1.45 * c + 1.5 * s); sL = N * c; sD = N * s + S.area * .25 * c * c; sb = Math.sin(o.bank || 0); cb = Math.cos(o.bank || 0); }
    for (let i = 0; i < 4000; i++) {
      const R = V.len(r), h = R - B.R; if (h < hEnd) break; const dt = h > 130e3 ? 8 : h < 3000 ? .8 : h < 20e3 ? 1.5 : 2.5; let a = V.mul(r, -B.mu / (R * R * R)); if (B.atm && h < B.atm.top) { const rho = B.atm.rho0 * Math.exp(-h / B.atm.H) * smooth(B.atm.top, B.atm.top - 15e3, h), va = V.sub(v, DV.airVel(B, r)), Va = V.len(va), k = rho * Va * sD / (2 * m); if (sL && Va > 1) { const vh = V.mul(va, 1 / Va), u0 = V.norm(V.perp(r, vh)), sd = V.cross(vh, u0), u = V.add(V.mul(u0, cb), V.mul(sd, sb)); a = V.mad(a, u, rho * Va * Va * sL / (2 * m) / (1 + k * dt * .5)); } a = V.mad(a, va, -k / (1 + k * dt * .5)); }
      v = V.mad(v, a, dt); r = V.mad(r, v, dt); t += dt; if (t - t0 > 12000) return null;
    } return { d: DV.toFixed(B, V.norm(r), t), t, r };
  }
  function impact(sim, o) { const B = sim.body, ob = sim.orbit(); if (B.atm ? ob.rp > B.R + 85e3 : ob.rp > B.R + 8000) return null; return fly(sim, sim.r, sim.v, sim.t, B.atm ? o : null); }

  DV.Nav = { lambert, frame, toFrame, fromFrame, makeNode, afterNode, burnTime, closest, planes, PLAN, encounter, director, impact, fly, steerBurn, landMode };
})(typeof globalThis !== 'undefined' ? globalThis : window);
