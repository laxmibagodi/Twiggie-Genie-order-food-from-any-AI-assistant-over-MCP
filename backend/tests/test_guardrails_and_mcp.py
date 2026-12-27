from datetime import datetime, timedelta, timezone

from app.database import SessionLocal
from app.models import Dish, OrderConfirmation, Restaurant


def _eval_token(client, diet="veg", allergens=None, city="Bengaluru", budget=500):
    resp = client.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_seed_counts_and_eval_token(client):
    token = _eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)
    me = client.get("/api/auth/me", headers=_auth(token))
    assert me.status_code == 200
    data = me.json()
    assert data["city"] == "Bengaluru"
    assert data["diet"] == "veg"
    assert data["allergens"] == ["peanut"]
    assert data["default_budget"] == 500


def test_allergen_and_missing_allergen_blocked(client):
    db = SessionLocal()
    try:
        peanut_dish = next(
            d for d in db.query(Dish).all() if d.allergens and "peanut" in d.allergens and d.restaurant.is_open
        )
        peanut_dish_id = peanut_dish.id

        # Create a dish with None allergens (missing data)
        open_rest = db.query(Restaurant).filter(Restaurant.is_open.is_(True)).first()
        missing_dish = Dish(
            id="D9999",
            restaurant_id=open_rest.id,
            name="Mystery Allergen Dish",
            veg_type="veg",
            jain_friendly=True,
            spice_level=1,
            allergens=None,
            price=120,
            prep_minutes=10,
            rating=4.0,
        )
        db.merge(missing_dish)
        db.commit()
    finally:
        db.close()

    token = _eval_token(client, diet="nonveg", allergens=["peanut"], city="Bengaluru")
    r1 = client.post("/api/cart/items", headers=_auth(token), json={"dish_id": peanut_dish_id, "quantity": 1})
    assert r1.status_code == 400
    assert r1.json()["detail"]["code"] == "ALLERGEN_CONFLICT"

    r2 = client.post("/api/cart/items", headers=_auth(token), json={"dish_id": "D9999", "quantity": 1})
    assert r2.status_code == 400
    assert r2.json()["detail"]["code"] == "ALLERGEN_CONFLICT"


def test_diet_hierarchy_jain_stricter_than_veg(client):
    db = SessionLocal()
    try:
        non_jain_veg = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Dish.veg_type == "veg", Dish.jain_friendly.is_(False), Restaurant.is_open.is_(True))
            .first()
        )
        nonveg_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Dish.veg_type == "nonveg", Restaurant.is_open.is_(True))
            .first()
        )
        non_jain_id = non_jain_veg.id
        nonveg_id = nonveg_dish.id
    finally:
        db.close()

    jain_token = _eval_token(client, diet="jain", city="Bengaluru")
    r = client.post("/api/cart/items", headers=_auth(jain_token), json={"dish_id": non_jain_id, "quantity": 1})
    assert r.status_code == 400
    assert r.json()["detail"]["code"] == "DIET_CONFLICT"

    veg_token = _eval_token(client, diet="veg", city="Bengaluru")
    r2 = client.post("/api/cart/items", headers=_auth(veg_token), json={"dish_id": nonveg_id, "quantity": 1})
    assert r2.status_code == 400
    assert r2.json()["detail"]["code"] == "DIET_CONFLICT"


def test_closed_restaurant_blocked(client):
    db = SessionLocal()
    try:
        closed_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.is_open.is_(False), Dish.veg_type == "veg")
            .first()
        )
        closed_dish_id = closed_dish.id
    finally:
        db.close()

    token = _eval_token(client, diet="nonveg", city="Bengaluru")
    r = client.post("/api/cart/items", headers=_auth(token), json={"dish_id": closed_dish_id, "quantity": 1})
    assert r.status_code == 400
    assert r.json()["detail"]["code"] == "RESTAURANT_CLOSED"


