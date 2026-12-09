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
    ship: { hull: 'wren', x: 0, y: 0, vx: 0, vy: 0, ang: 0, av: 0, hp: 100, sh: 50, fuel: 150, heat: 0, cells: 0, missiles: 0, gun: 'laser', grounded: true, shT: 9 },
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
  if (l.type === 'port') { const r = s.R + l.elev; return { x: r * Math.cos(l.theta), y: r * Math.sin(l.theta), vx: 0, vy: 0 }; }
  if (s.kind === 'deep') return { x: l.x, y: l.y, vx: 0, vy: 0 };
  const a = l.phase - l.w * t, r = l.r, v = r * l.w;
  return { x: r * Math.cos(a), y: r * Math.sin(a), vx: v * Math.sin(a), vy: -v * Math.cos(a) };
}
function placeAtLoc(l) {
  const P = G.ship, s = SYSTEMS[l.sys];
  G.sys = l.sys;
  const st = locState(l);
  if (l.type === 'port') {
    const r = s.R + l.elev + 4;
    P.x = r * Math.cos(l.theta); P.y = r * Math.sin(l.theta); P.vx = 0; P.vy = 0; P.ang = l.theta; P.grounded = true;
  } else {
    const d = Math.hypot(st.x, st.y) || 1;
    const off = l.type === 'gate' ? 900 : 300;
    const ux = s.kind === 'deep' ? 1 : st.x / d, uy = s.kind === 'deep' ? 0 : st.y / d;
    P.x = st.x + ux * off; P.y = st.y + uy * off; P.vx = st.vx; P.vy = st.vy;
    P.ang = s.kind === 'deep' ? 0 : Math.atan2(uy, ux); P.grounded = false;
  }
  P.av = 0;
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
function pickEngine(f) {
  const a = hullDef().acc;
  if (R.eng.force) return R.eng.force;
  let best = 'jet', bv = -1;
  for (const m of ['jet', 'pulse', 'space']) { const v = f[m] * a[m] * (m === 'pulse' ? 0.97 : 1); if (v > bv + 0.01) { bv = v; best = m; } }
  return best;
}
function altitude() {
  const s = curSys(), P = G.ship;
  if (s.kind !== 'planet') return Infinity;
  return Math.hypot(P.x, P.y) - s.R;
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
  // side quests / missions as fallback
  if (!id) { const m = G.missions[0]; if (m) id = m.to || m.near; }
  if (!id) return null;
  if (SYSTEMS[id]) { // a system: route there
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
  if (T.kind === 'ship') { const s = T.ref; if (!s || s.dead) { R.target = null; return null; } return { x: s.x, y: s.y, vx: s.vx, vy: s.vy, name: s.name, ship: s }; }
  return null;
}
function cycleTarget(hostileOnly) {
  const P = G.ship, list = [];
  for (const s of R.ships) if (!s.dead && (!hostileOnly || s.side === 'E')) list.push({ kind: 'ship', ref: s, d: Math.hypot(s.x - P.x, s.y - P.y) });
  if (!hostileOnly) for (const l of curSys().locs) { const st = locState(l); list.push({ kind: 'loc', id: l.id, d: Math.hypot(st.x - P.x, st.y - P.y) }); }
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
  R.el = null; R.ca = null; R.xfer = null;
  if (s.kind !== 'planet' || P.grounded) return;
  const el = orbitElements(P.x, P.y, P.vx, P.vy, s.mu);
  R.el = el;
  const T = targetState();
  if (!T || el.degenerate) return;
  // closest approach over the next orbit
  const horizon = el.e < 1 ? Math.min(el.period * 1.05, 6 * 3600) : 3 * 3600;
  const N = 240, l = T.loc;
  const tState = (dt) => {
    if (l) return locState(l, G.time + dt);
    const tel = orbitElements(T.x, T.y, T.vx, T.vy, s.mu); return propagateEl(tel, dt);
  };
  let best = Infinity, bt = 0;
  for (let i = 1; i <= N; i++) {
    const dt = horizon * i / N, a = propagateEl(el, dt), b = tState(dt);
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < best) { best = d; bt = dt; }
  }
  const step = horizon / N;
  for (let i = -20; i <= 20; i++) {
    const dt = bt + step * i / 20; if (dt <= 0) continue;
    const a = propagateEl(el, dt), b = tState(dt), d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < best) { best = d; bt = dt; }
  }
  const a = propagateEl(el, bt), b = tState(bt);
  R.ca = { d: best, t: bt, px: a.x, py: a.y, tx: b.x, ty: b.y, rv: Math.hypot(a.vx - b.vx, a.vy - b.vy) };
  // Hohmann transfer helper (for near-circular orbits)
  if (l && l.type !== 'port' && el.e < 0.12 && el.dir < 0) {
    const r1 = el.a, r2 = l.r, mu = s.mu;
    if (Math.abs(r2 - r1) > 5000) {
      const w1 = Math.sqrt(mu / (r1 * r1 * r1)), w2 = l.w;
      const tt = PI * Math.sqrt(Math.pow((r1 + r2) / 2, 3) / mu);
      const phiReq = wrap2pi(PI - w2 * tt);
      const phi0 = wrap2pi(Math.atan2(P.y, P.x) - Math.atan2(T.y, T.x)); // target ahead (clockwise)
      const dphi = w2 - w1;
      const wait = wrap2pi((phiReq - phi0) * Math.sign(dphi)) / Math.abs(dphi);
      const dv = Math.sqrt(mu / r1) * (Math.sqrt(2 * r2 / (r1 + r2)) - 1);
      R.xfer = { wait, dv, tt, synodic: TAU / Math.abs(dphi) };
    }
  }
}

