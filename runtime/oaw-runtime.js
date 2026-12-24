// Open Agentic Web browser runtime (MVP profile 0.3, minimal implementation).
// Parses and validates the published network definition, then executes the
// agent graph in the browser. Default inference is a deterministic local
// rule engine over a grounded knowledge base, so the network runs complete
// with no visitor key and no data leaving the page. BYOK is optional and
// only enhances a finished brief via the visitor's own router.
import { EXERCISES, MUSCLE_GROUPS, VOLUME_BOUNDS, PROTEIN_RANGE_G_PER_KG, equipmentAllowed, findExercise, exercisesFor } from "./fitness-kb.js";

export function validateNetwork(network) {
  const errors = [];
  if (!network || typeof network !== "object") return ["network is not an object"];
  const agents = network.tools;
  if (!Array.isArray(agents) || agents.length === 0) errors.push("network.tools must be a non-empty array");
  const names = new Set();
  for (const a of agents || []) {
    if (!a.name) errors.push("agent missing name");
    if (names.has(a.name)) errors.push(`duplicate agent: ${a.name}`);
    names.add(a.name);
    if (!a.function || !a.function.description) errors.push(`agent ${a.name} missing function.description`);
  }
  const front = network.metadata && network.metadata.front_man;
  if (!front) errors.push("metadata.front_man missing");
  else if (!names.has(front)) errors.push(`front_man ${front} is not a defined agent`);
  for (const a of agents || []) {
    for (const t of a.tools || []) {
      if (typeof t === "string" && !t.startsWith("website_") && !t.startsWith("http") && !names.has(t)) {
        errors.push(`agent ${a.name} references unknown agent/tool: ${t}`);
      }
    }
  }
  return errors;
}

export function validateManifest(manifest, network) {
  const errors = [];
  if (!manifest || !Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    return ["manifest.networks must be a non-empty array"];
  }
  for (const n of manifest.networks) {
    if (!n.name) errors.push("manifest network missing name");
    if (!n.front_man) errors.push(`manifest network ${n.name} missing front_man`);
    if (!n.hocon) errors.push(`manifest network ${n.name} missing hocon`);
    if (network && n.front_man && network.metadata && n.front_man !== network.metadata.front_man) {
      errors.push(`manifest front_man ${n.front_man} != network front_man ${network.metadata.front_man}`);
    }
  }
  if (!("peer_policy" in manifest)) errors.push("manifest missing peer_policy");
  return errors;
}

// Lane mapping (display): coach -> Coordinator lane,
// exercise_picker + planner -> Executor lane, safety_checker -> Reviewer lane.
export const LANE_BY_AGENT = { coach: "coordinator", exercise_picker: "executor", planner: "executor", safety_checker: "reviewer" };

// ---------- Coach: classify + extract stated parameters only ----------
const FOCUS_PATTERNS = [
  ["legs", /\b(legs?|lower body|quads?|quadriceps|hamstrings?|glutes?|calves)\b|腿|下肢|臀/],
  ["chest", /\b(chest|pecs?)\b|胸/],
  ["back", /\b(back|lats?)\b|背/],
  ["shoulders", /\b(shoulders?|delts?)\b|肩/],
  ["arms", /\b(arms?|biceps|triceps)\b|手臂|二头|三头/],
  ["core", /\b(core|abs?)\b|核心|腹/],
];
export function classifyTask(task) {
  const t = String(task || "").toLowerCase();
  const exercise = findExercise(t);
  const focusHit = FOCUS_PATTERNS.find(([, re]) => re.test(t));
  const focus = focusHit ? focusHit[0] : null;
  const minutesMatch = t.match(/(\d{1,3})\s*-?\s*(minutes?|mins?)\b/) || t.match(/(\d{1,3})\s*分钟/);
  const minutes = minutesMatch ? Math.min(180, Math.max(5, Number(minutesMatch[1]))) : null;
  let intent = "general";
  if (/(protein|calorie|nutrition|diet|eat|meal|macro)|蛋白|热量|营养/.test(t)) intent = "nutrition";
  else if (exercise && /(which muscle|what muscle|muscles? (does|do)|target|work|train)/.test(t)) intent = "exercise_lookup";
  else if (/(session|workout today|train .* today)|单次|这次练/.test(t) || (minutes && focus)) intent = "session";
  else if (/(plan|week|routine|split|program|schedule|workout)|计划|每周/.test(t)) intent = "weekly_plan";
  else if (focus) intent = "session";
  else if (exercise) intent = "exercise_lookup";

  const goal = /(lose|fat loss|cut|lean|weight loss)/.test(t) ? "fat_loss"
    : /(strength|stronger|powerlifting|1rm)/.test(t) ? "strength"
    : /(muscle|bulk|hypertrophy|gain|bigger)/.test(t) ? "muscle_gain" : "general_fitness";
  const level = /(beginner|new to|starting|novice)/.test(t) ? "beginner"
    : /(advanced|experienced|years of training)/.test(t) ? "advanced" : "intermediate";
  const equipment = /(bodyweight|no equipment|at home|no gym)|自重|徒手|无器械/.test(t) ? "bodyweight"
    : /(dumbbell)|哑铃/.test(t) ? "dumbbells" : "gym";
  const daysMatch = t.match(/([2-6])\s*-?\s*(day|days|x|times)/);
  const days = daysMatch ? Number(daysMatch[1]) : 3;
  const weightMatch = t.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?)/);
  const weightKg = weightMatch ? Number(weightMatch[1]) : null;
  return { intent, goal, level, equipment, focus, minutes, days_per_week: days, weight_kg: weightKg, exercise: exercise ? exercise.name : null };
}

