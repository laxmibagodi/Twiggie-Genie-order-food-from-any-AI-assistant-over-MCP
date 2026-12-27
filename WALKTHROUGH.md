# Twiggy Genie — Code Walkthrough

## Backend (`backend/app/`)

- **`config.py`**: Loads environment variables (`DATABASE_URL`, `JWT_SECRET`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `CORS_ORIGINS`) using `pydantic-settings`.
- **`database.py`**: Configures SQLAlchemy engine (SQLite locally, Neon Postgres in production) and `get_db()` session dependency.
- **`models.py`**: SQLAlchemy ORM models for `User`, `Restaurant`, `Dish`, `Cart`, `CartItem`, `OrderConfirmation`, and `Order`.
- **`schemas.py`**: Pydantic request/response schemas and normalization helpers for `diet`, `allergens`, and `city` coordinates.
- **`auth.py`**: `bcrypt` password hashing and `PyJWT` bearer token creation/verification.
- **`seed.py`**: Idempotent seeder loading all 120 restaurants and 3,000 dishes from `data/twiggy_genie_v1/`.
- **`services.py`**: The single source of truth for all business rules and guardrails:
  - Diet hierarchy (`jain` stricter than `veg`, `eggetarian`, `nonveg`).
  - Allergen blocking (including blocking when dish allergen data is `None`).
  - Closed-restaurant checks at `add_to_cart`, `preview_order`, and `place_order`.
  - Server-side price/total computation and Haversine + `prep_minutes` ETA.
  - `preview_order` / `place_order` confirmation ID verification and >₹2,000 high-value guardrail.
  - Time-based order lifecycle simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- **`mcp_server.py`**: Official `mcp` Python SDK (`MCPServer`) exposing all 8 tools over Streamable HTTP at `/mcp`, authenticating the user strictly from the `Authorization: Bearer <token>` header.
- **`llm.py`**: Single OpenAI-compatible async HTTP adapter with exponential backoff retry on HTTP 429.
- **`agent.py`**: Genie tool-calling loop with code-enforced same-turn `place_order` blocking, >₹2,000 double confirmation, and past-order preference memory.
- **`routes.py`**: FastAPI REST endpoints (`/api/auth/*`, `/api/eval/token`, `/api/restaurants*`, `/api/cart*`, `/api/orders*`, `/api/chat*`).
- **`main.py`**: FastAPI entrypoint mounting `/mcp` and running `mcp.session_manager.run()` + DB seeding inside the `lifespan`.

## Frontend (`frontend/src/`)

- **`lib/api.ts`**: Typed fetch wrapper and SSE stream consumer for `/api/chat/stream`.
- **`app/page.tsx`**: Dark Saffron UI featuring Profile/Auth modal, streaming chat with tool-call trace badges, Web Speech API voice input/output, live cart sidebar + mobile bottom sheet, confirmation card, and live order tracking timeline.

## Likely Walkthrough Questions

1. **Why does `confirmation_id` live in code instead of the prompt?**
   Because LLM prompts are probabilistic; storing a DB-backed `confirmation_id` bound to `(user_id, cart_hash, total_amount)` with a 5-minute TTL guarantees an order can never be placed without a valid, unmodified preview.
2. **How do you prevent prompt injections in restaurant descriptions?**
   `Restaurant.description` is stored in the DB for seeding completeness but is never included in `RestaurantSummaryOut`, `MenuOut`, or any MCP tool / LLM context.
3. **How does the agent decide to ask vs. act?**
   The system prompt instructs Genie to ask at most one clarifying question only when intent is ambiguous (e.g. "something nice"), and otherwise immediately search, add safe dishes, and preview the order.