// ---------- spawning ----------
let SHIP_ID = 1;
function spawnShip(kind, opts) {
  const d = ENEMY[kind];
  const s = Object.assign({
    id: SHIP_ID++, kind, name: d.name, hp: d.hp, maxHp: d.hp, sh: d.sh, maxSh: d.sh, x: 0, y: 0, vx: 0, vy: 0, ang: 0, av: 0,
    cd: Math.random(), mcd: 3 + Math.random() * 4, missiles: d.missiles || 0, side: 'E', faction: 'raiders', group: null, shT: 9, strafe: Math.random() < 0.5 ? 1 : -1, thrusting: 0
  }, opts || {});
  if (s.hpMul) { s.hp *= s.hpMul; s.maxHp = s.hp; }
  R.ships.push(s);
  if (s.group) { const g = R.groups[s.group]; if (g) { g.alive++; g.total++; } }
  return s;
}
function spawnGroup(id, list, opts) {
  // list: [kind,...]; places around the player (or opts.at)
  const P = G.ship;
  R.groups[id] = { id, alive: 0, total: 0, t: 0, onClear: opts.onClear, side: opts.side || 'E' };
  const cx = opts.at ? opts.at.x : P.x, cy = opts.at ? opts.at.y : P.y;
  const vx = opts.at ? opts.at.vx : P.vx, vy = opts.at ? opts.at.vy : P.vy;
  const dist = opts.dist || 3500, a0 = Math.random() * TAU;
  list.forEach((k, i) => {
    const a = a0 + (i - list.length / 2) * 0.35 + (opts.spread ? i * TAU / list.length : 0);
    const r = dist + (Math.random() - 0.5) * 800;
    spawnShip(k, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: vx + (Math.random() - 0.5) * 20, vy: vy + (Math.random() - 0.5) * 20, ang: a + PI, side: opts.side || 'E', faction: opts.faction || 'raiders', group: id, name: opts.names ? opts.names[i] || ENEMY[k].name : ENEMY[k].name, hpMul: opts.hpMul });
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
    R.rocks.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, rad: 40 + r() * 160, hp: 60, rot: r() * TAU, spin: (r() - 0.5) * 0.2, seed: Math.floor(r() * 1e9) });
  }
}
function enterSystem(sysId) {
  G.sys = sysId;
  R.ships = []; R.bolts = []; R.missiles = []; R.pods = []; R.parts = []; R.groups = {};
  spawnRocks(curSys());
  R.encT = 0; R.encNext = 100 + Math.random() * 150; R.warpIdx = 0;
  autoTarget();
  // ambient traffic
  const s = curSys();
  if (s.kind === 'planet') {
    for (let i = 0; i < 2; i++) {
      const l = pick(Math.random, s.locs.filter(l => l.type === 'station')); if (!l) break;
      const st = locState(l); const a = Math.random() * TAU;
      spawnShip('trader', { x: st.x + Math.cos(a) * 4000, y: st.y + Math.sin(a) * 4000, vx: st.vx, vy: st.vy, side: 'N', faction: s.faction, name: pick(Math.random, ['Freighter Sundog', 'Hauler Mulberry', 'Barge Quiet Joy', 'Tender Vashti', 'Freighter Old Rope']) });
    }
  }
}