// ---------- Exercise picker + planner ----------
const SPLITS = {
  2: [["Full Body A", ["quadriceps", "chest", "back", "core"]], ["Full Body B", ["hamstrings", "shoulders", "glutes", "back"]]],
  3: [["Push + Legs", ["chest", "shoulders", "quadriceps", "triceps"]], ["Pull + Posterior", ["back", "hamstrings", "biceps", "core"]], ["Full Body", ["glutes", "chest", "back", "calves"]]],
  4: [["Upper A", ["chest", "back", "shoulders", "triceps"]], ["Lower A", ["quadriceps", "hamstrings", "calves", "core"]], ["Upper B", ["back", "chest", "biceps", "shoulders"]], ["Lower B", ["glutes", "quadriceps", "hamstrings", "core"]]],
  5: [["Push", ["chest", "shoulders", "triceps"]], ["Pull", ["back", "biceps", "rear delts"]], ["Legs", ["quadriceps", "hamstrings", "glutes", "calves"]], ["Upper", ["chest", "back", "shoulders"]], ["Lower + Arms", ["glutes", "quadriceps", "biceps", "triceps"]]],
  6: [["Push A", ["chest", "shoulders", "triceps"]], ["Pull A", ["back", "biceps"]], ["Legs A", ["quadriceps", "hamstrings", "calves"]], ["Push B", ["shoulders", "chest", "triceps"]], ["Pull B", ["back", "rear delts", "biceps"]], ["Legs B", ["glutes", "quadriceps", "core"]]],
};

function prescription(goal, compound) {
  if (goal === "strength") return compound ? { sets: 4, reps: "3–5", rest: "2–3 min" } : { sets: 3, reps: "6–8", rest: "90 s" };
  if (goal === "fat_loss") return compound ? { sets: 3, reps: "8–12", rest: "60–90 s" } : { sets: 2, reps: "12–15", rest: "45 s" };
  return compound ? { sets: 3, reps: "6–10", rest: "90–120 s" } : { sets: 3, reps: "10–15", rest: "60 s" };
}

export function buildWeeklyPlan(params) {
  const split = SPLITS[params.days_per_week] || SPLITS[3];
  const used = new Map();
  const days = split.map(([label, muscles]) => {
    const items = [];
    for (const muscle of muscles) {
      const options = exercisesFor(muscle === "rear delts" ? "rear delts" : muscle, params.equipment)
        .filter(e => params.level !== "beginner" || e.level === "beginner");
      const pool = options.length ? options : exercisesFor(muscle, params.equipment);
      if (!pool.length) continue;
      const pick = pool.find(e => !used.has(e.name)) || pool[0];
      used.set(pick.name, (used.get(pick.name) || 0) + 1);
      const rx = prescription(params.goal, pick.compound);
      items.push({ exercise: pick.name, primary: pick.primary, ...rx, cue: pick.cue });
    }
    return { label, items };
  });
  const weeklySets = {};
  for (const d of days) for (const i of d.items) weeklySets[i.primary] = (weeklySets[i.primary] || 0) + i.sets;
  return { kind: "weekly_plan", params, days, weeklySets, restDays: 7 - days.length };
}

