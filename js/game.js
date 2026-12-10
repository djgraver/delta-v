'use strict';
// ---------- game state & simulation ----------
let G = null; // persistent (saved) state
const WARPS = [1, 2, 4, 10, 50, 100, 1000, 10000];
const R = {
  mode: 'title', keys: {}, ships: [], bolts: [], missiles: [], parts: [], pods: [], rocks: [], groups: {},
  warpIdx: 0, cam: { scale: 3, psi: 0, autoZoom: true, zoomMul: 1, shake: 0, mapScale: 0, mapX: 0, mapY: 0, mapFollow: true },
  msgs: [], target: null, el: null, ca: null, caT: 0, eng: { mode: 'jet', force: null, level: 0, pulse: 0 },
  sas: null, auto: null, fireCd: 0, missileCd: 0, prompt: null, encT: 0, encNext: 120, dlgQueue: [], t: 0, hudT: 0,
  hostNear: false, lastHit: 0, transit: null, map: false, combatT: 0, settings: { hints: true, music: true, sfx: 0.6, musicVol: 0.35, autoZoom: true }
};

// ---------- derived ship stats ----------
function hullDef() { return HULLS[G.ship.hull]; }
function stats() {
  const h = hullDef(), u = G.upg;
  return {
    maxHp: h.hull * (1 + 0.3 * u.armor), maxSh: h.shield * (1 + 0.5 * u.shield), shRegen: 5 * (1 + 0.6 * u.shield),
    fuelMax: h.fuel * (1 + 0.4 * u.tank), cargoMax: h.cargo + 6 * u.pod, cabins: h.cabins, guns: h.guns,
    accMul: 1 + 0.25 * u.engine, heatMul: [0.8, 0.48, 0.24][u.heat], rot: h.rot
  };
}
function cargoUsed() { let n = 0; for (const k in G.cargo) n += G.cargo[k]; for (const m of G.missions) n += m.tons || 0; return n; }
function paxUsed() { let n = 0; for (const m of G.missions) n += m.pax || 0; return n; }
function shipMass() { return hullDef().mass + cargoUsed() + paxUsed() * 0.15; }
function curSys() { return SYSTEMS[G.sys]; }

// ---------- flags, rep, credits ----------
function flag(k) { return G.flags[k]; }
function setFlag(k, v) { G.flags[k] = v === undefined ? true : v; }
function side(k) { return G.side[k]; }
function setSide(k, v) { G.side[k] = v; }
function addRep(f, n) {
  G.rep[f] = clamp((G.rep[f] || 0) + n, -100, 100);
  if (R.mode !== 'title') msg((n > 0 ? '+' : '') + n + ' ' + FACTIONS[f].short + ' standing', n > 0 ? 'good' : 'bad');
}
function addCr(n) { G.credits += n; if (n > 0) { G.stats.earned += n; AU.play('coin'); } msg((n > 0 ? '+' : '') + fmtCr(n), n > 0 ? 'good' : 'bad'); }
function giveCargo(c, t) { G.cargo[c] = (G.cargo[c] || 0) + t; }
function unlockWarp(id) { if (!G.warps.includes(id)) { G.warps.push(id); msg('Warp coordinates added: ' + SYSTEMS[id].name, 'warn'); } }
function msg(t, cls) { R.msgs.push({ t, cls: cls || '', at: performance.now() }); if (typeof uiMsg === 'function') uiMsg(t, cls); }
function setStage(n) {
  G.stage = n; AU.play('stage');
  if (MAIN[n]) msg('Objective: ' + MAIN[n].obj, 'warn');
  autoTarget();
}

// ---------- new game ----------
function newGame(name, seed) {
  G = {
    ver: VERSION, name: name || 'Pilot', portrait: seed, credits: 2500, time: 8 * 3600 + 1200,
    sys: 'veyra', docked: 'halden', lastDock: 'halden',
    ship: { hull: 'wren', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hd: [1, 0, 0], pitch: 0, pr: 0, yr: 0, hp: 100, sh: 50, fuel: 150, heat: 0, cells: 0, missiles: 0, gun: 'laser', grounded: true, shT: 9 },
    upg: { engine: 0, shield: 0, armor: 0, heat: 0, tank: 0, pod: 0, missile: 0, warp: 0, dock: 0, scanner: 0, hold: 0 },
    cargo: {}, missions: [], boards: {}, rep: { concord: 5, combine: 0, clans: 0 }, stage: 0, flags: {}, side: {}, warps: [],
    stats: { kills: 0, deliveries: 0, earned: 0, launches: 0, jumps: 0 }, hints: {}, mid: 1
  };
  placeAtLoc(LOCS.halden);
}
function playerPortrait() { return randPortrait(G.portrait, true); }

// ---------- positions of locations ----------
function locState(l, t) {
  if (t === undefined) t = G.time;
  const s = SYSTEMS[l.sys];
  if (l.type === 'port') { const r = s.R + l.elev; return { x: l.u[0] * r, y: l.u[1] * r, z: l.u[2] * r, vx: 0, vy: 0, vz: 0 }; }
  if (s.kind === 'deep') return { x: l.x, y: l.y, z: l.z || 0, vx: 0, vy: 0, vz: 0 };
  const a = l.phase + l.w * t, c = Math.cos(a), sn = Math.sin(a), pl = s.pl, r = l.r, v = r * l.w;
  return {
    x: (pl.e1[0] * c + pl.e2[0] * sn) * r, y: (pl.e1[1] * c + pl.e2[1] * sn) * r, z: (pl.e1[2] * c + pl.e2[2] * sn) * r,
    vx: (-pl.e1[0] * sn + pl.e2[0] * c) * v, vy: (-pl.e1[1] * sn + pl.e2[1] * c) * v, vz: (-pl.e1[2] * sn + pl.e2[2] * c) * v
  };
}
// ---------- ship attitude: a horizontal heading plus a pitch above the local horizon ----------
function upAt(p) { return curSys().kind === 'planet' ? vnorm(p) : [0, 0, 1]; }
function fixHd(e) { // keep the heading horizontal as the ship moves over the curved planet
  const up = upAt(P3(e));
  let h = vmad(e.hd, up, -vdot(e.hd, up));
  if (vlen(h) < 1e-6) h = vperp(up);
  e.hd = vnorm(h);
  return up;
}
function fwdOf(e) {
  if (e.f) return e.f;
  const up = upAt(P3(e)), c = Math.cos(e.pitch), s = Math.sin(e.pitch);
  return vnorm([e.hd[0] * c + up[0] * s, e.hd[1] * c + up[1] * s, e.hd[2] * c + up[2] * s]);
}
function rightOf(e) {
  const up = upAt(P3(e));
  if (e.hd) return vnorm(vcross(e.hd, up));
  const r = vcross(e.f, up); return vlen(r) < 1e-4 ? vperp(e.f) : vnorm(r);
}
function setFwd(e, d) {
  if (e.f) { e.f = vnorm(d); return; }
  const up = upAt(P3(e)), vu = clamp(vdot(d, up), -1, 1);
  e.pitch = Math.asin(vu);
  const h = vmad(d, up, -vu); if (vlen(h) > 1e-4) e.hd = vnorm(h);
}
function headingDeg(e) { // compass heading of the nose (planets) in degrees
  const up = upAt(P3(e)); const n = northAt(up), ea = eastAt(up);
  return (Math.atan2(vdot(e.hd, ea), vdot(e.hd, n)) * 180 / PI + 360) % 360;
}
function placeAtLoc(l) {
  const P = G.ship, s = SYSTEMS[l.sys];
  G.sys = l.sys;
  const st = locState(l);
  P.av = 0; P.pr = 0; P.yr = 0;
  if (l.type === 'port') {
    const r = s.R + l.elev + 4;
    setP(P, vmul(l.u, r)); setV(P, [0, 0, 0]);
    P.hd = trackDir(s.pl, l.theta); P.pitch = PI / 2; P.grounded = true;
  } else {
    const p = P3(st), up = s.kind === 'deep' ? [1, 0, 0] : vnorm(p);
    const off = l.type === 'gate' ? 900 : 300;
    setP(P, vmad(p, up, off)); setV(P, V3(st)); P.grounded = false;
    P.hd = s.kind === 'deep' ? [1, 0, 0] : vnorm(V3(st)); P.pitch = 0;
    fixHd(P);
  }
  R.cam.hd = null;
}

// ---------- engines ----------
function engineFactors(rho) {
  const rr = rho / 1.2;
  return {
    jet: rr < 0.015 ? 0 : Math.min(1, Math.sqrt(rr) * 1.25),
    pulse: rr < 1e-4 ? 0 : rr > 0.35 ? clamp(1 - (rr - 0.35) * 1.1, 0.2, 1) : 1,
    space: rr > 0.004 ? 0 : rr > 0.0004 ? (0.004 - rr) / 0.0036 : 1
  };
}
const FUEL_USE = { jet: 0.04, pulse: 0.55, space: 0.09 };
function bestEngine(f) {
  const a = hullDef().acc;
  let best = 'jet', bv = -1;
  for (const m of ['jet', 'pulse', 'space']) { const v = f[m] * a[m] * (m === 'pulse' ? 0.97 : 1); if (v > bv + 0.01) { bv = v; best = m; } }
  return best;
}
function pickEngine(f) { return R.eng.force || bestEngine(f); }
function altitude() {
  const s = curSys(), P = G.ship;
  if (s.kind !== 'planet') return Infinity;
  return vlen(P3(P)) - s.R;
}
function radarAlt() {
  const s = curSys(), P = G.ship;
  if (s.kind !== 'planet') return Infinity;
  const p = P3(P), r = vlen(p);
  return r - s.R - terrainH(s, vmul(p, 1 / r)) - 4;
}

