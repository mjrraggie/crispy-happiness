# Thirteen Mile

A fly fishing game for phones: a day's float down the Bighorn River in Montana.

This folder holds the code only. The pictures and character models it loads from
`assets/` are made from personal photos, so they stay out of this public repo and
live with the published game.

- `js/river.js` river shape, depth, weed and current
- `js/world.js` water, sky, cliffs, banks and light
- `js/light.js` soft shadows, ambient occlusion, light shafts, mist, bloom, color grade
- `tools/bake.c` path traces the bounce light inside the boat (stored in `assets/env/probes.json`)
- `js/boat.js`, `people.js`, `crew.js` drift boat, people and poses
- `js/fish.js`, `line.js` trout, rod and fly line
- `js/audio.js` all sound, made in the browser
- `js/game.js` casting, drifting, fighting, menus and camera