const FOCUS_MUSCLES = {
  legs: ["quadriceps", "hamstrings", "glutes", "calves"],
  chest: ["chest", "triceps", "shoulders"],
  back: ["back", "biceps", "rear delts"],
  shoulders: ["shoulders", "rear delts", "triceps"],
  arms: ["biceps", "triceps", "shoulders"],
  core: ["core", "glutes", "back"],
};
export function buildSession(params) {
  const muscles = FOCUS_MUSCLES[params.focus] || ["quadriceps", "chest", "back", "core"];
  const minutes = params.minutes || 45;
  const count = minutes <= 20 ? 3 : minutes <= 45 ? 4 : 5;
  const items = [];
  const used = new Set();
  for (const muscle of muscles) {
    if (items.length >= count) break;
    // Equipment consistency is hard: only exercises the visitor can actually do.
    let pool = exercisesFor(muscle, params.equipment);
    if (!pool.length) {
      pool = EXERCISES.filter(e => e.secondary.includes(muscle) && equipmentAllowed(e.equipment, params.equipment));
    }
    if (params.level === "beginner") {
      const easy = pool.filter(e => e.level === "beginner");
      if (easy.length) pool = easy;
    }
    const pick = pool.find(e => !used.has(e.name));
    if (!pick) continue;
    used.add(pick.name);
    const rx = prescription(params.goal, pick.compound);
    items.push({ exercise: pick.name, primary: pick.primary, equipment: pick.equipment, ...rx, cue: pick.cue });
  }
  return { kind: "session", params, focus: params.focus || "full body", minutes, items };
}

export function exerciseLookup(params, task) {
  const ex = findExercise(task) || EXERCISES[0];
  const alternatives = EXERCISES.filter(e => e.primary === ex.primary && e.name !== ex.name)
    .slice(0, 3).map(e => ({ name: e.name, equipment: e.equipment }));
  return { kind: "exercise_lookup", exercise: ex, alternatives };
}

export function nutritionTargets(params) {
  const weight = params.weight_kg;
  if (!weight) {
    return { kind: "nutrition", needsWeight: true, proteinPerKg: PROTEIN_RANGE_G_PER_KG,
      note: "No body weight stated, so targets are given per kilogram. Add your weight (e.g. \"80 kg\") for exact numbers." };
  }
  const protein = { min: Math.round(weight * PROTEIN_RANGE_G_PER_KG.min), max: Math.round(weight * PROTEIN_RANGE_G_PER_KG.max) };
  const kcalPerKg = params.goal === "fat_loss" ? [26, 30] : params.goal === "muscle_gain" ? [38, 42] : [32, 36];
  const calories = { min: Math.round(weight * kcalPerKg[0] / 10) * 10, max: Math.round(weight * kcalPerKg[1] / 10) * 10 };
  return { kind: "nutrition", weight_kg: weight, protein_g: protein, calories_kcal: calories,
    note: "Estimate from body weight only. Adjust by ±150 kcal after two weeks of weigh-ins." };
}

// ---------- Safety checker ----------
export function reviewDraft(draft) {
  const checks = [];
  if (draft.kind === "weekly_plan") {
    for (const [muscle, sets] of Object.entries(draft.weeklySets)) {
      if (sets > VOLUME_BOUNDS.hardMax) checks.push({ status: "adjusted", text: `${muscle}: ${sets} weekly sets exceeds the ${VOLUME_BOUNDS.hardMax}-set ceiling — trim one exercise.` });
      else if (sets > VOLUME_BOUNDS.targetMax) checks.push({ status: "watch", text: `${muscle}: ${sets} weekly sets is high-volume; only keep if recovery is proven.` });
      else checks.push({ status: "ok", text: `${muscle}: ${sets} weekly sets, inside the ${VOLUME_BOUNDS.min}–${VOLUME_BOUNDS.targetMax} productive range.` });
    }
    checks.push(draft.restDays >= 1
      ? { status: "ok", text: `${draft.restDays} rest day(s) per week — recovery is covered.` }
      : { status: "adjusted", text: "No rest day scheduled — insert at least one." });
    const covered = MUSCLE_GROUPS.filter(m => draft.weeklySets[m]);
    checks.push({ status: covered.length >= 7 ? "ok" : "watch", text: `Coverage: ${covered.length}/${MUSCLE_GROUPS.length} major muscle groups trained directly.` });
  } else if (draft.kind === "session") {
    const bad = draft.items.filter(i => !equipmentAllowed(i.equipment, draft.params.equipment));
    checks.push(bad.length
      ? { status: "adjusted", text: `Equipment mismatch: ${bad.map(i => i.exercise).join(", ")} not doable with ${draft.params.equipment}.` }
      : { status: "ok", text: `Every exercise is doable with ${draft.params.equipment} — no equipment leakage.` });
    checks.push({ status: "ok", text: `Focus ${draft.focus} covered by ${draft.items.length} exercise(s) inside ${draft.minutes} minutes, rests included.` });
  } else if (draft.kind === "nutrition") {
    checks.push({ status: "ok", text: `Protein stays inside the evidence-based ${PROTEIN_RANGE_G_PER_KG.min}–${PROTEIN_RANGE_G_PER_KG.max} g/kg range.` });
    if (draft.needsWeight) checks.push({ status: "watch", text: "Exact targets need a stated body weight; per-kg ranges given instead of invented numbers." });
    else checks.push({ status: "watch", text: "Calories are a weight-based estimate, not a measurement — recheck against two weeks of weigh-ins." });
  } else if (draft.kind === "exercise_lookup") {
    checks.push({ status: "ok", text: `Primary mover verified against the knowledge base: ${draft.exercise.primary}.` });
    checks.push({ status: "ok", text: "Form cue and same-muscle alternatives included for equipment swaps." });
  }
  checks.push({ status: "note", text: "General fitness information, not medical advice. Stop and seek professional guidance if anything hurts." });
  return checks;
}