// ---------- targeting ----------
function dockables(sys) { return SYSTEMS[sys].locs; }
function routeNextGate(fromSys, toSys) {
  if (fromSys === toSys) return null;
  const prev = { [fromSys]: null }, q = [fromSys];
  while (q.length) {
    const s = q.shift();
    if (s === toSys) break;
    const gate = SYSTEMS[s].locs.find(l => l.type === 'gate');
    if (!gate) continue;
    for (const n of gate.links) if (!(n in prev)) { prev[n] = s; q.push(n); }
  }
  if (!(toSys in prev)) return null;
  let s = toSys; while (prev[s] !== fromSys) s = prev[s];
  return SYSTEMS[fromSys].locs.find(l => l.type === 'gate');
}
function gateHops(a, b) {
  if (a === b) return 0;
  const d = { [a]: 0 }, q = [a];
  while (q.length) { const s = q.shift(); const g = SYSTEMS[s].locs.find(l => l.type === 'gate'); if (!g) continue; for (const n of g.links) if (!(n in d)) { d[n] = d[s] + 1; q.push(n); } }
  return d[b] === undefined ? 3 : d[b];
}
function questTargetLoc() {
  const st = MAIN[G.stage];
  let id = st && st.target;
  if (!id) { const m = G.missions[0]; if (m) id = m.to || m.near; }
  if (!id) return null;
  if (SYSTEMS[id]) {
    if (G.sys === id) return SYSTEMS[id].locs[0];
    return SYSTEMS[G.sys].kind === 'planet' ? (SYSTEMS[id].kind === 'deep' ? null : routeNextGate(G.sys, id)) : null;
  }
  const l = LOCS[id]; if (!l) return null;
  if (l.sys === G.sys) return l;
  if (SYSTEMS[l.sys].kind === 'deep' || curSys().kind === 'deep') return null;
  return routeNextGate(G.sys, l.sys);
}
function autoTarget() {
  if (!G) return;
  let l = questTargetLoc();
  if (!l && curSys().kind === 'deep') l = curSys().locs[0];
  if (l) R.target = { kind: 'loc', id: l.id };
}
function targetState() {
  const T = R.target; if (!T) return null;
  if (T.kind === 'loc') { const l = LOCS[T.id]; if (!l || l.sys !== G.sys) return null; const s = locState(l); s.name = l.name; s.loc = l; return s; }
  if (T.kind === 'ship') { const s = T.ref; if (!s || s.dead) { R.target = null; return null; } return { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, name: s.name, ship: s }; }
  return null;
}
function cycleTarget(hostileOnly) {
  const P = G.ship, list = [];
  for (const s of R.ships) if (!s.dead && (!hostileOnly || s.side === 'E')) list.push({ kind: 'ship', ref: s, d: dist3(s, P) });
  if (!hostileOnly) for (const l of curSys().locs) { const st = locState(l); list.push({ kind: 'loc', id: l.id, d: dist3(st, P) }); }
  if (!list.length) { R.target = null; return; }
  list.sort((a, b) => a.d - b.d);
  if (hostileOnly) { R.target = { kind: 'ship', ref: list[0].ref }; return; }
  const cur = R.target;
  let i = list.findIndex(e => cur && e.kind === cur.kind && (e.kind === 'loc' ? e.id === cur.id : e.ref === cur.ref));
  const n = list[(i + 1) % list.length];
  R.target = n.kind === 'loc' ? { kind: 'loc', id: n.id } : { kind: 'ship', ref: n.ref };
  AU.play('click');
}

// ---------- orbit analysis (refreshed a few times per second) ----------
function analyzeOrbit() {
  const s = curSys(), P = G.ship;
  R.el = null; R.ca = null; R.xfer = null; R.plane = null;
  if (s.kind !== 'planet' || P.grounded) return;
  const el = orbit3(P3(P), V3(P), s.mu);
  R.el = el;
  el.relInc = vangle(el.n, s.pl.n);
  const T = targetState();
  if (!T || el.degenerate) return;
  const l = T.loc;
  const tel = l ? null : orbit3(P3(T), V3(T), s.mu);
  const tPos = (dt) => { if (l) return P3(locState(l, G.time + dt)); return prop3(tel, dt).p; };
  const horizon = el.e < 1 ? Math.min(el.period * 1.05, 6 * 3600) : 3 * 3600;
  const N = 240;
  let best = Infinity, bt = 0;
  for (let i = 1; i <= N; i++) {
    const dt = horizon * i / N, a = prop3(el, dt).p, b = tPos(dt);
    const d = vlen(vsub(a, b)); if (d < best) { best = d; bt = dt; }
  }
  const step = horizon / N;
  for (let i = -20; i <= 20; i++) {
    const dt = bt + step * i / 20; if (dt <= 0) continue;
    const d = vlen(vsub(prop3(el, dt).p, tPos(dt))); if (d < best) { best = d; bt = dt; }
  }
  const A = prop3(el, bt), B = tPos(bt);
  R.ca = { d: best, t: bt, p: A.p, tp: B };
  // plane match: relative inclination, next node, and the burn
  const nT = l ? (l.type === 'port' ? null : s.pl.n) : tel.n;
  if (nT && el.e < 1) {
    const relInc = vangle(el.n, nT);
    if (relInc > 0.0025 && relInc < PI - 0.01) {
      const ln = vnorm(vcross(el.n, nT));
      let bestN = null;
      for (const sg of [1, -1]) {
        const d = vmul(ln, sg), ang = Math.atan2(vdot(d, el.e2), vdot(d, el.e1));
        const t = timeToNu(el, wrapAng(ang - el.w));
        if (!bestN || t < bestN.t) bestN = { t };
      }
      const st = prop3(el, bestN.t), v = st.v, vm = vlen(v);
      const v2 = vmul(vnorm(vmad(v, nT, -vdot(v, nT))), vm), dv = vsub(v2, v);
      R.plane = { relInc, t: bestN.t, dv: vlen(dv), dir: vdot(dv, el.n) > 0 ? 'normal' : 'antinormal' };
    } else if (relInc >= PI - 0.01) R.plane = { relInc, t: 0, dv: 2 * vlen(V3(P)), dir: 'retro' };
  }
  // Hohmann transfer helper (near-circular, same plane)
  if (l && l.type !== 'port' && el.e < 0.12 && (!R.plane || R.plane.relInc < 0.012)) {
    const r1 = el.a, r2 = l.r, mu = s.mu;
    if (Math.abs(r2 - r1) > 5000) {
      const w1 = Math.sqrt(mu / (r1 * r1 * r1)), w2 = l.w;
      const tt = PI * Math.sqrt(Math.pow((r1 + r2) / 2, 3) / mu);
      const phiReq = wrap2pi(PI - w2 * tt);
      const tp = P3(T), lead = wrap2pi(Math.atan2(vdot(tp, el.e2), vdot(tp, el.e1)));
      const dphi = w2 - w1;
      const wait = wrap2pi((phiReq - lead) * Math.sign(dphi)) / Math.abs(dphi);
      const dv = Math.sqrt(mu / r1) * (Math.sqrt(2 * r2 / (r1 + r2)) - 1);
      const onXfer = dv > 0 ? el.ap >= r2 - 3000 : el.pe <= r2 + 3000;
      if (!onXfer) R.xfer = { wait, dv, tt, synodic: TAU / Math.abs(dphi), r2 };
    }
  }
}

// ---------- spawning ----------
let SHIP_ID = 1;
function spawnShip(kind, opts) {
  const d = ENEMY[kind];
  const s = Object.assign({
    id: SHIP_ID++, kind, name: d.name, hp: d.hp, maxHp: d.hp, sh: d.sh, maxSh: d.sh, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, f: [1, 0, 0],
    cd: Math.random(), mcd: 3 + Math.random() * 4, missiles: d.missiles || 0, side: 'E', faction: 'raiders', group: null, shT: 9, strafe: Math.random() < 0.5 ? 1 : -1, thrusting: 0
  }, opts || {});
  if (s.hpMul) { s.hp *= s.hpMul; s.maxHp = s.hp; }
  R.ships.push(s);
  if (s.group) { const g = R.groups[s.group]; if (g) { g.alive++; g.total++; } }
  return s;
}
function horizBasis(p) { const up = upAt(p); const e1 = vperp(up); return [e1, vcross(up, e1), up]; }
function spawnGroup(id, list, opts) {
  const P = G.ship;
  R.groups[id] = { id, alive: 0, total: 0, t: 0, onClear: opts.onClear, side: opts.side || 'E' };
  const at = opts.at || P;
  const c = P3(at), cv = V3(at);
  const [e1, e2, up] = horizBasis(c);
  const dist = opts.dist || 3500, a0 = Math.random() * TAU;
  list.forEach((k, i) => {
    const a = a0 + (i - list.length / 2) * 0.35 + (opts.spread ? i * TAU / list.length : 0);
    const r = dist + (Math.random() - 0.5) * 800;
    const p = vadd(c, vadd(vadd(vmul(e1, Math.cos(a) * r), vmul(e2, Math.sin(a) * r)), vmul(up, (Math.random() - 0.5) * r * 0.25)));
    const v = vadd(cv, vmul(rand3(), 12));
    const sh = spawnShip(k, { side: opts.side || 'E', faction: opts.faction || 'raiders', group: id, name: opts.names ? opts.names[i] || ENEMY[k].name : ENEMY[k].name, hpMul: opts.hpMul });
    setP(sh, p); setV(sh, v); sh.f = vnorm(vsub(c, p));
  });
  if ((opts.side || 'E') === 'E') { R.warpIdx = 0; AU.play('alert'); }
  return R.groups[id];
}
function spawnRocks(sys) {
  R.rocks = [];
  if (!sys.asteroids) return;
  const r = mkRng(hashStr(sys.id + 'rocks'));
  for (let i = 0; i < sys.asteroids; i++) {
    const a = r() * TAU, d = 3000 + r() * 22000;
    R.rocks.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: (r() - 0.5) * 5000, rad: 40 + r() * 160, hp: 60, rot: r() * TAU, spin: (r() - 0.5) * 0.2, seed: Math.floor(r() * 1e9) });
  }
}
function enterSystem(sysId) {
  G.sys = sysId;
  R.ships = []; R.bolts = []; R.missiles = []; R.pods = []; R.parts = []; R.groups = {};
  spawnRocks(curSys());
  R.encT = 0; R.encNext = 100 + Math.random() * 150; R.warpIdx = 0;
  autoTarget();
  const s = curSys();
  if (s.kind === 'planet') {
    for (let i = 0; i < 2; i++) {
      const l = pick(Math.random, s.locs.filter(l => l.type === 'station')); if (!l) break;
      const st = locState(l);
      const sh = spawnShip('trader', { side: 'N', faction: s.faction, name: pick(Math.random, ['Freighter Sundog', 'Hauler Mulberry', 'Barge Quiet Joy', 'Tender Vashti', 'Freighter Old Rope']) });
      const [e1, e2] = horizBasis(P3(st)), a = Math.random() * TAU;
      setP(sh, vadd(P3(st), vadd(vmul(e1, Math.cos(a) * 4000), vmul(e2, Math.sin(a) * 4000)))); setV(sh, V3(st)); sh.f = vnorm(V3(st));
    }
  }
}

