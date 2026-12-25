// Headless tests for the runtime + published artifacts. No network, no key.
// Usage: node tests/run-tests.mjs
import { readFile } from "node:fs/promises";
import assert from "node:assert";
import { validateManifest, validateNetwork, classifyTask, runNetwork, enhanceWithByok, autoEnhanceIfConfigured, WEBSITE_TOOLS, agentInstructions } from "../runtime/oaw-runtime.js";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("agent-manifest.json", root), "utf8"));
const network = JSON.parse(await readFile(new URL("fitcoach.network.json", root), "utf8"));
const links = JSON.parse(await readFile(new URL("links.json", root), "utf8"));
const actions = JSON.parse(await readFile(new URL("actions.json", root), "utf8"));

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("ok -", name); };

check("manifest validates against network", () => assert.deepEqual(validateManifest(manifest, network), []));
check("network validates (front agent, no dangling refs)", () => assert.deepEqual(validateNetwork(network), []));
check("links.json shape", () => { assert.equal(links.version, 1); assert.ok(links.networks.fitcoach); });
check("fitcoach naming: manifest/network/front agent", () => {
  assert.equal(manifest.networks[0].name, "fitcoach");
  assert.equal(manifest.networks[0].front_man, "coach");
  assert.equal(manifest.networks[0].hocon, "fitcoach.network.json");
  assert.equal(network.metadata.name, "fitcoach");
  assert.equal(network.metadata.front_man, "coach");
  assert.deepEqual(manifest.allowed_peers, []);
  assert.ok("peer_policy" in manifest);
});
check("four agents, website_ tools never collide with agent names (R1)", () => {
  const names = network.tools.map(a => a.name);
  assert.deepEqual(names, ["coach", "exercise_picker", "planner", "safety_checker"]);
  for (const a of network.tools) for (const t of a.tools || []) {
    const name = typeof t === "string" ? t : t.name;
    if (name.startsWith("website_")) { assert.ok(!names.includes(name), name); assert.equal(t.toolbox, name); }
    else assert.ok(names.includes(name), `${a.name} -> ${name}`);
  }
});
check("classify leg session (regression: leg was parsed as chest)", () => {
  const p = classifyTask("Build a 20 minute leg session with bodyweight");
  assert.equal(p.intent, "session"); assert.equal(p.focus, "legs");
  assert.equal(p.minutes, 20); assert.equal(p.equipment, "bodyweight");
});
check("classify Chinese leg session", () => {
  const p = classifyTask("20分钟腿部自重训练");
  assert.equal(p.focus, "legs"); assert.equal(p.minutes, 20); assert.equal(p.equipment, "bodyweight");
});
check("actions declared with effects", () => {
  assert.ok(actions.actions.length >= 3);
  for (const a of actions.actions) assert.ok(["read", "write"].includes(a.effect), a.name);
});
check("R1 tool naming aligned: network refs = actions = runtime WEBSITE_TOOLS", () => {
  const refs = [...new Set(network.tools.flatMap(a => (a.tools || []).map(t => typeof t === "string" ? t : t.name).filter(t => t.startsWith("website_"))))].sort();
  const actionNames = actions.actions.map(a => a.name).sort();
  const runtimeNames = WEBSITE_TOOLS.map(t => t.function.name).sort();
  assert.deepEqual(actionNames, runtimeNames);
  for (const r of refs) assert.ok(actionNames.includes(r), r);
  for (const n of actionNames) assert.ok(n.startsWith("website_"), n);
});
check("R1 manifest actions.agentTools aligns with network website_ refs", () => {
  assert.equal(typeof manifest.actions, "object");
  assert.equal(manifest.actions.href, "actions.json");
  const refs = [...new Set(network.tools.flatMap(a => (a.tools || []).map(t => typeof t === "string" ? t : t.name).filter(t => t.startsWith("website_"))))].sort();
  const declared = manifest.actions.agentTools.map(n => "website_" + n).sort();
  assert.deepEqual(declared, refs);
});
check("M4 manifest router key shape: base_url + byok_router", () => {
  assert.equal(manifest.llm_router.base_url, "browser://rule-based");
  assert.equal(manifest.llm_router.byok_router, "https://api.otari.ai/api/v1");
  assert.equal(manifest.llm_router.byok.protocol, "openai-compatible");
  assert.ok(manifest.llm_router.byok.default_model || manifest.llm_router.byok.model);
});
check("broken network is rejected", () => {
  const bad = JSON.parse(JSON.stringify(network));
  bad.tools[0].tools.push("ghost_agent");
  assert.ok(validateNetwork(bad).length > 0);
});
check("classify weekly plan", () => {
  const p = classifyTask("Build me a 4-day weekly plan to gain muscle, intermediate, full gym");
  assert.equal(p.intent, "weekly_plan"); assert.equal(p.days_per_week, 4); assert.equal(p.goal, "muscle_gain");
});
check("classify exercise lookup", () => {
  const p = classifyTask("Which muscles does the Romanian deadlift work?");
  assert.equal(p.intent, "exercise_lookup"); assert.equal(p.exercise, "Romanian Deadlift");
});
check("classify nutrition with weight", () => {
  const p = classifyTask("Protein and calorie targets for fat loss at 80 kg");
  assert.equal(p.intent, "nutrition"); assert.equal(p.weight_kg, 80); assert.equal(p.goal, "fat_loss");
});
check("classify bodyweight beginner", () => {
  const p = classifyTask("3-day beginner plan at home, no equipment");
  assert.equal(p.equipment, "bodyweight"); assert.equal(p.level, "beginner");
});

