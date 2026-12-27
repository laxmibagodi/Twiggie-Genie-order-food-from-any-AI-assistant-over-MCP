# Twiggy Genie — Order Food from Any AI Assistant over MCP

**Twiggy Genie** is a full-stack, guardrail-enforced AI food ordering platform across **6 Indian cities** (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) seeded with **120 restaurants** and **3,000 dishes**. It exposes a **FastAPI commerce backend**, a **remote Streamable HTTP MCP server (`/mcp`)** authenticated per user, and **Genie**, a dark-emerald **Next.js** web agent with streaming tool traces, Hinglish/Hindi voice ordering, live cart, confirmation modal, and real-time order tracking.

---

## Live Deployments

| Service | URL |
| --- | --- |
| **Web App (Vercel)** | https://twiggygenie-two.vercel.app/ |
| **Commerce API & Agent (Render)** | https://twiggie-genie-order-food-from-any-ai-libl.onrender.com |
| **Remote MCP Endpoint (Streamable HTTP)** | https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/mcp |
| **Health Check** | https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/health |

---

## Screenshots & End-to-End Walkthrough

### 1. Landing Hero (`/`)
Full-width biryani hero, `"Hungry? Just say it."`, Hinglish/English voice-enabled prompt bar, example chips, floating safety/dish cards, and 3 feature cards.
![Landing Screen](docs/screenshots/01-landing.png)

### 2. Sign Up & Log In (`/auth`)
`bcrypt` + `PyJWT` authentication with `"Aao, shuru karein"` Log in / Sign up tabs.
![Auth Screen](docs/screenshots/02-auth.png)

### 3. Food Profile & Guardrail Setup (`/profile`)
Address, city, 4 diet modes (`Veg`, `Jain`, `Eggetarian`, `Non-veg`), red hard-block allergen chips (supporting English & Hindi aliases like `moongphali` → `peanut`), and default meal budget slider.
![Profile Setup](docs/screenshots/03-profile.png)

### 4. Streaming Chat, Tool Traces, Allergen Safety & Live Cart (`/chat`)
Side-by-side chat with visible tool-call chips, 3 dish cards, voice input/output (`en-IN` / `hi-IN`), allergen/diet refusal handling, and live `"Your cart"` panel.
![Chat and Live Cart](docs/screenshots/04-chat-and-cart.png)

### 5. Confirmation Modal (DB-Backed `confirmation_id`)
Itemized summary over blurred background with 5-minute single-use `confirmation_id` badge, server-computed totals, and mandatory `>₹2,000` double-confirmation checkbox when applicable.
![Confirm Modal](docs/screenshots/05-confirm-modal.png)

### 6. Live Order Tracking (`/track`)
Time-based order lifecycle (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) with `"Bas X min mein aa raha hai!"` banner, red `Cancel order` button, and safety verification note.
![Live Order Tracking](docs/screenshots/06-live-tracking.png)

### 7. Order History & Connect MCP (`/history`)
Past orders with one-click `Reorder` on the left, and personal Bearer token + ready-to-copy MCP client config on the right.
![Order History and Connect MCP](docs/screenshots/07-history-and-mcp.png)

---

## Architecture

```mermaid
flowchart LR
  User["User (Web UI / Claude Desktop / Cursor / MCP Inspector)"]
  Next["Next.js Web App (Vercel)"]
  API["FastAPI REST API (/api/*)"]
  MCP["Twiggy MCP Server (/mcp Streamable HTTP)"]
  Agent["Genie Agent (agent.py + llm.py: Groq -> Gemini Fallback)"]
  Svc["Single Service Layer + Guardrails (services.py)"]
  DB["PostgreSQL (Supabase RLS) / SQLite"]

  User --> Next
  User -->|Bearer JWT| MCP
  Next --> API
  API --> Agent
  Agent --> Svc
  API --> Svc
  MCP --> Svc
  Svc --> DB
```

- **Single Service Layer (`backend/app/services.py`)**: REST routes, MCP tools, Genie agent, and `pytest` tests all execute the exact same business logic and guardrails.
- **LLM Reliability (`backend/app/llm.py` & `backend/app/agent.py`)**:
  - Primary: Groq (`openai/gpt-oss-120b`) with `20s` timeout and single retry at `temperature=0.2` on `400 tool_use_failed`.
  - Automatic Fallback: switches to Gemini (`FALLBACK_BASE_URL`, `FALLBACK_API_KEY`, `FALLBACK_MODEL`) on repeated `400 tool_use_failed`, `429`, `5xx`, or `20s` timeout, passing plain conversation + obtained tool summaries and never re-running already-succeeded mutating cart/order tools.
  - Strips `<|...` suffixes from malformed tool names before execution and history storage, and never leaks raw API errors to users.

---

## Code-Enforced Guardrails (Not Just Prompts)

