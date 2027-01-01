# Harbour Town Showdown

An 18-hole 3D golf game for phones, played one-handed in portrait: the full 18, the front 9 or the back 9, from any of five sets of tees. Open `index.html` from any static web server.

- `physics.js` ball flight, bounce, roll and capture; `course.js` hole layouts; `world.js` rendering; `post.js` ambient occlusion, light shafts, mist, bloom and film grade (add `?plain` to the address to switch these off); `nature.js` trees, bushes and sun shadows; `golfer.js` the golfer and clubs; `game.js` rules, input, cameras and interface; `audio.js` synthesised sound
- `tools/build_golfer.py` builds `golfer/` from Microsoft's Rocketbox avatars (clothes and arms of one, head of another, legs of a third; the pockets and button front are pressed flat to make polos), with a new cap, glove, watch and sunglasses; the golfers' colours, fabrics, hair, beards, arm length, caddie bib, sun hat and standing chair are set in the `CAST` table in `golfer.js`
- `course.js` and `town.js` draw the 18 holes of Harbour Town Golf Links from `course/h01.json` to `h18.json` and `course/island.json`. `tools/build_course.py` made holes 16 to 18 (`tools/harbour.json`) and `tools/build_holes.py` the rest, from OpenStreetMap outlines, 2019 lidar heights and aerial photographs. Each file includes how much sky every square metre can see, ray traced through the scanned trees
- `tools/place_tees.py` stands the Heritage, Blue, White, Gold and Green tees on the mapped tee boxes at the scorecard's distances and prints the `TEES` table in `course.js`. Changes made to the course in 2025 are not in the survey, so the new back tee on hole 2 is missing
- `tools/build_title.js` draws the title into `index.html`
- `tools/build_moves.py` packs the captured movements (waiting, celebrating) into `golfer/moves.json`; `tools/build_face.py` packs blinks, smiles and glances into `golfer/face.json`; `tools/moves.py` reads the library's files for both
- `tools/build_people.py` and `build_people.mjs` picture twelve spectators in eight poses for the gallery
- `tools/build_trees.mjs` grows the trees with EZ-Tree and packs them into `trees/`
- `tools/build_swing.py` solves the swing (hands locked to the club, feet planted, human joint limits) and writes `golfer/swing.json`

Credits: golfer from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, notice in `golfer/LICENSE-rocketbox.txt`). Trees, bark and leaf textures from [EZ-Tree](https://github.com/dgreenheck/ez-tree) (MIT, notice in `trees/LICENSE-ez-tree.txt`). Spectators and movements are from the Rocketbox library too. Course map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), through [Overture Maps](https://overturemaps.org/). Ground heights and imagery from the [USGS](https://www.usgs.gov/3d-elevation-program) (public domain). Rendering uses [three.js](https://threejs.org/) (MIT). The sunrise and sunset skies and the woodland floor are from [Poly Haven](https://polyhaven.com/) (CC0). Grass, the daytime sky and sounds are generated in code.

Made for personal play. Not affiliated with Harbour Town Golf Links or The Sea Pines Resort.

## Installable web app

`site/` holds what turns the game into a home screen app: icon, manifest, offline copy (`sw.js`), and bundled three.js and fonts.
`python3 tools/build_site.py` puts the game and `site/` together in `docs/` at the top of the repository, the folder GitHub Pages
serves. Run it after every change to the game and commit `docs/`. `node tools/build_icon.js` redraws the icon.
An installed copy fetches a new version in the background and switches to it the next time it is opened.

## The console game

The TV and controller version, with multiplayer, is a separate game in `../harbour-town-console`. Changing one does not change the other.
