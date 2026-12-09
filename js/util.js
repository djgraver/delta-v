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
