# The 3D library

Every movement of [TalktoFit](https://github.com/cihataykas/talktofit-3d-exercises) (MIT, commit bb23e63) is in the app,
plus our own for the exercises it didn't have, so every exercise has a 3D view and a picture of the same figure.

1. Clone that repository somewhere outside this one.
2. `bash scripts/exercise-3d/build-moves.sh <clone>` (needs numpy and numba): builds the movements in `daybeat_moves.py`
   inside the clone. Give clip ids after the path to rebuild only those.
3. `node scripts/exercise-3d/import.mjs <clone>`: copies the clips and equipment into `public/exercise3d` and writes
   `src/modules/fitness/library-3d.ts` (exercises, with muscles, equipment and form tips) and `three-d-more.ts`.
4. `node scripts/exercise-3d/render.mjs` (needs Playwright): pictures for anything that has none yet. `render.mjs all`
   redoes every picture; `render.mjs id,id` only those.

Muscles, equipment and movement family are worked out from the catalogue by rules in `import.mjs`; fix a wrong one there,
not in the generated files. A new exercise of our own needs an entry in `daybeat_moves.py` under the same name, or a line
in `LINK` in `import.mjs` if an existing clip already shows it.