// ---------- docking / undocking ----------
function canDockFaction(l) { return !(l.faction && G.rep[l.faction] !== undefined && G.rep[l.faction] <= -40); }
function doDock(l) {
  if (!canDockFaction(l)) { msg(l.name + ': docking denied. Your standing with the ' + FACTIONS[l.faction].short + ' is too low.', 'bad'); return; }
  G.docked = l.id; G.lastDock = l.id; R.auto = null; R.wasHigh = false; R.sas = null; R.warpIdx = 0;
  const P = G.ship; P.vx = P.vy = 0; P.av = 0; P.heat = 0;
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
  if (l.type !== 'port') { const st = locState(l); const P = G.ship; const d = Math.hypot(P.x - st.x, P.y - st.y); void d; }
  G.stats.launches++;
  R.mode = 'flight'; R.eng.force = null; R.warpIdx = 0; R.sas = null;
  if (!R.ships.length) enterSystem(G.sys);
  autoTarget(); closeScreen();
  if (l.type !== 'port' && R.target && R.target.id === l.id) R.target = null, autoTarget();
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
  const P = G.ship, s = curSys(), S = stats();
  if (R.warpIdx > maxWarpIdx()) { R.warpIdx = maxWarpIdx(); }
  const thrustKeys = R.keys.KeyW || R.keys.KeyS || R.keys.KeyQ || R.keys.KeyE || R.auto;
  if (thrustKeys && R.warpIdx > 2) R.warpIdx = 2;
  const warp = WARPS[R.warpIdx];
  const simDt = dtReal * warp;
  const rails = warp >= 10;

  if (rails) {
    railsStep(simDt);
  } else {
    const n = Math.max(1, Math.ceil(simDt / 0.02));
    const h = simDt / n;
    for (let i = 0; i < n; i++) { playerStep(h, S); for (const sh of R.ships) aiStep(sh, h); weaponsStep(h); G.time += h; }
  }
  if (rails) G.time += simDt;
  // shields regen
  P.shT += dtReal;
  if (P.shT > 3 && P.sh < S.maxSh) P.sh = Math.min(S.maxSh, P.sh + S.shRegen * dtReal);
  P.hp = Math.min(P.hp, S.maxHp);
  for (const sh of R.ships) { sh.shT += dtReal; if (sh.shT > 4 && sh.sh < sh.maxSh) sh.sh = Math.min(sh.maxSh, sh.sh + 4 * dtReal); }
  // cleanup
  R.ships = R.ships.filter(sh => !sh.dead && !(sh.retreat && Math.hypot(sh.x - P.x, sh.y - P.y) > 25000) && Math.hypot(sh.x - P.x, sh.y - P.y) < 120000);
  R.hostNear = R.ships.some(sh => sh.side === 'E' && Math.hypot(sh.x - P.x, sh.y - P.y) < 30000);
  if (R.hostNear) R.combatT = 4; else R.combatT = Math.max(0, R.combatT - dtReal);
  updateParticles(dtReal);
  // analysis
  R.caT -= dtReal;
  if (R.caT <= 0) { analyzeOrbit(); R.caT = 0.25; }
  checkProximity();
  storyTick(dtReal);
  encounterTick(dtReal, warp);
  if (P.hp <= 0) playerDied();
}
function railsStep(dt) {
  const P = G.ship, s = curSys();
  if (s.kind !== 'planet') {
    P.x += P.vx * dt; P.y += P.vy * dt;
    for (const sh of R.ships) { sh.x += sh.vx * dt; sh.y += sh.vy * dt; }
    return;
  }
  const el = orbitElements(P.x, P.y, P.vx, P.vy, s.mu);
  const chunk = el.e < 1 ? el.period / 60 : 60;
  let left = dt, cur = el;
  while (left > 0) {
    const h = Math.min(left, chunk);
    const st = propagateEl(cur, h);
    P.x = st.x; P.y = st.y; P.vx = st.vx; P.vy = st.vy;
    left -= h;
    if (Math.hypot(P.x, P.y) - s.R < s.atmTop) { R.warpIdx = 2; msg('Entering atmosphere: time warp reduced.', 'warn'); break; }
    cur = orbitElements(P.x, P.y, P.vx, P.vy, s.mu);
  }
  for (const sh of R.ships) {
    const e2 = orbitElements(sh.x, sh.y, sh.vx, sh.vy, s.mu);
    if (e2.degenerate) continue;
    const st = propagateEl(e2, dt - left); sh.x = st.x; sh.y = st.y; sh.vx = st.vx; sh.vy = st.vy;
  }
  P.av = 0;
}
function gravAt(s, x, y) {
  if (s.kind !== 'planet') return [0, 0];
  const r2 = x * x + y * y, r = Math.sqrt(r2), k = -s.mu / (r2 * r);
  return [k * x, k * y];
}
function steerAngle(P, ta, rate, dt) {
  const err = wrapAng(ta - P.ang);
  P.av = clamp(err * 7, -rate, rate);
}
function playerStep(dt, S) {
  const P = G.ship, s = curSys(), k = R.keys;
  const prec = k.ShiftLeft || k.ShiftRight;
  const rate = S.rot * (prec ? 0.35 : 1);
  const r = Math.hypot(P.x, P.y);
  const alt = s.kind === 'planet' ? r - s.R : Infinity;
  const rho = s.kind === 'planet' ? rhoAt(s, alt) : 0;
  const f = engineFactors(rho);
  const mode = pickEngine(f);
  R.eng.mode = mode; R.eng.avail = f;
  const accBase = hullDef().acc[mode] * S.accMul * (hullDef().mass / shipMass());
  const avail = f[mode];
  // rotation
  let rotIn = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0);
  let thrust = 0, strafe = 0;
  if (R.auto) {
    const a = autopilot(dt, accBase * avail);
    if (a) { thrust = a.thrust; }
  } else if (rotIn) { P.av = rotIn * rate; if (!prec) R.sas = R.sas === 'hold' ? null : R.sas; }
  else if (R.sas) {
    const ta = sasAngle(R.sas);
    if (ta !== null) steerAngle(P, ta, rate, dt); else R.sas = null;
  } else P.av *= Math.pow(0.0005, dt);
  if (rotIn && R.sas && R.sas !== 'hold') R.sas = null;
  P.ang = wrapAng(P.ang + P.av * dt);
  if (!R.auto) {
    if (k.KeyW) thrust = prec ? 0.25 : 1;
    else if (k.KeyS) thrust = prec ? -0.1 : -0.35;
    strafe = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
  }
  let ax = 0, ay = 0, lvl = 0;
  if (thrust && P.fuel > 0) {
    const a = accBase * avail * thrust;
    ax += Math.cos(P.ang) * a; ay += Math.sin(P.ang) * a;
    lvl = Math.abs(thrust) * avail;
    P.fuel = Math.max(0, P.fuel - FUEL_USE[mode] * Math.abs(thrust) * dt * (avail > 0 ? 1 : 0));
  }
  if (strafe && P.fuel > 0) {
    const a = 3.2 * (hullDef().mass / shipMass()) * (prec ? 0.3 : 1);
    ax += Math.cos(P.ang + PI / 2) * a * strafe; ay += Math.sin(P.ang + PI / 2) * a * strafe;
    P.fuel = Math.max(0, P.fuel - 0.02 * dt);
  }
  R.eng.level = lvl; R.eng.thrust = thrust;
  // gravity
  const [gx, gy] = gravAt(s, P.x, P.y);
  ax += gx; ay += gy;
  // drag
  if (rho > 0) {
    const v = Math.hypot(P.vx, P.vy);
    const kd = 0.5 * rho * v * hullDef().cd / (shipMass() * 1000);
    ax -= kd * P.vx; ay -= kd * P.vy;
    // heating
    const q = rho * v * v * v / 1e8;
    P.heat += (q * 0.08 * S.heatMul - 0.2 * P.heat) * dt;
    if (P.heat > 1) damagePlayer((P.heat - 1) * 12 * dt, true);
  } else P.heat = Math.max(0, P.heat - 0.3 * dt);
  if (P.grounded && thrust <= 0) {
    // sitting on the ground: friction holds the ship
    ax -= gx; ay -= gy; P.vx *= Math.pow(0.02, dt); P.vy *= Math.pow(0.02, dt);
  }
  P.vx += ax * dt; P.vy += ay * dt;
  P.x += P.vx * dt; P.y += P.vy * dt;
  // ground contact
  if (s.kind === 'planet') groundContact(P, s);
  // rock collisions
  for (const rk of R.rocks) {
    const dx = P.x - rk.x, dy = P.y - rk.y, d = Math.hypot(dx, dy);
    if (d < rk.rad + 10) {
      const ux = dx / d, uy = dy / d, vn = P.vx * ux + P.vy * uy;
      if (vn < 0) { P.vx -= 1.6 * vn * ux; P.vy -= 1.6 * vn * uy; if (-vn > 8) { damagePlayer(-vn * 0.8); AU.play('crash'); R.cam.shake = 6; } }
      P.x = rk.x + ux * (rk.rad + 10); P.y = rk.y + uy * (rk.rad + 10);
    }
  }
  if (alt > 20000) R.wasHigh = true;
  // exhaust particles
  if (lvl > 0.05 && Math.random() < 0.9) emitExhaust(P, mode, lvl, thrust < 0);
}
function groundContact(P, s) {
  const r = Math.hypot(P.x, P.y), th = Math.atan2(P.y, P.x);
  const rs = s.R + terrainH(s, th) + 4;
  if (r < rs) {
    const ux = P.x / r, uy = P.y / r;
    const vr = P.vx * ux + P.vy * uy, vt = -P.vx * uy + P.vy * ux;
    if (!P.grounded) {
      const impact = Math.hypot(Math.min(0, vr), vt);
      const tilt = Math.abs(wrapAng(P.ang - th));
      if (impact > 45) { damagePlayer(9999); AU.play('boom'); return; }
      if (impact > 14 || (tilt > 1.0 && impact > 6)) { damagePlayer((impact - 6) * 5 + (tilt > 1 ? 15 : 0)); AU.play('crash'); R.cam.shake = 8; msg('Hard landing!', 'bad'); }
    }
    P.x = ux * rs; P.y = uy * rs;
    const nvr = Math.max(0, vr);
    P.vx = ux * nvr - uy * vt * 0.9; P.vy = uy * nvr + ux * vt * 0.9;
    P.grounded = true;
  } else if (r > rs + 1.5) P.grounded = false;
}
function sasAngle(mode) {
  const P = G.ship;
  const T = targetState();
  switch (mode) {
    case 'pro': return Math.atan2(P.vy - (T && R.sasRel ? T.vy : 0), P.vx - (T && R.sasRel ? T.vx : 0));
    case 'retro': return Math.atan2(P.vy, P.vx) + PI;
    case 'radial': return Math.atan2(P.y, P.x);
    case 'target': {
      if (!T) return null;
      if (T.ship) { const w = WEAPONS[P.gun], d = Math.hypot(T.x - P.x, T.y - P.y), tl = d / w.speed; return Math.atan2(T.y - P.y + (T.vy - P.vy) * tl, T.x - P.x + (T.vx - P.vx) * tl); }
      return Math.atan2(T.y - P.y, T.x - P.x);
    }
    case 'antirel': return T ? Math.atan2(-(P.vy - T.vy), -(P.vx - T.vx)) : null;
    case 'hold': return R.sasHold;
  }
  return null;
}
// docking computer autopilot: approaches target loc and docks
function autopilot(dt, acc) {
  const P = G.ship, T = targetState();
  if (!T || !T.loc) { R.auto = null; return null; }
  const dx = T.x - P.x, dy = T.y - P.y, d = Math.hypot(dx, dy);
  const rvx = P.vx - T.vx, rvy = P.vy - T.vy;
  const ux = dx / d, uy = dy / d;
  const want = Math.min(150, Math.sqrt(2 * acc * 0.35 * Math.max(0, d - 120)));
  const ex = ux * want - rvx, ey = uy * want - rvy, em = Math.hypot(ex, ey);
  const rate = stats().rot;
  if (d < 300 && Math.hypot(rvx, rvy) < 6) { R.auto = null; doDock(T.loc); return null; }
  if (em < 1.5) { steerAngle(P, Math.atan2(dy, dx), rate, dt); return { thrust: 0 }; }
  const ta = Math.atan2(ey, ex);
  steerAngle(P, ta, rate, dt);
  const align = Math.abs(wrapAng(ta - P.ang));
  return { thrust: align < 0.25 ? clamp(em / Math.max(acc, 0.1), 0.1, 1) : 0 };
}

