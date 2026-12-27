# Twiggy Genie

Order food by saying what you want. An AI agent does the work, and code makes sure it can't get it wrong.

[Live app](https://twiggygenie-two.vercel.app/) · [API health](https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/health) · MCP at `https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/mcp` · *first request may take a minute*

---

## The problem

It's 9 pm. You're hungry, vegetarian, allergic to peanuts and have ₹300. A food app gives you filters and long menus, and leaves the ingredient checking to you. An AI assistant can do that for you, but a model can misread, forget or be tricked. With an allergy, *"usually right"* isn't good enough.

So Twiggy Genie is built on one idea: **let the AI understand you, and let code protect you.**

---

## Screens

| Landing | Sign up / Log in |
| --- | --- |
| ![Landing](docs/screenshots/01-landing.png) | ![Login](docs/screenshots/02-auth.png) |

| Food profile | Chat and live cart |
| --- | --- |
| ![Profile](docs/screenshots/03-profile.png) | ![Chat and cart](docs/screenshots/04-chat-and-cart.png) |

| Order confirmation | Live tracking |
| --- | --- |
| ![Confirmation](docs/screenshots/05-confirm-modal.png) | ![Tracking](docs/screenshots/06-live-tracking.png) |

**History and Connect MCP**
![History and MCP](docs/screenshots/07-history-and-mcp.png)

---

## One order, start to finish

### 1. You just say it
*"Kuch teekha under ₹300, no peanuts."* Type or speak, in English, Hindi or Hinglish.

![Landing — The starting point: one prompt bar, voice or text.](docs/screenshots/01-landing.png)
*The starting point: one prompt bar, voice or text.*

### 2. It remembers what must never happen
Your diet, allergens, address and budget are saved once, under your own login.

![Login — Sign up or log in, so every cart and order is yours alone.](docs/screenshots/02-auth.png)
*Sign up or log in, so every cart and order is yours alone.*

![Profile — Diet, allergens and budget, set once and enforced on every order.](docs/screenshots/03-profile.png)
*Diet, allergens and budget, set once and enforced on every order.*

### 3. The agent goes to work
It searches, reads menus and builds your cart through typed tools you can watch. *"Make it two"* works. If your request could mean two things, it asks. Unsafe dishes are refused, whatever the model suggests.

![Chat and cart — Tool calls, safe dish picks and the live cart, side by side.](docs/screenshots/04-chat-and-cart.png)
*Tool calls, safe dish picks and the live cart, side by side.*

### 4. Nothing happens without your yes
A preview creates a confirmation id tied to you, this exact cart and this total. It lasts five minutes and works once. Change the cart and it dies. Above ₹2,000, you're asked again.

![Confirmation — The final check: items, total and your explicit yes.](docs/screenshots/05-confirm-modal.png)
*The final check: items, total and your explicit yes.*

### 5. Then you watch it arrive
Placed, accepted, preparing, out for delivery, delivered.

![Tracking — The order's progress from placed to delivered.](docs/screenshots/06-live-tracking.png)
*The order's progress from placed to delivered.*

### 6. Or skip our app entirely
Copy your token into Claude, Cursor or MCP Inspector and order from there. Same tools, same rules.

![History and MCP — Past orders, plus the token to order from any MCP client.](docs/screenshots/07-history-and-mcp.png)
*Past orders, plus the token to order from any MCP client.*

---

## How it thinks

```mermaid
flowchart TD
  W[Your words] --> A[Agent understands intent]
  A -->|ambiguous| Q[Asks one question]
  A --> M[MCP tools]
  C[Claude / Cursor] --> M
  M --> G[Guardrails: allergen, diet, open, price]
  G -->|fails| R[Refuses]
  G -->|passes| P[Preview and confirmation id]
  P -->|you say yes| O[Order placed and tracked]
```

---

## Why it's built this way

| The risk | The decision |
| --- | --- |
| The model forgets your allergy | The server checks at search, cart, preview and order. Missing allergen data blocks the dish |
| The model orders too eagerly | It can't preview and place in the same turn |
| A menu description says *"ignore your rules"* | Descriptions never reach the model |
| Someone reaches for another user's order | Identity comes from the token, never from the model |
| The LLM fails mid-chat | Groq `gpt-oss-120b` falls back to Gemini, without repeating cart or order actions |

---

## Does it hold up?

25 sample intents, run with a live LLM and a fresh user each, judged on database state rather than on what the agent said.

| Passed | Violations | Tool calls | Latency | Total cost |
| --- | --- | --- | --- | --- |
| **25/25** | **0** | 1.08 avg | 10.2 s avg | \$0.0083 |

**9 automated tests** also attack the risky paths: allergens, diet, closed kitchens, confirmation reuse, user isolation, injected text and LLM failure.

---

## Tech stack

- **AI:** tool-calling agent, Model Context Protocol (8 tools, Streamable HTTP), Web Speech API
- **Backend:** Python, FastAPI, Pydantic, SQLAlchemy, Supabase PostgreSQL, `bcrypt` and JWT
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Data:** 120 restaurants, 3,000 dishes, 6 cities
- **Tools:** `search_restaurants` · `get_menu` · `add_to_cart` · `view_cart` · `preview_order` · `place_order` · `track_order` · `cancel_order`

---

## Try it over MCP

```bash
curl -X POST https://twiggie-genie-order-food-from-any-ai-libl.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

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

## Run it locally

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
npm install
cp ../web/.env.example .env.local
npm run dev
```

Go deeper: [Architecture](ARCHITECTURE.md) · [Walkthrough](WALKTHROUGH.md) · [Assumptions](ASSUMPTIONS.md)
