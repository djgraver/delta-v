'use strict';
// Player ships. Body axes: +x right, +y nose (docking port), +z dorsal. The belly (-z) carries the heat shield.
(function () {
  const DV = window.DV, { clamp } = DV, { std, tex, cv, normalFrom, grey } = DV.Mat, Kit = DV.Kit;
  const sgp = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p);

  const HULLS = {
    wren: {
      L: 24, y0: -11, w: [[0, 2.3], [.05, 2.55], [.3, 2.75], [.62, 2.55], [.80, 1.95], [.92, 1.28], [1, .86]], up: [[0, 2.0], [.05, 2.2], [.3, 2.35], [.62, 2.25], [.80, 1.85], [.92, 1.22], [1, .86]], dn: [[0, 1.35], [.05, 1.5], [.3, 1.6], [.62, 1.5], [.80, 1.25], [.92, .98], [1, .86]],
      top: '232,232,226', acc: '#e2561c', acc2: '#1d2733', name: 'WREN', reg: 'DV-07', wing: { y: -9.6, root: 7.6, tip: 2.6, span: 4.3, sweep: 4.6, t: .34 }, fin: { y: -10.2, root: 5.0, tip: 2.0, span: 4.3, sweep: 3.4, cant: .62, t: .26 }, nac: { x: 2.75, z: -.35, r: .82, y: -5.4, len: 9.2 }, bells: [[0, .15, .98, 2.2], [-1.05, -.55, .52, 1.3], [1.05, -.55, .52, 1.3]], win: [.785, .875]
    },
    ox: {
      L: 30, y0: -14, w: [[0, 3.7], [.05, 4.0], [.3, 4.15], [.70, 4.05], [.84, 3.2], [.94, 1.7], [1, .86]], up: [[0, 3.1], [.05, 3.5], [.3, 3.7], [.70, 3.6], [.84, 2.8], [.94, 1.6], [1, .86]], dn: [[0, 2.0], [.05, 2.3], [.3, 2.4], [.70, 2.35], [.84, 1.9], [.94, 1.3], [1, .86]],
      top: '196,162,74', acc: '#20262c', acc2: '#d8d4c6', name: 'OX', reg: 'DV-22', wing: { y: -13, root: 9, tip: 4, span: 4.6, sweep: 4.4, t: .5 }, fin: { y: -13.2, root: 5.5, tip: 2.6, span: 4.6, sweep: 3.2, cant: .5, t: .34 }, nac: { x: 4.0, z: -.5, r: 1.2, y: -7, len: 12 }, bells: [[-1.35, .3, 1.1, 2.5], [1.35, .3, 1.1, 2.5], [0, -.9, .7, 1.7]], win: [.835, .90]
    },
    kestrel: {
      L: 25, y0: -11.5, w: [[0, 1.9], [.05, 2.1], [.3, 2.25], [.62, 2.0], [.80, 1.55], [.92, 1.10], [1, .86]], up: [[0, 1.65], [.05, 1.8], [.3, 1.95], [.62, 1.85], [.80, 1.5], [.92, 1.08], [1, .86]], dn: [[0, 1.05], [.05, 1.2], [.3, 1.25], [.62, 1.2], [.80, 1.05], [.92, .9], [1, .86]],
      top: '34,44,62', acc: '#e8e6df', acc2: '#c8242b', name: 'KESTREL', reg: 'DV-31', wing: { y: -10.6, root: 10.5, tip: 2.0, span: 5.4, sweep: 7.6, t: .30 }, fin: { y: -10.6, root: 5.4, tip: 1.7, span: 4.6, sweep: 4.2, cant: .72, t: .22 }, nac: { x: 2.2, z: -.2, r: .84, y: -5.4, len: 10.4 }, bells: [[0, .1, .92, 2.3], [-.95, -.35, .5, 1.4], [.95, -.35, .5, 1.4]], win: [.79, .88]
    }
  };
  function prof(a, s) { for (let i = 1; i < a.length; i++) if (s <= a[i][0]) { const p = a[i - 1], q = a[i], t = (s - p[0]) / (q[0] - p[0]), P = a[i - 2] || p, N = a[i + 1] || q; const m0 = (q[1] - P[1]) / (q[0] - P[0] || 1) * (q[0] - p[0]), m1 = (N[1] - p[1]) / (N[0] - p[0] || 1) * (q[0] - p[0]), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * q[1] + (t3 - t2) * m1; } return a[a.length - 1][1]; }
  function hullPoint(H, s, th) {
    const w = prof(H.w, s), u = prof(H.up, s), d = prof(H.dn, s), k = DV.smooth(.86, 1, s), c = Math.cos(th), q = Math.sin(th);
    const nb = DV.lerp(3.6, 2, k), nt = 2.15; const n = q >= 0 ? nt : nb; return [w * sgp(c, 2 / n), H.y0 + s * H.L, (q >= 0 ? u : d) * sgp(q, 2 / n)];
  }
  function hullGeo(H, ns, nt, off) {
    const P = [], U = [], I = []; for (let j = 0; j <= ns; j++) for (let i = 0; i <= nt; i++) { const s = j / ns, th = i / nt * DV.TAU, p = hullPoint(H, s, th); if (off) { const l = Math.hypot(p[0], p[2]) || 1; p[0] += p[0] / l * off; p[2] += p[2] / l * off; } P.push(...p); U.push(1 - i / nt, s); }
    for (let j = 0; j < ns; j++) for (let i = 0; i < nt; i++) { const a = j * (nt + 1) + i, b = a + 1, c = a + nt + 1, d = c + 1; I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const N = g.attributes.normal; for (let j = 0; j <= ns; j++) { const a = j * (nt + 1), b = a + nt, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g;
  }

  // paints the unrolled hull. x = 1 - theta/2pi, y = 1 - s
  function hullTextures(H, seed) {
    const S = 2048, r = DV.rng(seed), a = cv(S), ro = cv(S), hi = cv(S), em = cv(1024), me = cv(512), A = a.getContext('2d'), R = ro.getContext('2d'), G = hi.getContext('2d'), M = em.getContext('2d'), T = me.getContext('2d');
    const X = th => (1 - th / DV.TAU) * S, Y = s => (1 - s) * S, fill = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    fill(A, `rgb(${H.top})`, 0, 0, S, S); fill(R, grey(118), 0, 0, S, S); fill(G, grey(128), 0, 0, S, S); fill(M, '#000', 0, 0, 1024, 1024); fill(T, grey(24), 0, 0, 512, 512);
    // skin panels
    const rows = [0, .05, .13, .22, .31, .40, .48, .56, .64, .71, .77, .83, .89, .945, 1];
    for (let k = 0; k < rows.length - 1; k++) { const n = 10 + (k * 7 % 5) * 2, y = Y(rows[k + 1]), h = Y(rows[k]) - y; for (let i = 0; i < n; i++) { const x = i / n * S + (k % 2) * 40, w = S / n, v = (r() - .5) * .10; fill(A, v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`, x, y, w, h); fill(R, `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .14})`, x, y, w, h); A.strokeStyle = 'rgba(12,14,18,.50)'; A.lineWidth = 1.6; A.strokeRect(x, y, w, h); G.strokeStyle = grey(66); G.lineWidth = 3.4; G.strokeRect(x, y, w, h); A.fillStyle = 'rgba(20,22,26,.30)'; G.fillStyle = grey(158); for (let q = 10; q < w - 6; q += 15) { A.fillRect(x + q, y + 6, 2, 2); G.fillRect(x + q, y + 6, 2.4, 2.4); } for (let q = 12; q < h - 6; q += 15) { A.fillRect(x + 6, y + q, 2, 2); G.fillRect(x + 6, y + q, 2.4, 2.4); } } }
    // livery
    A.fillStyle = H.acc; A.fillRect(0, Y(.735), S, 46); A.fillRect(0, Y(.712), S, 9); A.fillStyle = H.acc2; A.fillRect(0, Y(.165), S, 60);
    { const c = X(Math.PI / 2); A.fillStyle = H.acc; A.beginPath(); A.moveTo(c - 26, Y(.715)); A.lineTo(c + 26, Y(.715)); A.lineTo(c + 12, Y(.18)); A.lineTo(c - 12, Y(.18)); A.fill(); }
    // cargo bay doors on the back
    for (const sd of [-1, 1]) { const c = X(Math.PI / 2), x = sd < 0 ? c - 258 : c + 34, y = Y(.60), w = 224, h = Y(.20) - y; G.strokeStyle = grey(40); G.lineWidth = 7; G.strokeRect(x, y, w, h); A.strokeStyle = 'rgba(10,12,16,.65)'; A.lineWidth = 3; A.strokeRect(x, y, w, h); for (let i = 0; i < 6; i++) { const yy = y + h * (.06 + i * .176); fill(A, 'rgba(24,27,32,.85)', sd < 0 ? x - 16 : x + w, yy, 16, 34); fill(G, grey(205), sd < 0 ? x - 16 : x + w, yy, 16, 34); } for (let i = 1; i < 5; i++) { G.strokeStyle = grey(96); G.lineWidth = 3; G.beginPath(); G.moveTo(x + 8, y + h * i / 5); G.lineTo(x + w - 8, y + h * i / 5); G.stroke(); } }
    // heat-shield tiles on the belly, rising round the chin
    const edge = s => .10 + .06 * Math.sin(s * 9) * .3 - .55 * DV.smooth(.80, 1, s) - .16 * DV.smooth(.12, 0, s); const tw = 19, th = 17; const e2 = cv(8);
    for (let y = 0; y < S; y += th) { const s = 1 - (y + th / 2) / S, e = edge(s), xL = X(DV.TAU + e), xR = X(Math.PI - e), off = (y / th & 1) * tw / 2; for (let x = Math.floor(Math.max(0, xL) / tw) * tw - tw; x < xR; x += tw) { const X0 = Math.max(x + off, xL), X1 = Math.min(x + off + tw, xR); if (X1 <= X0) continue; const v = 19 + r() * 13 + (r() < .035 ? 20 : 0); fill(A, `rgb(${v | 0},${v + 1 | 0},${v + 4 | 0})`, X0, y, X1 - X0, th); fill(R, grey(170 + r() * 50), X0, y, X1 - X0, th); fill(G, grey(118 + r() * 24), X0, y, X1 - X0, th); fill(G, grey(58), X0, y, 2.4, th); fill(G, grey(58), X0, y, X1 - X0, 2.4); fill(A, 'rgba(0,0,0,.55)', X0, y, 1.4, th); fill(A, 'rgba(0,0,0,.55)', X0, y, X1 - X0, 1.4); } }
    // wrap-around part of the belly edge (theta just above 0)
    for (let y = 0; y < S; y += th) { const e = edge(1 - (y + th / 2) / S); if (e < 0) continue; const xL = X(e); for (let x = xL; x < S; x += tw) { const v = 19 + r() * 13; fill(A, `rgb(${v | 0},${v + 1 | 0},${v + 4 | 0})`, x, y, tw, th); fill(R, grey(180), x, y, tw, th); fill(G, grey(58), x, y, 2.4, th); fill(G, grey(58), x, y, tw, 2.4); } }
    // names run along the length on both flanks
    const text = (str, thc, s, size, col, flip) => { A.save(); A.translate(X(thc), Y(s)); A.rotate(flip ? Math.PI / 2 : -Math.PI / 2); A.fillStyle = col; A.font = `700 ${size}px Saira, "Arial Narrow", sans-serif`; A.textAlign = 'center'; A.textBaseline = 'middle'; A.scale(1.5, 1); A.fillText(str, 0, 0); A.restore(); };
    const ink = H === HULLS.kestrel ? '#e8e6df' : '#1b222b'; text(H.name, .60, .42, 118, ink, false); text(H.name, Math.PI - .60, .42, 118, ink, true); text(H.reg, .56, .655, 40, ink, false); text(H.reg, Math.PI - .56, .655, 40, ink, true);
    for (const [t, s] of [[1.05, .30], [2.09, .30], [.95, .69], [2.2, .69]]) { A.fillStyle = H.acc; A.beginPath(); A.moveTo(X(t), Y(s) - 14); A.lineTo(X(t) + 12, Y(s) + 8); A.lineTo(X(t) - 12, Y(s) + 8); A.fill(); A.font = '700 13px Saira, sans-serif'; A.textAlign = 'center'; A.fillStyle = ink; A.fillText('RESCUE', X(t), Y(s) + 24); }
    // windscreen: a visor of five panes over the nose
    const w0 = H.win[0], w1 = H.win[1], pane = (t0, t1, a0, a1, b0, b1) => { for (const [c, k, col] of [[A, 1, '#05070b'], [R, 1, grey(12)], [G, 1, grey(100)], [T, .25, grey(0)]]) { c.fillStyle = col; c.beginPath(); c.moveTo(X(t0) * k, Y(a0) * k); c.lineTo(X(t1) * k, Y(a1) * k); c.lineTo(X(t1) * k, Y(b1) * k); c.lineTo(X(t0) * k, Y(b0) * k); c.fill(); } G.strokeStyle = grey(210); G.lineWidth = 7; G.stroke(); A.strokeStyle = '#2b3038'; A.lineWidth = 6; A.beginPath(); A.moveTo(X(t0), Y(a0)); A.lineTo(X(t1), Y(a1)); A.lineTo(X(t1), Y(b1)); A.lineTo(X(t0), Y(b0)); A.closePath(); A.stroke(); const g = M.createLinearGradient(0, Y(a0) / 2, 0, Y(b0) / 2); g.addColorStop(0, 'rgba(255,176,96,.85)'); g.addColorStop(1, 'rgba(120,170,255,.25)'); M.fillStyle = g; M.beginPath(); M.moveTo(X(t0) / 2, Y(a0) / 2); M.lineTo(X(t1) / 2, Y(a1) / 2); M.lineTo(X(t1) / 2, Y(b1) / 2); M.lineTo(X(t0) / 2, Y(b0) / 2); M.fill(); };
    const h2 = Math.PI / 2, dw = w1 - w0; A.fillStyle = '#23272e'; { A.beginPath(); A.moveTo(X(h2 - 1.02), Y(w0 + dw * .28)); A.lineTo(X(h2 - .4), Y(w0 - dw * .12)); A.lineTo(X(h2 + .4), Y(w0 - dw * .12)); A.lineTo(X(h2 + 1.02), Y(w0 + dw * .28)); A.lineTo(X(h2 + .92), Y(w1 + dw * .06)); A.lineTo(X(h2 - .92), Y(w1 + dw * .06)); A.fill(); }
    pane(h2 - .155, h2 + .155, w0, w0, w1, w1); for (const s of [-1, 1]) { pane(h2 + s * .20, h2 + s * .52, w0 + .002, w0 + dw * .12, w1 - .002, w1 - dw * .03); pane(h2 + s * .57, h2 + s * .90, w0 + dw * .15, w0 + dw * .36, w1 - dw * .05, w1 - dw * .10); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = h2 + s * 1.12, y = .60 + i * .035; for (const [c, k, col, rr] of [[A, 1, '#05070b', 13], [R, 1, grey(12), 13], [T, .25, grey(0), 13], [M, .5, 'rgba(255,190,120,.8)', 12]]) { c.fillStyle = col; c.beginPath(); c.ellipse(X(t) * k, Y(y) * k, rr * k, rr * k * 1.25, 0, 0, 7); c.fill(); } G.strokeStyle = grey(215); G.lineWidth = 6; G.beginPath(); G.ellipse(X(t), Y(y), 15, 19, 0, 0, 7); G.stroke(); }
    // wear: soot from the engines, streaks from entry
    let g = A.createLinearGradient(0, Y(.17), 0, S); g.addColorStop(0, 'rgba(26,20,16,0)'); g.addColorStop(1, 'rgba(26,20,16,.62)'); A.fillStyle = g; A.fillRect(0, Y(.17), S, S);
    for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S * .9, l = 60 + r() * 260; g = A.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(48,38,30,${.02 + .07 * r()})`); g.addColorStop(1, 'rgba(48,38,30,0)'); A.fillStyle = g; A.fillRect(x, y, 2 + r() * 10, l); }
    const nm = tex(normalFrom(hi, 1.0), false); const m = tex(a, true), q = tex(ro, false), e = tex(em, true); for (const t of [nm, m, q, e]) { t.wrapS = THREE.RepeatWrapping; }
    return { map: m, normalMap: nm, roughnessMap: q, emissiveMap: e };
  }

  function wingShape(kit, mTop, mEdge, o, side, cant, base) {
    // tapered slab with a bevelled leading edge, lying in the x/y plane then canted about y
    const n = 14, P = [], I = [], U = []; const chord = t => DV.lerp(o.root, o.tip, t), y0 = t => o.y + 0 * t, le = t => o.y + o.root - o.sweep * t;
    for (let k = 0; k <= 10; k++) { const t = k / 10, x = base + t * o.span, a = le(t), b = Math.min(a - .2, o.y - .25 * t + (o.root - o.sweep * t - chord(t) > 0 ? (o.root - o.sweep * t - chord(t)) : 0)), c = a - b, T = o.t * (1 - .62 * t); for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1, u = Math.abs(q), y = a - c * u, z = Math.sign(q) * T * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u - .28) / .72, 2)), .7) * .5 * (u < .28 ? Math.sqrt(u / .28) : 1); P.push(x * side, y, z); U.push(t * .5, u * .5); } }
    for (let k = 0; k < 10; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (side > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); } const tip = 10 * (n + 1); for (let i = 1; i < n - 1; i++) side > 0 ? I.push(tip, tip + i, tip + i + 1) : I.push(tip, tip + i + 1, tip + i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (cant) g.applyMatrix4(new THREE.Matrix4().makeRotationY(-cant * side)); return g;
  }

  // docking ring shared by ships and stations; faces +y
  function dockRing(kit, L, y, r, active) {
    kit.cyl(L.steel, r * 1.12, r * 1.06, .30, [0, y - .15, 0], null, 40, true); kit.tor(L.steel, r * .96, .075, [0, y + .04, 0]); kit.tor(L.black, r * .82, .05, [0, y + .02, 0]); kit.cyl(L.black, r * .80, r * .80, .06, [0, y - .10, 0], null, 40);
    if (active) for (let i = 0; i < 3; i++) { const a = i * DV.TAU / 3 + .5, c = Math.cos(a), s = Math.sin(a); kit.box(L.steel, .42, .34, .06, [c * r * .80, y + .16, s * r * .80], [c * -.35, 1, s * -.35], -a + Math.PI / 2); }
    for (let i = 0; i < 12; i++) { const a = i * DV.TAU / 12, c = Math.cos(a), s = Math.sin(a); kit.box(L.steel, .10, .16, .10, [c * r * 1.08, y - .04, s * r * 1.08], null, -a); }
  }

  function buildShip(id) {
    const H = HULLS[id], L = DV.Mat.library(), root = new THREE.Group(), kit = new Kit(), th = hullTextures(H, id.length * 31 + 7);
    const skin = std(Object.assign({ roughness: 1, metalness: .12, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: .0 }, th)); root.userData.skin = skin;
    const g = hullGeo(H, 72, 64), body = new THREE.Mesh(g, skin); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; root.add(body);
    const acc = std({ color: H.acc, roughness: .45, metalness: .1 }), top = std({ color: new THREE.Color(`rgb(${H.top})`), roughness: .5, metalness: .12 }), tile = std({ color: 0x17181b, roughness: .8, metalness: .05 });
    // engine bay
    const yb = H.y0, w = prof(H.w, 0), u = prof(H.up, 0), d = prof(H.dn, 0); { const s = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const p = hullPoint(H, 0, i / 48 * DV.TAU); i ? s.lineTo(p[0] * .985, p[2] * .985) : s.moveTo(p[0] * .985, p[2] * .985); } const q = new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: false }); q.rotateX(Math.PI / 2); q.scale(1, 1, 1); q.translate(0, yb + .55, 0); const pos = q.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i)); kit.add(L.dark, q); }
    const bells = []; const bellM = std({ color: 0x9a7a62, metalness: 1, roughness: .30, side: THREE.DoubleSide, emissive: new THREE.Color(1, .28, .06), emissiveIntensity: 0 });
    for (const [x, z, r, len] of H.bells) { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(r * (.36 + .64 * Math.pow(t, .62)), -len * t)); } const q = new THREE.LatheGeometry(pts, 36); q.translate(x, yb + .3, z); kit.add(bellM, q); kit.tor(L.steel, r, .045, [x, yb + .3 - len, z], null, 36); kit.cyl(L.steel, r * .42, r * .36, .7, [x, yb + .5, z]); for (let i = 1; i < 5; i++) kit.tor(L.steel, r * (.36 + .64 * Math.pow(i / 5, .62)) + .012, .018, [x, yb + .3 - len * i / 5, z], null, 32); bells.push({ x, z, r, y: yb + .3 - len }); }
    root.userData.bellM = bellM;
    // air-breathing nacelles along the flanks
    const nac = [], N = H.nac, nm = std({ color: 0x6d655c, metalness: 1, roughness: .32, side: THREE.DoubleSide, emissive: new THREE.Color(1, .25, .05), emissiveIntensity: 0 }); root.userData.nacM = nm;
    for (const s of [-1, 1]) {
      const pts = [[.80, 0], [.98, .5], [1.04, 2.2], [1.0, N.len * .45], [.94, N.len * .8], [.80, N.len * .985], [.76, N.len], [.70, N.len * .985], [.64, N.len * .9]].map(p => new THREE.Vector2(p[0] * N.r, p[1])); const q = new THREE.LatheGeometry(pts, 30); const y0 = N.y - N.len * .5; q.scale(1, 1, 1.12); q.translate(s * N.x, y0, N.z); kit.add(top, q);
      const spike = new THREE.ConeGeometry(N.r * .46, 1.9, 24); spike.translate(s * N.x, y0 + N.len * .99, N.z); kit.add(L.steel, spike); kit.cyl(L.black, N.r * .7, N.r * .66, .2, [s * N.x, y0 + N.len * .88, N.z]);
      kit.tor(acc, N.r * .985, .05, [s * N.x, y0 + N.len * .78, N.z]); kit.tor(acc, N.r * .985, .05, [s * N.x, y0 + N.len * .755, N.z]);
      const noz = new THREE.CylinderGeometry(N.r * .80, N.r * .62, 1.1, 30, 1, true); noz.translate(s * N.x, y0 - .45, N.z); kit.add(nm, noz); for (let i = 0; i < 14; i++) { const a = i / 14 * DV.TAU; kit.box(L.dark, .16, 1.05, .03, [s * N.x + Math.cos(a) * N.r * .73, y0 - .45, N.z + Math.sin(a) * N.r * .73], [Math.cos(a) * -.16, 1, Math.sin(a) * -.16], -a + Math.PI / 2); }
      nac.push({ x: s * N.x, z: N.z, r: N.r * .62, y: y0 - 1.0 });
      kit.add(tile, wingShape(kit, 0, 0, H.wing, s, 0, prof(H.w, .15) * .90).translate(0, 0, -prof(H.dn, .2) * .45));
      const f = wingShape(kit, 0, 0, H.fin, s, H.fin.cant, .4); f.translate(s * prof(H.w, .1) * .42, 0, prof(H.up, .1) * .62); kit.add(top, f);
    }
    // elevon and fin accents
    for (const s of [-1, 1]) kit.box(acc, H.wing.span * .72, .7, .10, [s * (prof(H.w, .15) * .9 + H.wing.span * .46), H.wing.y + .15, -prof(H.dn, .2) * .45]);
    // thruster blocks
    const rcs = []; const blk = (y, thc) => { const s = (y - H.y0) / H.L, p = hullPoint(H, s, thc), n = DV.V.norm([Math.cos(thc) / 1, 0, Math.sin(thc)]); kit.box(L.dark, .62, .8, .26, [p[0] + n[0] * .06, y, p[2] + n[2] * .06], [0, 1, 0], -thc + Math.PI / 2); for (const dy of [-.22, 0, .22]) kit.cyl(L.steel, .09, .055, .16, [p[0] + n[0] * .24, y + dy, p[2] + n[2] * .24], [-n[0], 0, -n[2]], 12); rcs.push({ p: [p[0] + n[0] * .3, y, p[2] + n[2] * .3], n }); };
    for (const y of [H.y0 + H.L * .86, H.y0 + H.L * .13]) for (const t of [.0, Math.PI, Math.PI / 2 + .5, Math.PI / 2 - .5, -Math.PI / 2 + .35, -Math.PI / 2 - .35]) blk(y, t);
    // nose docking gear
    const yn = H.y0 + H.L; dockRing(kit, L, yn + .12, .86, true); kit.sph(L.lampW, .06, [.0, yn + .02, 1.02], 8); kit.sph(L.lampW, .06, [0, yn + .02, -1.02], 8);
    kit.cyl(L.steel, .03, .015, 2.2, [prof(H.w, .3) * .35, H.y0 + H.L * .25, prof(H.up, .25) + 1.0], [0, -.2, 1], 6); kit.sph(L.white, .42, [0, H.y0 + H.L * .70, prof(H.up, .70) + .02], 18, [1, 1.5, .5]);
    // body flap
    kit.box(tile, w * 1.5, 1.5, .22, [0, yb - .5, -d + .12], [0, 1, .10]);
    kit.build(root);
    // running lights
    const nl = new THREE.Group(); const lamp = (m, p, r) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r || .09, 10, 8), m); q.position.set(...p); q.frustumCulled = false; nl.add(q); return q; }; const wx = prof(H.w, .15) * .9 + H.wing.span; const nav = { r: lamp(L.lampR, [-wx, H.wing.y + 1.2, -prof(H.dn, .2) * .45]), g: lamp(L.lampG, [wx, H.wing.y + 1.2, -prof(H.dn, .2) * .45]), s: lamp(L.lampW, [0, H.y0 + H.L * .52, prof(H.up, .52) + .06], .11), s2: lamp(L.lampW, [0, H.y0 + H.L * .45, -prof(H.dn, .45) - .04], .11) }; root.add(nl);
    // landing legs, folded along the hull
    const legs = []; const legMount = [[.62, .55], [Math.PI - .62, .55], [-.75, .8], [Math.PI + .75, .8]]; const footY = yb - Math.max(...H.bells.map(b => b[3])) - .85;
    for (const [t] of legMount) { const p = hullPoint(H, .055, t), n = DV.V.norm([Math.cos(t), 0, Math.sin(t) * 1.1]), piv = new THREE.Group(); piv.position.set(p[0] * .96, H.y0 + H.L * .055, p[2] * .96); const k2 = new Kit(), len = Math.abs(footY - piv.position.y) / Math.cos(.46); k2.cyl(L.steel, .13, .16, len, [0, len / 2, 0]); k2.cyl(L.white, .26, .26, len * .5, [0, len * .27, 0]); k2.cyl(L.dark, .62, .42, .18, [0, len, 0]); k2.strut(L.steel, [n[0] * -.3, len * .1, n[2] * -.3], [0, len * .72, 0], .07); k2.build(piv); piv.userData = { n, ax: new THREE.Vector3(n[2], 0, -n[0]).normalize() }; root.add(piv); legs.push(piv); }
    const setGear = k => { for (const l of legs) { const a = DV.lerp(.02, Math.PI - .46, DV.smooth(0, 1, k)); l.quaternion.setFromAxisAngle(l.userData.ax, a); const s = k < .02 ? .001 : 1; l.scale.setScalar(s); } }; setGear(0);
    root.matrixAutoUpdate = true;
    return Object.assign(root.userData, { root, H, id, bells, nac, rcs, nav, legs, setGear, footY, noseY: yn + .16, L });
  }
  DV.HULL_SHAPES = HULLS; DV.buildShip = buildShip; DV.dockRing = dockRing; DV.hullGeo = hullGeo;
})();