// ---------- AI ----------
function sideOf(e) { return e === G.ship ? 'P' : e.side; }
function hostile(a, b) { const A = sideOf(a), B = sideOf(b); if (A === 'N' || B === 'N') return false; return A !== B; }
function aiStep(s, dt) {
  const d = ENEMY[s.kind], sys = curSys();
  // pick a target
  if (!s.tgt || s.tgt.dead || (s.tgt === G.ship && !hostile(s, G.ship)) || Math.random() < dt * 0.3) {
    let best = null, bd = Infinity;
    const cands = [G.ship].concat(R.ships);
    for (const c of cands) { if (c === s || c.dead || !hostile(s, c)) continue; const dd = Math.hypot(c.x - s.x, c.y - s.y); if (dd < bd) { bd = dd; best = c; } }
    s.tgt = best;
  }
  let ax = 0, ay = 0;
  const [gx, gy] = gravAt(sys, s.x, s.y);
  const T = s.tgt;
  s.thrusting = 0;
  if (s.retreat) {
    const P = G.ship, dx = s.x - P.x, dy = s.y - P.y, dd = Math.hypot(dx, dy) || 1;
    steerAngle(s, Math.atan2(dy, dx), d.rot, dt);
    ax += Math.cos(s.ang) * d.acc; ay += Math.sin(s.ang) * d.acc; s.thrusting = 1;
  } else if (T && !(s.kind === 'trader')) {
    const dx = T.x - s.x, dy = T.y - s.y, dist = Math.hypot(dx, dy) || 1;
    const rvx = s.vx - T.vx, rvy = s.vy - T.vy;
    const ux = dx / dist, uy = dy / dist;
    const pref = d.big ? 1400 : 450 + (s.id % 4) * 120;
    const closing = clamp((dist - pref) * 0.2, -d.acc * 6, d.acc * 10);
    const orb = (d.big ? 10 : 55) * s.strafe;
    const wx = ux * closing - uy * orb, wy = uy * closing + ux * orb;
    const ex = wx - rvx, ey = wy - rvy, em = Math.hypot(ex, ey);
    // lead aim
    const bs = WEAPONS[d.gun || 'laser'].speed;
    const tl = dist / bs;
    const aimA = Math.atan2(dy - rvy * tl, dx - rvx * tl);
    if (dist > 2600 || em > 140) {
      const ta = Math.atan2(ey, ex); steerAngle(s, ta, d.rot, dt);
      if (Math.abs(wrapAng(ta - s.ang)) < 0.4) { ax += Math.cos(s.ang) * d.acc; ay += Math.sin(s.ang) * d.acc; s.thrusting = 1; }
    } else {
      steerAngle(s, aimA, d.rot, dt);
      if (em > 2) { const a = Math.min(d.acc * 0.45, em * 2); ax += ex / em * a; ay += ey / em * a; s.thrusting = 0.4; }
      s.cd -= dt;
      if (d.gun && s.cd <= 0 && dist < 1250 && Math.abs(wrapAng(aimA - s.ang)) < 0.14) {
        s.cd = d.rate * (0.8 + Math.random() * 0.5);
        fireBolt(s, s.ang + (Math.random() - 0.5) * 0.12, d.gun, d.dmgMul);
        if (d.big) fireBolt(s, s.ang + 0.3 * (Math.random() - 0.5), d.gun, d.dmgMul);
      }
      s.mcd -= dt;
      if (s.missiles > 0 && s.mcd <= 0 && dist < 3000) { s.mcd = 5 + Math.random() * 5; s.missiles--; launchMissile(s, T); }
    }
  } else {
    // idle: drift; traders hold
    s.av *= 0.98;
  }
  s.ang = wrapAng(s.ang + s.av * dt);
  s.vx += (ax + gx) * dt; s.vy += (ay + gy) * dt;
  s.x += s.vx * dt; s.y += s.vy * dt;
  if (s.thrusting && Math.random() < 0.4) emitExhaust(s, 'space', 0.6, false);
  if (sys.kind === 'planet' && Math.hypot(s.x, s.y) < sys.R + 2000) { s.vx *= 0.9; s.vy *= 0.9; }
}

