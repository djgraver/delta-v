# Delta-V

A space flight sim about the hard part. The planet is 12,000 km across, orbit is 7.5 km/s away, and somebody up there has ordered oranges. You fly every delivery yourself: off the pad, through the air, into the right orbit at the right moment, and onto a docking port at walking pace. Then you have to get home.

**Play:** open the GitHub Pages site for this repo, or download the folder and open `index.html`. It needs a desktop or phone browser with WebGL 2. There is no build step and nothing to install.

## The flying

- **Real scale, real orbits.** Veyra has a radius of 6,000 km and a 24 hour day. Orbits are two-body ellipses in metres and seconds. The moon, Sable, is 262,000 km out and takes about three days to reach.
- **Three engines.** Air engines near the ground, pulse engines in the thin upper air, space engine above it. Each fades outside its own band, so getting to orbit is one long turn with two hand-overs.
- **Launch windows.** Each station passes over its port once a day. Leave late and you pay for it in fuel.
- **Rendezvous.** Plan burns on the orbit map: circularise, match planes, transfer, correct, match speed. The planner works them out or lets you build your own.
- **Docking.** Thrusters only, six directions, closing at centimetres a second. One station spins, and one lifeboat tumbles.
- **Coming home.** Belly to the heat at 7 km/s, bank to steer, fall flat, flip upright at the last moment and land on the tail.
- **Three levels of help.** Cadet marks every manoeuvre and offers a steering hold. Pilot keeps the markers, you steer, and pays 25% more. Commander is instruments only and pays 60% more.

## The work

- **Eleven story contracts**, each built around one flying problem: fragile glass, a sloshing tank, a spinning hub, a tumbling lifeboat, 21 tonnes of girder, an exact orbit for a satellite, a landing on an airless moon, a wreck that dips into the atmosphere on every lap.
- **Open freight** at every port and station, paid by mass, distance and how fussy the cargo is.
- **Seven simulator lessons**, one for each phase of flight. An instructor will fly any of them while you watch.
- **Three ships** (Wren, Ox and Kestrel) and five upgrade lines, bought with what you earn.
- **Checkpoints** in every flight, three career slots, autosave.

## Controls

| Key | Action |
| --- | --- |
| W / S, A / D, Q / E | Pitch, yaw, roll |
| Shift / Ctrl | Throttle up / down |
| Z / X | Full power / engines off |
| 1 2 3 | Air, pulse, space engine |
| I K J L, H B | Thrusters up, down, left, right, forward, back |
| Alt | Fine control (hold) |
| F | Steering hold (Cadet) |
| T | Stabiliser |
| G | Landing legs |
| N / M | Burn planner / orbit map |
| V, drag, wheel | Camera, look round, zoom |
| , / . | Slower / faster time |
| Space | Do what the prompt says |
| O | Instructor (simulator) |
| Esc | Pause |

A gamepad works, and phones get on-screen sticks. If the picture is slow, turn it down in Settings. Resolution also follows your frame rate.

## How it is put together

Plain scripts, loaded by `index.html` in order.

- `js/sim/`: flight model, terrain, orbits, burn planning and the autopilot. Runs without a browser.
- `js/gfx/`: planet, atmosphere, clouds, ships, stations and effects, on three.js.
- `js/game/`: contracts, conversations, instruments, screens, sound.
- `tools/flight-test.js`: headless test flights, for example `node tools/flight-test.js dock wren 2000`.

three.js is MIT licensed (`vendor/three-LICENSE.txt`). The B612 and Saira fonts are under the SIL Open Font License (`fonts/OFL-*.txt`).

## Versions

- **v1**: first complete version.
- **v2**: pixel-art clouds, touch controls and a compact display on phones.
- **v3**: isometric flight and space view.
- **v4**: full 3D flight around round planets, guidance lights, instrument dash.
- **v5**: complete makeover. New realistic renderer, an Earth-sized planet and a moon, real orbital mechanics, hand-flown docking and reentry, and a new set of contracts about flying. Careers from v4 do not carry over.
- **v6**: steady cameras. No more engine shake or reentry ripple, slower camera moves between phases, and no camera flips during time warp.