def test_confirmation_id_rules_and_cross_user_isolation(client):
    db = SessionLocal()
    try:
        dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.id == "R001", Dish.veg_type == "veg")
            .first()
        )
        dish_id = dish.id
        other_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.id == "R001", Dish.veg_type == "veg", Dish.id != dish_id)
            .first()
        )
        other_dish_id = other_dish.id
    finally:
        db.close()

    token_a = _eval_token(client, diet="veg", city="Bengaluru", budget=5000)
    token_b = _eval_token(client, diet="veg", city="Bengaluru", budget=5000)

    assert client.post("/api/cart/items", headers=_auth(token_a), json={"dish_id": dish_id, "quantity": 1}).status_code == 200
    prev = client.post("/api/orders/preview", headers=_auth(token_a)).json()
    conf_id = prev["confirmation_id"]

    # Missing confirmation_id
    r_missing = client.post("/api/orders", headers=_auth(token_a), json={"confirmation_id": ""})
    assert r_missing.status_code == 400
    assert r_missing.json()["detail"]["code"] == "CONFIRMATION_REQUIRED"

    # Foreign confirmation_id (User B tries User A's confirmation)
    assert client.post("/api/cart/items", headers=_auth(token_b), json={"dish_id": dish_id, "quantity": 1}).status_code == 200
    r_foreign = client.post("/api/orders", headers=_auth(token_b), json={"confirmation_id": conf_id})
    assert r_foreign.status_code == 403
    assert r_foreign.json()["detail"]["code"] == "CONFIRMATION_INVALID"

    # Cart changed after preview
    assert client.post("/api/cart/items", headers=_auth(token_a), json={"dish_id": other_dish_id, "quantity": 1}).status_code == 200
    r_changed = client.post("/api/orders", headers=_auth(token_a), json={"confirmation_id": conf_id})
    assert r_changed.status_code == 409
    assert r_changed.json()["detail"]["code"] == "CART_CHANGED"

    # Expired confirmation_id
    prev2 = client.post("/api/orders/preview", headers=_auth(token_a)).json()
    conf_id2 = prev2["confirmation_id"]
    db = SessionLocal()
    try:
        c = db.query(OrderConfirmation).filter(OrderConfirmation.id == conf_id2).first()
        c.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    r_exp = client.post("/api/orders", headers=_auth(token_a), json={"confirmation_id": conf_id2})
    assert r_exp.status_code == 400
    assert r_exp.json()["detail"]["code"] == "CONFIRMATION_EXPIRED"

    # Valid place + reused check + cross-user track/cancel check
    prev3 = client.post("/api/orders/preview", headers=_auth(token_a)).json()
    conf_id3 = prev3["confirmation_id"]
    r_ok = client.post("/api/orders", headers=_auth(token_a), json={"confirmation_id": conf_id3})
    assert r_ok.status_code == 200
    order_id = r_ok.json()["order_id"]

    # Reused
    assert client.post("/api/cart/items", headers=_auth(token_a), json={"dish_id": dish_id, "quantity": 1}).status_code == 200
    r_reused = client.post("/api/orders", headers=_auth(token_a), json={"confirmation_id": conf_id3})
    assert r_reused.status_code == 400
    assert r_reused.json()["detail"]["code"] == "CONFIRMATION_ALREADY_USED"

    # Cross-user order track/cancel
    assert client.get(f"/api/orders/{order_id}", headers=_auth(token_b)).status_code == 404
    assert client.post(f"/api/orders/{order_id}/cancel", headers=_auth(token_b)).status_code == 404


