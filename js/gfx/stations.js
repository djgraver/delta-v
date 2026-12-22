'use strict';
// Stations, wrecks and ground complexes. Station body axes: +y docking axis (port at the +y end), +z away from the planet.
(function () {
  const DV = window.DV, Kit = DV.Kit, V = DV.V, TAU = DV.TAU;

  // docking port with target cross, approach lights and floodlights; face at y, axis +-y
  function port(kit, L, y, sgn) {
    const g = new Kit(); DV.dockRing(g, L, 0, .86, false); g.cyl(L.grey, 1.55, 1.25, 1.1, [0, -.75, 0], null, 36, false, [6, 1]);
    // alignment target: a cross that stands proud of its back plate, so misalignment is visible
    g.cyl(L.white, .30, .30, .02, [0, -.06, 0], null, 28); g.box(L.black, .5, .012, .035, [0, -.045, 0]); g.box(L.black, .035, .012, .5, [0, -.045, 0]); g.box(L.lampG, .15, .02, .018, [0, .16, 0]); g.box(L.lampG, .018, .02, .15, [0, .16, 0]); g.cyl(L.steel, .008, .008, .2, [0, .06, 0], null, 6);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, c = Math.cos(a), s = Math.sin(a); g.sph(i < 2 ? L.lampG : L.lampR, .07, [c * 1.42, -.14, s * 1.42], 8); g.box(L.dark, .22, .2, .22, [c * 1.42, -.3, s * 1.42]); }
    for (const x of [-1, 1]) { g.strut(L.truss, [x * 1.2, -.6, 0], [x * 2.3, -.2, 0], .05); g.cyl(L.dark, .16, .24, .3, [x * 2.3, -.1, 0], [-x * .25, 1, 0], 14); g.cyl(L.lampW, .19, .19, .03, [x * 2.3 - x * .04, .06, 0], [-x * .25, 1, 0], 14); }
    for (const [m, l] of g.g) for (const q of l) { if (sgn < 0) q.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI)); q.translate(0, y, 0); kit.add(m, q); }
  }
  function solarWing(kit, L, p, dir, n, w, h) {           // panels marching along dir
    kit.strut(L.truss, p, V.mad(p, dir, n * (w + .4) + 1), .16);
    for (let i = 0; i < n; i++) { const c = V.mad(p, dir, 1.2 + (i + .5) * (w + .35)); for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(w, h, .06); DV.scaleUV(g, 1, h / w); const m = new THREE.Matrix4().makeTranslation(c[0], c[1] + s * (h / 2 + .5), c[2]); if (Math.abs(dir[2]) > .5) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); kit.add(L.solar, g, m); } }
  }
  const strobes = (L, list) => { const g = new THREE.Group(); for (const [m, p, r] of list) { const q = new THREE.Mesh(new THREE.SphereGeometry(r || .25, 10, 8), m); q.position.set(...p); q.frustumCulled = false; g.add(q); } return g; };

  const BUILD = {
    // Halden Orbital: spine, spun ring and big solar truss
    ring(L) {
      const root = new THREE.Group(), k = new Kit();
      k.cyl(L.white, 2.3, 2.3, 9, [0, 24, 0], null, 40, false, [3, 1.5]); k.cyl(L.grey, 2.3, 1.55, 1.6, [0, 29.3, 0], null, 40, false, [3, .4]); port(k, L, 31.6, 1);
      k.cyl(L.gold, 2.6, 2.6, 2.4, [0, 18, 0], null, 40); k.cyl(L.hab, 3.1, 3.1, 11, [0, 11, 0], null, 48, false, [2, 1]); k.cyl(L.dark, 3.4, 3.4, .5, [0, 16.7, 0], null, 48); k.cyl(L.dark, 3.4, 3.4, .5, [0, 5.4, 0], null, 48);
      k.cyl(L.grey, 2.1, 2.1, 8, [0, 1, 0], null, 36, false, [2, 1]); k.cyl(L.white, 3.2, 3.2, 12, [0, -22, 0], null, 48, false, [3, 2]); k.cyl(L.silver, 2.7, 2.7, 6, [0, -13, 0], null, 40); k.cyl(L.grey, 3.2, 1.55, 1.6, [0, -28.9, 0], null, 40); k.cyl(L.grey, 1.55, 3.2, 1.6, [0, -28.9, 0], null, 40, true); port(k, L, -31.2, -1);
      // side nodes
      for (const s of [-1, 1]) { k.cyl(L.white, 1.9, 1.9, 7, [s * 6.4, 11, 0], [s, 0, 0], 32, false, [2, 1]); k.sph(L.white, 1.9, [s * 9.9, 11, 0], 28, [.55, 1, 1]); k.cyl(L.gold, 1.5, 1.5, 6, [0, 24, s * 5], [0, 0, s], 28); k.sph(L.gold, 1.5, [0, 24, s * 8], 24, [1, 1, .5]); }
      k.sph(L.glass, 1.7, [0, 18, -3.0], 24); for (let i = 0; i < 6; i++) k.strut(L.steel, [0, 18, -4.75], [Math.cos(i * TAU / 6) * 1.6, 18 + Math.sin(i * TAU / 6) * 1.6, -2.8], .07);
      // main truss and arrays
      k.truss(L.truss, [-58, -3, 0], [58, -3, 0], 2.4, .10); for (const s of [-1, 1]) { for (const z of [-1, 1]) { solarWing(k, L, [s * 38, -3, z * 1.4], [0, 0, z], 5, 4.4, 9); solarWing(k, L, [s * 53, -3, z * 1.4], [0, 0, z], 5, 4.4, 9); } for (let i = 0; i < 4; i++) k.box(L.radiator, 2.6, 8.5, .1, [s * (9 + i * 3.1), -8.6, 0]); }
      k.truss(L.truss, [0, -3, 1.6], [0, -3, 15], 1.6, .07); k.add(L.white, new THREE.SphereGeometry(3.4, 32, 10, 0, TAU, 0, .95), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -3, 19.5)); k.cyl(L.steel, .07, .07, 3.6, [0, -3, 17.5], [0, 0, 1], 8); k.sph(L.grey, .35, [0, -3, 19.4], 12);
      for (let i = 0; i < 5; i++) k.strut(L.steel, [2 - i, -16, 3], [2.5 - i * 1.4, -16 - i, 6 + (i % 3)], .05);
      k.build(root);
      // spun habitat
      const ring = new THREE.Group(), q = new Kit(), R = 27; const t = new THREE.TorusGeometry(R, 2.5, 22, 128); DV.scaleUV(t, 18, 2); t.rotateX(Math.PI / 2); q.add(L.hab, t); q.tor(L.dark, R, 2.56, [0, 0, 0], null, 128); { const l = q.g.get(L.dark); l.pop(); }
      for (let i = 0; i < 16; i++) { const a = i * TAU / 16; const g = new THREE.TorusGeometry(2.62, .13, 8, 32); g.rotateZ(0); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(R, 0, 0))); q.add(L.steel, g); }
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6, c = Math.cos(a), s = Math.sin(a); q.cyl(i % 2 ? L.white : L.grey, .95, .95, R - 5, [c * (R + 1) / 2, 0, s * (R + 1) / 2], [c, 0, s], 24, false, [1, 4]); } q.cyl(L.steel, 3.2, 3.2, 3.4, [0, 0, 0], null, 40); q.tor(L.dark, 3.2, .25, [0, 1.7, 0]); q.tor(L.dark, 3.2, .25, [0, -1.7, 0]);
      q.build(ring); ring.position.y = 1; root.add(ring);
      const st = strobes(L, [[L.lampR, [-59, -3, 0], .3], [L.lampG, [59, -3, 0], .3], [L.lampW, [0, 32, 3.2], .16], [L.lampW, [0, -32, 3.2], .16], [L.lampA, [0, -3, 23], .25]]); root.add(st);
      return { root, spin: ring, spinRate: .105, strobes: st, ports: [{ p: [0, 31.75, 0], n: [0, 1, 0] }, { p: [0, -31.35, 0], n: [0, -1, 0] }], floods: [[0, 36, 0], [0, -36, 0]], R: 64,
        solid: [['c', [0, -29, 0], [0, 29.5, 0], 3.2], ['c', [-59, -3, 0], [59, -3, 0], 1.6], ['b', [-45.5, -3, 0], [10, 10, 26]], ['b', [45.5, -3, 0], [10, 10, 26]], ['t', [0, 1, 0], R, 2.7], ['c', [0, -3, 0], [0, -3, 20], 2.5]] };
    },
    // Cinder Yard: open dry-dock cage around a half-stripped hull
    yard(L) {
      const root = new THREE.Group(), k = new Kit(), W = 17, A = -46, B = 14; const C = [[-W, -W], [W, -W], [W, W], [-W, W]];
      for (const [x, z] of C) k.truss(L.rust, [x, A, z], [x, B, z], 2.2, .14); for (let y = A; y <= B; y += 20) for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; k.truss(L.truss, [a[0], y, a[1]], [b[0], y, b[1]], 1.8, .09); }
      k.cyl(L.rust, 3.4, 3.4, 13, [0, 24, 0], null, 44, false, [3, 2]); k.cyl(L.hab, 4.2, 4.2, 7, [0, 15.5, 0], null, 48, false, [2, 1]); k.cyl(L.rust, 3.4, 1.55, 2, [0, 31.4, 0], null, 40); port(k, L, 34.1, 1); for (const [x, z] of C) k.strut(L.truss, [x, B, z], [x * .2, 19, z * .2], .28);
      // the hulk
      k.cyl(L.rust, 6.2, 6.6, 18, [0, -22, 0], null, 40, true, [5, 3]); k.cyl(L.dark, 5.9, 6.2, 17, [0, -22, 0], null, 40, true); for (let i = 0; i < 7; i++) k.tor(L.steel, 6.35, .16, [0, -31 - i * 2, 0], null, 40, i > 3 ? 4.2 : TAU); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; k.strut(L.steel, [Math.cos(a) * 6.3, -31, Math.sin(a) * 6.3], [Math.cos(a) * 6.3, -43 + (i % 4) * 2, Math.sin(a) * 6.3], .12); } k.sph(L.rust, 6.5, [0, -13, 0], 36, [1, .55, 1]);
      for (const [x, z, h] of [[-11, 3, 7], [10, -5, 9], [9, 8, 6]]) { k.cyl(L.yellow, 1.5, 1.5, h, [x, -8, z], null, 20, false, [1, 1]); k.sph(L.yellow, 1.5, [x, -8 + h / 2, z], 20, [1, .5, 1]); }
      for (const [x, y, z, d] of [[W, -20, 0, -1], [-W, -34, 4, 1]]) { k.box(L.yellow, 2, 2.4, 3, [x, y, z]); k.truss(L.yellow, [x, y, z], [x + d * 9, y + 4, z + 2], 1, .06); k.strut(L.steel, [x + d * 9, y + 4, z + 2], [x + d * 10.5, y + 1, z + 1], .12); }
      for (const s of [-1, 1]) { k.truss(L.truss, [s * W, 8, 0], [s * 40, 8, 0], 1.8, .08); for (const z of [-1, 1]) solarWing(k, L, [s * 34, 8, z], [0, 0, z], 4, 4.4, 7); for (let i = 0; i < 3; i++) k.box(L.radiator, .1, 9, 4, [s * (W + 3 + i * 3), 0, 0]); }
      k.build(root); const lamps = []; for (let i = 0; i < 4; i++) for (const y of [-40, -20, 0]) lamps.push([L.lampA, [C[i][0], y + 6, C[i][1]], .24]); lamps.push([L.lampR, [-41, 8, 0], .3], [L.lampG, [41, 8, 0], .3], [L.lampW, [0, 34, 3.4], .16]); const st = strobes(L, lamps); root.add(st);
      const wk = []; for (let i = 0; i < 6; i++) wk.push([(i % 2 ? 1 : -1) * 6.6, -16 - i * 4, 2 - i]);
      return { root, strobes: st, welds: wk, ports: [{ p: [0, 34.25, 0], n: [0, 1, 0] }], floods: [[0, 38, 0]], R: 60, solid: [['c', [0, 11, 0], [0, 32, 0], 4], ['b', [0, -16, 0], [W + 1.5, 31, W + 1.5]], ['c', [-41, 8, 0], [41, 8, 0], 1.4], ['b', [34, 8, 0], [10, 8, 20]], ['b', [-34, 8, 0], [10, 8, 20]]] };
    },
    // The Wheel: a spun-gravity hotel. The hub port turns with it.
    wheel(L) {
      const root = new THREE.Group(), k = new Kit(), R = 62; for (const y of [-7, 7]) { const t = new THREE.TorusGeometry(R, 4.2, 22, 180); DV.scaleUV(t, 36, 3); t.rotateX(Math.PI / 2); k.add(L.hab, t, new THREE.Matrix4().makeTranslation(0, y, 0)); k.tor(L.gold, R + 4.25, .35, [0, y, 0], null, 160); }
      for (let i = 0; i < 24; i++) { const a = i * TAU / 24, c = Math.cos(a), s = Math.sin(a); k.cyl(i % 3 ? L.grey : L.white, 1.4, 1.4, 9, [c * R, 0, s * R], null, 16); }
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8, c = Math.cos(a), s = Math.sin(a); for (const y of [-7, 7]) { k.cyl(L.white, 1.3, 1.3, R - 9, [c * (R + 2) / 2, y * .8, s * (R + 2) / 2], [c, 0, s], 24, false, [1, 6]); } k.strut(L.steel, [c * 6, 12, s * 6], [c * (R - 4), 7, s * (R - 4)], .12); k.strut(L.steel, [c * 6, -12, s * 6], [c * (R - 4), -7, s * (R - 4)], .12); }
      k.cyl(L.hab, 6, 6, 26, [0, 0, 0], null, 56, false, [3, 2]); k.sph(L.glass, 5.6, [0, -13, 0], 40, [1, .8, 1]); k.cyl(L.gold, 6.3, 6.3, 1.2, [0, 13, 0], null, 56); k.cyl(L.white, 5.6, 1.6, 6, [0, 16.5, 0], null, 48, false, [4, 1]); k.cyl(L.grey, 1.55, 1.55, 3.4, [0, 21, 0], null, 36); port(k, L, 23.6, 1);
      k.build(root); const l = []; for (let i = 0; i < 24; i++) { const a = i * TAU / 24; l.push([i % 2 ? L.lampA : L.lampW, [Math.cos(a) * (R + 4.6), 0, Math.sin(a) * (R + 4.6)], .28]); } const st = strobes(L, l); root.add(st);
      return { root, strobes: st, ports: [{ p: [0, 23.75, 0], n: [0, 1, 0] }], floods: [[0, 28, 0]], R: 72, solid: [['c', [0, -12, 0], [0, 12, 0], 6.4], ['c', [0, 12, 0], [0, 21.5, 0], 3], ['t', [0, 7, 0], R, 4.6], ['t', [0, -7, 0], R, 4.6], ['s', 8, R, 1.6, 5.6], ['s', 8, R, 1.6, -5.6]] };
    },
    outpost(L) {
      const root = new THREE.Group(), k = new Kit(); k.cyl(L.white, 2.2, 2.2, 8, [0, 5, 0], null, 36, false, [3, 1.5]); k.cyl(L.grey, 2.2, 1.55, 1.3, [0, 9.6, 0], null, 36); port(k, L, 11.6, 1); k.cyl(L.gold, 2.0, 2.0, 4, [0, -1.2, 0], null, 36); k.cyl(L.hab, 2.5, 2.5, 7, [0, -7, 0], null, 40, false, [2, 1]); k.cyl(L.steel, 1.2, .5, 2, [0, -11.4, 0], null, 24);
      for (const s of [-1, 1]) { solarWing(k, L, [s * 2, -1.2, 0], [s, 0, 0], 4, 4.4, 5); k.sph(L.gold, 1.1, [0, -1.2, s * 2.6], 18); } k.truss(L.truss, [0, 3, 2], [0, 3, 9], 1, .05); k.add(L.white, new THREE.SphereGeometry(2.6, 28, 9, 0, TAU, 0, .95), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 3, 12)); k.build(root);
      const st = strobes(L, [[L.lampR, [-21, -1.2, 0], .2], [L.lampG, [21, -1.2, 0], .2], [L.lampA, [0, -13, 0], .18]]); root.add(st); return { root, strobes: st, ports: [{ p: [0, 11.75, 0], n: [0, 1, 0] }], floods: [[0, 16, 0]], R: 25, solid: [['c', [0, -11, 0], [0, 9.5, 0], 2.6], ['b', [12, -1.2, 0], [10, 6, .6]], ['b', [-12, -1.2, 0], [10, 6, .6]]] };
    },
    // small crewed capsule for rescues
    capsule(L) {
      const root = new THREE.Group(), k = new Kit(); k.cyl(L.silver, 2.1, 2.1, 4.5, [0, -3.2, 0], null, 36); k.cyl(L.grey, 2.2, 1.55, 3.6, [0, .9, 0], null, 36, false, [4, 1]); port(k, L, 4.0, 1); k.cyl(L.copper, 1.1, .4, 1.6, [0, -6.2, 0], null, 28, true); for (const s of [-1, 1]) k.box(L.glass, .1, .8, .7, [s * 1.86, 1.0, .1], [-s * .18, 1, 0]);
      solarWing(k, L, [2, -3.4, 0], [1, 0, 0], 2, 2.6, 2.4); k.strut(L.truss, [-2, -3.4, 0], [-3.4, -3.6, .5], .08); k.build(root); const st = strobes(L, [[L.lampR, [0, 1, 2.0], .14], [L.lampA, [0, 1, -2.0], .14]]); root.add(st); return { root, strobes: st, ports: [{ p: [0, 4.15, 0], n: [0, 1, 0] }], floods: [[0, 8, 0]], R: 9, solid: [['c', [0, -4.8, 0], [0, 1.6, 0], 2.1], ['b', [6, -3.4, 0], [4, 3, .3]]] };
    },
    // the lost survey ship Halcyon
    wreck(L) {
      const root = new THREE.Group(), k = new Kit(); k.cyl(L.rust, 3.6, 3.6, 16, [0, 6, 0], null, 40, false, [4, 3]); k.cyl(L.dark, 3.7, 1.55, 4, [0, 16, 0], null, 40); port(k, L, 19.6, 1); k.cyl(L.hab, 4.6, 4.6, 6, [0, -5, 0], null, 44, false, [2, 1]); k.truss(L.truss, [0, -8, 0], [0, -30, 0], 3, .13); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .4; if (i < 2) { k.cyl(L.gold, 2.2, 2.2, 8, [Math.cos(a) * 3.6, -16, Math.sin(a) * 3.6], null, 28); k.sph(L.gold, 2.2, [Math.cos(a) * 3.6, -12, Math.sin(a) * 3.6], 24, [1, .6, 1]); k.sph(L.gold, 2.2, [Math.cos(a) * 3.6, -20, Math.sin(a) * 3.6], 24, [1, .6, 1]); } k.cyl(L.copper, 1.5, .6, 3, [Math.cos(a) * 1.9, -32, Math.sin(a) * 1.9], null, 28, true); }
      k.tor(L.white, 9, .8, [0, -5, 0], null, 64, 4.4); for (let i = 0; i < 4; i++) { const a = -i * 1.3; k.strut(L.steel, [0, -5, 0], [Math.cos(a) * 9, -5, Math.sin(a) * 9], .25); } solarWing(k, L, [4, 4, 0], [1, 0, 0], 3, 4, 5); k.strut(L.truss, [-3.5, 4, 0], [-9, 5.5, 1.5], .16); k.build(root);
      const st = strobes(L, [[L.lampR, [0, 12, 3.7], .16]]); root.add(st); return { root, strobes: st, ports: [{ p: [0, 19.75, 0], n: [0, 1, 0] }], floods: [[0, 24, 0]], R: 34, solid: [['c', [0, -4, 0], [0, 15, 0], 4], ['c', [0, -30, 0], [0, -8, 0], 4.6], ['t', [0, -5, 0], 9, 1], ['b', [12, 4, 0], [8, 6, .4]]] };
    },
    satellite(L) { const root = new THREE.Group(), k = new Kit(); k.box(L.gold, 1.5, 2.0, 1.5, [0, 0, 0]); k.box(L.white, 1.55, .3, 1.55, [0, .6, 0]); for (const s of [-1, 1]) solarWing(k, L, [s * .8, 0, 0], [s, 0, 0], 2, 1.4, 1.1); k.add(L.white, new THREE.SphereGeometry(1, 24, 8, 0, TAU, 0, .95), new THREE.Matrix4().makeTranslation(0, 1.2, 0)); k.build(root); return { root, ports: [], R: 5, solid: [['c', [0, -.5, 0], [0, .5, 0], 1.2]] }; }
  };
  DV.buildStation = id => { const u = BUILD[id](DV.Mat.library()); u.pose = t => { if (u.spin) u.spin.rotation.y = u.spinRate * t % TAU; if (u.strobes) u.strobes.children.forEach((c, i) => { const ph = (t * .8 + i * .13) % 1; c.visible = i < 2 || ph < .18 || c.material === DV.Mat.library().lampA && u.strobes.children.length > 8; }); }; u.pose(0); return u; };

  // ---------- spaceport ----------
  // local axes: x east, y north, z up. The ship stands at the origin.
  DV.buildPort = p => {
    const L = DV.Mat.library(), root = new THREE.Group(), k = new Kit(), moon = p.body.id === 'sable', S = 1024, r = DV.rng(p.id.length * 97 + 3);
    // painted apron
    const c = DV.Mat.cv(S), g = c.getContext('2d'); const base = moon ? '96,96,98' : p.id === 'ridgeway' ? '150,132,108' : '122,121,117'; g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = (r() - .5) * .09; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x * 64, y * 64, 64, 64); } g.strokeStyle = 'rgba(40,40,42,.5)'; g.lineWidth = 1.5; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, S); g.moveTo(0, i * 64); g.lineTo(S, i * 64); g.stroke(); }
    const C = S / 2; let q = g.createRadialGradient(C, C, 0, C, C, 330); q.addColorStop(0, 'rgba(16,14,12,.86)'); q.addColorStop(.35, 'rgba(26,22,18,.45)'); q.addColorStop(1, 'rgba(30,26,22,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) { const a = r() * TAU, d = 40 + r() * 330; g.strokeStyle = `rgba(20,17,14,${.05 + .12 * r()})`; g.lineWidth = 2 + r() * 16; g.beginPath(); g.moveTo(C + Math.cos(a) * 30, C + Math.sin(a) * 30); g.lineTo(C + Math.cos(a) * d, C + Math.sin(a) * d); g.stroke(); }
    g.strokeStyle = 'rgba(236,232,220,.85)'; g.lineWidth = 9; g.beginPath(); g.arc(C, C, 205, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(C, C, 300, 0, 7); g.stroke(); g.strokeStyle = '#d79a22'; g.lineWidth = 11; g.setLineDash([42, 30]); g.beginPath(); g.arc(C, C, 252, 0, 7); g.stroke(); g.setLineDash([]); g.strokeStyle = 'rgba(236,232,220,.8)'; g.lineWidth = 10; for (let i = 0; i < 4; i++) { g.save(); g.translate(C, C); g.rotate(i * TAU / 4); g.beginPath(); g.moveTo(0, 90); g.lineTo(0, 170); g.stroke(); g.restore(); }
    g.fillStyle = 'rgba(236,232,220,.75)'; g.font = '700 64px Saira, sans-serif'; g.textAlign = 'center'; g.fillText('PAD 3', C, C + 372); g.fillText(p.name.toUpperCase(), C, C - 330);
    const t = DV.Mat.tex(c, true), con = DV.Mat.std({ map: t, roughness: .92, metalness: 0 }); const D = 150; const apron = new THREE.PlaneGeometry(D, D); apron.translate(0, 0, .10); k.add(con, apron); k.box(L.grey, D, D, 6, [0, 0, -3.0]);
    const lamp = []; for (let i = 0; i < 24; i++) { const a = i * TAU / 24; lamp.push([i % 2 ? L.lampA : L.lampW, [Math.cos(a) * 45, Math.sin(a) * 45, .25], .16]); }
    if (moon) {
      for (const [x, y, s] of [[-70, 60, 9], [-95, 36, 12], [-60, 96, 7]]) { k.add(L.white, new THREE.SphereGeometry(s, 32, 14, 0, TAU, 0, Math.PI / 2), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, 0)); k.cyl(L.hab, s * .5, s * .5, 4, [x, y - s, 1.6], [0, 1, 0], 24, false, [2, 1]); } k.truss(L.truss, [60, 70, 0], [60, 70, 34], 2, .09); k.cyl(L.gold, 5, 5, 10, [90, 20, 6], [1, 0, 0], 32);
      for (let i = 0; i < 4; i++) k.box(L.solar, 14, .1, 8, [120 + i * 18, -40, 5], [0, .8, .6], 0, [3, 2]);
    } else {
      // service tower
      const T = [-19, 15]; k.truss(L.truss, [T[0], T[1], 0], [T[0], T[1], 46], 6, .20, [1, 0, 0]); k.truss(L.orange, [T[0], T[1], 46], [T[0], T[1], 58], 2.4, .10, [1, 0, 0]); for (let z = 6; z <= 46; z += 8) k.box(L.dark, 7.2, 7.2, .25, [T[0], T[1], z], [0, 1, 0]); k.box(L.grey, 2.6, 2.6, 46, [T[0] + 1, T[1] + 1, 23]);
      for (const z of [22, 34]) k.truss(L.truss, [T[0] + 3, T[1] - 3, z], [T[0] + 10.5, T[1] - 8.6, z], 1.5, .07); k.strut(L.steel, [T[0], T[1], 58], [T[0], T[1], 70], .10);
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .785, x = Math.cos(a) * 66, y = Math.sin(a) * 66; k.truss(L.truss, [x, y, 0], [x, y, 34], 1.8, .08, [1, 0, 0]); k.box(L.dark, 6, .5, 3, [x * .99, y * .99, 34], [x, y, 0]); const n = V.norm([-x, -y, -6]); for (let j = -1; j < 2; j++) for (let m = 0; m < 2; m++) { const e = V.norm([-y, x, 0]); lamp.push([L.lampW, [x + e[0] * j * 1.8 + n[0] * .5, y + e[1] * j * 1.8 + n[1] * .5, 33.3 + m * 1.5], .55]); } }
      // propellant farm
      for (let i = 0; i < 4; i++) { const x = 78 + (i % 2) * 24, y = -70 - (i >> 1) * 24; k.sph(L.white, 9, [x, y, 11], 32); for (let j = 0; j < 8; j++) { const a = j * TAU / 8; k.strut(L.truss, [x + Math.cos(a) * 7.6, y + Math.sin(a) * 7.6, 0], [x + Math.cos(a) * 8.4, y + Math.sin(a) * 8.4, 9], .22); } } k.cyl(L.steel, .35, .35, 92, [56, -44, 1], [.72, -.69, 0], 10); k.cyl(L.steel, .25, .25, 92, [58, -42, 1.6], [.72, -.69, 0], 10);
      // hangars, control tower, sheds
      for (let i = 0; i < 3; i++) { const x = -190 - i * 74, y = 120; const h = new THREE.CylinderGeometry(27, 27, 92, 40, 1, false, 0, Math.PI); DV.scaleUV(h, 6, 5); h.rotateX(0); k.add(i === 1 ? L.grey : L.white, h, new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x, y, 0))); k.box(L.dark, 46, 1, 20, [x, y - 46.2, 10]); }
      k.cyl(L.white, 5, 4, 44, [-150, -60, 22], [0, 0, 1], 28, false, [2, 4]); k.cyl(L.glass, 9, 11, 5, [-150, -60, 46], [0, 0, 1], 32); k.cyl(L.white, 11, 9, 1.5, [-150, -60, 49.2], [0, 0, 1], 32); k.strut(L.steel, [-150, -60, 50], [-150, -60, 62], .15);
      for (let i = 0; i < 26; i++) { const x = -120 - r() * 420, y = -140 - r() * 260, w = 12 + r() * 30, d = 10 + r() * 22, h = 5 + r() * 16; k.box(r() < .5 ? L.hab : r() < .5 ? L.grey : L.white, w, d, h, [x, y, h / 2], null, 0, [w / 20, h / 12]); }
      // runway and taxiways as flat strips
      const strip = (x, y, w, l, a, mt) => { const s = new THREE.PlaneGeometry(w, l); s.rotateZ(a); s.translate(x, y, .05); k.add(mt, s); }; const asph = DV.Mat.std({ color: 0x3a3a3b, roughness: .95, metalness: 0 }); strip(-420, 380, 46, 2400, Math.PI / 2, asph); strip(-180, 190, 16, 380, 0, asph); strip(-110, 0, 14, 90, Math.PI / 2, asph); strip(-155, 60, 14, 130, 0, asph); strip(-330, -60, 14, 360, Math.PI / 2, asph); strip(-330, -270, 9, 420, 0, asph); for (let i = -12; i <= 12; i++) strip(-420 + i * 92, 380, 1.4, 40, Math.PI / 2, L.white); for (let i = -20; i <= 20; i++) for (const s of [-1, 1]) lamp.push([L.lampA, [-420 + i * 58, 380 + s * 24, .4], .35]);
    }
    k.build(root); const inst = new Map(); for (const [m, pos, rad] of lamp) { if (!inst.has(m)) inst.set(m, []); inst.get(m).push([pos, rad]); } for (const [m, a] of inst) { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), m, a.length), M = new THREE.Matrix4(); a.forEach(([p, s], i) => im.setMatrixAt(i, M.makeScale(s, s, s).setPosition(...p))); im.frustumCulled = false; root.add(im); }
    root.userData.port = p; return { root, p };
  };
})();
