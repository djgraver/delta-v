'use strict';
// Bodies, spaceports and stations of the Veyra system.
(function (G) {
  const DV = G.DV, { V, Orbit, TAU } = DV, T = DV.Terrain;
  const DEG = Math.PI / 180;
  const DAY = 86400;               // sidereal day of Veyra

  const latlon = (la, lo) => { la *= DEG; lo *= DEG; const c = Math.cos(la); return [c * Math.cos(lo), c * Math.sin(lo), Math.sin(la)]; };

  // Veyra is an Earth-sized world: 12,000 km across, 7.5 km/s to stay in low orbit.
  const veyra = {
    id: 'veyra', name: 'Veyra', R: 6000e3, g: 9.81, sea: true, omega: TAU / DAY, rot0: 0,
    atm: { rho0: 1.225, H: 7600, top: 110e3, a0: 335 }, soi: Infinity, sites: []
  };
  veyra.mu = veyra.g * veyra.R * veyra.R;
  // Sable, the moon
  const sable = {
    id: 'sable', name: 'Sable', R: 1400e3, g: 1.52, sea: false, atm: null, parent: veyra, sites: []
  };
  sable.mu = sable.g * sable.R * sable.R;
  sable.orbit = Orbit.make({ mu: veyra.mu, a: 262000e3, e: 0, inc: 25.4 * DEG, lan: 118 * DEG, M0: 1.9 });
  sable.omega = sable.orbit.n; sable.rot0 = 0;
  sable.soi = sable.orbit.a * Math.pow(sable.mu / veyra.mu, 0.4);

  // the sun is far enough away to be a direction; it creeps round once a year
  const YEAR = 365.25 * DAY;
  const sunDir = t => { const L = 0.62 + 2.57 + TAU * t / YEAR, ob = 20 * DEG; const s = Math.sin(L); return V.norm([Math.cos(L), s * Math.cos(ob), s * Math.sin(ob)]); };

  const PORTS = {
    halden: { id: 'halden', name: 'Port Halden', body: veyra, lat: 25.0, lon: 8.06, elev: 14, az: 90, r0: 1900, r1: 6500, blurb: 'Coastal launch complex under the Marr Range. Open ocean to the east.' },
    ridgeway: { id: 'ridgeway', name: 'Ridgeway Field', body: veyra, lat: 27.2, lon: 47.0, elev: 62, az: 90, r0: 1900, r1: 7000, blurb: 'Inland grass strip where the wind never drops. 3,700 km downrange of Halden.' },
    saltmere: { id: 'saltmere', name: 'Saltmere', body: veyra, lat: 19.5, lon: 119.0, elev: 26, az: 90, r0: 1900, r1: 6500, blurb: 'Salt-flat port at the foot of a four-kilometre escarpment.' },
    pells: { id: 'pells', name: "Pell's Rest", body: sable, lat: 6.2, lon: 21.5, elev: -900, az: 90, r0: 1500, r1: 6000, blurb: 'Ice miners and hermits on the edge of a lava sea. No air, no second chances.' }
  };
  for (const p of Object.values(PORTS)) {
    p.d = latlon(p.lat, p.lon); p.kind = 'port';
    p.east = V.norm([-p.d[1], p.d[0], 0]); p.north = V.cross(p.d, p.east);
    if (p.id === 'pells') p.elev = Math.round(T.sample({ id: 'sable', R: sable.R, sites: [] }, p.d[0], p.d[1], p.d[2], 3000)[0]);
    p.body.sites.push({ d: p.d, elev: p.elev, r0: p.r0, r1: p.r1, id: p.id });
  }
  T.prepBody(veyra); T.prepBody(sable);

  // ---------- frames ----------
  const rotAngle = (b, t) => (b.rot0 + b.omega * t) % TAU;
  const bodyPos = (b, t) => b.orbit ? Orbit.at(b.orbit, t).r : [0, 0, 0];
  const bodyVel = (b, t) => b.orbit ? Orbit.at(b.orbit, t).v : [0, 0, 0];
  const toInertial = (b, d, t) => V.rotZ(d, rotAngle(b, t));
  const toFixed = (b, r, t) => V.rotZ(r, -rotAngle(b, t));
  // velocity of the co-rotating ground/air at inertial position r
  const airVel = (b, r) => [-b.omega * r[1], b.omega * r[0], 0];
  const groundHeight = (b, dFixed, wl) => { const h = T.height(b, dFixed[0], dFixed[1], dFixed[2], wl); return b.sea && h < 0 ? 0 : h; };

  // ---------- stations ----------
  // docking ports and collision solids in station axes: c = capsule, b = box, t = torus about y, s = spokes
  const pt = (y, n) => ({ p: [0, y, 0], n: [0, n, 0] });
  const SHAPES = {
    ring: { R: 64, ports: [pt(31.75, 1), pt(-31.35, -1)], solid: [['c', [0, -29, 0], [0, 29.5, 0], 3.2], ['c', [-59, -3, 0], [59, -3, 0], 1.6], ['b', [-45.5, -3, 0], [10, 10, 26]], ['b', [45.5, -3, 0], [10, 10, 26]], ['t', [0, 1, 0], 27, 2.7], ['c', [0, -3, 0], [0, -3, 20], 2.5]] },
    yard: { R: 60, ports: [pt(34.25, 1)], solid: [['c', [0, 11, 0], [0, 32, 0], 4], ['b', [0, -16, 0], [18.5, 31, 18.5]], ['c', [-41, 8, 0], [41, 8, 0], 1.4], ['b', [34, 8, 0], [10, 8, 20]], ['b', [-34, 8, 0], [10, 8, 20]]] },
    wheel: { R: 72, ports: [pt(23.75, 1)], solid: [['c', [0, -12, 0], [0, 12, 0], 6.4], ['c', [0, 12, 0], [0, 21.5, 0], 3], ['t', [0, 7, 0], 62, 4.6], ['t', [0, -7, 0], 62, 4.6], ['s', 8, 62, 1.6, 5.6], ['s', 8, 62, 1.6, -5.6]] },
    outpost: { R: 25, ports: [pt(11.75, 1)], solid: [['c', [0, -11, 0], [0, 9.5, 0], 2.6], ['b', [12, -1.2, 0], [10, 6, .6]], ['b', [-12, -1.2, 0], [10, 6, .6]]] },
    capsule: { R: 9, ports: [pt(4.15, 1)], solid: [['c', [0, -4.8, 0], [0, 1.6, 0], 2.1], ['b', [6, -3.4, 0], [4, 3, .3]]] },
    wreck: { R: 34, ports: [pt(19.75, 1)], solid: [['c', [0, -4, 0], [0, 15, 0], 4], ['c', [0, -30, 0], [0, -8, 0], 4.6], ['t', [0, -5, 0], 9, 1], ['b', [12, 4, 0], [8, 6, .4]]] },
    satellite: { R: 5, ports: [], solid: [['c', [0, -.5, 0], [0, .5, 0], 1.2]] }
  };
  const shaped = o => Object.assign(o, SHAPES[o.model]);
  // A station whose period divides the day exactly passes the same spot at the same time every day, so a port
  // has one perfect launch window per day. `lead` is how far ahead of the port (degrees) it is at that moment.
  function windowStation(o) {
    const port = PORTS[o.port], n = o.perDay, mu = veyra.mu, T0 = DAY / n, a = Math.cbrt(mu * T0 * T0 / (TAU * TAU));
    const inc = o.inc * DEG, lat = port.lat * DEG;
    // sidereal angle of the port at the window
    const th = port.lon * DEG + veyra.omega * o.tw;
    // ascending pass: port sits at argument of latitude u with sin u = sin lat / sin i
    const su = Math.min(1, Math.sin(lat) / Math.sin(inc)); let u = Math.asin(su); if (o.desc) u = Math.PI - u;
    const dl = Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u));
    const lan = th - dl;
    const ec = o.ecc || 0, ap = o.argp || 0, nu = u + o.lead * DEG - ap, Ea = 2 * Math.atan2(Math.sqrt(1 - ec) * Math.sin(nu / 2), Math.sqrt(1 + ec) * Math.cos(nu / 2)), M0 = Ea - ec * Math.sin(Ea) - TAU / T0 * o.tw;
    return shaped(Object.assign({ kind: 'station', body: veyra, orbit: Orbit.make({ mu, a, e: ec, argp: ap, inc, lan, M0 }), window: { port: o.port, tw: o.tw, period: DAY, lead: o.lead } }, o));
  }
  const STATIONS = {
    halden_orb: windowStation({ id: 'halden_orb', name: 'Halden Orbital', port: 'halden', perDay: 16, inc: 25.3, lead: 5, tw: 6.55 * 3600, model: 'ring', blurb: 'The front door of Veyra. 389 km up, eighteen crew, two docking ports.' }),
    cinder: windowStation({ id: 'cinder', name: 'Cinder Yard', port: 'halden', perDay: 15, inc: 34, lead: 24, tw: 14.2 * 3600, model: 'yard', blurb: 'Shipbreakers and refitters at 670 km, on a steeper orbit.' }),
    wheel: windowStation({ id: 'wheel', name: 'The Wheel', port: 'saltmere', perDay: 14, inc: 30, lead: 30, tw: 12.5 * 3600, model: 'wheel', spin: 2.4 * DEG, blurb: 'A spun-gravity hotel. The dock is on the hub, and the hub never stops turning.' }),
    lantern: shaped({ id: 'lantern', name: 'Lantern', kind: 'station', body: sable, orbit: Orbit.make({ mu: sable.mu, a: sable.R + 110e3, inc: 7 * DEG, lan: 0.7, M0: 0.4 }), model: 'outpost', blurb: 'A lonely relay in low orbit around Sable.' })
  };

  // Station attitude: nose of the docking axis along the orbit (faces the arriving ship), "up" away from the planet.
  function stationState(s, t) {
    const st = Orbit.at(s.orbit, t); let q, w;
    if (s.tumble) {                                     // free-tumbling derelict
      const a = s.tumble; q = DV.Q.mul(DV.Q.axis(a.axis, a.rate * t), a.q0); w = V.mul(a.axis, a.rate);
    } else {
      const up = V.norm(st.r), y = V.norm(V.cross(s.orbit.W, up));
      q = DV.Q.look(s.flip ? V.neg(y) : y, up); w = V.mul(s.orbit.W, s.orbit.H / V.len2(st.r));
      if (s.spin) { const ax = DV.Q.rot(q, [0, 1, 0]); q = DV.Q.mul(DV.Q.axis(ax, s.spin * t), q); w = V.add(w, V.mul(ax, s.spin)); }
    }
    return { r: st.r, v: st.v, q, w };
  }

  // next launch window for a station from its home port (seconds from t), or null
  function nextWindow(s, t) {
    if (!s.window) return null;
    const w = s.window; let k = Math.ceil((t - w.tw) / w.period); return w.tw + k * w.period - t;
  }

  DV.DEG = DEG; DV.DAY = DAY;
  DV.BODIES = { veyra, sable }; DV.PORTS = PORTS; DV.STATIONS = STATIONS;
  Object.assign(DV, { latlon, sunDir, rotAngle, bodyPos, bodyVel, toInertial, toFixed, airVel, groundHeight, stationState, nextWindow, windowStation, SHAPES, shaped });
})(typeof globalThis !== 'undefined' ? globalThis : window);