const noSleep = () => Promise.resolve();
for (const [name, task, assertFn] of [
  ["run: 4-day muscle plan, no key", "Build me a 4-day weekly plan to gain muscle, intermediate, full gym", r => {
    assert.equal(r.draft.days.length, 4);
    assert.ok(r.draft.days.every(d => d.items.length >= 3));
    assert.ok(r.checks.length >= 4);
  }],
  ["run: bodyweight plan uses no gym equipment", "3-day beginner plan at home, no equipment", r => {
    const names = r.draft.days.flatMap(d => d.items.map(i => i.exercise));
    assert.ok(!names.some(n => /Barbell|Lat Pulldown|Leg Press|Cable|Pushdown/.test(n)), names.join(","));
  }],
  ["run: exercise lookup", "Which muscles does the hip thrust work?", r => {
    assert.equal(r.draft.exercise.primary, "glutes");
    assert.ok(r.draft.alternatives.length > 0);
  }],
  ["run: nutrition exact numbers", "Protein and calorie targets for fat loss at 80 kg", r => {
    assert.equal(r.draft.protein_g.min, 128); assert.equal(r.draft.protein_g.max, 176);
    assert.ok(r.draft.calories_kcal.min < r.draft.calories_kcal.max);
  }],
  ["run: nutrition without weight invents nothing", "How much protein should I eat?", r => {
    assert.equal(r.draft.needsWeight, true);
  }],
  ["run: vague task still completes", "help me get fit", r => {
    assert.ok(r.draft && r.checks.length > 0);
  }],
  ["run: 20-min bodyweight leg session stays legs + bodyweight (regression)", "Build a 20 minute leg session with bodyweight", r => {
    assert.equal(r.draft.kind, "session"); assert.equal(r.draft.focus, "legs");
    assert.ok(r.draft.items.length >= 3);
    assert.ok(r.draft.items.every(i => i.equipment === "bodyweight"), JSON.stringify(r.draft.items));
    assert.ok(!r.draft.items.some(i => /Dumbbell|Bench|Chest/.test(i.exercise)));
    assert.ok(r.draft.items.some(i => ["quadriceps", "hamstrings", "glutes", "calves"].includes(i.primary)));
  }],
  ["run: 45-min dumbbell chest session stays dumbbells/bodyweight", "Build a 45 minute chest session with dumbbells", r => {
    assert.equal(r.draft.kind, "session"); assert.equal(r.draft.focus, "chest");
    assert.ok(r.draft.items.every(i => i.equipment !== "gym"), JSON.stringify(r.draft.items));
  }],
]) {
  const events = [];
  const result = await runNetwork(network, task, e => events.push(e), noSleep);
  check(name, () => assertFn(result));
  check(name + " — all four agents reported", () => {
    for (const agent of ["coach", "exercise_picker", "planner", "safety_checker"]) {
      assert.ok(events.some(e => e.agent === agent && e.phase === "done"), agent);
    }
    for (const lane of ["coordinator", "executor", "reviewer"]) {
      assert.ok(events.some(e => e.lane === lane && e.phase === "done"), lane);
    }
  });
}