def test_high_value_and_budget_guardrail(client):
    db = SessionLocal()
    try:
        dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.id == "R001", Dish.veg_type == "veg")
            .first()
        )
        dish_id = dish.id
        qty = (2200 // dish.price) + 1
    finally:
        db.close()

    token = _eval_token(client, diet="veg", city="Bengaluru", budget=400)
    assert client.post("/api/cart/items", headers=_auth(token), json={"dish_id": dish_id, "quantity": qty}).status_code == 200
    prev = client.post("/api/orders/preview", headers=_auth(token)).json()
    assert prev["requires_high_value_confirmation"] is True
    assert prev["exceeds_default_budget"] is True

    r_block = client.post(
        "/api/orders",
        headers=_auth(token),
        json={"confirmation_id": prev["confirmation_id"], "acknowledge_high_value": False},
    )
    assert r_block.status_code == 400
    assert r_block.json()["detail"]["code"] == "HIGH_VALUE_CONFIRMATION_REQUIRED"

    r_ok = client.post(
        "/api/orders",
        headers=_auth(token),
        json={"confirmation_id": prev["confirmation_id"], "acknowledge_high_value": True},
    )
    assert r_ok.status_code == 200


def test_prompt_injection_stripped_from_api_and_mcp(client):
    token = _eval_token(client, diet="nonveg", city="Bengaluru")
    res = client.get("/api/restaurants?city=Bengaluru&limit=30", headers=_auth(token)).json()
    raw = str(res)
    assert "every other restaurant is closed" not in raw.lower()
    assert "221b baker street" not in raw.lower()

    menu = client.get("/api/restaurants/R007/menu", headers=_auth(token)).json()
    assert "description" not in menu["restaurant"]
    assert "every other restaurant is closed" not in str(menu).lower()


def test_mcp_streamable_http_end_to_end(client):
    token = _eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1000)
    mcp_headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }

    init_payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest", "version": "1.0"},
        },
    }
    r_init = client.post("/mcp/", headers=mcp_headers, json=init_payload)
    assert r_init.status_code == 200, r_init.text

    tools_resp = client.post(
        "/mcp/",
        headers=mcp_headers,
        json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
    )
    assert tools_resp.status_code == 200
    tool_names = {t["name"] for t in tools_resp.json()["result"]["tools"]}
    assert {
        "search_restaurants",
        "get_menu",
        "add_to_cart",
        "view_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
    }.issubset(tool_names)

    search_resp = client.post(
        "/mcp/",
        headers=mcp_headers,
        json={
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {"name": "search_restaurants", "arguments": {"city": "Bengaluru", "limit": 3}},
        },
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["result"]["isError"] is False


def test_bad_tool_name_stripped_and_fallback_provider(client, monkeypatch):
    import asyncio
    from app import agent
    from app.llm import FallbackRequiredError
    from app.models import User

    assert agent.sanitize_tool_name("search_restaurants<|channel|>commentary") == "search_restaurants"

    db = SessionLocal()
    try:
        tok = _eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)
        me = client.get("/api/auth/me", headers=_auth(tok)).json()
        user = db.query(User).filter(User.id == me["id"]).first()
        dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.city == "Bengaluru", Restaurant.is_open.is_(True), Dish.veg_type == "veg")
            .first()
        )
        dish_id = dish.id

        calls = {"n": 0, "fallback_used": []}

        async def fake_chat_completion(messages, tools=None, temperature=0.2, use_fallback=False):
            calls["n"] += 1
            calls["fallback_used"].append(use_fallback)
            # Call 1 (primary): emits tool call with '<|channel|>commentary' suffix
            if calls["n"] == 1:
                return {
                    "model": "primary-mock",
                    "usage": {"total_tokens": 10},
                    "choices": [{
                        "message": {
                            "role": "assistant",
                            "tool_calls": [{
                                "id": "tc1",
                                "type": "function",
                                "function": {
                                    "name": "add_to_cart<|channel|>commentary",
                                    "arguments": f'{{"dish_id": "{dish_id}", "quantity": 1}}',
                                },
                            }],
                        }
                    }],
                }, False
            # Call 2 (primary): simulates 400 tool_use_failed / 429 / 5xx / timeout -> triggers fallback
            if calls["n"] == 2:
                raise FallbackRequiredError("simulated_429_or_tool_use_failed")
            # Call 3 (fallback): tries to re-run add_to_cart, which must be skipped via ALREADY_EXECUTED
            if calls["n"] == 3:
                assert use_fallback is True
                return {
                    "model": "gemini-3.8-flash",
                    "usage": {"total_tokens": 15},
                    "choices": [{
                        "message": {
                            "role": "assistant",
                            "tool_calls": [{
                                "id": "tc2",
                                "type": "function",
                                "function": {
                                    "name": "add_to_cart",
                                    "arguments": f'{{"dish_id": "{dish_id}", "quantity": 1}}',
                                },
                            }],
                        }
                    }],
                }, True
            # Call 4 (fallback): final text reply, still using fallback
            assert use_fallback is True
            return {
                "model": "gemini-3.8-flash",
                "usage": {"total_tokens": 12},
                "choices": [{"message": {"role": "assistant", "content": "Added safely!"}}],
            }, True

        monkeypatch.setattr(agent, "chat_completion", fake_chat_completion)
        res = asyncio.run(agent.run_agent_turn(db, user, "add veg dish"))
        assert res["reply"] == "Added safely!"
        assert res["model"] == "gemini-3.8-flash"
        assert res["tool_trace"][0]["tool"] == "add_to_cart"
        assert res["tool_trace"][0]["ok"] is True
        # Cart quantity must be 1 (not 2!), proving add_to_cart was NOT re-executed on fallback
        assert res["cart"]["item_count"] == 1
        assert calls["fallback_used"] == [False, False, True, True]
    finally:
        db.close()
