import { validateManifest, validateNetwork, runNetwork, enhanceWithByok, autoEnhanceIfConfigured } from "./runtime/oaw-runtime.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let network = null;
let running = false;
let lastBriefText = "";
let lastTask = "";

async function loadNetwork() {
  const status = $("net-status");
  try {
    const [manifest, net] = await Promise.all([
      fetch("agent-manifest.json").then(r => { if (!r.ok) throw new Error("manifest HTTP " + r.status); return r.json(); }),
      fetch("fitcoach.network.json").then(r => { if (!r.ok) throw new Error("network HTTP " + r.status); return r.json(); }),
    ]);
    const errors = [...validateManifest(manifest, net), ...validateNetwork(net)];
    if (errors.length) throw new Error(errors.join("; "));
    network = net;
    status.textContent = `network “${manifest.networks[0].name}” loaded · front agent ${manifest.networks[0].front_man} · ${net.tools.length} agents`;
  } catch (err) {
    status.textContent = "agent network failed to load: " + err.message;
    status.classList.add("bad");
    $("run").disabled = true;
  }
}

function setLane(agent, state, action) {
  const lane = $("lane-" + agent);
  if (!lane) return;
  lane.dataset.state = state;
  lane.querySelector(".lane-state").textContent = state === "idle" ? "standby" : state;
  if (action) lane.querySelector(".lane-action").textContent = action;
}
function resetLanes() {
  setLane("coordinator", "idle", "Waiting for a task.");
  setLane("executor", "idle", "Waiting for the coach.");
  setLane("reviewer", "idle", "Waiting for a draft.");
}
// Four agents, three lanes: coach -> coordinator,
// exercise_picker + planner -> executor, safety_checker -> reviewer.
const LANE_BY_AGENT = { coach: "coordinator", exercise_picker: "executor", planner: "executor", safety_checker: "reviewer" };
function addLog(agent, text) {
  const li = document.createElement("li");
  li.innerHTML = `<b>${esc(agent)}</b> — ${esc(text)}`;
  $("log").appendChild(li);
}

function renderBrief(result) {
  const { draft, checks, params } = result;
  let html = "";
  const lines = [];
  if (draft.kind === "weekly_plan") {
    html += `<h4>${draft.days.length}-day plan · ${esc(params.goal.replace("_", " "))} · ${esc(params.level)} · ${esc(params.equipment)}</h4>`;
    lines.push(`${draft.days.length}-day plan, goal ${params.goal}, level ${params.level}, equipment ${params.equipment}.`);
    for (const day of draft.days) {
      html += `<h4>${esc(day.label)}</h4><table><tr><th>Exercise</th><th>Sets × reps</th><th>Rest</th></tr>`;
      for (const i of day.items) {
        html += `<tr><td>${esc(i.exercise)}<div class="cue">${esc(i.cue)}</div></td><td>${i.sets} × ${esc(i.reps)}</td><td>${esc(i.rest)}</td></tr>`;
        lines.push(`${day.label}: ${i.exercise} ${i.sets}x${i.reps}, rest ${i.rest}.`);
      }
      html += "</table>";
    }
    html += `<p class="hint">${draft.restDays} rest day(s) per week. Add load when you hit the top of every rep range with clean form.</p>`;
  } else if (draft.kind === "session") {
    html += `<h4>Your session — ${draft.minutes} minutes, ${esc(draft.focus)}, ${esc(params.equipment)}</h4><table><tr><th>Exercise</th><th>Sets × reps</th><th>Rest</th></tr>`;
    for (const i of draft.items) {
      html += `<tr><td>${esc(i.exercise)}<div class="cue">${esc(i.cue)}</div></td><td>${i.sets} × ${esc(i.reps)}</td><td>${esc(i.rest)}</td></tr>`;
      lines.push(`${i.exercise} ${i.sets}x${i.reps}, rest ${i.rest}.`);
    }
    html += `</table><p class="hint">Warm up first. Stop if anything hurts.</p>`;
  } else if (draft.kind === "exercise_lookup") {
    const ex = draft.exercise;
    html += `<h4>${esc(ex.name)}</h4>
      <div class="big-numbers"><div><b>${esc(ex.primary)}</b><span>primary muscle</span></div>
      <div><b>${esc(ex.equipment)}</b><span>equipment</span></div>
      <div><b>${esc(ex.level)}</b><span>level</span></div></div>
      <p>Also works: ${ex.secondary.length ? ex.secondary.map(esc).join(", ") : "—"}.</p>
      <p><b>Form cue:</b> ${esc(ex.cue)}</p>
      <p><b>Same-muscle alternatives:</b> ${draft.alternatives.map(a => `${esc(a.name)} (${esc(a.equipment)})`).join(" · ") || "—"}</p>`;
    lines.push(`${ex.name}: primary ${ex.primary}, secondary ${ex.secondary.join(", ")}, cue: ${ex.cue}`);
  } else if (draft.kind === "nutrition") {
    if (draft.needsWeight) {
      html += `<h4>Protein target</h4>
        <div class="big-numbers"><div><b>${draft.proteinPerKg.min}–${draft.proteinPerKg.max} g/kg</b><span>protein per day</span></div></div>
        <p>${esc(draft.note)}</p>`;
      lines.push(`Protein ${draft.proteinPerKg.min}-${draft.proteinPerKg.max} g/kg/day. ${draft.note}`);
    } else {
      html += `<h4>Targets at ${draft.weight_kg} kg · ${esc(params.goal.replace("_", " "))}</h4>
        <div class="big-numbers">
          <div><b>${draft.protein_g.min}–${draft.protein_g.max} g</b><span>protein / day</span></div>
          <div><b>${draft.calories_kcal.min}–${draft.calories_kcal.max}</b><span>kcal / day (estimate)</span></div>
        </div><p>${esc(draft.note)}</p>`;
      lines.push(`At ${draft.weight_kg} kg: protein ${draft.protein_g.min}-${draft.protein_g.max} g/day, calories ${draft.calories_kcal.min}-${draft.calories_kcal.max} kcal/day (estimate).`);
    }
  }
  html += `<h4>Safety checker checks</h4><ul class="checks">` +
    checks.map(c => `<li class="${esc(c.status)}">${esc(c.text)}</li>`).join("") + "</ul>";
  lines.push("Safety checker: " + checks.map(c => c.text).join(" "));
  $("result").innerHTML = html;
  lastBriefText = lines.join("\n");
  $("enhance").hidden = !localStorage.getItem("fitcoach-byok");
}

