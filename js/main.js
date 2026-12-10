'use strict';
// ---------- input & main loop ----------
const KEYMAP = { ArrowUp: 'PitchUp', ArrowDown: 'PitchDown', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', KeyI: 'PitchUp', KeyK: 'PitchDown' };
function flightKey(code, e) {
  const P = G.ship;
  switch (code) {
    case 'KeyT': cycleTarget(false); break;
    case 'KeyR': cycleTarget(true); break;
    case 'KeyY': autoTarget(); break;
    case 'Digit1': R.eng.force = R.eng.force === 'jet' ? null : 'jet'; AU.play('click'); break;
    case 'Digit2': R.eng.force = R.eng.force === 'pulse' ? null : 'pulse'; AU.play('click'); break;
    case 'Digit3': R.eng.force = R.eng.force === 'space' ? null : 'space'; AU.play('click'); break;
    case 'Digit0': R.eng.force = null; AU.play('click'); break;
    case 'KeyZ': R.sas = R.sas === 'pro' ? null : 'pro'; break;
    case 'KeyX': R.sas = R.sas === 'retro' ? null : 'retro'; break;
    case 'KeyB': R.sas = R.sas === 'radial' ? null : 'radial'; break;
    case 'KeyU': R.sas = R.sas === 'normal' ? null : 'normal'; break;
    case 'KeyO': R.sas = R.sas === 'antinormal' ? null : 'antinormal'; break;
    case 'KeyG': R.sas = R.sas === 'guide' ? null : 'guide'; if (R.sas) msg('Following the flight guide. You still control thrust.', 'dim'); break;
    case 'KeyP': showGalaxy(); break;
    case 'KeyV': R.sas = R.sas === 'target' ? null : 'target'; break;
    case 'KeyC': if (R.map) { R.cam.mapX = 0; R.cam.mapY = 0; mapFit(); } else R.sas = R.sas === 'antirel' ? null : 'antirel'; break;
    case 'KeyN': R.sas = null; R.auto = null; break;
    case 'KeyM': R.map = !R.map; if (R.map && !R.cam.mapScale) mapFit(); break;
    case 'KeyL': if (R.prompt && R.prompt.act) R.prompt.act(); break;
    case 'Period': if (R.warpIdx < maxWarpIdx()) R.warpIdx++; else if (R.hostNear) msg('Cannot time warp with hostiles nearby.', 'warn'); else if (curSys().kind === 'planet' && altitude() < curSys().atmTop && R.warpIdx >= 2) msg('Max x4 warp in atmosphere.', 'warn'); break;
    case 'Comma': R.warpIdx = Math.max(0, R.warpIdx - 1); break;
    case 'Slash': R.warpIdx = 0; break;
    case 'Minus': if (R.map) R.cam.mapScale *= 1.4; else R.cam.zoomMul = clamp(R.cam.zoomMul * 1.5, 0.25, 40); break;
    case 'Equal': if (R.map) R.cam.mapScale /= 1.4; else R.cam.zoomMul = clamp(R.cam.zoomMul / 1.5, 0.25, 40); break;
    case 'KeyJ': openWarp(); break;
    case 'Tab': showLog(); break;
    case 'KeyH': showHelp(); break;
    case 'Escape': showPause(); break;
  }
  void P; void e;
}
window.addEventListener('keydown', e => {
  AU.init();
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.code === 'Enter' && e.target.id === 'cName') startNew(); return; }
  const code = KEYMAP[e.code] || e.code;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (R.mode === 'dialog') { if (!e.repeat) dialogKey(e); return; }
  if (e.repeat) { R.keys[code] = true; return; }
  if (R.overlay) {
    if (code === 'Escape' || code === 'Tab') { e.preventDefault(); if (R.screenBack !== 'dead') closeScreen(); }
    return;
  }
  if (R.mode === 'station') {
    if (code === 'Tab') showLog();
    if (code === 'Escape') showPause();
    return;
  }
  R.keys[code] = true;
  if (R.mode === 'flight') flightKey(code, e);
});
window.addEventListener('keyup', e => { const code = KEYMAP[e.code] || e.code; R.keys[code] = false; });
window.addEventListener('blur', () => { R.keys = {}; });
// map pan/zoom with mouse
let drag = null;
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (R.mode !== 'flight') return;
  const k = e.deltaY > 0 ? 1.18 : 1 / 1.18;
  if (R.map) {
    const mx = e.offsetX / PX - W / 2, my = e.offsetY / PX - H / 2;
    const wx = R.cam.mapX + mx * R.cam.mapScale, wy = R.cam.mapY - my * R.cam.mapScale;
    R.cam.mapScale *= k;
    R.cam.mapX = wx - mx * R.cam.mapScale; R.cam.mapY = wy + my * R.cam.mapScale;
  } else R.cam.zoomMul = clamp(R.cam.zoomMul * k, 0.25, 40);
}, { passive: false });
cv.addEventListener('mousedown', e => { if (R.map) drag = { x: e.clientX, y: e.clientY }; });
window.addEventListener('mousemove', e => { if (!drag) return; R.cam.mapX -= (e.clientX - drag.x) / PX * R.cam.mapScale; R.cam.mapY += (e.clientY - drag.y) / PX * R.cam.mapScale; drag = { x: e.clientX, y: e.clientY }; });
window.addEventListener('mouseup', () => { drag = null; });

