// Brings every movement of the TalktoFit 3D library into the app.
//   node scripts/exercise-3d/import.mjs <talktofit-3d-exercises checkout>
// Writes public/exercise3d (clips and equipment), src/modules/fitness/library-3d.ts (the exercises we didn't have) and
// src/modules/fitness/three-d-more.ts (which clip shows which exercise). Then render their pictures: render.mjs.
import fs from "node:fs";
import path from "node:path";

const source = path.join(process.argv[2] ?? "", "data");
if (!fs.existsSync(path.join(source, "catalog.json"))) throw new Error("Give the path of a talktofit-3d-exercises checkout");
const catalog = Object.values(JSON.parse(fs.readFileSync(path.join(source, "catalog.json"), "utf8")));

const read = (f) => fs.readFileSync(f, "utf8");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/* What the app already had: names, aliases and the demonstrations already linked. */
const ours = new Map();
const table = read("src/modules/fitness/library.ts").split("const X = `\n")[1].split("`;")[0].trim().split("\n");
for (const line of table) {
  const [name, , , , , , aliases = ""] = line.split("|");
  for (const k of [name, ...aliases.split(",")]) if (k.trim() && !ours.has(norm(k))) ours.set(norm(k), slug(name));
}
const linked = new Map([...read("src/modules/fitness/three-d.ts").matchAll(/^  (\w+): \["([a-z0-9-]+)", /gm)].map((m) => [m[1], m[2]]));

/* Our exercises whose animation goes by another name there. */
const ATTACH = {
  cable_crossover: "cable-pec-fly", pec_deck: "machine-pec-fly", dumbbell_shoulder_press: "standing-dumbbell-overhead-press",
  machine_shoulder_press: "selectorized-overhead-press-machine", chin_up: "chin-ups", close_grip_pulldown: "narrow-pulldown",
  skull_crusher: "ez-bar-skullcrusher", tricep_pushdown: "cable-bar-pushdown", reverse_wrist_curl: "dumbbell-wrist-extension",
  side_lunge: "bodyweight-alternating-lateral-lunge", donkey_kick: "quadruped-bent-knee-hip-extension", banded_side_walk: "banded-monster-walk",
  bicycle_crunch: "bicycle-crunches", cable_woodchop: "cable-wood-chopper", power_clean: "power-clean-no-overhead-press",
  running: "long-run", cycling: "steady-state-ride", stationary_bike: "indoor-cycling-spin-bike", rowing_machine: "steady-state-rowing-machine",
  swimming: "freestyle-swim", machine_ab_crunch: "machine-crunch", rack_pull: "barbell-rack-pull",
  smith_machine_incline_press: "smith-machine-incline-bench-press", smith_machine_shoulder_press: "smith-machine-seated-overhead-press",
  smith_machine_row: "smith-machine-bent-over-row", smith_machine_shrug: "smith-machine-standing-shrugs",
  smith_machine_close_grip_press: "smith-machine-close-grip-bench-press", high_to_low_cable_fly: "cable-high-to-low-fly",
  low_to_high_cable_fly: "cable-low-to-high-fly", cable_rear_delt_fly: "cable-crossover-rear-delt-fly", single_arm_cable_row: "cable-seated-single-arm-row",
  bayesian_cable_curl: "bayesian-curl", cable_reverse_curl: "cable-bar-reverse-grip-curl", seated_dumbbell_shoulder_press: "dumbbell-seated-overhead-press",
  incline_dumbbell_row: "dumbbell-incline-row-elbows-in", weighted_pull_up: "weighted-pull-ups", battle_rope_waves: "battle-ropes",
  cat_cow: "cat-camel", leg_press_calf_raise: "calf-press", pendulum_squat: "pendulum-squat-v-squat",
};
/* Same exercise as one that already has its animation. */
const SAME = new Set(["hamstring-curl", "bayesian-curl"]);

/* Our exercises shown by our own movements (daybeat_moves.py, built by build-moves.sh) or by one of theirs that looks the same. */
const OWN = catalog.filter((x) => x.set === "t_daybeat");
const LINK = {
  cable_shrug: "cable-30-degree-shrug", incline_rear_delt_fly: "dumbbell-laying-reverse-fly", landmine_row: "single-arm-landmine-row",
  band_pallof_press: "pallof-press", cobra: "prone-press-up-spinal-extension", bridge_pose: "glute-bridge",
  chest_dip: "parallel-bar-dips", chest_stretch: "standing-wall-shoulder-opening-stretch", foam_rolling: "thoracic-extension-over-foam-roller", hiit: "burpee",
};

/* Sentence case, keeping names. */
const PROPER = ["Bulgarian", "Romanian", "Nordic", "Zercher", "Smith", "EZ", "JM", "Z", "L-Sit", "T-Bar", "V-Squat", "Turkish", "Meadows", "Yates", "Cossack", "Cuban", "Bradford", "Tate", "Bayesian", "Zottman", "Pallof", "Jefferson", "Pilates", "Y", "T", "W", "I", "Hammer Strength", "Thomas", "VersaClimber", "SkiErg", "Arc"];
const RENAME = {
  "seated-calf-raise": "Dumbbell seated calf raise", "pendulum-squat-v-squat": "V-squat", "single-legged-romanian-deadlifts": "Bodyweight single-leg Romanian deadlift",
  "power-clean-no-overhead-press": "Power clean", "barbell-bent-over-row-overhand": "Overhand barbell row", "kettlebell-row-single": "Single kettlebell row",
  "2-to-1-landing": "Two-to-one landing", "indoor-cycling-spin-bike": "Spin bike", "sled-push-pull": "Sled push and pull", "arm-circles-front-back": "Arm circles",
  "ski-erg": "SkiErg",
};
function sentence(x) {
  if (RENAME[x.id]) return RENAME[x.id];
  let s = x.name.toLowerCase();
  for (const p of PROPER) s = s.replace(new RegExp(`(?<![\\w'’-])${p.toLowerCase()}(?![\\w'’])`, "g"), p);
  return s[0].toUpperCase() + s.slice(1);
}

/* Muscles: theirs to ours. */
const MUSCLE = {
  Quads: "quads", Glutes: "glutes", Adductors: "quads", Hamstrings: "hamstrings", "Lower Back": "lower_back", Core: "abs", "Upper Back": "upper_back",
  Forearms: "forearms", Traps: "traps", "Front Delts": "shoulders", Triceps: "triceps", "Side Delts": "shoulders", "Hip Flexors": "quads", Biceps: "biceps",
  Calves: "calves", Abductors: "glutes", Obliques: "obliques", "Rear Delts": "shoulders", Tibialis: "calves", Chest: "chest", Lats: "lats", Neck: "traps",
};
function muscles(x) {
  const all = [...x.muscles].sort((a, b) => b.share - a.share);
  const main = MUSCLE[all[0].name];
  if (!main) throw new Error(`${x.id}: unknown muscle ${all[0].name}`);
  return [main, [...new Set(all.slice(1).filter((m) => m.share >= 0.5).map((m) => MUSCLE[m.name]))].filter((m) => m !== main)];
}

function header(id) {
  const b = fs.readFileSync(path.join(source, "clips", `${id}-male.bin`));
  return JSON.parse(b.subarray(8, b.readUInt32LE(4)).toString().replace(/[\0\s]+$/, ""));
}
const gearOf = (h) => [h.prop, h.stationary, ...(h.rigid ?? []), ...(h.pieces ?? []).map((p) => p[0])].filter(Boolean);

function equipment(x, gear) {
  const n = x.name;
  const has = (re) => gear.some((g) => re.test(g));
  if (x.set === "p_straps") return "suspension";
  if (x.set === "r_cardio") return /Battle Ropes/.test(n) ? "rope" : /Lunge Sprint|Bound|High Knees|Shadow/.test(n) ? "bodyweight" : "cardio";
  if (/Smith/.test(n)) return "smith";
  if (/Machine|Lever|Hammer Strength|Selectorized|Captain's Chair/.test(n) && !/Cable|Calf Raise Machine/.test(n)) return "machine";
  if (/Pulldown/.test(n) && !/Band/.test(n)) return "cable";
  if (/Meadows|T-Bar|Plate (Pinch|Forward)/.test(n)) return "barbell";
  if (/Decline (Crunch|Sit)|Dragon Flag|Roman Chair|B-stance Back|Reverse Hyper/.test(n) && !/Dumbbell/.test(n)) return "bench";
  if (/Trap Bar/.test(n)) return "trap_bar";
  if (/EZ Bar/.test(n)) return "ez_bar";
  if (/Pull-Up|Chin Up|Dead Hang|Towel Hang|Muscle Up|Toes-to-Bar/.test(n)) return "bar";
  if (/Cable|Pushdown|Push Downs/.test(n)) return "cable";
  if (/\bBand(ed)?\b/.test(n)) return "band";
  if (/Dumbbell/.test(n)) return "dumbbell";
  if (/Kettlebell/.test(n)) return "kettlebell";
  if (/Stability Ball|Medicine Ball|Wall Ball/.test(n)) return "ball";
  if (/Barbell|Snatch|Clean|Jerk|Landmine|Bradford|Behind-the-Neck|Military|Z Press|Yates|Drag Curl|JM Press|Seal Row|Cambered/.test(n)) return "barbell";
  if (/Machine|Lever|Hammer Strength|Selectorized|Calf Press|Leg Press|Hack Squat|V-Squat|Pendulum/.test(n)) return "machine";
  if (x.set === "q_mobility") return "mat";
  if (has(/^dumbbell|cup-dumbbell|goblet-dumbbell/)) return "dumbbell";
  if (has(/kettlebell|swing-bell/)) return "kettlebell";
  if (has(/^bar(-|$)/)) return "barbell";
  if (has(/gym-cable/)) return "cable";
  if (has(/gym-smith/)) return "smith";
  return "bodyweight";
}

/* Movement family (shared form tips) and the pose used where there is no picture. First match wins. */
const FAMILY = [
  [/Stretch|Thomas Test|Range of Motion|Flexion Test|Extension Test|Mobilization|Dorsiflexion|Rotation Range|Rock|Cat Camel|Hip Switches|Open Book|Thoracic|Press Up Spinal|Leg Swings|Knee Hugs|Pass Throughs|Dislocates|Arm Circles|Ankle Circles|Chin Tuck|Flexion Hold|Pelvic Tilt|Shoulder Rolls|Mermaid/, "mobility", "forward_fold"],
  [/Sit-?Up/, "crunch", "crunch"],
  [/Pallof/, "woodchop", "woodchop"],
  [/Push[- ]?Up.*Jump|Plyometric.*Push/, "pushup", "pushup"],
  [/Side Plank/, "side_plank", "side_plank"],
  [/Balance$|Balance Reach/, "balance", "tree"],
  [/Neck (Curl|Extension)/, "neck", "lateral"],
  [/Tibialis/, "tib", "calf"],
  [/External Rotation|Internal Rotation|Halo|Cuban/, "rotator", "lateral"],
  [/Get-Up|Windmill|Man Maker|Devil Press/, "getup", "lunge"],
  [/Snatch(?!-Grip Deadlift)|High Pull/, "snatch", "front_rack"],
  [/Clean|Jerk/, "clean", "front_rack"],
  [/Wall Ball|Thruster/, "thruster", "front_rack"],
  [/Medicine Ball Throw/, "throw", "woodchop"],
  [/Burpee|Squat Thrust/, "burpee", "burpee"],
  [/Mountain Climber|High Knees|Bear Crawl/, "mountain", "mountain"],
  [/Jump|Hop|Bound|Landing|Skater|Pogo/, "jump", "jump"],
  [/Sled/, "sled", "walk"],
  [/Shadow Box/, "hiit", "jack"],
  [/Battle Rope/, "ropes", "swing"],
  [/Swim/, "swim", "swim"],
  [/Row(ing)? (Intervals|Sprint|Machine)|Ski Erg/, "row_erg", "row_erg"],
  [/Cycling|Ride|Bike/, "cycle", "cycle"],
  [/Run|Sprint|Hill Climb/, "run", "run"],
  [/Arc Trainer|VersaClimber|Heel and Toe/, "walk", "walk"],
  [/^(?!.*(Squat|Shrug|Leg Press)).*(Calf|Soleus)/, "calf", "calf"],
  [/Nordic|Leg Curl|Hamstring Curl/, "leg_curl", "leg_curl"],
  [/Leg Extension|Sissy/, "leg_ext", "leg_ext"],
  [/Leg Press/, "leg_press", "leg_press"],
  [/Bulgarian|Split Squat/, "split_squat", "split_squat"],
  [/Step[- ]?(Up|Down)/, "step_up", "step_up"],
  [/Lunge|Cossack/, "lunge", "lunge"],
  [/Goblet.*Squat|Squat.*Goblet|Prying/, "goblet", "goblet"],
  [/Front Squat|Zercher|Front-Foot/, "front_squat", "squat_front"],
  [/Squat/, "squat", "squat"],
  [/Good Morning/, "good_morning", "good_morning"],
  [/Romanian|Stiff Leg|Stiff-Leg|Hip Hinge|Jefferson|Hamstring Sweeps|Assisted .*Hinge/, "rdl", "rdl"],
  [/Deadlift|Rack Pull/, "deadlift", "deadlift"],
  [/Hip Thrust|Pull Through|Hip Press|Frog Pump/, "hip_thrust", "hip_thrust"],
  [/Glute Bridge/, "bridge", "bridge"],
  [/Kickback Machine|Glute Kickback|Kickback$.*Glute|Straight Leg Kickback|Hip Extension/, "glute_kick", "glute_kick"],
  [/Abduction|Monster Walk|Hip Circles/, "abduction", "abduction"],
  [/Adductor|Copenhagen/, "adduction", "abduction"],
  [/Back Extension|Hyperextension|Superman/, "back_ext", "back_ext"],
  [/Carry|Hold with Load|Overhead Hold|Pinch/, "carry", "carry"],
  [/Wrist|Forearm/, "wrist", "wrist"],
  [/Skullcrusher|Tate Press|Tricep(s)? Extension|Overhead.*(Extension|Tricep)|Cross Body Cable Tricep|Single-Arm Tricep|Triceps Extension|Cable Overhead Straight/, "triceps_ext", "skull"],
  [/Tricep.*Kickback|Kickbacks/, "kickback", "kickback"],
  [/Pushdown|Push Downs/, "pushdown", "pushdown"],
  [/JM Press|Close[- ]Grip.*(Bench|Press)/, "close_grip", "bench"],
  [/Preacher|Spider/, "preacher", "preacher"],
  [/Hammer.*Curl|Hammer Curl/, "hammer", "curl"],
  [/Curl/, "curl", "curl"],
  [/Face Pull/, "face_pull", "face_pull"],
  [/Pullover/, "pullover", "fly"],
  [/Pulldown/, "pulldown", "pulldown"],
  [/Pull-Up|Chin Up|Muscle Up|Dead Hang|Towel Hang|Power Pull/, "pullup", "pullup"],
  [/Rear Delt|Reverse Fly|Y T Raises|[YWI] (Raise|Fly)|T Fly|Scarecrow|Anti Gravity/, "rear_delt", "rear_delt"],
  [/Upright Row/, "upright_row", "upright_row"],
  [/Shrug/, "shrug", "shrug"],
  [/Seated.*Cable Row|Cable Seated .*Row/, "cable_row", "cable_row"],
  [/Row/, "row", "row_bb"],
  [/Fly/, "fly", "fly"],
  [/Front Raise/, "front_raise", "front_raise"],
  [/Lateral Raise|Full Lateral/, "lateral", "lateral"],
  [/Side Plank/, "side_plank", "side_plank"],
  [/Rollout/, "rollout", "rollout"],
  [/Plank|Body Saw|Support Hold/, "plank", "plank"],
  [/Push[- ]?Up/, "pushup", "pushup"],
  [/Dips/, "dip", "dip"],
  [/Incline.*(Press|Bench)/, "incline", "incline"],
  [/Decline.*(Press|Bench)/, "decline", "decline"],
  [/Bench Press|Floor Press|Chest Press|Lying .*Press/, "bench", "bench"],
  [/Press/, "ohp", "press"],
  [/Dead Bug/, "dead_bug", "dead_bug"],
  [/Crunch|Sit-?Up|Situp|Dragon Flag/, "crunch", "crunch"],
  [/Knee Raise|Leg Raise|Toes-to-Bar|L-Sit|Knee Tuck|Pike/, "leg_raise", "hanging_raise"],
  [/Russian Twist|Torso Rotation|Resisted Rotation/, "twist", "twist"],
  [/Chop/, "woodchop", "woodchop"],
  [/Side Bend/, "woodchop", "woodchop"],
];
/* Time-based moves: what they're logged as. */
function timed(x, family) {
  if (family === "mobility" || x.set === "q_mobility" || /Stretch$|Suspension .*Stretch/.test(x.name)) return x.id === "pilates-mermaid" ? "time:pilates" : "time:other";
  if (x.set !== "r_cardio") return "";
  if (/Run(ning)?\b|Hill|Trail|High Knees/.test(x.name)) return "time:run";
  if (/Cycling|Ride|Bike/.test(x.name)) return "time:cycle";
  if (/Swim/.test(x.name)) return "time:swim";
  return "time:other";
}

const rows = [];
const demos = {};
const attached = new Set(Object.values(ATTACH));
const have = new Set(linked.values());
const used = [];
const demo = (id, x) => {
  demos[id] = [x.id, x.muscles.map((m) => m.share), (x.mistakes ?? []).map((m) => [m.id, m.region, m.label])];
  used.push(x.id);
};
for (const x of catalog) {
  if (x.set === "t_daybeat") continue;
  if (have.has(x.id)) { used.push(x.id); continue; }
  if (attached.has(x.id)) {
    for (const [id, clip] of Object.entries(ATTACH)) if (clip === x.id && !linked.has(id)) demo(id, x);
    if (used.at(-1) === x.id) continue;
  }
  if (SAME.has(x.id)) continue;
  const name = sentence(x);
  // "Seated calf raise" is the machine one here; theirs uses a dumbbell, so it keeps its own name.
  const existing = ours.get(norm(name));
  if (existing) { if (!linked.has(existing) && !demos[existing]) demo(existing, x); continue; }
  const found = FAMILY.find(([re]) => re.test(x.name));
  if (!found) throw new Error(`${x.id}: no family for "${x.name}"`);
  const [, family, pose] = found;
  const [main, helpers] = muscles(x);
  const time = timed(x, family);
  rows.push([name, main, helpers.join(","), equipment(x, gearOf(header(x.id))), family, pose, "", ...(time ? [time] : [])].join("|"));
  demo(slug(name), x);
}
for (const [id, clip] of Object.entries(LINK)) {
  const x = catalog.find((c) => c.id === clip);
  if (!x) throw new Error(`no clip ${clip}`);
  demo(id, x);
}
for (const x of OWN) {
  const id = ours.get(norm(x.name));
  if (!id) throw new Error(`${x.name}: not an exercise of ours`);
  demo(id, x);
}
/* The plain standing calf raise on both feet. */
const calf = catalog.find((x) => x.id === "eccentric-calf-lowers");
rows.push("Bodyweight calf raise|calves||bodyweight|calf|calf|Standing bodyweight calf raise,Calf raises");
demo("bodyweight_calf_raise", calf);

fs.writeFileSync("src/modules/fitness/library-3d.ts", `// Generated by scripts/exercise-3d/import.mjs: the exercises that came with the 3D demonstrations.
/* name | muscle | helpers | equipment | family | pose | aliases (comma) | unit:kind for time-based */
export const FROM_3D = \`
${rows.join("\n")}
\`;
`);
fs.writeFileSync("src/modules/fitness/three-d-more.ts", `// Generated by scripts/exercise-3d/import.mjs from the TalktoFit catalogue (MIT).
import type { ThreeD } from "./three-d";

export const THREE_D_MORE: Record<string, ThreeD> = {
${Object.entries(demos).sort(([a], [b]) => a.localeCompare(b)).map(([id, v]) => `  ${/^\d/.test(id) ? JSON.stringify(id) : id}: ${JSON.stringify(v).replaceAll(",", ", ")},`).join("\n")}
};
`);

/* The files each demonstration needs. */
const copy = (rel) => {
  const to = path.join("public/exercise3d", rel);
  // Our own movements are rebuilt now and then, so a file that differs is copied again.
  if (!fs.existsSync(to) || !fs.readFileSync(to).equals(fs.readFileSync(path.join(source, rel)))) fs.copyFileSync(path.join(source, rel), to);
};
for (const id of new Set(used)) {
  for (const sex of ["male", "female"]) copy(`clips/${id}-${sex}.bin`);
  for (const sex of ["male", "female"]) {
    const b = fs.readFileSync(path.join(source, "clips", `${id}-${sex}.bin`));
    const h = JSON.parse(b.subarray(8, b.readUInt32LE(4)).toString().replace(/[\0\s]+$/, ""));
    for (const gear of gearOf(h)) for (const ext of ["bin", "json"]) if (fs.existsSync(path.join(source, "equipment", `${gear}.${ext}`))) copy(`equipment/${gear}.${ext}`);
  }
}
console.log(`${rows.length} new exercises, ${Object.keys(demos).length} new demonstrations, ${new Set(used).size} of ${catalog.length} clips used`);
console.log(catalog.filter((x) => !used.includes(x.id)).map((x) => x.id).join(" "));
