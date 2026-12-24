# Fitness Desk — an open agentic website

One fitness task in. Four cooperating agents shown as three lanes — **Coordinator** (coach),
**Executor** (exercise_picker + planner), **Reviewer** (safety_checker) —
dispatch, execute and review it in the visitor's browser and
file one reviewed brief. Built for the Open Agentic Web Challenge
(MVP profile 0.3). Demo data only; general fitness information, not medical advice.

## Why it runs with no key

The published agent graph is executed by a deterministic in-browser rule
engine over a grounded exercise knowledge base (31 exercises with primary /
secondary muscles, equipment, level and form cues). Plans are really built
(split selection, equipment filtering, sets/reps by goal), nutrition targets
are really computed (1.6–2.2 g/kg protein, weight-based calorie estimates,
labelled as estimates), and the safety checker really audits weekly volume bounds,
rest days and coverage. Nothing leaves the page.

Visitors may optionally add their own OpenAI-compatible provider URL, model
and key (BYOK) to polish a finished brief. The key stays in this browser
origin and is sent only to the provider the visitor chose.

## Published artifacts (Stage One conformance surface)

| File | Role |
| --- | --- |
| `agent-manifest.json` | Site index: network name, front agent, definition location, router/BYOK metadata, peer policy |
| `fitcoach.network.json` | Resolved, data-only agent graph (Neuro SAN data model): coach → exercise_picker, planner, safety_checker, with instructions and invocation schemas. Tool names keep the `website_` prefix and never collide with agent names (R1) |
| `runtime/oaw-runtime.js` | Browser runtime: parses and validates the network, executes the graph with bounded invocations, optional BYOK enhancement |
| `runtime/fitness-kb.js` | Grounded exercise knowledge base used by exercise_picker + planner |
| `actions.json` | Site actions the agents may call, with effect classification |
| `links.json` | Peer-network link map (no peers yet) |
| `.well-known/nsdeploy.json` | Optional discovery metadata |
| `index.html` / `styles.css` / `app.js` | Dark single-screen interface: dispatch panel, three agent lanes with status colors, reviewed brief + desk log |

Public artifacts must be served with `Access-Control-Allow-Origin: *` so peer
agent sites can fetch and run this network. `serve.mjs` does that locally;
on static hosting, set the header for the JSON files (or use a host that
serves them CORS-open by default, e.g. GitHub Pages).

## Run locally

```bash
node serve.mjs 8080        # http://127.0.0.1:8080/
node tests/run-tests.mjs   # headless runtime + artifact tests, no key, no network
```

## Known limits (MVP)

- Rule-engine inference only by default; free-form coaching questions route
  to the nearest supported intent (session / plan / exercise lookup / nutrition).
- Merge note: machine naming is `fitcoach` / `coach` everywhere; "Fitness Desk"
  and Coordinator/Executor/Reviewer are display names only. Lane mapping:
  coach → Coordinator, exercise_picker + planner → Executor,
  safety_checker → Reviewer. BYOK enhancement sends a real OpenAI-compatible
  `POST {base_url}/chat/completions` with the visitor's key, only on button
  press, only to the provider the visitor chose; the key lives in this
  origin's localStorage and is deletable in the UI.
- No peer sites linked yet (`links.json` empty, peer policy allowlist).
- BYOK enhancement depends on the chosen provider allowing browser CORS.
