# Twiggy Genie — Architecture

## System Overview

```mermaid
flowchart LR
  User["User (Web UI / Claude / Cursor / MCP Inspector)"]
  Next["Next.js Web App (Dark Saffron UI)"]
  API["FastAPI REST API (/api/*)"]
  MCP["Twiggy MCP Server (/mcp Streamable HTTP)"]
  Agent["Genie Agent (agent.py + llm.py)"]
  Svc["Single Service Layer + Guardrails (services.py)"]
  DB["PostgreSQL (Neon) / SQLite"]

  User --> Next
  User -->|Bearer JWT| MCP
  Next --> API
  API --> Agent
  Agent --> Svc
  API --> Svc
  MCP --> Svc
  Svc --> DB
```

## Database Schema

- **users**: `id` (UUID), `email`, `name`, `password_hash` (bcrypt), `city`, `address`, `lat`, `lng`, `diet` (`veg` | `jain` | `eggetarian` | `nonveg`), `allergens` (JSON), `default_budget`, `is_eval`.
- **restaurants**: `id` (`R001`..`R120`), `name`, `city`, `cuisine`, `description` (never returned in tool/API outputs), `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band`.
- **dishes**: `id` (`D0001`..`D3000`), `restaurant_id`, `name`, `veg_type`, `jain_friendly`, `spice_level`, `allergens` (JSON, nullable), `price`, `prep_minutes`, `rating`.
- **carts** & **cart_items**: one active cart per user, bound to a single `restaurant_id`.
- **order_confirmations**: `id` (`conf_<hex>`), `user_id`, `cart_hash` (SHA-256 of items & prices), `total_amount`, `expires_at` (5 min TTL), `used` (single-use).
- **orders**: `id` (`ORD-...`), `user_id`, `restaurant_id`, `items_json`, `subtotal`, `delivery_fee`, `total_amount`, `delivery_address`, `status` (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` / `CANCELLED`), `eta_minutes`, `confirmation_id`.

## Why `confirmation_id` Lives in Code & DB

If confirmation were only a prompt instruction ("ask the user before ordering"), a prompt injection or model hallucination could call `place_order` directly or alter quantities silently. Instead:
1. `preview_order` computes a SHA-256 `cart_hash` and `total_amount` on the server and stores a single-use, 5-minute `confirmation_id` bound to `user_id`.
2. `place_order` rejects missing, foreign, expired, or reused confirmation IDs, and rejects if `cart_hash` or `total_amount` changed since preview.
3. In `agent.py`, `place_order` is also **blocked in code** in the same turn as `preview_order`, and orders > ₹2,000 require `acknowledge_high_value=true` after a second explicit user confirmation.

## Ask vs. Act Logic

- **Ask (1 clarifying question)**: When the request is genuinely underspecified (e.g., `"something nice"`, or `"make it two"` with an empty cart).
- **Act immediately**: When cuisine, dish, spice, budget, or restaurant is specified; Genie searches, filters by user diet/allergens, adds safe items, and calls `preview_order` to present the confirmation card.
