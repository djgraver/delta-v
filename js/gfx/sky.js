'use strict';
// Star field, cloud cover map, and the full-screen passes: volumetric clouds, atmosphere, bloom, tone mapping.
(function () {
  const DV = window.DV;
  const QUAD_V = `out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const NOISE = /* glsl */`
  uint hsh(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; return v.x; }
  vec3 grd(ivec3 i){ uint h = hsh(uvec3(i + 32768)); float z = float(h & 1023u) / 511.5 - 1.0, a = float((h >> 10) & 4095u) / 4095.0 * 6.2831853; float r = sqrt(max(0.0, 1.0 - z*z)); return vec3(r*cos(a), r*sin(a), z) * 1.55; }
  float gn(vec3 p){ vec3 f = floor(p); ivec3 i = ivec3(f); vec3 w = p - f, u = w*w*w*(w*(w*6.0-15.0)+10.0);
    #define D(a,b,c) dot(grd(i+ivec3(a,b,c)), w-vec3(a,b,c))
    return mix(mix(mix(D(0,0,0),D(1,0,0),u.x),mix(D(0,1,0),D(1,1,0),u.x),u.y),mix(mix(D(0,0,1),D(1,0,1),u.x),mix(D(0,1,1),D(1,1,1),u.x),u.y),u.z); }
  float fbm(vec3 p, int o){ float s=0.0,a=1.0; for(int i=0;i<o;i++){ s+=a*gn(p); a*=0.52; p = vec3(p.x*1.6+p.y*1.2, p.y*1.6-p.x*1.2, p.z*2.0) + vec3(3.1,7.7,11.3); } return s; }
  float worley(vec3 p){ vec3 f=floor(p); float m=1.0; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ ivec3 c=ivec3(f)+ivec3(x,y,z); uint h=hsh(uvec3(c+32768)); vec3 o=vec3(h&255u,(h>>8)&255u,(h>>16)&255u)/255.0; m=min(m,length(vec3(c)+o-p)); } return m; }
  `;
  const FACE = `vec3 cubeDir(int f, vec2 uv){ vec2 c = uv*2.0-1.0; if(f==0)return vec3(1.,-c.y,-c.x); if(f==1)return vec3(-1.,-c.y,c.x); if(f==2)return vec3(c.x,1.,c.y); if(f==3)return vec3(c.x,-1.,-c.y); if(f==4)return vec3(c.x,-c.y,1.); return vec3(-c.x,-c.y,-1.); }`;

  // ---- weather map: r = cumulus/stratus cover, g = high cirrus, b = storm mask ----
  const CLOUD_BAKE = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform int uFace; uniform vec3 uPt[3]; ${NOISE} ${FACE}
  vec3 rotA(vec3 p, vec3 k, float a){ return p*cos(a) + cross(k,p)*sin(a) + k*dot(k,p)*(1.0-cos(a)); }
  const int NC = 14;
  void main(){
    vec3 d = normalize(cubeDir(uFace, vUv)), q = d; float storm = 0.0, eye = 1.0, arms = 0.0;
    for (int i=0;i<NC;i++){ uint h = hsh(uvec3(i*7+3, i*13+1, 91)); float la = (i<9 ? mix(.62,1.05, float(h&255u)/255.) : mix(.18,.36, float(h&255u)/255.)) * ((i&1)==0?1.:-1.), lo = float((h>>8)&1023u)/1023.*6.2832;
      vec3 c = vec3(cos(la)*cos(lo), cos(la)*sin(lo), sin(la)); float R = i<9 ? mix(.13,.26,float((h>>18)&255u)/255.) : mix(.045,.075,float((h>>18)&255u)/255.);
      float r = acos(clamp(dot(q,c),-1.,1.))/R; if (r < 2.6) { float tw = (i<9?3.4:6.5)*exp(-r*1.35)*sign(c.z); q = rotA(q,c,tw); float g = exp(-r*r*1.1); storm = max(storm, g*(i<9?.55:1.)); if(i>=9) eye *= smoothstep(.02,.07,r*.35); vec3 e=normalize(cross(vec3(0,0,1),c)), n=cross(c,e); float an=atan(dot(q,n),dot(q,e)); arms = max(arms, g*(.5+.5*cos(an*2.0+log(r+.05)*4.2*sign(c.z)))); } }
    vec3 zs = vec3(1., 1., 1.7);
    vec3 w = vec3(fbm(q*zs*1.9+4.1,4), fbm(q*zs*1.9-8.2,4), fbm(q*zs*1.9+17.0,4));
    vec3 v = q*zs*4.6 + w*1.5; vec3 w2 = vec3(fbm(v+3.,5), fbm(v-5.,5), fbm(v+9.,5));
    float lat = abs(d.z);
    float big = fbm(q*zs*2.1 + w*.75 + 1.7, 5);
    float fil = fbm(q*zs*5.2 + w*1.3 + w2*.85, 8);
    float fine = fbm(q*38.0 + w2*2.2 + w*4., 6);
    float cell = 1.0 - worley(q*70.0 + w2*1.4); float puff = 1.0 - worley(q*170.0 + w2*2.);
    float band = .26*exp(-pow((d.z-.07+.06*w.x)/.09,2.)) - .26*exp(-pow((lat-.40+.07*w.y)/.14,2.)) + .20*exp(-pow((lat-.82)/.17,2.));
    float a = big*.55 + fil*.62 + band + storm*.26 + (arms-.35*storm)*.62 - .13;
    float c = smoothstep(-.02,.80,a + fine*.17);
    // broken fair-weather cumulus and stratocumulus decks
    float sc = smoothstep(.12,-.22,big) * smoothstep(-.10,.38, gn(q*3.7+31.)+.35*w2.x+.1);
    c = max(c, sc*smoothstep(.42,.80,cell*.62+puff*.38+fine*.28)*.50);
    c *= eye;
    // a dependable field of trade cumulus around each port on Veyra
    vec3 pt[3] = vec3[3](uPt[0], uPt[1], uPt[2]); for (int i = 0; i < 3; i++) { float r = length(d - pt[i]) * 6000.; float m = smoothstep(620., 160., r + 160. * w2.x); float tc = smoothstep(.36, .74, (1.0 - worley(d*330. + w2*3.)) * .62 + (1.0 - worley(d*760.)) * .34 + fine * .22 + .10 * fil); c = max(c * (1. - .75 * m), m * tc * .62); }
    vec3 ci = q*vec3(4.,4.,13.) + w*1.9 + w2*.5; float cir = smoothstep(.05,.85, fbm(ci+40.,8)*.9 + .55*gn(q*2.1+77.) + .08 + storm*.2);
    o = vec4(clamp(c,0.,1.), cir, storm, 1.0);
  }`;
  // ---- deep sky ----
  const SKY_BAKE = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform int uFace; ${NOISE} ${FACE}
  void main(){ vec3 d = normalize(cubeDir(uFace, vUv)); vec3 ax = normalize(vec3(.42,-.55,.72)), cen = normalize(cross(ax, vec3(.3,.9,.2)));
    float b = dot(d,ax), t = dot(d,cen); vec3 w = vec3(gn(d*3.+2.),gn(d*3.-9.),gn(d*3.+30.));
    float n = fbm(d*4.+w*.5,7), n2 = fbm(d*9.+w+21.,6), wid = .13+.10*smoothstep(-.2,1.,t);
    float core = exp(-b*b/(wid*wid)); float bulge = exp(-(b*b*22.+(1.-t)*(1.-t)*7.));
    float dust = smoothstep(-.05,.62, n*.7+n2*.4 + .55*exp(-b*b/.0035) - .10) * exp(-b*b/.035);
    float g = (core*(.55+.45*n+.25*n2)*(.35+.65*smoothstep(-.6,.9,t)) + bulge*1.2) ; g = max(g,0.)*(1.-.88*dust);
    vec3 c = mix(vec3(.50,.62,1.), vec3(1.,.78,.55), clamp(bulge*1.4+.25*t,0.,1.))*g;
    float neb = smoothstep(.45,1.,fbm(d*7.-50.,6)+core*.35)*core; c += vec3(1.,.22,.30)*neb*.30;
    float fs = 0.0; for(int i=0;i<2;i++){ vec3 p = d*(140.+float(i)*170.); vec3 f=floor(p); uint h=hsh(uvec3(ivec3(f)+4096+i)); vec3 c0=f+vec3(h&255u,(h>>8)&255u,(h>>16)&255u)/255.; float r=length(p-c0); fs += smoothstep(.34,.0,r)*pow(float((h>>24)&255u)/255.,7.)*(.4+2.*core); }
    c += vec3(.9,.95,1.)*fs*.7;
    o = vec4(c*.0105,1.);
  }`;

  function bakeCube(rd, frag, size, type) {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_V, fragmentShader: frag, uniforms: { uFace: { value: 0 }, uPt: { value: ['halden', 'ridgeway', 'saltmere'].map(k => new THREE.Vector3(...DV.PORTS[k].d)) } }, depthTest: false, depthWrite: false });
    const s = quadScene(m); for (let f = 0; f < 6; f++) { m.uniforms.uFace.value = f; rt.texture.generateMipmaps = f === 5; rd.setRenderTarget(rt, f); rd.render(s, cam0); } rd.setRenderTarget(null); m.dispose(); return rt.texture;
  }
  const cam0 = new THREE.Camera(); let quadG = null;
  function quadScene(mat) { quadG = quadG || new THREE.PlaneGeometry(2, 2); const s = new THREE.Scene(), m = new THREE.Mesh(quadG, mat); m.frustumCulled = false; s.add(m); s.matrixWorldAutoUpdate = false; s.quad = m; return s; }

  function bakeVolume(rd, size) {
    const rt = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false }); const t = rt.texture; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_V, depthTest: false, depthWrite: false, uniforms: { uZ: { value: 0 } }, fragmentShader: /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform float uZ;
      uint hsh(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; return v.x; }
      float wt(vec3 p,int P,int s){ p*=float(P); vec3 f=floor(p); float m=1.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ ivec3 c=ivec3(f)+ivec3(x,y,z); ivec3 w=(c%P+P)%P; uint h=hsh(uvec3(w+s)); vec3 q=vec3(h&255u,(h>>8)&255u,(h>>16)&255u)/255.; m=min(m,length(vec3(c)+q-p)); } return 1.-m; }
      vec3 grd(ivec3 i,int P,int s){ i=(i%P+P)%P; uint h=hsh(uvec3(i+s)); float z=float(h&1023u)/511.5-1.,a=float((h>>10)&4095u)/4095.*6.2831853,r=sqrt(max(0.,1.-z*z)); return vec3(r*cos(a),r*sin(a),z)*1.55; }
      float gt(vec3 p,int P,int s){ p*=float(P); vec3 f=floor(p),w=p-f,u=w*w*w*(w*(w*6.-15.)+10.); ivec3 i=ivec3(f);
        #define D(a,b,c) dot(grd(i+ivec3(a,b,c),P,s),w-vec3(a,b,c))
        return mix(mix(mix(D(0,0,0),D(1,0,0),u.x),mix(D(0,1,0),D(1,1,0),u.x),u.y),mix(mix(D(0,0,1),D(1,0,1),u.x),mix(D(0,1,1),D(1,1,1),u.x),u.y),u.z); }
      void main(){ vec3 p=vec3(vUv,uZ); float pf=gt(p,4,3)+.5*gt(p,8,5)+.25*gt(p,16,7); float w1=wt(p,4,11)*.625+wt(p,8,13)*.25+wt(p,16,17)*.125; float w2=wt(p,8,23)*.625+wt(p,16,29)*.25+wt(p,30,31)*.125;
        float pw=clamp(pf*.5+.5,0.,1.); o=vec4(clamp((pw-(1.-w1))/(w1+.001)*.6+.4*w1,0.,1.), w1, w2, pw); }` });
    const s = quadScene(m); for (let z = 0; z < size; z++) { m.uniforms.uZ.value = (z + .5) / size; rd.setRenderTarget(rt, z); rd.render(s, cam0); } rd.setRenderTarget(null); m.dispose(); return t;
  }

  function starPoints() {
    const n = 5200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), r = DV.rng(77);
    for (let i = 0; i < n; i++) {
      const z = r() * 2 - 1, a = r() * DV.TAU, q = Math.sqrt(1 - z * z); pos[i * 3] = q * Math.cos(a); pos[i * 3 + 1] = q * Math.sin(a); pos[i * 3 + 2] = z;
      const m = Math.min(1, Math.pow(1 - r(), -0.62) * 0.022 + 0.006), t = r(); const c = t < .15 ? [1, .72, .48] : t < .35 ? [1, .88, .72] : t < .75 ? [.95, .97, 1] : [.68, .80, 1];
      col[i * 3] = c[0] * m; col[i * 3 + 1] = c[1] * m; col[i * 3 + 2] = c[2] * m;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uPx: { value: 1 }, uB: { value: 1 } },
      vertexShader: `in vec3 aC; out vec3 vC; uniform float uPx, uB; void main(){ float l = max(aC.x,max(aC.y,aC.z)); float s = clamp(sqrt(l*26.0)*1.4, 1.35, 4.2); vC = aC / (s*s) * 14.0 * uB; gl_PointSize = s*uPx; gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position*1000.0, 1.0); }`,
      fragmentShader: `precision highp float; in vec3 vC; out vec4 o; void main(){ vec2 d = gl_PointCoord-.5; float a = exp(-dot(d,d)*13.0); o = vec4(vC*a, 0.0); }` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
  }

  DV.Sky = { QUAD_V, NOISE, CLOUD_BAKE, SKY_BAKE, bakeCube, bakeVolume, quadScene, cam0, starPoints };
})();