// ---------- docking / undocking ----------
function canDockFaction(l) { return !(l.faction && G.rep[l.faction] !== undefined && G.rep[l.faction] <= -40); }
function doDock(l) {
  if (!canDockFaction(l)) { msg(l.name + ': docking denied. Your standing with the ' + FACTIONS[l.faction].short + ' is too low.', 'bad'); return; }
  G.docked = l.id; G.lastDock = l.id; R.auto = null; R.wasHigh = false; R.sas = null; R.warpIdx = 0;
  const P = G.ship; setV(P, [0, 0, 0]); P.pr = P.yr = 0; P.heat = 0;
  AU.play('dock'); AU.engine(0, 'jet', 0);
  R.ships = R.ships.filter(s => s.side !== 'E' || s.group);
  R.mode = 'station';
  onDock(l);
  if (R.mode === 'station') openStation(l);
  autosave();
}
function undock() {
  const l = LOCS[G.docked]; if (!l) return;
  G.docked = null; placeAtLoc(l);
  G.stats.launches++;
  R.mode = 'flight'; R.eng.force = null; R.warpIdx = 0; R.sas = null;
  if (!R.ships.length) enterSystem(G.sys);
  autoTarget(); closeScreen();
  if (R.target && R.target.kind === 'loc' && R.target.id === l.id) R.target = null;
}

// ---------- event hooks ----------
function onDock(l) {
  // mission deliveries
  const done = G.missions.filter(m => m.to === l.id && m.type !== 'bounty' && !m.story);
  for (const m of done) completeMission(m);
  // contraband scan at Concord locations
  if (l.faction === 'concord' && !G.upg.hold) {
    const illegal = COMMS.filter(c => c.illegal && G.cargo[c.id] > 0);
    if (illegal.length && Math.random() < 0.35) { queueDialog('customs'); }
  }
  // story
  const st = G.stage;
  if (st === 2 && l.id === 'halden_orb') queueDialog('tamsin_1');
  else if (st === 3 && l.id === 'cinder' && G.missions.some(m => m.id === 'story_med')) queueDialog('dace_1');
  else if (st === 5 && l.id === 'kessan_ex') queueDialog('arbeth_1');
  else if (st === 6 && l.id === 'dune_spire') queueDialog('quay_1');
  else if ((st === 7 || st === 8) && l.id === 'kessan_ex') { if (st === 7) G.stage = 8; queueDialog('arbeth_2'); }
  else if (st === 9 && l.id === 'aurora') queueDialog('lisk_1');
  else if (st === 11 && l.id === 'halcyon_wreck') queueDialog('halcyon_log');
  else if (st === 12 && l.id === 'hollow_lantern') queueDialog('ilsa_reunion');
  else if (st === 14 && l.id === 'choir_core') queueDialog('finale_' + (flag('route') || 'clans'));
  // Ussk's cargo
  if (l.id === 'halden_orb' && G.missions.some(m => m.id === 'side_quiet')) {
    G.missions = G.missions.filter(m => m.id !== 'side_quiet');
    if (!G.upg.hold && Math.random() < 0.5) { setSide('quiet', 3); G.flags.quietCaught = true; addRep('concord', -10); const f = Math.min(G.credits, 2000); G.credits -= f; msg('Customs found Ussk’s sealed cargo. Seized, and fined ' + fmtCr(f) + '.', 'bad'); }
    else { setSide('quiet', 1); msg('Ussk’s sealed cargo slipped past customs. Return to Blackwake Den for payment.', 'good'); }
  }
  if (R.dlgQueue.length) runDialogQueue();
}
function onArrive(sysId) {
  if (G.stage === 4 && sysId === 'kessan') setStage(5);
  if (G.stage === 10 && sysId === 'halcyon') setStage(11);
  if (sysId === 'choir' && G.stage === 13) { msg('The Choir. Contacts everywhere.', 'warn'); }
}

// ---------- story helpers used by dialogues ----------
function storyGiveMedCargo() { G.missions.push({ id: 'story_med', type: 'cargo', story: true, title: 'Medical supplies', to: 'cinder', from: 'halden_orb', tons: 4, reward: 1800, faction: 'neutral' }); }
function storyCompleteMed() { G.missions = G.missions.filter(m => m.id !== 'story_med'); addCr(1800); G.stats.deliveries++; }
function storyGiveCrates() { G.missions.push({ id: 'story_crates', type: 'cargo', story: true, title: 'Sealed survey crates', to: 'dune_spire', from: 'kessan_ex', tons: 6, reward: 0, faction: 'combine' }); }
function storyDeliverCrates() { G.missions = G.missions.filter(m => m.id !== 'story_crates'); G.stats.deliveries++; }
function storyInstallWarp() { G.upg.warp = 1; G.ship.cells = Math.max(G.ship.cells, 6); unlockWarp('halcyon'); msg('Prototype warp drive installed. 6 warp cells loaded.', 'good'); }
function storyGiveQuiet() { setSide('quiet', 0); G.missions.push({ id: 'side_quiet', type: 'cargo', story: true, title: "Ussk's sealed cargo", to: 'halden_orb', from: 'blackwake', tons: 4, reward: 5000, faction: 'clans' }); }
function storyRookRetreat() { for (const s of R.ships) if (s.group === 'ambush') { s.retreat = true; s.side = 'N'; } }
function customsFine() { return Math.min(G.credits, 1500); }
function storyCustomsPenalty() { const f = customsFine(); G.credits -= f; for (const c of COMMS) if (c.illegal) delete G.cargo[c.id]; addRep('concord', -8); }
function storyFinish() { setStage(15); setFlag('tapDown'); addCr(20000); }
function queueDialog(id) { R.dlgQueue.push(id); if (R.mode === 'flight') runDialogQueue(); }

// ---------- missions ----------
function boardFor(l) {
  let b = G.boards[l.id];
  if (!b || G.time - b.t > 4 * 3600) { b = G.boards[l.id] = { t: G.time, offers: genOffers(l) }; }
  return b.offers;
}
function genOffers(l) {
  const r = Math.random, offers = [];
  const dests = Object.values(LOCS).filter(d => d.id !== l.id && ['port', 'station', 'outpost'].includes(d.type) && (SYSTEMS[d.sys].kind === 'planet' || G.warps.includes(d.sys)));
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const roll = r();
    const to = pick(r, dests);
    const hops = SYSTEMS[to.sys].kind === 'deep' || SYSTEMS[l.sys].kind === 'deep' ? 3 : gateHops(l.sys, to.sys);
    const fac = l.faction || 'neutral';
    const id = 'm' + (G.mid++);
    if (roll < 0.45) {
      const tons = 2 + Math.floor(r() * 14);
      const goods = pick(r, ['machine parts', 'grain', 'mail sacks', 'reactor coolant', 'textiles', 'survey drones', 'seed vaults', 'scrap', 'prefab housing', 'mining charges']);
      const reward = Math.round(((260 + tons * 85) * (1 + hops * 1.4) * (0.9 + r() * 0.35)) / 10) * 10;
      offers.push({ id, type: 'cargo', title: tons + ' t of ' + goods, to: to.id, from: l.id, tons, reward, faction: fac });
    } else if (roll < 0.75) {
      const vip = r() < 0.25, pax = vip ? 1 : 1 + Math.floor(r() * 4);
      const who = vip ? pick(r, ['a nervous diplomat', 'a retired gate engineer', 'a celebrity chef', 'a Clan negotiator', 'an heiress travelling quietly']) : pax + (pax > 1 ? ' passengers' : ' passenger');
      const reward = Math.round(((vip ? 1800 : 280 + pax * 340) * (1 + hops * 1.3) * (0.9 + r() * 0.3)) / 10) * 10;
      offers.push({ id, type: 'pax', title: 'Carry ' + who, to: to.id, from: l.id, pax, reward, faction: fac });
    } else {
      const sysOpts = [l.sys].concat((SYSTEMS[l.sys].locs.find(x => x.type === 'gate') || { links: [] }).links).filter(s => SYSTEMS[s].kind === 'planet');
      const bs = pick(r, sysOpts.length ? sysOpts : ['veyra']);
      const near = pick(r, SYSTEMS[bs].locs.filter(x => x.type !== 'port'));
      const size = 2 + Math.floor(r() * 3);
      const reward = Math.round((1200 + size * 900) * (0.9 + r() * 0.3) / 10) * 10;
      offers.push({ id, type: 'bounty', title: 'Raider cell (' + size + ' ships) near ' + near.name, near: near.id, sys: bs, size, reward, faction: fac === 'clans' ? 'clans' : fac });
    }
  }
  return offers;
}
function acceptMission(l, m) {
  const S = stats();
  if (m.tons && cargoUsed() + m.tons > S.cargoMax) return 'Not enough cargo space.';
  if (m.pax && paxUsed() + m.pax > S.cabins) return 'Not enough passenger cabins.';
  if (G.missions.length >= 8) return 'You already have 8 jobs.';
  G.missions.push(m);
  const b = G.boards[l.id]; b.offers = b.offers.filter(o => o !== m);
  AU.play('click');
  return null;
}
function completeMission(m) {
  G.missions = G.missions.filter(x => x !== m);
  addCr(m.reward);
  if (m.faction && G.rep[m.faction] !== undefined) addRep(m.faction, m.type === 'bounty' ? 4 : 2);
  G.stats.deliveries++;
  msg('Job complete: ' + m.title, 'good');
}
function abandonMission(m) { if (m.story) return; G.missions = G.missions.filter(x => x !== m); if (m.faction && G.rep[m.faction] !== undefined) addRep(m.faction, -2); }

// ---------- market ----------
function priceOf(l, cid) {
  const c = COMM[cid], s = SYSTEMS[l.sys];
  const h = hashStr(l.id + cid);
  const drift = 1 + 0.12 * Math.sin(G.time / 50000 + (h % 1000));
  const local = 1 + 0.16 * ((h % 100) / 100 - 0.5);
  return Math.max(4, c.base * (1 + (s.market[cid] || 0)) * drift * local);
}
function repDiscount(l) { const r = G.rep[l.faction] || 0; return 1 - clamp(r, -50, 100) / 800; }
function buyPrice(l, c) { return Math.round(priceOf(l, c) * 1.05 * repDiscount(l)); }
function sellPrice(l, c) { return Math.round(priceOf(l, c) * 0.95); }
function marketHas(l, c) {
  if (!COMM[c].illegal) return true;
  return l.faction === 'clans' || l.faction === 'neutral';
}
function marketBuys(l, c) { if (!COMM[c].illegal) return true; return l.faction !== 'concord'; }

