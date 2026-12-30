/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node (CommonJS) script, run by hand */
const withRenderer = require('./render.cjs');
const { P } = require('./poses.cjs');
const fs = require('fs');
const lib = JSON.parse(fs.readFileSync('library.json', 'utf8'));
const mode = process.argv[2] || 'sample';
const outDir = process.argv[3] || 'frames';
fs.mkdirSync(outDir, { recursive: true });
const gearFor = (e, spec) => {
  const g = [...(spec.furn || [])];
  if (["barbell", "smith", "trap_bar"].includes(e.equipment)) g.push(spec.bar || "barbell");
  if (e.equipment === "ez_bar") g.push("ezbar");
  if (e.equipment === "dumbbell") g.push(spec.one ? "dumbbell1" : "dumbbells");
  if (e.equipment === "kettlebell") g.push("kettlebell");
  if (e.equipment === "cable" && !g.some((x) => x.startsWith("cable"))) g.push(/front raise|upright|shrug|curl|pull-through/i.test(e.name) ? "cable_low" : "cable");
  if (e.equipment === "rope") g.push("ropes");
  if (e.equipment === "ball") g.push(/bosu (push|plank)/i.test(e.name) ? "bosu_hands" : /bosu/i.test(e.name) ? "bosu" : "ball");
  if (e.equipment === "belt" && !g.includes("plate_hang")) g.push("plate_hang");
  if (e.equipment === "mat" && !g.includes("mat")) g.push("mat");
  return g;
};
withRenderer(async ({ shot }) => {
  const seen = new Set();
  const only = process.argv[4] ? process.argv[4].split(',') : null;
  // Only the exercises named in this file (one id per line), for adding a few.
  const ids = process.env.IDS ? new Set(fs.readFileSync(process.env.IDS, 'utf8').split('\n')) : null;
  const list = (mode === 'all' ? lib : lib.filter((e) => !seen.has(e.pose) && seen.add(e.pose))).filter((e) => (!only || only.includes(e.pose)) && (!ids || ids.has(e.id)));
  const manifest = {};
  for (const e of list) {
    const spec = P[e.pose];
    if (!spec) { console.log('no spec', e.pose); continue; }
    const frames = [spec.start, ...(spec.end ? [spec.end] : [])];
    let i = 0;
    for (const f of frames) {
      const { clip, t, ...pose } = f;
      await shot({ main: e.muscle, helpers: e.helpers, clip, t, pose: { ...pose, floor: e.equipment === 'ball' && /crunch/i.test(e.name) ? 0.27 : f.floor ?? spec.floor }, gear: gearFor(e, spec), view: spec.view }, `${outDir}/${e.id}-${i}.png`);
      i++;
    }
    manifest[e.id] = frames.length;
  }
  const old = (only || ids) && fs.existsSync(`${outDir}/manifest.json`) ? JSON.parse(fs.readFileSync(`${outDir}/manifest.json`, 'utf8')) : {};
  fs.writeFileSync(`${outDir}/manifest.json`, JSON.stringify({ ...old, ...manifest }));
  console.log('rendered', Object.keys(manifest).length);
});
