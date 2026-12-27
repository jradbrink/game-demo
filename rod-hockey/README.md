# Rod hockey

A table hockey game in three.js, made for an iPhone held upright. No build step.

- `hands.js`: what a thumb's slides, flicks, aims and taps mean
- `sim.js`: rules, physics and the computer player (no drawing)
- `view.js`: board, rods, players, light and camera
- `teams.js`: team colours, and how each team plays
- `pucks.js`: which teams you have beaten, and at what strength
- `net.js`: online play. One phone runs the match, the other shows it and sends back its strokes
- `main.js`: menus, cup, replays, touch, keyboard and sound

Run it with `npm start`, then open http://localhost:8080. It needs a connection, since three.js 0.170.0 loads from jsDelivr.
`npm test` plays computer against computer and prints the scores.
`node test/onethumb.mjs` plays whole matches with a made-up thumb through the real touch code and prints what would annoy a person. Add a number of matches, a folder with another version, a level and `beginner` or `practised` to compare.
`node test/shots.mjs` measures how often each kind of shot goes in, and how often a rough flick does what was meant.

## How it plays

Players catch the puck by themselves and carry it on the stick. Slide a thumb to move and flick towards a team-mate to pass or the goal to shoot. The flick goes off without lifting, so the thumb can stay down. Or drag sideways slowly to aim, then let go. A pass is only picked off by a man who stands in its way. An opponent whose stick stays on the puck wins it after a short fight: slide away or pass before he does. Your own man follows the puck by himself, and a tap makes him lunge for it: taps add up, but a miss leaves him off balance for a moment. Hard shots bounce off players. With the puck, a tap shoots; a tap as a pass arrives is a harder first-time shot (`TAP` in sim.js).

Online play uses the `room` and `user` capabilities of a Claude artifact, so it only works when the game is opened there by people who are signed in and have been given access. `node test/net.mjs` plays two phones over a slow line that loses messages.

## Playing a friend by link (open web)

Serve the folder as static files over https (GitHub Pages is enough). "Play a friend" makes a link with a secret code; whoever opens it first gets the other side of the table. No accounts.

`web.js` lets the phones look each other up at public MQTT relays (`RELAYS`), then connects them directly with WebRTC. If a network blocks that, the relay carries the match. Everything sent through a relay is encrypted with the code. Inside Claude the game uses Claude's own room instead.

## The figures

`figures.js` is made by `sculpt/sculpt.py` (numpy, scipy, scikit-image, fast-simplification): `cd sculpt && python3 sculpt.py .035`.

- **Skater:** adapted from [STIGA HOCKEY PLAYER by MAVRIS](https://www.thingiverse.com/thing:6898521), licensed Creative Commons Attribution-ShareAlike. Smoothed, simplified, turned, coloured by region and given a flat steel blade. The adapted skater in `figures.js` is shared under the same licence. The licence covers MAVRIS's model; it says nothing about Stiga's own rights in the figure or the name.
- **Goalie:** our own.

Colours come from `teams.js`. Earlier figures (v0.9.0 painted, v0.10.0 our own classic skater) are in the git history.
