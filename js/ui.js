'use strict';
// ---------- HUD, dialogue, menus, stations ----------
const HINTS = [
  { id: 'launch', cond: () => G.stage === 1 && G.ship.grounded && G.sys === 'veyra', text: 'Hold <b>W</b> to fire the jets and climb. <b>A</b>/<b>D</b> turn, <b>↑</b>/<b>↓</b> raise and lower the nose. The dash lights show when to thrust and which way to turn. Press <b>G</b> and the ship follows the guide for you.' },
  { id: 'pulse', cond: () => R.eng.mode === 'pulse' && !G.ship.grounded && altitude() > 6000, text: 'Pulse thrusters engaged: strong in thin air, thirsty for fuel. Tip toward the horizon. Orbit is about sideways speed, not height. Watch the HSPD readout.' },
  { id: 'space', cond: () => R.eng.mode === 'space' && !G.ship.grounded, text: 'Space drive online. Press <b>M</b> for the orbit map. Hold <b>Z</b> to point prograde and burn until <b>Pe</b> (periapsis) is above 75 km.' },
  { id: 'warp', cond: () => G.stage >= 2 && R.el && R.el.pe - curSys().R > (curSys().atmTop || 0) && R.mode === 'flight', text: 'Stable orbit. <b>.</b> and <b>,</b> change time warp. Warp is limited in atmosphere, while thrusting and near enemies.' },
  { id: 'xfer', cond: () => R.xfer && R.mode === 'flight', text: 'The target panel shows a <b>transfer window</b>. Warp until the countdown is near zero, hold <b>Z</b> (prograde) and burn the shown Δv. On the map, the orange marker shows your closest approach.' },
  { id: 'approach', cond: () => { const T = targetState(); return T && T.loc && T.loc.type !== 'port' && dist3(T, G.ship) < 25000; }, text: 'Closing in. Hold <b>C</b> to face against your relative velocity and burn it away. <b>V</b> points at the target. Approach slowly. Within range, press <b>L</b> to dock.' },
  { id: 'heat', cond: () => G.ship.heat > 0.45, text: 'Reentry heat! Descend more shallowly, or burn retrograde (<b>X</b>) higher up to bleed speed before the thick air.' },
  { id: 'land', cond: () => !G.ship.grounded && curSys().kind === 'planet' && altitude() < 6000 && R.wasHigh && R.near && R.near.l.type === 'port', text: 'Landing: jets hold you up in thick air. Kill your sideways speed over the pad, touch down under 14 m/s, upright, then press <b>L</b>.' },
  { id: 'combat', cond: () => R.hostNear, text: 'Combat! <b>Space</b> fires (guns lean toward your target). <b>R</b> targets the nearest hostile, <b>Q</b>/<b>E</b> strafe. Shields recharge if you avoid hits for a few seconds.' },
  { id: 'fuel', cond: () => G.ship.fuel < stats().fuelMax * 0.15 && !G.docked, text: 'Fuel low. Refuel at any station or port. Stranded? <b>Esc</b> → call a tow.' },
  { id: 'warpdrive', cond: () => G.upg.warp && G.stage === 10, text: 'Warp drive installed. Climb above 300 km and press <b>J</b> to choose a destination.' }
];
let hintCur = null, hintT = 0;
function hintTick(dt) {
  if (!R.settings.hints || R.mode !== 'flight') { $('hint').classList.add('hidden'); return; }
  if (hintCur) {
    hintT += dt;
    if (hintT > 14) { G.hints[hintCur.id] = true; hintCur = null; $('hint').classList.add('hidden'); }
    return;
  }
  for (const h of HINTS) {
    if (G.hints[h.id]) continue;
    let ok = false; try { ok = h.cond(); } catch (e) { ok = false; }
    if (ok) { hintCur = h; hintT = 0; $('hint').innerHTML = '<b>TIP</b> ' + h.text + ' <span class="dim">(click to dismiss)</span>'; $('hint').classList.remove('hidden'); return; }
  }
}
$('hint').addEventListener('click', () => { if (hintCur) G.hints[hintCur.id] = true; hintCur = null; $('hint').classList.add('hidden'); });

function uiMsg(t, cls) {
  const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls;
  const box = $('msgs'); box.appendChild(d);
  while (box.children.length > 6) box.removeChild(box.firstChild);
  setTimeout(() => d.remove(), 9000);
}
function bar(v, max, col) { const p = clamp(v / max, 0, 1) * 100; return `<div class="bar"><i style="width:${p.toFixed(1)}%;background:${col}"></i></div>`; }

