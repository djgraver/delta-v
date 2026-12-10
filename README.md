# Delta-V

A retro pixel space flight RPG that runs in the browser. Climb out of a planet's atmosphere on three kinds of engines, fly real (two-body) orbits to rendezvous with stations and jump gates, trade cargo, carry passengers, hunt raiders, and follow a branching story about failing jump gates and a missing mentor.

**Play:** open `index.html` in a desktop browser (or the GitHub Pages site for this repo). Best with a keyboard; phones get basic touch controls. No build step, no dependencies.

## What's in it

- **Full 3D flight around spherical planets.** Fly north, south, east, west, up and down; circle the whole globe if you like. Four planets (1,000 km class), each with its own gravity, air density, terrain, oceans or lava, polar caps, cities and spaceports.
- **Flight guidance.** Warning-light panel (which engine, THRUST, CUT, BRAKE, TURN, NOSE, WARP OK, DOCK) and a one-line cue that walk you through launch, orbit, transfer, docking, plane changes and landing. Press G to let the autopilot steer to the guide.
- **Instrument dash.** Attitude ball, compass tape with target and guide bugs, altitude, vertical speed and speed dials (range and relative speed in deep space), thrust and fuel bars.
- **Staged propulsion.** Atmospheric jets near the ground, pulse thrusters in the thin upper air, and a space drive that only works in vacuum. AUTO picks the best one, or force them with 1/2/3.
- **Orbital mechanics.** 3D Kepler orbits, inclined station and gate orbits with plane-change burns, Ap/Pe, an orbit map, closest-approach markers, and a Hohmann transfer helper for catching stations and gates. Time warp on rails up to 10,000x.
- **Reentry heating** and drag, upgradeable heat shields, landings on spaceport pads.
- **Jump gates** between the four planets, and a **warp drive** to deep-space sites beyond the gate network.
- **Story:** 15 stages, three endings (Concord, Clans or Combine), choices that move reputation with three factions, plus side quests.
- **Talk to people:** text dialogue with pixel portraits top-left (you) and top-right (them).
- **Trading** in 10 commodities (two of them contraband, with customs scans), a job board with cargo, passenger and bounty missions.
- **Space combat** against fighters, gunships, missile boats, drones and a capital ship, with allies in the finale. Mining in the asteroid belt.
- **Six ships** to buy and 11 upgrade lines plus three weapon types.
- Save slots, autosave on docking, export/import codes, settings, contextual flight tips, synthesized sound and chiptune music.

## Controls

| Key | Action |
| --- | --- |
| W / S | Thrust / reverse |
| A / D or Left / Right | Turn left / right |
| Up / Down or I / K | Nose up / down |
| Q / E | Strafe |
| Shift | Fine control |
| 1 2 3 / 0 | Force jets / pulse / space drive / automatic |
| Z X B V C N | Hold prograde / retrograde / radial / target / kill relative velocity / SAS off |
| U / O | Hold orbit normal / antinormal |
| G | Follow the flight guide |
| Space / F | Guns / missile |
| T / R / Y | Cycle targets / nearest hostile / story target |
| L | Land, dock, activate gate |
| M / P / J | Orbit map / galaxy map / warp drive |
| . , | Time warp up / down |
| Tab / H / Esc | Log / controls / pause |

## Versions

- **v1**: first complete version.
- **v2**: pixel-art clouds, basic touch controls and a compact HUD on phones, Escape/Tab close overlays inside stations.
- **v3**: isometric flight and space view (camera raised about 20 degrees, lower than classic isometric): terrain diorama with 3D city blocks and clouds, layered ships and stations, and a pixel-shaded planet globe from orbit.
- **v4**: true 3D flight (pitch and heading) around round, fully flyable planets with inclined orbits; guidance lights and cue for every flight phase plus a guide autopilot (G); instrument dash with attitude ball, compass and dials; new pixel fonts (Silkscreen, Pixelify Sans).
