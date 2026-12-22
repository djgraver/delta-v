'use strict';
// Guidance: for every phase of flight, what a good pilot would do right now.
// Each law returns a cue {dir, thr, mode, trans, text}. The HUD shows the cue; the Autopilot flies it.
(function (G) {
  const DV = G.DV, { V, Q, Orbit, clamp, lerp, smooth, Nav } = DV, D2R = Math.PI / 180;
  const Guide = {};

  // ---------- a planned burn ----------
  Guide.burn = function (sim) {
    const n = sim.node; if (!n) return null; const bt = Nav.burnTime(sim, V.len(n.left)), ign = n.t - (n.lit ? 0 : bt / 2) - sim.t, left = V.len(n.left), dir = V.norm(n.left), err = V.angle(sim.nose(), dir);
    const c = { dir, bt, ign, left, err, sas: 'node' }; Nav.steerBurn(sim, n); const acc = (sim.f.Tmax || 1) / sim.mass;
    if (n.least == null || left < n.least) n.least = left; c.done = left < .05 || (n.lit && left > n.least + .15 && n.least < 3);
    if (c.done) { c.thr = 0; c.text = 'Burn complete. Cut engines'; } else if (ign > 0 && !n.lit) { c.thr = 0; c.text = 'Hold the burn marker. Ignition in ' + (ign > 90 ? DV.clock(ign) : Math.ceil(ign) + ' s'); } else { c.thr = err < .12 ? clamp(left / acc / 1.6, .015, 1) : 0; c.text = err < .12 ? (left < acc * 3 ? 'Ease off as it runs down' : 'Burn') : 'Turn to the burn marker'; } return c;
  };

  // ---------- final approach and docking, with thrusters only ----------
  Guide.dock = function (sim) {
    const st = sim.target, T = sim.targetState(); if (!T || !T.port) return null; const nose = sim.nose(), tip = V.mad(sim.r, nose, sim.s.nose), e = V.sub(tip, T.pp), n = T.n, ax = V.dot(e, n), latV = V.perp(e, n), L = V.len(latV);
    const c = { ax, lat: L, sas: 'dock', dir: V.neg(n), thr: 0 }; let goal, corridor = false, slow = false;
    if (ax > -.9 && L < Math.max(1.2, ax * .12)) { corridor = true; if (L > Math.max(.16, ax * .03)) { goal = V.mad(T.pp, n, Math.max(ax - L * .4, Math.min(ax, 4))); slow = true; } else goal = V.mad(T.pp, n, -.4); }
    else goal = V.mad(T.pp, n, ax > 60 && L < ax * .5 ? Math.min(ax * .7, 110) : 95);
    if (!corridor) { // go round the station, never through it
      const a = V.sub(tip, T.r), d = V.sub(goal, tip), D2 = V.len2(d), t = clamp(-V.dot(a, d) / Math.max(D2, 1), 0, 1), p = V.mad(a, d, t), m = V.len(p), safe = st.R + sim.s.len + 14; if (m < safe && V.len(a) > safe * .8 && t > .02 && t < .98) { let o = m > 2 ? V.mul(p, 1 / m) : V.norm(V.perp(T.up, V.norm(d))); goal = V.mad(T.r, o, safe + 35); c.round = true; } else if (V.len(a) < safe && ax < 5) { goal = V.mad(T.r, V.norm(L > 1 ? V.add(V.norm(latV), V.mul(n, .15)) : T.up), safe + 25); c.round = true; } }
    const d = V.sub(goal, tip), D = V.len(d), A = sim.s.rcs / sim.mass; let sp = Math.min(Math.sqrt(2 * A * .35 * D), corridor ? (ax < 6 ? .16 : ax < 25 ? .32 : ax < 80 ? 1.1 : 4) : 14); if (slow) sp = Math.min(sp, .5 * D + .02);
    const near = clamp(1 - (V.len(V.sub(tip, T.r)) - 120) / 200, 0, 1), base = V.add(T.v, V.mul(V.cross(T.w, V.sub(tip, T.r)), st.tumble ? near : corridor ? 1 : 0)); const want = V.mad(base, V.norm(d), sp), vt = V.add(sim.v, V.cross(Q.rot(sim.q, sim.w), V.mul(nose, sim.s.nose)));
    const dv = V.sub(want, corridor ? vt : sim.v), b = Q.inv(sim.q, dv), f = x => clamp(x / A / .5, -1, 1); c.trans = b.map(f); c.dv = b; c.rel = V.len(V.sub(sim.v, T.v)); c.closing = -V.dot(V.sub(vt, base), n); c.wantClose = corridor && !slow ? sp : 0; c.corridor = corridor;
    c.text = c.round ? 'Go around the station, stay clear of the structure' : !corridor ? 'Fly to the docking axis' : slow ? 'Null the sideways drift' : ax < 6 ? 'Hold 0.15 m/s and let it come to you' : 'Down the centreline, keep it slow'; return c;
  };

  // ---------- quadratic guidance to a landing pad ----------
  // a = 12 dr/t^2 - 6 v/t + aT : arrives over the target with no velocity and a chosen final acceleration
  function padState(sim, P) { const B = sim.body, d = DV.toInertial(B, P.d, sim.t), pr = V.mul(d, B.R + P.elev + sim.s.foot), pv = DV.airVel(B, pr); return { d, pr, pv }; }
  Guide.land = function (sim, P) {
    // work along the curve of the ground: distance to run, height above the pad, and a pull-up for the falling-away horizon
    const B = sim.body, S = padState(sim, P), up = sim.up, R = V.len(sim.r), v = V.sub(sim.v, DV.airVel(B, sim.r)), h = R - V.len(S.pr), ang = V.angle(up, S.d), H = ang * R, toP = V.perp(S.d, up), hz = V.len(toP) > 1e-12 ? V.mul(V.norm(toP), H) : [0, 0, 0], vz = V.dot(v, up), sp = V.len(v), g = B.mu / (R * R) - V.len2(V.perp(sim.v, up)) / R, amax = (B.atm ? sim.f.Tmax || sim.s.air.T : sim.s[Nav.landMode(sim)].T) / sim.mass; const c = { h, H, vz, sas: 'cue', up: sim.dorsal() };
    const L = sim.lnd = sim.lnd || { on: false, tgo: 0 };
    if (h < 34 && H < 260 || L.final) { // last metres: straight down
      L.final = true; const vh = V.perp(v, up), wantH = V.mul(H > 1 ? V.mul(hz, 1 / H) : [0, 0, 0], h > 12 && H > 4 ? Math.min(3, H * (B.atm ? .16 : .09)) : 0), ah = V.mul(V.sub(wantH, vh), B.atm ? .9 : .4), agl = sim.f.agl == null ? h : sim.f.agl, want = -(1.1 + Math.max(0, agl - 1) * (B.atm ? .2 : .11)) * clamp(1.35 - V.len(vh) / 7, .1, 1), av = clamp((want - vz) * 1.5, -g * .7, amax * .8), lm = Math.min(2.2, (g + av) * (B.atm ? .5 : .26)); let a = V.add(V.mul(up, g + av), V.len(ah) > lm ? V.mul(V.norm(ah), lm) : ah); c.dir = V.norm(a); if (agl < 5) c.dir = V.norm(V.lerp(c.dir, up, .6)); c.thr = clamp(V.len(a) / amax, 0, 1); c.vz = vz; c.want = want; c.text = 'Hold ' + (-want).toFixed(1) + ' m/s down, keep her upright'; c.final = true; return c;
    }
    const tgt = V.mad(hz, up, 22 - h), aT = V.mul(up, B.atm ? 1.6 : .7), gv = V.mul(up, -g), req = t => V.add(V.sub(V.add(V.mul(tgt, 12 / (t * t)), aT), gv), V.mul(v, -6 / t));
    const near = ang < .7, D = V.len(tgt), t0 = D / Math.max(sp, 3); let bt = 0, ba = 1e9; for (let k = 0; k < 30; k++) { const t = t0 * (B.atm ? .8 + k * .09 : 2.35), a = V.len(req(t)); if (a < ba) { ba = a; bt = t; } } c.need = B.atm ? ba / amax : .6 * sp * sp / Math.max(H, 1) / amax;
    if (!L.on) { const lim = B.atm ? .5 : .78; if (near && (c.need > lim || (sim.f.agl == null ? h : sim.f.agl) < 150 || L.force)) { L.on = true; L.tgo = bt; L.t = sim.t; } else { const r = V.norm(V.neg(v)); c.dir = r; c.thr = 0; c.text = 'Coast. Braking burn when the lamp lights'; c.wait = true; return c; } }
    L.tgo -= Math.max(0, sim.t - L.t); L.t = sim.t; if (L.tgo < 4) L.tgo = 4; let a = req(L.tgo); if (V.len(a) > amax * .97 || (L.tgo < bt * .7)) { L.tgo += (bt * 1.03 - L.tgo) * .06; a = req(L.tgo); }
    if (B.atm) { const az = Math.max(1.5, V.dot(a, up)), ah = V.perp(a, up), m = az * .42, l = V.len(ah); a = V.add(V.mul(up, az), l > m ? V.mul(ah, m / l) : ah); }
    c.dir = V.norm(a); c.thr = clamp(V.len(a) / amax, .02, 1); c.tgo = L.tgo; c.text = 'Follow the marker and match the throttle bug'; return c;
  };

  // ---------- atmospheric entry: belly first, steer with angle of attack and bank, then flip and land ----------
  Guide.entry = function (sim, P) {
    const B = sim.body, up = sim.up, vs = sim.surfVel(), vz = V.dot(vs, up), agl = sim.f.agl == null ? sim.alt : sim.f.agl, S = padState(sim, P), c = { sas: 'entry' }, E = sim.ent = sim.ent || { t: -1 };
    const dF = DV.toFixed(B, up, sim.t); c.range = V.dist(P.d, dF) * B.R;
    if (E.flip) { const L = Guide.land(sim, P); L.flip = true; L.mode = 'air'; L.gear = 1; const tilt = V.dot(sim.nose(), up); if (tilt < .55) { L.dir = V.norm(V.add(up, V.mul(V.perp(vs, up), -.004))); L.thr = 0; L.text = 'Flip upright, legs down'; } else if (tilt < .86 && !L.final) L.thr = Math.max(.25, L.thr * .6); return L; }
    const amax = DV.engineAt(sim.s, 'air', B.atm.rho0, .2).T / sim.mass, stop = vz * vz / (2 * Math.max(amax * .55 - 9.81, (amax - 9.81) * .42, .4)); if (sim.alt < 9000 && agl < stop + 1250 && vz < 0) { E.flip = true; sim.lnd = null; return Guide.entry(sim, P); }
    // predictor-corrector: fly the rest of the entry forward, pick the angle of attack that ends at the pad, bank out the sideways miss
    if (sim.t - E.t > (sim.alt > 60e3 ? 2 : .7) || sim.t < E.t) {
      E.t = sim.t; const cur = sim.aoaCmd == null ? 62 * D2R : sim.aoaCmd, bk = sim.bank || 0, hEnd = P.elev + 1700, err = im => { const e = V.sub(P.d, im.d), dir = V.norm(V.perp(V.sub(im.d, dF), dF)); return [V.dot(e, dir) * B.R, V.dot(e, V.cross(dF, dir)) * B.R]; };
      const im = E.im = Nav.impact(sim, { aoa: cur, bank: bk, hEnd }); E.along = E.side = null; if (im) {
        [E.along, E.side] = err(im); E.go = V.dist(im.d, dF) * B.R; let best = Math.abs(E.along), ba = cur; const mid = Math.max(.02, Math.min(.14, best / Math.max(E.go, 4e3) * .5)); for (const d of [-mid * 2.4, -mid, mid, mid * 2.4]) { const a = clamp(cur + d, 44 * D2R, 84 * D2R), i2 = Nav.impact(sim, { aoa: a, bank: bk, hEnd }); if (!i2) continue; const k = Math.abs(err(i2)[0]); if (k < best) { best = k; ba = a; } } E.aoa = ba;
        const i0 = Math.abs(bk) > .02 ? Nav.impact(sim, { aoa: cur, bank: 0, hEnd }) : im; E.side0 = i0 ? err(i0)[1] : E.side; E.bank = Math.abs(E.go) < 400 ? 0 : clamp(-E.side0 / clamp(E.go * .16, 700, 330e3), -.8, .8);
      }
    }
    c.im = E.im; c.along = E.along; c.side = E.side; c.aoa = E.aoa == null ? 62 * D2R : E.aoa; c.bank = E.bank || 0;
    c.text = sim.f.plasma > .05 ? 'Belly to the fire. Trim range with pitch, steer with bank' : sim.alt > 90e3 ? 'Belly first, nose high, before the air bites' : 'Glide to the pad, then flip and burn'; return c;
  };

  // ---------- which law applies ----------
  // keep the throttle under the cargo's load limit when there is one
  Guide.director = (sim, goal) => { const c = Nav.director(sim, goal); if (sim.glim && c.thr > 0 && sim.f.Tmax) c.thr = Math.min(c.thr, sim.glim * .8 * 9.80665 * sim.mass / sim.f.Tmax); return c; };

  // ---------- autopilot: flies the cues. Used by the instructor demonstrations and the headless tests ----------
  class Autopilot {
    constructor(sim, job, o) { this.sim = sim; this.job = job; this.o = o || {}; this.done = false; this.text = ''; sim.lnd = sim.ent = null; if (job === 'burn') sim.node && (sim.node.least = null); }
    steer(dir, up) { const s = this.sim; s.cue = dir; s.cueUp = up || null; if (s.sas !== 'cue') s.setSas('cue'); }
    // call once per frame before sim.advance; returns the longest safe time jump (s) or Infinity
    tick() {
      const s = this.sim, I = s.in; I.p = I.y = I.r = I.x = I.u = I.z = 0; I.fine = false; let c = null;
      if (this.job === 'ascent') { c = Guide.director(s, this.o); if (c.done) return this.end('In orbit'); if (c.mode !== s.mode) s.mode = c.mode; s.thr = c.thr; if (c.dir) this.steer(c.dir); if (s.f.agl > 250) s.gearCmd = 0; }
      else if (this.job === 'burn') { if (!s.node) return this.end('No burn'); if (s.body.atm || s.mode === 'air') s.mode = this.o.mode || 'vac'; c = Guide.burn(s); if (c.done) { s.thr = 0; s.node = null; s.setSas('hold'); return this.end('Burn complete'); } if (s.sas !== 'node') s.setSas('node'); s.thr = c.thr; if (this.o.warp !== false) { const left = c.ign - 28; s.warp = c.thr || left < 3 ? 0 : left > 4000 ? 7 : left > 300 ? 6 : left > 40 ? 4 : 1; if (s.canRail() && s.warp > 2) s.warp = 2; this.text = c.text; return left > 3 ? left : Infinity; } }
      else if (this.job === 'dock') { if (s.docked) return this.end('Docked'); c = Guide.dock(s); if (!c) return this.end('No target'); if (s.sas !== 'dock') s.setSas('dock'); s.rollLock = true; s.warp = 0; s.thr = 0; s.gearCmd = 0; const e = s.ctrlErr ? V.len(s.ctrlErr) : 1; if (e < .3 || c.ax > 60 || c.round) { I.x = c.trans[0]; I.u = c.trans[1]; I.z = c.trans[2]; } }
      else if (this.job === 'land') { if (s.landed) return this.end('Landed'); s.mode = this.o.mode || Nav.landMode(s); c = Guide.land(s, this.o.port); this.steer(c.dir, c.up); s.thr = c.thr > .001 && V.dot(s.nose(), c.dir) > .9 ? c.thr : 0; if (c.h < 4000) s.gearCmd = 1; }
      else if (this.job === 'entry') { if (s.landed) return this.end('Landed'); if (s.fuel > s.landFuel && s.dumpTo == null && s.alt < 125e3) s.dump(); c = Guide.entry(s, this.o.port); if (c.flip) { s.mode = 'air'; s.gearCmd = 1; this.steer(c.dir, c.up); s.thr = c.thr; } else { if (s.sas !== 'entry') { s.setSas('entry'); } s.thr = 0; const k = .06; s.aoaCmd = (s.aoaCmd == null ? 62 * D2R : s.aoaCmd) * (1 - k) + c.aoa * k; s.bank = (s.bank || 0) * (1 - k) + c.bank * k; } }
      this.cue = c; this.text = c && c.text || ''; if (s.dead) return this.end('Lost'); return Infinity;
    }
    end(t) { const s = this.sim, I = s.in; this.done = true; this.text = t; I.p = I.y = I.r = I.x = I.u = I.z = 0; if (!s.dead) { s.thr = 0; if (s.sas === 'cue') s.setSas('hold'); } return Infinity; }
  }
  DV.Guide = Guide; DV.Autopilot = Autopilot;
})(typeof globalThis !== 'undefined' ? globalThis : window);
