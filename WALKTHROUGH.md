# Twiggy Genie: code walkthrough

## The system in one minute

A FastAPI backend holds all business rules in one file, `services.py`. REST routes, the MCP server and the Genie agent all call it, so a rule written once applies everywhere. The Next.js app only displays and sends requests.

> Note: Genie has its own tool definitions mirroring the MCP tools and calls the service layer directly. It does not go through `/mcp` over the network.

---

## Where things live (`backend/app/`)

| File | Job |
| --- | --- |
| `main.py`, `config.py`, `database.py` | Startup, CORS, settings, database and RLS |
| `models.py`, `schemas.py`, `seed.py` | Tables, typed inputs and outputs, dataset loading |
| `auth.py` | `bcrypt` passwords, JWT tokens |
| `services.py` | Search, cart, preview, order, tracking and every guardrail |
| `mcp_server.py` | 8 MCP tools at `/mcp`, user taken from the bearer token |
| `agent.py` | Tool-calling loop (at most 8 rounds) and chat-level safety |
| `llm.py` | Groq first, Gemini fallback |
| `routes.py` | REST endpoints for the web app |

Frontend pages are in `frontend/src/app/`. Tests are in `backend/tests/`, evals in `evals/run.py`.

---

## One order through the code

1. The message reaches `run_agent_turn` in `agent.py`.
2. The model picks a tool. Its arguments are validated with Pydantic.
3. `services.search_restaurants` filters by the user's diet and allergens.
4. `add_to_cart` checks closed restaurant, diet, allergens and one-restaurant cart.
5. `preview_order` stores a confirmation id with a hash of the cart and the total.
6. On a later `"yes"`, `place_order` checks the id again and creates the order.
7. `track_order` moves the status by elapsed time: `15s` accepted, `45s` preparing, `90s` out for delivery, `150s` delivered.

---

## Why the confirmation id lives in code

A prompt is a request; code is a rule. The id is random, stored in the database, bound to one user, one cart hash and one total, expires, and works once. A model that hallucinates an id, reuses one, or changes the cart is rejected. The agent also blocks preview and place in the same turn.

---

## How the agent decides to ask or act

The model decides, guided by the system prompt: if a request is truly ambiguous (`"something nice"`, or `"make it two"` with an empty cart), ask exactly one short question and add nothing. Otherwise act. This is the one behaviour that relies on the prompt; safety does not.

---

## Guardrails

- **Diet:** `jain` means veg and Jain-friendly; `eggetarian` allows egg.
- **Allergens:** English and Hindi names are normalised. If the user has allergies and a dish has no allergen data, it is blocked.
- **Above ₹2,000:** needs `acknowledge_high_value`, and in chat a second confirmation.
- **Injected text:** restaurant descriptions are never sent to the model or tools.
- **ETA:** prep time plus travel (haversine distance × 3 minutes per km, minimum 5).
- **Isolation:** every query is scoped to the token's user. RLS blocks public database access; isolation between users is enforced by the application.

---

## A real failure and the fix

During live use, `gpt-oss` sometimes returned a tool name like `search_restaurants<|channel|>commentary`, and Groq rejected the call with a `400`. **Fix:** strip everything from `<|`, retry once at a lower temperature (`0.2`), then fall back to Gemini without repeating cart or order actions.

---

## Evals: what the numbers mean

25 intents, live model, fresh user each, checked against database state: **25 passed, 0 violations, 1.08 tool calls, 10.2 s average**. A perfect score on 25 cases does not prove there are no bugs. It covers only part of the sample intents.

---

## Likely questions

- **Why one service layer?** So no entry point can skip a rule.
- **Can the model change prices?** No. Totals are computed on the server.
- **What if the menu price changes after preview?** The cart hash includes price, so the id is rejected.
- **What if the LLM is down?** The fallback provider answers; REST and MCP ordering do not depend on the LLM.
