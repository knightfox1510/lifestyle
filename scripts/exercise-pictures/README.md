# Exercise pictures

How `public/exercises/*.webp` are made: the human-muscle-rig anatomy model (`public/models`, CC BY 4.0) is posed for
each exercise in a headless browser (three.js), the target muscle painted red and the helpers orange, simple equipment
added, and rendered with a transparent background.

- `poses.cjs`: each pose of the exercise library (`src/modules/fitness/library.ts`): the start and finish, as directions
  each limb points (or one of the model's own animations), furniture and the camera angle.
- `page.html`: the renderer (posing by aiming bones, the palette, equipment).
- `render.cjs`, `batch.cjs`: drive it with Playwright. `node batch.cjs all frames [pose,pose]` renders every exercise
  (or just those poses) to PNG; trim each to the figure, fit it to 480×360 and save as WebP (quality ~72); then update
  `src/components/fitness/exercise-images.ts`.

Needs `library.json`: `npx tsx -e "import('./src/modules/fitness/library.ts').then(m=>require('fs').writeFileSync('library.json', JSON.stringify(m.LIBRARY)))"`.

**No longer used.** Every picture now comes from the 3D demonstrations (`scripts/exercise-3d`), so running
`batch.cjs` would bring the old figure back for the exercises it covers.