// ---------- flight update ----------
function maxWarpIdx() {
  const s = curSys(), alt = altitude();
  if (R.hostNear) return 0;
  if (G.ship.grounded) return 0;
  if (s.kind === 'planet' && alt < s.atmTop) return 2;
  return WARPS.length - 1;
}
function updateFlight(dtReal) {
  const P = G.ship, S = stats();
  if (R.warpIdx > maxWarpIdx()) { R.warpIdx = maxWarpIdx(); }
  const k = R.keys;
  const thrustKeys = k.KeyW || k.KeyS || k.KeyQ || k.KeyE || R.auto;
  if (thrustKeys && R.warpIdx > 2) R.warpIdx = 2;
  const ev = R.guide && R.guide.eventT;
  if (ev !== undefined && ev !== null && R.warpIdx > 0) {
    let dropped = false;
    while (R.warpIdx > 0 && WARPS[R.warpIdx] * Math.max(dtReal, 0.016) * 6 > ev + 2) { R.warpIdx--; dropped = true; }
    if (dropped && R.warpIdx === 0 && R.guide) { R.guide.eventT = null; msg('Time warp stopped: burn coming up.', 'warn'); }
  }
  const warp = WARPS[R.warpIdx];
  const simDt = dtReal * warp;
  const rails = warp >= 10;
  if (rails) railsStep(simDt);
  else {
    const n = Math.max(1, Math.ceil(simDt / 0.02));
    const h = simDt / n;
    for (let i = 0; i < n; i++) { playerStep(h, S); for (const sh of R.ships) aiStep(sh, h); weaponsStep(h); G.time += h; }
  }
  if (rails) G.time += simDt;
  P.shT += dtReal;
  if (P.shT > 3 && P.sh < S.maxSh) P.sh = Math.min(S.maxSh, P.sh + S.shRegen * dtReal);
  P.hp = Math.min(P.hp, S.maxHp);
  for (const sh of R.ships) { sh.shT += dtReal; if (sh.shT > 4 && sh.sh < sh.maxSh) sh.sh = Math.min(sh.maxSh, sh.sh + 4 * dtReal); }
  R.ships = R.ships.filter(sh => !sh.dead && !(sh.retreat && dist3(sh, P) > 25000) && dist3(sh, P) < 120000);
  R.hostNear = R.ships.some(sh => sh.side === 'E' && dist3(sh, P) < 30000);
  if (R.hostNear) R.combatT = 4; else R.combatT = Math.max(0, R.combatT - dtReal);
  updateParticles(dtReal);
  R.caT -= dtReal;
  if (R.caT <= 0) { analyzeOrbit(); R.caT = 0.25; }
  R.gT = (R.gT || 0) - dtReal;
  if (R.gT <= 0) { computeGuide(); R.gT = 0.1; }
  checkProximity();
  storyTick(dtReal);
  encounterTick(dtReal, warp);
  if (P.hp <= 0) playerDied();
}
function railsStep(dt) {
  const P = G.ship, s = curSys();
  if (s.kind !== 'planet') {
    setP(P, vmad(P3(P), V3(P), dt));
    for (const sh of R.ships) setP(sh, vmad(P3(sh), V3(sh), dt));
    return;
  }
  let cur = orbit3(P3(P), V3(P), s.mu);
  const chunk = cur.e < 1 ? cur.period / 60 : 60;
  let left = dt;
  while (left > 0) {
    const h = Math.min(left, chunk);
    const st = prop3(cur, h);
    setP(P, st.p); setV(P, st.v);
    left -= h;
    if (vlen(st.p) - s.R < s.atmTop) { R.warpIdx = 2; msg('Entering atmosphere: time warp reduced.', 'warn'); break; }
    cur = orbit3(P3(P), V3(P), s.mu);
  }
  fixHd(P);
  for (const sh of R.ships) {
    const e2 = orbit3(P3(sh), V3(sh), s.mu);
    if (e2.degenerate) continue;
    const st = prop3(e2, dt - left); setP(sh, st.p); setV(sh, st.v);
  }
  P.pr = P.yr = 0;
}
function gravAt(s, p) {
  if (s.kind !== 'planet') return [0, 0, 0];
  const r2 = vdot(p, p), r = Math.sqrt(r2);
  return vmul(p, -s.mu / (r2 * r));
}
// turn the player's nose toward unit direction d
function steerTo(P, d, rate) {
  const up = upAt(P3(P)), vu = clamp(vdot(d, up), -1, 1), tp = Math.asin(vu);
  P.pr = clamp((tp - P.pitch) * 7, -rate, rate);
  const h = vmad(d, up, -vu);
  if (vlen(h) > 1e-3 && Math.abs(P.pitch) < 1.55) {
    const hn = vnorm(h), a = Math.atan2(vdot(vcross(P.hd, hn), up), vdot(P.hd, hn));
    P.yr = clamp(a * 7, -rate, rate);
  } else P.yr = 0;
}
function playerStep(dt, S) {
  const P = G.ship, s = curSys(), k = R.keys;
  const prec = k.ShiftLeft || k.ShiftRight;
  const rate = S.rot * (prec ? 0.35 : 1);
  const p = P3(P), r = vlen(p);
  const alt = s.kind === 'planet' ? r - s.R : Infinity;
  const rho = s.kind === 'planet' ? rhoAt(s, alt) : 0;
  const f = engineFactors(rho);
  const mode = pickEngine(f);
  R.eng.mode = mode; R.eng.avail = f;
  const accBase = hullDef().acc[mode] * S.accMul * (hullDef().mass / shipMass());
  const avail = f[mode];
  const up = fixHd(P);
  const yawIn = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0), pitchIn = (k.PitchUp ? 1 : 0) - (k.PitchDown ? 1 : 0);
  let thrust = 0, strafe = 0;
  if (R.auto) {
    const a = autopilot(dt, accBase * avail);
    if (a) thrust = a.thrust;
  } else if (yawIn || pitchIn) {
    P.yr = yawIn * rate; P.pr = pitchIn * rate * 0.8;
    if (R.sas && R.sas !== 'hold') R.sas = null;
  } else if (R.sas) {
    const d = sasDir(R.sas);
    if (d) steerTo(P, d, rate); else R.sas = null;
  } else { P.yr *= Math.pow(0.0005, dt); P.pr *= Math.pow(0.0005, dt); }
  P.pitch = clamp(P.pitch + (P.pr || 0) * dt, -PI / 2, PI / 2);
  P.hd = vnorm(vrot(P.hd, up, (P.yr || 0) * dt));
  if (!R.auto) {
    if (k.KeyW) thrust = prec ? 0.25 : 1;
    else if (k.KeyS) thrust = prec ? -0.1 : -0.35;
    strafe = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
  }
  const fw = fwdOf(P);
  let acc = [0, 0, 0], lvl = 0;
  if (thrust && P.fuel > 0) {
    acc = vmad(acc, fw, accBase * avail * thrust);
    lvl = Math.abs(thrust) * avail;
    P.fuel = Math.max(0, P.fuel - FUEL_USE[mode] * Math.abs(thrust) * dt * (avail > 0 ? 1 : 0));
  }
  if (strafe && P.fuel > 0) {
    const a = 3.2 * (hullDef().mass / shipMass()) * (prec ? 0.3 : 1);
    acc = vmad(acc, rightOf(P), -a * strafe);
    P.fuel = Math.max(0, P.fuel - 0.02 * dt);
  }
  R.eng.level = lvl; R.eng.thrust = thrust;
  const g = gravAt(s, p);
  acc = vadd(acc, g);
  let v = V3(P);
  if (rho > 0) {
    const vm = vlen(v);
    const kd = 0.5 * rho * vm * hullDef().cd / (shipMass() * 1000);
    acc = vmad(acc, v, -kd);
    const q = rho * vm * vm * vm / 1e8;
    P.heat += (q * 0.08 * S.heatMul - 0.2 * P.heat) * dt;
    if (P.heat > 1) damagePlayer((P.heat - 1) * 12 * dt, true);
  } else P.heat = Math.max(0, P.heat - 0.3 * dt);
  if (P.grounded && thrust <= 0) { acc = vsub(acc, g); v = vmul(v, Math.pow(0.02, dt)); }
  v = vmad(v, acc, dt);
  setV(P, v); setP(P, vmad(p, v, dt));
  if (s.kind === 'planet') groundContact(P, s);
  for (const rk of R.rocks) {
    const dd = vsub(P3(P), P3(rk)), d = vlen(dd);
    if (d < rk.rad + 10) {
      const u = vmul(dd, 1 / d), vn = vdot(V3(P), u);
      if (vn < 0) { setV(P, vmad(V3(P), u, -1.6 * vn)); if (-vn > 8) { damagePlayer(-vn * 0.8); AU.play('crash'); R.cam.shake = 6; } }
      setP(P, vmad(P3(rk), u, rk.rad + 10));
    }
  }
  if (alt > 20000) R.wasHigh = true;
  if (lvl > 0.05 && Math.random() < 0.9) emitExhaust(P, mode, lvl, thrust < 0);
}
function groundContact(P, s) {
  const p = P3(P), r = vlen(p), n = vmul(p, 1 / r);
  const rs = s.R + terrainH(s, n) + 4;
  if (r < rs) {
    const v = V3(P), vr = vdot(v, n), vt = vmad(v, n, -vr), vtl = vlen(vt);
    if (!P.grounded) {
      const impact = Math.hypot(Math.min(0, vr), vtl);
      const tilt = PI / 2 - P.pitch;
      if (impact > 45) { damagePlayer(9999); AU.play('boom'); return; }
      if (impact > 14 || (tilt > 1.0 && impact > 6)) { damagePlayer((impact - 6) * 5 + (tilt > 1 ? 15 : 0)); AU.play('crash'); R.cam.shake = 8; msg('Hard landing!', 'bad'); }
    }
    setP(P, vmul(n, rs));
    setV(P, vmad(vmul(vt, 0.9), n, Math.max(0, vr)));
    P.grounded = true;
  } else if (r > rs + 1.5) P.grounded = false;
}
function sasDir(mode) {
  const P = G.ship, T = targetState(), v = V3(P), p = P3(P);
  switch (mode) {
    case 'pro': { const d = T && R.sasRel ? vsub(v, V3(T)) : v; return vlen(d) > 0.1 ? vnorm(d) : null; }
    case 'retro': return vlen(v) > 0.1 ? vnorm(vmul(v, -1)) : null;
    case 'radial': return upAt(p);
    case 'normal': case 'antinormal': {
      if (curSys().kind !== 'planet') return null;
      const h = vcross(p, v); if (vlen(h) < 1) return null;
      return vmul(vnorm(h), mode === 'normal' ? 1 : -1);
    }
    case 'target': {
      if (!T) return null;
      const d = vsub(P3(T), p);
      if (T.ship) { const w = WEAPONS[P.gun], tl = vlen(d) / w.speed; return vnorm(vmad(d, vsub(V3(T), v), tl)); }
      return vnorm(d);
    }
    case 'antirel': { if (!T) return null; const rv = vsub(v, V3(T)); return vlen(rv) > 0.05 ? vnorm(vmul(rv, -1)) : null; }
    case 'guide': return R.guide && R.guide.dir ? R.guide.dir : null;
    case 'hold': return R.sasHold || null;
  }
  return null;
}
// docking computer autopilot: approaches target loc and docks
function autopilot(dt, acc) {
  const P = G.ship, T = targetState();
  if (!T || !T.loc) { R.auto = null; return null; }
  const dd = vsub(P3(T), P3(P)), d = vlen(dd);
  const rv = vsub(V3(P), V3(T));
  const u = vmul(dd, 1 / d);
  const want = Math.min(150, Math.sqrt(2 * acc * 0.35 * Math.max(0, d - 120)));
  const e = vsub(vmul(u, want), rv), em = vlen(e);
  const rate = stats().rot;
  if (d < 300 && vlen(rv) < 6) { R.auto = null; doDock(T.loc); return null; }
  if (em < 1.5) { steerTo(P, u, rate); return { thrust: 0 }; }
  const ed = vmul(e, 1 / em);
  steerTo(P, ed, rate);
  return { thrust: vangle(fwdOf(P), ed) < 0.25 ? clamp(em / Math.max(acc, 0.1), 0.1, 1) : 0 };
}