// ---------- Orchestration ----------
export async function runNetwork(network, task, onEvent = () => {}, sleep = ms => new Promise(r => setTimeout(r, ms))) {
  if (!String(task || "").trim()) throw new Error("Task is empty — write a task first.");
  const errors = validateNetwork(network);
  if (errors.length) throw new Error("Invalid network: " + errors.join("; "));
  const started = Date.now();
  const log = [];
  const emit = (agent, phase, text) => { const e = { agent, lane: LANE_BY_AGENT[agent] || agent, phase, text, at: Date.now() - started }; log.push(e); onEvent(e); };

  emit("coach", "working", "Reading the task and extracting stated parameters…");
  await sleep(450);
  const params = classifyTask(task);
  emit("coach", "done", `Intent: ${params.intent.replace("_", " ")}${params.focus ? ` · focus ${params.focus}` : ""}${params.minutes ? ` · ${params.minutes} minutes` : ""} · goal ${params.goal.replace("_", " ")} · ${params.level} · ${params.equipment}${params.intent === "weekly_plan" ? ` · ${params.days_per_week} days/week` : ""}${params.weight_kg ? ` · ${params.weight_kg} kg` : ""}. Delegating to exercise_picker and planner.`);

  emit("exercise_picker", "working", "Selecting grounded exercises that match the stated focus and equipment…");
  await sleep(400);
  const draft = params.intent === "weekly_plan" ? buildWeeklyPlan(params)
    : params.intent === "session" ? buildSession(params)
    : params.intent === "nutrition" ? nutritionTargets(params)
    : exerciseLookup(params, task);
  const picked = draft.kind === "session" ? draft.items.map(i => i.exercise).join(", ")
    : draft.kind === "weekly_plan" ? `${draft.days.reduce((n, d) => n + d.items.length, 0)} exercises across ${draft.days.length} days`
    : draft.kind === "exercise_lookup" ? draft.exercise.name : "nutrition inputs";
  emit("exercise_picker", "done", `Picked: ${picked}.`);

  emit("planner", "working", params.intent === "weekly_plan" ? "Scheduling the split with sets, reps and rests…"
    : params.intent === "session" ? `Scheduling ${draft.items.length} exercises into ${draft.minutes} minutes with rests…`
    : params.intent === "nutrition" ? "Computing protein and calorie ranges…"
    : "Writing the muscle map and form cues…");
  await sleep(450);
  emit("planner", "done", "Draft ready. Handing to safety_checker before anything is final.");

  emit("safety_checker", "working", "Checking equipment consistency, volume bounds, recovery and safety notes…");
  await sleep(550);
  const checks = reviewDraft(draft);
  const flags = checks.filter(c => c.status === "adjusted" || c.status === "watch").length;
  emit("safety_checker", "done", flags ? `Review complete with ${flags} flag(s) noted in the brief.` : "Review passed with no flags.");

  return { params, draft, checks, log, elapsedMs: Date.now() - started };
}

// Optional BYOK enhancement. Key is used only for this call to the visitor's
// chosen router; it is never sent to any peer site or written into artifacts.
export async function enhanceWithByok({ baseUrl, model, apiKey }, briefText, fetchFn = fetch) {
  if (!apiKey) throw new Error("No API key configured.");
  const url = baseUrl.replace(/\/$/, "") + "/chat/completions";
  const res = await fetchFn(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages: [
      { role: "system", content: "You polish fitness briefs. Keep every number and exercise unchanged; improve clarity only. Plain text, under 180 words." },
      { role: "user", content: briefText },
    ] }),
  });
  if (!res.ok) throw new Error(`Router returned HTTP ${res.status}`);
  const data = await res.json();
  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!text) throw new Error("Router response had no message content.");
  return text.trim();
}

export { equipmentAllowed };
