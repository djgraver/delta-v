'use strict';
// Quadtree planet renderer. Tiles are built in web workers and drawn relative to the camera,
// so the same planet holds up from a boot print to 50,000 km away.
(function () {
  const DV = window.DV, { V, clamp } = DV, TL = DV.Terrain;
  const N = TL.N;

  // ---------- shared tiling noise (R height, GB slope, A second field) ----------
  function makeNoiseTex(size) {
    const P = 97, perm = new Uint8Array(512); const r = DV.rng(4242); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const ga = new Float32Array(256), gb = new Float32Array(256); for (let i = 0; i < 256; i++) { const a = r() * DV.TAU; ga[i] = Math.cos(a) * 1.5; gb[i] = Math.sin(a) * 1.5; }
    const n2 = (x, y, w, s) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const X0 = ((xi % w) + w) % w, X1 = (X0 + 1) % w, Y0 = ((yi % w) + w) % w, Y1 = (Y0 + 1) % w, h = (a, b) => perm[(perm[(a + s) & 255] + b) & 255];
      const a = h(X0, Y0), b = h(X1, Y0), c = h(X0, Y1), d = h(X1, Y1);
      const A = ga[a] * fx + gb[a] * fy, B = ga[b] * (fx - 1) + gb[b] * fy, C = ga[c] * fx + gb[c] * (fy - 1), D = ga[d] * (fx - 1) + gb[d] * (fy - 1);
      return A + u * (B - A) + v * (C + u * (D - C) - A - u * (B - A));
    };
    const H = new Float32Array(size * size), K = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let s = 0, a = 1, w = 5, k = 0; for (let o = 0; o < 7; o++) { const f = w / size; const v = n2(x * f, y * f, w, o * 31); s += a * v; if (o < 5) k += a * (1 - Math.abs(n2(x * f, y * f, w, o * 31 + 101)) * 2); a *= 0.55; w *= 2; }
      H[y * size + x] = s; K[y * size + x] = k;
    }
    let kmin = 1e9, kmax = -1e9; for (const v of K) { if (v < kmin) kmin = v; if (v > kmax) kmax = v; }
    const d = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, at = (a, b) => H[((b + size) % size) * size + (a + size) % size], sx = (at(x + 1, y) - at(x - 1, y)) * size / 40, sy = (at(x, y + 1) - at(x, y - 1)) * size / 40;
      d[i * 4] = clamp(H[i] * 0.42 + 0.5, 0, 1) * 255; d[i * 4 + 1] = clamp(-sx * 0.5 + 0.5, 0, 1) * 255; d[i * 4 + 2] = clamp(-sy * 0.5 + 0.5, 0, 1) * 255; d[i * 4 + 3] = (K[i] - kmin) / (kmax - kmin) * 255;
    }
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  // night-side settlement pattern: towns of power-law size joined by lit roads
  function makeCityTex(size) {
    const r = DV.rng(1312), H = new Float32Array(size * size), T = [], w = v => ((v % size) + size) % size;
    const add = (x, y, v) => { const i = w(Math.floor(y)) * size + w(Math.floor(x)); H[i] += v; };
    for (let i = 0; i < 230; i++) { const px = r() * size, py = r() * size, m = Math.pow(1 - r() * .985, -.55); T.push([px, py, m]); }
    for (const [x, y, m] of T) { const n = 26 * m * m, R = 1.1 + 1.9 * m; for (let k = 0; k < n; k++) { const a = r() * DV.TAU, q = R * Math.pow(r(), 1.1) * (.7 + .6 * r()) * (1 + .35 * Math.sin(a * 3 + m * 9)); add(x + Math.cos(a) * q, y + Math.sin(a) * q, .10 + .55 * Math.pow(r(), 3)); } add(x, y, .8 * m); }
    for (let i = 0; i < T.length; i++) { const D = T.map((t, j) => { let dx = t[0] - T[i][0], dy = t[1] - T[i][1]; dx -= Math.round(dx / size) * size; dy -= Math.round(dy / size) * size; return [Math.hypot(dx, dy), j, dx, dy]; }).sort((a, b) => a[0] - b[0]);
      for (let k = 1; k < 4; k++) { const [d, , dx, dy] = D[k]; if (d > size * .13) continue; const bx = (r() - .5) * d * .3, by = (r() - .5) * d * .3; for (let t = 0; t < 1; t += .8 / d) { const q = 4 * t * (1 - t); if (r() < .55) add(T[i][0] + dx * t + bx * q, T[i][1] + dy * t + by * q, .015 + .05 * r()); } } }
    for (let i = 0; i < size * 5; i++) add(r() * size, r() * size, .10 * r() * r());
    const d = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { d[i * 4] = Math.min(255, 255 * H[i] / 1.6); d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  const G = DV.gfxU = Object.assign({ tCity: { value: null },
    uLogF: { value: 1 }, uTime: { value: 0 }, tNoise: { value: null }, tCloud: { value: null }, uToFixed: { value: new THREE.Matrix3() },
    uGlowPos: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uCloudOn: { value: 1 }, uPlanetC: { value: new THREE.Vector3() }, uAmbN: { value: 0.0016 }
  }, DV.Atmo.uniforms);

  DV.glslLogV = `out float vLogZ; `; DV.glslLogF = `in float vLogZ; uniform float uLogF; `;

  const VERT = /* glsl */`
  precision highp float;
  in vec4 aDat; in vec4 aNor; in vec2 aGrid;
  uniform vec4 uUv; uniform vec2 uMorph; uniform vec3 uFU, uFV;
  out vec3 vP, vN, vT, vB; out vec4 vD; out vec2 vS, vG; out float vLogZ;
  void main() {
    vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz; float d = length(wp);
    vec3 n = normalize(mat3(modelMatrix) * aNor.xyz);
    wp += n * aDat.w * smoothstep(uMorph.x, uMorph.y, d);
    vP = wp; vN = n; vD = aDat; vG = (aGrid * 128.0 + 0.5) / 129.0; vS = uUv.xy + aGrid * uUv.z;
    vT = uFU; vB = uFV;
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * wp, 1.0); vLogZ = 1.0 + gl_Position.w;
  }`;

  const HEAD = /* glsl */`
  precision highp float; precision highp samplerCube;
  layout(location = 0) out vec4 oCol;
  in vec3 vP, vN, vT, vB; in vec4 vD; in vec2 vS, vG; in float vLogZ;
  uniform float uLogF, uTime, uCloudOn, uAmbN; uniform sampler2D tNoise, tSlope; uniform samplerCube tCloud; uniform mat3 uToFixed;
  uniform vec3 uGlowPos, uGlow, uPlanetC; uniform float uTexel;
  ${DV.Atmo.glsl}
  vec4 nz(float period) { return texture(tNoise, vS / period); }
  vec4 nzo(float period, vec2 o) { return texture(tNoise, vS / period + o); }
  float sqr(float x) { return x * x; }
  vec3 engineGlow(vec3 n) { vec3 l = uGlowPos - vP; float d2 = dot(l, l) + 9.0; return uGlow * max(0.0, dot(n, l) * inversesqrt(d2) * 0.8 + 0.2) / d2; }
  `;

  const VEYRA = HEAD + /* glsl */`
  uniform vec4 uPorts[4]; uniform sampler2D tCity;
  void main() {
    float h = vD.x, moist = vD.y, temp = vD.z; vec3 N = normalize(vN);
    vec3 T = normalize(vT - N * dot(vT, N)), B = normalize(vB - N * dot(vB, N) - T * dot(vB, T));
    vec4 s = texture(tSlope, vG); vec2 sl = (s.xy * 2.0 - 1.0); float curv = (s.z - 0.502) * 2.0;
    vec4 n20 = nz(1048576.0), n17 = nzo(131072.0, vec2(.31, .7)), n14 = nz(16384.0), n11 = nzo(2048.0, vec2(.13, .4)), n8 = nz(256.0), n5 = nz(32.0), n2 = nzo(4.0, vec2(.21, .37));
    float d = length(vP), mu = dot(N, uSun), hk = max(h, 0.0) * 0.001;
    vec3 Vd = -vP / d;
    // cloud shadow
    float sh = 1.0;
    if (uCloudOn > 0.5) { vec3 c = N + uSun * (0.00075 / max(mu, 0.06)); vec4 cl = texture(tCloud, uToFixed * c); sh = 1.0 - 0.80 * smoothstep(0.12, 0.62, cl.r + (n14.r - 0.5) * 0.25) - 0.10 * cl.g; }
    vec3 sunE = uSunE * sunT(hk, mu) * sh, skyIr = uSunE * skyE(hk, mu) * (0.55 + 0.45 * sh) + uAmbN * vec3(.6, .8, 1.);
    // settlement density drives both daytime grey and night lights
    float flatness = 1.0 - smoothstep(0.02, 0.13, length(sl));
    float live = smoothstep(0.18, 0.34, temp) * smoothstep(2200.0, 200.0, h) * step(1.0, h) * flatness;
    float reg = n20.a * 0.55 + n17.a * 0.65 + 0.16 * smoothstep(400.0, 20.0, h) + 0.1 * smoothstep(.25, .5, moist);
    float city = live * smoothstep(0.80, 1.05, reg);
    float town = live * smoothstep(0.60, 0.95, reg) * smoothstep(0.62, 0.86, n14.a);
    float portC = 0.0; for (int i = 0; i < 4; i++) { float pd = length(vP - uPorts[i].xyz); portC = max(portC, uPorts[i].w * exp(-pd * pd / 9.0e7) * smoothstep(1600.0, 2600.0, pd)); }
    city = max(city, portC * step(3.0, h) * flatness);
    vec3 col, nn;
    if (h < 0.0) {
      // ---- sea ----
      float dep = -h; float t = uTime;
      vec4 w1 = texture(tNoise, vS / 512.0 + vec2(t * .008, t * .005)), w2 = texture(tNoise, vS / 160.0 - vec2(t * .017, -t * .011)), w3 = texture(tNoise, vS / 37.0 + vec2(-t * .04, t * .05)), w0 = texture(tNoise, vS / 8192.0 + t * .0004);
      vec2 wv = (w1.yz - .5) * .10 + (w2.yz - .5) * .12 + (w3.yz - .5) * .14 + (w0.yz - .5) * .02;
      nn = normalize(N + T * wv.x + B * wv.y);
      float fp = d * uTexel; float rough = mix(0.10, 0.30, smoothstep(0.0, 60.0, fp)) + 0.12 * (n17.r - 0.5) + 0.08 * (n20.r - 0.5);
      vec3 deep = vec3(.0016, .0085, .021), mid = vec3(.004, .035, .050), shal = vec3(.030, .135, .125);
      vec3 body = mix(shal, mid, smoothstep(0.0, 28.0 + 30.0 * n14.r, dep)); body = mix(body, deep, smoothstep(20.0, 700.0, dep)); body *= 0.8 + 0.5 * n20.r;
      vec3 E = sunE * max(mu, 0.0) + skyIr; col = body * E * 0.55;
      float nv = max(dot(nn, Vd), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * (1.0 - 0.45 * smoothstep(0.0, 200.0, fp));
      vec3 R = reflect(-Vd, nn); float up = clamp(dot(R, N), 0.0, 1.0);
      vec3 skyL = skyIr / 3.14159 * (1.0 + 0.9 * pow(1.0 - up, 3.0)); col = mix(col, skyL, F);
      vec3 Hv = normalize(Vd + uSun); float a2 = sqr(sqr(rough)), nh = max(dot(nn, Hv), 0.0), dd = nh * nh * (a2 - 1.0) + 1.0;
      float vh = max(dot(Vd, Hv), 0.0), Fh = 0.02 + 0.98 * pow(1.0 - vh, 5.0), nl = max(dot(nn, uSun), 0.0);
      float k = rough * 0.6; float vis = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
      col += sunE * nl * Fh * a2 / (3.14159 * dd * dd) * vis;
      // surf and whitecaps
      float surf = smoothstep(7.0, 0.0, dep + 5.0 * n8.r - 2.0 + 2.0 * sin(t * .35 + dep * .5 + n11.r * 9.0));
      surf = max(surf * .75, smoothstep(.70, .82, w2.a * .55 + w3.a * .5) * .30 * smoothstep(3000.0, 200.0, d));
      col = mix(col, E * vec3(.24), surf);
      float ice = smoothstep(0.17, 0.10, temp + (n17.r - .5) * .12 + (n14.r - .5) * .05); float lead = smoothstep(.70, .78, n14.a) * .8;
      vec3 iceC = mix(vec3(.72, .77, .82), vec3(.03, .07, .10), lead) * E / 3.14159; col = mix(col, iceC, ice);
      col += engineGlow(N) * .06;
    } else {
      // ---- land ----
      float hh = h + (n14.r - .5) * 260.0 + (n11.r - .5) * 60.0;
      float te = temp - max(hh, 0.0) / 7200.0 + (n17.r - .5) * .06;
      float mo = moist + (n20.r - .5) * .35 + (n17.r - .5) * .30 + (n14.r - .5) * .16 + clamp(curv, -.4, .5) * .35 - max(h - 1500.0, 0.0) * .00005;
      vec2 det = (n14.yz - .5) * .16 + (n11.yz - .5) * .26 + (n8.yz - .5) * .30 + (n5.yz - .5) * .30; float rug = .35 + 2.2 * length(sl);
      vec2 g = sl * 1.35 + det * rug * smoothstep(0.02, .12, length(sl) + .05); nn = normalize(N * sqrt(max(.05, 1.0 - dot(g, g))) + T * g.x + B * g.y);
      float slope = length(sl) + .25 * abs(det.x * rug);
      vec3 sand = mix(vec3(.40, .300, .160), vec3(.33, .195, .095), smoothstep(.42, .62, n20.r * .6 + n17.r * .4)); sand *= .80 + .24 * n17.r + .16 * n14.r; sand = mix(sand, vec3(.46, .42, .32), smoothstep(.60, .78, n17.r) * .45);
      vec3 steppe = mix(vec3(.215, .185, .090), vec3(.125, .128, .054), n14.r);
      vec3 grass = mix(vec3(.105, .112, .042), vec3(.060, .082, .028), n14.a);
      vec3 jungle = mix(vec3(.022, .046, .014), vec3(.036, .060, .018), n11.r), boreal = mix(vec3(.026, .040, .022), vec3(.045, .052, .030), n11.r);
      vec3 forest = mix(boreal, jungle, smoothstep(.45, .75, te));
      col = mix(sand, steppe, smoothstep(.20, .34, mo)); col = mix(col, grass, smoothstep(.33, .47, mo)); col = mix(col, forest, smoothstep(.45, .60, mo + (n11.r - .5) * .2) * smoothstep(.13, .26, te));
      vec3 tundra = mix(vec3(.135, .115, .080), vec3(.095, .095, .062), n14.r); col = mix(col, tundra, smoothstep(.34, .20, te));
      // farmland quilt near settlements
      vec2 fq = floor(vS / 640.0); float fr = fract(sin(dot(fq, vec2(12.9898, 78.233))) * 43758.5453); float farm = live * smoothstep(.55, .75, reg) * smoothstep(.30, .45, mo) * (1.0 - smoothstep(60000.0, 160000.0, d));
      col = mix(col, mix(vec3(.17, .15, .06), vec3(.06, .10, .03), fr), farm * .55);
      vec3 rock = mix(vec3(.175, .150, .125), vec3(.115, .105, .098), n11.r) * (.8 + .4 * n14.a); rock = mix(rock, sand * .75, smoothstep(.40, .15, mo) * .6);
      col = mix(col, rock, smoothstep(.30, .52, slope + (n11.r - .5) * .12));
      float beach = smoothstep(9.0, 2.0, h + n8.r * 4.0) * smoothstep(.12, .05, length(sl)); col = mix(col, vec3(.44, .38, .28), beach * smoothstep(.2, .4, te));
      float snow = smoothstep(.215, .150, te - curv * .05 + slope * .12) * (1.0 - smoothstep(.55, .85, slope)); col = mix(col, vec3(.80, .83, .87), snow);
      float urb = clamp(city * (.45 + .55 * smoothstep(.35, .7, n11.a)) + town * .35, 0.0, 1.0); col = mix(col, mix(vec3(.20, .19, .18), vec3(.11), n8.a), urb * .75);
      // dust apron around the pads
      float nr = smoothstep(900.0, 30.0, d); col *= mix(1.0, .62 + .76 * n5.r, .75) * mix(1.0, .55 + .9 * n2.r, nr); g += (n2.yz - .5) * .35 * nr;
      col *= .86 + .28 * n8.r * smoothstep(20000.0, 500.0, d) + .14 * (1.0 - smoothstep(500.0, 20000.0, d));
      float nl = max(dot(nn, uSun), 0.0), horizonFade = smoothstep(-.02, .06, mu), ao = clamp(1.0 - curv * .55, .45, 1.25);
      vec3 E = sunE * nl * horizonFade + skyIr * ao * (.65 + .35 * dot(nn, N));
      E += sunE * mu * .05 * max(0.0, 1.0 - dot(nn, N)) * horizonFade;
      col = col / 3.14159 * E;
      col += engineGlow(nn) * mix(vec3(.10), vec3(.2, .17, .13), .5) ;
      if (snow > .5) { vec3 Hv = normalize(Vd + uSun); col += sunE * pow(max(dot(nn, Hv), 0.0), 40.0) * .05 * nl; }
    }
    // night lights
    float night = smoothstep(.06, -.10, mu);
    if (night > 0.0 && h > 0.0) {
      float grid = max(smoothstep(.90, .99, fract(vS.x / 420.0)), smoothstep(.90, .99, fract(vS.y / 420.0))) ; float fg = smoothstep(9000.0, 1500.0, d);
      float c1 = texture(tCity, vS / 524288.0).r, c2 = texture(tCity, vS.yx / 131072.0 + .37).r; float far = c1 * 1.5 + c2 * .7 + .02; float near = grid * .9 + pow(n8.a, 6.0) * 1.6;
      float wide = live * smoothstep(.60, .98, reg); float L = max(wide, portC * .8) * mix(far * (.6 + 1.6 * city), near * (.25 + far) * city, fg) * 2.2;
      vec3 lc = mix(vec3(1.0, .60, .28), vec3(1.0, .84, .62), smoothstep(.4, .9, n17.a + .3 * n11.r));
      col += lc * (L * .45 + L * L * .9) * night * .20;
    }
    oCol = vec4(max(col, 0.0), 1.0); gl_FragDepth = log2(vLogZ) * uLogF;
  }`;

  const SABLE = HEAD + /* glsl */`
  void main() {
    float h = vD.x, mare = vD.y, tone = vD.z; vec3 N = normalize(vN);
    vec3 T = normalize(vT - N * dot(vT, N)), B = normalize(vB - N * dot(vB, N) - T * dot(vB, T));
    vec4 s = texture(tSlope, vG); vec2 sl = (s.xy * 2.0 - 1.0); float curv = (s.z - 0.502) * 2.0, d = length(vP); vec3 Vd = -vP / d;
    vec4 n17 = nz(131072.0), n14 = nzo(16384.0, vec2(.2)), n11 = nz(2048.0), n8 = nzo(256.0, vec2(.6)), n5 = nz(32.0), n2 = nz(6.0);
    vec2 g = sl * 1.25 + ((n14.yz - .5) * .06 + (n11.yz - .5) * .10 + (n8.yz - .5) * .20 + (n5.yz - .5) * .30 + (n2.yz - .5) * .25 * smoothstep(400.0, 20.0, d));
    vec3 nn = normalize(N * sqrt(max(.05, 1.0 - dot(g, g))) + T * g.x + B * g.y);
    float a = mix(.155, .062, mare) * (.78 + .44 * tone) * (.86 + .28 * n17.r) * (.9 + .2 * n11.r) * (.86 + .28 * n5.r); a += clamp(-curv, 0.0, .6) * .05 + smoothstep(.25, .6, length(sl)) * .05;
    vec3 col = a * mix(vec3(1.04, 1.0, .95), vec3(.95, 1.0, 1.06), mare);
    float nl = max(dot(nn, uSun), 0.0), nv = max(dot(nn, Vd), .001), mu = dot(N, uSun);
    // dusty regolith: Lommel-Seeliger with an opposition surge
    float ls = 1.6 * nl / (nl + nv + .02) * (1.0 + .5 * pow(max(dot(Vd, uSun), 0.0), 20.0));
    vec3 E = uSunE * vec3(ls * .5 + nl * .5) * smoothstep(-.01, .02, mu) * smoothstep(-.25, .05, nl - curv * .2);
    col = col / 3.14159 * (E * (1.0 - .35 * clamp(curv, 0.0, 1.0)) + uAmbN * 1.6) + engineGlow(nn) * .10;
    oCol = vec4(col, 1.0); gl_FragDepth = log2(vLogZ) * uLogF;
  }`;

  // ---------- tile workers ----------
  class TilePool {
    constructor(n) {
      this.cb = new Map(); this.id = 0; this.w = []; this.busy = [];
      const src = `const T=(${DV.TerrainLib.toString()})();const B={};onmessage=e=>{const m=e.data;if(m.body){B[m.body.id]=T.prepBody(m.body);return;}const c=T.buildChunk(B[m.b],m.f,m.l,m.x,m.y);c.id=m.id;postMessage(c,[c.pos.buffer,c.dat.buffer,c.nor.buffer,c.tex.buffer]);};`;
      try {
        const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        for (let i = 0; i < n; i++) { const w = new Worker(url); w.onmessage = e => { this.busy[i]--; const f = this.cb.get(e.data.id); this.cb.delete(e.data.id); f && f(e.data); }; w.onerror = () => { this.dead = true; }; this.w.push(w); this.busy.push(0); }
      } catch (err) { this.dead = true; }
    }
    body(b) { const m = { id: b.id, R: b.R, sea: b.sea, sites: b.sites.map(s => ({ d: s.d, elev: s.elev, r0: s.r0, r1: s.r1 })) }; for (const w of this.w) w.postMessage({ body: m }); }
    get free() { return this.dead ? 1 : this.busy.reduce((a, b) => a + Math.max(0, 2 - b), 0); }
    build(b, f, l, x, y, cb) {
      if (this.dead) { const c = TL.buildChunk(b, f, l, x, y); cb(c); return; }
      let k = 0; for (let i = 1; i < this.w.length; i++) if (this.busy[i] < this.busy[k]) k = i;
      const id = ++this.id; this.cb.set(id, cb); this.busy[k]++; this.w[k].postMessage({ b: b.id, f, l, x, y, id });
    }
  }

  let gridAttr = null, idxA = null, idxB = null;
  function shared() {
    if (gridAttr) return; const W = N + 1, g = new Float32Array((W * W + 4 * W) * 2); let k = 0; const p = (i, j) => { g[k++] = i / N; g[k++] = j / N; };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) p(i, j);
    for (let i = 0; i <= N; i++) p(i, 0); for (let i = 0; i <= N; i++) p(i, N); for (let j = 0; j <= N; j++) p(0, j); for (let j = 0; j <= N; j++) p(N, j);
    gridAttr = new THREE.BufferAttribute(g, 2); const I = TL.gridIndex(); idxA = new THREE.BufferAttribute(I, 1);
    const F = I.slice(); for (let i = 0; i < F.length; i += 3) { const t = F[i]; F[i] = F[i + 1]; F[i + 1] = t; } idxB = new THREE.BufferAttribute(F, 1);
  }

  class Planet {
    constructor(body, pool, scene) {
      this.b = body; this.pool = pool; this.nodes = new Map(); this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group);
      this.K = 2.6; this.maxL = body.id === 'sable' ? 13 : 15; this.frame = 0; this.pending = 0; this.want = []; this.drawn = [];
      shared(); pool.body(body);
      this.ports = [0, 1, 2, 3].map(() => new THREE.Vector4());
      this.mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: body.id === 'sable' ? SABLE : VEYRA,
        uniforms: Object.assign({}, G, { tSlope: { value: null }, uUv: { value: new THREE.Vector4() }, uMorph: { value: new THREE.Vector2() }, uFU: { value: new THREE.Vector3() }, uFV: { value: new THREE.Vector3() }, uTexel: { value: 0.001 }, uPorts: { value: this.ports } })
      });
      this.rot = new THREE.Matrix4(); this.portList = Object.values(DV.PORTS).filter(p => p.body === body);
      // orientation of each face decides which winding faces outwards
      this.flip = TL.FN.map((n, i) => { const u = TL.FU[i], v = TL.FV[i]; return V.dot(V.cross(u, v), n) < 0; });
    }
    node(f, l, x, y) {
      const k = f + '/' + l + '/' + x + '/' + y; let n = this.nodes.get(k);
      if (!n) {
        const s = 2 / (1 << l), c = TL.faceDir(f, -1 + (x + .5) * s, -1 + (y + .5) * s, [0, 0, 0]);
        n = { k, f, l, x, y, c, size: this.b.R * s * Math.PI / 4, mesh: null, st: 0, used: 0, hmin: -200, hmax: l < 6 ? 6000 : 3000, kids: null };
        n.rad = n.size * 0.78; this.nodes.set(k, n);
      }
      return n;
    }
    ready(n, d) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('aDat', new THREE.BufferAttribute(d.dat, 4)); g.setAttribute('aNor', new THREE.BufferAttribute(d.nor, 4, true)); g.setAttribute('aGrid', gridAttr);
      g.setIndex(this.flip[n.f] ? idxB : idxA);
      const t = new THREE.DataTexture(d.tex, d.texN, d.texN, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
      const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.visible = false; m.receiveShadow = false;
      const s = 2 / (1 << n.l), L = this.b.R * Math.PI / 4, P = 1048576, u0 = ((-1 + n.x * s) * L % P + P) % P, v0 = ((-1 + n.y * s) * L % P + P) % P, uv = [u0, v0, s * L], mor = [n.size * this.K * 1.45, n.size * this.K * 1.92];
      m.onBeforeRender = () => { const U = this.mat.uniforms; U.tSlope.value = t; U.uUv.value.set(uv[0], uv[1], uv[2], 0); U.uMorph.value.set(n.l === 0 ? 1e12 : mor[0], n.l === 0 ? 2e12 : mor[1]); const a = this.fu[n.f], b = this.fv[n.f]; U.uFU.value.set(a[0], a[1], a[2]); U.uFV.value.set(b[0], b[1], b[2]); this.mat.uniformsNeedUpdate = true; };
      n.mesh = m; n.tex = t; n.center = d.center; n.hmin = d.hmin; n.hmax = d.hmax; n.rad = d.rad; n.st = 2; this.group.add(m);
    }
    request(n, pri) { if (n.st === 0) this.want.push([pri, n]); }
    // cam: camera position relative to the body centre in inertial axes; ang: body rotation
    update(cam, ang, frustum, texel) {
      this.frame++; this.want.length = 0; for (const n of this.drawn) n.mesh.visible = false; this.drawn.length = 0;
      this.ang = ang; const cf = V.rotZ(cam, -ang); this.cf = cf; this.camR = V.len(cf); this.camD = V.mul(cf, 1 / this.camR); this.camW = cam; this.frustum = frustum;
      this.mat.uniforms.uTexel.value = texel;
      this.fu = TL.FU.map(u => V.rotZ(u, ang)); this.fv = TL.FV.map(u => V.rotZ(u, ang));
      const low = this.b.R - 200; this.hc = this.camR > low ? Math.acos(low / this.camR) : 0;
      this.portList.forEach((p, i) => { const w = V.sub(V.rotZ(V.mul(p.d, this.b.R + p.elev), ang), cam); this.ports[i].set(w[0], w[1], w[2], 1); });
      this.missing = 0; for (let f = 0; f < 6; f++) this.visit(this.node(f, 0, 0, 0));
      this.want.sort((a, b) => a[0] - b[0]);
      let free = this.pool.free; for (const [, n] of this.want) { if (free-- <= 0) break; n.st = 1; this.pending++; this.pool.build(this.b, n.f, n.l, n.x, n.y, d => { this.pending--; this.ready(n, d); }); }
      if (this.nodes.size > 900 && this.frame % 60 === 0) this.prune();
      const c = Math.cos(ang), s = Math.sin(ang);
      for (const n of this.drawn) { const e = n.mesh.matrixWorld.elements, x = n.center[0] * c - n.center[1] * s - cam[0], y = n.center[0] * s + n.center[1] * c - cam[1], z = n.center[2] - cam[2]; e[0] = c; e[1] = s; e[2] = 0; e[3] = 0; e[4] = -s; e[5] = c; e[6] = 0; e[7] = 0; e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0; e[12] = x; e[13] = y; e[14] = z; e[15] = 1; n.mesh.visible = true; }
    }
    culled(n) {
      // behind the horizon?
      const a = Math.acos(clamp(V.dot(n.c, this.camD), -1, 1)), hr = Math.acos(clamp((this.b.R - 200) / (this.b.R + Math.max(0, n.hmax)), 0, 1)), r = n.rad / this.b.R;
      if (a > this.hc + hr + r * 1.05) return true;
      const p = V.sub(V.rotZ(V.mul(n.c, this.b.R + (n.hmin + n.hmax) / 2), this.ang), this.camW), rr = -(n.size * 0.74 + (n.hmax - n.hmin) / 2 + n.size * n.size / (4 * this.b.R)) - 30; for (const f of this.frustum) if (f[0] * p[0] + f[1] * p[1] + f[2] * p[2] < rr) return true;
      return false;
    }
    dist(n) {
      // distance to the nearest point of the tile, approximated on the sphere
      const a = Math.acos(clamp(V.dot(n.c, this.camD), -1, 1)), ha = n.size * 0.62 / this.b.R, da = Math.max(0, a - ha), top = this.b.R + clamp((n.hmax + n.hmin) / 2, 0, 1e9), q = this.camR;
      return Math.sqrt(Math.max(1, q * q + top * top - 2 * q * top * Math.cos(da)));
    }
    visit(n) {
      if (n.l > 1 && this.culled(n)) return true; n.used = this.frame;
      const d = this.dist(n), split = n.l < this.maxL && d < n.size * this.K;
      if (n.st !== 2) { this.request(n, n.l * 1e3 + d / n.size); this.missing++; return false; }
      if (split) {
        if (!n.kids) n.kids = [0, 1, 2, 3].map(i => { const k = this.node(n.f, n.l + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1)); if (k.st < 2) { const m = n.size * 0.02; k.hmin = n.hmin - m; k.hmax = n.hmax + m; } return k; });
        let ok = true; for (const k of n.kids) { k.used = this.frame; if (k.st !== 2 && !this.culled(k)) { ok = false; this.missing++; this.request(k, k.l * 1e3 + this.dist(k) / k.size); } }
        if (ok) { for (const k of n.kids) this.visit(k); return true; }
      }
      this.drawn.push(n); return true;
    }
    prune() {
      const L = [...this.nodes.values()].filter(n => n.st === 2 && n.l > 1 && n.used < this.frame - 120).sort((a, b) => a.used - b.used);
      for (let i = 0; i < L.length && this.nodes.size > 700; i++) { const n = L[i]; this.group.remove(n.mesh); n.mesh.geometry.dispose(); n.tex.dispose(); this.nodes.delete(n.k); const s = 1 << 0; const pk = n.f + '/' + (n.l - 1) + '/' + (n.x >> 1) + '/' + (n.y >> 1), P = this.nodes.get(pk); if (P) P.kids = null; n.st = 0; }
    }
  }

  DV.Planet = Planet; DV.TilePool = TilePool; DV.makeNoiseTex = makeNoiseTex; DV.makeCityTex = makeCityTex;
})();
