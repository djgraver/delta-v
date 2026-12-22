'use strict';
// Delta-V core maths: double precision vectors, quaternions and two-body orbits.
// Frame: x/y is the equatorial plane, z is the planet's north axis. Metres, seconds, kilograms.
(function (G) {
  const DV = G.DV = G.DV || {};

  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
    len2: a => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
    norm: a => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    neg: a => [-a[0], -a[1], -a[2]],
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
    // component of a perpendicular to unit vector n
    perp: (a, n) => { const d = a[0] * n[0] + a[1] * n[1] + a[2] * n[2]; return [a[0] - n[0] * d, a[1] - n[1] * d, a[2] - n[2] * d]; },
    angle: (a, b) => { const c = V.cross(a, b); return Math.atan2(V.len(c), V.dot(a, b)); },
    // rotate a about unit axis k
    rot: (a, k, th) => {
      const c = Math.cos(th), s = Math.sin(th), d = V.dot(a, k) * (1 - c), x = V.cross(k, a);
      return [a[0] * c + x[0] * s + k[0] * d, a[1] * c + x[1] * s + k[1] * d, a[2] * c + x[2] * s + k[2] * d];
    },
    rotZ: (a, th) => { const c = Math.cos(th), s = Math.sin(th); return [a[0] * c - a[1] * s, a[0] * s + a[1] * c, a[2]]; },
    clampLen: (a, m) => { const l = V.len(a); return l > m ? V.mul(a, m / l) : a; }
  };

  // quaternions [x,y,z,w]
  const Q = {
    id: () => [0, 0, 0, 1],
    mul: (a, b) => [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
    conj: q => [-q[0], -q[1], -q[2], q[3]],
    norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
    axis: (k, th) => { const s = Math.sin(th / 2); return [k[0] * s, k[1] * s, k[2] * s, Math.cos(th / 2)]; },
    rot: (q, v) => {
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
      return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
    },
    inv: (q, v) => Q.rot([-q[0], -q[1], -q[2], q[3]], v),
    // from orthonormal basis columns (x right, y nose, z dorsal)
    basis: (X, Y, Z) => {
      const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2];
      const tr = m00 + m11 + m22; let s;
      if (tr > 0) { s = 0.5 / Math.sqrt(tr + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
      if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
      if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
      s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
    },
    // attitude with nose along `fwd` and dorsal side as close to `up` as possible
    look: (fwd, up) => {
      const y = V.norm(fwd); let z = V.perp(up, y);
      if (V.len(z) < 1e-6) z = V.perp(Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], y);
      z = V.norm(z); return Q.basis(V.cross(y, z), y, z);
    },
    slerp: (a, b, t) => {
      let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; let s = 1;
      if (d < 0) { d = -d; s = -1; }
      if (d > 0.9995) return Q.norm([a[0] + (b[0] * s - a[0]) * t, a[1] + (b[1] * s - a[1]) * t, a[2] + (b[2] * s - a[2]) * t, a[3] + (b[3] * s - a[3]) * t]);
      const th = Math.acos(d), i = 1 / Math.sin(th), k0 = Math.sin((1 - t) * th) * i, k1 = Math.sin(t * th) * i * s;
      return [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1, a[3] * k0 + b[3] * k1];
    }
  };

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrapPi = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  const wrap2Pi = a => { a %= TAU; return a < 0 ? a + TAU : a; };

  // ---------- two-body orbits ----------
  const Orbit = {
    // osculating elements with the perifocal basis (P to periapsis, W normal)
    from(r, v, mu) {
      const R = V.len(r), h = V.cross(r, v), H = V.len(h) || 1e-9;
      const W = V.mul(h, 1 / H);
      const ev = V.sub(V.mul(V.cross(v, h), 1 / mu), V.mul(r, 1 / R));
      let e = V.len(ev);
      const en = V.len2(v) / 2 - mu / R;
      const a = -mu / (2 * en);
      const p = H * H / mu;
      let P;
      if (e > 1e-7) P = V.mul(ev, 1 / e); else { e = 0; P = V.mul(r, 1 / R); }
      const Qv = V.cross(W, P);
      const nu = Math.atan2(V.dot(r, Qv), V.dot(r, P));
      const rp = p / (1 + e), ra = e < 1 ? p / (1 - e) : Infinity;
      const inc = Math.acos(clamp(W[2], -1, 1));
      const lan = wrap2Pi(Math.atan2(W[0], -W[1]));
      const o = { mu, a, e, p, H, W, P, Q: Qv, nu, rp, ra, inc, lan, en };
      if (e < 1) {
        o.n = Math.sqrt(mu / (a * a * a)); o.T = TAU / o.n;
        o.M = Orbit.nuToM(nu, e);
        o.tPe = (e === 0 ? 0 : wrap2Pi(-o.M)) / o.n; o.tAp = wrap2Pi(Math.PI - o.M) / o.n;
      } else {
        o.n = Math.sqrt(mu / Math.abs(a * a * a)); o.T = Infinity;
        o.M = Orbit.nuToM(nu, e); o.tPe = -o.M / o.n; o.tAp = Infinity;
      }
      return o;
    },
    nuToM(nu, e) {
      if (e < 1) { const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)); return E - e * Math.sin(E); }
      const F = 2 * Math.atanh(clamp(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2), -0.9999999999, 0.9999999999));
      return e * Math.sinh(F) - F;
    },
    MtoNu(M, e) {
      if (e < 1) {
        M = wrapPi(M); let E = e < 0.8 ? M : Math.PI * Math.sign(M || 1);
        for (let i = 0; i < 40; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
        return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
      }
      let F = Math.asinh(M / e);
      for (let i = 0; i < 60; i++) { const d = (e * Math.sinh(F) - F - M) / (e * Math.cosh(F) - 1); F -= d; if (Math.abs(d) < 1e-13) break; }
      return 2 * Math.atan(Math.sqrt((e + 1) / (e - 1)) * Math.tanh(F / 2));
    },
    atNu(o, nu) {
      const c = Math.cos(nu), s = Math.sin(nu), R = o.p / (1 + o.e * c), k = Math.sqrt(o.mu / o.p);
      return {
        r: V.add(V.mul(o.P, R * c), V.mul(o.Q, R * s)),
        v: V.add(V.mul(o.P, -k * s), V.mul(o.Q, k * (o.e + c)))
      };
    },
    // state dt seconds after the epoch of the elements
    at(o, dt) { return Orbit.atNu(o, Orbit.MtoNu(o.M + o.n * dt, o.e)); },
    // seconds from epoch until true anomaly nu (next pass)
    timeToNu(o, nu) {
      const dM = Orbit.nuToM(nu, o.e) - o.M;
      return (o.e < 1 ? wrap2Pi(dM) : dM) / o.n;
    },
    // true anomaly where radius equals R (outbound, positive) or null
    nuAtRadius(o, R) {
      if (o.e < 1e-9) return null;
      const c = (o.p / R - 1) / o.e; return Math.abs(c) <= 1 ? Math.acos(c) : null;
    },
    // build an orbit from classical values; M0 is mean anomaly at t = 0
    make({ mu, a, e = 0, inc = 0, lan = 0, argp = 0, M0 = 0 }) {
      const cO = Math.cos(lan), sO = Math.sin(lan), ci = Math.cos(inc), si = Math.sin(inc), cw = Math.cos(argp), sw = Math.sin(argp);
      const P = [cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si];
      const Qv = [-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si];
      const W = [sO * si, -cO * si, ci];
      const p = a * (1 - e * e), n = Math.sqrt(mu / (a * a * a));
      return { mu, a, e, p, H: Math.sqrt(mu * p), P, Q: Qv, W, inc, lan, argp, n, T: TAU / n, M: M0, rp: a * (1 - e), ra: a * (1 + e), nu: Orbit.MtoNu(M0, e), en: -mu / (2 * a) };
    }
  };

  DV.V = V; DV.Q = Q; DV.Orbit = Orbit;
  DV.clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = x => String(x).padStart(2, '0'); return h >= 24 ? Math.floor(h / 24) + 'd ' + p(h % 24) + ':' + p(m) : h ? h + ':' + p(m) + ':' + p(s % 60) : p(m) + ':' + p(s % 60); };
  DV.TAU = TAU; DV.clamp = clamp; DV.lerp = lerp; DV.smooth = smooth; DV.wrapPi = wrapPi; DV.wrap2Pi = wrap2Pi;
  DV.rng = function (seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
})(typeof globalThis !== 'undefined' ? globalThis : window);
