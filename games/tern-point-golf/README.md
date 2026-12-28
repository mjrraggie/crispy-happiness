# Tern Point Golf

A three-hole 3D golf game for phones, played one-handed in portrait. Open `index.html` from any static web server.

- `physics.js` ball flight, bounce, roll and capture; `course.js` hole layouts; `world.js` rendering; `golfer.js` the golfer and clubs; `game.js` rules, input, cameras and interface; `audio.js` synthesised sound
- `tools/build_golfer.py` builds `golfer/` from Microsoft's Rocketbox avatars (body and clothes of one, head of another), redressed as a golfer with a new cap and glove
- `tools/build_swing.py` solves the swing (hands locked to the club, feet planted, human joint limits) and writes `golfer/swing.json`

Credits: golfer from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, notice in `golfer/LICENSE-rocketbox.txt`). Spectators from [MakeHuman](http://www.makehumancommunity.org/) assets (CC0). Rendering uses [three.js](https://threejs.org/) (MIT). The course, textures and sounds are generated in code.
