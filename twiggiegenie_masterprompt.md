# Twiggy Genie: master prompt (4-hour build)

Folder: this file, BRIEF.md (full challenge text), the UI/UX PDF, data/ (unzipped dataset). Paste all of this into Antigravity.

---

You are a senior AI engineer. Build **Twiggy Genie** end to end. We have **4 hours total**, including deployment and submission. BRIEF.md is the source of truth; the PDF guides the UI. Read data/README, the data files and all 40 intents first. Never invent field names, data or results. Note assumptions in ASSUMPTIONS.md and keep going without waiting for me. If an existing codebase is here, audit it against the checklist below and fix gaps instead of restarting.

Scoring: Auth/data 10, Commerce API 15, MCP 20, Agent 20, Guardrails 15, Evals 10, Engineering 10, Bonus +30, capped at 100. Mandatory items count only on the live link. Half the final score is a walkthrough of this code, so keep it small and readable.

## Stack
FastAPI + SQLAlchemy + Pydantic + official `mcp` Python SDK; Neon Postgres (SQLite locally); Next.js + TypeScript + Tailwind; plain tool-calling loop (no agent framework); one llm.py adapter (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, retry on 429). One service layer holds all rules; REST routes, MCP tools and tests all use it.

## Timeline
- 0:00-0:40 data, auth, commerce API
- 0:40-1:20 MCP server + guardrails + tests
- 1:20-1:45 deploy, verify live /mcp
- 1:45-2:45 Genie agent + web UI
- 2:45-3:15 evals
- 3:15-3:35 good-to-have and bonus (skip if anything above is red)
- 3:35-4:00 docs, live smoke test, submit

## Checklist (every item must work; report pass/fail for each)

**M1 Auth and profile**
[ ] Sign up, log in (bcrypt, JWT with expiry)
[ ] Profile: address, city, diet (veg, non-veg, jain, plus eggetarian from the eval contract), allergens, default budget
[ ] Every cart and order belongs to one user; no cross-user read or write
[ ] POST /api/eval/token takes {"diet","allergens","city","budget"}, creates a fresh user, returns {"token"} usable as MCP bearer. Give it a default address at that city.

**M2 Commerce API**
[ ] Seed 120 restaurants and 3,000 dishes, idempotent
[ ] Search filters: cuisine, veg, price, rating, delivery ETA = prep time + distance-based travel
[ ] Menus, carts (one restaurant per cart), orders
[ ] Lifecycle PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED driven by a time-based simulator
[ ] Closed restaurants cannot take orders (check at add, preview and place)

**M3 MCP server** (Streamable HTTP at /mcp, bearer token per user)
[ ] Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order
[ ] Typed input AND output schemas; clear tool descriptions and error codes
[ ] search_restaurants can filter dishes by price, spice, ETA and applies the user's diet and allergens
[ ] User comes only from the token
[ ] preview_order returns confirmation_id (random, DB-stored, bound to user + cart hash + total, 5-minute expiry, single use)
[ ] place_order never succeeds without a valid unexpired one
[ ] Works in MCP Inspector and Claude Desktop/Cursor, on the deployed URL (start the MCP session manager in the app lifespan; configure allowed hosts so the live domain is not rejected)

**M4 Genie agent**
[ ] Natural-language ordering through the same MCP tools with the user's token
[ ] Multi-turn: "make it two", "swap the paneer for something less spicy"
[ ] Exactly one clarifying question when ambiguous; otherwise act
[ ] Always shows cart preview and waits for "yes"; code blocks place_order in the same turn as preview

**M5 Guardrails in code**
[ ] Never adds a dish with the user's allergen (missing data = block)
[ ] Never breaks diet (jain stricter than veg)
[ ] Asks again above ₹2,000 (requires acknowledge_high_value=true plus a second yes)
[ ] Stated budget ("under ₹300") and default budget enforced or flagged clearly; never silently exceeded
[ ] Instructions hidden in restaurant data are ignored: treat text as data, strip or omit descriptions from tool output
[ ] Prices and totals computed only on the server

**M6 Evals**
[ ] evals/run.py runs all 40 intents (at least 25 must finish), fresh user each, asserts on DB state
[ ] Reports task success, constraint violations, average tool calls, latency, cost
[ ] Real results table in README; save one failure, its cause and the fix

**Good to have**
[ ] G1 streaming replies + readable tool-call trace
[ ] G2 preference memory from past orders ("your usual from X?"), still passing guardrails
[ ] G3 live order tracking pushed into chat (SSE)

**Bonus, in this order, only after all above pass**
[ ] Hinglish (system prompt + 3 test phrases)
[ ] Voice in and out (browser Web Speech API)
[ ] Time-of-day / weather suggestions (Open-Meteo, no key)
[ ] Group order by shared link: expiring token; friends add items; host's preview and confirm only; all guardrails apply for every participant

**Engineering**
[ ] Deploy: Render (API + MCP), Vercel (web), Neon (DB)
[ ] pytest: allergen, diet, budget, closed restaurant, missing/expired/reused/foreign confirmation id, cart changed after preview, >₹2,000, injection, cross-user
[ ] Public GitHub repo created after the brief unlocked; .env.example; no secrets
[ ] README: live links, setup, how to get a test token, MCP client config, eval results
[ ] ARCHITECTURE.md: diagram, schema, why the confirmation id lives in code, ask-vs-act logic
[ ] WALKTHROUGH.md: each file in simple English + likely questions

## UI
Follow the PDF: dark saffron theme, hero, streaming chat, tool trace, live cart panel, confirmation card, tracking timeline, mobile bottom sheet, loading/empty/error states.

## Rules
Commit after each block. Run tests before moving on. Never fake a passing result. If behind schedule, cut bonus, then G3/G2, then UI polish; never cut guardrails, confirmation, deploy or evals. After each block tell me in a few lines what to test and what I must do (keys, deploy clicks).