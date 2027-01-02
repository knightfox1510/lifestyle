// Every exercise's still pictures (start and finish), taken from its 3D demonstration, so they all show the same figure.
//   node scripts/exercise-3d/render.mjs        renders whatever has a demonstration and no picture yet
//   node scripts/exercise-3d/render.mjs id,id  renders these again
//   node scripts/exercise-3d/render.mjs all    renders everything again
// Writes public/exercises/<id>-<frame>.webp and updates src/components/fitness/exercise-images.ts.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { rolldown } from "rolldown";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const demos = Object.fromEntries(["three-d.ts", "three-d-more.ts"].flatMap((f) =>
  [...fs.readFileSync(`src/modules/fitness/${f}`, "utf8").matchAll(/^  "?(\w+)"?: (\[.*\]),$/gm)].map((m) => [m[1], JSON.parse(m[2])])));
const images = "src/components/fitness/exercise-images.ts";
const listing = fs.readFileSync(images, "utf8");
const pictured = Object.fromEntries([...listing.matchAll(/"?(\w+)"?: ([12])\b/g)].map((m) => [m[1], Number(m[2])]));
const done = new Set(Object.keys(pictured));
const todo = process.argv[2] === "all" ? Object.keys(demos) : process.argv[2] ? process.argv[2].split(",") : Object.keys(demos).filter((id) => !done.has(id));
console.log("to render:", todo.length);

const bundle = await rolldown({ input: "src/vendor/talktofit-player/index.ts", logLevel: "silent" });
const { output } = await bundle.generate({ format: "iife", name: "Player" });
const page_html = `<!doctype html><style>html,body{margin:0;background:transparent}canvas{display:block;width:480px;height:360px}</style><canvas></canvas>`;

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width: 480, height: 360 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("page error", e.message));
await page.route("http://render.local/**", (route) => {
  const url = new URL(route.request().url()).pathname;
  if (url === "/") return route.fulfill({ contentType: "text/html", body: page_html });
  const file = path.join("public", url);
  return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file) }) : route.fulfill({ status: 404 });
});
await page.goto("http://render.local/");
await page.addScriptTag({ content: output[0].code });
await page.evaluate(() => { window.player = new window.Player.ExercisePlayer(document.querySelector("canvas"), { data: "/exercise3d" }); window.player.pause(); });

const frames = {};
let n = 0;
for (const id of todo) {
  const [clip, shares] = demos[id];
  const total = await page.evaluate(async ([clip, shares]) => { await window.player.load(clip, "male", shares); window.player.pause(); return window.player.frames; }, [clip, shares]);
  const shoot = async (at) => {
    await page.evaluate(async (at) => { window.player.seek(at); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, at);
    return page.screenshot({ omitBackground: true });
  };
  const differ = async (x, y) => {
    const [a, b] = await Promise.all([x, y].map((s) => sharp(s).resize(96, 72).ensureAlpha().raw().toBuffer()));
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
    return diff / a.length >= 0.8;
  };
  // Start and half way. A movement that alternates sides is back at the start half way, so then a quarter of the way.
  const shots = [await shoot(0), await shoot(Math.floor(total / 2))];
  if (!(await differ(...shots))) shots[1] = await shoot(Math.floor(total / 4));
  // The same crop for both, so the figure doesn't jump between start and finish.
  const boxes = [];
  for (const s of shots) {
    const { data, info } = await sharp(s).ensureAlpha().extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
    let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 40) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    boxes.push([x0, y0, x1, y1]);
  }
  const left = Math.max(0, Math.min(...boxes.map((b) => b[0])) - 8), top = Math.max(0, Math.min(...boxes.map((b) => b[1])) - 8);
  const right = Math.min(960, Math.max(...boxes.map((b) => b[2])) + 9), bottom = Math.min(720, Math.max(...boxes.map((b) => b[3])) + 9);
  if (right <= left || bottom <= top) throw new Error(`${id}: nothing drawn`);
  // A pose that is held looks the same at every time: one picture is enough.
  const count = (await differ(...shots)) ? 2 : 1;
  for (let f = 0; f < count; f++) {
    await sharp(shots[f]).extract({ left, top, width: right - left, height: bottom - top })
      .resize(480, 360, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 72 }).toFile(`public/exercises/${id}-${f}.webp`);
  }
  if (count === 1) fs.rmSync(`public/exercises/${id}-1.webp`, { force: true });
  frames[id] = count;
  if (++n % 50 === 0) console.log(n, "/", todo.length);
}
await browser.close();

for (const [id, count] of Object.entries(frames)) pictured[id] = count;
const list = Object.entries(pictured).map(([id, count]) => `${JSON.stringify(id)}: ${count}`).join(", ");
fs.writeFileSync(images, `${listing.slice(0, listing.indexOf("export const"))}export const EXERCISE_FRAMES: Record<string, 1 | 2> = {\n  ${list},\n};\n`);
console.log("rendered", n);
