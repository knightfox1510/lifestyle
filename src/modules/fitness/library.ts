/**
 * The exercise library: every common move with its main muscle (helpers count ½ a set), equipment, the family of
 * variations it belongs to (barbell / dumbbell / incline / machine… of one movement), a figure pose and form tips.
 * Gym, home, calisthenics, yoga, Pilates, mobility and cardio. Pure data and lookups.
 */
import type { Muscle } from "@/modules/body/muscles";
import { FROM_3D } from "./library-3d";

export type Equipment = "barbell" | "dumbbell" | "kettlebell" | "machine" | "cable" | "smith" | "ez_bar" | "trap_bar" | "band" | "bodyweight" | "bar" | "bench" | "mat" | "cardio" | "ball" | "rope" | "belt" | "suspension";
export type Setting = "gym" | "home" | "calisthenics" | "yoga" | "cardio";
/** How it's logged: sets of reps (strength), or minutes (cardio, yoga, stretching) as a workout. */
export type Unit = "reps" | "time";
export type WorkoutKindFor = "gym" | "yoga" | "pilates" | "swim" | "run" | "walk" | "cycle" | "dance" | "sport" | "other";

export type Exercise = {
  id: string;
  name: string;
  aliases: string[];
  muscle: Muscle;
  helpers: Muscle[];
  equipment: Equipment;
  family: string;
  pose: string;
  unit: Unit;
  /** For time-based moves: the workout kind it's logged as. */
  kind: WorkoutKindFor;
  settings: Setting[];
};

export type Family = { id: string; name: string; cues: string[] };

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: "Barbell", dumbbell: "Dumbbells", kettlebell: "Kettlebell", machine: "Machine", cable: "Cable", smith: "Smith machine", ez_bar: "EZ bar",
  trap_bar: "Trap bar", band: "Band", bodyweight: "Bodyweight", bar: "Pull-up bar", bench: "Bench", mat: "Mat", cardio: "Cardio", ball: "Ball / BOSU", rope: "Battle ropes", belt: "Weight belt", suspension: "Suspension straps",
};
export const SETTING_LABEL: Record<Setting, string> = { gym: "Gym", home: "Home", calisthenics: "Calisthenics", yoga: "Yoga & mobility", cardio: "Cardio" };

/* Families: one movement, its form tips (shared by every variation). */
const F: [string, string, string][] = [
  ["ropes", "Battle ropes", "Soft knees, hips back a little|Drive from the arms, keep the trunk still|Short hard bursts"],
  ["bench", "Bench press", "Feet flat, shoulder blades pinched|Lower to mid-chest, elbows about 45°|Press up and slightly back"],
  ["incline", "Incline press", "Bench at 30°: the upper chest|Lower to the top of the chest|Keep your hips on the bench"],
  ["decline", "Decline press", "Hook your feet in|Lower to the bottom of the chest|Press up over the chest"],
  ["fly", "Chest fly", "A soft bend in the elbows, kept the same|Open wide until you feel a stretch|Hug the weight back together"],
  ["pushup", "Push-up", "Hands under the shoulders|Body in one straight line|Chest to a fist above the floor"],
  ["dip", "Dip", "Lean forward a little for chest, upright for triceps|Lower until the shoulders are level with the elbows|Press up without shrugging"],
  ["ohp", "Overhead press", "Squeeze glutes and brace|Press straight up, head through at the top|Lower to the collarbones"],
  ["lateral", "Lateral raise", "Slight bend in the elbows|Lead with the elbows, to shoulder height|Lower slowly"],
  ["front_raise", "Front raise", "Arms nearly straight|Raise to eye height|No swinging"],
  ["rear_delt", "Rear-delt raise", "Hinge forward, flat back|Raise out to the sides|Squeeze the back of the shoulders"],
  ["upright_row", "Upright row", "Hands shoulder-width|Pull elbows up to shoulder height|Stop if the shoulders pinch"],
  ["face_pull", "Face pull", "Rope at eye height|Pull to the face, elbows high|Rotate the hands back at the end"],
  ["shrug", "Shrug", "Arms long|Shoulders straight up to the ears|Pause, then lower"],
  ["pullup", "Pull-up", "Start from a dead hang|Pull the chest to the bar|Lower all the way, under control"],
  ["pulldown", "Lat pulldown", "Thighs locked under the pad|Pull the bar to the upper chest|Let it rise until the arms are straight"],
  ["row", "Row", "Flat back, hinge at the hips|Pull to the lower ribs|Squeeze the shoulder blades"],
  ["cable_row", "Seated row", "Sit tall, slight knee bend|Pull to the belly button|Let the shoulders reach forward on the return"],
  ["pullover", "Pullover", "Arms nearly straight|Lower behind the head to a stretch|Pull back over the chest with the lats"],
  ["curl", "Biceps curl", "Elbows pinned to the sides|Curl up, no swinging|Lower all the way"],
  ["hammer", "Hammer curl", "Thumbs up the whole time|Elbows still|Lower slowly"],
  ["preacher", "Preacher curl", "Upper arms flat on the pad|Curl up|Stop just short of locking out"],
  ["triceps_ext", "Triceps extension", "Upper arms still|Lower behind the head or to the forehead|Straighten fully"],
  ["pushdown", "Pushdown", "Elbows pinned to the sides|Push down until straight|Let it rise to 90°"],
  ["close_grip", "Close-grip press", "Hands shoulder-width|Elbows close to the body|Lower to the lower chest"],
  ["kickback", "Triceps kickback", "Hinge, upper arm along the body|Straighten the elbow back|Hold, then lower"],
  ["wrist", "Wrist curl", "Forearms on the thighs|Curl the wrists up|Lower slowly"],
  ["squat", "Squat", "Feet shoulder-width, toes slightly out|Sit down between the hips, chest up|Knees track over the toes; drive up"],
  ["front_squat", "Front squat", "Elbows high, bar on the shoulders|Stay upright|Sit straight down"],
  ["goblet", "Goblet squat", "Weight at the chest|Elbows inside the knees at the bottom|Stand tall"],
  ["leg_press", "Leg press", "Feet hip-width on the plate|Lower until the knees are near 90°|Don't lock the knees"],
  ["lunge", "Lunge", "Long step|Back knee towards the floor|Push through the front heel"],
  ["split_squat", "Split squat", "Back foot on a bench (Bulgarian) or the floor|Drop straight down|Front knee over the toes"],
  ["step_up", "Step-up", "Whole foot on the box|Drive up through that heel|Lower slowly"],
  ["leg_ext", "Leg extension", "Pad on the shins|Straighten the knees|Lower slowly"],
  ["deadlift", "Deadlift", "Bar over mid-foot|Flat back, chest up, push the floor away|Stand tall; hips and shoulders rise together"],
  ["rdl", "Romanian deadlift", "Soft knees|Push the hips back, bar along the legs|Stop at a hamstring stretch; flat back"],
  ["good_morning", "Good morning", "Bar on the upper back|Hinge until the back is near level|Stand up with the hips"],
  ["leg_curl", "Leg curl", "Hips down on the pad|Curl the heels in|Lower slowly"],
  ["hip_thrust", "Hip thrust", "Upper back on a bench|Drive through the heels|Squeeze the glutes at the top; chin tucked"],
  ["bridge", "Glute bridge", "Feet close to the hips|Lift the hips in a straight line|Squeeze, then lower"],
  ["glute_kick", "Glute kickback", "On all fours or at a cable|Kick the heel back and up|No arching the lower back"],
  ["abduction", "Hip abduction", "Sit tall or lie on the side|Push the knees out|Slowly back"],
  ["adduction", "Hip adduction", "Sit tall|Squeeze the knees together|Slowly back"],
  ["calf", "Calf raise", "Balls of the feet on an edge|All the way up|All the way down to a stretch"],
  ["back_ext", "Back extension", "Hips on the pad|Lower with a flat back|Rise to a straight line, no further"],
  ["plank", "Plank", "Elbows under the shoulders|Squeeze glutes and abs|Straight line from head to heels"],
  ["side_plank", "Side plank", "Elbow under the shoulder|Hips lifted in line|Hold"],
  ["crunch", "Crunch", "Lower back on the floor|Curl the ribs towards the hips|Breathe out on the way up"],
  ["leg_raise", "Leg raise", "Lower back down (on the floor) or hang still|Raise the legs with control|Lower slowly"],
  ["twist", "Russian twist", "Lean back a little, chest up|Turn the shoulders, not just the arms|Touch each side"],
  ["rollout", "Ab rollout", "Kneel, hands on the wheel|Roll out with a flat back|Pull back with the abs"],
  ["woodchop", "Woodchop", "Feet wide|Rotate from the hips and trunk|Arms stay long"],
  ["dead_bug", "Dead bug", "Lower back pressed down|Reach the opposite arm and leg out|Slow, breathe out"],
  ["bird_dog", "Bird dog", "Hands under shoulders, knees under hips|Reach the opposite arm and leg|Hips stay level"],
  ["hollow", "Hollow hold", "Lower back pressed down|Arms and legs long, just off the floor|Hold"],
  ["carry", "Loaded carry", "Heavy weights, tall posture|Short quick steps|Don't lean"],
  ["swing", "Kettlebell swing", "Hinge, not squat|Snap the hips forward|The bell floats to chest height"],
  ["clean", "Clean", "Start like a deadlift|Jump the bar up, elbows fast under|Catch on the shoulders"],
  ["thruster", "Thruster", "Front squat down|Drive up|Press overhead in one go"],
  ["burpee", "Burpee", "Squat, hands down|Jump the feet back, chest down|Jump up, hands overhead"],
  ["mountain", "Mountain climber", "Plank position|Drive one knee in, then the other|Hips stay low"],
  ["jump", "Jump", "Land softly, knees bent|Swing the arms|Reset between reps"],
  ["jack", "Jumping jack", "Light on the feet|Arms and legs out together|Steady rhythm"],
  ["run", "Running", "Relaxed shoulders|Short, quick steps|Easy pace most days"],
  ["walk", "Walking", "Tall posture|Swing the arms|Brisk enough to talk, not sing"],
  ["cycle", "Cycling", "Saddle at hip height|Smooth circles|Mostly easy, some hard bursts"],
  ["row_erg", "Rowing machine", "Legs, then lean back, then arms|Reverse on the return|Strong push, slow return"],
  ["swim", "Swimming", "Long body|Breathe every 2–3 strokes|Easy laps between hard ones"],
  ["rope", "Skipping", "Small jumps on the balls of the feet|Turn from the wrists|Steady rhythm"],
  ["hiit", "Intervals", "Hard bursts, easy recovery|Warm up first|Short sessions work"],
  ["sun", "Sun salutation", "Move with the breath|Flow through each pose|Go at your own pace"],
  ["down_dog", "Downward dog", "Hands wide, push the floor away|Hips high, heels towards the floor|Long spine"],
  ["warrior", "Warrior", "Front knee over the ankle|Back leg strong|Arms long, shoulders down"],
  ["balance", "Balance pose", "Eyes on one still point|Press foot and leg together|Breathe slowly"],
  ["child", "Child's pose", "Knees wide, hips to heels|Arms long or by the sides|Breathe into the back"],
  ["backbend", "Backbend", "Lengthen before you lift|Shoulders away from the ears|Only as far as is comfortable"],
  ["stretch", "Stretch", "Ease into it, no bouncing|Hold 30 seconds|Breathe out to go a little further"],
  ["pilates", "Pilates", "Slow and controlled|Core switched on|Breathe out on the effort"],
  ["mobility", "Mobility", "Move slowly through a comfortable range|Breathe out as you go further|Never force or bounce"],
  ["neck", "Neck", "Start with very light resistance|Move slowly, chin gently tucked|Stop if it hurts or you feel dizzy"],
  ["tib", "Tibialis raise", "Heels down, toes up|Lift as high as you can|Lower slowly"],
  ["rotator", "Shoulder rotation", "Light weight or band|Elbow stays put|Slow both ways"],
  ["getup", "Get-ups and complexes", "Learn each step without weight first|Eyes on the weight overhead|Move under control"],
  ["snatch", "Snatch", "Flat back off the floor|Drive with legs and hips|Learn it light, from a coach if you can"],
  ["throw", "Medicine ball throw", "Brace before you throw|Drive from the legs and hips|Catch softly or let it bounce"],
  ["sled", "Sled", "Lean into it, back flat|Short, strong steps|Keep breathing"],
];
export const FAMILIES: Family[] = F.map(([id, name, cues]) => ({ id, name, cues: cues.split("|") }));
export const FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));

/* name | muscle | helpers | equipment | family | pose | aliases (comma) | unit:kind for time-based */
const X = `
Bench press|chest|triceps,shoulders|barbell|bench|bench|Barbell bench press,Flat bench
Dumbbell bench press|chest|triceps,shoulders|dumbbell|bench|bench_db|DB bench press,Dumbbell press
Smith machine bench press|chest|triceps,shoulders|smith|bench|bench|
Machine chest press|chest|triceps,shoulders|machine|bench|chest_machine|Chest press
Floor press|chest|triceps|dumbbell|bench|floor_press|
Incline bench press|chest|shoulders,triceps|barbell|incline|incline|Incline barbell press
Incline dumbbell press|chest|shoulders,triceps|dumbbell|incline|incline|Incline DB press
Incline machine press|chest|shoulders,triceps|machine|incline|chest_machine|
Decline bench press|chest|triceps|barbell|decline|decline|
Decline dumbbell press|chest|triceps|dumbbell|decline|decline|
Dumbbell fly|chest||dumbbell|fly|fly|Chest fly,Dumbbell flye
Incline dumbbell fly|chest|shoulders|dumbbell|fly|fly|
Cable crossover|chest|shoulders|cable|fly|cable_fly|Cable fly
Pec deck|chest||machine|fly|cable_fly|Machine fly,Butterfly
Push-up|chest|triceps,shoulders,abs|bodyweight|pushup|pushup|Pushup,Press-up
Knee push-up|chest|triceps,shoulders|bodyweight|pushup|knee_pushup|
Incline push-up|chest|triceps,shoulders|bodyweight|pushup|pushup|
Decline push-up|chest|shoulders,triceps|bodyweight|pushup|pushup|
Diamond push-up|triceps|chest|bodyweight|pushup|pushup|
Wide push-up|chest|shoulders|bodyweight|pushup|pushup|
Archer push-up|chest|triceps|bodyweight|pushup|pushup|
Pike push-up|shoulders|triceps|bodyweight|ohp|pike|
Handstand push-up|shoulders|triceps|bodyweight|ohp|handstand|HSPU
Dip|triceps|chest,shoulders|bodyweight|dip|dip|Dips,Parallel bar dip
Chest dip|chest|triceps,shoulders|bodyweight|dip|dip|
Bench dip|triceps|shoulders|bench|dip|bench_dip|
Assisted dip|triceps|chest|machine|dip|dip|
Overhead press|shoulders|triceps,traps|barbell|ohp|press|OHP,Military press,Shoulder press
Dumbbell shoulder press|shoulders|triceps|dumbbell|ohp|press_db|Seated dumbbell press
Arnold press|shoulders|triceps|dumbbell|ohp|press_db|
Machine shoulder press|shoulders|triceps|machine|ohp|press_seat|
Push press|shoulders|triceps,quads|barbell|ohp|press|
Landmine press|shoulders|chest,triceps|barbell|ohp|press|
Lateral raise|shoulders||dumbbell|lateral|lateral|Side raise,Side lateral raise
Cable lateral raise|shoulders||cable|lateral|lateral|
Machine lateral raise|shoulders||machine|lateral|lateral|
Band lateral raise|shoulders||band|lateral|lateral|
Front raise|shoulders||dumbbell|front_raise|front_raise|
Plate front raise|shoulders||barbell|front_raise|front_raise|
Rear delt fly|shoulders|upper_back|dumbbell|rear_delt|rear_delt|Reverse fly,Bent-over reverse fly
Reverse pec deck|shoulders|upper_back|machine|rear_delt|rear_delt|
Upright row|shoulders|traps|barbell|upright_row|upright_row|
Face pull|shoulders|upper_back,traps|cable|face_pull|face_pull|
Band pull-apart|shoulders|upper_back|band|face_pull|face_pull|
Shrug|traps|forearms|barbell|shrug|shrug|Barbell shrug
Dumbbell shrug|traps|forearms|dumbbell|shrug|shrug|
Pull-up|lats|biceps,upper_back,forearms|bar|pullup|pullup|Pullup
Chin-up|lats|biceps|bar|pullup|pullup|Chinup
Neutral-grip pull-up|lats|biceps|bar|pullup|pullup|
Assisted pull-up|lats|biceps|machine|pullup|pullup|
Negative pull-up|lats|biceps|bar|pullup|pullup|
Inverted row|upper_back|lats,biceps|bodyweight|row|inverted_row|Australian pull-up,Body row
Lat pulldown|lats|biceps,upper_back|cable|pulldown|pulldown|Pulldown
Close-grip pulldown|lats|biceps|cable|pulldown|pulldown|
Straight-arm pulldown|lats||cable|pullover|pushdown|
Barbell row|upper_back|lats,biceps,lower_back|barbell|row|row_bb|Bent-over row
Pendlay row|upper_back|lats,biceps|barbell|row|row_bb|
Dumbbell row|lats|upper_back,biceps|dumbbell|row|row_db|One-arm row,Single-arm dumbbell row
Chest-supported row|upper_back|lats,biceps|dumbbell|row|row_db|
T-bar row|upper_back|lats,biceps|barbell|row|row_bb|
Machine row|upper_back|lats,biceps|machine|cable_row|cable_row|
Seated cable row|upper_back|lats,biceps|cable|cable_row|cable_row|Cable row
Band row|upper_back|lats,biceps|band|cable_row|cable_row|
Dumbbell pullover|lats|chest|dumbbell|pullover|pullover|
Bicep curl|biceps|forearms|dumbbell|curl|curl|Biceps curl,Dumbbell curl
Barbell curl|biceps|forearms|barbell|curl|curl|
EZ-bar curl|biceps|forearms|ez_bar|curl|curl|
Cable curl|biceps|forearms|cable|curl|curl|
Incline dumbbell curl|biceps||dumbbell|curl|curl|
Concentration curl|biceps||dumbbell|curl|curl|
Band curl|biceps||band|curl|curl|
Hammer curl|biceps|forearms|dumbbell|hammer|curl|
Rope hammer curl|biceps|forearms|cable|hammer|curl|
Preacher curl|biceps||ez_bar|preacher|preacher|
Machine preacher curl|biceps||machine|preacher|preacher|
Skull crusher|triceps||ez_bar|triceps_ext|skull|Lying triceps extension
Overhead triceps extension|triceps||dumbbell|triceps_ext|overhead_ext|
Cable overhead extension|triceps||cable|triceps_ext|overhead_ext|
Tricep pushdown|triceps||cable|pushdown|pushdown|Triceps pushdown,Cable pushdown
Rope pushdown|triceps||cable|pushdown|pushdown|
Band pushdown|triceps||band|pushdown|pushdown|
Close-grip bench press|triceps|chest,shoulders|barbell|close_grip|bench|
Triceps kickback|triceps||dumbbell|kickback|kickback|
Wrist curl|forearms||dumbbell|wrist|wrist|
Reverse wrist curl|forearms||dumbbell|wrist|wrist|
Reverse curl|forearms|biceps|barbell|wrist|curl|
Back squat|quads|glutes,hamstrings,lower_back|barbell|squat|squat|Squat,Barbell squat
High-bar squat|quads|glutes|barbell|squat|squat|
Box squat|quads|glutes,hamstrings|barbell|squat|squat|
Smith machine squat|quads|glutes|smith|squat|squat|
Bodyweight squat|quads|glutes|bodyweight|squat|squat_bw|Air squat
Jump squat|quads|glutes,calves|bodyweight|jump|jump|Squat jump
Pistol squat|quads|glutes|bodyweight|squat|pistol|
Front squat|quads|glutes,abs|barbell|front_squat|squat_front|
Goblet squat|quads|glutes|dumbbell|goblet|goblet|
Kettlebell goblet squat|quads|glutes|kettlebell|goblet|goblet|
Leg press|quads|glutes|machine|leg_press|leg_press|
Single-leg leg press|quads|glutes|machine|leg_press|leg_press|
Hack squat|quads|glutes|machine|leg_press|squat|
Lunge|quads|glutes,hamstrings|dumbbell|lunge|lunge|Lunges,Dumbbell lunge
Walking lunge|quads|glutes,hamstrings|dumbbell|lunge|lunge|
Reverse lunge|quads|glutes|bodyweight|lunge|lunge|
Barbell lunge|quads|glutes|barbell|lunge|lunge|
Side lunge|quads|glutes|bodyweight|lunge|side_lunge|Lateral lunge
Bulgarian split squat|quads|glutes|dumbbell|split_squat|split_squat|
Split squat|quads|glutes|bodyweight|split_squat|lunge|
Step-up|quads|glutes|dumbbell|step_up|step_up|Box step-up
Leg extension|quads||machine|leg_ext|leg_ext|
Sissy squat|quads||bodyweight|leg_ext|squat_bw|
Wall sit|quads|glutes|bodyweight|squat|wall_sit|
Deadlift|hamstrings|glutes,lower_back,traps,forearms|barbell|deadlift|deadlift|Conventional deadlift
Sumo deadlift|glutes|hamstrings,quads,lower_back|barbell|deadlift|deadlift|
Trap bar deadlift|quads|glutes,hamstrings,lower_back|trap_bar|deadlift|deadlift|Hex bar deadlift
Dumbbell deadlift|hamstrings|glutes,lower_back|dumbbell|deadlift|deadlift|
Kettlebell deadlift|hamstrings|glutes|kettlebell|deadlift|deadlift|
Romanian deadlift|hamstrings|glutes,lower_back|barbell|rdl|rdl|RDL
Dumbbell Romanian deadlift|hamstrings|glutes|dumbbell|rdl|rdl|
Single-leg Romanian deadlift|hamstrings|glutes|dumbbell|rdl|rdl_single|
Stiff-leg deadlift|hamstrings|lower_back|barbell|rdl|rdl|
Good morning|hamstrings|lower_back,glutes|barbell|good_morning|good_morning|
Leg curl|hamstrings||machine|leg_curl|leg_curl|Lying leg curl,Hamstring curl
Seated leg curl|hamstrings||machine|leg_curl|leg_ext|
Nordic curl|hamstrings||bodyweight|leg_curl|nordic|Nordic hamstring curl
Stability ball leg curl|hamstrings|glutes|bodyweight|leg_curl|bridge|
Hip thrust|glutes|hamstrings|barbell|hip_thrust|hip_thrust|Barbell hip thrust
Machine hip thrust|glutes|hamstrings|machine|hip_thrust|hip_thrust|
Single-leg hip thrust|glutes|hamstrings|bodyweight|hip_thrust|hip_thrust|
Glute bridge|glutes|hamstrings|bodyweight|bridge|bridge|Bridge
Single-leg glute bridge|glutes|hamstrings|bodyweight|bridge|bridge|
Cable kickback|glutes||cable|glute_kick|glute_kick|Glute kickback
Donkey kick|glutes||bodyweight|glute_kick|glute_kick|
Fire hydrant|glutes||bodyweight|abduction|glute_kick|
Hip abduction machine|glutes||machine|abduction|abduction|Abductor machine
Banded side walk|glutes||band|abduction|side_lunge|Monster walk
Clamshell|glutes||band|abduction|clamshell|
Hip adduction machine|quads||machine|adduction|abduction|Adductor machine
Copenhagen plank|obliques|quads|bodyweight|adduction|side_plank|
Calf raise|calves||machine|calf|calf|Standing calf raise
Seated calf raise|calves||machine|calf|calf_seated|
Single-leg calf raise|calves||bodyweight|calf|calf|
Dumbbell calf raise|calves||dumbbell|calf|calf|
Back extension|lower_back|glutes,hamstrings|bench|back_ext|back_ext|Hyperextension
Superman|lower_back|glutes|bodyweight|back_ext|superman|
Plank|abs|obliques|bodyweight|plank|plank|Front plank
Side plank|obliques|abs|bodyweight|side_plank|side_plank|
Plank shoulder tap|abs|shoulders|bodyweight|plank|plank|
Crunch|abs||bodyweight|crunch|crunch|Crunches
Sit-up|abs||bodyweight|crunch|crunch|Situp
Bicycle crunch|obliques|abs|bodyweight|crunch|crunch|
Cable crunch|abs||cable|crunch|cable_crunch|Kneeling cable crunch
Decline sit-up|abs||bench|crunch|crunch|
Hanging leg raise|abs|obliques,forearms|bar|leg_raise|hanging_raise|
Hanging knee raise|abs|forearms|bar|leg_raise|hanging_raise|
Lying leg raise|abs||bodyweight|leg_raise|leg_raise|
Captain's chair leg raise|abs||machine|leg_raise|hanging_raise|
Russian twist|obliques|abs|bodyweight|twist|twist|
Ab wheel rollout|abs|lats|bodyweight|rollout|rollout|Ab rollout
Cable woodchop|obliques|abs|cable|woodchop|woodchop|Woodchop
Pallof press|obliques|abs|cable|woodchop|woodchop|
Dead bug|abs||bodyweight|dead_bug|dead_bug|
Bird dog|lower_back|abs,glutes|bodyweight|bird_dog|bird_dog|
Hollow hold|abs||bodyweight|hollow|hollow|Hollow body hold
V-up|abs||bodyweight|hollow|hollow|
Farmer carry|forearms|traps,abs|dumbbell|carry|carry|Farmer's walk
Suitcase carry|obliques|forearms|dumbbell|carry|carry|
Kettlebell swing|glutes|hamstrings,lower_back|kettlebell|swing|swing|KB swing
Power clean|quads|hamstrings,traps,glutes|barbell|clean|front_rack|Clean
Kettlebell clean and press|shoulders|glutes,quads|kettlebell|clean|press_db|
Thruster|quads|shoulders,glutes|barbell|thruster|front_rack|
Dumbbell thruster|quads|shoulders,glutes|dumbbell|thruster|press_db|
Burpee|quads|chest,abs|bodyweight|burpee|burpee|Burpees
Mountain climber|abs|shoulders,quads|bodyweight|mountain|mountain|Mountain climbers
Box jump|quads|glutes,calves|bodyweight|jump|box_jump|
Broad jump|quads|glutes|bodyweight|jump|jump|
Jumping jack|calves|shoulders|bodyweight|jack|jack|Jumping jacks|time:other
Running|quads|calves,hamstrings|cardio|run|run|Run,Jog,Jogging|time:run
Treadmill run|quads|calves|cardio|run|run|Treadmill|time:run
Sprints|quads|hamstrings,glutes|cardio|run|run|Sprint|time:run
Walking|quads|calves|cardio|walk|walk|Walk,Brisk walk|time:walk
Incline walk|glutes|calves,quads|cardio|walk|walk|Treadmill incline walk|time:walk
Stair climber|glutes|quads,calves|cardio|walk|step_up|Stairmaster,Stairs|time:other
Hiking|quads|glutes,calves|cardio|walk|walk|Hike,Trek|time:walk
Cycling|quads|calves|cardio|cycle|cycle|Bike ride|time:cycle
Stationary bike|quads|calves|cardio|cycle|cycle|Exercise bike,Spin|time:cycle
Rowing machine|upper_back|quads,lats|cardio|row_erg|row_erg|Rower,Erg|time:other
Elliptical|quads|glutes|cardio|walk|walk|Cross trainer|time:other
Swimming|lats|shoulders|cardio|swim|swim|Swim,Laps|time:swim
Skipping rope|calves|shoulders|cardio|rope|rope|Jump rope,Skipping|time:other
HIIT|quads|abs|bodyweight|hiit|burpee|Intervals,Tabata|time:other
Sun salutation|abs|shoulders,hamstrings|mat|sun|down_dog|Surya namaskar,Surya namaskara|time:yoga
Downward dog|shoulders|hamstrings,calves|mat|down_dog|down_dog|Adho mukha svanasana|time:yoga
Warrior I|quads|glutes|mat|warrior|warrior|Virabhadrasana I|time:yoga
Warrior II|quads|glutes,shoulders|mat|warrior|warrior|Virabhadrasana II|time:yoga
Triangle pose|obliques|hamstrings|mat|warrior|triangle|Trikonasana|time:yoga
Tree pose|calves|abs|mat|balance|tree|Vrikshasana|time:yoga
Chair pose|quads|glutes|mat|balance|squat_bw|Utkatasana|time:yoga
Boat pose|abs||mat|hollow|hollow|Navasana|time:yoga
Child's pose|lower_back||mat|child|child|Balasana|time:yoga
Cobra|lower_back||mat|backbend|cobra|Bhujangasana|time:yoga
Bridge pose|glutes|lower_back|mat|backbend|bridge|Setu bandhasana|time:yoga
Camel pose|abs|quads|mat|backbend|camel|Ustrasana|time:yoga
Pigeon pose|glutes||mat|stretch|pigeon|Kapotasana|time:yoga
Seated forward fold|hamstrings|lower_back|mat|stretch|forward_fold|Paschimottanasana|time:yoga
Cat-cow|lower_back|abs|mat|stretch|bird_dog|Marjaryasana|time:yoga
Hamstring stretch|hamstrings||mat|stretch|forward_fold||time:other
Hip flexor stretch|quads||mat|stretch|lunge||time:other
Chest stretch|chest||bodyweight|stretch|lateral||time:other
Foam rolling|quads||mat|stretch|plank|Foam roller|time:other
Pilates hundred|abs||mat|pilates|hollow|The hundred|time:pilates
Pilates roll-up|abs||mat|pilates|crunch|Roll up|time:pilates
Smith machine incline press|chest|shoulders,triceps|smith|incline|incline|Smith incline press
Smith machine shoulder press|shoulders|triceps|smith|ohp|press_seat|Smith overhead press
Smith machine row|upper_back|lats,biceps|smith|row|row_bb|
Smith machine Romanian deadlift|hamstrings|glutes,lower_back|smith|rdl|rdl|Smith RDL
Smith machine hip thrust|glutes|hamstrings|smith|hip_thrust|hip_thrust|
Smith machine split squat|quads|glutes|smith|split_squat|split_squat|
Smith machine shrug|traps|forearms|smith|shrug|shrug|
Smith machine calf raise|calves||smith|calf|calf|
Smith machine close-grip press|triceps|chest,shoulders|smith|close_grip|bench|
Cable chest press|chest|triceps,shoulders|cable|bench|chest_machine|
High-to-low cable fly|chest|shoulders|cable|fly|cable_fly|
Low-to-high cable fly|chest|shoulders|cable|fly|cable_fly|
Cable front raise|shoulders||cable|front_raise|front_raise|
Cable rear delt fly|shoulders|upper_back|cable|rear_delt|rear_delt|Cable reverse fly
Cable upright row|shoulders|traps|cable|upright_row|upright_row|
Cable shrug|traps|forearms|cable|shrug|shrug|
Single-arm lat pulldown|lats|biceps|cable|pulldown|pulldown|
Single-arm cable row|lats|upper_back,biceps|cable|cable_row|cable_row|
Cable pull-through|glutes|hamstrings,lower_back|cable|hip_thrust|swing|
Cable hip abduction|glutes||cable|abduction|abduction|
Bayesian cable curl|biceps|forearms|cable|curl|curl|
Cable reverse curl|forearms|biceps|cable|wrist|curl|
Cable side bend|obliques|abs|cable|woodchop|woodchop|
Seated dumbbell shoulder press|shoulders|triceps|dumbbell|ohp|press_seat|
Incline dumbbell row|upper_back|lats,biceps|dumbbell|row|row_db|
Renegade row|upper_back|lats,abs|dumbbell|row|row_db|
Incline rear delt fly|shoulders|upper_back|dumbbell|rear_delt|rear_delt|Chest-supported rear delt fly
Zottman curl|biceps|forearms|dumbbell|curl|curl|
Dumbbell sumo squat|quads|glutes|dumbbell|goblet|goblet|
Dumbbell front squat|quads|glutes,abs|dumbbell|front_squat|squat_front|
Dumbbell hip thrust|glutes|hamstrings|dumbbell|hip_thrust|hip_thrust|
Dumbbell close-grip press|triceps|chest|dumbbell|close_grip|bench_db|
Rack pull|upper_back|hamstrings,glutes,traps,lower_back|barbell|deadlift|deadlift|
Landmine row|upper_back|lats,biceps|barbell|row|row_bb|
Landmine squat|quads|glutes|barbell|squat|goblet|
EZ-bar upright row|shoulders|traps|ez_bar|upright_row|upright_row|
Pendulum squat|quads|glutes|machine|squat|squat|
Belt squat|quads|glutes|machine|squat|squat|
Leg press calf raise|calves||machine|calf|leg_press|
Machine back extension|lower_back|glutes|machine|back_ext|back_ext|
Machine ab crunch|abs||machine|crunch|crunch|Ab crunch machine
Weighted dip|triceps|chest,shoulders|belt|dip|dip|
Weighted pull-up|lats|biceps,upper_back|belt|pullup|pullup|
Band chest press|chest|triceps,shoulders|band|bench|chest_machine|
Band squat|quads|glutes|band|squat|squat_bw|
Band overhead press|shoulders|triceps|band|ohp|press|
Band Pallof press|obliques|abs|band|woodchop|woodchop|
Band good morning|hamstrings|glutes,lower_back|band|good_morning|good_morning|
BOSU squat|quads|glutes,calves|ball|squat|squat_bw|
BOSU push-up|chest|triceps,abs|ball|pushup|pushup|
Stability ball crunch|abs||ball|crunch|crunch|Ball crunch
BOSU plank|abs|obliques,shoulders|ball|plank|plank|
BOSU pike|abs|shoulders|ball|rollout|pike|
Battle rope waves|shoulders|abs,forearms|rope|ropes|swing||time:other
Battle rope slams|shoulders|abs,lats|rope|ropes|swing||time:other
`;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function settingsFor(eq: Equipment, unit: Unit, family: string): Setting[] {
  if (["sun", "down_dog", "warrior", "balance", "child", "backbend", "stretch", "pilates", "mobility"].includes(family)) return ["yoga", "home"];
  if (eq === "cardio") return ["cardio"];
  if (unit === "time") return ["cardio", "home"];
  if (["barbell", "machine", "cable", "smith", "ez_bar", "trap_bar"].includes(eq)) return ["gym"];
  if (["dumbbell", "kettlebell", "band", "bench", "suspension"].includes(eq)) return ["gym", "home"];
  if (eq === "bar") return ["calisthenics", "gym"];
  return ["home", "calisthenics", "gym"];
}

export const LIBRARY: Exercise[] = `${X.trim()}\n${FROM_3D.trim()}`.split("\n").map((line) => {
  const [name, muscle, helpers, equipment, family, pose, aliases = "", time = ""] = line.split("|");
  const unit: Unit = time.startsWith("time") ? "time" : "reps";
  return {
    id: slug(name),
    name,
    aliases: aliases ? aliases.split(",").map((a) => a.trim()).filter(Boolean) : [],
    muscle: muscle as Muscle,
    helpers: helpers ? (helpers.split(",") as Muscle[]) : [],
    equipment: equipment as Equipment,
    family,
    pose,
    unit,
    kind: (unit === "time" ? time.split(":")[1] : "gym") as WorkoutKindFor,
    settings: settingsFor(equipment as Equipment, unit, family),
  };
});

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The everyday moves: what plans and suggestions choose from. The rest of the library is there to search and add. */
export const CORE_LIBRARY = LIBRARY.slice(0, X.trim().split("\n").length);
const BY_KEY = new Map<string, Exercise>();
for (const e of LIBRARY) {
  for (const k of [e.name, ...e.aliases]) if (!BY_KEY.has(norm(k))) BY_KEY.set(norm(k), e);
}
export const EXERCISE_BY_ID = new Map(LIBRARY.map((e) => [e.id, e]));

