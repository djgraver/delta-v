'use strict';
// Transparent effects, drawn after the atmosphere pass: engine plumes, thruster puffs, smoke, entry plasma.
(function () {
  const DV = window.DV, V = DV.V, G = DV.gfxU;
  const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes; uniform float uLogK; float sceneW(){ return exp2(texture(tDepth, gl_FragCoord.xy / uRes).r * uLogK) - 1.0; }`;

  // ---------- plume: a box around the jet, ray-marched in jet space (y runs 0..1 down the jet) ----------
  const PLUME_F = /* glsl */`
  precision highp float; precision highp sampler3D; in vec3 vL; in float vW; out vec4 o; uniform vec3 uCamL, uCore, uEdge; uniform float uT, uPow, uExpand, uDia, uSeed, uLen, uR, uLife, uTurb; uniform sampler3D tVol; ${DEPTH}
  vec2 box(vec3 ro, vec3 rd, vec3 b0, vec3 b1){ vec3 i=1./rd, a=(b0-ro)*i, b=(b1-ro)*i, mn=min(a,b), mx=max(a,b); return vec2(max(max(mn.x,mn.y),mn.z), min(min(mx.x,mx.y),mx.z)); }
  void main(){
    vec3 rd = vL - uCamL; float full = length(rd); rd /= full; float B = uR * (1.0 + uExpand) * 1.15; vec2 h = box(uCamL, rd, vec3(-B, -uLen, -B), vec3(B, .15 * uR, B)); h.x = max(h.x, 0.0);
    float sw = sceneW(); h.y = min(h.y, full * sw / vW); if (h.y <= h.x) discard;
    const int N = 22; float dt = (h.y - h.x) / float(N), ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), t = h.x + dt * ign; vec3 c = vec3(0.0); float al = 0.0;
    for (int i = 0; i < N; i++, t += dt) {
      vec3 p = uCamL + rd * t; float y = -p.y / uLen; if (y < 0.0 || y > 1.0) continue; float r = length(p.xz);
      float R = uR * (1.0 + uExpand * (1.0 - exp(-y * 4.2)));
      vec3 q = vec3(p.xz * .5 / uR, p.y / uR * .16 + uT * 3.1 + uSeed); float n = textureLod(tVol, q * .55, 0.0).g, n2 = textureLod(tVol, q * 1.6, 0.0).b;
      float edge = r / R + (n - .5) * uTurb * (.25 + y) + (n2 - .5) * uTurb * .35 * y; float body = exp(-edge * edge * 2.6) * smoothstep(1.35, .8, edge);
      float fall = pow(1.0 - y, 1.6) * exp(-y * 1.5);
      float core = exp(-pow(r / (uR * (.42 + .3 * y)), 2.0)) * exp(-y * 5.0);
      float ph = -p.y / (uR * 2.35); float dia = uDia * pow(abs(cos(ph * 3.14159)), 6.0) * exp(-pow(r / (uR * .46), 2.0) * (1.5 + 2.0 * abs(cos(ph * 3.14159)))) * exp(-ph * .33) * step(.35, ph);
      float dens = body * fall / (1.0 + uExpand * (1.0 - exp(-y * 4.2)) * .9);
      c += (uEdge * dens + uCore * (core * 1.5 + dia * 2.4) + mix(uEdge, uCore, .5) * dens * body * .6) * dt / uR; al += dens * dt / uR * uLife;
    }
    o = vec4(c * uPow, min(al * uPow, .55)); }`;
  class Plume {
    constructor(scene, vol) {
      this.u = Object.assign({}, FX.U, { tVol: { value: vol }, uCamL: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Vector3() }, uT: G.uTime, uPow: { value: 0 }, uExpand: { value: 0 }, uDia: { value: 0 }, uSeed: { value: Math.random() * 10 }, uLen: { value: 10 }, uR: { value: 1 }, uLife: { value: 0 }, uTurb: { value: .5 } });
      const m = new THREE.ShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, side: THREE.BackSide, uniforms: this.u, vertexShader: `out vec3 vL; out float vW; void main(){ vL = position * vec3(1.0); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; vW = gl_Position.w; }`, fragmentShader: PLUME_F }, ADD));
      this.g = new THREE.BoxGeometry(1, 1, 1); this.m = new THREE.Mesh(this.g, m); this.m.frustumCulled = false; this.m.matrixAutoUpdate = false; this.m.visible = false; scene.add(this.m); this.base = this.g.attributes.position.array.slice();
    }
    // pos: camera relative nozzle exit, q: ship attitude, o: {r, len, expand, dia, pow, core, edge}
    set(pos, q, o) {
      this.m.visible = o.pow > .004; if (!this.m.visible) return; const U = this.u, B = o.r * (1 + o.expand) * 1.15, a = this.g.attributes.position; for (let i = 0; i < a.count; i++) a.setXYZ(i, this.base[i * 3] * 2 * B, this.base[i * 3 + 1] > 0 ? .15 * o.r : -o.len, this.base[i * 3 + 2] * 2 * B); a.needsUpdate = true;
      this.m.matrix.compose(new THREE.Vector3(pos[0], pos[1], pos[2]), new THREE.Quaternion(q[0], q[1], q[2], q[3]), new THREE.Vector3(1, 1, 1)); const c = DV.Q.inv(q, V.neg(pos)); U.uCamL.value.set(c[0], c[1], c[2]); U.uPow.value = o.pow; U.uExpand.value = o.expand; U.uDia.value = o.dia; U.uLen.value = o.len; U.uR.value = o.r; U.uTurb.value = o.turb == null ? .55 : o.turb; U.uLife.value = o.op || 0; U.uCore.value.set(...o.core); U.uEdge.value.set(...o.edge);
    }
  }

  // ---------- lit billboard particles ----------
  const PF = /* glsl */`precision highp float; in vec2 vQ; in vec4 vC; in vec3 vE; in float vR, vW; out vec4 o; uniform sampler2D tNoise; uniform vec3 uSunV; ${DEPTH}
  void main(){ float r = length(vQ); if (r > 1.0) discard; vec2 uv = vQ * .21 + vR; float n = texture(tNoise, uv).r, n2 = texture(tNoise, uv * 2.7 + .3).r; float d = 1.0 - r - (1.0 - n) * .55 - (1.0 - n2) * .22 + .34; float a = smoothstep(0.0, .5, d) * vC.a; float soft = clamp((sceneW() - vW) / 3.0, 0.0, 1.0); a *= soft; if (a < .003) discard;
    vec3 N = normalize(vec3(vQ + (vec2(n, n2) - .5) * .9, sqrt(max(0.05, 1.0 - r * r)))); float l = clamp(dot(N, uSunV) * .55 + .45, 0.0, 1.0); o = vec4((vC.rgb * (.25 + .75 * l) + vE) * a, a); }`;
  class Puffs {
    constructor(scene, max) {
      this.max = max; this.P = []; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.e = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const x of [this.a, this.c, this.e]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.a); g.setAttribute('aC', this.c); g.setAttribute('aE', this.e);
      this.sunV = { value: new THREE.Vector3() }; const m = new THREE.ShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, uniforms: Object.assign({ tNoise: G.tNoise, uSunV: this.sunV }, FX.U), vertexShader: `in vec4 aP, aC, aE; out vec2 vQ; out vec4 vC; out vec3 vE; out float vR, vW; void main(){ vec4 v = viewMatrix * vec4(aP.xyz,1.0); float c=cos(aE.w), s=sin(aE.w); v.xy += mat2(c,s,-s,c) * position.xy * aP.w; vQ = position.xy; vC = aC; vE = aE.xyz; vR = aE.w; gl_Position = projectionMatrix * v; vW = gl_Position.w; }`, fragmentShader: PF }, ADD)); this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; scene.add(this.m);
    }
    add(p) { if (this.P.length >= this.max) this.P.shift(); p.t = 0; p.rot = Math.random() * 6.28; this.P.push(p); }   // {p, v, s0, s1, life, col, al, em, drag, fixed}
    update(dt, cam, light, viewQ, rotate) {
      const P = this.P; let n = 0; for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.t += dt; if (q.t > q.life) { P.splice(i, 1); continue; } if (rotate) q.p = rotate(q.p, dt); const k = Math.exp(-(q.drag || 0) * dt); q.v = V.mul(q.v, k); q.p = V.mad(q.p, q.v, dt); }
      const L = P.map(q => { const r = V.sub(q.p, cam); return [V.len2(r), q, r]; }).sort((a, b) => b[0] - a[0]);
      for (const [, q, r] of L) { const t = q.t / q.life, s = q.s0 + (q.s1 - q.s0) * (1 - Math.pow(1 - t, 2)), al = q.al * Math.min(1, q.t * 8) * Math.pow(1 - t, 1.3); this.a.setXYZW(n, r[0], r[1], r[2], s); this.c.setXYZW(n, q.col[0] * light[0], q.col[1] * light[1], q.col[2] * light[2], al); const e = q.em ? q.em * Math.exp(-q.t * (q.cool || 6)) : 0; this.e.setXYZW(n, e * 2.6, e * 1.1, e * .35, q.rot + q.t * .1); n++; }
      this.m.geometry.instanceCount = n; this.m.visible = n > 0; this.a.needsUpdate = this.c.needsUpdate = this.e.needsUpdate = true; const s = DV.Q.inv(viewQ, [G.uSun.value.x, G.uSun.value.y, G.uSun.value.z]); this.sunV.value.set(...s);
    }
  }

  // ---------- entry plasma: a glowing bow layer over the windward hull and a long turbulent wake ----------
  const PLASMA_F = /* glsl */`
  precision highp float; precision highp sampler3D; in vec3 vL; in float vW; out vec4 o; uniform vec3 uCamL, uWind; uniform float uI, uT, uTail, uHalf, uRad; uniform sampler3D tVol; ${DEPTH}
  void main(){
    vec3 rd = vL - uCamL; float full = length(rd); rd /= full; float sw = sceneW(), tmax = full * min(1.0, sw / vW);
    // entry point of the box is recovered from the back face by clipping against a sphere swept along the wake
    vec3 c0 = uWind * uTail * .5; float S = uTail * .5 + uHalf + 3.0; vec3 oc = uCamL - c0; float b = dot(oc, rd), q = b*b - dot(oc,oc) + S*S; if (q < 0.0) discard; q = sqrt(q); float t0 = max(0.0, -b - q), t1 = min(tmax, -b + q); if (t1 <= t0) discard;
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 c = vec3(0.0);
    // bow layer: thin, so it gets its own short march through a capsule around the hull
    { float R = uRad + 2.1, a = max(dot(rd.xz, rd.xz), 1e-5), h = dot(uCamL.xz, rd.xz), e = h * h - a * (dot(uCamL.xz, uCamL.xz) - R * R);
      if (e > 0.0) { e = sqrt(e); float ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y, y0 = (-uHalf - R - uCamL.y) / ry, y1 = (uHalf + R - uCamL.y) / ry; float s0 = max(max((-h - e) / a, min(y0, y1)), 0.0), s1 = min(min((-h + e) / a, max(y0, y1)), t1);
        if (s1 > s0) { const int M = 22; float ds = (s1 - s0) / float(M), s = s0 + ds * ign; for (int i = 0; i < M; i++, s += ds) { vec3 p = uCamL + rd * s, r = p - vec3(0, clamp(p.y, -uHalf, uHalf), 0); float l = length(r), d = l - uRad, ww = dot(r / max(l, .01), -uWind), bow = exp(-pow((d - .55) / .55, 2.0)) * smoothstep(-.25, .75, ww); c += mix(vec3(1.7,.52,.26), vec3(2.6,1.7,1.25), clamp(bow * uI, 0.0, 1.0)) * bow * 1.5 * ds; } } } }
    const int N = 44; float dt = (t1 - t0) / float(N), t = t0 + dt * ign;
    vec3 ap = vec3(0,1,0) - uWind * uWind.y; float apl = max(length(ap), .02);
    for (int i = 0; i < N; i++, t += dt) {
      vec3 p = uCamL + rd * t; float al = dot(p, uWind); vec3 pp = p - uWind * al; float k = clamp(dot(pp, ap) / (apl * apl), -uHalf, uHalf); float dl = length(pp - ap * k);
      float n = textureLod(tVol, p * .045 - uWind * uT * 1.3, 0.0).g, n2 = textureLod(tVol, p * .13 - uWind * uT * 2.9, 0.0).b;
      float back = al - k * uWind.y; float wk = smoothstep(-1.0, 6.0, back) * exp(-max(back, 0.0) / (uTail * .30)); float wr = uRad * (.95 + back * .035); float wake = wk * (exp(-pow((dl - wr * .85) / (wr * .38), 2.0)) * .8 + exp(-dl * dl / (wr * wr)) * .35) * smoothstep(.30, .85, n * .7 + n2 * .5);
      c += mix(vec3(1.35,.38,.30), vec3(.75,.28,.85), clamp(back / uTail * 2.0, 0.0, 1.0)) * wake * .55 * dt;
    }
    o = vec4(c * pow(uI, 1.3) * .8, 0.0); }`;
  class Plasma {
    constructor(scene, vol) { this.u = Object.assign({ tVol: { value: vol }, uCamL: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3(0, -1, 0) }, uI: { value: 0 }, uT: G.uTime, uTail: { value: 60 }, uHalf: { value: 9 }, uRad: { value: 2.6 } }, FX.U); const g = new THREE.IcosahedronGeometry(1, 2); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, side: THREE.BackSide, uniforms: this.u, vertexShader: `uniform vec3 uWind; uniform float uTail, uHalf; out vec3 vL; out float vW; void main(){ vL = position * (uTail * .5 + uHalf + 3.0) * 1.12 + uWind * uTail * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(vL, 1.0); vW = gl_Position.w; }`, fragmentShader: PLASMA_F }, ADD))); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); }
    set(pos, q, wind, I, half, rad) { this.m.visible = I > .015; if (!this.m.visible) return; this.m.position.set(...pos); this.m.quaternion.set(...q); const c = DV.Q.inv(q, V.neg(pos)); this.u.uCamL.value.set(...c); this.u.uWind.value.set(...wind); this.u.uI.value = I; this.u.uTail.value = 25 + 60 * I; this.u.uHalf.value = half; this.u.uRad.value = rad; }
  }

  // ---------- thruster puffs, vapour cone and lamp halos ----------
  class Jets {
    constructor(scene, n) {
      const g = new THREE.InstancedBufferGeometry(), c = new THREE.ConeGeometry(.55, 1, 14, 6, true); c.translate(0, -.5, 0); g.setAttribute('position', c.attributes.position); g.setAttribute('uv', c.attributes.uv); g.setIndex(c.index); this.p = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.p.setUsage(THREE.DynamicDrawUsage); this.d.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.p); g.setAttribute('aD', this.d); this.n = 0; this.max = n;
      this.m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: Object.assign({ uT: G.uTime, tNoise: G.tNoise }, FX.U), vertexShader: `in vec4 aP, aD; out vec2 vU; out float vI, vW; void main(){ vec3 y = -aD.xyz; vec3 x = normalize(abs(y.z) < .9 ? cross(y, vec3(0,0,1)) : cross(y, vec3(1,0,0))), z = cross(x, y); vec3 p = position * aP.w; vU = uv; vI = aD.w; vec4 v = viewMatrix * vec4(aP.xyz + x*p.x + y*p.y + z*p.z, 1.0); gl_Position = projectionMatrix * v; vW = gl_Position.w; }`,
        fragmentShader: `precision highp float; in vec2 vU; in float vI, vW; out vec4 o; uniform float uT; uniform sampler2D tNoise; ${DEPTH} void main(){ float y = 1.0 - vU.y; float n = texture(tNoise, vec2(vU.x, y * .7 - uT * 4.0)).r; float a = pow(1.0 - y, 2.2) * (.35 + .9 * n) * vI; a *= step(vW - .05, sceneW()); o = vec4(vec3(.80,.88,1.0) * a, a * .15); }` }, ADD))); this.m.frustumCulled = false; scene.add(this.m);
    }
    begin() { this.n = 0; } add(p, dir, len, I) { if (this.n >= this.max) return; this.p.setXYZW(this.n, p[0], p[1], p[2], len); this.d.setXYZW(this.n, dir[0], dir[1], dir[2], I); this.n++; } end() { this.m.geometry.instanceCount = this.n; this.m.visible = this.n > 0; this.p.needsUpdate = this.d.needsUpdate = true; }
  }
  class Cone {
    constructor(scene) { this.u = Object.assign({ uI: { value: 0 }, uL: { value: new THREE.Vector3(1, 1, 1) }, uT: G.uTime, tNoise: G.tNoise }, FX.U); const g = new THREE.CylinderGeometry(3.0, 9.5, 5.5, 48, 6, true); this.m = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `out vec2 vU; out float vW, vF; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position,1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(v.xyz))); gl_Position = projectionMatrix * v; vW = gl_Position.w; }`, fragmentShader: `precision highp float; in vec2 vU; in float vW, vF; out vec4 o; uniform float uI, uT; uniform vec3 uL; uniform sampler2D tNoise; ${DEPTH} void main(){ float n = texture(tNoise, vec2(vU.x * 2.0, vU.y * .4 + uT * 2.0)).r; float a = smoothstep(0.0, .45, vU.y) * smoothstep(1.0, .75, vU.y) * (.25 + .9 * n) * uI * (1.0 - .6 * vF) * smoothstep(0.0, 1.5, sceneW() - vW); o = vec4(uL * a, a); }` }, ADD))); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); }
    set(pos, q, I, L) { this.m.visible = I > .01; if (!this.m.visible) return; this.m.position.set(...pos); this.m.quaternion.set(...q); this.u.uI.value = I; this.u.uL.value.set(...L); }
  }
  const FX = DV.FX = { U: null, init(p) { FX.U = p.fxU; }, Plume, Puffs, Plasma, Jets, Cone,
    // looks for the three engine modes; pr = ambient pressure 0..1, k = throttle
    look: {
      air: (r, k, pr, t) => ({ r, len: r * (11 + 9 * k), expand: .25 + .7 * (1 - pr), dia: .9 * k, pow: k * (.55 + .06 * Math.sin(t * 90)), core: [.75, .95, 2.4], edge: [.16, .22, .62], turb: .5 }),
      pulse: (r, k, pr, t) => ({ r, len: r * (15 + 20 * (1 - pr) + 6 * k), expand: .55 + 4.2 * Math.pow(1 - pr, 3), dia: 2.2 * pr * k, pow: k * (1.25 + .16 * Math.sin(t * 150) + .08 * Math.sin(t * 57)), core: [5.2, 3.4, 1.9], edge: [1.9, .72, .22], turb: .75 }),
      vac: (r, k, pr, t) => ({ r, len: r * (16 + 10 * k), expand: 2.6, dia: 0, pow: k * (.75 + .03 * Math.sin(t * 40)), core: [1.5, 2.3, 4.6], edge: [.10, .20, .62], turb: .22 })
    }
  };
})();