// ---------- flight guidance (the lights on the dash) ----------
let DEORBIT_LEAD = 2.6; // radians of orbit between the deorbit burn and the pad
function computeGuide() {
  const P = G.ship, s = curSys(), g = { cue: '', lamps: {}, dir: null, phase: '' };
  R.guide = g;
  if (R.mode !== 'flight') return;
  const p = P3(P), v = V3(P), up = upAt(p), T = targetState(), S = stats();
  const accNow = hullDef().acc[R.eng.mode] * S.accMul * (hullDef().mass / shipMass()) * ((R.eng.avail || {})[R.eng.mode] || 0);
  const relTo = (dir) => { // which way to turn to face dir
    const fw = fwdOf(P), vu = clamp(vdot(dir, up), -1, 1), tp = Math.asin(vu), pe = tp - P.pitch;
    if (pe > 0.07) g.lamps.pitchUp = true; else if (pe < -0.07) g.lamps.pitchDn = true;
    const h = vmad(dir, up, -vu);
    if (vlen(h) > 0.05 && Math.abs(P.pitch) < 1.4) { const a = Math.atan2(vdot(vcross(P.hd, vnorm(h)), up), vdot(P.hd, vnorm(h))); if (a > 0.07) g.lamps.left = true; else if (a < -0.07) g.lamps.right = true; }
    return vangle(fw, dir);
  };
  const best = bestEngine(R.eng.avail || engineFactors(0));
  if (R.eng.force && R.eng.force !== best && (R.eng.avail || {})[best] > 0.05) g.lamps.swap = best;
  if (s.kind !== 'planet') {
    if (T && T.loc) {
      const dd = vsub(P3(T), p), d = vlen(dd), rv = vsub(v, V3(T));
      const want = Math.min(150, Math.sqrt(2 * Math.max(accNow, 1) * 0.35 * Math.max(0, d - 120)));
      const e = vsub(vmul(vnorm(dd), want), rv), em = vlen(e);
      if (d < 350 && vlen(rv) < 12) { g.cue = 'In range: press L to dock'; g.lamps.dock = true; return; }
      if (em > 2) { g.dir = vnorm(e); const off = relTo(g.dir); if (off < 0.25) g.lamps.thr = true; g.cue = vdot(rv, dd) > want * d ? 'Slow down: burn against your drift' : 'Head for ' + T.name; if (vlen(rv) > want + 10) g.lamps.brake = true; }
      else { g.dir = vnorm(dd); relTo(g.dir); g.lamps.cut = true; g.cue = 'Coasting in to ' + T.name; }
    }
    return;
  }
  const r = vlen(p), alt = r - s.R, agl = radarAlt(), vr = vdot(v, up), vh = vmad(v, up, -vr), el = R.el;
  const inOrbit = el && !el.degenerate && el.e < 1 && el.pe - s.R > s.atmTop + 8000;
  const orbT = T && T.loc && T.loc.type !== 'port' ? T : (T && T.ship ? T : null);
  const portT = T && T.loc && T.loc.type === 'port' ? T : null;
  const park = s.atmTop + 25000;
  if (P.grounded && !portT) {
    g.phase = 'launch'; g.dir = up; relTo(up);
    g.lamps.thr = true; g.cue = 'Launch: full thrust (W) straight up';
    return;
  }
  const elOk = el && !el.degenerate;
  if (!inOrbit && !portT && !(vr < -5 && alt < s.atmTop && !(elOk && el.ap - s.R > park * 0.9))) {
    // ascent along the stations' plane
    g.phase = 'ascent';
    const nT = orbT && orbT.loc ? s.pl.n : (orbT ? orbit3(P3(orbT), V3(orbT), s.mu).n : s.pl.n);
    let along = vcross(nT, up); along = vlen(along) > 1e-3 ? vnorm(along) : P.hd;
    if (elOk && el.ap - s.R >= park * 0.97) {
      g.dir = vlen(vh) > 1 ? vnorm(vh) : along; const off = relTo(g.dir);
      if (alt < s.atmTop * 0.95 && vr > 0) { g.lamps.cut = true; g.cue = 'Apoapsis high enough: cut thrust and coast out of the air'; return; }
      const tAp = timeToNu(el, PI), rap = el.ap, vap = Math.sqrt(s.mu * (2 / rap - 1 / el.a)), dv = Math.sqrt(s.mu / rap) - vap;
      const burnT = dv / Math.max(accNow, 1);
      if (tAp < burnT / 2 + 4 || vr <= 0) { g.lamps.thr = off < 0.3; g.lamps.burn = true; g.cue = 'Circularise: burn prograde until Pe is above ' + fmtDist(s.atmTop + 8000) + ' (' + fmtSpd(dv) + ')'; }
      else { g.lamps.cut = true; g.lamps.warp = true; g.eventT = tAp - burnT / 2; g.cue = 'Coast to apoapsis: burn in ' + fmtTime(tAp - burnT / 2) + ' (time warp is fine)'; }
      return;
    }
    const fr = clamp((alt - 600) / (s.atmTop * 0.7), 0, 1);
    const tp = agl < 600 ? PI / 2 : (PI / 2) * Math.pow(1 - fr, 1.6) * 0.95 + 0.05;
    g.dir = vnorm(vadd(vmul(along, Math.cos(tp)), vmul(up, Math.sin(tp))));
    const off = relTo(g.dir);
    g.lamps.thr = off < 0.35;
    g.cue = 'Climb: full thrust, follow the arrows (heading ' + compass(Math.atan2(vdot(along, eastAt(up)), vdot(along, northAt(up))) * 180 / PI) + ', pitch ' + Math.round(tp * 180 / PI) + '°)';
    if (vlen(vh) > 50 && vangle(vnorm(vh), along) > 0.25) g.cue += '. Off course: K follows the guide';
    return;
  }
  if (inOrbit && orbT) {
    const dd = vsub(P3(orbT), p), d = vlen(dd), rv = vsub(v, V3(orbT)), rvm = vlen(rv);
    const L = orbT.loc;
    if (R.xferBurn && (!L || R.xferBurn.id !== L.id)) R.xferBurn = null;
    if (R.xferBurn) {
      const done = R.xferBurn.up ? el.ap >= L.r - 300 : el.pe <= L.r + 300;
      if (!done) {
        g.phase = 'xferburn'; g.dir = sasDir(R.xferBurn.up ? 'pro' : 'retro'); const off = relTo(g.dir);
        g.lamps.thr = off < 0.2; g.lamps.burn = true;
        g.cue = 'Transfer burn: keep burning ' + (R.xferBurn.up ? 'prograde until Ap reaches ' : 'retrograde until Pe reaches ') + fmtDist(L.r - s.R);
        return;
      }
      R.xferBurn = null;
    }
    if (d < 80000 && !(R.ca && R.ca.t > 60 && R.ca.d < d * 0.5 && d > 25000)) {
      g.phase = 'approach';
      const want = Math.min(d > 20000 ? 300 : 150, Math.sqrt(2 * Math.max(accNow, 1) * 0.3 * Math.max(0, d - 150)));
      const e = vsub(vmul(vnorm(dd), want), rv), em = vlen(e);
      if (orbT.loc && d < (orbT.loc.type === 'gate' ? 800 : 350) && rvm < 12) { g.cue = 'In range: press L'; g.lamps.dock = true; return; }
      g.dir = em > 2 ? vnorm(e) : vnorm(dd); const off = relTo(g.dir);
      if (em > 2) { g.lamps.thr = off < 0.25; if (rvm > want + 10) g.lamps.brake = true; g.cue = rvm > want + 10 ? 'Too fast: burn to match speed (' + fmtSpd(rvm) + ' relative)' : 'Close in on ' + orbT.name + ': ' + fmtDist(d); }
      else { g.lamps.cut = true; g.cue = 'Drifting in to ' + orbT.name + ' at ' + fmtSpd(rvm); }
      return;
    }
    if (R.plane && R.plane.relInc > 0.0035 && R.plane.dir !== 'retro') {
      g.phase = 'plane';
      const burnT = R.plane.dv / Math.max(accNow, 1);
      g.dir = sasDir(R.plane.dir); const off = relTo(g.dir);
      if (R.plane.t < burnT / 2 + 3) { g.lamps.thr = off < 0.2; g.lamps.burn = true; g.cue = 'Match plane: burn ' + R.plane.dir.toUpperCase() + ' now (' + fmtSpd(R.plane.dv) + ')'; }
      else { g.lamps.cut = true; g.lamps.warp = R.plane.t > 30; g.eventT = R.plane.t - burnT / 2; g.cue = 'Plane off by ' + (R.plane.relInc * 180 / PI).toFixed(1) + '°: burn ' + R.plane.dir + ' in ' + fmtTime(R.plane.t - burnT / 2); }
      return;
    }
    if (R.xfer) {
      g.phase = 'xfer';
      const x = R.xfer, burnT = Math.abs(x.dv) / Math.max(accNow, 1);
      g.dir = sasDir(x.dv > 0 ? 'pro' : 'retro'); const off = relTo(g.dir);
      if (x.wait < burnT / 2 + 3 || x.wait > x.synodic - burnT / 2) { g.lamps.thr = off < 0.2; g.lamps.burn = true; if (off < 0.2) R.xferBurn = { id: orbT.loc.id, up: x.dv > 0 }; g.cue = 'Transfer burn: ' + (x.dv > 0 ? 'prograde ' : 'retrograde ') + fmtSpd(Math.abs(x.dv)) + ' now'; }
      else { g.lamps.cut = true; g.lamps.warp = x.wait > 30; g.eventT = x.wait - burnT / 2; g.cue = 'Transfer window in ' + fmtTime(x.wait - burnT / 2) + ' (time warp is fine)'; }
      return;
    }
    if (R.ca) {
      g.phase = 'coast';
      if (R.ca.t > 40) { g.lamps.cut = true; g.lamps.warp = true; g.eventT = R.ca.t - 30; g.dir = sasDir('antirel'); if (g.dir) relTo(g.dir); g.cue = 'Coast: closest approach ' + fmtDist(R.ca.d) + ' in ' + fmtTime(R.ca.t); }
      else { g.dir = sasDir('antirel'); if (g.dir) { const off = relTo(g.dir); g.lamps.thr = off < 0.25 && rvm > 5; g.lamps.brake = true; } g.cue = 'Nearly there: kill your relative speed'; }
    }
    return;
  }
  if (portT && elOk && el.e < 1 && el.pe - s.R > s.atmTop * 0.35 && alt > s.atmTop) {
    g.phase = 'deorbit';
    g.dir = sasDir('retro'); const off = relTo(g.dir);
    const u = portT.loc.u, ahead = wrap2pi(Math.atan2(vdot(u, el.e2), vdot(u, el.e1))), lead = DEORBIT_LEAD;
    const w = vlen(v) / r;
    if (el.pe - s.R > s.atmTop * 0.35) {
      if ((ahead < lead && ahead > lead - 0.5) || el.pe - s.R < s.atmTop + 8000) { g.lamps.thr = off < 0.25; g.lamps.burn = true; g.cue = 'Deorbit: burn retrograde until Pe is below ' + fmtDist(s.atmTop * 0.35); }
      else { const t = wrap2pi(ahead - lead) / w; g.lamps.cut = true; g.lamps.warp = t > 30; g.eventT = t; g.cue = 'Deorbit burn for ' + portT.name + ' in ' + fmtTime(t) + '. Point retrograde (X)'; }
    } else { g.lamps.cut = true; g.cue = 'Coast down. Keep the nose retrograde to slow in the air'; }
    return;
  }
  if ((portT || (!inOrbit && vr < 0)) && alt > s.atmTop * 0.85 && !P.grounded) {
    g.phase = 'entry'; g.dir = vlen(v) > 1 ? vnorm(vmul(v, -1)) : up; relTo(g.dir); g.lamps.cut = true; g.lamps.warp = true;
    g.cue = 'Falling toward the air: coast with the nose retrograde (X)';
    return;
  }
  if (portT || (!inOrbit && vr < 0)) {
    g.phase = 'land';
    const tgtU = portT ? portT.loc.u : null;
    const vrm = -vr, safe = Math.min(90, 6 + Math.sqrt(Math.max(0, agl)) * 0.9);
    let hv = [0, 0, 0], D = 0, brg = '';
    if (tgtU) {
      const dirH = vmad(tgtU, up, -vdot(tgtU, up)); D = vangle(up, tgtU) * s.R;
      const dirN = vlen(dirH) > 1e-9 ? vnorm(dirH) : P.hd;
      brg = compass(Math.atan2(vdot(dirN, eastAt(up)), vdot(dirN, northAt(up))) * 180 / PI);
      hv = vmul(dirN, Math.min(Math.sqrt(D) * 2.2, D * 0.05 + 3, 350));
    }
    const low = agl < 9000 || D < 15000;
    const vtW = D > 4000 && agl > 600 ? clamp(-agl * 0.01, -40, 0) + (agl < 1500 ? 12 : 0) : -Math.min(safe, 40);
    const e = vadd(vsub(hv, vh), vmul(up, (vtW - vr) * 1.2));
    const gmag = s.mu / (r * r);
    if (!low && P.heat < 0.7 && vlen(vh) > 500) {
      g.dir = vnorm(vmul(v, -1)); relTo(g.dir); g.lamps.cut = true; g.lamps.warp = true;
      g.cue = 'Let the air slow you. Nose retrograde. ' + (portT ? 'Pad ' + fmtDist(D) + ' ' + brg : '');
      return;
    }
    const want = vadd(e, vmul(up, gmag));
    g.dir = vnorm(want); const off = relTo(g.dir);
    if (vrm > safe) { g.lamps.brake = true; g.lamps.thr = off < 0.4; }
    else if (vlen(e) > 6) g.lamps.thr = off < 0.35;
    else g.lamps.cut = true;
    if (P.grounded && portT) { g.cue = D < 300 ? 'Landed. Press L' : 'Hop to the pad: ' + fmtDist(D) + ' ' + brg; g.dir = D < 300 ? null : g.dir; if (D < 300) g.lamps.dock = true; return; }
    g.cue = (vrm > safe ? 'Too fast! Brake: thrust up. ' : '') + (portT ? 'Pad ' + fmtDist(D) + ' ' + brg + '. ' : '') + (D < 3000 ? 'Touch down under 14 m/s, nose up' : 'Fly to the pad: follow the arrows');
    return;
  }
  if (inOrbit) { g.phase = 'orbit'; g.cue = 'Stable orbit. Pick a target (T)'; }
}

