# Harbour Town Showdown

A three-hole 3D golf game for phones, played one-handed in portrait. Open `index.html` from any static web server.

- `physics.js` ball flight, bounce, roll and capture; `course.js` hole layouts; `world.js` rendering; `nature.js` trees, bushes and sun shadows; `golfer.js` the golfer and clubs; `game.js` rules, input, cameras and interface; `audio.js` synthesised sound
- `tools/build_golfer.py` builds `golfer/` from Microsoft's Rocketbox avatars (clothes and arms of one, head of another, legs of a third; the pockets and button front are pressed flat to make polos), with a new cap, glove, watch and sunglasses; the four golfers' colours, fabrics, hair and beards are the `CAST` table in `golfer.js`
- `course.js` and `town.js` draw holes 16, 17 and 18 of Harbour Town Golf Links from `course/harbour.json`, which `tools/build_course.py` makes from OpenStreetMap outlines, 2019 lidar heights and aerial photographs
- `tools/build_moves.py` packs the captured movements (waiting, celebrating) into `golfer/moves.json`; `tools/build_face.py` packs blinks, smiles and glances into `golfer/face.json`; `tools/moves.py` reads the library's files for both
- `tools/build_people.py` and `build_people.mjs` picture twelve spectators in eight poses for the gallery
- `tools/build_trees.mjs` grows the trees with EZ-Tree and packs them into `trees/`
- `tools/build_swing.py` solves the swing (hands locked to the club, feet planted, human joint limits) and writes `golfer/swing.json`

Credits: golfer from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, notice in `golfer/LICENSE-rocketbox.txt`). Trees, bark and leaf textures from [EZ-Tree](https://github.com/dgreenheck/ez-tree) (MIT, notice in `trees/LICENSE-ez-tree.txt`). Spectators and movements are from the Rocketbox library too. Course map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), through [Overture Maps](https://overturemaps.org/). Ground heights and imagery from the [USGS](https://www.usgs.gov/3d-elevation-program) (public domain). Rendering uses [three.js](https://threejs.org/) (MIT). Grass, sky and sounds are generated in code.

Made for personal play. Not affiliated with Harbour Town Golf Links or The Sea Pines Resort.