function updateHUD() {
  const hud = $('hud');
  if (R.mode !== 'flight' && R.mode !== 'dead') { hud.classList.add('hidden'); return; }
  hud.classList.remove('hidden');
  const P = G.ship, S = stats(), s = curSys(), h = hullDef();
  const f = R.eng.avail || { jet: 0, pulse: 0, space: 0 };
  const eb = m => `<span class="${R.eng.mode === m ? 'on' : f[m] > 0 ? 'ok' : ''}">${m.toUpperCase()}</span>`;
  $('hudL').innerHTML =
    `<div class="lbl">${esc(h.name.toUpperCase())}</div>` +
    `<div class="row"><span>HULL</span><span>${Math.ceil(P.hp)}/${Math.round(S.maxHp)}</span></div>${bar(P.hp, S.maxHp, P.hp < S.maxHp * 0.3 ? '#ff4f6d' : '#7fe0a8')}` +
    `<div class="row"><span>SHIELD</span><span>${Math.ceil(P.sh)}/${Math.round(S.maxSh)}</span></div>${bar(P.sh, S.maxSh, '#7fe0ff')}` +
    `<div class="row"><span>FUEL</span><span>${P.fuel.toFixed(1)}/${Math.round(S.fuelMax)}</span></div>${bar(P.fuel, S.fuelMax, P.fuel < S.fuelMax * 0.15 ? '#ff4f6d' : '#ffd166')}` +
    (P.heat > 0.05 ? `<div class="row"><span>HEAT</span><span class="${P.heat > 1 ? 'bad' : 'warn'}">${Math.round(P.heat * 100)}%</span></div>${bar(P.heat, 1.5, P.heat > 1 ? '#ff4f6d' : '#ff9a3a')}` : '') +
    `<div class="eng">${eb('jet')}${eb('pulse')}${eb('space')}</div>` +
    `<div class="row"><span class="dim">${R.eng.force ? 'FORCED [0]=auto' : 'AUTO'}</span><span class="dim">${R.sas ? 'SAS ' + R.sas.toUpperCase() : ''}</span></div>` +
    `<div class="row"><span>CARGO</span><span>${cargoUsed()}/${S.cargoMax} t</span></div>` +
    (S.cabins ? `<div class="row"><span>PAX</span><span>${paxUsed()}/${S.cabins}</span></div>` : '') +
    (G.upg.missile ? `<div class="row"><span>MISSILES</span><span>${P.missiles}</span></div>` : '') +
    (G.upg.warp ? `<div class="row"><span>WARP CELLS</span><span>${P.cells}</span></div>` : '') +
    `<div class="row"><span>CREDITS</span><span class="warn">${fmtCr(G.credits)}</span></div>`;
  let r = `<div class="lbl">${esc(s.name.toUpperCase())} • ${fmtClock(G.time)}</div>`;
  if (s.kind === 'planet') {
    const p = P3(P), v = V3(P), rad = vlen(p), up = vmul(p, 1 / rad);
    const vr = vdot(v, up), vt = vlen(vmad(v, up, -vr));
    const agl = radarAlt();
    r += `<div class="row"><span>ALT</span><span>${fmtDist(rad - s.R)}</span></div>`;
    if (agl < 20000) r += `<div class="row"><span>RADAR ALT</span><span>${fmtDist(Math.max(0, agl))}</span></div>`;
    r += `<div class="row"><span>SPEED</span><span>${fmtSpd(vlen(v))}</span></div>`;
    r += `<div class="row"><span>V.SPD</span><span class="${vr < -20 && agl < 3000 ? 'bad' : ''}">${fmtSpd(vr)}</span></div>`;
    r += `<div class="row"><span>H.SPD</span><span>${fmtSpd(vt)}</span></div>`;
    const lat = Math.asin(clamp(up[2], -1, 1)) * 180 / PI, lon = Math.atan2(up[1], up[0]) * 180 / PI;
    r += `<div class="row"><span>LAT LON</span><span>${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}</span></div>`;
    const atm = rad - s.R < s.atmTop;
    r += `<div class="row"><span>AIR</span><span>${atm ? (rhoAt(s, rad - s.R) / 1.2 * 100).toFixed(rhoAt(s, rad - s.R) < 0.012 ? 3 : 1) + '%' : 'vacuum'}</span></div>`;
    if (R.el && !P.grounded && !R.el.degenerate) {
      const el = R.el;
      r += `<div class="row"><span>Ap</span><span>${el.e < 1 ? fmtDist(el.ap - s.R) : 'escape'}</span></div>`;
      r += `<div class="row"><span>Pe</span><span class="${el.pe - s.R < s.atmTop ? 'warn' : 'good'}">${fmtDist(el.pe - s.R)}</span></div>`;
      if (el.e < 1) {
        r += `<div class="row"><span>T-Ap</span><span>${fmtTime(timeToNu(el, PI))}</span></div>`;
        r += `<div class="row"><span>PERIOD</span><span>${fmtTime(el.period)}</span></div>`;
      }
      if (el.pe - s.R > 0) r += `<div class="row"><span>TILT</span><span class="${el.relInc > 0.01 ? 'warn' : 'good'}">${(el.relInc * 180 / PI).toFixed(1)}°</span></div>`;
      if (el.relInc > PI / 2) r += `<div class="warn">RETROGRADE ORBIT</div>`;
    }
  } else {
    r += `<div class="row"><span>SPEED</span><span>${fmtSpd(vlen(V3(P)))}</span></div>`;
  }
  r += `<div class="row"><span>WARP</span><span class="${R.warpIdx ? 'warn' : ''}">x${WARPS[R.warpIdx]}</span></div>`;
  const T = targetState();
  if (T) {
    const d = dist3(T, P), rv = relv3(P, T);
    const closing = -vdot(vsub(P3(T), P3(P)), vsub(V3(T), V3(P))) / Math.max(d, 1);
    r += `<div class="lbl" style="margin-top:6px;color:#ffd166">TARGET: ${esc(T.name.toUpperCase())}</div>`;
    r += `<div class="row"><span>DIST</span><span>${fmtDist(d)}</span></div>`;
    r += `<div class="row"><span>REL V</span><span>${fmtSpd(rv)}</span></div>`;
    r += `<div class="row"><span>CLOSING</span><span>${fmtSpd(closing)}</span></div>`;
    if (T.ship) r += `<div class="row"><span>HULL</span><span>${Math.ceil(T.ship.hp)}</span></div>`;
    if (R.ca && d > 2000) r += `<div class="row"><span>CLOSEST</span><span class="${R.ca.d < 5000 ? 'good' : ''}">${fmtDist(R.ca.d)} in ${fmtTime(R.ca.t)}</span></div>`;
    if (R.xfer && d > 30000) {
      const x = R.xfer;
      r += `<div class="row"><span>XFER BURN</span><span class="${x.wait < 60 ? 'good' : ''}">in ${fmtTime(x.wait)}</span></div>`;
      r += `<div class="row"><span>ΔV</span><span>${x.dv > 0 ? 'prograde' : 'retrograde'} ${fmtSpd(Math.abs(x.dv))}</span></div>`;
    }
    if (R.plane && R.plane.dir !== 'retro' && R.plane.relInc > 0.0035) r += `<div class="row"><span>PLANE</span><span class="warn">${(R.plane.relInc * 180 / PI).toFixed(1)}° • ${R.plane.dir} ${fmtSpd(R.plane.dv)} in ${fmtTime(R.plane.t)}</span></div>`;
  }
  $('hudR').innerHTML = r;
  // top warnings
  const w = [];
  if (R.hostNear) w.push('<span class="bad">HOSTILES</span>');
  if (P.heat > 1) w.push('<span class="bad">HEAT CRITICAL</span>');
  if (P.fuel <= 0) w.push('<span class="bad">OUT OF FUEL: ESC TO CALL A TOW</span>');
  if (R.eng.thrust && R.eng.avail && R.eng.avail[R.eng.mode] === 0) w.push('<span class="warn">' + R.eng.mode.toUpperCase() + ' DRIVE CANNOT WORK HERE</span>');
  if (P.hp < S.maxHp * 0.25) w.push('<span class="bad">HULL CRITICAL</span>');
  if (R.warpIdx) w.push('TIME WARP x' + WARPS[R.warpIdx]);
  $('hudTop').innerHTML = w.join('<br>');
  // guidance lamps and cue
  const gd = R.guide || { lamps: {}, cue: '' }, L = gd.lamps;
  const lamp = (on, txt, cls) => `<span class="${on ? cls : ''}">${txt}</span>`;
  const fa = R.eng.avail || {};
  const engL = m => `<span class="${R.eng.mode === m ? (fa[m] > 0.05 ? 'g' : 'r blink') : fa[m] > 0.5 ? 'dimg' : ''}">${m.toUpperCase()}</span>`;
  $('lamps').innerHTML = engL('jet') + engL('pulse') + engL('space') +
    lamp(L.thr, 'THRUST', 'g blink') + lamp(L.cut, 'CUT', 'a') + lamp(L.brake, 'BRAKE', 'r blink') + lamp(L.burn, 'BURN', 'c blink') +
    lamp(L.left, '◀ TURN', 'c') + lamp(L.right, 'TURN ▶', 'c') + lamp(L.pitchUp, '▲ NOSE', 'c') + lamp(L.pitchDn, 'NOSE ▼', 'c') +
    lamp(L.warp, 'WARP OK', 'dimg') + lamp(L.dock, 'DOCK', 'g blink') + lamp(R.sas === 'guide', 'GUIDE [G]', 'g') +
    (L.swap ? `<span class="a blink">USE ${L.swap.toUpperCase()}</span>` : '');
  $('cue').textContent = gd.cue || '';
  // prompt
  const pr = $('prompt');
  if (R.prompt) { pr.textContent = R.prompt.text; pr.classList.remove('hidden'); } else pr.classList.add('hidden');
  // objective
  const st = MAIN[G.stage];
  $('obj').innerHTML = `<b>${esc((st ? st.title : '').toUpperCase())}</b>${esc(st ? st.obj : '')}` + (G.missions.length ? `<div class="dim" style="margin-top:4px">${G.missions.length} job${G.missions.length > 1 ? 's' : ''} active • Tab for log</div>` : '');
}

