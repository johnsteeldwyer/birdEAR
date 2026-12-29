# Bird call quiz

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
- Move a bird to another sound-alike group: change its `group`.
- Put a bird on Easy: set `isFamiliar` to `true`.

After a change, run `node tools/test.mjs` (needs https://nodejs.org).

## Recordings

The recordings come from iNaturalist under CC0 or CC BY licenses. Keep
`recordings.json` and the credits screen if you share the app, because CC BY
requires the credit.
