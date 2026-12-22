'use strict';
// The stage: turns the state of the simulation into a picture. Owns the pipeline, models, light, effects and cameras.
(function () {
  const DV = window.DV, { V, Q, Orbit, clamp, lerp, smooth, TAU } = DV, D2R = Math.PI / 180;
  const v3 = (u, a) => u.value.set(a[0], a[1], a[2]);
  const QUALITY = {
    low: { scale: 1, msaa: 0, clouds: 14, cloudScale: .4, bake: 512, vol: 32, K: 1.9, shadow: 1024, maxPR: 1 },
    medium: { scale: 1, msaa: 2, clouds: 24, cloudScale: .5, bake: 1024, vol: 48, K: 2.3, shadow: 2048, maxPR: 1.25 },
    high: { scale: 1, msaa: 4, clouds: 34, cloudScale: .5, bake: 1024, vol: 64, K: 2.6, shadow: 2048, maxPR: 1.5 },
    ultra: { scale: 1, msaa: 4, clouds: 54, cloudScale: .6, bake: 2048, vol: 64, K: 3.0, shadow: 4096, maxPR: 2 }
  };

  class Stage {
    constructor(canvas, quality) {
      this.canvas = canvas; this.qn = QUALITY[quality] ? quality : 'high'; const q = this.q = Object.assign({}, QUALITY[this.qn]); const P = this.P = new DV.Pipeline(canvas, { debug: !!window.DV_DEBUG, quality: q }); this.dyn = 1;
      this.pool = new DV.TilePool(clamp((navigator.hardwareConcurrency || 4) - 1, 1, 5)); this.planets = { veyra: new DV.Planet(DV.BODIES.veyra, this.pool, P.scene), sable: new DV.Planet(DV.BODIES.sable, this.pool, P.scene) }; for (const k in this.planets) this.planets[k].K = q.K;
      const L = this.light = new THREE.DirectionalLight(0xffffff, 6); L.castShadow = true; L.shadow.mapSize.set(q.shadow, q.shadow); L.shadow.bias = -.0004; L.shadow.normalBias = .03; P.scene.add(L, L.target);
      DV.FX.init(P); const F = DV.FX, vol = P.C.tVol.value; this.pl = [0, 1, 2].map(() => new F.Plume(P.fx, vol)); this.puffs = new F.Puffs(P.fx, 900); this.plasma = new F.Plasma(P.fx, vol); this.jets = new F.Jets(P.fx, 96); this.cone = new F.Cone(P.fx);
      this.models = {}; this.live = new Set(); this.ship = null; this.heat = 0; this.exp = 1.2; this.time = 0; this.shake = 0; this.kpow = 0;
      this.cam = { mode: 'chase', az: 0, el: 9 * D2R, zoom: 1, f: null, fly: null, map: { az: .6, el: .5, dist: 2.2e7 }, fov: 42, q: Q.id(), pos: [0, 0, 0] };
    }
    setQuality(n) { const q = QUALITY[n]; if (!q || n === this.qn) return; this.qn = n; Object.assign(this.P.q, { msaa: q.msaa, clouds: q.clouds, cloudScale: q.cloudScale }); this.q = Object.assign({}, q); for (const k in this.planets) this.planets[k].K = q.K; this.P.W = 0; this.resize(); }
    resize() { const w = window.innerWidth, h = window.innerHeight; this.w = w; this.h = h; const pr = this.pixelRatio || Math.min(window.devicePixelRatio || 1, this.q.maxPR); this.P.resize(w, h, pr * this.dyn); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; }
    // resolution follows the frame rate
    tune(ms) { if (this.fixed) return; const T = this.tn = this.tn || { n: 0, s: 0, hold: 0 }; if (ms > 250) return; T.n++; T.s += ms; if (T.n < 45) return; const a = T.s / T.n; T.n = T.s = 0; if (T.hold-- > 0) return; let d = this.dyn; if (a > 25) d *= .86; else if (a > 20) d *= .94; else if (a < 13.5) d *= 1.07; d = clamp(d, .42, 1); if (Math.abs(d - this.dyn) > .02) { if (d > this.dyn) T.hold = 6; this.dyn = d; this.resize(); } }
    model(kind, id) { const k = kind + ':' + id; if (!this.models[k]) { this.models[k] = kind === 'ship' ? DV.buildShip(id) : kind === 'port' ? DV.buildPort(DV.PORTS[id]) : DV.buildStation(id); } return this.models[k]; }
    show(key, u, pos, q) { if (!this.live.has(key)) this.P.scene.add(u.root); this.keep.add(key); u.root.position.set(pos[0], pos[1], pos[2]); u.root.quaternion.set(q[0], q[1], q[2], q[3]); }
    clearFx() { this.puffs.P.length = 0; this.cam.fly = null; this.cam.f = null; this.heat = 0; this.stillExp = true; }

    // ---------- cameras ----------
    basis(f, up) { const z = V.neg(f); let x = V.cross(f, up); if (V.len(x) < 1e-5) x = V.cross(f, [1, .1, 0]); x = V.norm(x); return Q.basis(x, V.cross(z, x), z); }
    camera(sim, dt) {
      const C = this.cam, up = sim.up, n = sim.nose(), d = sim.dorsal(), len = sim.s.len; let pos, q, fov = C.fov;
      const k = Math.max(0, V.dot(n, up)); let f = V.perp(V.sub(n, V.mul(d, k)), up); if (V.len(f) > .12) { f = V.norm(f); if (!C.f || V.dot(C.f, f) < -.98) C.f = f; else C.f = V.norm(V.perp(V.lerp(C.f, f, 1 - Math.exp(-dt * 2.2)), up)); } else if (!C.f) C.f = V.norm(V.perp([.3, .2, 1], up)); else C.f = V.norm(V.perp(C.f, up)); f = C.f;
      const mode = C.mode; this.hideShip = false;
      if (mode === 'map') { const m = C.map, foc = this.mapFocus(sim), e = m.el, dir = [Math.cos(e) * Math.cos(m.az), Math.cos(e) * Math.sin(m.az), Math.sin(e)]; pos = V.mad(foc, dir, m.dist); q = this.basis(V.norm(V.add(V.neg(dir), [0, 0, -.075])), [0, 0, 1]); fov = 45; }
      else if (mode === 'free') { const F = C.free(sim, this.time); pos = F.pos; q = this.basis(V.norm(F.look), F.up || up); fov = F.fov || 42; }
      else if (mode === 'nose') { pos = V.add(sim.r, V.add(V.mul(n, sim.s.nose + .55), V.mul(d, 0))); q = this.basis(n, d); fov = 48 / C.zoom; this.hideShip = true; }
      else if (mode === 'dock' && sim.targetState() && sim.targetState().port) {
        const T = sim.targetState(), tip = V.mad(sim.r, n, sim.s.nose), gap = V.dist(tip, T.pp), a = T.n, mid = V.lerp(sim.r, T.pp, .55), u0 = V.norm(V.perp(T.up, a)), v0 = V.cross(a, u0), sd = DV.sunDir(sim.t);
        // look from the lit side: the sun's by day, the floodlights' by night
        const want = this.moon > .5 || V.len(V.perp(sd, a)) < .2 ? .6 : Math.atan2(V.dot(sd, v0), V.dot(sd, u0)) + .5, fresh = C.dockAt == null || Math.abs(this.time - C.dockAt) > .5; C.dockAt = this.time; const da = Math.atan2(Math.sin(want - C.dockA), Math.cos(want - C.dockA)); C.dockA = fresh ? want : C.dockA + da * Math.min(1, dt * .8); const s = V.rot(u0, a, C.dockA + C.az); const D = (len * 1.7 + gap * 1.5 + 10) / C.zoom; const v = V.norm(V.add(V.mul(s, 1), V.mul(a, .28 + (C.el - 9 * D2R)))); pos = V.mad(mid, v, D); q = this.basis(V.norm(V.sub(V.mad(mid, T.up, -D * .09), pos)), T.up); fov = 40;
      }
      else if (mode === 'fly') {
        let F = C.fly; const B = sim.body, low = sim.alt < 60e3 && B.atm || sim.alt < 12e3 && !B.atm, now = sim.t;
        if (F) { F.age += dt; const p = F.fix ? V.mul(DV.toInertial(B, F.fix, now), F.h) : V.add(sim.r, V.add(V.mul(F.a, F.s - F.age * F.sp), F.o)); if (V.dist(p, sim.r) > (F.fix ? F.max : 700) || F.low !== low || F.body !== B) F = null; else pos = p; }
        if (!F) { const vs = sim.surfVel(), sp = V.len(vs), r = V.norm(V.cross(f, up)); F = C.fly = { age: 0, low, body: B, max: 9000 }; if (low) { const ahead = sp < 60 ? 0 : clamp(sp * 5, 300, 7000), a = sp > 5 ? V.norm(vs) : up; let p = V.add(V.add(sim.r, V.mul(a, ahead)), V.add(V.mul(r, sp < 60 ? 190 : 60 + ahead * .06), V.mul(f, sp < 60 ? -120 : 0))); const pf = DV.toFixed(B, V.norm(p), now), g = DV.groundHeight(B, pf, 10) + 7; let h = sp < 60 ? B.R + g : Math.max(V.len(p), B.R + g); F.fix = pf; F.h = h; F.max = Math.max(5200, ahead * 2.2); pos = V.mul(V.norm(p), h); } else { F.a = V.len(sim.v) > 1 ? V.norm(sim.v) : f; F.s = 110; F.sp = 7; F.o = V.add(V.mul(r, 46), V.mul(up, 14)); pos = V.add(sim.r, V.add(V.mul(F.a, F.s), F.o)); } }
        const to = V.sub(sim.r, pos), D = V.len(to); q = this.basis(V.norm(to), up); fov = clamp(2 * Math.atan(len * 1.5 / D) / D2R, 1.2, 55) / Math.sqrt(C.zoom);
      } else {
        // chase: behind the ship, level with the horizon near the ground, tipping towards the planet in orbit
        const space = smooth(60e3, 200e3, sim.alt), el = C.el + space * 7 * D2R, dist = len * lerp(2.7, 2.35, space) / C.zoom; let b = V.rot(V.neg(f), up, C.az); const right = V.norm(V.cross(b, up)); void right; const dir = V.add(V.mul(b, Math.cos(el)), V.mul(up, Math.sin(el))); pos = V.mad(sim.r, dir, dist);
        if (sim.f && sim.f.gh != null && sim.alt < 3000) { const g = sim.body.R + Math.max(sim.f.gh, sim.landed ? V.len(sim.r) - sim.body.R - sim.s.foot : -1e9) + 2.2, h = V.len(pos); if (h < g) pos = V.mul(pos, g / h); }
        let look = V.mad(V.sub(sim.r, pos), up, dist * .055); if (C.pan) look = V.mad(look, V.norm(V.cross(V.norm(look), up)), dist * C.pan); q = this.basis(V.norm(look), up);
      }
      if (mode !== 'map') { const a = this.shake; if (a > .0005) { const t = this.time; const e = [Math.sin(t * 71) + Math.sin(t * 113.7), Math.sin(t * 83.1) + Math.sin(t * 127.3), Math.sin(t * 59.3)].map(x => x * a * .0026 * (fov / 42)); q = Q.mul(q, Q.norm([e[0], e[1], e[2] * .6, 1])); } }
      C.q = Q.norm(q); C.pos = pos; C.fovNow = fov; return C;
    }
    mapFocus(sim) { const m = this.cam.map; if (m.focus === 'ship') return sim.r; if (m.focus === 'sable' && sim.body.id === 'veyra') return DV.bodyPos(DV.BODIES.sable, sim.t); if (m.focus === 'veyra' && sim.body.id === 'sable') return V.neg(DV.bodyPos(sim.body, sim.t)); return [0, 0, 0]; }

    // ---------- one frame ----------
    // swing the chase camera to a better angle for the phase of flight, unless you have just moved it yourself
    frameFor(k) { const A = { ascent: [.5, 3], orbit: [.35, 12], entry: [1.22, 2], land: [.5, 9], dock: [.42, 13] }[k]; if (A) this.cam.want = { az: A[0], el: A[1] * D2R, zoom: 1, t: 0 }; }
    draw(sim, dt) {
      const cw = this.cam.want; if (cw) { cw.t += dt; const C = this.cam, k = 1 - Math.exp(-dt * 1.1); C.az += Math.atan2(Math.sin(cw.az - C.az), Math.cos(cw.az - C.az)) * k; C.el += (cw.el - C.el) * k; if (cw.t > 6) C.want = null; }
      this.time += dt; const P = this.P, G = DV.gfxU, E = DV.envU, B = sim.body, t = sim.t, sun = DV.sunDir(t), S = sim.s, map = this.cam.mode === 'map'; G.uAmbN.value = map ? .05 : .004; G.uTime.value = this.time % 3600; v3(G.uSun, sun);
      const thr = sim.f.T > 0 && sim.f.Tmax ? sim.thr * (sim.f.k || 1) : 0; const q0 = sim.f.q || 0; let sh = thr * (sim.mode === 'pulse' ? 1.0 : sim.mode === 'air' ? .5 : .12) * lerp(.35, 1, clamp((sim.f.rho || 0) / .5, 0, 1)) + clamp(q0 / 32e3, 0, 1.4) * .55 + (sim.f.plasma || 0) * .8; if (sim.docked || sim.landed && !thr) sh = 0; this.shake += (sh - this.shake) * Math.min(1, dt * 6);
      const C = this.camera(sim, dt), cam = C.pos, up = V.norm(cam);
      // both worlds, relative to the camera
      const off = B.id === 'sable' ? DV.bodyPos(B, t) : [0, 0, 0], camV = V.add(cam, off), camS = B.id === 'sable' ? cam : V.sub(cam, DV.bodyPos(DV.BODIES.sable, t)), aV = DV.rotAngle(DV.BODIES.veyra, t), c = Math.cos(aV), s = Math.sin(aV); G.uToFixed.value.set(c, s, 0, -s, c, 0, 0, 0, 1);
      const hv = V.len(camV) - DV.BODIES.veyra.R, upV = V.norm(camV), cf = V.rotZ(camV, -aV); P.setView({ pos: cam, q: C.q, fov: C.fovNow, atmH: Math.max(1, hv), atmUp: upV, hasAtm: true, volO: cf.map(x => ((x / 1000) % 261 + 261) % 261) });
      this.planets.veyra.update(camV, aV, P.frustum, P.texel); this.planets.sable.update(camS, DV.rotAngle(DV.BODIES.sable, t), P.frustum, P.texel);
      this.keep = new Set();
      // sunlight at the ship
      const su = sim.up, mu = V.dot(su, sun), h = sim.alt / 1000; let T; if (B.atm) T = DV.Atmo.Tsun(Math.max(0, h), mu); else { const a = V.dot(sim.r, sun), k = V.len(V.sub(sim.r, V.mul(sun, a))); T = a < 0 && k < B.R ? [0, 0, 0] : [1, 1, 1]; } const lit = Math.max(T[0], T[1], T[2]), moon = clamp(1 - lit * 14, 0, 1); let ld = sun, lc = T, li = 6; if (moon > 0) { let m = B.id === 'sable' ? su : V.norm(DV.bodyPos(DV.BODIES.sable, t)); const e = V.dot(m, su); if (e < .35) m = V.norm(V.add(V.norm(V.perp(m, su)), V.mul(su, .5))); ld = m; lc = [.62, .78, 1]; li = .95 * moon; } this.moon = moon;
      const day = Math.max(0, mu) * 6 / Math.PI, far = Math.pow(B.R / (B.R + h * 1000), 2); v3(E.uEnvUp, su); E.uEnvDip.value = -Math.sqrt(Math.max(0, 1 - Math.pow(B.R / (B.R + Math.max(0, h) * 1000), 2)));
      if (B.atm) { const I = DV.Atmo.skyIrr(Math.min(Math.max(h, 0), 59), mu).map(v => v * 6 / Math.PI), k = Math.exp(-Math.max(0, h) / 14); v3(E.uEnvSky, I.map(v => v * k + .003)); v3(E.uEnvGnd, [(.10 * day + I[0] * .2) * far + .002, (.14 * day + I[1] * .3) * far + .003, (.20 * day + I[2] * .4) * far + .005]); v3(E.uEnvHor, [.16 * day * far + .004, .24 * day * far + .006, .36 * day * far + .01]); }
      else { v3(E.uEnvSky, [.003, .003, .004].map(x => x + moon * .022)); const g = day * .11 * far; v3(E.uEnvGnd, [g + .002, g + .002, g + .003]); v3(E.uEnvHor, [g * .8 + .002, g * .8 + .002, g * .8 + .003]); }
      if (B.atm && moon > 0) { const a = x => x.map(v => v * moon); for (const [u, c] of [[E.uEnvSky, a([.022, .030, .046])], [E.uEnvHor, a([.030, .041, .062])], [E.uEnvGnd, a([.012, .015, .022])]]) { u.value.x += c[0]; u.value.y += c[1]; u.value.z += c[2]; } }
      const rp = V.sub(sim.r, cam), at = b => V.add(rp, Q.rot(sim.q, b)); let sr = 22, sc = rp;
      if (!map) {
        // ship
        if (!sim.gone) { const u = this.model('ship', S.id); this.ship = u; this.show('ship:' + S.id, u, rp, sim.q); u.setGear(sim.gear); u.root.visible = !this.hideShip; const bl = (this.time * .9) % 1; if (u.nav) { u.nav.s.visible = bl < .07 || (bl > .16 && bl < .20); } const want = thr * (sim.mode === 'air' ? 0 : 1); const hd = clamp(sim.t - (this.ht == null ? sim.t : this.ht), dt, 60); this.ht = sim.t; this.kpow += (want - this.kpow) * Math.min(1, hd * (want > this.kpow ? 1.4 : .35)); this.npow = (this.npow || 0) + ((sim.mode === 'air' ? thr : 0) - (this.npow || 0)) * Math.min(1, hd * .8); u.bellM.emissiveIntensity = this.kpow * 1.6; u.nacM.emissiveIntensity = this.npow * 1.1; if (u.skin) { const hot = Math.pow(clamp((sim.tb - 900) / 1000, 0, 1.2), 2); u.skin.emissiveIntensity = hot * .5; u.skin.emissive.setRGB(1, .28, .07); } }
        // stations
        for (const st of sim.others) if (st.body === B) { const X = DV.stationState(st, t), p = V.sub(X.r, cam), d = V.len(p); if (d > 9e4) continue; const u = this.stModel(st); this.show('st:' + st.id, u, p, X.q); if (u.pose) u.pose(t); if (V.dist(X.r, sim.r) < 260) { sr = Math.max(sr, 78); sc = V.lerp(rp, p, .5); } }
        // spaceports
        for (const p of Object.values(DV.PORTS)) if (p.body === B) { const r = V.sub(V.mul(DV.toInertial(B, p.d, t), B.R + p.elev), cam), d = V.len(r); if (d > 45e3) continue; const u = this.model('port', p.id), a = DV.rotAngle(B, t); this.show('port:' + p.id, u, r, Q.mul(Q.axis([0, 0, 1], a), Q.basis(p.east, p.north, p.d))); if (V.dist(r, rp) < 500) { sr = 95; sc = V.lerp(rp, r, .5); } }
      }
      for (const k of this.live) if (!this.keep.has(k)) { const [a, b] = k.split(':'), u = a === 'st' ? this.models['stm:' + b] : this.models[k]; u && P.scene.remove(u.root); } this.live = this.keep;
      const L = this.light; L.position.set(sc[0] + ld[0] * 400, sc[1] + ld[1] * 400, sc[2] + ld[2] * 400); L.target.position.set(sc[0], sc[1], sc[2]); if (this.sr !== sr) { this.sr = sr; const k = L.shadow.camera; k.left = -sr; k.right = sr; k.top = sr; k.bottom = -sr; k.near = 400 - sr * 2.4; k.far = 400 + sr * 2.4; k.updateProjectionMatrix(); L.shadow.normalBias = .03 * sr / 40; } L.color.setRGB(lc[0], lc[1], lc[2]); L.intensity = li; L.castShadow = (lit > .01 || moon > .5) && !map;
      this.effects(sim, dt, rp, at, thr, T, mu, map);
      // sun glare
      const sp = P.project(V.mul(sun, 1e7)); let vis = sp.w > 0 && !map ? 1 : 0; if (vis) { for (const [cp, b] of [[camV, DV.BODIES.veyra], [camS, DV.BODIES.sable]]) { const a = V.dot(cp, sun), k = V.len(V.sub(cp, V.mul(sun, a))); if (a < 0) vis *= smooth(b.R - 4e3, b.R + 14e3, k); } const tc = DV.Atmo.Tsun(Math.max(0, hv / 1000), V.dot(upV, sun)); vis *= Math.max(tc[0], tc[1] * .8) * smooth(1.5, .9, Math.abs(sp.x / this.w * 2 - 1)) * smooth(1.6, .9, Math.abs(sp.y / this.h * 2 - 1)); } this.fl = (this.fl || 0) + (vis - (this.fl || 0)) * Math.min(1, dt * 9); P.post.uFlare.value = this.fl; P.post.uSunS.value.set(sp.x / this.w, 1 - sp.y / this.h);
      // exposure adapts like an eye
      const mc = V.dot(up, sun), hc = (V.len(cam) - B.R) / 1000, dayL = smooth(-.14, .22, mc); let ex; if (B.atm) ex = lerp(lerp(3.4, 1.9, smooth(60, 400, hc)), lerp(2.1, 1.12, smooth(6, 70, hc)), dayL); else ex = lerp(2.4, 1.25, lit > .1 ? 1 : dayL); if (sim.f.plasma > .1) ex *= .8; if (map) ex = 1.25; if (this.stillExp) { this.exp = ex; this.stillExp = false; } this.exp += (ex - this.exp) * Math.min(1, dt * 1.6); P.post.uExp.value = this.exp;
      P.C.uStar.value = lerp(1, .0, B.atm ? dayL * (1 - smooth(18, 75, hc)) : 0) * lerp(1, .62, lit * smooth(60, 120, hc)); this.heat += ((clamp((sim.f.plasma || 0) * .8, 0, .7)) - this.heat) * Math.min(1, dt * 3); P.post.uHeat.value = map ? 0 : this.heat; P.post.uGrain.value = this.grain == null ? .018 : this.grain; P.post.uRed.value = map ? 0 : clamp((sim.gfelt - 6) / 4, 0, .8) + (sim.dead ? .35 : 0);
      P.render();
    }
    stModel(st) { const k = 'stm:' + st.id; if (!this.models[k]) this.models[k] = DV.buildStation(st.model); return this.models[k]; }

    effects(sim, dt, rp, at, thr, T, mu, map) {
      const G = DV.gfxU, E = DV.envU, u = this.ship, B = sim.body, cam = this.cam.pos, X = Math.max(1, Math.min(4, sim.warpX || 1)), pd = Math.min(.1, dt * X); const F = DV.FX; let gl = [0, 0, 0]; G.uGlow.value.set(0, 0, 0); E.uKeyCol.value.set(0, 0, 0); this.jets.begin(); const show = !map && !sim.gone && u;
      const L = show && thr > .004 ? (sim.mode === 'air' ? u.nac.map(n => [[n.x, n.y, n.z], n.r]) : u.bells.map(b => [[b.x, b.y, b.z], b.r])) : []; const pr = clamp((sim.f.rho || 0) / 1.225, 0, 1); for (let i = 0; i < 3; i++) { if (L[i]) this.pl[i].set(at(L[i][0]), sim.q, F.look[sim.mode](L[i][1], thr, pr, this.time + i)); else this.pl[i].m.visible = false; }
      if (L.length) { gl = (sim.mode === 'pulse' ? [900, 420, 160] : sim.mode === 'air' ? [60, 90, 240] : [70, 110, 260]).map(x => x * thr * (.92 + .08 * Math.sin(this.time * 47))); v3(G.uGlowPos, at([0, u.footY - 4, 0])); v3(G.uGlow, gl); v3(E.uKeyPos, at([0, u.footY - 1, 0])); v3(E.uKeyCol, gl.map(x => x * .25)); }
      // floodlights by the docking port come on in the dark
      const X0 = this.moon > 0 && sim.targetState(); if (X0 && X0.port && V.dist(X0.pp, sim.r) < 220) { const d = V.dist(X0.pp, sim.r), lp = V.add(X0.pp, V.add(V.mul(X0.n, Math.max(10, d * .5)), V.mul(X0.up, Math.max(11, d * .3)))), k = Math.max(1, Math.pow(V.dist(lp, sim.r) / 14, 2)); v3(E.uKeyPos, V.sub(lp, cam)); v3(E.uKeyCol, [34, 36, 40].map(x => x * k * this.moon)); }
      // pad floodlights at dawn, dusk and night
      if (!map && sim.alt < 6000 && (sim.landed || sim.f.agl < 260)) { const k = smooth(.32, .04, mu); if (k > 0) for (const p of Object.values(DV.PORTS)) if (p.body === B) { const u0 = DV.toInertial(B, p.d, sim.t), r = V.sub(V.mul(u0, B.R + p.elev), sim.r); if (V.len(r) > 400) continue; const f = this.cam.f || [1, 0, 0], s = V.norm(V.cross(u0, f)); v3(E.uKeyPos, V.add(V.add(rp, r), V.add(V.mul(f, -46), V.add(V.mul(s, 22), V.mul(u0, 34))))); v3(E.uKeyCol, [3300, 2900, 2350].map(x => x * k)); } }
      if (show) {
        // thruster puffs: pick the nozzles that push the way the flight computer asked
        const st = sim.stick || [0, 0, 0], tr = sim.f.trans, act = sim.rcsOn && sim.mono > 0 && !sim.landed && !sim.docked, warp = sim.warpX > 4; if (act && !warp && (sim.f.q || 0) < 6000) for (const r of u.rcs) { const f = V.neg(r.n), tq = V.cross(r.p, f), tl = V.len(tq) || 1; let k = (V.dot(st, tq) / tl) * .9; if (Math.abs(st[0]) + Math.abs(st[1]) + Math.abs(st[2]) < .07) k = 0; if (tr) k += (tr[0] * f[0] + tr[2] * f[2]); if (k > .10) this.jets.add(at(r.p), Q.rot(sim.q, r.n), 1.2 + 1.6 * Math.min(1, k), Math.min(1, k) * .8); if (tr && Math.abs(tr[1]) > .1 && Math.abs(r.n[0]) > .7) { const s = tr[1] > 0 ? -1 : 1; if (r.p[1] * s > 0) this.jets.add(at(r.p), Q.rot(sim.q, V.norm([r.n[0] * .35, s, r.n[2] * .35])), 2.6, Math.abs(tr[1]) * .8); } }
        if (sim.dumpTo != null) for (const x of [-1, 1]) this.jets.add(at([x * sim.s.rad * .9, u.footY + 5, sim.s.rad * .3]), Q.rot(sim.q, V.norm([x * .5, -1, .25])), 9, .5);
        const M = sim.f.mach || 0, wet = clamp(((sim.f.q || 0) - 6e3) / 16e3, 0, 1) * smooth(11e3, 6e3, sim.alt); this.cone.set(at([0, 2, 0]), sim.q, Math.exp(-Math.pow((M - 1.0) / .055, 2)) * wet * (.8 + .2 * Math.sin(this.time * 31)), T.map(x => x * 1.2 + .02));
        const pI = sim.f.plasma || 0; if (pI > .05) { const w = sim.f.wb || [0, 1, 0]; v3(E.uKeyPos, at(V.mul(w, 9))); v3(E.uKeyCol, [170, 68, 28].map(x => x * Math.pow(pI, 1.3))); }
        this.plasma.set(rp, sim.q, V.neg(sim.f.wb || [0, 1, 0]), sim.f.plasma || 0, sim.s.len * .4, sim.s.rad * .95);
      } else { this.cone.m.visible = false; if (this.plasma.m) this.plasma.m.visible = false; }
      this.jets.end();
      // smoke, dust and contrails live in the turning frame of the ground
      const P = this.puffs, up = sim.up, agl = sim.f.agl == null ? 1e9 : sim.f.agl, R = Math.random, air = DV.airVel(B, sim.r); if (thr > .02 && show && !sim.gone) {
        const n = sim.nose(), ex = V.neg(n); this.acc = (this.acc || 0) + pd;
        if (agl < 170 && V.dot(n, up) > .5) { const near = 1 - agl / 170, dust = !B.atm; let c = Math.min(14, pd * 170 * near * thr); while (c-- > R()) { const a = R() * TAU, e = V.norm(V.perp([Math.cos(a), Math.sin(a), Math.cos(a * 1.7)], up)), p = V.add(V.mad(sim.r, up, -(sim.s.foot + agl) + 1.5 + R() * 2), V.mul(e, 3 + R() * 6)), sp = (26 + 46 * R()) * (.4 + .6 * near) * (dust ? 1.8 : 1); P.add({ p, v: V.add(V.mul(e, sp), V.mul(up, dust ? 2 + R() * 7 : 1.5 + R() * 5)), s0: 2.5 + R() * 2, s1: dust ? 10 + R() * 9 : 20 + R() * 20, life: dust ? 1.6 + R() * 1.4 : 4.5 + R() * 5, col: dust ? [.52, .50, .48] : [.80, .78, .75], al: (dust ? .30 : .55) * near, em: sim.mode === 'pulse' ? 5 : .7, drag: dust ? .1 : 1.15, cool: 6 }); } }
        else if (B.atm && sim.alt < 26e3 && sim.mode === 'pulse' || B.atm && sim.alt > 7e3 && sim.alt < 15e3) { this.trail = (this.trail || 0) + pd * 22; while (this.trail > 1) { this.trail--; const b = R() * pd; P.add({ p: V.add(V.mad(sim.r, ex, sim.s.len * (.9 + .9 * R())), V.mul(V.sub(sim.v, air), -b)), v: V.mul(ex, 20), s0: 2.2, s1: 9 + R() * 7, life: 5 + R() * 3, col: [.86, .87, .9], al: .16, em: 1.2, drag: 1.2, cool: 9 }); } }
      }
      const I = B.atm ? DV.Atmo.skyIrr(0, mu) : [.02, .02, .02], cs = [0, 1, 2].map(i => (T[i] * 6 * .8 + I[i] * 6) / Math.PI + .003); P.update(pd, cam, cs, this.cam.q, (p, d) => V.mad(p, DV.airVel(B, p), d)); if (map) P.m.visible = false;
    }
    // explosion of light and debris smoke when the ship is lost
    boom(sim) { const P = this.puffs, R = Math.random, vac = !(sim.f.rho > .001); for (let i = 0; i < 150; i++) { const d = V.norm([R() - .5, R() - .5, R() - .5]), s = 4 + 60 * R(); P.add({ p: V.mad(sim.r, d, R() * 6), v: V.add(V.sub(sim.v, DV.airVel(sim.body, sim.r)), V.mul(d, s)), s0: 2 + R() * 4, s1: 10 + R() * 18, life: 2 + R() * 4, col: vac ? [.4, .4, .42] : [.16, .14, .13], al: .5, em: 22 * R(), drag: vac ? .1 : 1.3, cool: 2.2 }); } sim.gone = true; }
    toScreen(p) { return this.P.project(V.sub(p, this.cam.pos)); }
    dirScreen(d) { return this.P.project(V.mul(d, 1e7)); }
  }
  DV.Stage = Stage; DV.QUALITY = QUALITY;
})();
