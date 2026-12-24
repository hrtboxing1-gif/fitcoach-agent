// Grounded fitness knowledge base. Demo data only — no real personal data.
// equipment: gym = full gym, dumbbells = dumbbells only, bodyweight = no equipment.
export const EXERCISES = [
  { name: "Barbell Back Squat", aliases: ["squat", "back squat"], primary: "quadriceps", secondary: ["glutes", "hamstrings", "core"], equipment: "gym", level: "intermediate", compound: true, cue: "Brace, sit between your heels, knees track over toes." },
  { name: "Goblet Squat", aliases: ["goblet squat"], primary: "quadriceps", secondary: ["glutes", "core"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Hold the weight at your chest, elbows inside knees at the bottom." },
  { name: "Bodyweight Squat", aliases: ["air squat"], primary: "quadriceps", secondary: ["glutes"], equipment: "bodyweight", level: "beginner", compound: true, cue: "Full foot on the floor, chest tall, stand up hard." },
  { name: "Romanian Deadlift", aliases: ["rdl", "romanian deadlift"], primary: "hamstrings", secondary: ["glutes", "lower back"], equipment: "gym", level: "intermediate", compound: true, cue: "Hinge, soft knees, bar slides down your thighs." },
  { name: "Dumbbell Romanian Deadlift", aliases: ["dumbbell rdl"], primary: "hamstrings", secondary: ["glutes"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Push hips back until you feel a hamstring stretch." },
  { name: "Sliding Leg Curl", aliases: ["sliding leg curl", "towel leg curl"], primary: "hamstrings", secondary: ["glutes", "core"], equipment: "bodyweight", level: "beginner", compound: false, cue: "Heels on a towel or sliders, hips high, curl slowly and lower slower." },
  { name: "Glute Bridge", aliases: ["glute bridge", "hip thrust bodyweight"], primary: "glutes", secondary: ["hamstrings"], equipment: "bodyweight", level: "beginner", compound: false, cue: "Ribs down, squeeze glutes for one second at the top." },
  { name: "Barbell Hip Thrust", aliases: ["hip thrust"], primary: "glutes", secondary: ["hamstrings", "quadriceps"], equipment: "gym", level: "intermediate", compound: true, cue: "Chin tucked, shins vertical at lockout, posterior tilt." },
  { name: "Bench Press", aliases: ["bench press", "barbell bench"], primary: "chest", secondary: ["triceps", "front delts"], equipment: "gym", level: "intermediate", compound: true, cue: "Shoulder blades pinched, bar to mid-chest, press up and back." },
  { name: "Dumbbell Bench Press", aliases: ["dumbbell press", "db bench"], primary: "chest", secondary: ["triceps", "front delts"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Wrists stacked over elbows, control the descent." },
  { name: "Push-Up", aliases: ["push-up", "pushup", "push up"], primary: "chest", secondary: ["triceps", "front delts", "core"], equipment: "bodyweight", level: "beginner", compound: true, cue: "One straight line head to heels, chest to a fist-height from floor." },
  { name: "Barbell Row", aliases: ["barbell row", "bent over row"], primary: "back", secondary: ["biceps", "rear delts"], equipment: "gym", level: "intermediate", compound: true, cue: "Flat back, pull to lower ribs, no bouncing." },
  { name: "One-Arm Dumbbell Row", aliases: ["dumbbell row", "one arm row"], primary: "back", secondary: ["biceps"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Pull elbow to hip pocket, keep hips square." },
  { name: "Inverted Row", aliases: ["inverted row", "table row"], primary: "back", secondary: ["biceps", "rear delts"], equipment: "bodyweight", level: "beginner", compound: true, cue: "Body rigid, chest to the bar or table edge." },
  { name: "Lat Pulldown", aliases: ["lat pulldown", "pulldown"], primary: "back", secondary: ["biceps"], equipment: "gym", level: "beginner", compound: true, cue: "Chest up, drive elbows down to your ribs." },
  { name: "Pull-Up", aliases: ["pull-up", "pullup", "chin-up"], primary: "back", secondary: ["biceps", "core"], equipment: "bodyweight", level: "intermediate", compound: true, cue: "Full hang to chin over bar, no kicking." },
  { name: "Overhead Press", aliases: ["overhead press", "ohp", "shoulder press barbell"], primary: "shoulders", secondary: ["triceps", "core"], equipment: "gym", level: "intermediate", compound: true, cue: "Glutes tight, bar path straight, head through at the top." },
  { name: "Dumbbell Shoulder Press", aliases: ["dumbbell shoulder press"], primary: "shoulders", secondary: ["triceps"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Press without shrugging, ribs down." },
  { name: "Pike Push-Up", aliases: ["pike push-up", "pike pushup"], primary: "shoulders", secondary: ["triceps", "chest"], equipment: "bodyweight", level: "intermediate", compound: true, cue: "Hips high, head between arms, press the floor away." },
  { name: "Lateral Raise", aliases: ["lateral raise", "side raise"], primary: "shoulders", secondary: [], equipment: "dumbbells", level: "beginner", compound: false, cue: "Lead with elbows, stop at shoulder height." },
  { name: "Biceps Curl", aliases: ["curl", "biceps curl", "dumbbell curl"], primary: "biceps", secondary: ["forearms"], equipment: "dumbbells", level: "beginner", compound: false, cue: "Elbows pinned, no swinging, full stretch at the bottom." },
  { name: "Triceps Pushdown", aliases: ["pushdown", "triceps pushdown"], primary: "triceps", secondary: [], equipment: "gym", level: "beginner", compound: false, cue: "Elbows locked to your sides, full lockout." },
  { name: "Diamond Push-Up", aliases: ["diamond push-up"], primary: "triceps", secondary: ["chest"], equipment: "bodyweight", level: "intermediate", compound: false, cue: "Hands under sternum, elbows skim your ribs." },
  { name: "Leg Press", aliases: ["leg press"], primary: "quadriceps", secondary: ["glutes"], equipment: "gym", level: "beginner", compound: true, cue: "Feet high enough that heels stay down, don't lock knees hard." },
  { name: "Walking Lunge", aliases: ["lunge", "walking lunge"], primary: "quadriceps", secondary: ["glutes", "hamstrings"], equipment: "dumbbells", level: "beginner", compound: true, cue: "Long step, torso tall, drive through the front foot." },
  { name: "Split Squat", aliases: ["split squat", "bulgarian split squat"], primary: "quadriceps", secondary: ["glutes"], equipment: "bodyweight", level: "beginner", compound: true, cue: "Most weight on the front leg, descend straight down." },
  { name: "Calf Raise", aliases: ["calf raise"], primary: "calves", secondary: [], equipment: "bodyweight", level: "beginner", compound: false, cue: "Pause at the top and in the stretch, full range." },
  { name: "Plank", aliases: ["plank"], primary: "core", secondary: ["shoulders"], equipment: "bodyweight", level: "beginner", compound: false, cue: "Ribs down, glutes squeezed, breathe behind the brace." },
  { name: "Dead Bug", aliases: ["dead bug"], primary: "core", secondary: [], equipment: "bodyweight", level: "beginner", compound: false, cue: "Low back glued to the floor, slow opposite arm and leg." },
  { name: "Face Pull", aliases: ["face pull"], primary: "rear delts", secondary: ["back", "shoulders"], equipment: "gym", level: "beginner", compound: false, cue: "Pull to forehead, thumbs toward you, elbows high." },
  { name: "Chest-Supported Row", aliases: ["chest supported row"], primary: "back", secondary: ["biceps", "rear delts"], equipment: "gym", level: "beginner", compound: true, cue: "Chest glued to pad, squeeze shoulder blades together." },
];

export const MUSCLE_GROUPS = ["chest", "back", "quadriceps", "hamstrings", "glutes", "shoulders", "biceps", "triceps", "calves", "core"];

// Evidence-based weekly set landmarks used by the safety checker (hard sets / muscle / week).
export const VOLUME_BOUNDS = { min: 6, targetMax: 20, hardMax: 24 };
export const PROTEIN_RANGE_G_PER_KG = { min: 1.6, max: 2.2 };

export function equipmentAllowed(exerciseEquipment, available) {
  if (available === "gym") return true;
  if (available === "dumbbells") return exerciseEquipment !== "gym";
  return exerciseEquipment === "bodyweight";
}

export function findExercise(query) {
  const q = String(query || "").toLowerCase();
  let best = null;
  for (const ex of EXERCISES) {
    const names = [ex.name.toLowerCase(), ...ex.aliases];
    for (const n of names) {
      if (q.includes(n) && (!best || n.length > best.matched.length)) best = { exercise: ex, matched: n };
    }
  }
  return best ? best.exercise : null;
}

export function exercisesFor(muscle, equipment) {
  return EXERCISES.filter(e => e.primary === muscle && equipmentAllowed(e.equipment, equipment))
    .sort((a, b) => Number(b.compound) - Number(a.compound));
}
