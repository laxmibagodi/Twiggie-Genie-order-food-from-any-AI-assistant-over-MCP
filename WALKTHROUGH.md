# Twiggy Genie — Code Walkthrough

## Backend (`backend/app/`)

- **`config.py`**: Loads environment variables (`LLM_*`, `FALLBACK_*`, `DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `MCP_SERVER_URL`) via `pydantic-settings` and enforces `validate_required()` on startup.
- **`database.py`**: Configures SQLAlchemy engine (Supabase Postgres session pooler in production, SQLite locally) and enables Row Level Security (`ENABLE ROW LEVEL SECURITY`) on all tables.
- **`models.py`**: SQLAlchemy ORM models for `User`, `Restaurant`, `Dish`, `Cart`, `CartItem`, `OrderConfirmation`, and `Order`.
- **`schemas.py`**: Pydantic schemas and normalization helpers for `diet`, `allergens` (English + Hindi aliases like `moongphali` → `peanut`), `cuisine` (mapped strictly to dataset values), and `city` coordinates.
- **`auth.py`**: `bcrypt` password hashing and `PyJWT` bearer token creation/verification.
- **`seed.py`**: Idempotent seeder loading all 120 restaurants and 3,000 dishes from `data/twiggy_genie_v1/`.
- **`services.py`**: Single source of truth for all business rules and guardrails (diet hierarchy, allergen + missing-data blocking, closed-restaurant checks, Haversine + prep ETA, `confirmation_id` verification, `>₹2,000` high-value check, and order simulator).
- **`mcp_server.py`**: Official `mcp` Python SDK (`MCPServer`) exposing all 8 typed tools over Streamable HTTP at `/mcp`, authenticating strictly from `Authorization: Bearer <token>`.
- **`llm.py`**: Groq primary adapter (`20s` timeout, `400 tool_use_failed` retry at `temperature=0.2`) with automatic `FallbackRequiredError` handoff to Gemini (`FALLBACK_*`).
- **`agent.py`**: Genie tool-calling loop with `<|` tool-name sanitization, Pydantic argument validation + retry, code-blocked same-turn `place_order`, `>₹2,000` double confirmation, and non-repeating fallback state.
- **`routes.py`**: FastAPI REST endpoints (`/api/health`, `/api/meta`, `/api/featured`, `/api/auth/*`, `/api/eval/token`, `/api/restaurants*`, `/api/cart*`, `/api/orders*`, `/api/chat*`).
- **`main.py`**: FastAPI entrypoint running env validation, DB seeding, RLS setup, and `mcp.session_manager.run()` inside `lifespan`.

## Frontend (`frontend/src/`)

- **`lib/api.ts`**: Typed fetch wrapper, `/api/meta` + `/api/featured` clients, and SSE stream consumer for `/api/chat/stream`.
- **`lib/photos.ts`**: Dish-name and cuisine photo matcher (`getDishPhoto`) ensuring vegetarian dishes never display meat photos.
- **`components/TopBar.tsx` & `ConfirmModal.tsx`**: Shared navigation bar and confirmation modal (`>₹2,000` checkbox).
- **App Router Pages**: `/` (Landing), `/auth` (Sign up / Log in), `/profile` (Food profile), `/chat` (Chat, tool traces, allergen block, live cart), `/track` (Live tracking), and `/history` (Order history + Connect MCP).

## Likely Walkthrough Questions

1. **Why does `confirmation_id` live in code instead of the prompt?**
   Because LLM prompts are probabilistic; storing a DB-backed `confirmation_id` bound to `(user_id, cart_hash, total_amount)` with a 5-minute TTL guarantees an order can never be placed without a valid, unmodified preview.
2. **How do you prevent prompt injections in restaurant descriptions?**
   `Restaurant.description` is stored in the DB for seeding completeness but is never included in `RestaurantSummaryOut`, `MenuOut`, or any MCP tool / LLM context.
3. **How does the agent decide to ask vs. act?**
   Genie asks at most one clarifying question only when intent is ambiguous (e.g. `"something nice"`), and otherwise immediately searches, adds safe dishes, and previews the order.
