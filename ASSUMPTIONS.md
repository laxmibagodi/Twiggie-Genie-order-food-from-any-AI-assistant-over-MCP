# Assumptions — Twiggy Genie

1. **Diet Hierarchy**:
   - `jain` is strictest: only `veg_type == "veg"` AND `jain_friendly == True`.
   - `veg`: only `veg_type == "veg"`.
   - `eggetarian`: `veg_type in ("veg", "egg")`.
   - `nonveg`: `veg_type in ("veg", "egg", "nonveg")`.

2. **Allergens**:
   - Stored as JSON list on dishes and users.
   - If a dish's `allergens` field is `None` / missing, it is treated as unsafe and blocked when the user has any allergen profile (missing data = block).
   - Common allergen aliases (e.g. `peanuts` -> `peanut`, `tree nuts` -> `tree_nut`, `milk` -> `dairy`, `eggs` -> `egg`) are normalized at profile creation and check time.

3. **Delivery ETA**:
   - City center coordinates are used as default user coordinates for `POST /api/eval/token` and when a user provides a city without explicit lat/lng.
   - Travel time = `max(5, round(haversine_km * 3.0))` minutes (assuming ~20 km/h urban delivery speed), and `eta_minutes = dish.prep_minutes + travel_minutes`.

4. **Order Lifecycle Simulator**:
   - Time-based progression computed/persisted on read (`track_order` / `GET /api/orders/{id}`):
     - `0–15s`: `PLACED`
     - `15–45s`: `ACCEPTED`
     - `45–90s`: `PREPARING`
     - `90–150s`: `OUT_FOR_DELIVERY`
     - `150s+`: `DELIVERED`
   - `cancel_order` is allowed while status is `PLACED` or `ACCEPTED`.

5. **Confirmation & High-Value Guardrail**:
   - `preview_order` generates a random 12-char `confirmation_id` stored in DB bound to `(user_id, cart_hash, total_amount)` with a 5-minute TTL and `used=False`.
   - `place_order` requires a valid, unexpired, unused `confirmation_id` matching the current user and current cart hash/total.
   - If `total_amount > 2000` (₹2,000), `place_order` requires `acknowledge_high_value=True` (and the Genie agent enforces a second explicit user confirmation before passing it).

6. **Prompt Injection Defense**:
   - Restaurant `description` fields are never returned in MCP tool outputs (`search_restaurants`, `get_menu`, etc.) or fed into the LLM prompt.

7. **Budget**:
   - Server enforces `user.default_budget` if set (or `max_budget` if provided in tool/request) and flags/blocks exceeding it unless explicitly overridden or within user's stated budget.
