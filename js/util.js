'use strict';
// ---------- small helpers ----------
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function wrapAng(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function wrap2pi(a) { a %= TAU; return a < 0 ? a + TAU : a; }
function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function mkRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
function fmtDist(m) {
  if (!isFinite(m)) return '--';
  if (m < 0) return '-' + fmtDist(-m);
  if (m < 1000) return m.toFixed(0) + ' m';
  if (m < 1e5) return (m / 1000).toFixed(2) + ' km';
  if (m < 1e7) return (m / 1000).toFixed(0) + ' km';
  return (m / 1e6).toFixed(1) + ' Mm';
}
function fmtSpd(v) { if (!isFinite(v)) return '--'; return Math.abs(v) < 1000 ? v.toFixed(1) + ' m/s' : (v / 1000).toFixed(2) + ' km/s'; }
function fmtTime(s) {
  if (!isFinite(s)) return '--';
  s = Math.max(0, s);
  if (s < 60) return s.toFixed(0) + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + String(Math.floor(s % 60)).padStart(2, '0') + 's';
  const h = Math.floor(s / 3600);
  if (h < 48) return h + 'h ' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + 'm';
  return Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
}
function fmtClock(t) {
  const d = Math.floor(t / 86400) + 1, h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60);
  return 'Day ' + d + ' ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
const fmtCr = n => Math.round(n).toLocaleString('en-US') + ' cr';
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const $ = id => document.getElementById(id);
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mixCol(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
function shade(h, f) { return f >= 0 ? mixCol(h, '#ffffff', f) : mixCol(h, '#000000', -f); }
function deepCopy(o) { return JSON.parse(JSON.stringify(o)); }
function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function storeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
// ---------- 3D vectors (plain arrays) ----------
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const vmad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
function vnorm(a) { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function vrot(v, k, ang) { // rotate v about unit axis k (Rodrigues)
  const c = Math.cos(ang), s = Math.sin(ang), kv = vcross(k, v), d = vdot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d];
}
function vperp(a) { const t = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; return vnorm(vcross(a, t)); }
function vangle(a, b) { return Math.acos(clamp(vdot(a, b) / ((vlen(a) * vlen(b)) || 1), -1, 1)); }
function turnToward(f, d, maxA) { // rotate unit f toward unit d by at most maxA radians
  const a = vangle(f, d);
  if (a < 1e-7) return f.slice();
  if (a <= maxA) return vnorm(d);
  let ax = vcross(f, d); if (vlen(ax) < 1e-9) ax = vperp(f);
  return vnorm(vrot(f, vnorm(ax), maxA));
}
function rand3() { const z = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; }
function jitter3(d, k) { return vnorm(vmad(d, rand3(), k)); }
const P3 = e => [e.x, e.y, e.z || 0];
const V3 = e => [e.vx, e.vy, e.vz || 0];
function setP(e, p) { e.x = p[0]; e.y = p[1]; e.z = p[2]; }
function setV(e, v) { e.vx = v[0]; e.vy = v[1]; e.vz = v[2]; }
function dist3(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)); }
function relv3(a, b) { return Math.hypot(a.vx - b.vx, a.vy - b.vy, (a.vz || 0) - (b.vz || 0)); }
function unitLL(lat, lon) { const c = Math.cos(lat); return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)]; }
// local east / north at unit position n (planet frame, north = +z)
function eastAt(n) { const e = vcross([0, 0, 1], n); return vlen(e) < 1e-6 ? [1, 0, 0] : vnorm(e); }
function northAt(n) { return vcross(n, eastAt(n)); }
function compass(deg) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }
