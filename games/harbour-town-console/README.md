# Harbour Town Showdown Console

The console game: 18 holes of 3D golf laid out for a TV or computer screen and played with a PS5 controller (or any standard
controller, or a keyboard). One player, or two to four on the same screen or online.

It is a separate game from the phone game in `../tern-point-golf`: its own code, web address, installable app and saved scores.
Only the pictures, course data, fonts, icons and three.js are shared, and the build copies them in.

It is a web game. It does not run on the PS5 itself: run it on a computer or phone that is connected to the TV, and pair the
controller with that device over Bluetooth.

| PS5 controller | In play | Keyboard |
| --- | --- | --- |
| Left stick | Aim | Left, Right |
| Right stick | Pull back for power, flick up on the beat | |
| Cross | Button swing: start, set the power, hit on the beat | Space |
| L1, R1 | Club | Up, Down |
| Triangle | Landing view | V |
| Square | Shape the shot | S |
| L2 | Zoom | |
| R2 | Extra power while pulled back; speed up the ball in flight | |
| Circle | Cancel the swing, go back | Esc |
| Options | Menu | Esc |
| | Full screen | F |

Settings has a TV timing test for screens that show the picture late.

**Same screen.** Two to four different golfers. Pass one controller around, or connect one each: controller 1 is player 1.

**Online.** The host gets a four-letter code. Each player uses their own device. On the web address, browsers connect to each other
directly through PeerJS (its public server makes the introduction). On the page Claude hosts, play uses that page's live room, which
admits only people who are signed in and invited. Codes do not work between the two.

Files: `pad.js` controller, keyboard and button hints; `net.js` the online connection; `game.js` everything else in play, including
turns. Build both games with `python3 ../tern-point-golf/tools/build_site.py`, which writes this one to `docs/console/`.
PeerJS is under the MIT licence (`site/LICENSE-peerjs.txt`).