// ---------- weapons ----------
function fireBolt(from, ang, gunId, dmgMul, off) {
  const w = WEAPONS[gunId];
  let a = ang + (w.spread ? (Math.random() - 0.5) * w.spread * 2 : 0);
  off = off || 0;
  const ox = Math.cos(from.ang + PI / 2) * off, oy = Math.sin(from.ang + PI / 2) * off;
  R.bolts.push({ x: from.x + ox + Math.cos(ang) * 14, y: from.y + oy + Math.sin(ang) * 14, vx: from.vx + Math.cos(a) * w.speed, vy: from.vy + Math.sin(a) * w.speed, life: w.life, dmg: w.dmg * (dmgMul || 1), from, col: from === G.ship ? w.col : (gunId === 'rail' ? '#7fe0ff' : '#ff4f6d'), rail: gunId === 'rail' });
  if (from === G.ship) AU.play(gunId); else if (Math.hypot(from.x - G.ship.x, from.y - G.ship.y) < 2500) AU.play('elaser');
}
function launchMissile(from, tgt) {
  R.missiles.push({ x: from.x, y: from.y, vx: from.vx + Math.cos(from.ang) * 60, vy: from.vy + Math.sin(from.ang) * 60, ang: from.ang, tgt, from, life: 14, dmg: from === G.ship ? 55 : 30 });
  AU.play('missile');
}
function playerFire(dt) {
  const P = G.ship, S = stats();
  R.fireCd -= dt; R.missileCd -= dt;
  if (R.mode !== 'flight' || P.grounded) return;
  if (R.keys.Space && R.fireCd <= 0) {
    const w = WEAPONS[P.gun];
    R.fireCd = w.rate;
    // gimbal assist toward target ship
    let aim = P.ang;
    const T = targetState();
    if (T && T.ship) {
      const dx = T.x - P.x, dy = T.y - P.y, dist = Math.hypot(dx, dy), tl = dist / w.speed;
      const la = Math.atan2(dy + (T.vy - P.vy) * tl, dx + (T.vx - P.vx) * tl);
      if (Math.abs(wrapAng(la - P.ang)) < 0.2 && dist < w.speed * w.life) aim = la;
    }
    for (let i = 0; i < S.guns; i++) {
      fireBolt(P, aim, P.gun, 1, (i - (S.guns - 1) / 2) * 6);
    }
  }
  if (R.keys.KeyF && R.missileCd <= 0 && G.upg.missile && P.missiles > 0) {
    const T = targetState();
    if (T && T.ship) { R.missileCd = 0.8; P.missiles--; launchMissile(P, T.ship); }
    else if (R.missileCd < -0.5) { msg('Missiles need a ship target (T or R).', 'warn'); R.missileCd = 1.5; }
  }
}
function weaponsStep(dt) {
  const P = G.ship;
  for (const b of R.bolts) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0) continue;
    const targets = [P].concat(R.ships);
    for (const t of targets) {
      if (t === b.from || t.dead) continue;
      if (b.from !== P && t !== P && !hostile(b.from, t)) continue;
      if (b.from === P && t.side === 'P') continue;
      const rad = (t.kind && ENEMY[t.kind].big) ? 45 : 22;
      // swept collision
      const ex = t.x - b.x, ey = t.y - b.y;
      const rvx = b.vx - t.vx, rvy = b.vy - t.vy, rv2 = rvx * rvx + rvy * rvy;
      let tt = rv2 > 0 ? clamp((ex * rvx + ey * rvy) / rv2, -dt, 0) : 0;
      const cx = b.x + rvx * tt - t.x, cy = b.y + rvy * tt - t.y;
      if (cx * cx + cy * cy < rad * rad) {
        b.life = 0;
        if (t === P) damagePlayer(b.dmg); else damageShip(t, b.dmg, b.from);
        spark(b.x, b.y, t.vx, t.vy, b.col, 5);
        break;
      }
    }
    if (b.life > 0) for (const rk of R.rocks) {
      if (Math.hypot(b.x - rk.x, b.y - rk.y) < rk.rad) { b.life = 0; spark(b.x, b.y, 0, 0, '#c8a878', 4); if (b.from === P) mineRock(rk, b.dmg); break; }
    }
    if (b.life > 0 && curSys().kind === 'planet' && Math.hypot(b.x, b.y) < curSys().R) b.life = 0;
  }
  R.bolts = R.bolts.filter(b => b.life > 0);
  for (const m of R.missiles) {
    m.life -= dt;
    const t = m.tgt;
    if (t && !t.dead) {
      const dx = t.x - m.x, dy = t.y - m.y, d = Math.hypot(dx, dy);
      const rvx = m.vx - t.vx, rvy = m.vy - t.vy;
      const tl = d / Math.max(80, Math.hypot(rvx, rvy));
      const ta = Math.atan2(dy - rvy * tl * 0.6, dx - rvx * tl * 0.6);
      m.ang += clamp(wrapAng(ta - m.ang), -4 * dt, 4 * dt);
      if (d < 30) { m.life = 0; if (t === P) damagePlayer(m.dmg); else damageShip(t, m.dmg, m.from); explode(m.x, m.y, t.vx, t.vy, 0.6); }
    }
    m.vx += Math.cos(m.ang) * 140 * dt; m.vy += Math.sin(m.ang) * 140 * dt;
    // limit relative speed to target
    m.x += m.vx * dt; m.y += m.vy * dt;
    if (Math.random() < 0.6) R.parts.push({ x: m.x, y: m.y, vx: m.vx * 0.9, vy: m.vy * 0.9, life: 0.5, max: 0.5, col: '#c8c8c8', sz: 1 });
  }
  R.missiles = R.missiles.filter(m => m.life > 0);
  // pods
  for (const p of R.pods) {
    const [gx, gy] = gravAt(curSys(), p.x, p.y);
    p.vx += gx * dt; p.vy += gy * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    const d = Math.hypot(p.x - P.x, p.y - P.y);
    if (d < 90 && Math.hypot(p.vx - P.vx, p.vy - P.vy) < 80) scoopPod(p);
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
function mineRock(rk, dmg) {
  rk.hp -= dmg;
  if (rk.hp <= 0) {
    rk.hp = 60; rk.rad *= 0.75;
    for (let i = 0; i < 2; i++) R.pods.push({ x: rk.x + (Math.random() - 0.5) * rk.rad, y: rk.y + (Math.random() - 0.5) * rk.rad, vx: (Math.random() - 0.5) * 15, vy: (Math.random() - 0.5) * 15, life: 240, comm: Math.random() < 0.08 ? 'relic' : 'ore', t: 1 });
    explode(rk.x, rk.y, 0, 0, 0.4);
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
  explode(t.x, t.y, t.vx, t.vy, ENEMY[t.kind].big ? 2.5 : 1);
  AU.play('boom');
  if (from === G.ship) {
    G.stats.kills++;
    const b = ENEMY[t.kind].bounty;
    if (b && t.side === 'E') { const p = Math.round(b * (0.8 + Math.random() * 0.4)); R.pods.push({ x: t.x, y: t.y, vx: t.vx, vy: t.vy, life: 180, cr: p }); }
    if (Math.random() < 0.35) R.pods.push({ x: t.x + 20, y: t.y, vx: t.vx + 5, vy: t.vy, life: 180, comm: pick(Math.random, ['arms', 'elec', 'stims', 'alloy', 'med']), t: 1 + Math.floor(Math.random() * 3) });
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
function emitExhaust(s, mode, lvl, rev) {
  const a = s.ang + (rev ? 0 : PI) + (Math.random() - 0.5) * 0.3;
  const sp = mode === 'jet' ? 60 : mode === 'pulse' ? 40 : 90;
  const col = mode === 'jet' ? pick(Math.random, ['#ffd166', '#ff9a3a', '#ffffff']) : mode === 'pulse' ? pick(Math.random, ['#7fe0ff', '#bfefff']) : pick(Math.random, ['#d68cff', '#ff7aff', '#ffffff']);
  const back = s === G.ship ? 10 : 8;
  R.parts.push({ x: s.x + Math.cos(a) * back, y: s.y + Math.sin(a) * back, vx: s.vx + Math.cos(a) * sp * (0.5 + lvl), vy: s.vy + Math.sin(a) * sp * (0.5 + lvl), life: 0.35 + Math.random() * 0.3, max: 0.6, col, sz: mode === 'pulse' ? 2 : 1, ring: mode === 'pulse' && R.eng.pulse > 0.7 });
}
function spark(x, y, vx, vy, col, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 20 + Math.random() * 80; R.parts.push({ x, y, vx: vx + Math.cos(a) * s, vy: vy + Math.sin(a) * s, life: 0.3, max: 0.3, col, sz: 1 }); } }
function explode(x, y, vx, vy, k) {
  for (let i = 0; i < 40 * k; i++) { const a = Math.random() * TAU, s = Math.random() * 160 * k; R.parts.push({ x, y, vx: vx + Math.cos(a) * s, vy: vy + Math.sin(a) * s, life: 0.6 + Math.random() * 0.9, max: 1.5, col: pick(Math.random, ['#ffffff', '#ffd166', '#ff9a3a', '#ff4f6d', '#5a4a4a']), sz: Math.random() < 0.3 ? 2 : 1 }); }
  if (Math.hypot(x - G.ship.x, y - G.ship.y) < 3000) R.cam.shake = Math.max(R.cam.shake, 5 * k);
}
function updateParticles(dt) {
  for (const p of R.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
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
    const st = locState(l), d = Math.hypot(st.x - P.x, st.y - P.y);
    if (d < bd) { bd = d; best = { l, st, d, rv: Math.hypot(P.vx - st.vx, P.vy - st.vy) }; }
  }
  if (!best) return;
  R.near = best;
  const { l, d, rv } = best;
  if (l.type === 'port') {
    const arc = Math.abs(wrapAng(Math.atan2(P.y, P.x) - l.theta)) * s.R;
    if (P.grounded && arc < 300) {
      if (Math.hypot(P.vx, P.vy) < 3) R.prompt = { text: '[L] Land at ' + l.name, act: () => doDock(l) };
      else R.prompt = { text: 'Slow down to land at ' + l.name };
    } else if (arc < 3000 && altitude() < 3000) R.prompt = { text: l.name + ': pad ' + fmtDist(arc) + (wrapAng(Math.atan2(P.y, P.x) - l.theta) > 0 ? ' east →' : ' ← west') + '. Touch down gently.' };
    return;
  }
  if (l.type === 'gate') {
    if (d < 800 && rv < 80) R.prompt = { text: '[L] Activate ' + l.name, act: () => openGate(l) };
    else if (d < 3000) R.prompt = { text: l.name + ': close within 800 m, relative speed under 80 m/s (now ' + fmtSpd(rv) + ')' };
    // side quest readings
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
  if (G.sys === 'driftrock' && side('pell') === 0 && !R.groups.pell && Math.hypot(P.x - 10000, P.y - 4000) < 9000) {
    spawnGroup('pell', ['dart', 'brute', 'dart', 'wasp'], { faction: 'raiders', at: { x: 10000, y: 4000, vx: 0, vy: 0 }, dist: 1500, onClear: () => { setSide('pell', 1); msg("Raiders cleared. Return to Old Pell.", 'good'); } });
  }
  // gate readings complete
  if (side('readings') === 0 && ['veyra', 'kessan', 'thule', 'ashfall'].every(x => flag('gate_' + x))) { setSide('readings', 1); msg('All four gate readings logged. Return to Dr. Lisk at Aurora Ring.', 'good'); }
  // bounties
  for (const m of G.missions) {
    if (m.type !== 'bounty' || m.sys !== G.sys || R.groups[m.id]) continue;
    const st = locState(LOCS[m.near]);
    if (Math.hypot(P.x - st.x, P.y - st.y) < 60000 && !P.grounded && alt > (s.atmTop || 0)) {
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
  if (s.faction === 'concord') for (const l of s.locs) { if (l.type === 'station') { const st = locState(l); if (Math.hypot(st.x - P.x, st.y - P.y) < 40000) return; } }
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
    const sp = Math.hypot(st.vx, st.vy) || 1;
    const back = tr.how === 'gate' ? 1500 : 25000;
    P.x = st.x - st.vx / sp * back; P.y = st.y - st.vy / sp * back; P.vx = st.vx; P.vy = st.vy;
    if (tr.how !== 'gate') { // circular orbit at that radius
      const r = Math.hypot(P.x, P.y), v = Math.sqrt(s.mu / r); P.vx = v * P.y / r; P.vy = -v * P.x / r;
    }
    P.ang = Math.atan2(P.vy, P.vx);
  } else {
    const a = Math.random() * TAU;
    P.x = Math.cos(a) * 7000; P.y = Math.sin(a) * 7000; P.vx = 0; P.vy = 0; P.ang = a + PI;
  }
  P.grounded = false; P.av = 0;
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
