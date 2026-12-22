'use strict';
// Planet surface maths. The whole library is one self-contained function so the same source runs on the
// page and inside the chunk-building web workers (which are created from its text).
function TerrainLib() {
  // ---------- gradient noise with analytic derivatives ----------
  const PERM = new Uint8Array(512), GX = new Float64Array(256), GY = new Float64Array(256), GZ = new Float64Array(256);
  (function () {
    let s = 90210; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const p = []; for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
    for (let i = 0; i < 256; i++) { const z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z); GX[i] = q * Math.cos(a) * 1.55; GY[i] = q * Math.sin(a) * 1.55; GZ[i] = z * 1.55; }
  })();
  let dX = 0, dY = 0, dZ = 0;
  // returns about -1..1 and leaves the gradient in dX, dY, dZ
  function noised(x, y, z) {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    const X = xf & 255, Y = yf & 255, Z = zf & 255;
    const fx = x - xf, fy = y - yf, fz = z - zf, gx = fx - 1, gy = fy - 1, gz = fz - 1;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fy * fy * (fy * (fy - 2) + 1), dw = 30 * fz * fz * (fz * (fz - 2) + 1);
    const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
    const h000 = PERM[AA], h100 = PERM[BA], h010 = PERM[AB], h110 = PERM[BB], h001 = PERM[AA + 1], h101 = PERM[BA + 1], h011 = PERM[AB + 1], h111 = PERM[BB + 1];
    const g0x = GX[h000], g0y = GY[h000], g0z = GZ[h000], g1x = GX[h100], g1y = GY[h100], g1z = GZ[h100];
    const g2x = GX[h010], g2y = GY[h010], g2z = GZ[h010], g3x = GX[h110], g3y = GY[h110], g3z = GZ[h110];
    const g4x = GX[h001], g4y = GY[h001], g4z = GZ[h001], g5x = GX[h101], g5y = GY[h101], g5z = GZ[h101];
    const g6x = GX[h011], g6y = GY[h011], g6z = GZ[h011], g7x = GX[h111], g7y = GY[h111], g7z = GZ[h111];
    const a = g0x * fx + g0y * fy + g0z * fz, b = g1x * gx + g1y * fy + g1z * fz, c = g2x * fx + g2y * gy + g2z * fz, d = g3x * gx + g3y * gy + g3z * fz;
    const e = g4x * fx + g4y * fy + g4z * gz, f = g5x * gx + g5y * fy + g5z * gz, g = g6x * fx + g6y * gy + g6z * gz, h = g7x * gx + g7y * gy + g7z * gz;
    const u1 = 1 - u, v1 = 1 - v, w1 = 1 - w;
    const m0 = u1 * v1 * w1, m1 = u * v1 * w1, m2 = u1 * v * w1, m3 = u * v * w1, m4 = u1 * v1 * w, m5 = u * v1 * w, m6 = u1 * v * w, m7 = u * v * w;
    const ab = b - a, cd = d - c, ef = f - e, gh = h - g;
    dX = m0 * g0x + m1 * g1x + m2 * g2x + m3 * g3x + m4 * g4x + m5 * g5x + m6 * g6x + m7 * g7x + du * (w1 * (v1 * ab + v * cd) + w * (v1 * ef + v * gh));
    dY = m0 * g0y + m1 * g1y + m2 * g2y + m3 * g3y + m4 * g4y + m5 * g5y + m6 * g6y + m7 * g7y + dv * (w1 * (u1 * (c - a) + u * (d - b)) + w * (u1 * (g - e) + u * (h - f)));
    dZ = m0 * g0z + m1 * g1z + m2 * g2z + m3 * g3z + m4 * g4z + m5 * g5z + m6 * g6z + m7 * g7z + dw * (v1 * (u1 * (e - a) + u * (f - b)) + v * (u1 * (g - c) + u * (h - d)));
    return m0 * a + m1 * b + m2 * c + m3 * d + m4 * e + m5 * f + m6 * g + m7 * h;
  }
  function noise(x, y, z) {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    const X = xf & 255, Y = yf & 255, Z = zf & 255;
    const fx = x - xf, fy = y - yf, fz = z - zf, gx = fx - 1, gy = fy - 1, gz = fz - 1;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
    let i = PERM[AA], j = PERM[BA];
    const a = GX[i] * fx + GY[i] * fy + GZ[i] * fz, x1 = a + u * (GX[j] * gx + GY[j] * fy + GZ[j] * fz - a);
    i = PERM[AB]; j = PERM[BB];
    const c = GX[i] * fx + GY[i] * gy + GZ[i] * fz, x2 = c + u * (GX[j] * gx + GY[j] * gy + GZ[j] * fz - c);
    i = PERM[AA + 1]; j = PERM[BA + 1];
    const e = GX[i] * fx + GY[i] * fy + GZ[i] * gz, x3 = e + u * (GX[j] * gx + GY[j] * fy + GZ[j] * gz - e);
    i = PERM[AB + 1]; j = PERM[BB + 1];
    const g = GX[i] * fx + GY[i] * gy + GZ[i] * gz, x4 = g + u * (GX[j] * gx + GY[j] * gy + GZ[j] * gz - g);
    const y1 = x1 + v * (x2 - x1), y2 = x3 + v * (x4 - x3);
    return y1 + w * (y2 - y1);
  }
  function fbm(x, y, z, oct, gain) {
    let s = 0, a = 1; gain = gain || 0.5;
    for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); a *= gain; const t = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2 + 7.7; x = t + 3.1; z = z * 2 + 11.3; }
    return s;
  }
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const smooth = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

  // Eroded ridges: octaves are damped where the slope is already steep, which carves valleys and leaves sharp crests.
  // `oct` may be fractional so detail fades in with level of detail.
  function ridges(x, y, z, oct) {
    let s = 0, a = 1, sx = 0, sy = 0, sz = 0, w = 1;
    const n = Math.ceil(oct);
    for (let i = 0; i < n; i++) {
      const v = noised(x, y, z), k = i === n - 1 ? oct - n + 1 : 1;
      sx += dX * 0.62; sy += dY * 0.62; sz += dZ * 0.62;
      const r = 1 - Math.abs(v) * 1.35;
      s += k * a * w * (i < 3 ? r * r - 0.28 : v * 0.9) / (1 + 0.55 * (sx * sx + sy * sy + sz * sz));
      if (i < 3) w = 0.35 + 0.65 * clamp01(r * 1.3);
      a *= 0.5;
      const t = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2 + 5.3; x = t + 1.7; z = z * 2 + 9.1;
    }
    return s;
  }

  // craters on a jittered lattice; returns height in units of crater radius
  function hash3(i, j, k) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 0x5bd1e995) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return h >>> 0; }
  function craters(x, y, z, density) {
    const X = Math.floor(x - 0.5), Y = Math.floor(y - 0.5), Z = Math.floor(z - 0.5); let s = 0;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
      const h = hash3(X + i, Y + j, Z + k);
      if ((h & 1023) / 1023 > density) continue;
      const h2 = Math.imul(h, 2654435761) >>> 0;
      const cx = X + i + 0.5 + ((h >>> 10 & 255) / 255 - 0.5) * 0.4, cy = Y + j + 0.5 + ((h >>> 18 & 255) / 255 - 0.5) * 0.4, cz = Z + k + 0.5 + ((h2 & 255) / 255 - 0.5) * 0.4;
      const rad = 0.12 + 0.18 * (h2 >>> 8 & 255) / 255;
      const dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > rad * rad * 3.2) continue;
      const d = Math.sqrt(d2) / rad, age = 0.35 + 0.65 * (h2 >>> 16 & 255) / 255;
      let c;
      if (d < 1) { const q = d * d; c = -0.36 + 0.46 * q * q * (0.6 + 0.4 * q); if (rad > 0.24) c += 0.10 * Math.exp(-q * 40); } else c = 0.1 * Math.exp(-(d - 1) * 4.2) * (1.79 - d) / 0.79;
      s += c * rad * age;
    }
    return s;
  }

  // ---------- bodies ----------
  // sample() writes height (m), moisture, temperature into OUT. wl is the shortest wavelength worth adding, in metres.
  const OUT = new Float64Array(4);
  const MR = (function () { const la = 25.05 * Math.PI / 180, lo = 7.70 * Math.PI / 180; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la), -Math.sin(lo), Math.cos(lo)]; })();
  function octs(wl0, wl) { const o = Math.log2(wl0 / wl); return o < 0 ? 0 : o; }

  function sampleVeyra(B, x, y, z, wl) {
    // large-scale warp gives drifting, broken coastlines
    const wx = noise(x * 1.9 + 5.2, y * 1.9 + 1.3, z * 1.9 - 7.1), wy = noise(x * 1.9 - 3.7, y * 1.9 + 9.2, z * 1.9 + 2.8), wz = noise(x * 1.9 + 8.3, y * 1.9 - 2.8, z * 1.9 + 4.6);
    const qx = x + wx * 0.20, qy = y + wy * 0.20, qz = z + wz * 0.20;
    const cOct = Math.min(12, 2 + octs(1500e3, wl));
    let c = fbm(qx * 1.55 + 11.7, qy * 1.55 - 4.2, qz * 1.55 + 2.9, cOct, 0.55);
    c += 0.12 * noise(qx * 0.8 + 3.3, qy * 0.8, qz * 0.8 - 8.0) - 0.135;
    // mountain belts follow a ridged low-frequency field
    const belt = 0.92 - Math.abs(noise(qx * 1.7 - 6.1, qy * 1.7 + 8.8, qz * 1.7 + 1.2)) * 4.6;
    const mm = noise(qx * 5.1 + 2, qy * 5.1 + 7, qz * 5.1 - 3);
    const land = smooth(-0.01, 0.16, c);
    let mtn = clamp01(belt + 0.55 * mm) * smooth(0.0, 0.13, c + 0.05 * mm);
    // the Marr Range: a wall of young mountains inland of Port Halden
    if (x * MR[0] + y * MR[1] + z * MR[2] > 0.9997) {
      const ex = (x - MR[0]) * MR[3] + (y - MR[1]) * MR[4], en = (z - MR[2]) / 0.906, wob = 0.0016 * noise(x * 420, y * 420, z * 420);
      mtn = Math.max(mtn, Math.exp(-Math.pow((ex + 0.18 * en + wob) / 0.0026, 2) - Math.pow(en / 0.0125, 2)) * smooth(0.0, 0.02, c));
    }
    let h;
    if (c < 0) h = -4200 * Math.pow(smooth(0, 0.42, -c), 0.8) - 900 * clamp01(-c * 9);
    else h = 60 * clamp01(c * 60) + 900 * c * c * 3.2 + 260 * smooth(0.02, 0.3, c);
    const ro = octs(210e3, wl);
    if (mtn > 0.001 && ro > 0) {
      // broad massifs carry sharper ranges whose relief is 2-3 km over 10-20 km
      const k = B.R / 210e3, k2 = B.R / 38e3, M = Math.pow(mtn, 1.2);
      const m = ridges(qx * k * 0.99 + 1.1, qy * k * 0.99 - 2.4, qz * k * 0.99 + 6.6, Math.min(3, ro));
      h += M * (750 + 2700 * Math.max(-0.1, m));
      const r2 = octs(38e3, wl);
      if (r2 > 0) h += M * 3100 * (0.45 + 0.75 * clamp01(m + 0.3)) * Math.max(-0.16, ridges(x * k2 + 4.4, y * k2 - 1.7, z * k2 + 8.2, Math.min(11, r2)));
    }
    // rolling country and gullies everywhere on land
    const ho = octs(26e3, wl);
    if (land > 0.001 && ho > 0 && mtn < 0.999) {
      const k = B.R / 26e3;
      const f = ridges(x * k + 3.7, y * k + 5.1, z * k - 1.9, Math.min(10, ho));
      h += land * (70 + 420 * smooth(0.1, 0.5, c)) * (1 - 0.8 * mtn) * (f - 0.1);
    }
    // climate: wet equator, dry horse latitudes, wet temperate belt
    const lat = Math.abs(z), lw = lat + 0.09 * wx + 0.05 * mm;
    const n2 = fbm(x * 3.7 + 21, y * 3.7 - 9, z * 3.7 + 14, 4, 0.55);
    let moist = 0.56 + 0.30 * Math.cos(lw * 9.4) * (1 - lw * 0.55) + 0.55 * n2 - 0.22 * smooth(0.12, 0.55, c) + 0.10 * smooth(0.10, 0.0, c);
    let temp = 1.10 - 1.12 * Math.pow(lat, 2.1) + 0.10 * wy + 0.05 * n2;
    OUT[0] = h; OUT[1] = clamp01(moist); OUT[2] = clamp01(temp); OUT[3] = mtn;
  }

  function sampleSable(B, x, y, z, wl) {
    const w = noise(x * 1.4 + 4, y * 1.4 - 2, z * 1.4 + 9);
    const mare = smooth(-0.02, 0.22, fbm(x * 1.25 + w * 0.5 + 3.1, y * 1.25 + 7.7, z * 1.25 - 5.5, 5, 0.5));
    let h = -1500 * mare + 900 * fbm(x * 3 + 1, y * 3, z * 3 + 5, Math.min(9, 1 + octs(460e3, wl)), 0.5) * (1 - 0.8 * mare);
    // crater generations from basins to pits
    let f = 5.5; const wk = 0.06;
    for (let i = 0; i < 13; i++) {
      const cell = B.R / f; if (cell * 0.35 < wl) break;
      const ox = i * 17.3, oy = i * 5.1, oz = i * 29.7;
      const c = craters(x * f + ox + w * wk, y * f + oy, z * f + oz, i < 2 ? 0.55 : 0.72);
      const deep = i < 3 ? 0.42 : i < 6 ? 0.72 : 0.95;
      h += c * cell * deep * (i < 4 ? 1 - 0.75 * mare : i < 7 ? 1 - 0.55 * mare : 1);
      f *= 2.13;
    }
    const ro = octs(9000, wl);
    if (ro > 0) { const k = B.R / 9000; h += (55 - 30 * mare) * fbm(x * k, y * k, z * k, Math.min(9, ro), 0.52); }
    OUT[0] = h; OUT[1] = mare; OUT[2] = 0.5 + 0.5 * fbm(x * 9 - 3, y * 9 + 8, z * 9, 4, 0.6); OUT[3] = 0;
  }

  const SAMPLERS = { veyra: sampleVeyra, sable: sampleSable };

  // height with spaceport levelling applied. B: {id, R, sites:[{d:[x,y,z], elev, r0, r1}]}
  function sample(B, x, y, z, wl) {
    SAMPLERS[B.id](B, x, y, z, wl);
    const S = B.sites;
    for (let i = 0; i < S.length; i++) {
      const s = S[i], c = x * s.d[0] + y * s.d[1] + z * s.d[2];
      if (c > s.cos1) {
        const dx = x - s.d[0], dy = y - s.d[1], dz = z - s.d[2]; let d = Math.sqrt(dx * dx + dy * dy + dz * dz) * B.R; const nk = B.R / 5200; d += smooth(s.r0 * 0.5, s.r0 * 1.4, d) * 0.42 * s.r0 * noise(x * nk, y * nk, z * nk);
        const k = smooth(s.r0, s.r1, d);
        // stays as coast: only pull land and shallows towards the pad level
        OUT[0] = s.elev + (OUT[0] - s.elev) * k;
      }
    }
    return OUT;
  }
  function height(B, x, y, z, wl) { return sample(B, x, y, z, wl || 3)[0]; }

  // ---------- cube sphere ----------
  const FN = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const FU = [[0, 1, 0], [0, -1, 0], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 1, 0]];
  const FV = [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
  function faceDir(f, u, v, out) {
    const a = Math.tan(u * Math.PI / 4), b = Math.tan(v * Math.PI / 4), n = FN[f], U = FU[f], W = FV[f];
    const x = n[0] + U[0] * a + W[0] * b, y = n[1] + U[1] * a + W[1] * b, z = n[2] + U[2] * a + W[2] * b, l = 1 / Math.sqrt(x * x + y * y + z * z);
    out[0] = x * l; out[1] = y * l; out[2] = z * l; return out;
  }

  const N = 64;            // geometry cells per side
  const S = 128;           // height samples per side
  // Builds one quadtree tile: 65x65 vertices plus skirts, and a 129x129 slope/curvature texture.
  function buildChunk(B, face, level, ix, iy) {
    const size = 2 / (1 << level), u0 = -1 + ix * size, v0 = -1 + iy * size;
    const step = size / S, M = S + 3, H = new Float64Array(M * M), D = new Float64Array(M * M * 3), mo = new Float32Array(M * M), te = new Float32Array(M * M);
    const wl = B.R * (Math.PI / 4) * step * 1.7, d = [0, 0, 0], sea = B.sea;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      faceDir(face, u0 + (i - 1) * step, v0 + (j - 1) * step, d);
      const o = sample(B, d[0], d[1], d[2], wl), k = j * M + i;
      H[k] = o[0]; mo[k] = o[1]; te[k] = o[2]; D[k * 3] = d[0]; D[k * 3 + 1] = d[1]; D[k * 3 + 2] = d[2];
    }
    const c = faceDir(face, u0 + size / 2, v0 + size / 2, [0, 0, 0]);
    const cx = c[0] * B.R, cy = c[1] * B.R, cz = c[2] * B.R;
    const nv = (N + 1) * (N + 1) + 4 * (N + 1);
    const pos = new Float32Array(nv * 3), dat = new Float32Array(nv * 4), nor = new Int16Array(nv * 4), uv = null;
    const at = (i, j) => (j * 2 + 1) * M + i * 2 + 1;
    const hs = k => sea && H[k] < 0 ? 0 : H[k];
    let hmin = 1e9, hmax = -1e9, rad = 0, hasSea = 0;
    // slope texture, tangent frame = (dir/du, dir/dv)
    const T = S + 1, tex = new Uint8Array(T * T * 4);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const k = (j + 1) * M + i + 1, a = k - 1, b = k + 1, e = k - M, f = k + M;
      const lu = Math.hypot(D[b * 3] - D[a * 3], D[b * 3 + 1] - D[a * 3 + 1], D[b * 3 + 2] - D[a * 3 + 2]) * B.R;
      const lv = Math.hypot(D[f * 3] - D[e * 3], D[f * 3 + 1] - D[e * 3 + 1], D[f * 3 + 2] - D[e * 3 + 2]) * B.R;
      const su = (H[b] - H[a]) / lu, sv = (H[f] - H[e]) / lv, q = 1 / Math.sqrt(1 + su * su + sv * sv);
      const curv = (H[a] + H[b] + H[e] + H[f] - 4 * H[k]) / (lu * 0.5);
      const o = (j * T + i) * 4;
      tex[o] = Math.round((-su * q * 0.5 + 0.5) * 255); tex[o + 1] = Math.round((-sv * q * 0.5 + 0.5) * 255);
      tex[o + 2] = Math.max(0, Math.min(255, Math.round(128 + curv * 160))); tex[o + 3] = Math.round(mo[k] * 255);
    }
    const put = (vi, i, j, drop) => {
      const k = at(i, j), h = hs(k), r = B.R + h - drop, x = D[k * 3], y = D[k * 3 + 1], z = D[k * 3 + 2];
      const px = x * r - cx, py = y * r - cy, pz = z * r - cz;
      pos[vi * 3] = px; pos[vi * 3 + 1] = py; pos[vi * 3 + 2] = pz;
      const l = px * px + py * py + pz * pz; if (l > rad) rad = l;
      // height this vertex would have on the parent grid
      let ph = h; const oi = i & 1, oj = j & 1;
      if (oi && oj) ph = (hs(at(i - 1, j + 1)) + hs(at(i + 1, j - 1))) / 2;
      else if (oi) ph = (hs(at(i - 1, j)) + hs(at(i + 1, j))) / 2;
      else if (oj) ph = (hs(at(i, j - 1)) + hs(at(i, j + 1))) / 2;
      dat[vi * 4] = H[k]; dat[vi * 4 + 1] = mo[k]; dat[vi * 4 + 2] = te[k]; dat[vi * 4 + 3] = ph - h;
      nor[vi * 4] = x * 32767; nor[vi * 4 + 1] = y * 32767; nor[vi * 4 + 2] = z * 32767;
      if (h < hmin) hmin = h; if (h > hmax) hmax = h; if (H[k] < 0) hasSea = 1;
    };
    let vi = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) put(vi++, i, j, 0);
    const skirt = Math.min(60000, B.R * size * 0.785 / N * 1.5 + 2);
    for (let i = 0; i <= N; i++) put(vi++, i, 0, skirt);
    for (let i = 0; i <= N; i++) put(vi++, i, N, skirt);
    for (let j = 0; j <= N; j++) put(vi++, 0, j, skirt);
    for (let j = 0; j <= N; j++) put(vi++, N, j, skirt);
    return { pos, dat, nor, tex, texN: T, hmin, hmax, rad: Math.sqrt(rad), center: [cx, cy, cz], hasSea };
  }
  function gridIndex() {
    const idx = [], W = N + 1, base = W * W;
    // winding is chosen per face by the renderer (double sided skirts are not needed)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c);
    }
    const strip = (top, off, flip) => { for (let i = 0; i < N; i++) { const a = top(i), b = top(i + 1), c = base + off * W + i, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } };
    strip(i => i, 0, true); strip(i => N * W + i, 1, false); strip(j => j * W, 2, false); strip(j => j * W + N, 3, true);
    return new Uint16Array(idx);
  }
  function prepBody(B) { for (const s of B.sites) s.cos1 = Math.cos(Math.min(3, s.r1 * 1.05 / B.R)); return B; }
  return { noise, noised, fbm, ridges, craters, sample, height, faceDir, buildChunk, gridIndex, prepBody, FN, FU, FV, N, S, smooth, OUT };
}
if (typeof globalThis !== 'undefined') { globalThis.DV = globalThis.DV || {}; globalThis.DV.TerrainLib = TerrainLib; globalThis.DV.Terrain = TerrainLib(); }
