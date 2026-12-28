# Tern Point Golf

A three-hole 3D golf game for phones, played one-handed in portrait. Open `index.html` from any static web server.

- `physics.js` ball flight, bounce, roll and capture; `course.js` hole layouts; `world.js` rendering; `golfer.js` the golfer and clubs; `game.js` rules, input, cameras and interface; `audio.js` synthesised sound
- `tools/build_golfer.py` builds `golfer/` from the MakeHuman data in the `ara3d-data` package
- `tools/build_swing.py` solves the swing (hands locked to the club, feet planted, human joint limits) and writes `golfer/swing.json`

Credits: golfer body from [MakeHuman](http://www.makehumancommunity.org/) assets (CC0). Rendering uses [three.js](https://threejs.org/) (MIT). The course, textures and sounds are generated in code.