// ---------- loop ----------
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts;
  R.t += dt;
  try { tick(dt); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
function camFor() { return { p: P3(G.ship), scale: R.cam.scale }; }
function tick(dt) {
  if (AU.ctx) AU.music(dt, R.hostNear && R.mode === 'flight' ? 'combat' : 'calm');
  switch (R.mode) {
    case 'title': renderTitleBg(R.t); AU.engine(0); return;
    case 'flight':
      playerFire(dt);
      updateFlight(dt);
      if (R.mode !== 'flight' && R.mode !== 'dead' && R.mode !== 'transit') break;
      updateCamera(dt);
      if (R.map) renderMap(); else renderFlight(camFor());
      AU.engine(R.eng.level, R.eng.mode, R.eng.pulse);
      break;
    case 'transit':
      R.transit.t += dt; renderTransit();
      AU.engine(0);
      if (R.transit.t >= R.transit.dur) finishTransit();
      break;
    case 'dead':
      updateParticles(dt); renderFlight(camFor()); AU.engine(0);
      break;
    default: // station, dialog, menu: frozen scene
      AU.engine(0);
      if (G) { updateCamera(0.5); if (R.map && R.mode === 'menu') renderMap(); else renderFlight(camFor()); }
      else renderTitleBg(R.t);
  }
  if (G && (R.mode === 'flight' || R.mode === 'dead')) drawGauges();
  R.hudT -= dt;
  if (R.hudT <= 0 && G) { updateHUD(); R.hudT = 0.1; }
  if (G) hintTick(dt);
}
// ---------- touch controls ----------
function setupTouch() {
  if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) return;
  const pad = document.createElement('div'); pad.id = 'touch';
  const btn = [['KeyA', '\u25C0', 'l1'], ['KeyD', '\u25B6', 'l2'], ['PitchUp', '\u25B2', 'l3'], ['PitchDown', '\u25BC', 'l4'], ['KeyG', 'GUIDE', 't9'], ['KeyW', 'THR', 'r1'], ['KeyS', 'REV', 'r4'], ['Space', 'FIRE', 'r2'], ['KeyL', 'L', 'r3'],
    ['KeyM', 'MAP', 't1'], ['KeyT', 'TGT', 't2'], ['KeyZ', 'PRO', 't3'], ['KeyX', 'RET', 't4'], ['KeyC', 'KILL', 't5'], ['Comma', '\u00AB', 't6'], ['Period', '\u00BB', 't7'], ['Escape', '\u2630', 't8']];
  for (const [k, label, pos] of btn) {
    const b = document.createElement('button'); b.textContent = label; b.className = 'tb ' + pos;
    b.addEventListener('pointerdown', e => { e.preventDefault(); AU.init(); if (R.mode === 'flight' || (k === 'Escape' && R.mode === 'station')) { R.keys[k] = true; if (k === 'Escape' && R.mode === 'station') showPause(); else flightKey(k, e); } });
    const up = e => { e.preventDefault(); R.keys[k] = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    pad.appendChild(b);
  }
  $('hud').appendChild(pad);
  document.body.classList.add('touch');
}
setupTouch();
// ---------- boot ----------
loadSettings();
showTitle();
requestAnimationFrame(frame);
// debug handle for testing
window.DV = { get G() { return G; }, R, SYSTEMS, LOCS, setStage, enterSystem, placeAtLoc, doDock, undock, analyzeOrbit };
