'use strict';
// People, contracts and conversations. Every contract is built around one problem in flying the ship.
(function (G) {
  const DV = G.DV;
  // look: parameters for the portrait painter
  const PEOPLE = {
    you: { name: 'You', role: 'Pilot', side: 'l', look: { helmet: 1, suit: '#c9ccd0', trim: '#e2561c', key: '#ffd9b0' } },
    oki: { name: 'Oki Tanner', role: 'Flight director, Port Halden', look: { skin: '#8a5a3c', hair: 'bun', hc: '#1c1614', suit: '#24405c', trim: '#e2561c', headset: 1, age: .5, key: '#ffd7a6' } },
    tamsin: { name: 'Tamsin Vale', role: 'Quartermaster, Halden Orbital', look: { skin: '#e0ac86', hair: 'curly', hc: '#8c4a22', suit: '#3f5a46', trim: '#d9d2bd', age: .2, key: '#cfe6ff' } },
    dace: { name: 'Dace Kellan', role: 'Yard boss, Cinder', look: { skin: '#b9825f', hair: 'bald', hc: '#4a4038', beard: 1, suit: '#8a5a20', trim: '#1e1f22', age: .75, key: '#ffb36a', brow: 1 } },
    varn: { name: 'Commander Varn', role: 'Port Authority, rescue desk', look: { skin: '#d9b59a', hair: 'short', hc: '#a7a9ab', suit: '#1d2430', trim: '#c9a24a', age: .8, key: '#dfe8f2', collar: 1 } },
    arbeth: { name: 'Dr. Arbeth Sool', role: 'Orbital biologist', look: { skin: '#5f3e2b', hair: 'long', hc: '#0f0c0b', suit: '#e3e3df', trim: '#3b7f8f', glasses: 1, age: .4, key: '#eaf3ff' } },
    lisk: { name: 'Lisk', role: 'Guest services, the Wheel', look: { skin: '#f0cdb4', hair: 'slick', hc: '#d8c27a', suit: '#5a1f38', trim: '#e8d9b0', age: .1, key: '#ffe2c0' } },
    rook: { name: 'Rook', role: 'Freight broker, Ridgeway', look: { skin: '#a06b46', hair: 'hood', hc: '#15120f', suit: '#3a332b', trim: '#7d6a4c', age: .45, stubble: 1, key: '#ffc48a' } },
    pell: { name: 'Pell', role: "Ice miner, Pell's Rest", look: { skin: '#c99775', hair: 'wild', hc: '#d6d6d2', beard: 1, suit: '#59606a', trim: '#b3402c', age: 1, key: '#c6d6ea' } },
    ilsa: { name: 'Ilsa Marrow', role: 'Survey pilot, the Halcyon', look: { skin: '#c78e6b', hair: 'crop', hc: '#5a5048', suit: '#b9bcc0', trim: '#2f6d8a', age: .65, scar: 1, key: '#bcd4ee' } }
  };

  // Steps: {t:'dock', st} {t:'land', port} {t:'orbit'} {t:'deploy', alt:[lo,hi]}; `leave` is the mass that stays behind there.
  // limits: g = what the cargo will stand, hours = time from liftoff, soft = fastest contact speed at the port
  const C = [
    {
      id: 'first', title: 'First light', giver: 'oki', from: 'halden', cargo: { name: 'Mail and fresh fruit', mass: 2000 }, pay: 9000, steps: [{ t: 'dock', st: 'halden_orb', leave: 2000 }], teach: true,
      brief: 'Launch from Port Halden and dock with Halden Orbital. Two tonnes, no special handling.', skill: 'Launch, rendezvous, docking',
      intro: [
        { w: 'oki', t: "So you're the one who bought Ilsa Marrow's old shuttle. Wren's a good ship. She will do exactly what you tell her, which is the problem." },
        { w: 'oki', t: "Orbit is not up. Orbit is sideways, at seven and a half kilometres a second. You climb to get out of the air, then you spend everything else going sideways." },
        { w: 'you', c: [{ t: "I've read the manual.", to: 'm' }, { t: "What kills people?", to: 'k' }] },
        { id: 'm', w: 'oki', t: "Then you know the manual was written by people sitting down. Follow the magenta marker. When it moves, you move.", to: 'e' },
        { id: 'k', w: 'oki', t: "Two things. Being sideways to the wind at Mach 2, and arriving at a station faster than they meant to. Follow the magenta marker and neither one is you." },
        { id: 'e', w: 'oki', t: "Two tonnes of mail and oranges for Halden Orbital. The window opens when the station's orbit passes over us. Miss it and you wait a day." }
      ],
      outro: [{ w: 'tamsin', t: "Hard dock. I felt that through my boots, and it was a small one. Welcome to Halden Orbital. Are those oranges?" }, { w: 'you', c: [{ t: 'Some of them are still round.', to: 'a' }, { t: "I'd like to sit down now.", to: 'a' }] }, { id: 'a', w: 'tamsin', t: "Eighteen people are about to be very fond of you. Top up your tanks. The board here has work going down, and Oki always has work coming up." }]
    },
    {
      id: 'down', title: 'Samples home', giver: 'arbeth', from: 'halden_orb', after: ['first'], cargo: { name: 'Live tissue samples', mass: 1200 }, limits: { g: 4.5 }, pay: 11000, steps: [{ t: 'land', port: 'halden' }], teach: true,
      brief: 'Undock, deorbit, and bring the samples down to Port Halden. Nothing over 4.5 g.', skill: 'Reentry, precision landing',
      intro: [
        { w: 'arbeth', t: "Six months of cell culture, in a box, and it has never felt weight. I need it on the ground and I need it calm." },
        { w: 'arbeth', t: "You come in belly first. The air will be four thousand degrees on one side of the tiles. Too shallow and you skip over the port. Too steep and the g-load crushes my work." },
        { w: 'you', c: [{ t: 'How do I steer a falling brick?', to: 'a' }, { t: 'And the landing?', to: 'b' }] },
        { id: 'a', w: 'arbeth', t: "Nose up falls short, nose down flies long. Lean to one side and she slides that way. Oki's desk will send you the predicted landing point. Walk it onto the pad.", to: 'c' },
        { id: 'b', w: 'arbeth', t: "At about two kilometres you stand her on her tail and light the air engines. Not a moment too late, please." },
        { id: 'c', w: 'arbeth', t: "Undock gently. Thank you, pilot." }
      ],
      outro: [{ w: 'arbeth', t: "They're alive. All forty dishes. You have no idea how many pilots have brought me soup." }, { w: 'oki', t: "Nice landing. I've put a few more things on the board. Some of them bite." }]
    },
    {
      id: 'glass', title: 'Glass garden', giver: 'arbeth', from: 'halden', after: ['down'], cargo: { name: 'Seedlings under glass', mass: 3500 }, limits: { g: 3.5, soft: .25 }, pay: 15000, steps: [{ t: 'dock', st: 'halden_orb', leave: 3500 }],
      brief: 'Glasshouse panels with the plants still in them. They crack above 3.5 g, and at contact speeds over 0.25 m/s.', skill: 'Throttle control on ascent',
      intro: [{ w: 'arbeth', t: "The panels go up with the roots already in. It saves four months. It also means they are, in every sense, a greenhouse." }, { w: 'oki', t: "Wren pulls over four g near the end of the pulse burn, when the tanks are light. You'll have to throttle back and carry the losses. Watch the arc on the right of the ball." }, { w: 'you', c: [{ t: "I'll fly it like it's glass.", to: 'x' }, { t: 'It costs fuel to go slowly.', to: 'x' }] }, { id: 'x', w: 'oki', t: "It costs more to go fast and arrive with gravel." }],
      outro: [{ w: 'tamsin', t: "Not one crack. We are going to have tomatoes. Actual tomatoes, up here." }]
    },
    {
      id: 'hop', title: 'No questions', giver: 'rook', from: 'halden', after: ['down'], cargo: { name: 'A sealed crate', mass: 1500 }, pay: 17000, steps: [{ t: 'land', port: 'ridgeway' }], wind: 13,
      brief: 'Once round the world and down at Ridgeway Field, in a stiff crosswind. The crate stays shut.', skill: 'Orbit and landing in one go, crosswind',
      intro: [{ w: 'rook', t: "Ridgeway's a third of the way round the planet. Trucks take nine days. You take ninety minutes. That's the whole of my business model." }, { w: 'rook', t: "Crate's sealed. The seal's a legal one. The contents are, let's say, awaiting an opinion." }, { w: 'you', c: [{ t: "I don't carry what I can't name.", to: 'n', set: { asked: 1 }, rep: { port: 1 } }, { t: 'Double hazard pay, then.', to: 'y', pay: 6000, rep: { port: -1, free: 1 } }] }, { id: 'n', w: 'rook', t: "Fair. It's a flight recorder. Off a survey ship called the Halcyon. Somebody at Ridgeway wants to hear it before the Authority does.", to: 'z', set: { halcyon: 1 } }, { id: 'y', w: 'rook', t: "See, now we understand each other. Done." }, { id: 'z', w: 'rook', t: "Wind's up across the pad at Ridgeway. Lean into it, and don't let her drift at touchdown." }],
      outro: [{ w: 'rook', t: "Down in one piece, in that wind. I'd have waited a day. Don't tell people I said so." }, { w: 'rook', t: "Funny thing, that recorder. The last hour's missing. Somebody cut it out with a clean tool." }]
    },
    {
      id: 'slosh', title: 'Wet cargo', giver: 'dace', from: 'halden', after: ['down'], cargo: { name: 'Coolant, loose in the tank', mass: 6000, slosh: 1 }, pay: 21000, steps: [{ t: 'dock', st: 'cinder', leave: 6000 }],
      brief: 'Six tonnes of coolant in a half-full tank. It keeps moving after you stop. Cinder Yard is 670 km up on a steeper orbit.', skill: 'Smooth handling, higher orbit',
      intro: [{ w: 'dace', t: "Half a tank of coolant. Why half? Because I'm paying for half." }, { w: 'dace', t: "Every time you tip her, six tonnes goes for a walk. Then it comes back. If you fight it you'll be fighting it all the way to the yard." }, { w: 'you', c: [{ t: 'So what do I do?', to: 'a' }, { t: "Baffles, Dace. They're called baffles.", to: 'b' }] }, { id: 'a', w: 'dace', t: "Small moves, then wait. Same as with people.", to: 'c' }, { id: 'b', w: 'dace', t: "They're called four thousand credits, is what they're called." }, { id: 'c', w: 'dace', t: "Yard's on a thirty-four degree orbit. Hold your heading on the way up or you'll pay for it in plane change." }],
      outro: [{ w: 'dace', t: "Level's good. You didn't bend my collar either. Come round the back sometime, I'll show you what we do to ships that do." }]
    },
    {
      id: 'spin', title: 'Room service', giver: 'lisk', from: 'saltmere', after: ['glass'], cargo: { name: 'Four guests and luggage', mass: 1800, pax: 1 }, limits: { g: 3.8, soft: .22 }, pay: 26000, steps: [{ t: 'dock', st: 'wheel', leave: 1800 }],
      brief: 'Four paying guests for the Wheel. The dock is on the hub, and the hub turns. Match its spin.', skill: 'Docking with a spinning station',
      intro: [{ w: 'lisk', t: "Good morning! Our guests have paid for weightlessness, a view, and a complete absence of incident." }, { w: 'lisk', t: "The Wheel turns at two point four degrees a second. The dock turns with it. We did ask the engineers. They said something about bearings and left." }, { w: 'you', c: [{ t: 'I match the roll, then slide in.', to: 'a' }, { t: 'And if a guest is sick?', to: 'b' }] }, { id: 'a', w: 'lisk', t: "Precisely. Line up on the axis first, spin second, close last. That's what the good ones do.", to: 'c' }, { id: 'b', w: 'lisk', t: "Then it will happen in your ship, and not in my lobby." }, { id: 'c', w: 'lisk', t: "Under three point eight g, if you please. Mr. Harrow has a new hip." }],
      outro: [{ w: 'lisk', t: "Nobody felt a thing. Mr. Harrow asked when you were going to dock. You already had. That is the highest praise there is." }]
    },
    {
      id: 'rescue', title: "Somebody's out there", giver: 'varn', from: 'halden', after: ['slosh', 'glass'], cargo: { name: 'Rescue kit', mass: 600 }, limits: { hours: 7 }, pay: 38000, steps: [{ t: 'dock', st: 'tern' }, { t: 'land', port: 'halden', take: 400 }], rescue: 1,
      brief: 'The lifeboat Tern is tumbling with two aboard and seven hours of air. Match the tumble, dock, and bring them home.', skill: 'Docking with a tumbling craft, against the clock',
      intro: [{ w: 'varn', t: "Pilot. Lifeboat Tern separated from a tug at oh-four-hundred. Two people. A thruster stuck open before it ran dry, so she's tumbling, and she has no way to stop." }, { w: 'varn', t: "Their air runs out in seven hours. The Authority cutter is nine hours away. You are ninety minutes away." }, { w: 'you', c: [{ t: "I'm already walking to the pad.", to: 'a', rep: { port: 2 } }, { t: 'How do I dock with something that tumbles?', to: 'b' }] }, { id: 'b', w: 'varn', t: "You find the axis she turns about. You fly round with her port until, from where you sit, she's standing still and the stars are moving. Then you close the last ten metres.", to: 'c' }, { id: 'a', w: 'varn', t: "Good." }, { id: 'c', w: 'varn', t: "Two people, pilot. Bring them down easy. One has broken ribs." }],
      mid: { 1: [{ w: 'varn', t: "Both aboard. Vitals steady. That was... I have been doing this for thirty-one years. Bring them home." }] },
      outro: [{ w: 'varn', t: "Two people had dinner tonight because you can fly. I don't have a form for that." }, { w: 'varn', t: "One of them says they saw a ship out there, dark, on a low pass. A survey hull. I'd like you to keep that between us for now." }]
    },
    {
      id: 'heavy', title: 'The heavy end', giver: 'dace', from: 'halden', after: ['slosh'], ship: 'ox', cargo: { name: 'Main keel girder', mass: 21000 }, pay: 34000, steps: [{ t: 'dock', st: 'cinder', leave: 21000 }],
      brief: "Twenty-one tonnes of girder in the yard's own Ox. She turns slowly and stops slower.", skill: 'Heavy ship, thin fuel margin',
      intro: [{ w: 'dace', t: "Twenty-one tonnes. That's a keel. My keel. You'll fly it in my Ox, because your little bird would break its back." }, { w: 'dace', t: "Ox does what you ask about ten seconds after you ask it. So ask early. And there's about two tonnes of fuel in it for mistakes, so don't make three." }, { w: 'you', c: [{ t: 'Early inputs, small ones. Got it.', to: 'a' }, { t: 'What happens if I scratch it?', to: 'b' }] }, { id: 'a', w: 'dace', t: "Now you sound like somebody I'd hire.", to: 'z' }, { id: 'b', w: 'dace', t: "You'll own a scratched Ox." }, { id: 'z', w: 'dace', t: "Begin your braking further out than feels right." }],
      outro: [{ w: 'dace', t: "Set down like a feather. Twenty-one tonnes. If you ever want an Ox of your own, I'll knock the price down. A bit." }]
    },
    {
      id: 'relay', title: 'High ground', giver: 'arbeth', from: 'halden', after: ['glass', 'slosh'], cargo: { name: 'Relay satellite', mass: 1400 }, pay: 27000, steps: [{ t: 'deploy', alt: [1185e3, 1215e3], st: null, leave: 1400 }, { t: 'land', port: 'halden' }],
      brief: 'Release a relay into a circular orbit at 1,200 km, both ends within 15 km. No station to aim for, only numbers.', skill: 'Precise orbit shaping',
      intro: [{ w: 'arbeth', t: "This one listens. We lose the far side of the world for forty minutes in every ninety, and I would like to stop." }, { w: 'arbeth', t: "Twelve hundred kilometres, circular. Fifteen kilometres either way and the timing holds. Outside that, it drifts, and I get to write a report." }, { w: 'you', c: [{ t: 'Raise one side, then raise the other.', to: 'a' }, { t: 'What are you listening for?', to: 'b' }] }, { id: 'a', w: 'arbeth', t: "Exactly. Burn at the bottom to lift the top. Burn at the top to lift the bottom.", to: 'z' }, { id: 'b', w: 'arbeth', t: "A ship that stopped talking two years ago. The Halcyon. Her orbit should have decayed by now. It hasn't.", set: { halcyon: 1 } }, { id: 'z', w: 'arbeth', t: "Release it when both numbers are green, then come home." }],
      outro: [{ w: 'arbeth', t: "Clean signal. And pilot, on its first pass it heard something. A transponder, very faint, on Marrow's old code." }]
    },
    {
      id: 'moon', title: 'The long way out', giver: 'pell', from: 'halden_orb', after: ['rescue', 'relay'], cargo: { name: 'Reactor core', mass: 3000 }, pay: 62000, steps: [{ t: 'dock', st: 'lantern' }, { t: 'land', port: 'pells', leave: 3000 }],
      brief: "Take a reactor core to Sable: three days out, dock at Lantern, then land at Pell's Rest with no air to slow you.", skill: 'Transfer to the moon, airless landing',
      intro: [{ w: 'pell', t: "You the one they talk about? I've got ice here enough for a city and a reactor older than I am. One of those I can fix, if you bring me a core." }, { w: 'pell', t: "Sable's a quarter of a million kilometres out. You throw yourself at where she's going to be. Three days later she's there, or she isn't." }, { w: 'you', c: [{ t: "And if she isn't?", to: 'a' }, { t: 'What about the landing?', to: 'b' }] }, { id: 'a', w: 'pell', t: "Then it's a lovely view, for a while.", to: 'z' }, { id: 'b', w: 'pell', t: "No air. Nothing slows you but the engine. Come in backwards, burn it all off, and mind the hills." }, { id: 'z', w: 'pell', t: "Fill your tanks at the station. Stop at Lantern if you want a breather. I'll put the lights on." }],
      mid: { 1: [{ w: 'pell', t: "Lantern says you're in. Nobody lives there now, so help yourself to the tanks. I'm down in the dark patch by the lava sea. Look for the lights." }] },
      outro: [{ w: 'pell', t: "Well. There's a sight. Come in, wipe your feet. There's someone here who would like to look at your ship." }, { w: 'ilsa', t: "You kept the orange stripe. Good. I never liked the orange stripe." }, { w: 'you', c: [{ t: 'Ilsa Marrow. You were lost.', to: 'a' }, { t: 'You left her in better shape than I will.', to: 'a' }] }, { id: 'a', w: 'ilsa', t: "I was put off my own ship. The Halcyon mapped something the Authority had already sold: the ground under Ridgeway. It's hollow, and people live on it. The proof is still aboard her, and she comes down in days." }, { w: 'ilsa', t: "I'm too old to dock with a tumbling wreck at a hundred and forty kilometres. I don't think you are.", set: { ilsa: 1 } }]
    },
    {
      id: 'halcyon', title: 'The Halcyon', giver: 'ilsa', from: 'halden', after: ['moon'], cargo: { name: 'Cutting gear', mass: 900 }, limits: { hours: 9 }, pay: 90000, steps: [{ t: 'dock', st: 'halcyon' }, { t: 'land', port: 'ridgeway', take: 300 }], wind: 9, finale: 1,
      brief: 'The wreck skims the air at 145 km on every lap and is tumbling. Catch it within nine hours, dock, take the core, and land at Ridgeway.', skill: 'Everything you know',
      intro: [{ w: 'ilsa', t: "She's in a long orbit, six hundred at the top and a hundred and forty-five at the bottom. Every lap the air takes a bit more. Nine hours, then she's a streak of light." }, { w: 'ilsa', t: "Meet her high, where she's slow. Don't chase her down into the air. And she's tumbling, not fast, but she's big." }, { w: 'varn', t: "Pilot, this is Commander Varn. I'm told officially to say this flight isn't authorised. I'm saying it. I'm also leaving the pad lights on." }, { w: 'you', c: [{ t: "Then I'd better not waste them.", to: 'a' }] }, { id: 'a', w: 'ilsa', t: "That's my girl. The ship, I mean. You're all right too." }],
      mid: { 1: [{ w: 'ilsa', t: "You're on. The survey core's behind the second bulkhead, blue handle. Take it and get off her. Then bring it to Ridgeway, and let's have this out in front of everyone who lives there." }] },
      outro: [{ w: 'ilsa', t: "It's all here. Every sounding, every date. Forty thousand people are standing on an eggshell, and someone signed a paper about it." }, { w: 'ilsa', t: "It's your ship that carried it. So it's your call. Who gets it?" }, { w: 'you', c: [{ t: 'Varn. Let the Authority clean its own house.', to: 'a', set: { end: 'port' }, rep: { port: 5 } }, { t: 'Everyone. Put it on the open band, tonight.', to: 'b', set: { end: 'open' }, rep: { free: 5, port: -2 } }, { t: "Dace. The yard can move people. Papers can't.", to: 'c', set: { end: 'yard' }, rep: { yard: 5 } }] }, { id: 'a', w: 'varn', t: "I have read it. There will be arrests by morning, and one of them outranks me. The evacuation order went out ten minutes ago. Thank you, pilot.", to: 'z' }, { id: 'b', w: 'rook', t: "Every screen in Ridgeway's got it. People are packing. Nobody's rioting yet, which for Ridgeway is a miracle. I'm hauling families at cost. Don't spread it around.", to: 'z' }, { id: 'c', w: 'dace', t: "Six Oxen, nine crews, four days. We'll shift the whole town and argue about the bill after. You, me, and that keel girder, eh?" }, { id: 'z', w: 'ilsa', t: "The Halcyon came down an hour ago. I watched her from the hill. She went the whole way across the sky. Go on. There's always another window." }]
    }
  ];
  const BY = {}; for (const c of C) BY[c.id] = c;

  // mission-only craft
  const EXTRA = {
    tern: () => DV.windowStation({ id: 'tern', name: 'Lifeboat Tern', port: 'halden', perDay: 16, inc: 26.4, lead: 6, tw: 4.4 * 3600, model: 'capsule', tumble: { axis: DV.V.norm([.25, .1, 1]), rate: 1.3 * DV.DEG, q0: DV.Q.norm([.2, .3, .1, .9]) }, blurb: 'Two aboard, no thrusters, turning.' }),
    halcyon: () => DV.windowStation({ id: 'halcyon', name: 'The Halcyon', port: 'halden', perDay: 16, inc: 28, lead: 8, tw: 9.3 * 3600, ecc: .038, argp: 2.4, model: 'wreck', tumble: { axis: DV.V.norm([.5, -.2, 1]), rate: .8 * DV.DEG, q0: DV.Q.norm([.1, -.3, .5, .8]) }, blurb: 'Survey ship. Dark for two years.' })
  };

  // ---------- open contracts ----------
  const GOODS = [['Water', 0], ['Air scrubbers', 0], ['Machine parts', 0], ['Frozen meals', 0], ['Medical stores', 4.2], ['Lab optics', 3.6], ['Wine for the Wheel', 3.9], ['Liquid oxygen, part-filled', 0, 1], ['Lubricant, part-filled', 0, 1], ['Survey team', 4, 0, 1], ['Relief crew', 4.4, 0, 1], ['Furniture', 0]];
  const DOWN = [['Ore samples', 0], ['Returning crew', 4.4, 0, 1], ['Crystal boules', 3.4], ['Failed pumps', 0], ['Tissue cultures', 4], ['Outbound mail', 0]];
  function open(loc, n, seed, cap) {
    const r = DV.rng(seed), out = [], port = DV.PORTS[loc], here = port || DV.STATIONS[loc]; if (!here) return out; const moonSide = here.body.id === 'sable';
    for (let i = 0; i < n; i++) {
      let to, up; const ST = ['halden_orb', 'cinder', 'wheel'], PT = ['halden', 'ridgeway', 'saltmere']; if (moonSide) { to = r() < .5 ? (loc === 'pells' ? 'lantern' : 'pells') : 'halden_orb'; } else if (port) { to = loc === 'halden' ? (r() < .6 ? 'halden_orb' : 'cinder') : loc === 'saltmere' ? 'wheel' : r() < .5 ? 'halden_orb' : PT[Math.floor(r() * 3)]; if (to === loc) to = 'halden_orb'; } else to = PT[Math.floor(r() * 3)]; up = !!DV.STATIONS[to]; void ST;
      const g = (up ? GOODS : DOWN)[Math.floor(r() * (up ? GOODS.length : DOWN.length))], m = Math.round((.25 + .75 * r()) * cap / 100) * 100; const wind = !up && r() < .4 ? 6 + Math.round(r() * 10) : 0; const far = to === 'cinder' ? 1.25 : to === 'wheel' ? 1.45 : moonSide || to === 'lantern' ? 3 : up ? 1 : 1.05; const pay = Math.round((5200 + m * .95) * far * (1 + (g[1] ? .22 : 0) + (g[2] ? .25 : 0) + (wind ? wind * .012 : 0)) / 100) * 100;
      out.push({ id: 'open-' + seed + '-' + i, open: 1, title: g[0] + ' to ' + (DV.STATIONS[to] || DV.PORTS[to]).name, giver: up ? 'tamsin' : 'oki', from: loc, cargo: { name: g[0], mass: m, slosh: g[2], pax: g[3] }, limits: g[1] ? { g: g[1] } : null, wind, pay, steps: [up ? { t: 'dock', st: to, leave: m } : { t: 'land', port: to, leave: m }], brief: (g[1] ? 'Keep it under ' + g[1] + ' g. ' : '') + (g[2] ? 'The tank is part-filled, so it will slosh. ' : '') + (wind ? 'Wind across the pad at ' + wind + ' m/s. ' : '') + (g[3] ? 'People aboard, so fly politely.' : (g[1] || g[2] || wind) ? '' : 'Simple freight.'), skill: up ? 'Launch and docking' : 'Reentry and landing' });
    } return out;
  }

  // ---------- simulator lessons ----------
  const LESSONS = [
    { id: 'launch', title: 'Launch to orbit', text: 'From the pad at Port Halden to a stable orbit. Three engines, one continuous turn, about eleven minutes.', goal: 'Get periapsis above 128 km' },
    { id: 'docking', title: 'Docking', text: 'Two hundred metres from Halden Orbital with the engines off. Thrusters only, slower than walking pace.', goal: 'Dock' },
    { id: 'rendezvous', title: 'Rendezvous', text: 'In low orbit, with Halden Orbital somewhere ahead and above. Plan the transfer, ride it out, and match speed.', goal: 'Stop within 500 m of the station' },
    { id: 'entry', title: 'Reentry', text: 'Falling towards the air at 7.3 km/s. Hold the belly to the heat, steer to the pad, flip, and land.', goal: 'Land at Port Halden' },
    { id: 'landing', title: 'Landing burn', text: 'Three kilometres above the pad and falling. Flip upright, light the engines, and meet the ground at walking pace.', goal: 'Touch down below 5.5 m/s' },
    { id: 'spin', title: 'The spinning dock', text: "The Wheel's hub turns at 2.4 degrees a second. Match it before you touch it.", goal: 'Dock' },
    { id: 'moonland', title: 'Airless landing', text: "Low over Sable at 1.5 km/s, fifteen minutes from Pell's Rest. No air. Only the engine.", goal: "Land at Pell's Rest" }
  ];

  const DEATH = {
    crash: 'The ship hit the ground.', impact: 'She came down too fast. Below 5.5 m/s is safe, 13 m/s is not.', water: 'She went into the sea. The ship cannot float.', tipped: 'She came down leaning and fell. Keep within 11 degrees of upright.', 'gear-up': 'The landing legs were still folded.', heat: 'The skin burned through. Keep the belly to the airflow and shed speed higher up, where the air is thin.', aero: 'She turned side-on to the airflow and broke up. Below 40 km, keep the nose on the direction of travel until you slow down.', q: 'The air pressure was too high. Throttle back between 5 and 15 km.', g: 'The g-load tore the airframe apart.', collision: 'She hit the station structure. Go round it, and stay under 1 m/s when close.', hard: 'The landing was hard enough to break the hull.', gear: 'The legs were torn off by the airflow and took the tanks with them.', air: 'The air ran out before you reached them.', cargo: 'The cargo did not survive the flight.'
  };

  DV.PEOPLE = PEOPLE; DV.CONTRACTS = C; DV.CONTRACT = BY; DV.EXTRA = EXTRA; DV.openContracts = open; DV.LESSONS = LESSONS; DV.DEATH = DEATH;
})(typeof globalThis !== 'undefined' ? globalThis : window);
