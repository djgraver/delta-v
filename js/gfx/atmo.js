'use strict';
// Physically based sky for Veyra (Rayleigh, Mie and ozone, with multiple scattering), after Hillaire 2020.
// The lookup tables are integrated on the CPU at load so that the ship lighting can use the same numbers.
(function () {
  const DV = window.DV;
  const Rg = 6000, Rt = 6100;                         // km
  const BR = [5.802e-3, 13.558e-3, 33.1e-3], BMs = 2.1e-3, BMa = 0.5e-3, BO = [0.65e-3, 1.881e-3, 0.085e-3];
  const HR = 8.0, HM = 1.2, G = 0.78;
  const H = Math.sqrt(Rt * Rt - Rg * Rg);
  const dR = h => Math.exp(-h / HR), dM = h => Math.exp(-h / HM), dO = h => Math.max(0, 1 - Math.abs(h - 25) / 15);

  const TW = 256, TH = 64, tr = new Float32Array(TW * TH * 4);
  (function () {
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
      const rho = H * j / (TH - 1), r = Math.sqrt(rho * rho + Rg * Rg);
      const dmin = Rt - r, dmax = rho + H, d = dmin + (dmax - dmin) * i / (TW - 1);
      const mu = d < 1e-6 ? 1 : DV.clamp((H * H - rho * rho - d * d) / (2 * r * d), -1, 1);
      let oR = 0, oM = 0, oO = 0; const N = 48, ds = d / N;
      for (let k = 0; k < N; k++) { const t = (k + 0.5) * ds, h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - Rg; oR += dR(h) * ds; oM += dM(h) * ds; oO += dO(h) * ds; }
      const o = (j * TW + i) * 4;
      for (let c = 0; c < 3; c++) tr[o + c] = Math.exp(-(BR[c] * oR + (BMs + BMa) * oM + BO[c] * oO)); tr[o + 3] = 1;
    }
  })();
  // sun transmittance at height h (km), mu = cos of the sun's zenith angle. Includes a soft planet shadow.
  function Tsun(h, mu, out) {
    out = out || [0, 0, 0]; h = Math.max(h, 0);
    const r = Rg + h, rho = Math.sqrt(h * (2 * Rg + h)), muH = -rho / r;
    const vis = DV.smooth(-0.0055, 0.0055, mu - muH);
    if (vis <= 0) { out[0] = out[1] = out[2] = 0; return out; }
    if (h >= Rt - Rg) {
      const b = r * mu, disc = b * b - (r * r - Rt * Rt);
      if (b > 0 || disc < 0) { out[0] = out[1] = out[2] = vis; return out; }
      const t = -b - Math.sqrt(disc), m2 = (r * mu + t) / Rt; return Tsun(Rt - Rg - 0.001, m2, out);
    }
    const d = Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + Rt * Rt)));
    const dmin = Rt - r, dmax = rho + H, x = DV.clamp((d - dmin) / (dmax - dmin), 0, 1) * (TW - 1), y = DV.clamp(rho / H, 0, 1) * (TH - 1);
    const i = Math.min(TW - 2, x | 0), j = Math.min(TH - 2, y | 0), fx = x - i, fy = y - j;
    for (let c = 0; c < 3; c++) {
      const a = tr[(j * TW + i) * 4 + c], b = tr[(j * TW + i + 1) * 4 + c], e = tr[((j + 1) * TW + i) * 4 + c], f = tr[((j + 1) * TW + i + 1) * 4 + c];
      out[c] = ((a + (b - a) * fx) * (1 - fy) + (e + (f - e) * fx) * fy) * vis;
    }
    return out;
  }
  const phR = c => 0.0596831 * (1 + c * c), phM = c => { const g = G; return 0.1193662 * ((1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(Math.max(1e-4, 1 + g * g - 2 * g * c), 1.5)); };
  const MS = 32, ms = new Float32Array(MS * MS * 4);
  const msAt = (h, mu, c) => {
    const x = DV.clamp(mu * 0.5 + 0.5, 0, 1) * (MS - 1), y = DV.clamp(h / (Rt - Rg), 0, 1) * (MS - 1), i = Math.min(MS - 2, x | 0), j = Math.min(MS - 2, y | 0), fx = x - i, fy = y - j;
    return (ms[(j * MS + i) * 4 + c] * (1 - fx) + ms[(j * MS + i + 1) * 4 + c] * fx) * (1 - fy) + (ms[((j + 1) * MS + i) * 4 + c] * (1 - fx) + ms[((j + 1) * MS + i + 1) * 4 + c] * fx) * fy;
  };
  (function () {
    const D = 48, dirs = []; for (let i = 0; i < D; i++) { const z = 1 - 2 * (i + 0.5) / D, a = i * 2.399963; dirs.push([Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z]); }
    const T = [0, 0, 0], N = 18, tmp = new Float32Array(MS * MS * 4);
    for (let j = 0; j < MS; j++) for (let i = 0; i < MS; i++) {
      const mus = i / (MS - 1) * 2 - 1, h0 = Math.max(0.01, (Rt - Rg - 0.02) * j / (MS - 1)), r0 = Rg + h0, sx = Math.sqrt(1 - mus * mus);
      const L2 = [0, 0, 0], F = [0, 0, 0];
      for (const d of dirs) {
        const b = r0 * d[2], cG = r0 * r0 - Rg * Rg, dg = b * b - cG, ground = b < 0 && dg > 0;
        const tmax = ground ? -b - Math.sqrt(dg) : -b + Math.sqrt(b * b - (r0 * r0 - Rt * Rt)), dt = tmax / N, th = [1, 1, 1];
        for (let k = 0; k < N; k++) {
          const t = (k + 0.4) * dt, pz = r0 + d[2] * t, px = d[0] * t, py = d[1] * t, r = Math.sqrt(px * px + py * py + pz * pz), h = r - Rg;
          const mu = (px * sx + pz * mus) / r; Tsun(h, mu, T); const a = dR(h), m = dM(h), o = dO(h);
          for (let c = 0; c < 3; c++) {
            const sR = BR[c] * a, sM = BMs * m, ext = sR + (BMs + BMa) * m + BO[c] * o + 1e-9, st = Math.exp(-ext * dt), S = (sR + sM);
            const integ = (1 - st) / ext; L2[c] += th[c] * S * T[c] * integ / (4 * Math.PI); F[c] += th[c] * S * integ; th[c] *= st;
          }
        }
        if (ground) { const pz = r0 + d[2] * tmax, px = d[0] * tmax, mu = (px * sx + pz * mus) / Rg; Tsun(0, mu, T); for (let c = 0; c < 3; c++) L2[c] += th[c] * T[c] * Math.max(0, mu) * 0.3 / Math.PI; }
      }
      const o = (j * MS + i) * 4;
      for (let c = 0; c < 3; c++) { const f = F[c] / D; tmp[o + c] = L2[c] / D / (1 - Math.min(0.98, f)); } tmp[o + 3] = 1;
    }
    ms.set(tmp);
  })();
  // radiance of the sky seen from height h0 along a direction with vertical part dz (for a unit sun)
  function sky(h0, dx, dy, dz, mus, N) {
    const r0 = Rg + h0, sx = Math.sqrt(Math.max(0, 1 - mus * mus)), b = r0 * dz, dg = b * b - h0 * (2 * Rg + h0), ground = b < 0 && dg > 0;
    const tmax = ground ? -b - Math.sqrt(dg) : -b + Math.sqrt(Math.max(0, b * b - (r0 * r0 - Rt * Rt))), L = [0, 0, 0], th = [1, 1, 1], T = [0, 0, 0], ct = dx * sx + dz * mus;
    N = N || 16; let t0 = 0;
    for (let k = 0; k < N; k++) {
      const t1 = tmax * Math.pow((k + 1) / N, 2), t = (t0 + t1) / 2, dt = t1 - t0; t0 = t1;
      const pz = r0 + dz * t, px = dx * t, py = dy * t, r = Math.sqrt(px * px + py * py + pz * pz), h = r - Rg, mu = (px * sx + pz * mus) / r;
      Tsun(h, mu, T); const a = dR(h), m = dM(h), o = dO(h);
      for (let c = 0; c < 3; c++) {
        const sR = BR[c] * a, sM = BMs * m, ext = sR + (BMs + BMa) * m + BO[c] * o + 1e-9, st = Math.exp(-ext * dt);
        L[c] += th[c] * ((sR * phR(ct) + sM * phM(ct)) * T[c] + (sR + sM) * msAt(h, mu, c)) * (1 - st) / ext; th[c] *= st;
      }
    }
    return L;
  }
  // irradiance on level ground from the whole sky, by sun height and altitude
  const IW = 64, IH = 16, IHMAX = 60, irr = new Float32Array(IW * IH * 4);
  (function () {
    const D = 28;
    for (let j = 0; j < IH; j++) for (let i = 0; i < IW; i++) {
      const u = i / (IW - 1), mus = -0.3 + 1.3 * u * u + 0 * u, h = IHMAX * Math.pow(j / (IH - 1), 2), E = [0, 0, 0];
      for (let k = 0; k < D; k++) { const z = Math.sqrt((k + 0.5) / D), a = k * 2.399963, s = Math.sqrt(1 - z * z), L = sky(h, s * Math.cos(a), s * Math.sin(a), z, mus, 12); for (let c = 0; c < 3; c++) E[c] += L[c] * Math.PI / D; }
      const o = (j * IW + i) * 4; irr[o] = E[0]; irr[o + 1] = E[1]; irr[o + 2] = E[2]; irr[o + 3] = 1;
    }
  })();
  function skyIrr(h, mus) {
    const x = Math.sqrt(DV.clamp((mus + 0.3) / 1.3, 0, 1)) * (IW - 1), y = Math.sqrt(DV.clamp(h / IHMAX, 0, 1)) * (IH - 1), i = Math.min(IW - 2, x | 0), j = Math.min(IH - 2, y | 0), fx = x - i, fy = y - j, o = [0, 0, 0];
    for (let c = 0; c < 3; c++) o[c] = (irr[(j * IW + i) * 4 + c] * (1 - fx) + irr[(j * IW + i + 1) * 4 + c] * fx) * (1 - fy) + (irr[((j + 1) * IW + i) * 4 + c] * (1 - fx) + irr[((j + 1) * IW + i + 1) * 4 + c] * fx) * fy;
    const f = h > IHMAX ? Math.exp(-(h - IHMAX) / 8) : 1; return [o[0] * f, o[1] * f, o[2] * f];
  }
  const tex = (a, w, h) => { const b = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) b[i] = THREE.DataUtils.toHalfFloat(a[i]); const t = new THREE.DataTexture(b, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

  const uniforms = {
    tTrans: { value: tex(tr, TW, TH) }, tMS: { value: tex(ms, MS, MS) }, tIrr: { value: tex(irr, IW, IH) },
    uSun: { value: new THREE.Vector3(1, 0, 0) }, uSunE: { value: 6.0 }
  };
  // shared GLSL. Heights in km above the surface; all radiances scale with uSunE.
  const glsl = /* glsl */`
  #ifndef ATMO_GLSL
  #define ATMO_GLSL
  uniform sampler2D tTrans, tMS, tIrr; uniform vec3 uSun; uniform float uSunE;
  const float Rg = 6000.0, Rt = 6100.0, HT = ${H.toFixed(4)};
  const vec3 BR = vec3(${BR.join(',')}); const float BMS = ${BMs}, BME = ${BMs + BMa}; const vec3 BO = vec3(${BO.join(',')});
  vec3 sunT(float h, float mu) {
    h = max(h, 0.0); float r = Rg + h, rho = sqrt(h * (2.0 * Rg + h)), muH = -rho / r;
    float vis = smoothstep(-0.0055, 0.0055, mu - muH); if (vis <= 0.0) return vec3(0.0);
    if (h >= 100.0) {
      float b = r * mu, disc = b * b - (r - Rt) * (r + Rt);
      if (b > 0.0 || disc < 0.0) return vec3(vis);
      float t = -b - sqrt(disc); mu = (r * mu + t) / Rt; h = 99.99; r = Rg + h; rho = sqrt(h * (2.0 * Rg + h));
    }
    float d = max(0.0, -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + Rt * Rt)));
    float dmin = Rt - r, dmax = rho + HT; vec2 uv = vec2((d - dmin) / (dmax - dmin), rho / HT);
    uv = (clamp(uv, 0.0, 1.0) * vec2(${TW - 1}.0, ${TH - 1}.0) + 0.5) / vec2(${TW}.0, ${TH}.0);
    return texture(tTrans, uv).rgb * vis;
  }
  vec3 msL(float h, float mu) { vec2 uv = clamp(vec2(mu * 0.5 + 0.5, h / 100.0), 0.0, 1.0); return texture(tMS, (uv * ${MS - 1}.0 + 0.5) / ${MS}.0).rgb; }
  vec3 skyE(float h, float mu) {
    vec2 uv = vec2(sqrt(clamp((mu + 0.3) / 1.3, 0.0, 1.0)), sqrt(clamp(h / ${IHMAX}.0, 0.0, 1.0)));
    return texture(tIrr, (uv * vec2(${IW - 1}.0, ${IH - 1}.0) + 0.5) / vec2(${IW}.0, ${IH}.0)).rgb * (h > ${IHMAX}.0 ? exp(-(h - ${IHMAX}.0) / 8.0) : 1.0);
  }
  float phaseR(float c) { return 0.0596831 * (1.0 + c * c); }
  float phaseM(float c) { const float g = ${G}; return 0.1193662 * ((1.0 - g * g) * (1.0 + c * c)) / ((2.0 + g * g) * pow(max(1e-4, 1.0 + g * g - 2.0 * g * c), 1.5)); }
  #endif
  `;
  DV.Atmo = { Tsun, sky, skyIrr, uniforms, glsl, SUN_E: 6.0 };
})();
