'use strict';
// Flight simulation: rigid body, three engine modes, aerodynamics, heating, contact, docking.
// Body axes: x right, y nose, z dorsal. States are relative to the current body, in inertial axes.
(function (G) {
  const DV = G.DV, { V, Q, Orbit, clamp, lerp, smooth } = DV;
  const G0 = 9.80665, D2R = Math.PI / 180;

  // masses in kg, thrust in N, Isp in s
  const SHIPS = {
    wren: { id: 'wren', name: 'Wren', cls: 'Light shuttle', dry: 25000, fuel: 38000, mono: 1400, cargo: 8000, seats: 4, len: 24, rad: 2.4, foot: 14.35, nose: 13.28, area: 14, plan: 128, side: 74, air: { T: 990e3, isp: 2900 }, pulse: { T: 1450e3, isp: 1090 }, vac: { T: 300e3, isp: 2000 }, rcs: 6400, gyro: 1, price: 0, desc: 'Light, honest and forgiving. Eight tonnes to orbit if you fly it well.' },
    ox: { id: 'ox', name: 'Ox', cls: 'Heavy freighter', dry: 47000, fuel: 88000, mono: 3200, cargo: 24000, seats: 2, len: 30, rad: 3.6, foot: 17.75, nose: 16.28, area: 32, plan: 225, side: 130, air: { T: 2180e3, isp: 2700 }, pulse: { T: 3150e3, isp: 1050 }, vac: { T: 620e3, isp: 1950 }, rcs: 11500, gyro: .62, price: 120000, desc: 'Lifts twenty-four tonnes. Turns like a cathedral, and stops like one.' },
    kestrel: { id: 'kestrel', name: 'Kestrel', cls: 'Fast courier', dry: 21500, fuel: 38000, mono: 1700, cargo: 5000, seats: 2, len: 25, rad: 2.0, foot: 14.95, nose: 13.78, area: 10, plan: 112, side: 60, air: { T: 1020e3, isp: 3000 }, pulse: { T: 1700e3, isp: 1130 }, vac: { T: 460e3, isp: 2150 }, rcs: 8200, gyro: 1.5, price: 160000, desc: 'Too much engine in too little ship. The one with the legs for Sable.' }
  };
  // upgrades: multipliers per level
  const UPGRADES = {
    tanks: { name: 'Stretched tanks', max: 3, price: [14000, 26000, 48000], text: '+7% propellant per level', f: (s, l) => { s.fuel *= 1 + .07 * l; } },
    engines: { name: 'Engine tuning', max: 3, price: [18000, 34000, 60000], text: '+4% thrust and efficiency per level', f: (s, l) => { for (const e of ['air', 'pulse', 'vac']) { s[e].T *= 1 + .04 * l; s[e].isp *= 1 + .04 * l; } } },
    shield: { name: 'Heat shield', max: 3, price: [9000, 17000, 32000], text: '+90 K skin limit per level', f: (s, l) => { s.heatLim = (s.heatLim || 0) + 90 * l; } },
    rcs: { name: 'Thruster blocks', max: 2, price: [8000, 16000], text: '+20% thruster force, +25% monopropellant per level', f: (s, l) => { s.rcs *= 1 + .2 * l; s.mono *= 1 + .25 * l; } },
    frame: { name: 'Frame and legs', max: 2, price: [10000, 21000], text: 'Tougher airframe, +1 m/s landing tolerance per level', f: (s, l) => { s.tough = l; } }
  };
  function makeStats(id, up) { const s = JSON.parse(JSON.stringify(SHIPS[id])); s.heatLim = 0; s.tough = 0; for (const k in up || {}) if (up[k] && UPGRADES[k]) UPGRADES[k].f(s, up[k]); return s; }

  const ENG = ['air', 'pulse', 'vac'];
  // fraction of rated thrust and Isp for each mode, from air density ratio, pressure ratio and Mach
  function engine(s, mode, rho, mach) {
    const e = s[mode], d = rho / 1.225;
    if (mode === 'air') { const f = Math.pow(d, .6) * (1 + .75 * Math.pow(mach, 1.2)) * smooth(8.2, 5.2, mach) * smooth(.0009, .009, d); const k = Math.min(1.12, f); return { T: e.T * k, isp: e.isp * (1 - .085 * Math.min(mach, 7)), k }; }
    if (mode === 'pulse') { const k = 1 - .26 * d; return { T: e.T * k, isp: e.isp * (1 - .22 * d), k }; }
    const k = smooth(.0035, .00003, d); return { T: e.T * k, isp: e.isp * (.3 + .7 * k), k };
  }

  const WARPS = [1, 2, 4, 10, 50, 100, 1000, 10000, 100000];
  const LIM = { vs: 5.5, hs: 3.0, tilt: 11 * D2R };

  class Sim {
    constructor(stats) {
      this.s = stats; this.t = 0; this.body = DV.BODIES.veyra; this.r = [0, 0, 0]; this.v = [0, 0, 0]; this.q = Q.id(); this.w = [0, 0, 0];
      this.fuel = stats.fuel; this.mono = stats.mono; this.cargo = 0; this.thr = 0; this.mode = 'air'; this.gear = 0; this.gearCmd = 0; this.hull = 100; this.tb = 280; this.tt = 280;
      this.landed = null; this.docked = null; this.dead = null; this.in = { p: 0, y: 0, r: 0, x: 0, u: 0, z: 0, fine: false }; this.sas = 'hold'; this.hold = Q.id(); this.rcsOn = true; this.warp = 0; this.target = null; this.tport = 0; this.node = null;
      this.wind = [0, 0, 0]; this.slosh = null; this.ev = []; this.rail = null; this.maxG = 0; this.f = {}; this.others = []; this.met = null; this.gfelt = 1; this.jets = [0, 0, 0, 0, 0, 0]; this.stick = [0, 0, 0]; this.dv = 0;
    }
    // heaviest propellant load the air engines can still land with, and a valve to get there
    get landFuel() { const s = this.s; return Math.max(3000, s.air.T / (1.72 * G0) - s.dry - this.mono - this.cargo); }
    dump() { this.dumpTo = Math.min(this.landFuel * .97, this.fuel); }
    get mass() { return this.s.dry + this.fuel + this.mono + this.cargo; }
    get up() { return V.norm(this.r); }
    get alt() { return V.len(this.r) - this.body.R; }
    nose() { return Q.rot(this.q, [0, 1, 0]); }
    dorsal() { return Q.rot(this.q, [0, 0, 1]); }
    event(type, data) { this.ev.push(Object.assign({ type, t: this.t }, data)); }
    orbit() { return Orbit.from(this.r, this.v, this.body.mu); }
    ground() { const d = DV.toFixed(this.body, V.norm(this.r), this.t); return DV.groundHeight(this.body, d, 4); }
    surfVel() { return V.sub(this.v, V.add(DV.airVel(this.body, this.r), [0, 0, 0])); }
    // place on a pad, belly facing the launch azimuth so that pitching down starts the turn
    placeOnPad(port, off) {
      this.body = port.body; const up = DV.toInertial(port.body, port.d, this.t), n = DV.toInertial(port.body, port.north, this.t), e = DV.toInertial(port.body, port.east, this.t), az = port.az * D2R;
      const hd = V.add(V.mul(n, Math.cos(az)), V.mul(e, Math.sin(az))); this.q = Q.look(up, V.neg(hd)); this.landed = { d: port.d.slice(), h: port.elev + this.s.foot, q: Q.mul(Q.axis([0, 0, 1], -DV.rotAngle(this.body, this.t)), this.q), port: port.id, set: 1 };
      this.gear = this.gearCmd = 1; this.w = [0, 0, 0]; this.thr = 0; this.docked = null; this.rail = null; this.mode = this.body.atm ? 'air' : 'pulse'; this.tb = this.tt = 290; this.pin();
    }
    pin() { const L = this.landed, B = this.body; this.r = V.mul(DV.toInertial(B, L.d, this.t), B.R + L.h); this.v = DV.airVel(B, this.r); this.q = Q.norm(Q.mul(Q.axis([0, 0, 1], DV.rotAngle(B, this.t)), L.q)); this.w = [0, 0, 0]; }
    dockTo(st, pi) { this.docked = { st: st.id, pi }; this.rail = null; this.thr = 0; this.w = [0, 0, 0]; this.warp = 0; this.pinDock(st); }
    pinDock(st) { const S = DV.stationState(st, this.t), P = st.ports[this.docked.pi], n = Q.rot(S.q, P.n), up = Q.rot(S.q, [0, 0, 1]); this.body = st.body; this.q = this.docked.q0 ? Q.norm(Q.mul(S.q, this.docked.q0)) : Q.look(V.neg(n), up); const p = V.add(S.r, Q.rot(S.q, P.p)); this.r = V.sub(p, V.mul(Q.rot(this.q, [0, 1, 0]), this.s.nose)); this.v = V.add(S.v, V.cross(S.w, V.sub(this.r, S.r))); }
    undock(st) { const n = this.nose(); this.pinDock(st); this.docked = null; this.v = V.mad(this.v, n, -.25); this.hold = this.q; this.sas = 'hold'; this.event('undock', { st: st.id }); this.lockout = this.t + 25; }

    // navigation reference directions
    dirs() {
      const up = this.up, B = this.body, vs = this.surfVel(), o = { up }; const useSurf = this.velMode() === 'surface';
      const v = useSurf ? vs : this.v; o.pro = V.len(v) > .5 ? V.norm(v) : up; const h = V.norm(V.cross(this.r, this.v)); o.norm = h; o.rad = V.norm(V.perp(up, V.norm(this.v)));
      const T = this.targetState(); if (T) { const d = V.sub(T.pp, V.add(this.r, V.mul(this.nose(), this.s.nose))); o.tgt = V.norm(d); const rv = V.sub(this.v, T.v); o.rv = rv; o.rvn = V.len(rv) > .02 ? V.norm(rv) : V.neg(o.tgt); o.port = T.n; o.dist = V.len(V.sub(T.r, this.r)); }
      if (this.node) o.node = this.node.left ? V.norm(this.node.left) : null; return o;
    }
    velMode() { if (this.velForce) return this.velForce; if (this.target && this.nearT < 60000 && this.alt > 100e3) return 'target'; return this.body.atm ? (this.alt < 70e3 ? 'surface' : 'orbit') : (this.alt < 25e3 ? 'surface' : 'orbit'); }
    targetState() {
      const st = this.target; if (!st) return null; if (st.kind === 'port') { const r = V.mul(DV.toInertial(st.body, st.d, this.t), st.body.R + st.elev); if (st.body !== this.body) return null; return { r, v: DV.airVel(st.body, r), pp: r, n: V.norm(r), q: null }; }
      if (st.kind === 'body') return null; if (st.body !== this.body) return null; const S = DV.stationState(st, this.t), P = st.ports && st.ports[this.tport] || { p: [0, 0, 0], n: [0, 1, 0] }; const off = Q.rot(S.q, P.p); return { r: S.r, v: S.v, pp: V.add(S.r, off), pv: V.add(S.v, V.cross(S.w, off)), n: Q.rot(S.q, P.n), up: Q.rot(S.q, [0, 0, 1]), q: S.q, w: S.w, port: P };
    }
    sasDir() {
      const d = this.dirs(); switch (this.sas) { case 'pro': return d.pro; case 'retro': return V.neg(d.pro); case 'norm': return d.norm; case 'anti': return V.neg(d.norm); case 'rad': return d.rad; case 'arad': return V.neg(d.rad); case 'tgt': return d.tgt; case 'atgt': return d.tgt && V.neg(d.tgt); case 'rpro': return d.rvn; case 'rret': return d.rvn && V.neg(d.rvn); case 'node': return d.node; case 'dock': return d.port && V.neg(d.port); case 'up': return d.up; case 'entry': return this.entryDir(); case 'cue': return this.cue; case 'land': return this.landDir(); } return null;
    }

    // belly-first attitude: nose raised `aoa` above the direction of travel, optionally banked to steer sideways
    entryDir() { const up = this.up, v = this.surfVel(), vh = V.norm(v); let u = V.perp(up, vh); if (V.len(u) < .08) u = V.perp(this.dorsal(), vh); u = V.rot(V.norm(u), vh, this.bank || 0); this.entryUp = u; const a = this.aoaCmd == null ? 62 * D2R : this.aoaCmd; return V.add(V.mul(vh, Math.cos(a)), V.mul(u, Math.sin(a))); }

    // hover attitude: stays upright, leans only as far as needed to reach the sideways speed the stick asks for
    landDir() { const up = this.up, vh = V.perp(this.surfVel(), up), f = V.norm(V.perp(this.fwd || V.neg(this.dorsal()), up)), r = V.cross(f, up), I = this.in, k = this.alt - (this.f.gh || 0) < 60 ? 4 : 14; const want = V.add(V.mul(f, I.p * k), V.mul(r, (I.y + I.r) * k)); let a = V.mul(V.sub(want, vh), .5); const g = this.body.mu / V.len2(this.r), m = g * .30, l = V.len(a); if (l > m) a = V.mul(a, m / l); return V.norm(V.add(V.mul(up, g), a)); }

    // ---------- one physics step ----------
    step(dt) {
      const s = this.s, B = this.body, I = this.in, m = this.mass; this.t += dt;
      if (this.gear !== this.gearCmd) this.gear = clamp(this.gear + Math.sign(this.gearCmd - this.gear) * dt / 2.6, 0, 1);
      const R = V.len(this.r), up = V.mul(this.r, 1 / R), alt = R - B.R, F = this.f;
      // air
      let rho = 0, a0 = 335, va = V.sub(this.v, DV.airVel(B, this.r)); F.vs = va;
      if (B.atm && alt < B.atm.top) { rho = B.atm.rho0 * Math.exp(-Math.max(0, alt) / B.atm.H) * smooth(B.atm.top, B.atm.top - 15e3, alt); a0 = B.atm.a0 - 40 * smooth(0, 12e3, alt); if (this.wind && alt < 14e3) { const w = this.windAt(alt); va = V.sub(va, w); } }
      const V0 = V.len(va), qd = .5 * rho * V0 * V0, vb = Q.inv(this.q, va), mach = V0 / a0; F.rho = rho; F.q = qd; F.mach = mach; F.V = V0;
      const n = V0 > .1 ? V.mul(vb, 1 / V0) : [0, 1, 0]; F.aoa = Math.acos(clamp(n[1], -1, 1)); F.wb = n;
      // engines
      if (this.dumpTo != null) { this.fuel = Math.max(this.dumpTo, this.fuel - s.fuel * .02 * dt); if (this.fuel <= this.dumpTo || this.landed || this.docked) { this.dumpTo = null; this.event('dumped'); } }
      const e = engine(s, this.mode, rho, mach); let T = this.landed && this.thr < .02 ? 0 : e.T * this.thr; if (this.fuel <= 0) T = 0; const mdot = T / (e.isp * G0); if (T > 0) { this.fuel = Math.max(0, this.fuel - mdot * dt); if (this.fuel === 0) { this.event('flameout', { fuel: true }); this.thr = 0; } } F.T = T; F.k = e.k; F.Tmax = e.T; F.isp = e.isp;
      const nose = Q.rot(this.q, [0, 1, 0]); let fb = [0, 0, 0], tq = [0, 0, 0];
      // ---- aerodynamic force in body axes ----
      if (qd > .5) {
        const Ca = (n[1] > 0 ? .20 : .85) + .26 * Math.exp(-Math.pow((mach - 1.08) / .28, 2)) + .06 * smooth(1, 2, mach); const c = n[1], gearD = 1 + 1.3 * this.gear;
        fb[1] -= Ca * gearD * qd * s.area * c * (c > 0 ? 1 : .6);
        const S = [s.side, s.plan], k = [n[0], n[2]]; const cl = 1.45, cd = 1.5; const f0 = -qd * S[0] * k[0] * (cl * .7 * Math.abs(c) + cd * .75 * Math.abs(k[0])), f2 = -qd * S[1] * k[1] * (cl * Math.abs(c) + cd * Math.abs(k[1])); fb[0] += f0; fb[2] += f2;
        // fins keep the tail behind; broadside it is balanced on the flaps
        const arm = -.055 * s.len * (c > 0 ? c : c * .6); tq[0] += arm * f2; tq[2] -= arm * f0; tq[0] -= qd * 60 * s.len * .02 * this.w[0] * s.len / Math.max(V0, 30) * 4; tq[2] -= qd * 60 * s.len * .02 * this.w[2] * s.len / Math.max(V0, 30) * 4; tq[1] -= qd * 30 * this.w[1] * 9 / Math.max(V0, 30);
      }
      F.aero = fb.slice(); F.load = qd * Math.hypot(n[0], n[2]);
      fb[1] += T;
      // ---- attitude control ----
      const Ip = m * (s.len * s.len / 13 + s.rad * s.rad / 4), Ir = m * s.rad * s.rad * .55; const au = this.mono > 0 && this.rcsOn ? 1 : 0, gy = s.gyro;
      const tR = s.rcs * s.len * .42 * 2 * au + 26000 * gy, tG = T * .105 * s.len * .42, tF = qd * (s.plan * .15) * s.len * .40; const AP = Math.min(.9, (tR + tG + tF) / Ip * gy ** .3), AR = Math.min(1.6, (s.rcs * s.rad * 2.6 * au + 16000 * gy + T * .02 * s.rad + tF * .25) / Ir);
      const fine = I.fine ? .22 : 1, wm = [.30 * fine * Math.min(1, gy + .15), .75 * fine, .24 * fine * Math.min(1, gy + .15)]; let wd = [0, 0, 0], man = false; const wc = [-I.p, I.r, -I.y];
      if (this.docked || this.landed) wd = [0, 0, 0]; else {
        if (this.sas === 'entry' && (I.p || I.y || I.r)) { this.aoaCmd = clamp((this.aoaCmd == null ? 62 * D2R : this.aoaCmd) - I.p * .16 * dt, 32 * D2R, 88 * D2R); this.bank = clamp((this.bank || 0) + (I.r + I.y) * .3 * dt, -1.2, 1.2); } man = this.sas !== 'entry' && this.sas !== 'land' && Math.abs(I.p) + Math.abs(I.y) + Math.abs(I.r) > .02; let dir = man ? null : this.sasDir(), qt = null;
        if (this.sas === 'off') { wd = man ? [this.w[0] + wc[0], this.w[1] + wc[1], this.w[2] + wc[2]] : this.w.slice(); }
        else if (man) { wd = [wc[0] * wm[0], wc[1] * wm[1], wc[2] * wm[2]]; this.hold = null; if (this.sas !== 'hold') { if (Math.abs(I.p) + Math.abs(I.y) > .02) this.setSas('hold'); else { const dd = this.sasDir(); if (dd) { const db = Q.inv(this.q, dd); const e0 = Math.atan2(db[2], db[1]), e2 = -Math.atan2(db[0], db[1]); wd[0] = clamp(e0 * 1.2, -.2, .2); wd[2] = clamp(e2 * 1.2, -.2, .2); } } } }
        else {
          if (dir) { const db = Q.inv(this.q, dir), c = V.cross([0, 1, 0], db), l = V.len(c), th = Math.atan2(l, db[1]); let e1 = l > 1e-9 ? V.mul(c, th / l) : (db[1] < 0 ? [Math.PI, 0, 0] : [0, 0, 0]); if (this.sas === 'dock') { const Tt = this.targetState(); if (Tt) { const ub = Q.inv(this.q, V.perp(Tt.up, dir)); if (this.rollLock) e1[1] = clamp(Math.atan2(ub[0], ub[2]), -1, 1); } } if (this.sas === 'cue' && this.cueUp) { const cu = V.perp(this.cueUp, dir); if (V.len(cu) > .2) { const ub = Q.inv(this.q, cu); e1[1] = clamp(Math.atan2(ub[0], ub[2]), -.6, .6); } } if (this.sas === 'entry' && this.entryUp) { const ub = Q.inv(this.q, V.perp(this.entryUp, dir)); e1[1] = clamp(Math.atan2(ub[0], ub[2]), -1, 1); } this.ctrlErr = e1; wd = this.rateFor(e1, AP, AR, wm); this.hold = this.q.slice(); }
          else { if (!this.hold) { if (V.len(this.w) < .012 || (this.holdT = (this.holdT || 0) + dt) > 1.6) { this.hold = this.q.slice(); this.holdT = 0; } wd = [0, 0, 0]; } if (this.hold) { let d = Q.mul(Q.conj(this.q), this.hold); if (d[3] < 0) d = [-d[0], -d[1], -d[2], -d[3]]; const l = Math.hypot(d[0], d[1], d[2]), th = 2 * Math.atan2(l, d[3]); const e1 = l > 1e-9 ? [d[0] * th / l, d[1] * th / l, d[2] * th / l] : [0, 0, 0]; wd = this.rateFor(e1, AP, AR, wm); } }
          if (this.sas === 'dock' || this.sas === 'tgt') { const Tt = this.targetState(); if (Tt && Tt.w && this.sas === 'dock') { const wb = Q.inv(this.q, Tt.w); wd = V.add(wd, [wb[0], this.rollLock ? wb[1] : 0, wb[2]]); } }
        }
      }
      if (!this.docked && !this.landed) {
        const al = V.mul([tq[0] / Ip, tq[1] / Ir, tq[2] / Ip], 1), A = [AP, AR, AP], u = [0, 0, 0]; for (let i = 0; i < 3; i++) { const need = (wd[i] - this.w[i]) / Math.max(dt, .05) * (this.sas === 'off' ? 1 : .85) - al[i]; u[i] = this.sas === 'off' && Math.abs(wc[i]) < .02 ? 0 : clamp(need, -A[i], A[i]); if (this.sas === 'off' && Math.abs(wc[i]) > .02) u[i] = wc[i] * A[i] * fine; this.w[i] += (u[i] + al[i]) * dt; }
        // free liquid in the hold keeps moving after the ship stops
        if (this.slosh) { const S = this.slosh, k = 1.1, c = .10, an = [-(fb[0]) / m, 0, -(fb[2]) / m]; for (const i of [0, 2]) { const acc = -k * S.x[i] - c * S.v[i] + an[i] * .5 - u[2 - i] * (i ? 1 : -1) * 1.2; S.v[i] += acc * dt; S.x[i] = clamp(S.x[i] + S.v[i] * dt, -1.6, 1.6); } const g = S.m / m; this.w[0] += S.x[2] * g * .030 * dt * (T / m + 2); this.w[2] -= S.x[0] * g * .030 * dt * (T / m + 2); this.v = V.add(this.v, Q.rot(this.q, [g * (k * S.x[0] + c * S.v[0]) * dt, 0, g * (k * S.x[2] + c * S.v[2]) * dt])); }
        this.stick = [u[0] / AP, u[1] / AR, u[2] / AP]; if (au && qd < 2500) { const use = (Math.abs(u[0]) + Math.abs(u[2])) * Ip / (s.len * .42) * .10 + Math.abs(u[1]) * Ir / s.rad * .06; this.mono = Math.max(0, this.mono - use / (270 * G0) * dt * clamp(1 - (tG + tF) / (tR + tG + tF + 1), 0, 1)); }
        const wl = V.len(this.w); if (wl > 1e-9) this.q = Q.norm(Q.mul(this.q, Q.axis(V.mul(this.w, 1 / wl), wl * dt)));
      }
      // ---- translation thrusters ----
      if (au && (I.x || I.u || I.z) && !this.landed && !this.docked) { const c = I.fine ? .2 : 1, f = [I.x * s.rcs * c, I.u * s.rcs * c, I.z * s.rcs * c]; fb = V.add(fb, f); this.mono = Math.max(0, this.mono - (Math.abs(f[0]) + Math.abs(f[1]) + Math.abs(f[2])) / (270 * G0) * dt); F.trans = [I.x * c, I.u * c, I.z * c]; } else F.trans = null;
      const ap = V.mul(Q.rot(this.q, fb), 1 / m); F.acc = ap; const g = B.mu / (R * R);
      let felt = V.len(ap) / G0;
      if (this.landed) {
        felt = 1 * B.g / G0; const L = this.landed; if (L.set < 1) { L.set = Math.min(1, L.set + dt / 1.2); L.q = Q.slerp(L.q0, L.q1, smooth(0, 1, L.set)); } this.pin();
        if (T > m * g * 1.005 && this.thr > .05 && V.dot(nose, up) > .9) { this.landed = null; this.r = V.mad(this.r, up, .05); this.hold = this.q.slice(); if (this.sas !== 'off') this.sas = 'hold'; if (this.met == null) this.met = this.t; this.event('liftoff', { from: L.port }); this.gearAuto = true; }
      } else if (this.docked) { felt = 0; } else {
        const gv = r => { const l = V.len(r); return V.mul(r, -B.mu / (l * l * l)); };
        const a1 = V.add(gv(this.r), ap); this.r = V.add(this.r, V.add(V.mul(this.v, dt), V.mul(a1, .5 * dt * dt))); const a2 = V.add(gv(this.r), ap); this.v = V.mad(this.v, V.add(a1, a2), .5 * dt);
        this.contact(dt);
      }
      this.gfelt += (felt - this.gfelt) * Math.min(1, dt * 6); if (this.gfelt > this.maxG) this.maxG = this.gfelt; this.dv += T / m * dt;
      if (this.node && this.node.left && T > 0) { this.node.left = V.mad(this.node.left, nose, -T / m * dt); if (!this.node.lit) { this.node.lit = true; } }
      // ---- heating ----
      const qh = rho > 0 ? 1.7415e-4 * Math.sqrt(rho) * V0 * V0 * V0 : 0, env = rho > .02 ? 285 : 240, eq = x => Math.pow(x / (.85 * 5.67e-8) + env ** 4, .25);
      // n is the direction of travel through the air in body axes: the belly (-z) leads when n.z < 0
      const lead = Math.max(0, -n[2]), back = Math.max(0, n[2]); const tbq = eq(qh * (.18 + .82 * lead)), ttq = eq(qh * (.03 + .26 * n[1] * n[1] * (n[1] > 0 ? 1 : .8) + .95 * back + .3 * Math.abs(n[0]))); this.tb += (tbq - this.tb) * Math.min(1, dt / 9); this.tt += (ttq - this.tt) * Math.min(1, dt / 7); F.heat = qh; F.plasma = clamp((qh - 4.5e4) / 5.5e5, 0, 1.25); F.lead = lead;
      const LB = 1980 + s.heatLim, LT = 1440 + s.heatLim * .7; F.hb = this.tb / LB; F.ht = this.tt / LT; let dmg = 0, why = null; if (this.tb > LB) { dmg += (this.tb - LB) * .05; why = 'heat'; } if (this.tt > LT) { dmg += (this.tt - LT) * .06; why = 'heat'; }
      const lim = 15000 * (1 + .18 * s.tough); F.stress = F.load / lim; if (F.load > lim) { dmg += (F.load - lim) / 500; why = 'aero'; } const ql = 78e3 * (1 + .1 * s.tough); F.qlim = qd / ql; if (qd > ql) { dmg += (qd - ql) / 900; why = 'q'; } if (this.gfelt > 11) { dmg += (this.gfelt - 11) * 8; why = 'g'; }
      if (this.gear > .3 && qd > 14e3) { this.gearCmd = 0; this.gear = 0; this.hurt(6, 'gear'); this.event('gearlost'); }
      if (dmg > 0) this.hurt(dmg * dt, why);
    }
    rateFor(e, AP, AR, wm) { const A = [AP, AR, AP]; return e.map((x, i) => { const a = Math.abs(x), k = Math.min(a * 1.5, Math.sqrt(1.1 * A[i] * a), wm[i] / .22 * .22); return Math.sign(x) * Math.min(k, i === 1 ? .6 : .26); }); }
    setSas(m) { this.sas = m; if (m === 'hold') this.hold = null; this.holdT = 0; }
    windAt(alt) { const w = this.wind, k = (.35 + .65 * smooth(0, 9000, alt)) * smooth(14e3, 9e3, alt), g = 1 + .35 * Math.sin(this.t * .37) + .22 * Math.sin(this.t * 1.13 + 2); return V.mul(w, k * g); }
    hurt(d, why) { if (this.dead) return; this.hull -= d; this.lastHurt = { why, t: this.t }; if (this.hull <= 0) { this.hull = 0; this.kill(why); } }
    kill(why) { if (this.dead) return; this.dead = why || 'crash'; this.thr = 0; this.event('dead', { why: this.dead }); }

    contact(dt) {
      const B = this.body, alt = this.alt; if (alt < 9500) {
        const up = this.up, dF = DV.toFixed(B, up, this.t); const raw = DV.Terrain.height(B, dF[0], dF[1], dF[2], 4), gh = B.sea && raw < 0 ? 0 : raw; this.f.gh = gh; const nose = this.nose(); const foot = V.dot(nose, up) * this.s.foot, low = alt - Math.max(foot * (this.gear > .9 ? 1 : .94), this.s.nose * -V.dot(nose, up), this.s.rad); this.f.agl = low - gh;
        if (low <= gh) {
          const vs = V.sub(this.v, DV.airVel(B, this.r)), vz = V.dot(vs, up), hz = V.len(V.perp(vs, up)), tilt = Math.acos(clamp(V.dot(nose, up), -1, 1)), tol = 1 * this.s.tough; const water = B.sea && raw < 0;
          const D = { vz: -vz, hz, tilt, water };
          if (water || this.gear < .95 || -vz > LIM.vs * 2.4 + tol || hz > LIM.hs * 2.6 + tol || tilt > LIM.tilt * 2) { this.r = V.mul(up, B.R + gh + Math.max(2, foot)); this.v = DV.airVel(B, this.r); this.hull = 0; this.touch = D; this.kill(water ? 'water' : this.gear < .95 ? 'gear-up' : tilt > LIM.tilt * 2 ? 'tipped' : 'impact'); return; }
          let d = Math.max(0, -vz - LIM.vs - tol) * 9 + Math.max(0, hz - LIM.hs - tol) * 9 + Math.max(0, tilt - LIM.tilt) * 150; if (d > 0) this.hurt(d, 'hard'); if (this.dead) return;
          let port = null, miss = 1e9; for (const p of Object.values(DV.PORTS)) if (p.body === B) { const k = V.dist(p.d, dF) * B.R; if (k < 3000 && k < miss) { miss = k; port = p.id; } }
          const upr = Q.look(up, this.dorsal()), un = Q.axis([0, 0, 1], -DV.rotAngle(B, this.t)); this.landed = { d: dF, h: gh + this.s.foot, q0: Q.norm(Q.mul(un, this.q)), q1: Q.norm(Q.mul(un, upr)), q: Q.norm(Q.mul(un, this.q)), port, miss, set: 0 }; this.thr = 0; this.warp = 0; this.pin(); this.event('land', Object.assign(D, { port, miss }));
        }
      } else this.f.agl = alt - (this.f.gh || 0);
      this.nearT = this.target && this.target.kind === 'station' && this.target.body === B ? V.dist(this.r, Orbit.at(this.target.orbit, this.t).r) : 1e12;
      for (const st of this.others) if (st.body === B) this.stationContact(st, dt);
    }
    // hard bodies and the docking port
    stationContact(st, dt) {
      const o = Orbit.at(st.orbit, this.t); const d0 = V.dist(o.r, this.r); if (d0 > st.R + 60) return; const S = DV.stationState(st, this.t); const rel = Q.inv(S.q, V.sub(this.r, S.r)), nb = Q.inv(S.q, this.nose()), vr = V.sub(this.v, S.v), wv = V.cross(S.w, V.sub(this.r, S.r)), vb = Q.inv(S.q, V.sub(vr, wv)); const s = this.s;
      // docking
      const tip = V.mad(rel, nb, s.nose); this.dk = null;
      st.ports.forEach((P, i) => { const e = V.sub(tip, P.p), ax = V.dot(e, P.n), lat = V.len(V.perp(e, P.n)), ang = Math.acos(clamp(-V.dot(nb, P.n), -1, 1)); const wT = V.add(V.cross(Q.inv(S.q, V.sub(Q.rot(this.q, this.w), S.w)), V.mul(nb, s.nose)), vb), cl = -V.dot(wT, P.n), ls = V.len(V.perp(wT, P.n)); if (ax < 30 && ax > -2) { const info = { st, i, ax, lat, ang, cl, ls }; if (!this.dk || ax < this.dk.ax) this.dk = info;
        if (ax < .14 && ax > -.7 && lat < 1.2 && this.t > (this.lockout || 0)) {
          const okV = cl > .01 && cl < .42, ok = lat < .34 && ang < 5.5 * D2R && ls < .16; let sp = 1; if (st.spin) { const wr = V.dot(Q.inv(S.q, V.sub(Q.rot(this.q, this.w), S.w)), P.n); sp = Math.abs(wr) < 1.1 * D2R ? 1 : 0; this.dk.wr = wr; }
          if (ok && okV && sp) { const q0 = Q.norm(Q.mul(Q.conj(S.q), this.q)); this.docked = { st: st.id, pi: i, q0, soft: 1, from: this.t }; this.thr = 0; this.w = [0, 0, 0]; this.warp = 0; this.event('dock', { st: st.id, pi: i, cl, lat, ang, ls }); const y = V.neg(P.n), z = V.norm(V.perp(Q.rot(q0, [0, 0, 1]), y)); this.docked.q1 = Q.basis(V.cross(y, z), y, z); this.docked.r0 = rel; return; }
          this.bounce(S, st, P.n, Math.max(0, cl), V.sub(vb, V.mul(P.n, 0)), cl > .42 ? 'dock-fast' : !sp ? 'dock-spin' : 'dock-miss'); this.lockout = this.t + 2.5;
        } } });
      if (this.docked) return;
      // hull spheres against station solids
      const sr = s.rad * .92; for (let k = -2; k <= 2; k++) { const c = V.mad(rel, nb, k * s.len * .215); if (k === 2 && this.dk && this.dk.lat < 1.6) continue; for (const o of st.solid) { const h = solid(o, c, sr); if (h) { const vn = V.dot(vb, h.n); this.r = V.mad(this.r, Q.rot(S.q, h.n), h.d + .02); if (vn < 0) this.bounce(S, st, h.n, -vn, vb, 'collision'); return; } } }
    }
    bounce(S, st, n, sp, vb, why) { const nw = Q.rot(S.q, n); const vn = V.dot(vb, n); if (vn < 0) this.v = V.mad(this.v, nw, -vn * 1.35); const c = V.cross(Q.inv(this.q, nw), [0, 1, 0]); this.w = V.mad(this.w, c, -.05 * Math.min(2, sp + .1)); this.hold = null; if (this.sas !== 'off' && this.sas !== 'dock') this.sas = 'hold'; const d = sp > .5 ? (sp - .4) * 16 : 0; this.event('bump', { why, sp, st: st.id }); if (d > 0) this.hurt(d, 'collision'); this.v = V.mad(this.v, nw, .03); }

    // ---------- time ----------
    canRail() { if (this.dead) return 'destroyed'; if (this.landed || this.docked) return null; if (this.thr > 0 && this.f.T > 0) return 'engines running'; if (this.body.atm && this.alt < this.body.atm.top) return 'inside the atmosphere'; if (!this.body.atm && this.alt < 9000) return 'too low'; return null; }
    get warpX() { return WARPS[this.warp]; }
    advance(dt, stop) {
      if (this.dead) { this.t += dt; return; }
      const X = this.warpX; let T = dt * X;
      if (X > 4) {
        if (this.canRail()) { this.warp = 2; this.event('warpdrop'); T = dt * 4; }
        else { if (stop && T > stop) { T = Math.max(0, stop); this.warp = 0; this.event('warpdrop'); } this.coast(T); return; }
      }
      const h = X > 1 ? 1 / 45 : 1 / 60, n = Math.max(1, Math.min(24, Math.ceil(T / h - 1e-6))); for (let i = 0; i < n && !this.dead; i++) { if (this.docked) { this.t += T / n; this.dockAnim(T / n); } else this.step(T / n); } if (!this.docked && !this.landed) this.soi();
    }
    dockAnim(dt) { const D = this.docked, st = this.others.find(s => s.id === D.st) || DV.STATIONS[D.st]; if (D.soft) { D.k = Math.min(1, (D.k || 0) + dt / 3.2); const k = smooth(0, 1, D.k), P = st.ports[D.pi], q = Q.slerp(D.q0, D.q1, k), S = DV.stationState(st, this.t); const goal = V.sub(P.p, V.mul(Q.rot(D.q1, [0, 1, 0]), this.s.nose)), p = V.lerp(D.r0, goal, k); this.q = Q.norm(Q.mul(S.q, q)); this.r = V.add(S.r, Q.rot(S.q, p)); this.v = V.add(S.v, V.cross(S.w, V.sub(this.r, S.r))); if (D.k >= 1) { D.soft = 0; D.q0 = D.q1; this.event('harddock', { st: st.id }); } } else this.pinDock(st); this.gfelt *= .9; this.gear = 0; this.tb += (270 - this.tb) * .01; this.tt += (270 - this.tt) * .01; }
    coast(T) {
      if (this.landed) { this.t += T; this.pin(); return; } if (this.docked) { this.t += T; this.pinDock(this.others.find(s => s.id === this.docked.st) || DV.STATIONS[this.docked.st]); return; }
      // stay out of the atmosphere, the ground and other spheres of influence between frames
      const o = this.orbit(), B = this.body, floor = B.atm ? B.R + B.atm.top + 500 : B.R + 9000; if (o.rp < floor && o.tPe > 0) { const nu = Orbit.nuAtRadius(o, floor); if (nu != null) { const te = Orbit.timeToNu(o, -nu); if (te > 0 && te < T) { T = te; this.warp = 2; this.event('warpdrop', { why: 'atmosphere' }); } } }
      if (this.others.length && this.warpX > 50) for (const st of this.others) if (st.body === B) { const d = V.dist(DV.stationState(st, this.t).r, this.r); if (d < 6000) { this.warp = 3; break; } }
      const s = Orbit.at(o, T); this.r = s.r; this.v = s.v; this.t += T; this.w = [0, 0, 0]; this.f.T = 0; this.f.q = 0; this.f.rho = 0; this.f.plasma = 0; this.f.acc = [0, 0, 0]; this.gfelt = 0; this.f.vs = this.surfVel(); this.tb += (260 - this.tb) * .05; this.tt += (260 - this.tt) * .05; this.nearT = this.target && this.target.kind === 'station' && this.target.body === B ? V.dist(this.r, Orbit.at(this.target.orbit, this.t).r) : 1e12;
      const d = this.sasDir(); if (d) { this.q = Q.look(d, this.dorsal()); this.hold = this.q.slice(); } this.soi();
    }
    soi() {
      const S = DV.BODIES.sable; if (this.body === DV.BODIES.veyra) { const p = DV.bodyPos(S, this.t); if (V.dist(p, this.r) < S.soi) { this.r = V.sub(this.r, p); this.v = V.sub(this.v, DV.bodyVel(S, this.t)); this.body = S; this.warp = Math.min(this.warp, 5); this.event('soi', { body: 'sable' }); } }
      else if (V.len(this.r) > S.soi * 1.01) { this.r = V.add(this.r, DV.bodyPos(S, this.t)); this.v = V.add(this.v, DV.bodyVel(S, this.t)); this.body = DV.BODIES.veyra; this.warp = Math.min(this.warp, 5); this.event('soi', { body: 'veyra' }); }
    }
    save() { const o = {}; for (const k of ['t', 'r', 'v', 'q', 'w', 'fuel', 'mono', 'cargo', 'mode', 'gear', 'gearCmd', 'hull', 'tb', 'tt', 'landed', 'docked', 'sas', 'met', 'maxG', 'wind', 'slosh', 'dv', 'tport']) o[k] = JSON.parse(JSON.stringify(this[k] === undefined ? null : this[k])); o.body = this.body.id; o.target = this.target ? this.target.id : null; return o; }
    load(o) { for (const k in o) if (k !== 'body' && k !== 'target') this[k] = JSON.parse(JSON.stringify(o[k])); this.body = DV.BODIES[o.body]; this.thr = 0; this.warp = 0; this.dead = null; this.rail = null; this.node = null; this.dumpTo = null; this.hold = this.q.slice(); this.f = {}; this.ev = []; this.gfelt = 0; }
  }
  // sphere (c, r) against a station solid; returns push-out normal and depth
  function solid(o, c, r) {
    if (o[0] === 'c') { const a = o[1], b = o[2], R = o[3], d = V.sub(b, a), t = clamp(V.dot(V.sub(c, a), d) / V.len2(d), 0, 1), e = V.sub(c, V.mad(a, d, t)), l = V.len(e); return l < R + r ? { n: l > 1e-6 ? V.mul(e, 1 / l) : [1, 0, 0], d: R + r - l } : null; }
    if (o[0] === 'b') { const e = V.sub(c, o[1]), h = o[2], q = [clamp(e[0], -h[0], h[0]), clamp(e[1], -h[1], h[1]), clamp(e[2], -h[2], h[2])], u = V.sub(e, q), l = V.len(u); if (l > r) return null; if (l > 1e-6) return { n: V.mul(u, 1 / l), d: r - l }; const p = [0, 1, 2].map(i => h[i] - Math.abs(e[i])), i = p.indexOf(Math.min(...p)), n = [0, 0, 0]; n[i] = Math.sign(e[i]) || 1; return { n, d: p[i] + r }; }
    if (o[0] === 't') { const e = V.sub(c, o[1]), k = Math.hypot(e[0], e[2]) || 1e-6, q = [e[0] / k * o[2], 0, e[2] / k * o[2]], u = V.sub(e, q), l = V.len(u); return l < o[3] + r ? { n: V.mul(u, 1 / (l || 1)), d: o[3] + r - l } : null; }
    if (o[0] === 's') { const n = o[1], a = Math.round(Math.atan2(c[2], c[0]) / (DV.TAU / n)) * DV.TAU / n; return solid(['c', [0, o[4], 0], [Math.cos(a) * o[2], o[4], Math.sin(a) * o[2]], o[3]], c, r); }
    return null;
  }
  Object.assign(DV, { SHIPS, UPGRADES, makeStats, Sim, engineAt: engine, WARPS, LIM, ENG });
})(typeof globalThis !== 'undefined' ? globalThis : window);