// ---------- dashboard gauges (pixel canvas, 300x64, scaled up by CSS) ----------
const GCV = $('gauge'), gx = GCV.getContext('2d');
gx.imageSmoothingEnabled = false;
function gtxt(s, x, y, col, al) { gx.font = '8px Silkscreen, monospace'; gx.textBaseline = 'top'; gx.textAlign = al || 'center'; gx.fillStyle = col || '#a89cc0'; gx.fillText(s, Math.round(x), Math.round(y)); }
function gpx(x, y, c) { gx.fillStyle = c; gx.fillRect(Math.round(x), Math.round(y), 1, 1); }
function gline(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) gpx(x0 + (x1 - x0) * i / (n || 1), y0 + (y1 - y0) * i / (n || 1), c); }
function gring(cx, cy, r, c) { for (let a = 0; a < TAU; a += 0.5 / r) gpx(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); }
// a round dial: value k in 0..1 sweeps 270 degrees
function dial(cx, cy, r, k, label, val, col, ticks, red) {
  gx.fillStyle = '#0a0612'; gx.beginPath(); gx.arc(cx, cy, r, 0, TAU); gx.fill();
  gring(cx, cy, r, '#4a3e6a');
  const a0 = PI * 0.75, span = PI * 1.5;
  for (let i = 0; i <= (ticks || 10); i++) { const a = a0 + span * i / (ticks || 10), c = red && i / (ticks || 10) >= red ? '#ff4f6d' : '#8a7cb0'; gline(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3), cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), c); }
  const a = a0 + span * clamp(k, 0, 1);
  gline(cx, cy, cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4), col || '#ffd166');
  gpx(cx, cy, '#fff');
  gtxt(label, cx, cy + 4, '#6c5a9e');
  gtxt(val.replace(' ', ''), cx, cy + r + 2, col || '#efe6d8');
}
function vbar(x, y, w, h, k, col, label) {
  gx.fillStyle = '#0a0612'; gx.fillRect(x, y, w, h);
  gx.fillStyle = '#4a3e6a'; gx.fillRect(x - 1, y - 1, w + 2, 1); gx.fillRect(x - 1, y + h, w + 2, 1); gx.fillRect(x - 1, y, 1, h); gx.fillRect(x + w, y, 1, h);
  const f = Math.round(h * clamp(k, 0, 1)); gx.fillStyle = col; gx.fillRect(x, y + h - f, w, f);
  gtxt(label, x + w / 2, y + h + 2, '#6c5a9e');
}
const logK = (v, lo, hi) => clamp(Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo), 0, 1);
function drawGauges() {
  if (!G || (R.mode !== 'flight' && R.mode !== 'dead')) return;
  const P = G.ship, s = curSys(), S = stats();
  gx.clearRect(0, 0, 320, 64);
  const planet = s.kind === 'planet';
  const p = P3(P), v = V3(P), up = upAt(p), vr = vdot(v, up), vh = vlen(vmad(v, up, -vr));
  // attitude indicator
  const ax = 30, ay = 30, ar = 26;
  gx.save(); gx.beginPath(); gx.arc(ax, ay, ar, 0, TAU); gx.clip();
  const py = ay + P.pitch / (PI / 2) * ar * 0.9;
  gx.fillStyle = planet ? '#2f5f9a' : '#1a1430'; gx.fillRect(ax - ar, ay - ar, ar * 2, py - (ay - ar));
  gx.fillStyle = planet ? '#5a4128' : '#0d0a18'; gx.fillRect(ax - ar, py, ar * 2, ay + ar - py);
  gline(ax - ar, py, ax + ar, py, '#efe6d8');
  for (const d of [-60, -30, 30, 60]) { const yy = py - d / 90 * ar * 0.9; gline(ax - 6, yy, ax + 6, yy, '#c8bce0'); }
  if (R.guide && R.guide.dir) { const gp = Math.asin(clamp(vdot(R.guide.dir, up), -1, 1)); const yy = ay + (P.pitch - gp) / (PI / 2) * ar * 0.9; gline(ax - 10, yy, ax - 4, yy, '#7fe0ff'); gline(ax + 4, yy, ax + 10, yy, '#7fe0ff'); }
  gx.restore();
  gring(ax, ay, ar, '#6c5a9e');
  gline(ax - 9, ay, ax - 3, ay, '#ffd166'); gline(ax + 3, ay, ax + 9, ay, '#ffd166'); gpx(ax, ay, '#ffd166');
  gtxt('PITCH ' + Math.round(P.pitch * 180 / PI) + '°', ax, 57, '#efe6d8');
  // compass tape
  const tx = 62, tw = 92, tyy = 4;
  gx.fillStyle = '#0a0612'; gx.fillRect(tx, tyy, tw, 14);
  const hdg = planet ? headingDeg(P) : (Math.atan2(P.hd[1], P.hd[0]) * 180 / PI + 360) % 360;
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round(hdg / 5) * 5 + d, x = tx + tw / 2 + (deg - hdg) * 0.75;
    if (x < tx + 1 || x > tx + tw - 2) continue;
    const dd = ((deg % 360) + 360) % 360;
    gpx(x, tyy + 12, '#6c5a9e'); if (dd % 15 === 0) gpx(x, tyy + 11, '#6c5a9e');
    if (dd % 45 === 0) gtxt(compass(dd), x, tyy + 2, dd % 90 === 0 ? '#efe6d8' : '#a89cc0');
  }
  const bug = (dir, col) => {
    if (!dir) return;
    const h = vmad(dir, up, -vdot(dir, up)); if (vlen(h) < 1e-4) return;
    const b = planet ? (Math.atan2(vdot(h, eastAt(up)), vdot(h, northAt(up))) * 180 / PI + 360) % 360 : (Math.atan2(h[1], h[0]) * 180 / PI + 360) % 360;
    const dd = ((b - hdg + 540) % 360) - 180, x = tx + tw / 2 + clamp(dd * 0.75, -tw / 2 + 2, tw / 2 - 3);
    gx.fillStyle = col; gx.fillRect(Math.round(x) - 1, tyy + 13, 3, 2);
  };
  const T = targetState();
  if (T) bug(vsub(P3(T), p), '#ffd166');
  if (R.guide && R.guide.dir) bug(R.guide.dir, '#7fe0ff');
  gx.fillStyle = '#ff6b4a'; gx.fillRect(tx + tw / 2, tyy, 1, 14);
  gtxt('HDG ' + String(Math.round(hdg)).padStart(3, '0'), tx + tw / 2, tyy + 17, '#efe6d8');
  // engine availability strip
  const f = R.eng.avail || { jet: 0, pulse: 0, space: 0 };
  ['jet', 'pulse', 'space'].forEach((m, i) => {
    const x = tx + i * 31, y = 34, on = R.eng.mode === m, a = f[m];
    gx.fillStyle = on ? (a > 0.05 ? '#7fe0a8' : '#ff4f6d') : a > 0.5 ? '#1f4a30' : a > 0.05 ? '#4a3a10' : '#2a0c14';
    gx.fillRect(x, y, 29, 9);
    gtxt(m.toUpperCase(), x + 14.5, y + 1, on ? '#08140c' : a > 0.5 ? '#7fe0a8' : a > 0.05 ? '#ffd166' : '#ff4f6d');
    gx.fillStyle = '#0a0612'; gx.fillRect(x, y + 11, 29, 3); gx.fillStyle = a > 0.5 ? '#7fe0a8' : '#ffd166'; gx.fillRect(x, y + 11, Math.round(29 * a), 3);
  });
  gtxt(R.eng.force ? 'FORCED (0 = AUTO)' : 'AUTO DRIVE', tx + tw / 2, 51, R.eng.force ? '#ffd166' : '#6c5a9e');
  // dials
  if (planet) {
    const alt = vlen(p) - s.R;
    dial(182, 26, 19, logK(alt, 100, 5e6), 'ALT', fmtDist(alt), alt < s.atmTop ? '#9fd3ff' : '#efe6d8', 8);
    const safe = 14, dk = 0.5 + clamp(vr / 300, -0.5, 0.5);
    dial(232, 26, 19, dk, 'V/S', fmtSpd(vr), vr < -safe && radarAlt() < 3000 ? '#ff4f6d' : '#efe6d8', 10);
    dial(282, 26, 19, logK(vh + 1, 10, 12000), 'SPD', fmtSpd(vlen(v)), '#efe6d8', 8);
  } else {
    dial(182, 26, 19, logK(vlen(v) + 1, 5, 5000), 'SPD', fmtSpd(vlen(v)), '#efe6d8', 8);
    const d = T ? dist3(T, P) : 0;
    dial(232, 26, 19, T ? 1 - logK(d, 100, 1e6) : 0, 'RNG', T ? fmtDist(d) : '--', '#ffd166', 8);
    dial(282, 26, 19, T ? clamp(relv3(P, T) / 300, 0, 1) : 0, 'REL V', T ? fmtSpd(relv3(P, T)) : '--', '#ff7aff', 8);
  }
  vbar(306, 6, 4, 46, R.eng.level || 0, '#ff9a3a', 'T');
  vbar(313, 6, 4, 46, P.fuel / S.fuelMax, P.fuel < S.fuelMax * 0.15 ? '#ff4f6d' : '#ffd166', 'F');
}

// ---------- generic screens ----------
function openScreen(html, back) {
  R.screenBack = back !== undefined ? back : R.mode;
  if (R.mode !== 'station' || back !== 'station') { if (R.mode === 'flight') R.mode = 'menu'; }
  const s = $('screen'); s.innerHTML = html; s.classList.remove('hidden');
  R.overlay = true;
}
function closeScreen() {
  R.overlay = false;
  $('screen').classList.add('hidden'); $('screen').innerHTML = '';
  if (R.mode === 'menu') R.mode = R.screenBack === 'station' ? 'station' : (R.screenBack === 'title' ? 'title' : 'flight');
  if (R.mode === 'station' && G && G.docked) openStation(LOCS[G.docked]);
}
function winHTML(title, body, extraHead) {
  return `<div class="win"><div class="winHead"><h2>${title}</h2>${extraHead || ''}<button onclick="closeScreen()">Close [Esc]</button></div><div class="winBody">${body}</div></div>`;
}