// Empty input must be rejected, never run a default plan (regression).
await assert.rejects(() => runNetwork(network, "   ", () => {}, noSleep), /empty/);
passed++; console.log("ok - empty task rejected, no default plan");

// BYOK must run the network shape: agent instructions + tools, tool calls
// executed locally, final answer from the visitor's router.
{
  const seen = [];
  const fakeFetch = async (url, opts) => {
    seen.push({ url, opts, body: JSON.parse(opts.body) });
    if (seen.length === 1) {
      return { ok: true, json: async () => ({ choices: [{ message: { role: "assistant", content: null,
        tool_calls: [{ id: "c1", type: "function", function: { name: "website_search_exercises",
          arguments: JSON.stringify({ muscle: "quadriceps", equipment: "bodyweight" }) } }] } }] }) };
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content: "Final brief." } }] }) };
  };
  const text = await enhanceWithByok(
    { baseUrl: "https://router.example/v1/", model: "m1", apiKey: "test-key" },
    "brief text", fakeFetch, network, "20 minute leg session");
  check("BYOK runs network request shape with tools + agent instructions", () => {
    assert.equal(text, "Final brief.");
    assert.equal(seen[0].url, "https://router.example/v1/chat/completions");
    assert.equal(seen[0].opts.method, "POST");
    assert.equal(seen[0].opts.headers.Authorization, "Bearer test-key");
    assert.equal(seen[0].body.model, "m1");
    const toolNames = seen[0].body.tools.map(t => t.function.name);
    for (const n of ["coach", "exercise_picker", "planner", "safety_checker",
      "website_search_exercises", "website_build_weekly_plan", "website_nutrition_targets", "website_dispatch_task"]) {
      assert.ok(toolNames.includes(n), n);
    }
    assert.equal(seen[0].body.tool_choice, "auto");
    const sys = seen[0].body.messages.find(m => m.role === "system").content;
    for (const n of ["coach", "exercise_picker", "planner", "safety_checker"]) assert.ok(sys.includes(n), n);
    assert.ok(sys.includes(network.tools[0].instructions));
    assert.ok(seen[0].body.messages.some(m => m.content && m.content.includes("brief text")));
    // second round carries the locally executed tool result
    const toolMsg = seen[1].body.messages.find(m => m.role === "tool");
    assert.ok(toolMsg && toolMsg.name === "website_search_exercises");
    assert.ok(JSON.parse(toolMsg.content).length > 0);
  });
  check("agentInstructions carries all four agents", () => {
    const txt = agentInstructions(network);
    for (const a of network.tools) assert.ok(txt.includes(a.name) && txt.includes(a.instructions), a.name);
  });
}

// Auto-trigger: configured -> request, unconfigured -> no request,
// failure throws but brief unaffected (caller catches).
{
  let calls = 0;
  const okFetch = async () => { calls++; return { ok: true, json: async () => ({ choices: [{ message: { content: "Auto final." } }] }) }; };
  const t1 = await autoEnhanceIfConfigured({ baseUrl: "https://r.example/v1", model: "m", apiKey: "k" }, "brief", okFetch, network, "task");
  check("auto-enhance fires when BYOK configured", () => { assert.equal(t1, "Auto final."); assert.equal(calls, 1); });
  const t2 = await autoEnhanceIfConfigured(null, "brief", okFetch, network, "task");
  const t3 = await autoEnhanceIfConfigured({ apiKey: "" }, "brief", okFetch, network, "task");
  check("auto-enhance no request without config", () => { assert.equal(t2, null); assert.equal(t3, null); assert.equal(calls, 1); });
  const badFetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
  await assert.rejects(() => autoEnhanceIfConfigured({ baseUrl: "https://r.example/v1", model: "m", apiKey: "bad" }, "brief", badFetch, network, "task"), /401/);
  passed++; console.log("ok - auto-enhance failure throws, brief kept by caller");
}

console.log(`\n${passed} checks passed`);
