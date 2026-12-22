'use strict';
// Frame graph: HDR scene -> volumetric clouds -> atmosphere composite -> effects -> bloom -> film response.
(function () {
  const DV = window.DV, S = () => DV.Sky, U = DV.gfxU;
  const HF = THREE.HalfFloatType;

  const RAY = /* glsl */`
  uniform mat4 uInvVP; uniform vec3 uCam, uCamUp; uniform float uCamH, uLogK, uHasAtm; uniform sampler2D tDepth;
  float sceneDist(vec2 uv, vec3 dir, vec3 fwd) { float z = texture(tDepth, uv).r; return z >= 0.99999 ? 1e9 : (exp2(z * uLogK) - 1.0) / max(dot(dir, fwd), .05) * 0.001; }
  // distances (km) to a shell of height hs; robust for huge radii
  vec2 shell(float b, float h0, float hs) { float c = (h0 - hs) * (2.0 * Rg + h0 + hs), d = b * b - c; if (d < 0.0) return vec2(1e9, -1e9); d = sqrt(d); return vec2(-b - d, -b + d); }
  `;

  const CLOUDS = /* glsl */`
  precision highp float; precision highp samplerCube; precision highp sampler3D;
  in vec2 vUv; layout(location=0) out vec4 oC; layout(location=1) out vec4 oD;
  uniform samplerCube tCloud; uniform sampler3D tVol; uniform mat3 uToFixed; uniform vec3 uFwd, uVolO; uniform float uFrame, uTime, uFadeV; uniform int uSteps;
  ${DV.Atmo.glsl} ${RAY}
  const float H0 = 1.3, H1 = 5.4;
  float hAt(float t, float b) { return sqrt((Rg + uCamH) * (Rg + uCamH) + t * t + 2.0 * b * t) - Rg; }
  float hAtF(float t, float b) { float x = t * t + 2.0 * b * t, r = Rg + uCamH; return uCamH + x / (r + sqrt(max(r * r + x, 1.0))); }
  float dens(vec3 p, float h, bool hi) {   // p km relative to the camera
    vec3 up = uCamUp * (Rg + uCamH) + p; vec4 w = textureLod(tCloud, uToFixed * up, 0.0);
    float hf = (h - H0) / (H1 - H0); float cov = w.r; if (cov < .06) return 0.0;
    float top = mix(.28, 1.0, smoothstep(.2, .9, cov)); float prof = smoothstep(0.0, .10, hf) * smoothstep(top, top * .45, hf);
    vec3 q = uToFixed * p + uVolO; vec4 n = textureLod(tVol, q / 9.0, 0.0);
    float s = n.r * .75 + n.g * .35; float d = clamp((s - (1.0 - cov * 1.12 * prof)) / max(.05, cov * prof + .15), 0.0, 1.0);
    if (d <= 0.0) return 0.0;
    if (hi) { vec4 m = textureLod(tVol, q / 1.45 + vec3(0., 0., uTime * .0008), 0.0); float e = mix(m.b, 1.0 - m.b, clamp(hf * 3.0, 0.0, 1.0)); d = clamp((d - e * .38) / (1.0 - e * .38), 0.0, 1.0); }
    return d * mix(.7, 1.5, hf);
  }
  void main() {
    vec4 f = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dir = normalize(f.xyz / f.w);
    oC = vec4(0.0); oD = vec4(1e4, 0.0, 0.0, 0.0); if (uHasAtm < .5) return;
    float b = (Rg + uCamH) * dot(dir, uCamUp), sd = sceneDist(vUv, dir, uFwd);
    vec2 s0 = shell(b, uCamH, H0), s1 = shell(b, uCamH, H1), g = shell(b, uCamH, 0.0); float t0, t1;
    if (uCamH < H0) { t0 = s0.y; t1 = s1.y; if (g.x > 0.0 && g.x < 1e8) return; }
    else if (uCamH < H1) { t0 = 0.0; t1 = (s0.x > 0.0 && s0.x < 1e8) ? s0.x : s1.y; }
    else { if (s1.x < 0.0 || s1.x > 1e8) return; t0 = s1.x; t1 = (s0.x > 0.0 && s0.x < 1e8) ? s0.x : s1.y; }
    float maxD = 130.0; if (t0 > maxD || t0 > sd) return; t1 = min(min(t1, sd), min(t0 + 42.0, maxD + 6.0));
    if (t1 <= t0) return;
    ivec2 bp = ivec2(gl_FragCoord.xy) & 3; float ign = float((((bp.x ^ bp.y) & 1) << 3) | ((bp.y & 1) << 2) | ((((bp.x ^ bp.y) >> 1) & 1) << 1) | ((bp.y >> 1) & 1)) / 16.0 + .03; ign = fract(ign + uFrame * .6180339);
    int N = uSteps; float dt = (t1 - t0) / float(N), t = t0 + dt * ign; vec3 L = vec3(0.0); float T = 1.0, dSum = 0.0, wSum = 0.0;
    float ct = dot(dir, uSun), ph = mix(phaseM(ct) * .9, .0796, .45) + .06 * pow(max(ct, 0.0), 40.0);
    vec3 pm = uCamUp * (Rg + uCamH) + dir * (t0 + t1) * .5; float mu0 = dot(normalize(pm), uSun); vec3 sunL = uSunE * sunT(3.0, mu0), amb = uSunE * skyE(3.0, mu0) / 3.14159 + vec3(.0006, .0008, .0011);
    for (int i = 0; i < N; i++) {
      float h = hAtF(t, b); vec3 p = dir * t; float d = dens(p, h, t < 45.0);
      if (d > .002) {
        float od = 0.0, ls = .16; vec3 lp = p; for (int j = 0; j < 5; j++) { lp += uSun * ls; vec3 u = uCamUp * (Rg + uCamH) + lp; float lh = h + dot(lp - p, uCamUp); if (lh > H1 || lh < H0) break; od += dens(lp, lh, false) * ls; ls *= 1.75; }
        float ext = d * 9.0, hf = clamp((h - H0) / (H1 - H0), 0.0, 1.0);
        float be = exp(-od * 9.0) + .38 * exp(-od * 2.3) + .14 * exp(-od * .6);
        vec3 S = sunL * ph * be * 1.25 * (1.0 - .55 * exp(-d * 6.0)) + amb * mix(.35, 1.0, hf);
        float st = exp(-ext * dt); L += T * S * (1.0 - st); float w = T * (1.0 - st); dSum += t * w; wSum += w; T *= st; if (T < .01) break;
      }
      t += dt;
    }
    float fade = smoothstep(maxD, maxD * .72, t0) * uFadeV; float a = (1.0 - T) * fade; oC = vec4(L * fade, a); oD = vec4(wSum > 0.0 ? dSum / wSum : 1e4, 0.0, 0.0, 0.0);
  }`;

  const ATMO = /* glsl */`
  precision highp float; precision highp samplerCube;
  in vec2 vUv; out vec4 o; uniform sampler2D tCol, tCl, tClD, tNoise; uniform samplerCube tCloud, tSkyC; uniform mat3 uToFixed; uniform vec3 uFwd; uniform float uFrame, uHasVol, uFadeV, uStar, uTime; uniform vec2 uClPx;
  ${DV.Atmo.glsl} ${RAY}
  const int N = 18;
  float hAtF(float t, float b) { float x = t * t + 2.0 * b * t, r = Rg + uCamH; return max(0.0, uCamH + x / (r + sqrt(max(r * r + x, 1.0)))); }
  vec4 cov(vec3 d) { return texture(tCloud, d); }
  // shell cloud seen from high up: returns premultiplied colour
  vec4 shellCloud(vec3 dir, float t, float hs) {
    vec3 P = uCamUp * (Rg + uCamH) + dir * t, n = normalize(P), f = uToFixed * n; float mu = dot(n, uSun);
    vec4 w = cov(f); vec3 st = normalize(uSun - n * mu + 1e-5); float px = t * .0009;
    vec3 an = abs(f); vec2 fu = an.z > max(an.x, an.y) ? f.xy : an.x > an.y ? f.yz : f.xz; fu *= 6000.0;
    float n1 = texture(tNoise, fu / 190.0).a, n2 = texture(tNoise, fu / 67.0 + .3).a, n3 = texture(tNoise, fu / 23.0).a, n4 = texture(tNoise, fu / 7.0).a, r1 = texture(tNoise, fu / 120.0).r, r2 = texture(tNoise, fu / 31.0).r;
    float c0 = w.r, ero = (n1 - .55) * .30 + (n2 - .55) * .30 + (n3 - .55) * .30 + (n4 - .55) * .22 + (.5 - r1) * .34 + (.5 - r2) * .22;
    float det = -ero, c = c0 - ero * (.30 + .70 * smoothstep(.03, .22, c0)) * (1.0 - .45 * smoothstep(.5, 1., c0)) * smoothstep(0.0, .06, c0); float a = smoothstep(.17, .46, c);
    // height differences towards the sun give relief and self shadowing
    vec3 fs = uToFixed * normalize(n + st * .0016), f2 = uToFixed * normalize(n + st * .0050); float s1 = cov(fs).r, s2 = cov(f2).r; float graz = 1.0 / max(.16, mu + .10);
    float shd = exp(-max(0.0, (s1 - c0) * 1.8 + (s2 - c0) * 1.1 - det * .75 + .04) * graz * 1.1);
    vec3 E = uSunE * sunT(hs, mu), A = uSunE * skyE(hs, mu) + vec3(.0012, .0016, .0022); float thick = smoothstep(.15, .75, c);
    vec3 col = (E * max(mu, 0.0) * mix(.70, 1.12, thick) * mix(.36, 1.0, shd) + A * .85) / 3.14159; 
    float ct = dot(dir, uSun); col += E * phaseM(ct) * .10 * (1.0 - thick);
    float ci = .60 * pow(clamp(w.g * 1.15 - .12 + (r1 - .5) * .75 * w.g + (r2 - .5) * .45 * w.g, 0., 1.), 1.7); vec3 cc = (E * max(mu, 0.0) * .72 + A * .8) / 3.14159 + E * phaseM(ct) * .05;
    a *= .96; vec4 r = vec4(col * a, a); return vec4(cc * ci + r.rgb * (1.0 - ci), ci + r.a * (1.0 - ci));
  }
  void main() {
    vec4 f = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dir = normalize(f.xyz / f.w);
    vec3 scene = texture(tCol, vUv).rgb; float sd = sceneDist(vUv, dir, uFwd); bool open = sd > 5e8;
    float cs = dot(dir, uSun);
    if (open) {
      scene += texture(tSkyC, dir).rgb * uStar;
      float ang = acos(clamp(cs, -1., 1.)); float disc = smoothstep(.00490, .00455, ang); scene += uSunE * disc * vec3(1., .96, .9) * 900.0 * (1.0 - .55 * pow(clamp(ang / .0048, 0., 1.), 3.0));
    }
    if (uHasAtm < .5) { o = vec4(scene, 1.0); return; }
    float b = (Rg + uCamH) * dot(dir, uCamUp); vec2 top = shell(b, uCamH, 100.0); if (top.x > top.y || top.y < 0.0) { o = vec4(scene, 1.0); return; }
    float t0 = max(0.0, top.x), t1 = min(top.y, sd);
    if (t1 <= t0) { o = vec4(scene, 1.0); return; }
    // cloud layer: volume when close, shell when high or far away
    vec4 cl = vec4(0.0); float cd = 1e8;
    float hs = 4.6; vec2 cs2 = shell(b, uCamH, hs); float ts = uCamH > hs ? cs2.x : cs2.y; bool grd = shell(b, uCamH, 0.0).x > 0.0 && shell(b, uCamH, 0.0).x < 1e8;
    if (cs2.x < cs2.y && ts > 0.0 && ts < sd && !(uCamH < hs && grd)) {
      float far = uHasVol > .5 ? max(1.0 - uFadeV, smoothstep(88.0, 125.0, uCamH > 5.4 ? shell(b, uCamH, 5.4).x : uCamH < 1.3 ? shell(b, uCamH, 1.3).y : 0.0)) : 1.0;
      if (far > .001) { cl = shellCloud(dir, ts, hs) * far; cd = ts; }
    }
    if (uHasVol > .5) {
      vec2 px = uClPx; vec4 v = vec4(0.0); { // box four texels wide: cancels the 4x4 dither of the march exactly
        vec2 x = vUv / px, i = floor(x), f = x - i; vec2 wA = 2.0 - f, wC = 1.0 + f, pA = i - 1.5 + 1.0 / wA, pB = i + .5, pC = i + 1.5 + f / wC;
        v += texture(tCl, vec2(pA.x, pA.y) * px) * wA.x * wA.y + texture(tCl, vec2(pB.x, pA.y) * px) * wA.y + texture(tCl, vec2(pC.x, pA.y) * px) * wC.x * wA.y;
        v += texture(tCl, vec2(pA.x, pB.y) * px) * wA.x + texture(tCl, vec2(pB.x, pB.y) * px) + texture(tCl, vec2(pC.x, pB.y) * px) * wC.x;
        v += texture(tCl, vec2(pA.x, pC.y) * px) * wA.x * wC.y + texture(tCl, vec2(pB.x, pC.y) * px) * wC.y + texture(tCl, vec2(pC.x, pC.y) * px) * wC.x * wC.y; v /= 16.0; }
      float vd = min(min(texture(tClD, vUv + px).r, texture(tClD, vUv - px).r), min(texture(tClD, vUv + vec2(px.x, -px.y)).r, texture(tClD, vUv + vec2(-px.x, px.y)).r));
      if (v.a > .002) { cd = mix(cd < 1e7 ? cd : vd, vd, v.a / max(v.a + cl.a, .001)); cl = v + cl * (1.0 - v.a); }
    }
    // march, spending samples near the lowest point of the ray where the air is
    float tc = clamp(-b, t0, t1); float la = tc - t0, lb = t1 - tc; float wa = la > 0.0 ? clamp(la / (la + lb), .3 * step(1e-3, la), 1.0 - .3 * step(1e-3, lb)) : 0.0; int NA = int(floor(wa * float(N) + .5)), NB = N - NA;
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(.06711056, .00583715))));
    vec3 L = vec3(0.0), T = vec3(1.0), Lc = vec3(0.0), Tc = vec3(1.0); bool got = false; float pR = phaseR(cs), pM = phaseM(cs), tp = t0;
    for (int i = 0; i < N; i++) {
      float te; if (i < NA) { float x = 1.0 - float(i + 1) / float(NA); te = tc - la * x * x; } else { float x = float(i - NA + 1) / float(NB); te = tc + lb * x * x; }
      float dt = te - tp; if (dt <= 0.0) continue; float t = tp + dt * (.5 + (ign - .5) * .7);
      float h = hAtF(t, b); vec3 up = normalize(uCamUp * (Rg + uCamH) + dir * t); float mu = dot(up, uSun);
      float a = exp(-h * .125), m = exp(-h * .8333), oz = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
      vec3 sR = BR * a; float sM = BMS * m; vec3 ext = sR + BME * m + BO * oz + 1e-9;
      vec3 S = (sR * pR + sM * pM) * sunT(h, mu) + (sR + sM) * msL(h, mu);
      if (!got && te >= cd) { float k = clamp((cd - tp) / dt, 0.0, 1.0); vec3 st = exp(-ext * dt * k); Lc = L + T * S * (1.0 - st) / ext; Tc = T * st; got = true; }
      vec3 st = exp(-ext * dt); L += T * S * (1.0 - st) / ext; T *= st; tp = te;
    }
    if (!got) { Lc = L; Tc = T; }
    L *= uSunE; Lc *= uSunE;
    // faint airglow line on the night limb
    float hm = hAtF(clamp(-b, t0, t1), b); if (open) L += vec3(.10, .42, .20) * .0022 * exp(-pow((hm - 92.0) / 5.0, 2.0)) * smoothstep(0.0, 60.0, uCamH);
    vec3 back = scene * T + L; vec3 res = back;
    if (cl.a > 0.0) res = Lc * cl.a + Tc * cl.rgb + (1.0 - cl.a) * back;
    o = vec4(res, 1.0);
  }`;

  const DOWN = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tCol; uniform vec2 uPx; uniform float uFirst;
  vec3 s(vec2 d){ vec3 c = texture(tCol, vUv + d*uPx).rgb; if(uFirst>.5){ c=min(c,vec3(4000.)); c/=1.+max(c.r,max(c.g,c.b))*.02; } return c; }
  void main(){ vec3 a=s(vec2(-2,-2)),b=s(vec2(0,-2)),c=s(vec2(2,-2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,2)),h=s(vec2(0,2)),i=s(vec2(2,2)),j=s(vec2(-1,-1)),k=s(vec2(1,-1)),l=s(vec2(-1,1)),m=s(vec2(1,1));
    o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.); if(any(isnan(o))||any(isinf(o)))o=vec4(0,0,0,1); }`;
  const UP = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tCol,tPrev; uniform vec2 uPx; uniform float uW;
  void main(){ vec2 p=uPx; vec3 c=texture(tPrev,vUv).rgb*4.; c+=2.*(texture(tPrev,vUv+vec2(p.x,0)).rgb+texture(tPrev,vUv-vec2(p.x,0)).rgb+texture(tPrev,vUv+vec2(0,p.y)).rgb+texture(tPrev,vUv-vec2(0,p.y)).rgb); c+=texture(tPrev,vUv+p).rgb+texture(tPrev,vUv-p).rgb+texture(tPrev,vUv+vec2(p.x,-p.y)).rgb+texture(tPrev,vUv+vec2(-p.x,p.y)).rgb; c/=16.; o=vec4(mix(texture(tCol,vUv).rgb,c,uW),1.); }`;
  const FINAL = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tCol,tBloom,tDepth; uniform float uExp,uTime,uBloom,uHeat,uFlare,uAspect,uFade,uShake,uGrain,uRed; uniform vec2 uSunS, uPx;
  // filmic response fitted to the ACES output transform, with a gentle hue-preserving blend
  vec3 aces(vec3 v){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    v=I*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(O*v,0.,1.); }
  vec3 tone(vec3 c){ c=max(c,0.); c.g+=.055*max(0.,c.b-c.g); c.r-=.03*max(0.,c.b-c.r); vec3 a=aces(c); return mix(1.055*pow(a,vec3(1./2.4))-.055, 12.92*a, step(a,vec3(.0031308))); }
  // Edge smoothing where one surface ends in front of another: the atmosphere and effects passes only know one depth per pixel there.
  // Works along luminance contours in a compressed range, and leaves thin lines and points alone.
  vec3 W(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))*uExp); } float Y(vec3 w){ return sqrt(max(0.,dot(w,vec3(.3,.59,.11))*uExp)); }
  vec3 S(vec2 u, vec2 ca){ return W(max(vec3(texture(tCol,u+ca).r,texture(tCol,u).g,texture(tCol,u-ca).b),0.)); }
  vec3 smoothed(vec2 u, vec2 ca){ vec2 p=uPx; vec3 m=S(u,ca); float z=texture(tDepth,u).r, z1=texture(tDepth,u-p).r, z2=texture(tDepth,u+p).r, z3=texture(tDepth,u+vec2(p.x,-p.y)).r, z4=texture(tDepth,u+vec2(-p.x,p.y)).r;
    if(max(z,max(max(z1,z2),max(z3,z4)))-min(z,min(min(z1,z2),min(z3,z4)))<.001) return m/max(1.-max(m.r,max(m.g,m.b))*uExp,1e-4); float yM=Y(m), a=Y(W(texture(tCol,u+vec2(-p.x,-p.y)).rgb)), b=Y(W(texture(tCol,u+vec2(p.x,-p.y)).rgb)), c=Y(W(texture(tCol,u+vec2(-p.x,p.y)).rgb)), d=Y(W(texture(tCol,u+p).rgb));
    float l4=min(min(a,b),min(c,d)), h4=max(max(a,b),max(c,d)), lo=min(yM,l4), hi=max(yM,h4); if(hi-lo>max(.035,hi*.10)&&yM<h4+.02&&yM>l4-.02){ vec2 g=vec2((c+d)-(a+b),(a+c)-(b+d)); float k=1./(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03125,.0078)); g=clamp(g*k,-8.,8.)*p; vec3 A=.5*(S(u-g/6.,ca)+S(u+g/6.,ca)), B=A*.5+.25*(S(u-g*.5,ca)+S(u+g*.5,ca)); float y=Y(B); m=(y<lo||y>hi)?A:B; }
    return m/max(1.-max(m.r,max(m.g,m.b))*uExp,1e-4); }
  float ghost(vec2 p, vec2 c, float r, float s){ return smoothstep(r, r*s, length((p-c)*vec2(uAspect,1.))); }
  void main(){ vec2 uv=vUv; if(uHeat>0.){ uv+=vec2(sin(uv.y*90.+uTime*23.),cos(uv.x*80.+uTime*19.))*.0011*uHeat; }
    vec2 q=uv-.5; float r2=dot(q,q); vec3 c; vec2 ca=q*r2*.0045; c=smoothed(uv,ca);
    vec3 bl=texture(tBloom,uv).rgb; c=mix(c,bl,uBloom);
    if(uFlare>.001){ vec2 s=uSunS; vec2 v=.5-s; vec3 f=vec3(0.); f+=vec3(.25,.5,1.)*ghost(uv,s+v*1.35,.055,.86)*.5; f+=vec3(1.,.55,.2)*ghost(uv,s+v*1.75,.025,.7); f+=vec3(.3,1.,.6)*ghost(uv,s+v*2.3,.095,.93)*.32; f+=vec3(.9,.3,.5)*ghost(uv,s+v*.62,.016,.6); f+=vec3(.4,.6,1.)*ghost(uv,s+v*2.9,.16,.96)*.22;
      vec2 d=(uv-s)*vec2(uAspect,1.); float st=exp(-abs(d.y)*260.)*exp(-abs(d.x)*2.6); f+=vec3(.35,.55,1.)*st*1.1; float an=atan(d.y,d.x),rr=length(d); f+=vec3(1.,.92,.8)*pow(abs(cos(an*3.+.6)),260.)*exp(-rr*7.)*2.2; c+=f*uFlare*.045/max(uExp,.05)*1.0; }
    c*=uExp; c*=1.-r2*.62; c=tone(c); c=mix(c,vec3(c.r*.9+.02,c.gb*.25),uRed*smoothstep(.05,.5,r2)); 
    float n=fract(sin(dot(gl_FragCoord.xy+mod(uTime,10.)*61.,vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*(uGrain+1./255.); c*=1.-uFade;
    o=vec4(c,1.); }`;

  class Pipeline {
    constructor(canvas, opts) {
      const rd = this.rd = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', depth: false, stencil: false, logarithmicDepthBuffer: true });
      rd.toneMapping = THREE.NoToneMapping; rd.outputColorSpace = THREE.LinearSRGBColorSpace; rd.autoClear = false; rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap; rd.shadowMap.autoUpdate = true; rd.debug.checkShaderErrors = !!opts.debug;
      this.q = Object.assign({ scale: 1, msaa: 4, clouds: 36, cloudScale: 0.5, bake: 1024, vol: 64, tiles: 2.6 }, opts.quality);
      this.far = 6e8; this.cam = new THREE.PerspectiveCamera(50, 1, 0.1, this.far); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false;
      U.uLogF.value = 1 / Math.log2(this.far + 1); this.logK = Math.log2(this.far + 1);
      this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.fx = new THREE.Scene(); this.bg = new THREE.Scene(); this.stars = DV.Sky.starPoints(); this.bg.add(this.stars);
      U.tNoise.value = DV.makeNoiseTex(512); U.tCity.value = DV.makeCityTex(512);
      U.tCloud.value = DV.Sky.bakeCube(rd, DV.Sky.CLOUD_BAKE, this.q.bake, THREE.UnsignedByteType);
      const skyC = DV.Sky.bakeCube(rd, DV.Sky.SKY_BAKE, Math.min(1024, this.q.bake), HF);
      const vol = DV.Sky.bakeVolume(rd, this.q.vol);
      const V3 = () => ({ value: new THREE.Vector3() });
      this.C = Object.assign({ uInvVP: { value: new THREE.Matrix4() }, uCam: V3(), uCamUp: V3(), uCamH: { value: 0 }, uLogK: { value: this.logK }, uHasAtm: { value: 1 }, tDepth: { value: null }, uFwd: V3(), uFrame: { value: 0 }, tSkyC: { value: skyC }, tVol: { value: vol }, uVolO: V3(), uSteps: { value: this.q.clouds }, uFadeV: { value: 1 }, uHasVol: { value: 0 }, tCol: { value: null }, tCl: { value: null }, tClD: { value: null }, uStar: { value: 1 }, uClPx: { value: new THREE.Vector2() } }, U);
      const mk = (frag, uniforms) => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DV.Sky.QUAD_V, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }); const s = DV.Sky.quadScene(m); s.u = uniforms; return s; };
      this.sClouds = mk(CLOUDS, this.C); this.sAtmo = mk(ATMO, this.C);
      this.sDown = mk(DOWN, { tCol: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
      this.sUp = mk(UP, { tCol: { value: null }, tPrev: { value: null }, uPx: { value: new THREE.Vector2() }, uW: { value: .6 } });
      this.sFinal = mk(FINAL, { tCol: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uExp: { value: 1 }, uTime: U.uTime, uBloom: { value: .06 }, uHeat: { value: 0 }, uFlare: { value: 0 }, uAspect: { value: 1 }, uFade: { value: 0 }, uShake: { value: 0 }, uGrain: { value: .012 }, uRed: { value: 0 }, uSunS: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() } });
      this.fxU = { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uLogK: { value: this.logK } };
      this.frame = 0; this.post = this.sFinal.u;
    }
    resize(w, h, pr) {
      this.cssW = w; this.cssH = h; this.pr = pr; const W = Math.max(2, Math.round(w * pr * this.q.scale)), H = Math.max(2, Math.round(h * pr * this.q.scale)); this.rd.setPixelRatio(1); this.rd.setSize(W, H, false);
      if (W === this.W && H === this.H) return; this.W = W; this.H = H; for (const r of [this.rtS, this.rtA, this.rtC, ...(this.mips || []), ...(this.ups || [])]) r && r.dispose();
      const base = { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
      const depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
      this.rtS = new THREE.WebGLRenderTarget(W, H, { type: HF, samples: this.q.msaa, depthTexture: depth, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.rtA = new THREE.WebGLRenderTarget(W, H, base); const cw = Math.ceil(W * this.q.cloudScale), ch = Math.ceil(H * this.q.cloudScale); this.rtC = new THREE.WebGLRenderTarget(cw, ch, Object.assign({ count: 2 }, base)); this.C.uClPx.value.set(1 / cw, 1 / ch);
      this.mips = []; this.ups = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 7 && a > 4 && b > 4; i++) { this.mips.push(new THREE.WebGLRenderTarget(a, b, base)); this.ups.push(new THREE.WebGLRenderTarget(a, b, base)); a >>= 1; b >>= 1; }
      this.C.tDepth.value = this.fxU.tDepth.value = this.post.tDepth.value = depth; this.C.tCol.value = this.rtS.texture; this.C.tCl.value = this.rtC.textures[0]; this.C.tClD.value = this.rtC.textures[1]; this.fxU.uRes.value.set(W, H); this.cam.aspect = W / H; this.post.uAspect.value = W / H; this.post.uPx.value.set(1 / W, 1 / H); this.stars.material.uniforms.uPx.value = Math.max(1, H / 900);
    }
    // view: {pos (rel. body centre, m), q (camera quaternion), fov, body, height}
    setView(v) {
      const c = this.cam; c.fov = v.fov; c.near = .05; c.far = this.far; c.updateProjectionMatrix(); c.matrixWorld.makeRotationFromQuaternion(new THREE.Quaternion(v.q[0], v.q[1], v.q[2], v.q[3])); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
      const near1 = new THREE.PerspectiveCamera(v.fov, c.aspect, 1, 10); near1.updateProjectionMatrix(); const vp = new THREE.Matrix4().multiplyMatrices(near1.projectionMatrix, c.matrixWorldInverse); this.C.uInvVP.value.copy(vp).invert(); this.vp = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      const f = DV.Q.rot(v.q, [0, 0, -1]); this.C.uFwd.value.set(f[0], f[1], f[2]);
      const h = v.atmH / 1000, up = v.atmUp; this.C.uCamUp.value.set(up[0], up[1], up[2]); this.C.uCamH.value = Math.max(0.0005, h); this.C.uHasAtm.value = v.hasAtm ? 1 : 0;
      const near = v.hasAtm && h < 45; this.C.uFadeV.value = 1 - DV.smooth(24, 42, h); this.C.uHasVol.value = near && this.q.clouds > 0 ? 1 : 0;
      // clouds noise is anchored to the ground, wrapped to keep precision
      if (near) { const o = v.volO; this.C.uVolO.value.set(o[0], o[1], o[2]); }
      // frustum planes (unit, through the camera)
      const t = Math.tan(v.fov * Math.PI / 360), a = t * c.aspect, R = p => DV.Q.rot(v.q, DV.V.norm(p)); this.frustum = [R([1, 0, -a]), R([-1, 0, -a]), R([0, 1, -t]), R([0, -1, -t]), f]; this.texel = 2 * t / this.H;
    }
    pass(s, rt) { this.rd.setRenderTarget(rt); this.rd.render(s, DV.Sky.cam0); }
    render() {
      const rd = this.rd; this.frame++; this.C.uFrame.value = this.q.still ? 0 : this.frame % 64;
      rd.setRenderTarget(this.rtS); rd.setClearColor(0, 1); rd.clear(true, true, false); this.stars.material.uniforms.uB.value = this.C.uStar.value; rd.render(this.bg, this.cam); rd.render(this.scene, this.cam);
      if (this.C.uHasVol.value > .5) this.pass(this.sClouds, this.rtC);
      this.pass(this.sAtmo, this.rtA);
      rd.setRenderTarget(this.rtA); rd.render(this.fx, this.cam);
      const d = this.sDown.u; let src = this.rtA.texture, w = this.W, h = this.H; this.mips.forEach((m, i) => { d.tCol.value = src; d.uPx.value.set(1 / w, 1 / h); d.uFirst.value = i === 0 ? 1 : 0; this.pass(this.sDown, m); src = m.texture; w = m.width; h = m.height; });
      const u = this.sUp.u; let prev = this.mips[this.mips.length - 1].texture; for (let i = this.mips.length - 2; i >= 0; i--) { u.tCol.value = this.mips[i].texture; u.tPrev.value = prev; u.uPx.value.set(1 / this.mips[i + 1].width, 1 / this.mips[i + 1].height); u.uW.value = .62; this.pass(this.sUp, this.ups[i]); prev = this.ups[i].texture; }
      this.post.tCol.value = this.rtA.texture; this.post.tBloom.value = prev; rd.setRenderTarget(null); this.pass(this.sFinal, null);
    }
    // project a camera-relative point to css pixels; z < 0 means behind
    project(p) { const e = this.vp.elements, x = e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], y = e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], w = e[3] * p[0] + e[7] * p[1] + e[11] * p[2] + e[15]; return { x: (x / w * .5 + .5) * this.cssW, y: (.5 - y / w * .5) * this.cssH, w }; }
  }
  DV.Pipeline = Pipeline;
})();