// ---------- dialogue ----------
let DLG = null;
function charOf(id) { return CHARS[id] || CHARS.rand; }
function runDialogQueue() {
  if (R.mode === 'dialog' || !R.dlgQueue.length) return;
  openDialog(R.dlgQueue.shift());
}
function openDialog(id, custom) {
  const d = custom || DIALOGS[id];
  if (!d) return;
  DLG = { d, id, back: R.mode === 'menu' ? R.screenBack : R.mode, node: null, typing: null, npc: d.npc, portrait: d.portrait };
  if (R.mode === 'station' || R.mode === 'menu') $('screen').classList.add('hidden');
  R.mode = 'dialog';
  $('dlg').classList.remove('hidden');
  drawPortrait($('portL'), playerPortrait(), false);
  $('nameL').innerHTML = esc(G.name) + '<small>' + esc(hullDef().name) + '</small>';
  showNode('start');
}
function setRight(who) {
  const c = charOf(who);
  const p = c.p || DLG.portrait || randPortrait(hashStr(who));
  DLG.rp = p; DLG.rwho = who;
  drawPortrait($('portR'), p, false);
  $('nameR').innerHTML = esc(DLG.customName && who === DLG.npc ? DLG.customName : c.name) + '<small>' + esc(c.title || '') + (DLG.d.comm ? ' • comms' : '') + '</small>';
}
function fillText(t) { if (typeof t === 'function') t = t(); return String(t).replace(/\{name\}/g, G.name).replace(/\{ship\}/g, hullDef().name); }
function showNode(key) {
  const node = DLG.d.nodes[key];
  if (!node) { endDialog(); return; }
  DLG.node = node; DLG.key = key;
  const who = node.who || DLG.npc;
  if (who === 'me') speak('me', fillText(node.t), () => nodeChoices(node));
  else {
    if (who !== 'sys') setRight(who); else if (!DLG.rwho) setRight(DLG.npc);
    if (node.fx) { try { node.fx(); } catch (e) { console.error(e); } }
    speak(who, fillText(node.t), () => nodeChoices(node));
  }
}
function speak(who, text, done) {
  const L = document.querySelector('.dlgPort.left'), Rr = document.querySelector('.dlgPort.right');
  L.classList.toggle('dim', who !== 'me'); Rr.classList.toggle('dim', who === 'me' || who === 'sys');
  L.classList.toggle('talk', who === 'me'); Rr.classList.toggle('talk', who !== 'me' && who !== 'sys');
  const label = who === 'me' ? G.name : who === 'sys' ? '' : (DLG.customName && who === DLG.npc ? DLG.customName : charOf(who).name);
  const box = $('dlgText'); $('dlgChoices').innerHTML = '';
  let i = 0;
  if (DLG.typing) clearInterval(DLG.typing);
  const head = label ? `<span class="who">${esc(label.toUpperCase())}</span>` : '<span class="who" style="color:#a89cc0">• • •</span>';
  const finish = () => { clearInterval(DLG.typing); DLG.typing = null; DLG.finish = null; box.innerHTML = head + esc(text); mouth(who, false); done(); };
  DLG.finish = finish;
  DLG.typing = setInterval(() => {
    i += 2;
    box.innerHTML = head + esc(text.slice(0, i));
    if (i % 4 === 0) { AU.play('blip'); mouth(who, (i / 4) % 2 === 0); }
    if (i >= text.length) finish();
  }, 22);
}
function mouth(who, open) {
  if (who === 'me') drawPortrait($('portL'), playerPortrait(), open);
  else if (who !== 'sys' && DLG.rp) drawPortrait($('portR'), DLG.rp, open);
}
function nodeChoices(node) {
  DLG.finish = null;
  let ch = node.c;
  if (!ch) ch = [{ t: 'Continue ▶', go: node.next, end: !node.next, cont: true }];
  ch = ch.filter(c => !c.if || c.if());
  const box = $('dlgChoices');
  box.innerHTML = '';
  ch.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span class="k">${i + 1}.</span>${esc(fillText(c.t))}`;
    b.onclick = () => choose(c);
    box.appendChild(b);
  });
  DLG.choices = ch;
}
function choose(c) {
  AU.play('click');
  DLG.choices = null;
  const after = () => {
    if (c.fx) { try { c.fx(); } catch (e) { console.error(e); } }
    if (!DLG) return;
    if (c.end || !c.go) endDialog(); else showNode(c.go);
  };
  const t = fillText(c.t);
  if (!c.cont && !t.startsWith('[') && !t.startsWith('...') || (t.startsWith('...') && t.length > 3)) {
    if (c.cont) { after(); return; }
    speak('me', t, () => { $('dlgChoices').innerHTML = ''; const b = document.createElement('button'); b.innerHTML = '<span class="k">▶</span>Continue'; b.onclick = () => { DLG.choices = null; after(); }; $('dlgChoices').appendChild(b); DLG.choices = [{ __after: after }]; });
  } else after();
}
function endDialog() {
  if (!DLG) return;
  if (DLG.typing) clearInterval(DLG.typing);
  const back = DLG.back; DLG = null;
  $('dlg').classList.add('hidden');
  R.mode = back === 'dialog' ? 'flight' : back;
  if (R.mode === 'dead') return;
  if (R.dlgQueue.length) { runDialogQueue(); return; }
  if (R.mode === 'station' && G.docked) openStation(LOCS[G.docked]);
  if (R.mode === 'menu') R.mode = 'flight';
}
function dialogKey(e) {
  if (!DLG) return false;
  if (DLG.finish && (e.code === 'Space' || e.code === 'Enter')) { DLG.finish(); return true; }
  if (DLG.choices) {
    if (DLG.choices[0] && DLG.choices[0].__after && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Digit1')) { const a = DLG.choices[0].__after; DLG.choices = null; a(); return true; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= DLG.choices.length && !DLG.choices[0].__after) { choose(DLG.choices[n - 1]); return true; }
    if ((e.code === 'Enter' || e.code === 'Space') && DLG.choices.length === 1 && !DLG.choices[0].__after) { choose(DLG.choices[0]); return true; }
  }
  return true;
}
$('dlgBox').addEventListener('click', e => { if (DLG && DLG.finish && !e.target.closest('button')) DLG.finish(); });

// ---------- station ----------
let ST = { tab: null, loc: null };
const NPC_AT = { halden: ['oki'], halden_orb: ['tamsin', 'varn'], cinder: ['dace'], kessan_ex: ['arbeth'], dune_spire: ['quay'], aurora: ['lisk'], pells_rest: ['pell'], blackwake: ['ussk'], hollow_lantern: ['ilsa', 'rook'] };
function npcDialogFor(cid, l) {
  const st = G.stage;
  if (cid === 'oki' && st === 0) return 'oki_intro';
  if (cid === 'tamsin' && st >= 4) return 'tamsin_rumor';
  if (cid === 'lisk' && st >= 10 && side('readings') !== 2) return 'lisk_side';
  if (cid === 'pell' && side('pell') !== 2) return 'pell_side';
  if (cid === 'ussk' && side('quiet') !== 2 && side('quiet') !== 3) return 'ussk_side';
  return null;
}
function npcPresent(cid) {
  if (cid === 'varn') return G.stage >= 4;
  if (cid === 'ilsa' || cid === 'rook') return G.stage >= 13;
  if (cid === 'arbeth') return G.stage >= 5 && flag('route') !== 'concord' || G.stage < 13;
  return true;
}
const CHATTER = {
  oki: ['Pad Three is yours whenever you like, {name}.', 'Every time you launch I hold my breath. Bring the Wren back in one piece.'],
  tamsin: ['Drink? On the house, for Ilsa’s sake.', 'Heard anything about the gates? Everybody up here has a theory.'],
  varn: ['The Concord appreciates cooperation, pilot.', 'Keep your transponder on. I’m watching the lanes.'],
  dace: ['Need a new hull? I can make the Combine’s accountants weep.', 'Mind the cranes on approach.'],
  arbeth: ['Business is good. It is always good for the Combine.', 'Do let me know if you hear anything about the Clans.'],
  quay: ['Dust storm on the horizon. Fly high.', 'The pit hums at night. Nobody sleeps much.'],
  lisk: ['The gates are singing flat. I can hear it in the data.', 'Mind the warp drive. It likes you, I think.'],
  pell: ['Rock’s cheap, air’s expensive. That’s the Belt.', 'Shoot the little rocks and scoop the ore. Free money.'],
  ussk: ['Sssilence is a commodity too.', 'Patience pays. Ussk is very rich.'],
  ilsa: ['Proud of you, kid. Don’t tell anyone.', 'The Wren still pulls left on reentry. Always has.'],
  rook: ['The Lantern’s doors are open to you.', 'You fly like Ilsa. Badly, but bravely.']
};
function chatDialog(cid) {
  const lines = CHATTER[cid] || RUMORS;
  return { npc: cid, nodes: { start: { t: pick(Math.random, lines), c: [{ t: 'Heard any rumors?', go: 'r' }, { t: '[Leave]', end: true }] }, r: { t: pick(Math.random, RUMORS), c: [{ t: '[Leave]', end: true }] } } };
}
function barflyDialog(seed) {
  const p = randPortrait(seed);
  const names = ['Dock Worker', 'Off-duty Pilot', 'Miner', 'Merchant', 'Drifter', 'Mechanic', 'Courier', 'Gambler'];
  const nm = names[seed % names.length];
  const d = { npc: 'rand', portrait: p, nodes: { start: { t: pick(mkRng(seed + Math.floor(G.time / 3600)), RUMORS), c: [{ t: 'Thanks.', end: true }] } } };
  return { d, p, nm };
}
function openStation(l) {
  ST.loc = l;
  if (!ST.tab || (ST.tab !== 'hangar' && !l.services.includes(ST.tab))) ST.tab = l.services.includes('bar') ? 'bar' : l.services[0] || 'hangar';
  R.mode = 'station';
  renderStation();
}
function renderStation() {
  R.overlay = false;
  const l = ST.loc, s = SYSTEMS[l.sys];
  const tabs = l.services.concat(['hangar']);
  const names = { bar: 'Cantina', missions: 'Jobs', market: 'Market', shipyard: 'Shipyard', outfit: 'Outfitter', hangar: 'Hangar' };
  const fac = FACTIONS[l.faction] || FACTIONS.neutral;
  const html = `<div class="win">
    <div class="winHead"><h2>${esc(l.name)}</h2><span class="dim">${esc(s.name)} • <span style="color:${fac.col}">${esc(fac.name)}</span></span><span class="warn">${fmtCr(G.credits)}</span>
    <button onclick="showLog()">Log [Tab]</button><button class="pri" onclick="undock()">${l.type === 'port' ? 'Launch' : 'Undock'}</button></div>
    <div class="tabs">${tabs.map(t => `<button class="${ST.tab === t ? 'on' : ''}" onclick="ST.tab='${t}';renderStation()">${names[t]}</button>`).join('')}</div>
    <div class="winBody" id="stBody"></div></div>`;
  const sc = $('screen'); sc.innerHTML = html; sc.classList.remove('hidden');
  const b = $('stBody');
  b.innerHTML = `<canvas class="scene" id="scene" width="320" height="72"></canvas>` + stationTab(l, ST.tab);
  drawScene($('scene'), l, R.t);
  b.querySelectorAll('canvas[data-por]').forEach(c => { const v = c.dataset.por; drawPortrait(c, v.startsWith('#') ? randPortrait(parseInt(v.slice(1), 10)) : CHARS[v].p, false); });
  b.querySelectorAll('canvas[data-ship]').forEach(c => { const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#05030c'; x.fillRect(0, 0, c.width, c.height); const sp = sprite(c.dataset.ship, HULL_PAL[c.dataset.ship]); x.drawImage(sp, Math.round((c.width - sp.width * 2) / 2), Math.round((c.height - sp.height * 2) / 2), sp.width * 2, sp.height * 2); });
}
function stationTab(l, tab) {
  const S = stats();
  switch (tab) {
    case 'bar': {
      let h = '<h3>People here</h3>';
      const list = (NPC_AT[l.id] || []).filter(npcPresent);
      list.forEach(cid => {
        const dk = npcDialogFor(cid, l), c = CHARS[cid];
        h += `<div class="npc" onclick="talkTo('${cid}')"><canvas width="32" height="32" data-por="${cid}"></canvas><div><div>${esc(c.name)}</div><div class="dim">${esc(c.title)}</div>${dk ? '<div class="q">! has something for you</div>' : ''}</div></div>`;
      });
      const seed0 = hashStr(l.id) + Math.floor(G.time / 14400);
      for (let i = 0; i < 2; i++) { const sd = (seed0 + i * 977) >>> 0; const bf = barflyDialog(sd); h += `<div class="npc" onclick="talkFly(${sd})"><canvas width="32" height="32" data-por="#${sd}"></canvas><div><div>${bf.nm}</div><div class="dim">Regular</div></div></div>`; }
      return h;
    }
    case 'missions': {
      const offers = boardFor(l);
      let h = `<div class="grid2"><div><h3>Job board</h3>`;
      if (!offers.length) h += '<div class="dim">No work posted. Come back later.</div>';
      offers.forEach((m, i) => {
        const to = m.to ? LOCS[m.to] : null;
        h += `<div class="card"><h3>${m.type === 'cargo' ? 'CARGO' : m.type === 'pax' ? 'PASSENGERS' : 'BOUNTY'}</h3><div>${esc(m.title)}</div>`;
        h += `<div class="dim">${to ? 'To ' + esc(to.name) + ' (' + esc(SYSTEMS[to.sys].name) + ')' : 'In ' + esc(SYSTEMS[m.sys].name)}${m.tons ? ' • ' + m.tons + ' t' : ''}${m.pax ? ' • ' + m.pax + ' cabin' + (m.pax > 1 ? 's' : '') : ''}</div>`;
        h += `<div class="cardRow"><span class="warn">${fmtCr(m.reward)}</span><button class="sm" onclick="takeJob(${i})">Accept</button></div></div>`;
      });
      h += `</div><div><h3>Your jobs (${G.missions.length}/8) • cargo ${cargoUsed()}/${S.cargoMax} t • cabins ${paxUsed()}/${S.cabins}</h3>`;
      if (!G.missions.length) h += '<div class="dim">None.</div>';
      G.missions.forEach((m, i) => {
        const to = m.to ? LOCS[m.to] : LOCS[m.near];
        h += `<div class="card"><div>${esc(m.title)}</div><div class="dim">${m.type === 'bounty' ? 'Hunt near ' : 'Deliver to '}${esc(to.name)} (${esc(SYSTEMS[to.sys].name)})</div><div class="cardRow"><span class="warn">${m.reward ? fmtCr(m.reward) : 'story'}</span>${m.story ? '' : `<button class="sm" onclick="dropJob(${i})">Abandon</button>`}</div></div>`;
      });
      return h + '</div></div>';
    }
    case 'market': {
      let h = `<div class="dim">Hold: ${cargoUsed()}/${S.cargoMax} t. Buy and sell prices include the station's cut. ${l.faction === 'concord' ? 'Concord customs scan for contraband.' : ''}</div><table class="t"><thead><tr><th>Commodity</th><th>Buy</th><th>Sell</th><th>Hold</th><th></th></tr></thead><tbody>`;
      for (const c of COMMS) {
        const has = marketHas(l, c.id), buys = marketBuys(l, c.id);
        if (!has && !buys && !G.cargo[c.id]) continue;
        h += `<tr><td>${esc(c.name)}${c.illegal ? ' <span class="bad">☢</span>' : ''}</td><td class="n">${has ? buyPrice(l, c.id) : '--'}</td><td class="n">${buys ? sellPrice(l, c.id) : '--'}</td><td class="n">${G.cargo[c.id] || 0}</td><td>
          <button class="sm" ${has ? '' : 'disabled'} onclick="trade('${c.id}',1)">+1</button> <button class="sm" ${has ? '' : 'disabled'} onclick="trade('${c.id}',5)">+5</button>
          <button class="sm" ${buys && G.cargo[c.id] ? '' : 'disabled'} onclick="trade('${c.id}',-1)">-1</button> <button class="sm" ${buys && G.cargo[c.id] ? '' : 'disabled'} onclick="trade('${c.id}',-999)">Sell all</button></td></tr>`;
      }
      return h + '</tbody></table>';
    }
    case 'shipyard': {
      const cur = HULLS[G.ship.hull], trade = Math.round(cur.price * 0.6);
      let h = `<div class="dim">Your ${esc(cur.name)} is worth ${fmtCr(trade)} in trade. Upgrades move to the new hull.</div><div class="grid2">`;
      for (const id of (l.ships || [])) {
        const hd = HULLS[id], cost = hd.price - trade;
        h += `<div class="card"><div class="cardRow"><h3>${esc(hd.name)}</h3><canvas width="64" height="36" data-ship="${id}" style="image-rendering:pixelated;width:128px;height:72px"></canvas></div><div class="dim">${esc(hd.desc)}</div>
          <div>Hull ${hd.hull} • Shield ${hd.shield} • Guns ${hd.guns}<br>Cargo ${hd.cargo} t • Cabins ${hd.cabins} • Fuel ${hd.fuel}<br>Jets ${hd.acc.jet} • Pulse ${hd.acc.pulse} • Space ${hd.acc.space} m/s² • Mass ${hd.mass} t</div>
          <div class="cardRow"><span class="warn">${fmtCr(hd.price)}</span>${id === G.ship.hull ? '<span class="good">Current ship</span>' : `<button class="sm" onclick="buyHull('${id}')">Buy (${cost >= 0 ? fmtCr(cost) : '+' + fmtCr(-cost)})</button>`}</div></div>`;
      }
      return h + '</div>';
    }
    case 'outfit': {
      let h = '<div class="grid2"><div><h3>Upgrades</h3>';
      for (const u of UPGRADES) {
        const lv = G.upg[u.id], max = u.levels.length, next = u.levels[lv];
        h += `<div class="card"><div class="cardRow"><h3>${esc(u.name)}</h3><span class="dim">${lv}/${max}</span></div><div class="dim">${esc(u.desc)}</div><div class="cardRow"><span class="warn">${next ? fmtCr(next) : ''}</span>${next ? `<button class="sm" onclick="buyUpg('${u.id}')">Install</button>` : '<span class="good">Installed</span>'}</div></div>`;
      }
      h += '</div><div><h3>Weapons (all gun mounts)</h3>';
      for (const [id, w] of Object.entries(WEAPONS)) {
        h += `<div class="card"><div class="cardRow"><h3>${esc(w.name)}</h3><span class="dim">dmg ${w.dmg} • ${(1 / w.rate).toFixed(1)}/s • range ${fmtDist(w.speed * w.life)}</span></div><div class="cardRow"><span class="warn">${w.price ? fmtCr(w.price * S.guns) : 'standard'}</span>${G.ship.gun === id ? '<span class="good">Fitted</span>' : `<button class="sm" onclick="buyGun('${id}')">Fit</button>`}</div></div>`;
      }
      return h + '</div></div>';
    }
    case 'hangar': {
      const P = G.ship;
      const fuelNeed = Math.ceil(S.fuelMax - P.fuel), hpNeed = Math.ceil(S.maxHp - P.hp);
      const fc = Math.ceil(fuelNeed * SERVICES.fuel), rc = hpNeed * SERVICES.repair;
      let h = `<div class="grid2"><div>
        <div class="card"><h3>Fuel</h3><div>${P.fuel.toFixed(1)} / ${Math.round(S.fuelMax)}</div><div class="cardRow"><span class="warn">${fmtCr(fc)}</span><button class="sm" ${fuelNeed > 0 ? '' : 'disabled'} onclick="service('fuel')">Refuel</button></div></div>
        <div class="card"><h3>Repairs</h3><div>Hull ${Math.ceil(P.hp)} / ${Math.round(S.maxHp)}</div><div class="cardRow"><span class="warn">${fmtCr(rc)}</span><button class="sm" ${hpNeed > 0 ? '' : 'disabled'} onclick="service('repair')">Repair</button></div></div>
        ${G.upg.warp ? `<div class="card"><h3>Warp cells</h3><div>${P.cells} loaded (max 12)</div><div class="cardRow"><span class="warn">${fmtCr(SERVICES.cell)} each</span><button class="sm" ${P.cells < 12 ? '' : 'disabled'} onclick="service('cell')">Buy 1</button></div></div>` : ''}
        ${G.upg.missile ? `<div class="card"><h3>Missiles</h3><div>${P.missiles} / 6</div><div class="cardRow"><span class="warn">${fmtCr(SERVICES.missile)} each</span><button class="sm" ${P.missiles < 6 ? '' : 'disabled'} onclick="service('missile')">Restock</button></div></div>` : ''}
      </div><div><div class="card"><h3>Save game</h3><div class="dim">Saved games stay in this browser. The game also autosaves every time you dock.</div><div class="cardRow"><span></span><button class="sm" onclick="showSaves()">Save / Load</button></div></div>
        <div class="card"><h3>Ship</h3><div>${esc(hullDef().name)} • ${esc(WEAPONS[P.gun].name)} x${S.guns}</div><div class="dim">Cargo: ${Object.entries(G.cargo).filter(e => e[1] > 0).map(([k, v]) => v + ' t ' + COMM[k].name).join(', ') || 'empty'}</div></div></div></div>`;
      return h;
    }
  }
  return '';
}
function talkTo(cid) { const dk = npcDialogFor(cid, ST.loc); openDialog(dk || ('chat_' + cid), dk ? null : chatDialog(cid)); }
function talkFly(seed) { const bf = barflyDialog(seed); openDialog('fly', bf.d); DLG.customName = bf.nm; DLG.portrait = bf.p; setRight('rand'); $('nameR').innerHTML = esc(bf.nm) + '<small>Regular</small>'; }
function takeJob(i) { const m = boardFor(ST.loc)[i]; if (!m) return; const err = acceptMission(ST.loc, m); if (err) msg(err, 'bad'); else msg('Job accepted: ' + m.title, 'good'); renderStation(); }
function dropJob(i) { const m = G.missions[i]; if (m) abandonMission(m); renderStation(); }
function trade(cid, n) {
  const l = ST.loc, S = stats();
  if (n > 0) {
    const p = buyPrice(l, cid);
    n = Math.min(n, S.cargoMax - cargoUsed(), Math.floor(G.credits / p));
    if (n <= 0) { msg('Not enough ' + (G.credits < p ? 'credits.' : 'cargo space.'), 'bad'); return; }
    G.credits -= p * n; giveCargo(cid, n); AU.play('click');
  } else {
    const have = G.cargo[cid] || 0; n = Math.min(have, -n);
    if (!n) return;
    G.credits += sellPrice(l, cid) * n; G.stats.earned += sellPrice(l, cid) * n; G.cargo[cid] = have - n; AU.play('coin');
  }
  renderStation();
}
function buyHull(id) {
  const hd = HULLS[id], cur = HULLS[G.ship.hull], cost = hd.price - Math.round(cur.price * 0.6);
  if (G.credits < cost) { msg('Not enough credits.', 'bad'); return; }
  const carry = cargoUsed();
  if (carry > hd.cargo + 6 * G.upg.pod) { msg('Your cargo would not fit in that hull.', 'bad'); return; }
  if (paxUsed() > hd.cabins) { msg('Your passengers would not fit.', 'bad'); return; }
  G.credits -= cost; G.ship.hull = id;
  const S = stats(); G.ship.hp = S.maxHp; G.ship.sh = S.maxSh; G.ship.fuel = S.fuelMax;
  AU.play('dock'); msg('New ship: ' + hd.name + '!', 'good'); renderStation();
}
function buyUpg(id) {
  const u = UPG[id], lv = G.upg[id], p = u.levels[lv];
  if (!p) return;
  if (G.credits < p) { msg('Not enough credits.', 'bad'); return; }
  G.credits -= p; G.upg[id]++;
  if (id === 'missile') G.ship.missiles = 6;
  if (id === 'warp') G.ship.cells = Math.max(G.ship.cells, 2);
  const S = stats(); if (id === 'armor') G.ship.hp = S.maxHp; if (id === 'shield') G.ship.sh = S.maxSh;
  AU.play('coin'); msg(u.name + ' installed.', 'good'); renderStation();
}
function buyGun(id) {
  const p = WEAPONS[id].price * stats().guns;
  if (G.credits < p) { msg('Not enough credits.', 'bad'); return; }
  G.credits -= p; G.ship.gun = id; AU.play('coin'); renderStation();
}
function service(k) {
  const P = G.ship, S = stats();
  if (k === 'fuel') { const need = S.fuelMax - P.fuel, units = Math.min(need, G.credits / SERVICES.fuel); G.credits -= Math.ceil(units * SERVICES.fuel); P.fuel += units; }
  if (k === 'repair') { const need = Math.ceil(S.maxHp - P.hp), n = Math.min(need, Math.floor(G.credits / SERVICES.repair)); G.credits -= n * SERVICES.repair; P.hp += n; }
  if (k === 'cell' && G.credits >= SERVICES.cell) { G.credits -= SERVICES.cell; P.cells++; }
  if (k === 'missile' && G.credits >= SERVICES.missile) { G.credits -= SERVICES.missile; P.missiles++; }
  AU.play('click'); renderStation();
}

