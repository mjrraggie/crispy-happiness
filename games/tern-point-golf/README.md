# Harbour Town Showdown

A three-hole 3D golf game for phones, played one-handed in portrait. Open `index.html` from any static web server.

- `physics.js` ball flight, bounce, roll and capture; `course.js` hole layouts; `world.js` rendering; `nature.js` trees, bushes and sun shadows; `golfer.js` the golfer and clubs; `game.js` rules, input, cameras and interface; `audio.js` synthesised sound
- `tools/build_golfer.py` builds `golfer/` from Microsoft's Rocketbox avatars (clothes and arms of one, head of another, legs of a third), with a new cap, glove, watch and sunglasses; the four golfers' colours, fabrics, hair and beards are the `CAST` table in `golfer.js`
- `tools/build_trees.mjs` grows the trees with EZ-Tree and packs them into `trees/`
- `tools/build_swing.py` solves the swing (hands locked to the club, feet planted, human joint limits) and writes `golfer/swing.json`

Credits: golfer from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, notice in `golfer/LICENSE-rocketbox.txt`). Trees, bark and leaf textures from [EZ-Tree](https://github.com/dgreenheck/ez-tree) (MIT, notice in `trees/LICENSE-ez-tree.txt`). Spectators from [MakeHuman](http://www.makehumancommunity.org/) assets (CC0). Rendering uses [three.js](https://threejs.org/) (MIT). The course, grass, sky and sounds are generated in code.
