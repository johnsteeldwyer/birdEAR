# birdEAR

A web app that plays a bird call and asks which bird made it.

## What each file does

- `web/index.html`: the screens, the bird drawing, the colors and the sound player.
- `web/quiz.js`: the rules. How each level picks its choices, how typed answers
  are marked, and how many birds are in a round (`ROUND`).
- `web/birds.json`: the birds, their descriptions, and which ones sound alike.
- `web/recordings.json`: who made each recording and its license.
- `web/sounds/`: the recordings, as MP3 files.
- `tools/test.mjs`: checks the rules and that every recording is in place.
- `tools/fetch_sounds.py`: finds and checks recordings for new birds.

## Run it on Windows

Double-clicking `index.html` won't work, because browsers block a page opened
that way from loading its other files. Use a small local server instead:

1. Install Python from https://www.python.org/downloads/ if you don't have it.
2. Open the `web` folder in File Explorer, type `cmd` in the address bar and
   press Enter.
3. Run `py -m http.server 8000`
4. Open http://localhost:8000 in your browser.

Press Ctrl+C in the command window to stop it. On this copy, scores are saved
only in the browser you play in.

## Easy things to change

- Add or remove a bird: edit `web/birds.json`. A new bird also needs an MP3 in
  `web/sounds` and an entry in `web/recordings.json`. A group needs at least
  four birds with recordings to appear on Hard.
- Change a bird's place in the "Common" sort: edit its `sightings`. These are
  research-grade iNaturalist reports in North America and Hawaii, as of
  December 2026.
- Add a region: add its name to `REGIONS` in `web/quiz.js` and to the `regions` of
  its birds.
- Change which states a bird is found in: edit its `regions`. The number is how
  many sightings that state has. A state is listed when the bird has at least 2%
  as many sightings as the most reported bird there.
- Move a bird to another sound-alike group: change its `group`.
- Mark a bird as well-known: set `isFamiliar` to `true`. The "Well-known" button
  ticks these birds, and Easy uses them as the wrong choices.
- Change when a bird counts as tricky or known: edit `pile` in `web/quiz.js`.

After a change, run `node tools/test.mjs` (needs https://nodejs.org).

## Recordings

The recordings come from iNaturalist under CC0 or CC BY licenses. Keep
`recordings.json` and the credits screen if you share the app, because CC BY
requires the credit.
