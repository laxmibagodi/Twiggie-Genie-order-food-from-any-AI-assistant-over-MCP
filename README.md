# 🧞 Twiggy Genie: an AI ordering system over MCP

**Hungry? Just say it.**

Twiggy Genie is an agentic AI system that takes a craving said in everyday language (`"kuch teekha under ₹300, no peanuts"`) and turns it into a safe, confirmed, and trackable food order. An LLM agent understands intent and calls typed tools over the Model Context Protocol, so the same ordering brain serves Twiggy's own voice-enabled chat and external assistants such as Claude and Cursor. The model handles the conversation; server-side code has the final say on safety and money.

**Live app:** https://twiggygenie-two.vercel.app/ · **API:** https://twiggie-genie-order-food-from-any-ai-libl.onrender.com · **MCP:** `/mcp` (Streamable HTTP) · [Health](https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/health)

> Free hosting: the first request may take about a minute.

Seeded with **120 restaurants** and **3,000 dishes** across **Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune**.

---

## Why it is an AI system, not just a web app

- **Agent with tool calling:** the LLM plans, calls typed MCP tools, handles multi-turn edits, and asks a clarifying question when a request is ambiguous.
- **One brain, any client:** Genie and external assistants share the same tools and business rules.
- **The model proposes, code decides:** allergen, diet, price, and confirmation rules never depend on the prompt.
- **Resilient:** Groq `openai/gpt-oss-120b` first, Gemini as automatic fallback, without repeating cart or order actions that already succeeded.
- **Multilingual and voice:** English, Hindi, and Hinglish, with speech in and out (`en-IN` / `hi-IN`).
- **Evaluated:** an agent eval that checks database state, not reply text.

---

## Built to be trusted with an order

- **Your data stays yours.** Passwords are hashed with `bcrypt`, every request is tied to a signed token, and carts, orders, and confirmations are scoped to one user, with row level security enabled on the database.
- **Commerce that behaves like the real thing.** Search understands cuisine, veg preference, price, rating, and delivery time (prep plus distance). Orders move from placed to delivered, and closed kitchens don't take orders.
- **Any assistant can order.** Eight typed MCP tools, each acting only for the token's owner. Claude, Cursor, or MCP Inspector follow the same preview-then-place flow as Genie.
- **Conversation, not forms.** Say `"make it two"` or swap a dish mid-chat. Genie asks when a request is ambiguous, shows the cart, and waits for your `yes`.
- **Safety the model can't talk its way around.** Allergen, diet, high-value, and confirmation rules run on the server, and text hidden in restaurant data never reaches the model.
- **Measured and documented.** A resumable eval checks what actually landed in the database, tests cover the risky paths, and the design decisions are written down.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| AI agent | Tool-calling loop on Groq `openai/gpt-oss-120b`, Gemini fallback |
| Protocol | Model Context Protocol, official Python SDK, Streamable HTTP |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy |
| Database | Supabase PostgreSQL with row level security (SQLite locally) |
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Voice | Web Speech API (English, Hindi) |
| Auth | `bcrypt`, JWT bearer tokens |
| Quality | `pytest`, custom agent eval harness |
| Deployment | Vercel (web), Render (API and MCP) |

---

## Screens

| Landing | Sign up / Log in |
| --- | --- |
| ![Landing](docs/screenshots/01-landing.png) | ![Auth](docs/screenshots/02-auth.png) |

| Food profile | Chat and live cart |
| --- | --- |
| ![Profile](docs/screenshots/03-profile.png) | ![Chat](docs/screenshots/04-chat-and-cart.png) |

| Confirm order | Live tracking |
| --- | --- |
| ![Confirm](docs/screenshots/05-confirm-modal.png) | ![Tracking](docs/screenshots/06-live-tracking.png) |

**Order history and Connect MCP**
![History](docs/screenshots/07-history-and-mcp.png)

---

## Architecture

```mermaid
flowchart LR
  U[User] --> W[Next.js Genie UI]
  W --> A[Agent: Groq, Gemini fallback]
  X[Claude / Cursor / Inspector] --> M[MCP server /mcp]
  A --> S[Service layer and guardrails]
  M --> S
  R[REST API] --> S
  S --> D[(Supabase Postgres)]
```

---

## Guardrails in code

| Risk | Enforcement |
| --- | --- |
| **Allergens** | Dishes with the user's allergen, or missing allergen data, are blocked at search, menu, cart, preview, and order. Hindi words are normalised (`moongphali` → `peanut`). |
| **Diet** | Server-side hierarchy, Jain strictest (`jain` < `veg` < `eggetarian` < `nonveg`). |
| **Closed restaurant** | Rejected at cart, preview, and order. |
| **Unconfirmed order** | `conf_` id bound to user, cart hash, and total; 5-minute, single use; no preview and place in one turn. |
| **Above ₹2,000** | Second explicit confirmation required (`acknowledge_high_value=true`). |
| **Prompt injection** | Restaurant descriptions are omitted from all tool and API output. |

---

## MCP tools

`search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

---

## Connect over MCP

Get a test token:

```bash
curl -X POST https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Use it in Cursor, Claude Desktop, or MCP Inspector (Streamable HTTP):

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

---

## Evaluation

`python evals/run.py --limit 25 --fresh` (live LLM, fresh user per intent, 25 of the sample intents)

| Metric | Result |
| --- | --- |
| Passed | **25 / 25** |
| Constraint violations | **0** |
| Avg tool calls per intent | 1.08 |
| Avg latency | 10.2 s |
| Tokens (prompt / completion / total) | 38,202 / 4,301 / 42,503 |
| Estimated cost | \$0.0083 |

**Tests:** `9 passed` (`python -m pytest backend/tests -v`), covering allergens, diet, closed restaurants, confirmation ids, user isolation, high value, injection, MCP end to end, and LLM fallback.

---

## Run locally

```bash
cd backend
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env           # LLM_*, FALLBACK_*, DATABASE_URL, JWT_SECRET, ALLOWED_ORIGINS
uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
npm install
cp ../web/.env.example .env.local   # NEXT_PUBLIC_API_URL
npm run dev
```

---

## Docs

[Architecture](ARCHITECTURE.md) · [Walkthrough](WALKTHROUGH.md) · [Assumptions](ASSUMPTIONS.md)
