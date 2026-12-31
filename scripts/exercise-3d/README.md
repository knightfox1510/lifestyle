# The 3D library

Every movement of [TalktoFit](https://github.com/cihataykas/talktofit-3d-exercises) (MIT, commit bb23e63) is in the app.

1. Clone that repository somewhere outside this one.
2. `node scripts/exercise-3d/import.mjs <clone>`: copies the clips and equipment into `public/exercise3d` and writes
   `src/modules/fitness/library-3d.ts` (exercises, with muscles, equipment and form tips) and `three-d-more.ts`.
3. `node scripts/exercise-3d/render.mjs` (needs Playwright): pictures for anything that has none yet.

Muscles, equipment and movement family are worked out from the catalogue by rules in `import.mjs`; fix a wrong one there,
not in the generated files.