// ---------- AI ----------
function sideOf(e) { return e === G.ship ? 'P' : e.side; }
function hostile(a, b) { const A = sideOf(a), B = sideOf(b); if (A === 'N' || B === 'N') return false; return A !== B; }
function aiStep(s, dt) {
  const d = ENEMY[s.kind], sys = curSys();
  if (!s.tgt || s.tgt.dead || (s.tgt === G.ship && !hostile(s, G.ship)) || Math.random() < dt * 0.3) {
    let best = null, bd = Infinity;
    const cands = [G.ship].concat(R.ships);
    for (const c of cands) { if (c === s || c.dead || !hostile(s, c)) continue; const dd = dist3(c, s); if (dd < bd) { bd = dd; best = c; } }
    s.tgt = best;
  }
  const sp = P3(s), g = gravAt(sys, sp), T = s.tgt;
  let acc = [0, 0, 0];
  s.thrusting = 0;
  const turn = (dir) => { s.f = turnToward(s.f, dir, d.rot * dt); };
  if (s.retreat) {
    turn(vnorm(vsub(sp, P3(G.ship))));
    acc = vmul(s.f, d.acc); s.thrusting = 1;
  } else if (T && s.kind !== 'trader') {
    const dv = vsub(P3(T), sp), dist = vlen(dv) || 1, u = vmul(dv, 1 / dist);
    const rv = vsub(V3(s), V3(T));
    const pref = d.big ? 1400 : 450 + (s.id % 4) * 120;
    const closing = clamp((dist - pref) * 0.2, -d.acc * 6, d.acc * 10);
    let side = vcross(u, upAt(sp)); side = vlen(side) > 1e-3 ? vnorm(side) : vperp(u);
    const want = vadd(vmul(u, closing), vmul(side, (d.big ? 10 : 55) * s.strafe));
    const e = vsub(want, rv), em = vlen(e);
    const tl = dist / WEAPONS[d.gun || 'laser'].speed;
    const aim = vnorm(vmad(dv, rv, -tl));
    if (dist > 2600 || em > 140) {
      const ed = vnorm(e); turn(ed);
      if (vangle(s.f, ed) < 0.4) { acc = vmul(s.f, d.acc); s.thrusting = 1; }
    } else {
      turn(aim);
      if (em > 2) { acc = vmul(e, Math.min(d.acc * 0.45, em * 2) / em); s.thrusting = 0.4; }
      s.cd -= dt;
      if (d.gun && s.cd <= 0 && dist < 1250 && vangle(s.f, aim) < 0.14) {
        s.cd = d.rate * (0.8 + Math.random() * 0.5);
        fireBolt(s, jitter3(aim, 0.015), d.gun, d.dmgMul);
        if (d.big) fireBolt(s, jitter3(aim, 0.06), d.gun, d.dmgMul);
      }
      s.mcd -= dt;
      if (s.missiles > 0 && s.mcd <= 0 && dist < 3000) { s.mcd = 5 + Math.random() * 5; s.missiles--; launchMissile(s, T); }
    }
  }
  const v = vmad(V3(s), vadd(acc, g), dt);
  setV(s, v); setP(s, vmad(sp, v, dt));
  if (s.thrusting && Math.random() < 0.4) emitExhaust(s, 'space', 0.6, false);
  if (sys.kind === 'planet') {
    const r = vlen(P3(s));
    if (r < sys.R + 2000) { setV(s, vmul(V3(s), 0.9)); if (r < sys.R + 300) setP(s, vmul(P3(s), (sys.R + 300) / r)); }
  }
}