/** The library entry for a typed or logged name (exact name or alias, any case or punctuation). */
export function findExercise(name: string): Exercise | null {
  return BY_KEY.get(norm(name)) ?? null;
}

/** Every variation of a movement, the given one first. */
export function variationsOf(e: Exercise): Exercise[] {
  return [e, ...LIBRARY.filter((x) => x.family === e.family && x.id !== e.id)];
}

/** Moves for the same main muscle you can do with this equipment, best match first (same family, then same helpers). */
export function alternativesFor(e: Exercise, have: Equipment[]): Exercise[] {
  const score = (x: Exercise) => (x.family === e.family ? 3 : 0) + x.helpers.filter((h) => e.helpers.includes(h)).length;
  return LIBRARY.filter((x) => x.id !== e.id && x.muscle === e.muscle && x.unit === e.unit && have.includes(x.equipment)).sort((a, b) => score(b) - score(a));
}

/** Search by name or alias (every word must match), then filters. */
export function searchLibrary(q: string, f: { setting?: Setting | null; muscle?: Muscle | null; equipment?: Equipment[] | null } = {}): Exercise[] {
  const words = norm(q).split(" ").filter(Boolean);
  return LIBRARY.filter((e) => {
    if (f.setting && !e.settings.includes(f.setting)) return false;
    if (f.muscle && e.muscle !== f.muscle && !e.helpers.includes(f.muscle)) return false;
    if (f.equipment?.length && !f.equipment.includes(e.equipment)) return false;
    if (!words.length) return true;
    const hay = norm([e.name, ...e.aliases, EQUIPMENT_LABEL[e.equipment]].join(" "));
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => (f.muscle ? Number(b.muscle === f.muscle) - Number(a.muscle === f.muscle) : 0));
}