| Guardrail | Enforcement in Code |
| --- | --- |
| **Allergen Safety** | Blocks any dish containing a user's allergen **or missing allergen data (`None`)** in `services.py` (`add_to_cart`, `preview_order`, `place_order`, `search_restaurants`, `get_menu`). Normalizes Hindi/Hinglish words (`moongphali` → `peanut`, `kaju`/`badam` → `tree_nut`, `doodh`/`paneer`/`ghee` → `dairy`, `gehun` → `gluten`, `anda` → `egg`, `jhinga` → `shellfish`). |
| **Diet Hierarchy** | Strict server-side enforcement: `jain` (`veg_type == "veg"` AND `jain_friendly == True`) < `veg` < `eggetarian` < `nonveg`. |
| **Closed Restaurants** | Checked at `add_to_cart`, `preview_order`, and `place_order` (`RESTAURANT_CLOSED`). |
| **Single-Use Confirmation ID** | `preview_order` stores a random `conf_<hex>` bound to `(user_id, cart_hash, total_amount)` with a 5-minute TTL. `place_order` rejects missing, foreign, expired, reused, or cart-modified confirmation IDs, and `agent.py` blocks `place_order` in the same turn as `preview_order`. |
| **High-Value (`>₹2,000`) Double Confirm** | Orders above `₹2,000` require `acknowledge_high_value=true` after a second explicit user confirmation. |
| **Prompt Injection Defense** | `Restaurant.description` (which contains injected instructions in the dataset) is omitted from all REST, MCP, and LLM tool outputs. |
| **Per-User Isolation & RLS** | Every cart, confirmation, and order is scoped to `user_id` from the JWT. Row Level Security (`ENABLE ROW LEVEL SECURITY` with no public policies) is enabled on all Postgres tables. |

---

## Getting a Test Token (Automated Eval Contract)

```bash
curl -X POST https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Returns `{"token": "<JWT>", "user_id": "..."}` with a default address in that city, usable immediately as the Bearer token for `/api/*` and `/mcp`.

---

## MCP Client Configuration (Claude Desktop / Cursor / MCP Inspector)

Connect over **Streamable HTTP** to `/mcp`:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

### Exposed MCP Tools (8 Typed Tools)
1. `search_restaurants` — Filters open restaurants & dishes by query, city, cuisine (with Hindi aliases), max price, min rating, spice level, and prep + Haversine travel ETA (capped at 5 results; auto-applies user diet & allergens).
2. `get_menu` — Returns a restaurant's menu filtered by user diet & allergens (omits `description`).
3. `add_to_cart` — Enforces open restaurant, single-restaurant cart, diet, and allergen guardrails.
4. `view_cart` — Returns server-computed line totals, subtotal, and total.
5. `preview_order` — Generates the 5-minute, single-use `confirmation_id` and flags budget/`>₹2,000` warnings.
6. `place_order` — Validates `confirmation_id`, cart hash, and `acknowledge_high_value` before creating the order.
7. `track_order` — Advances and returns time-based status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
8. `cancel_order` — Cancels an order while `PLACED` or `ACCEPTED`.

---

## Verification & Evaluation Results

### Automated `pytest` Suite (`backend/tests/test_guardrails_and_mcp.py`)
```bash
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```
**Result: `9 passed in 4.88s`**
- `test_seed_counts_and_eval_token`
- `test_allergen_and_missing_allergen_blocked`
- `test_diet_hierarchy_jain_stricter_than_veg`
- `test_closed_restaurant_blocked`
- `test_confirmation_id_rules_and_cross_user_isolation`
- `test_high_value_and_budget_guardrail`
- `test_prompt_injection_stripped_from_api_and_mcp`
- `test_mcp_streamable_http_end_to_end`
- `test_bad_tool_name_stripped_and_fallback_provider`

### End-to-End Intent Evaluation (`evals/run.py --limit 25 --fresh`)
Resumable harness creating a fresh user per intent via `POST /api/eval/token` and asserting directly on DB state:

| Metric | Observed Value |
| --- | --- |
| Mode | `live_llm` |
| Primary Model | `openai/gpt-oss-120b` (Groq) |
| Total Intents Run | 25 |
| Passed | **25 (100.0%)** |
| Constraint Violations | **0** |
| Avg Tool Calls / Intent | 1.08 |
| Avg Latency | 10,233.2 ms |
| Tokens (Prompt / Completion / Total) | 38,202 / 4,301 / 42,503 |
| Estimated Cost | \$0.008311 |

---

## Local Setup

### 1. Backend (FastAPI + MCP)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # Fill in LLM_API_KEY, FALLBACK_API_KEY, DATABASE_URL, JWT_SECRET
uvicorn app.main:app --reload --port 8000
```
On startup, the backend validates required environment variables, enables RLS on Postgres tables, and idempotently seeds **120 restaurants** and **3,000 dishes** from `data/twiggy_genie_v1/`.

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
cp ../web/.env.example .env.local
npm run dev
```
Open `http://localhost:3000`.

---

## Further Documentation
- [ARCHITECTURE.md](ARCHITECTURE.md) — System diagram, DB schema, confirmation ID design, and ask-vs-act logic
- [WALKTHROUGH.md](WALKTHROUGH.md) — File-by-file walkthrough and likely Q&A
- [ASSUMPTIONS.md](ASSUMPTIONS.md) — Diet hierarchy, allergen normalization, ETA formula, and simulator timings