// ---------- weapons ----------
function fireBolt(from, dir, gunId, dmgMul, off) {
  const w = WEAPONS[gunId];
  let d = w.spread ? jitter3(dir, w.spread) : dir;
  const o = off ? vmul(rightOf(from), off) : [0, 0, 0];
  const p = vmad(vadd(P3(from), o), dir, 14), v = vmad(V3(from), d, w.speed);
  R.bolts.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], life: w.life, dmg: w.dmg * (dmgMul || 1), from, col: from === G.ship ? w.col : (gunId === 'rail' ? '#7fe0ff' : '#ff4f6d'), rail: gunId === 'rail' });
  if (from === G.ship) AU.play(gunId); else if (dist3(from, G.ship) < 2500) AU.play('elaser');
}
function launchMissile(from, tgt) {
  const f = fwdOf(from), v = vmad(V3(from), f, 60);
  R.missiles.push({ x: from.x, y: from.y, z: from.z, vx: v[0], vy: v[1], vz: v[2], f: f.slice(), tgt, from, life: 14, dmg: from === G.ship ? 55 : 30 });
  AU.play('missile');
}
function playerFire(dt) {
  const P = G.ship, S = stats();
  R.fireCd -= dt; R.missileCd -= dt;
  if (R.mode !== 'flight' || P.grounded) return;
  if (R.keys.Space && R.fireCd <= 0) {
    const w = WEAPONS[P.gun];
    R.fireCd = w.rate;
    const fw = fwdOf(P);
    let aim = fw;
    const T = targetState();
    if (T && T.ship) { // gimballed guns lean toward the lead point
      const dd = vsub(P3(T), P3(P)), dist = vlen(dd), tl = dist / w.speed;
      const la = vnorm(vmad(dd, vsub(V3(T), V3(P)), tl));
      if (vangle(la, fw) < 0.3 && dist < w.speed * w.life) aim = la;
    }
    for (let i = 0; i < S.guns; i++) fireBolt(P, aim, P.gun, 1, (i - (S.guns - 1) / 2) * 6);
  }
  if (R.keys.KeyF && R.missileCd <= 0 && G.upg.missile && P.missiles > 0) {
    const T = targetState();
    if (T && T.ship) { R.missileCd = 0.8; P.missiles--; launchMissile(P, T.ship); }
    else if (R.missileCd < -0.5) { msg('Missiles need a ship target (T or R).', 'warn'); R.missileCd = 1.5; }
  }
}
function weaponsStep(dt) {
  const P = G.ship, sys = curSys();
  for (const b of R.bolts) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt;
    if (b.life <= 0) continue;
    const targets = [P].concat(R.ships);
    for (const t of targets) {
      if (t === b.from || t.dead) continue;
      if (b.from !== P && t !== P && !hostile(b.from, t)) continue;
      if (b.from === P && t.side === 'P') continue;
      const rad = (t.kind && ENEMY[t.kind].big) ? 45 : 22;
      const e = vsub(P3(t), P3(b)), rvv = vsub(V3(b), V3(t)), rv2 = vdot(rvv, rvv);
      const tt = rv2 > 0 ? clamp(vdot(e, rvv) / rv2, -dt, 0) : 0;
      const c = vsub(vmad(P3(b), rvv, tt), P3(t));
      if (vdot(c, c) < rad * rad) {
        b.life = 0;
        if (t === P) damagePlayer(b.dmg); else damageShip(t, b.dmg, b.from);
        spark(P3(b), V3(t), b.col, 5);
        break;
      }
    }
    if (b.life > 0) for (const rk of R.rocks) {
      if (dist3(b, rk) < rk.rad) { b.life = 0; spark(P3(b), [0, 0, 0], '#c8a878', 4); if (b.from === P) mineRock(rk, b.dmg); break; }
    }
    if (b.life > 0 && sys.kind === 'planet' && vlen(P3(b)) < sys.R) b.life = 0;
  }
  R.bolts = R.bolts.filter(b => b.life > 0);
  for (const m of R.missiles) {
    m.life -= dt;
    const t = m.tgt;
    if (t && !t.dead) {
      const dd = vsub(P3(t), P3(m)), d = vlen(dd), rv = vsub(V3(m), V3(t));
      const tl = d / Math.max(80, vlen(rv));
      m.f = turnToward(m.f, vnorm(vmad(dd, rv, -tl * 0.6)), 4 * dt);
      if (d < 30) { m.life = 0; if (t === P) damagePlayer(m.dmg); else damageShip(t, m.dmg, m.from); explode(P3(m), V3(t), 0.6); }
    }
    setV(m, vmad(V3(m), m.f, 140 * dt)); setP(m, vmad(P3(m), V3(m), dt));
    if (Math.random() < 0.6) R.parts.push({ x: m.x, y: m.y, z: m.z, vx: m.vx * 0.9, vy: m.vy * 0.9, vz: m.vz * 0.9, life: 0.5, max: 0.5, col: '#c8c8c8', sz: 1 });
  }
  R.missiles = R.missiles.filter(m => m.life > 0);
  for (const p of R.pods) {
    setV(p, vmad(V3(p), gravAt(sys, P3(p)), dt)); setP(p, vmad(P3(p), V3(p), dt)); p.life -= dt;
    if (dist3(p, P) < 90 && relv3(p, P) < 80) scoopPod(p);
  }
  R.pods = R.pods.filter(p => p.life > 0);
}
function scoopPod(p) {
  p.life = 0;
  if (p.cr) { addCr(p.cr); return; }
  const space = stats().cargoMax - cargoUsed();
  const n = Math.min(space, p.t);
  if (n <= 0) { msg('Cargo hold full: pod lost.', 'bad'); return; }
  giveCargo(p.comm, n); AU.play('coin'); msg('Scooped ' + n + ' t ' + COMM[p.comm].name, 'good');
}
function podAt(p, v, extra) { return Object.assign({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2] }, extra); }
function mineRock(rk, dmg) {
  rk.hp -= dmg;
  if (rk.hp <= 0) {
    rk.hp = 60; rk.rad *= 0.75;
    for (let i = 0; i < 2; i++) R.pods.push(podAt(vmad(P3(rk), rand3(), rk.rad * 0.5), vmul(rand3(), 8), { life: 240, comm: Math.random() < 0.08 ? 'relic' : 'ore', t: 1 }));
    explode(P3(rk), [0, 0, 0], 0.4);
    if (rk.rad < 25) R.rocks = R.rocks.filter(r => r !== rk);
  }
}
function damagePlayer(n, heat) {
  const P = G.ship;
  if (n <= 0 || R.mode === 'dead') return;
  if (!heat) {
    P.shT = 0;
    const s = Math.min(P.sh, n); P.sh -= s; n -= s;
    if (s > 0) AU.play('shield');
    R.cam.shake = Math.max(R.cam.shake, 2 + n * 0.1);
  }
  if (n > 0) { P.hp -= n; if (!heat) AU.play('hit'); }
  R.lastHit = performance.now();
}
function damageShip(t, n, from) {
  t.shT = 0;
  const s = Math.min(t.sh, n); t.sh -= s; t.hp -= (n - s);
  if (from === G.ship && t.side === 'N' && !t.retreat) {
    t.side = 'E'; addRep(t.faction in G.rep ? t.faction : 'concord', -6); msg(t.name + ' is now hostile!', 'bad');
  }
  if (t.hp <= 0 && !t.dead) killShip(t, from);
}
function killShip(t, from) {
  t.dead = true;
  explode(P3(t), V3(t), ENEMY[t.kind].big ? 2.5 : 1);
  AU.play('boom');
  if (from === G.ship) {
    G.stats.kills++;
    const b = ENEMY[t.kind].bounty;
    if (b && t.side === 'E') { const p = Math.round(b * (0.8 + Math.random() * 0.4)); R.pods.push(podAt(P3(t), V3(t), { life: 180, cr: p })); }
    if (Math.random() < 0.35) R.pods.push(podAt(vmad(P3(t), rand3(), 20), vmad(V3(t), rand3(), 5), { life: 180, comm: pick(Math.random, ['arms', 'elec', 'stims', 'alloy', 'med']), t: 1 + Math.floor(Math.random() * 3) }));
    if (t.faction === 'clans' || t.faction === 'combine' || t.faction === 'concord') { if (!t.group || !R.groups[t.group] || !R.groups[t.group].story) addRep(t.faction, -3); }
  }
  if (R.target && R.target.ref === t) { R.target = null; const nx = R.ships.find(s => !s.dead && s.side === 'E'); if (nx) R.target = { kind: 'ship', ref: nx }; else autoTarget(); }
  if (t.group && R.groups[t.group]) {
    const g = R.groups[t.group]; g.alive--;
    if (g.alive <= 0 && !g.cleared) { g.cleared = true; groupCleared(g); }
  }
}
function groupCleared(g) {
  if (g.onClear) g.onClear();
  if (g.side === 'E') msg('Area clear.', 'good');
}

// ---------- particles ----------
function part(p, v, life, max, col, sz, ring) { R.parts.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], life, max, col, sz, ring }); }
function emitExhaust(s, mode, lvl, rev) {
  const d = jitter3(vmul(fwdOf(s), rev ? 1 : -1), 0.15);
  const sp = mode === 'jet' ? 60 : mode === 'pulse' ? 40 : 90;
  const col = mode === 'jet' ? pick(Math.random, ['#ffd166', '#ff9a3a', '#ffffff']) : mode === 'pulse' ? pick(Math.random, ['#7fe0ff', '#bfefff']) : pick(Math.random, ['#d68cff', '#ff7aff', '#ffffff']);
  const back = s === G.ship ? 10 : 8;
  part(vmad(P3(s), d, back), vmad(V3(s), d, sp * (0.5 + lvl)), 0.35 + Math.random() * 0.3, 0.6, col, mode === 'pulse' ? 2 : 1, mode === 'pulse' && R.eng.pulse > 0.7);
}
function spark(p, v, col, n) { for (let i = 0; i < n; i++) part(p, vmad(v, rand3(), 20 + Math.random() * 80), 0.3, 0.3, col, 1); }
function explode(p, v, k) {
  for (let i = 0; i < 40 * k; i++) part(p, vmad(v, rand3(), Math.random() * 160 * k), 0.6 + Math.random() * 0.9, 1.5, pick(Math.random, ['#ffffff', '#ffd166', '#ff9a3a', '#ff4f6d', '#5a4a4a']), Math.random() < 0.3 ? 2 : 1);
  if (vlen(vsub(p, P3(G.ship))) < 3000) R.cam.shake = Math.max(R.cam.shake, 5 * k);
}
function updateParticles(dt) {
  for (const p of R.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt; }
  R.parts = R.parts.filter(p => p.life > 0);
  if (R.parts.length > 1500) R.parts.splice(0, R.parts.length - 1500);
  R.eng.pulse = (R.eng.pulse + dt * 4) % 1;
  R.cam.shake *= Math.pow(0.02, dt);
}

