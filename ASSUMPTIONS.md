# Assumptions — Twiggy Genie

1. **Diet Hierarchy**:
   - `jain` is strictest: only `veg_type == "veg"` AND `jain_friendly == True`.
   - `veg`: only `veg_type == "veg"`.
   - `eggetarian`: `veg_type in ("veg", "egg")`.
   - `nonveg`: `veg_type in ("veg", "egg", "nonveg")`.

2. **Allergens & Hindi/Hinglish Mapping**:
   - Stored as JSON list on dishes and users.
   - If a dish's `allergens` field is `None` / missing, it is treated as unsafe and blocked when the user has any allergen profile (missing data = block).
   - English and Hindi/Hinglish aliases (`peanuts`/`moongphali`/`singdana` → `peanut`, `kaju`/`badam`/`tree nuts` → `tree_nut`, `doodh`/`paneer`/`ghee`/`milk` → `dairy`, `gehun`/`atta`/`wheat` → `gluten`, `anda`/`eggs` → `egg`, `jhinga`/`prawn` → `shellfish`) are normalized at profile creation and check time.

3. **Cuisines**:
   - Only the 8 cuisines present in `restaurants.json` (`Biryani`, `Chinese`, `Desserts`, `Healthy`, `North Indian`, `Seafood`, `South Indian`, `Street Food`) are valid; Hindi/Hinglish words (`mithai` → `Desserts`, `dosa` → `South Indian`, `chaat` → `Street Food`, etc.) map to those values, and unknown cuisines return `[]`.

4. **Delivery ETA**:
   - City center coordinates are used as default user coordinates for `POST /api/eval/token`, `GET /api/featured`, and when a user provides a city without explicit lat/lng.
   - Travel time = `max(5, round(haversine_km * 3.0))` minutes, and `eta_minutes = dish.prep_minutes + travel_minutes`.

5. **Order Lifecycle Simulator**:
   - Time-based progression computed/persisted on read (`track_order` / `GET /api/orders/{id}`):
     - `0–15s`: `PLACED`
     - `15–45s`: `ACCEPTED`
     - `45–90s`: `PREPARING`
     - `90–150s`: `OUT_FOR_DELIVERY`
     - `150s+`: `DELIVERED`
   - `cancel_order` is allowed while status is `PLACED` or `ACCEPTED`.

6. **Confirmation & High-Value Guardrail**:
   - `preview_order` generates a random `conf_<hex>` `confirmation_id` stored in DB bound to `(user_id, cart_hash, total_amount)` with a 5-minute TTL and `used=False`.
   - `place_order` requires a valid, unexpired, unused `confirmation_id` matching the current user and current cart hash/total.
   - If `total_amount > 2000` (₹2,000), `place_order` requires `acknowledge_high_value=True` after a second explicit confirmation.

7. **Prompt Injection Defense**:
   - Restaurant `description` fields are never returned in MCP tool outputs or REST responses, nor fed into the LLM prompt.

8. **Database & Auth**:
   - Custom `bcrypt` + `PyJWT` auth is used; Supabase is used strictly as the PostgreSQL database via session pooler with Row Level Security enabled on all tables and no public policies.
