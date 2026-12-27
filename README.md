# Twiggy Genie — Order Food from Any AI Assistant over MCP

Twiggy Genie is an end-to-end food ordering platform exposing a **FastAPI commerce backend**, a **Streamable HTTP MCP server (`/mcp`)** authenticated per user, and **Genie**, a Dark Saffron **Next.js** web agent with streaming tool traces, live cart, order confirmation cards, and live order tracking.

---

## Live Links (Deployment Targets)

- **Web App (Vercel)**: `<set after Vercel deploy>`
- **API & MCP Server (Render)**: `<set after Render deploy>`
- **MCP Endpoint**: `<RENDER_URL>/mcp`

---

## Quick Start (Local)

### 1. Backend (FastAPI + MCP)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp ../.env.example ../.env   # Add your LLM_API_KEY
uvicorn app.main:app --reload --port 8000
```
On startup, the backend automatically creates tables and idempotently seeds **120 restaurants** and **3,000 dishes** from `data/twiggy_genie_v1/`.

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Run Tests (`pytest`)
```bash
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```
Verified locally: **8 passed in 12.86s** (seed & eval token, allergen & missing-allergen block, Jain/veg diet hierarchy, closed restaurant block, confirmation ID rules & cross-user isolation, >₹2,000 & budget guardrails, prompt injection stripping, and `/mcp` Streamable HTTP end-to-end).

---

## Getting a Test Token

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```
Returns `{"token": "<JWT>", "user_id": "..."}`. Use `Authorization: Bearer <JWT>` for both REST and `/mcp`.

---

## MCP Client Configuration (Claude Desktop / Cursor / MCP Inspector)

Connect to the Streamable HTTP endpoint at `/mcp` with your Bearer token:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:8000/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_TOKEN>"
      }
    }
  }
}
```

### Exposed MCP Tools
- `search_restaurants` — Filters by query, city, cuisine, price, rating, spice, ETA; enforces user diet & allergens.
- `get_menu` — Returns restaurant menu filtered by user diet & allergens (omits `description` to block prompt injections).
- `add_to_cart` — Enforces open restaurant, diet, allergen (missing data = block), and single-restaurant cart.
- `view_cart` — Returns server-computed prices and totals.
- `preview_order` — Creates a random, DB-stored, 5-minute, single-use `confirmation_id` bound to `(user_id, cart_hash, total_amount)`.
- `place_order` — Requires valid `confirmation_id` and `acknowledge_high_value=true` when total > ₹2,000.
- `track_order` — Time-based lifecycle (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- `cancel_order` — Cancels while `PLACED` or `ACCEPTED`.

---

## Evaluation (`evals/run.py`)

Run all 40 sample intents with a fresh user per intent:
```bash
# Set LLM_API_KEY in .env first for live LLM evaluation
backend\.venv\Scripts\python.exe evals\run.py --limit 40
```

### Observed Live Run (`evals/run.py --limit 25 --fresh`)
| Metric | Value |
| --- | --- |
| Mode | `live_llm` |
| Model | `openai/gpt-oss-120b` |
| Total Intents | 25 |
| Passed | 25 (100.0%) |
| Constraint Violations | 0 |
| Avg Tool Calls | 1.08 |
| Avg Latency | 10,233.2 ms |
| Prompt / Completion / Total Tokens | 38,202 / 4,301 / 42,503 |
| Estimated Cost | \$0.008311 |

---

## Docs
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [WALKTHROUGH.md](WALKTHROUGH.md)
- [ASSUMPTIONS.md](ASSUMPTIONS.md)