// ---------- proximity prompts ----------
function checkProximity() {
  const P = G.ship, s = curSys();
  R.prompt = null; R.near = null;
  if (R.auto) { R.prompt = { text: 'Docking computer engaged. [L] cancel', act: () => { R.auto = null; } }; return; }
  let best = null, bd = Infinity;
  for (const l of s.locs) {
    const st = locState(l), d = dist3(st, P);
    if (d < bd) { bd = d; best = { l, st, d, rv: relv3(P, st) }; }
  }
  if (!best) return;
  R.near = best;
  const { l, d, rv } = best;
  if (l.type === 'port') {
    const up = vnorm(P3(P)), arc = vangle(up, l.u) * s.R;
    if (P.grounded && arc < 300) {
      if (vlen(V3(P)) < 3) R.prompt = { text: '[L] Land at ' + l.name, act: () => doDock(l) };
      else R.prompt = { text: 'Slow down to land at ' + l.name };
    } else if (arc < 3000 && altitude() < 3000) {
      const dh = vnorm(vmad(l.u, up, -vdot(l.u, up)));
      const brg = compass(Math.atan2(vdot(dh, eastAt(up)), vdot(dh, northAt(up))) * 180 / PI);
      R.prompt = { text: l.name + ': pad ' + fmtDist(arc) + ' ' + brg + '. Touch down gently.' };
    }
    return;
  }
  if (l.type === 'gate') {
    if (d < 800 && rv < 80) R.prompt = { text: '[L] Activate ' + l.name, act: () => openGate(l) };
    else if (d < 3000) R.prompt = { text: l.name + ': close within 800 m, relative speed under 80 m/s (now ' + fmtSpd(rv) + ')' };
    if (d < 2000 && side('readings') === 0 && !flag('gate_' + G.sys)) { setFlag('gate_' + G.sys); msg('Gate reading logged: ' + l.name, 'good'); }
    return;
  }
  const rad = l.type === 'station' ? 350 : 500, vmax = l.type === 'station' ? 12 : 15;
  if (d < rad && rv < vmax) R.prompt = { text: '[L] Dock with ' + l.name, act: () => tryDock(l) };
  else if (d < 5000 && G.upg.dock && rv < 200 && R.target && R.target.id === l.id) R.prompt = { text: '[L] Engage docking computer: ' + l.name, act: () => { R.auto = true; R.sas = null; } };
  else if (d < 3000) R.prompt = { text: l.name + ': ' + fmtDist(d) + ' • rel ' + fmtSpd(rv) + ' (dock: < ' + rad + ' m, < ' + vmax + ' m/s)' };
}
function tryDock(l) {
  if (R.hostNear) { msg('Cannot dock with hostiles nearby!', 'bad'); return; }
  if (l.type === 'wreck' && !flag('dronesDead')) { msg('The drones are still active.', 'bad'); return; }
  if (l.type === 'wreck' && G.stage > 11) { msg('The Halcyon is silent. Nothing more to find here.', 'dim'); return; }
  if (l.type === 'relay' && G.stage !== 14) { msg(G.stage < 14 ? 'Combine guns cover the Core.' : 'The Choir hums peacefully.', 'dim'); return; }
  doDock(l);
}

// ---------- story ticking ----------
function storyTick(dt) {
  const P = G.ship, s = curSys(), alt = altitude();
  // stage 1: reach orbit
  if (G.stage === 1 && G.sys === 'veyra' && R.el && !P.grounded && R.el.pe - s.R > 75000 && R.el.e < 1) {
    setStage(2); G.hints.orbit = true; queueDialog('oki_orbit');
  }
  // stage 7: ambush above Kessan
  if (G.stage === 7 && G.sys === 'kessan' && alt > 55000 && !R.groups.ambush) {
    spawnGroup('ambush', ['dart', 'dart', 'wasp', 'dart'], { faction: 'clans', dist: 3500, onClear: () => { if (G.stage === 7) { setFlag('rookFight'); setStage(8); } } });
    R.groups.ambush.story = true;
    msg('Clan raiders dropping in on you!', 'bad');
  }
  if (G.stage === 7 && R.groups.ambush && !R.groups.ambush.hailed) {
    const g = R.groups.ambush; g.t += dt;
    if (g.total - g.alive >= 2 || P.hp < stats().maxHp * 0.6 || g.t > 45) { g.hailed = true; queueDialog('rook_hail'); }
  }
  // stage 11: halcyon drones
  if (G.stage === 11 && G.sys === 'halcyon' && !R.groups.drones && !flag('dronesDead')) {
    const st = locState(LOCS.halcyon_wreck);
    spawnGroup('drones', ['warden', 'warden', 'warden', 'warden'], { faction: 'combine', at: st, dist: 1200, spread: true, onClear: () => { setFlag('dronesDead'); msg('Drones destroyed. Dock with the Halcyon.', 'good'); } });
    R.groups.drones.story = true;
  }
  // stage 13: final battle
  if (G.stage === 13 && G.sys === 'choir' && !R.groups.final && !flag('finalWon')) startFinale();
  // pell side quest
  if (G.sys === 'driftrock' && side('pell') === 0 && !R.groups.pell && Math.hypot(P.x - 10000, P.y - 4000, P.z) < 9000) {
    spawnGroup('pell', ['dart', 'brute', 'dart', 'wasp'], { faction: 'raiders', at: { x: 10000, y: 4000, z: 0, vx: 0, vy: 0, vz: 0 }, dist: 1500, onClear: () => { setSide('pell', 1); msg("Raiders cleared. Return to Old Pell.", 'good'); } });
  }
  // gate readings complete
  if (side('readings') === 0 && ['veyra', 'kessan', 'thule', 'ashfall'].every(x => flag('gate_' + x))) { setSide('readings', 1); msg('All four gate readings logged. Return to Dr. Lisk at Aurora Ring.', 'good'); }
  // bounties
  for (const m of G.missions) {
    if (m.type !== 'bounty' || m.sys !== G.sys || R.groups[m.id]) continue;
    const st = locState(LOCS[m.near]);
    if (dist3(P, st) < 60000 && !P.grounded && alt > (s.atmTop || 0)) {
      const kinds = ['dart', 'dart', 'brute', 'wasp', 'dart'].slice(0, m.size);
      spawnGroup(m.id, kinds, { faction: 'raiders', dist: 3500, onClear: () => completeMission(m) });
      msg('Bounty target sighted: ' + m.title, 'warn');
    }
  }
}
function startFinale() {
  const route = flag('route') || 'clans';
  const core = locState(LOCS.choir_core);
  setFlag('tap');
  let enemies, allies, ef, af, names;
  if (route === 'combine') {
    enemies = ['dart', 'brute', 'wasp', 'dart', 'ilsa']; ef = 'clans'; allies = ['warden', 'warden', 'warden']; af = 'combine';
    names = ['Clan Dart', 'Clan Brute', 'Clan Wasp', 'Rook’s Dart', 'Ilsa (Wren II)'];
  } else {
    enemies = ['warden', 'warden', 'brute', 'wasp', 'warden', 'bastion']; ef = 'combine';
    allies = route === 'concord' ? ['patrol', 'patrol', 'patrol', 'ilsa'] : ['dart', 'brute', 'dart', 'ilsa']; af = route;
  }
  spawnGroup('final', enemies, { faction: ef, at: core, dist: 4000, spread: true, names, hpMul: 1.1, onClear: () => { setFlag('finalWon'); setFlag('tapDown'); setStage(14); msg('The battle is won. Dock with the Choir Core.', 'good'); } });
  R.groups.final.story = true;
  const ag = spawnGroup('allies', allies, { faction: af, side: 'P', dist: 600 });
  void ag;
  for (const s of R.ships) if (s.kind === 'ilsa') { s.name = route === 'combine' ? 'Ilsa (Wren II)' : 'Ilsa (Wren II)'; }
  msg(route === 'combine' ? 'Clan ships around the Choir. Arbeth’s drones are with you.' : 'The Combine tap station and its guards. Your allies are with you!', 'warn');
}

// ---------- random encounters ----------
function encounterTick(dt, warp) {
  const P = G.ship, s = curSys();
  if (P.grounded || R.hostNear || G.stage < 3) return;
  if (s.kind === 'planet' && altitude() < s.atmTop) return;
  R.encT += dt * (warp > 1 ? 1.5 : 1);
  if (R.encT < R.encNext) return;
  R.encT = 0; R.encNext = 110 + Math.random() * 180;
  if (Math.random() > s.danger + 0.1) return;
  // protected space near Concord stations
  if (s.faction === 'concord') for (const l of s.locs) { if (l.type === 'station') { const st = locState(l); if (dist3(st, P) < 40000) return; } }
  if (G.rep.concord <= -40 && s.faction === 'concord') {
    spawnGroup('pol' + G.time, ['patrol', 'patrol'], { faction: 'concord', dist: 4000 });
    msg('Concord patrol: "Pilot, you are wanted. Power down."', 'bad'); return;
  }
  const lvl = Math.min(4, 1 + Math.floor(G.stage / 4) + (Math.random() < s.danger ? 1 : 0));
  const kinds = ['dart', 'dart', 'wasp', 'brute'].slice(0, lvl);
  spawnGroup('enc' + Math.floor(G.time), kinds, { faction: 'raiders', dist: 4000 });
  msg('Raiders on an intercept course!', 'bad');
}

// ---------- gates & warp ----------
function jumpTo(sysId, how) {
  const P = G.ship;
  R.transit = { t: 0, dur: how === 'gate' ? 1.6 : 2.4, how, to: sysId };
  R.mode = 'transit'; AU.play('warp');
  closeScreen();
}
function finishTransit() {
  const tr = R.transit; R.transit = null;
  const from = G.sys;
  enterSystem(tr.to);
  const s = curSys(), P = G.ship;
  if (s.kind === 'planet') {
    const gate = s.locs.find(l => l.type === 'gate'), st = locState(gate);
    const vd = vnorm(V3(st));
    const back = tr.how === 'gate' ? 1500 : 25000;
    setP(P, vmad(P3(st), vd, -back)); setV(P, V3(st));
    if (tr.how !== 'gate') { const r = vlen(P3(P)), v = Math.sqrt(s.mu / r); setV(P, vmul(vnorm(vcross(s.pl.n, P3(P))), v)); }
    P.hd = vnorm(V3(P)); P.pitch = 0; fixHd(P);
  } else {
    const a = Math.random() * TAU;
    setP(P, [Math.cos(a) * 7000, Math.sin(a) * 7000, 0]); setV(P, [0, 0, 0]);
    P.hd = [-Math.cos(a), -Math.sin(a), 0]; P.pitch = 0;
  }
  P.grounded = false; P.pr = P.yr = 0; R.cam.hd = null;
  G.stats.jumps++;
  R.mode = 'flight';
  msg('Arrived: ' + s.name, 'warn');
  onArrive(tr.to, from);
  autoTarget();
  if (R.dlgQueue.length) runDialogQueue();
}
function warpCheck() {
  const s = curSys();
  if (!G.upg.warp) return 'No warp drive installed. Dr. Lisk at Aurora Ring might help, or buy one at an outfitter.';
  if (G.ship.cells < 1) return 'No warp cells. Buy them at any station with an outfitter.';
  if (R.hostNear) return 'Cannot fold space with hostiles nearby.';
  if (G.ship.grounded || G.docked) return 'Launch first.';
  if (s.kind === 'planet' && altitude() < 300000) return 'Too deep in the gravity well. Climb above 300 km.';
  return null;
}