let autoEnhanceDoneFor = null;
async function autoEnhanceOnce() {
  if (autoEnhanceDoneFor === lastTask + lastBriefText) return;
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem("fitcoach-byok") || "null"); } catch { cfg = null; }
  if (!cfg || !cfg.apiKey) return;
  autoEnhanceDoneFor = lastTask + lastBriefText;
  const status = $("enhance-status");
  status.textContent = "Saved model setup found — running the agent network on your model…";
  try {
    const text = await autoEnhanceIfConfigured(cfg, lastBriefText, fetch, network, lastTask);
    if (text) {
      const div = document.createElement("div");
      div.innerHTML = `<h4>Run by your model (agent network + website tools)</h4><p>${esc(text)}</p>`;
      $("result").appendChild(div);
      status.textContent = "Done. The reviewed brief above stays the source of truth. Enhance re-runs manually.";
    }
  } catch (e) {
    status.textContent = "Auto model run failed (" + e.message + "). The reviewed brief above is unaffected.";
  }
}

async function dispatch() {
  if (running || !network) return;
  const task = $("task").value.trim();
  const err = $("form-error");
  if (!task) { err.textContent = "Write a task first — or tap one of the example chips."; err.hidden = false; $("task").focus(); return; }
  if (task.length > 500) { err.textContent = "Task is over 500 characters — trim it down."; err.hidden = false; return; }
  err.hidden = true;
  running = true;
  $("run").disabled = true;
  $("run").textContent = "Desk is working…";
  $("log").innerHTML = "";
  $("enhance-status").textContent = "";
  resetLanes();
  lastTask = task;
  addLog("you", task);
  try {
    const result = await runNetwork(network, task, e => {
      setLane(LANE_BY_AGENT[e.agent] || e.agent, e.phase === "working" ? "working" : "done", e.text);
      if (e.phase === "done") addLog(e.agent, e.text);
    });
    renderBrief(result);
    addLog("desk", `Brief filed in ${(result.elapsedMs / 1000).toFixed(1)}s, no key used.`);
    await autoEnhanceOnce();
  } catch (e) {
    setLane("coordinator", "blocked", "Something went wrong: " + e.message);
    addLog("desk", "Failed: " + e.message);
  } finally {
    running = false;
    $("run").disabled = false;
    $("run").textContent = "Dispatch to the desk →";
  }
}

$("run").addEventListener("click", dispatch);
$("task").addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) dispatch(); });
$("task").addEventListener("input", () => { $("char-count").textContent = `${$("task").value.length} / 500`; });
document.querySelectorAll(".chip").forEach(chip => chip.addEventListener("click", () => {
  $("task").value = chip.dataset.task;
  $("task").dispatchEvent(new Event("input"));
  dispatch();
}));

// Optional BYOK. Stored only in this origin's localStorage; deletable.
function loadByok() {
  try {
    const saved = JSON.parse(localStorage.getItem("fitcoach-byok") || "null");
    if (saved) { $("byok-url").value = saved.baseUrl; $("byok-model").value = saved.model; $("byok-key").value = saved.apiKey; }
  } catch { /* corrupted storage: ignore, desk still runs keyless */ }
}
$("byok-save").addEventListener("click", () => {
  const cfg = { baseUrl: $("byok-url").value.trim(), model: $("byok-model").value.trim(), apiKey: $("byok-key").value.trim() };
  if (!cfg.apiKey) { $("byok-status").textContent = "Paste a key first, or just use the desk without one."; return; }
  localStorage.setItem("fitcoach-byok", JSON.stringify(cfg));
  $("byok-status").textContent = "Saved in this browser. “Enhance with my model” appears under a finished brief.";
  if (lastBriefText) $("enhance").hidden = false;
});
$("byok-delete").addEventListener("click", () => {
  localStorage.removeItem("fitcoach-byok");
  $("byok-key").value = "";
  $("enhance").hidden = true;
  $("byok-status").textContent = "Setup deleted from this browser.";
});
$("enhance").addEventListener("click", async () => {
  const status = $("enhance-status");
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem("fitcoach-byok") || "null"); } catch { cfg = null; }
  if (!cfg || !lastBriefText) { status.textContent = "Save a model setup and finish a brief first."; return; }
  $("enhance").disabled = true;
  status.textContent = "Running the agent network on your model…";
  try {
    const text = await enhanceWithByok(cfg, lastBriefText, fetch, network, lastTask);
    const div = document.createElement("div");
    div.innerHTML = `<h4>Run by your model (agent network + website tools)</h4><p>${esc(text)}</p>`;
    $("result").appendChild(div);
    status.textContent = "Done. Numbers and exercises were kept unchanged by instruction; the reviewed brief above stays the source of truth.";
  } catch (e) {
    status.textContent = "Enhancement failed (" + e.message + "). The reviewed brief above is unaffected.";
  } finally {
    $("enhance").disabled = false;
  }
});

loadByok();
loadNetwork();