// ---------- gate, warp, galaxy ----------
function galaxySVG(highlight) {
  const W0 = 600, H0 = 300, pos = id => [GAL_POS[id][0] * W0, GAL_POS[id][1] * H0];
  let h = `<svg viewBox="0 0 ${W0} ${H0}" style="width:100%;max-height:300px;background:#05030c;border:2px solid #3e305e;display:block;margin-bottom:10px" font-family="Silkscreen, monospace">`;
  const seen = new Set();
  for (const s of Object.values(SYSTEMS)) {
    const g = s.locs.find(l => l.type === 'gate'); if (!g) continue;
    for (const n of g.links) { const k = [s.id, n].sort().join(); if (seen.has(k)) continue; seen.add(k); const [a, b] = pos(s.id), [c, d] = pos(n); h += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#5a4a8a" stroke-width="2" stroke-dasharray="6 4"/>`; }
  }
  for (const s of Object.values(SYSTEMS)) {
    const known = s.kind === 'planet' || G.warps.includes(s.id);
    if (!known) continue;
    const [x, y] = pos(s.id), cur = s.id === G.sys, hl = highlight && highlight.includes(s.id);
    const col = s.kind === 'planet' ? (s.col.ground) : '#d68cff';
    h += `<circle cx="${x}" cy="${y}" r="${s.kind === 'planet' ? 12 : 7}" fill="${col}" stroke="${cur ? '#ffd166' : hl ? '#7fe0a8' : '#000'}" stroke-width="3"/>`;
    h += `<text x="${x}" y="${y + 26}" fill="${cur ? '#ffd166' : '#efe6d8'}" font-size="9" text-anchor="middle">${esc(s.name)}</text>`;
    if (cur) h += `<text x="${x}" y="${y - 18}" fill="#ffd166" font-size="8" text-anchor="middle">YOU</text>`;
  }
  return h + '</svg>';
}
function openGate(l) {
  R.warpIdx = 0;
  let body = galaxySVG(l.links) + `<div class="dim">Gate toll: ${fmtCr(SERVICES.toll)}. Transit is instant. You arrive beside the destination gate.</div>`;
  for (const n of l.links) {
    const s = SYSTEMS[n];
    body += `<div class="card"><div class="cardRow"><div><h3>${esc(s.name)}</h3><div class="dim">${esc(s.desc)} • controlled by ${esc(FACTIONS[s.faction].name)} • danger ${Math.round(s.danger * 10)}/10</div></div><button class="pri" onclick="gateJump('${n}')">Jump</button></div></div>`;
  }
  openScreen(winHTML(esc(l.name), body), 'flight');
}
function gateJump(n) {
  if (G.credits < SERVICES.toll) { msg('You cannot afford the gate toll.', 'bad'); return; }
  G.credits -= SERVICES.toll; R.mode = 'flight'; jumpTo(n, 'gate');
}
function openWarp() {
  const err = warpCheck();
  if (err) { msg(err, 'bad'); return; }
  R.warpIdx = 0;
  const dests = Object.values(SYSTEMS).filter(s => s.id !== G.sys && (s.kind === 'planet' || G.warps.includes(s.id)));
  let body = galaxySVG(dests.map(s => s.id)) + `<div class="dim">Each fold uses 1 warp cell. You have ${G.ship.cells}. You arrive in high orbit near the gate of a planet, or at the edge of a deep-space site.</div>`;
  for (const s of dests) body += `<div class="card"><div class="cardRow"><div><h3>${esc(s.name)}</h3><div class="dim">${esc(s.desc)}</div></div><button class="pri" onclick="warpGo('${s.id}')">Fold</button></div></div>`;
  openScreen(winHTML('Warp drive', body), 'flight');
}
function warpGo(id) { G.ship.cells--; R.mode = 'flight'; jumpTo(id, 'warp'); }
function showGalaxy() {
  let body = galaxySVG() + '<div class="dim">Dashed lines are gate links. Purple sites are only reachable by warp drive.</div>';
  for (const s of Object.values(SYSTEMS)) if (s.kind === 'planet' || G.warps.includes(s.id)) body += `<div class="card"><h3>${esc(s.name)}</h3><div class="dim">${esc(s.desc)}</div><div>${s.locs.filter(l => l.type !== 'gate').map(l => esc(l.name)).join(' • ')}</div></div>`;
  openScreen(winHTML('Galaxy map', body));
}

// ---------- log ----------
function showLog() {
  const st = MAIN[G.stage];
  let body = `<div class="grid2"><div><h3>Main story</h3><div class="card"><h3>${esc(st.title)}</h3><div>${esc(st.obj)}</div></div><h3>Side quests</h3>`;
  let any = false;
  for (const [k, q] of Object.entries(SIDE)) {
    const v = G.side[k]; if (v === undefined) continue; any = true;
    const txt = v === 2 ? '<span class="good">Complete</span>' : v === 3 ? '<span class="bad">Failed</span>' : esc(q.steps[v] || '');
    body += `<div class="card"><h3>${esc(q.title)}</h3><div>${txt}</div></div>`;
  }
  if (!any) body += '<div class="dim">None yet. Talk to people in cantinas.</div>';
  body += `<h3>Jobs</h3>`;
  if (!G.missions.length) body += '<div class="dim">No active jobs.</div>';
  for (const m of G.missions) { const to = LOCS[m.to || m.near]; body += `<div class="card"><div>${esc(m.title)}</div><div class="dim">${m.type === 'bounty' ? 'Hunt near' : 'To'} ${esc(to.name)}, ${esc(SYSTEMS[to.sys].name)} • ${m.reward ? fmtCr(m.reward) : 'story'}</div></div>`; }
  body += `</div><div><h3>Reputation</h3>`;
  for (const f of ['concord', 'combine', 'clans']) {
    const v = G.rep[f] || 0, fc = FACTIONS[f];
    body += `<div class="row"><span style="color:${fc.col}">${fc.name}</span><span>${v > 0 ? '+' : ''}${v} ${v >= 50 ? '(allied)' : v >= 15 ? '(friendly)' : v <= -40 ? '(hostile)' : v <= -15 ? '(unfriendly)' : '(neutral)'}</span></div><div class="repbar"><i style="${v >= 0 ? 'left:50%;width:' + v / 2 + '%' : 'left:' + (50 + v / 2) + '%;width:' + (-v / 2) + '%'};background:${fc.col}"></i></div>`;
  }
  body += `<h3>Pilot</h3><div class="card"><div>${esc(G.name)} • ${esc(hullDef().name)}</div><div class="dim">Credits ${fmtCr(G.credits)} • Earned ${fmtCr(G.stats.earned)}<br>Kills ${G.stats.kills} • Jobs done ${G.stats.deliveries} • Launches ${G.stats.launches} • Jumps ${G.stats.jumps}<br>${fmtClock(G.time)}</div></div>`;
  body += `<div class="row"><button onclick="showGalaxy()">Galaxy map</button><button onclick="showHelp()">Controls</button></div></div></div>`;
  openScreen(winHTML('Pilot log', body));
}
function showHelp() {
  const K = [['W', 'Thrust'], ['S', 'Reverse thrust'], ['A D / ← →', 'Turn left / right'], ['↑ ↓ / I K', 'Nose up / down'], ['Q E', 'Strafe (RCS)'], ['Shift', 'Fine control (hold)'], ['1 2 3', 'Force jets / pulse / space drive'], ['0', 'Automatic drive selection'],
  ['Z', 'Hold prograde'], ['X', 'Hold retrograde'], ['B', 'Hold radial up'], ['U O', 'Hold orbit normal / antinormal'], ['G', 'Follow the flight guide'], ['V', 'Point at target'], ['C', 'Kill relative velocity'], ['N', 'SAS off'],
  ['Space', 'Fire guns'], ['F', 'Fire missile'], ['T', 'Cycle targets'], ['R', 'Target nearest hostile'], ['Y', 'Target story objective'],
  ['L', 'Land / dock / activate gate'], ['M', 'Orbit map'], ['P', 'Galaxy map'], ['J', 'Warp drive'], ['. ,', 'Time warp up / down'], ['- = / wheel', 'Zoom'], ['Tab', 'Pilot log'], ['H', 'This help'], ['Esc', 'Pause menu']];
  const body = `<div class="keys">${K.map(([k, v]) => `<div><kbd>${esc(k)}</kbd><span>${esc(v)}</span></div>`).join('')}</div>
  <h3 style="margin-top:14px">Flying in three layers of sky</h3><div>Jets breathe air and lift you off the ground. Pulse thrusters bite the thin upper air. The space drive only works in vacuum. On AUTO the ship picks the best drive. The dash lights tell you which drive works, when to thrust, and which way to turn: the cyan diamond is where the guide wants your nose, and <b>G</b> steers there for you.<br>You fly in full 3D around a round planet. Every spaceport sits under the stations' orbital plane, so launching along the guide's heading puts you in the right plane.<br>Orbit = going sideways fast enough to keep missing the planet. Burn prograde at the low point (Pe) to raise the high point (Ap), and the other way round. To catch a station, follow the transfer countdown, then kill relative velocity at closest approach.</div>`;
  openScreen(winHTML('Controls', body));
}

// ---------- pause, settings, saves ----------
function showPause() {
  if (R.mode === 'title') return;
  const towable = !G.docked;
  const body = `<div style="display:flex;flex-direction:column;gap:10px;max-width:380px;margin:auto">
    <button class="pri" onclick="closeScreen()">Resume</button>
    <button onclick="showSaves()">Save / Load</button>
    <button onclick="showSettings()">Settings</button>
    <button onclick="showHelp()">Controls</button>
    ${towable ? `<button onclick="callTow()">Call a tow (${fmtCr(1000)})</button>` : ''}
    <button onclick="quitTitle()">Quit to title</button>
    <div class="dim" style="text-align:center">Delta-V ${VERSION}</div></div>`;
  openScreen(winHTML('Paused', body));
}
function showSettings() {
  const s = R.settings;
  const body = `<div style="max-width:460px;margin:auto;display:flex;flex-direction:column;gap:12px">
    <label class="row"><span>Music</span><input type="checkbox" ${s.music ? 'checked' : ''} onchange="R.settings.music=this.checked;AU.musicOn=this.checked;AU.setVol();saveSettings()"></label>
    <label class="row"><span>Music volume</span><input type="range" min="0" max="1" step="0.05" value="${s.musicVol}" oninput="R.settings.musicVol=+this.value;AU.vol.music=+this.value;AU.setVol();saveSettings()"></label>
    <label class="row"><span>Effects volume</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" oninput="R.settings.sfx=+this.value;AU.vol.sfx=+this.value;AU.setVol();saveSettings()"></label>
    <label class="row"><span>Flight tips</span><input type="checkbox" ${s.hints ? 'checked' : ''} onchange="R.settings.hints=this.checked;saveSettings()"></label>
    <label class="row"><span>Automatic zoom</span><input type="checkbox" ${s.autoZoom ? 'checked' : ''} onchange="R.settings.autoZoom=this.checked;saveSettings()"></label>
    <button onclick="G.hints={};msg('Tips will show again.','good')">Show all tips again</button></div>`;
  openScreen(winHTML('Settings', body));
}
function saveSettings() { storeSet('deltav_settings', JSON.stringify(R.settings)); }
function loadSettings() { try { Object.assign(R.settings, JSON.parse(storeGet('deltav_settings') || '{}')); } catch (e) { } AU.vol.sfx = R.settings.sfx; AU.vol.music = R.settings.musicVol; AU.musicOn = R.settings.music; }
function saveMeta(k) { try { const d = JSON.parse(storeGet(k)); return d && d.meta; } catch (e) { return null; } }
function snapshot() { return JSON.stringify({ meta: { name: G.name, stage: G.stage, sys: G.sys, at: Date.now(), time: G.time, credits: G.credits }, G }); }
function autosave() { storeSet('deltav_auto', snapshot()); }
function saveSlot(i) {
  if (R.hostNear) { msg('Cannot save during combat.', 'bad'); return; }
  if (storeSet('deltav_save_' + i, snapshot())) msg('Game saved to slot ' + i + '.', 'good'); else msg('Saving failed: browser storage is unavailable. Use Export instead.', 'bad');
  showSaves();
}
function showSaves() {
  const inTitle = R.mode === 'title' || R.screenBack === 'title';
  let body = '<div class="grid2"><div>';
  const slots = [['deltav_auto', 'Autosave'], ['deltav_save_1', 'Slot 1'], ['deltav_save_2', 'Slot 2'], ['deltav_save_3', 'Slot 3']];
  for (const [k, n] of slots) {
    const m = saveMeta(k), i = k.slice(-1);
    body += `<div class="card"><div class="cardRow"><h3>${n}</h3>${m ? `<span class="dim">${esc(new Date(m.at).toLocaleString())}</span>` : '<span class="dim">empty</span>'}</div>${m ? `<div>${esc(m.name)} • ${esc(SYSTEMS[m.sys] ? SYSTEMS[m.sys].name : m.sys)} • ${esc((MAIN[m.stage] || {}).title || '')} • ${fmtCr(m.credits)}</div>` : ''}
      <div class="cardRow"><span></span><span>${m ? `<button class="sm" onclick="loadKey('${k}')">Load</button> ` : ''}${!inTitle && k !== 'deltav_auto' ? `<button class="sm" onclick="saveSlot(${i})">Save here</button>` : ''}</span></div></div>`;
  }
  body += `</div><div><h3>Export / import</h3><div class="dim">Copy this code to keep a save somewhere safe or move it to another browser.</div>
    <textarea id="saveCode" rows="7" style="width:100%">${inTitle ? '' : esc(btoa(unescape(encodeURIComponent(snapshot()))))}</textarea>
    <div class="row">${inTitle ? '' : '<button class="sm" onclick="copySave()">Copy code</button>'}<button class="sm" onclick="importSave()">Load from code</button></div></div></div>`;
  openScreen(winHTML('Save / Load', body), inTitle ? 'title' : undefined);
}
function copySave() { const t = $('saveCode'); t.select(); try { navigator.clipboard.writeText(t.value).then(() => msg('Save code copied.', 'good'), () => msg('Select the text and copy it manually.', 'warn')); } catch (e) { msg('Select the text and copy it manually.', 'warn'); } }
function importSave() { try { const raw = decodeURIComponent(escape(atob($('saveCode').value.trim()))); loadData(JSON.parse(raw)); } catch (e) { msg('That save code is not valid.', 'bad'); } }
function loadKey(k) { try { loadData(JSON.parse(storeGet(k))); } catch (e) { msg('Could not load that save.', 'bad'); } }
function loadData(d) {
  const g = d.G;
  if (!g || !g.ship) throw new Error('bad save');
  G = g;
  // migrations / defaults
  G.hints = G.hints || {}; G.side = G.side || {}; G.flags = G.flags || {}; G.warps = G.warps || []; G.boards = G.boards || {}; G.mid = G.mid || 1000;
  for (const u of UPGRADES) if (G.upg[u.id] === undefined) G.upg[u.id] = 0;
  if (!G.ship.hd) { // saves from the flat (v1-v3) game: put the ship back at its last dock
    Object.assign(G.ship, { z: 0, vz: 0, hd: [1, 0, 0], pitch: 0, pr: 0, yr: 0 });
    if (!G.docked) G.docked = G.lastDock || 'halden';
    G.sys = LOCS[G.docked].sys;
  }
  $('title').classList.add('hidden'); closeScreenRaw();
  enterSystem(G.sys);
  R.cam.mapScale = 0; R.map = false;
  if (G.docked) openStation(LOCS[G.docked]); else { R.mode = 'flight'; autoTarget(); }
  msg('Game loaded.', 'good');
}
function closeScreenRaw() { R.overlay = false; $('screen').classList.add('hidden'); $('screen').innerHTML = ''; }
function callTow() {
  const fee = Math.min(G.credits, 1000);
  G.credits -= fee;
  const s = curSys();
  let dest = LOCS[G.lastDock];
  if (!dest || dest.sys !== G.sys) dest = s.locs.find(l => ['station', 'outpost', 'port'].includes(l.type)) || LOCS.halden;
  G.sys = dest.sys; enterSystem(dest.sys);
  G.ship.fuel = Math.max(G.ship.fuel, 10);
  closeScreenRaw(); R.mode = 'flight';
  msg('A tug hauls you in to ' + dest.name + '. Fee: ' + fmtCr(fee), 'warn');
  doDock(dest);
}
function quitTitle() { closeScreenRaw(); R.mode = 'title'; showTitle(); }

// ---------- death ----------
function playerDied() {
  if (R.mode === 'dead') return;
  R.mode = 'dead'; G.ship.hp = 0;
  explode(P3(G.ship), V3(G.ship), 2); AU.play('boom');
  AU.engine(0, 'jet', 0);
  setTimeout(() => {
    const fee = Math.min(G.credits, 500 + Math.round(G.credits * 0.1));
    const body = `<div style="text-align:center"><h1>SHIP LOST</h1><div>Your escape pod is picked up by a rescue tug. The insurer will rebuild your ship at <b>${esc(LOCS[G.lastDock].name)}</b> for ${fmtCr(fee)}. Trade cargo and job cargo will be lost (story cargo is recovered).</div><br>
      <div class="row" style="justify-content:center"><button class="pri" onclick="respawn(${fee})">Insurance claim</button><button onclick="showSaves()">Load a save</button></div></div>`;
    $('screen').innerHTML = `<div class="win" style="max-width:640px">${'<div class="winBody">' + body + '</div>'}</div>`;
    $('screen').classList.remove('hidden');
    R.screenBack = 'dead';
  }, 1600);
}
function respawn(fee) {
  G.credits -= fee; G.cargo = {};
  const lost = G.missions.filter(m => !m.story && m.type !== 'bounty');
  if (lost.length) msg(lost.length + ' job(s) failed.', 'bad');
  G.missions = G.missions.filter(m => m.story || m.type === 'bounty');
  const S = stats(); G.ship.hp = S.maxHp; G.ship.sh = S.maxSh; G.ship.fuel = S.fuelMax; G.ship.heat = 0;
  const l = LOCS[G.lastDock]; G.sys = l.sys; enterSystem(l.sys);
  closeScreenRaw(); R.mode = 'flight';
  doDock(l);
}

// ---------- title ----------
function showTitle() {
  R.mode = 'title';
  $('hud').classList.add('hidden'); $('dlg').classList.add('hidden');
  const hasAuto = !!saveMeta('deltav_auto');
  $('title').innerHTML = `<div class="logo">DELTA-V</div><div class="sub">A RETRO ORBITAL ADVENTURE</div>
    <div class="menu">${hasAuto ? '<button class="pri" onclick="AU.init();loadKey(\'deltav_auto\')">Continue</button>' : ''}
    <button class="${hasAuto ? '' : 'pri'}" onclick="AU.init();showCreate()">New game</button>
    <button onclick="AU.init();showSaves()">Load game</button>
    <button onclick="showHelpTitle()">Controls</button></div>
    <div class="foot">${VERSION} • best with a keyboard (basic touch controls on phones) • sound on</div>`;
  $('title').classList.remove('hidden');
}
function showHelpTitle() { showHelp(); R.screenBack = 'title'; }
let createSeed = Math.floor(Math.random() * 1e9);
function showCreate() {
  $('title').innerHTML = `<h2>New pilot</h2><canvas id="cPort" width="32" height="32" style="width:160px;height:160px;image-rendering:pixelated;border:3px solid var(--line)"></canvas>
    <button class="sm" onclick="createSeed=Math.floor(Math.random()*1e9);drawCreate()">New face</button>
    <input id="cName" maxlength="18" placeholder="Pilot name" value="Wren" style="text-align:center">
    <div class="menu"><button class="pri" onclick="startNew()">Begin</button><button onclick="showTitle()">Back</button></div>`;
  drawCreate();
  $('cName').focus(); $('cName').select();
}
function drawCreate() { const p = randPortrait(createSeed, true); drawPortrait($('cPort'), p, false); }
function startNew() {
  const name = ($('cName').value || 'Pilot').trim().slice(0, 18) || 'Pilot';
  newGame(name, createSeed);
  $('title').innerHTML = `<div class="crawl"><h2>The Reach</h2>Four worlds are stitched together by jump gates nobody fully understands. The Concord keeps the peace, the Meridian Combine keeps the books, and the Ashen Clans keep everyone honest.<br><br>For six weeks your mentor, Ilsa Marr, has been missing. This morning, her old ship was signed over to you.<br><br>Learn to fly it. Find her.</div><button class="pri" onclick="beginGame()">Go to Port Halden ▶</button>`;
}
function beginGame() {
  $('title').classList.add('hidden');
  enterSystem('veyra');
  openStation(LOCS.halden);
  queueDialog('oki_intro'); runDialogQueue();
}
