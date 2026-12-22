'use strict';
// Physically based materials for hardware: painted hulls, heat tiles, foil, trusses, solar cells.
// Reflections come from an analytic environment (planet below, sky or space above) instead of a captured one.
(function () {
  const DV = window.DV, V3 = THREE.Vector3;
  const E = DV.envU = {
    uEnvUp: { value: new V3(0, 0, 1) }, uEnvDip: { value: 0 }, uEnvSky: { value: new V3(.1, .2, .4) }, uEnvHor: { value: new V3(.4, .5, .6) }, uEnvGnd: { value: new V3(.1, .1, .1) }, uEnvSunC: { value: new V3() }, uEnvSunD: { value: new V3(1, 0, 0) },
    uKeyPos: { value: new V3() }, uKeyCol: { value: new V3() }
  };
  const ENV = /* glsl */`
  uniform vec3 uEnvUp, uEnvSky, uEnvHor, uEnvGnd, uEnvSunC, uEnvSunD, uKeyPos, uKeyCol; uniform float uEnvDip;
  vec3 envAt(vec3 d, float r) {
    float e = dot(d, uEnvUp) - uEnvDip, w = .015 + r * .9; float t = smoothstep(-w, w, e);
    vec3 c = mix(uEnvGnd, mix(uEnvHor, uEnvSky, smoothstep(0.0, .55 + r * .4, e)), t);
    c += uEnvHor * exp(-e * e / (.004 + r * r * .3)) * .55 * (1. - r * .6); return c;
  }`;
  function patch(m) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, E);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + ENV)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          { vec3 nW = inverseTransformDirection(geometryNormal, viewMatrix), vW = inverseTransformDirection(geometryViewDir, viewMatrix);
            irradiance += envAt(nW, 1.0) * PI; vec3 rW = reflect(-vW, nW); radiance += envAt(normalize(mix(rW, nW, material.roughness * material.roughness)), material.roughness);
            vec3 kp = (viewMatrix * vec4(uKeyPos, 1.0)).xyz - geometryPosition; float kd = dot(kp, kp) + 4.0; irradiance += uKeyCol * max(0.0, dot(geometryNormal, kp) / sqrt(kd) * .85 + .15) / kd * PI; }`);
    };
    m.customProgramCacheKey = () => 'dv-env'; return m;
  }
  const std = o => patch(new THREE.MeshStandardMaterial(o));

  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  function tex(c, srgb, rep) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (rep && rep.length) t.repeat.set(rep[0], rep[1]); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; }
  // normal map from a height canvas (white = high)
  function normalFrom(hc, k) {
    const w = hc.width, h = hc.height, s = hc.getContext('2d').getImageData(0, 0, w, h).data, o = cv(w, h), g = o.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) { const yu = (y ? y - 1 : 0) * w, yd = (y < h - 1 ? y + 1 : y) * w, y0 = y * w; for (let x = 0; x < w; x++) { const l = s[(y0 + (x ? x - 1 : w - 1)) * 4], r = s[(y0 + (x < w - 1 ? x + 1 : 0)) * 4], u = s[(yu + x) * 4], b = s[(yd + x) * 4]; const nx = (l - r) * k / 255, ny = (b - u) * k / 255, q = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y0 + x) * 4; d[i] = (nx * q * .5 + .5) * 255; d[i + 1] = (ny * q * .5 + .5) * 255; d[i + 2] = (q * .5 + .5) * 255; d[i + 3] = 255; } }
    g.putImageData(im, 0, 0); return o;
  }
  const grey = v => { v = Math.max(0, Math.min(255, v | 0)); return `rgb(${v},${v},${v})`; };

  // generic tiling panel set
  function panels(seed, base, opts) {
    opts = opts || {}; const S = 1024, r = DV.rng(seed), a = cv(S), ro = cv(S), hi = cv(S), A = a.getContext('2d'), R = ro.getContext('2d'), H = hi.getContext('2d');
    A.fillStyle = `rgb(${base})`; A.fillRect(0, 0, S, S); R.fillStyle = grey((opts.rough || .55) * 255); R.fillRect(0, 0, S, S); H.fillStyle = grey(128); H.fillRect(0, 0, S, S);
    const cut = (x, y, w, h, d) => {
      if (d > 0 && (w > 90 || h > 90) && (d > 2 || r() < .8)) { if (w > h) { const k = Math.round(w * (.35 + .3 * r()) / 16) * 16; cut(x, y, k, h, d - 1); cut(x + k, y, w - k, h, d - 1); } else { const k = Math.round(h * (.35 + .3 * r()) / 16) * 16; cut(x, y, w, k, d - 1); cut(x, y + k, w, h - k, d - 1); } return; }
      const v = r(), b = (r() - .5) * (opts.vary || .12); A.fillStyle = b > 0 ? `rgba(255,255,255,${b})` : `rgba(0,0,0,${-b})`; A.fillRect(x, y, w, h);
      if (opts.accent && v < .06) { A.fillStyle = opts.accent; A.globalAlpha = .8; A.fillRect(x + 4, y + 4, w - 8, h - 8); A.globalAlpha = 1; }
      R.fillStyle = `rgba(${v > .5 ? '255,255,255' : '0,0,0'},${r() * .18})`; R.fillRect(x, y, w, h);
      A.strokeStyle = 'rgba(20,22,26,.55)'; A.lineWidth = 1.5; A.strokeRect(x + .5, y + .5, w, h); H.strokeStyle = grey(70); H.lineWidth = 3; H.strokeRect(x + .5, y + .5, w, h);
      if (v > .55) { H.fillStyle = grey(150); H.fillRect(x + 8, y + 8, w - 16, h - 16); }
      if (v > .3) { A.fillStyle = 'rgba(30,30,34,.45)'; H.fillStyle = grey(170); for (let i = 8; i < w - 4; i += 16) { A.fillRect(x + i, y + 5, 2, 2); A.fillRect(x + i, y + h - 6, 2, 2); H.fillRect(x + i, y + 5, 2, 2); } }
      if (v < .12 && w > 50 && h > 50) { A.fillStyle = 'rgba(28,30,34,.85)'; for (let i = 0; i < 6; i++) { A.fillRect(x + w * .25, y + h * .3 + i * h * .07, w * .5, h * .03); H.fillStyle = grey(60); H.fillRect(x + w * .25, y + h * .3 + i * h * .07, w * .5, h * .03); } }
    };
    cut(0, 0, S, S, 6);
    for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * S, l = 30 + r() * 140; const g = A.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(40,34,28,${.10 * r()})`); g.addColorStop(1, 'rgba(40,34,28,0)'); A.fillStyle = g; A.fillRect(x, y, 2 + r() * 9, l); }
    if (opts.emissive) {
      const em = cv(S), M = em.getContext('2d'); M.fillStyle = '#000'; M.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = 0; i < 26; i++) if (r() < .72) { const x = i * 39 + 10, y = 120 + j * 256, c = r() < .8 ? `rgb(255,${200 + r() * 40 | 0},${130 + r() * 70 | 0})` : '#cfe6ff'; A.fillStyle = '#0a0c10'; A.fillRect(x, y, 18, 12); R.fillStyle = grey(20); R.fillRect(x, y, 18, 12); if (r() < .7) { M.fillStyle = c; M.globalAlpha = .4 + .6 * r(); M.fillRect(x + 1, y + 1, 16, 10); M.globalAlpha = 1; } } return { map: a, rough: ro, height: hi, em };
    }
    return { map: a, rough: ro, height: hi };
  }
  function mat(p, o, rep) { rep = rep || [1, 1]; const m = std(Object.assign({ map: tex(p.map, true, rep), roughnessMap: tex(p.rough, false, rep), normalMap: tex(normalFrom(p.height, 1.1), false, rep), roughness: 1, metalness: .15 }, o)); if (p.em) { m.emissiveMap = tex(p.em, true, rep); m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 1.2; } return m; }

  function solarTex() {
    const S = 512, c = cv(S), g = c.getContext('2d'), r = DV.rng(5), ro = cv(S), R = ro.getContext('2d'); g.fillStyle = '#b9b2a2'; g.fillRect(0, 0, S, S); R.fillStyle = grey(140); R.fillRect(0, 0, S, S);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const h = 218 + r() * 14, l = 11 + r() * 5; g.fillStyle = `hsl(${h},62%,${l}%)`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); R.fillStyle = grey(50 + r() * 20); R.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); g.strokeStyle = 'rgba(180,190,215,.35)'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x * 64 + i * 16, y * 64 + 2); g.lineTo(x * 64 + i * 16, y * 64 + 62); g.stroke(); } g.strokeStyle = 'rgba(180,190,215,.15)'; for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(x * 64 + 2, y * 64 + i * 5); g.lineTo(x * 64 + 62, y * 64 + i * 5); g.stroke(); } }
    return { map: c, rough: ro };
  }
  function foil(color) { const S = 512, r = DV.rng(9), h = cv(S), g = h.getContext('2d'); g.fillStyle = grey(128); g.fillRect(0, 0, S, S); for (let i = 0; i < 900; i++) { const x = r() * S, y = r() * S, s = 10 + r() * 60, a = r() * 6.3; g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${.05 + r() * .12})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.lineTo(x + Math.cos(a + 1) * s * .7, y + Math.sin(a + 1) * s * .7); g.fill(); } return std({ color, metalness: .92, roughness: .34, normalMap: tex(normalFrom(h, 5), false, [2, 2]) }); }

  let lib = null;
  function library() {
    if (lib) return lib; const sol = solarTex();
    lib = {
      white: mat(panels(11, '214,214,208', { rough: .55 }), {}, [1, 1]), grey: mat(panels(23, '138,141,146', { rough: .5, vary: .2 }), { metalness: .35 }, [1, 1]), dark: mat(panels(31, '58,61,67', { rough: .5, vary: .2 }), { metalness: .5 }, [1, 1]),
      hab: mat(panels(47, '208,206,198', { rough: .5, emissive: true }), {}, [1, 1]), yellow: mat(panels(53, '196,142,38', { rough: .5, vary: .15 }), {}, [1, 1]), rust: mat(panels(67, '124,84,62', { rough: .75, vary: .3, accent: 'rgb(70,60,54)' }), { metalness: .3 }, [1, 1]),
      truss: std({ color: 0xb4b7bb, metalness: .75, roughness: .42 }), steel: std({ color: 0x8c8f94, metalness: .95, roughness: .3 }), black: std({ color: 0x101216, metalness: .3, roughness: .6 }),
      gold: foil(0xd9a441), silver: foil(0xc9ccd2), glass: std({ color: 0x05070a, metalness: .1, roughness: .06 }), radiator: std({ color: 0xe6e8ea, metalness: .05, roughness: .35 }),
      solar: std({ map: tex(sol.map, true, [1, 1]), roughnessMap: tex(sol.rough, false, [1, 1]), roughness: 1, metalness: .35, side: THREE.DoubleSide }),
      orange: std({ color: 0xd9541e, metalness: .1, roughness: .5 }), concrete: null, copper: std({ color: 0xb87348, metalness: 1, roughness: .28 }),
      lampW: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.6, 7.6) }), lampG: new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, 7, 1.6) }), lampR: new THREE.MeshBasicMaterial({ color: new THREE.Color(8, .5, .3) }), lampA: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, .8) }), lampB: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.2, 9) })
    };
    lib.solar.map.repeat = lib.solar.roughnessMap.repeat; return lib;
  }

  // collects geometry per material and merges it into few draw calls
  class Kit {
    constructor() { this.g = new Map(); }
    add(mat, geo, m4) { if (geo.index) geo = geo.toNonIndexed(); if (m4) geo.applyMatrix4(m4); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); if (!this.g.has(mat)) this.g.set(mat, []); this.g.get(mat).push(geo); return this; }
    // axis helpers: everything is placed with position, and a rotation that turns +y onto `dir`
    static at(p, dir, roll, s) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(); if (dir) q.setFromUnitVectors(new V3(0, 1, 0), new V3(...dir).normalize()); if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), roll)); return m.compose(new V3(...p), q, s ? new V3(...s) : new V3(1, 1, 1)); }
    cyl(mat, r1, r2, h, p, dir, seg, open, uvk) { const g = new THREE.CylinderGeometry(r2, r1, h, seg || 28, 1, !!open); if (uvk) scaleUV(g, uvk[0], uvk[1]); return this.add(mat, g, Kit.at(p, dir)); }
    box(mat, w, h, d, p, dir, roll, uvk) { const g = new THREE.BoxGeometry(w, h, d); if (uvk) scaleUV(g, uvk[0], uvk[1]); return this.add(mat, g, Kit.at(p, dir, roll)); }
    sph(mat, r, p, seg, s) { return this.add(mat, new THREE.SphereGeometry(r, seg || 16, (seg || 16) * .6 | 0), Kit.at(p, null, 0, s)); }
    tor(mat, R, r, p, dir, seg, arc) { const g = new THREE.TorusGeometry(R, r, 10, seg || 48, arc || DV.TAU); g.rotateX(Math.PI / 2); return this.add(mat, g, Kit.at(p, dir)); }
    strut(mat, a, b, r) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return this.add(mat, new THREE.CylinderGeometry(r, r, l, 6, 1, true), Kit.at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [d[0] / l, d[1] / l, d[2] / l])); }
    // square lattice truss from a to b
    truss(mat, a, b, w, r, up) {
      const d = DV.V.sub(b, a), L = DV.V.len(d), y = DV.V.mul(d, 1 / L); let x = DV.V.norm(DV.V.cross(y, up || (Math.abs(y[2]) < .9 ? [0, 0, 1] : [1, 0, 0]))), z = DV.V.cross(x, y); const n = Math.max(1, Math.round(L / w)), h = w / 2, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(c => DV.V.add(DV.V.mul(x, c[0] * h), DV.V.mul(z, c[1] * h))), P = (i, k) => DV.V.add(DV.V.mad(a, y, L * i / n), C[k & 3]);
      for (let k = 0; k < 4; k++) this.strut(mat, P(0, k), P(n, k), r); for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) { this.strut(mat, P(i, k), P(i, k + 1), r * .6); if (i < n) this.strut(mat, P(i, k + (i & 1)), P(i + 1, k + 1 - (i & 1)), r * .55); } return this;
    }
    build(parent, shadow) { for (const [m, L] of this.g) { const g = THREE.mergeGeometries(L.map(x => { if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2)); return x; })); const me = new THREE.Mesh(g, m); const lit = !m.isMeshBasicMaterial; me.castShadow = lit && shadow !== false; me.receiveShadow = lit; me.frustumCulled = false; parent.add(me); } return parent; }
  }
  function scaleUV(g, u, v) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; }

  DV.Mat = { std, patch, panels, mat, tex, cv, normalFrom, grey, library, foil }; DV.Kit = Kit; DV.scaleUV = scaleUV;
})();
