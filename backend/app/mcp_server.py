from typing import Optional

from fastapi import HTTPException
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import BaseModel

from .auth import get_user_from_token
from .database import SessionLocal
from .models import User
from . import services
from .schemas import (
    CartOut,
    MenuOut,
    OrderOut,
    PreviewOrderOut,
    RestaurantSummaryOut,
)


class SearchRestaurantsOutput(BaseModel):
    city: str
    count: int
    restaurants: list[RestaurantSummaryOut]


def _extract_bearer_token(ctx: Context) -> str:
    headers = ctx.headers or {}
    auth_header = headers.get("authorization") or headers.get("Authorization") or ""
    if not auth_header.lower().startswith("bearer "):
        raise ValueError("[UNAUTHORIZED] Missing Authorization: Bearer <token> header.")
    return auth_header.split(" ", 1)[1].strip()


def _resolve_user(ctx: Context, db) -> User:
    token = _extract_bearer_token(ctx)
    try:
        return get_user_from_token(token, db)
    except HTTPException as exc:
        raise ValueError(f"[UNAUTHORIZED] {exc.detail}") from exc


mcp = MCPServer(
    name="Twiggy Genie MCP",
    instructions=(
        "Twiggy Genie food ordering MCP server. "
        "All diet, allergen, closed-restaurant, budget, and confirmation-id guardrails are enforced server-side. "
        "Never place an order without first calling preview_order and getting explicit user confirmation."
    ),
)


@mcp.tool(
    description=(
        "Search open restaurants and matching dishes in the user's city (or specified city). "
        "Automatically applies the authenticated user's diet and allergen restrictions. "
        "Supports filtering by query, cuisine, max_price, min_rating, min_spice, max_spice, and max_eta_minutes."
    )
)
def search_restaurants(
    ctx: Context,
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    max_price: Optional[int] = None,
    min_rating: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_spice: Optional[int] = None,
    max_eta_minutes: Optional[int] = None,
    veg_only: Optional[bool] = None,
    only_open: bool = True,
    limit: int = 5,
) -> SearchRestaurantsOutput:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        results = services.search_restaurants(
            db=db,
            user=user,
            query=query,
            city=city,
            cuisine=cuisine,
            max_price=max_price,
            min_rating=min_rating,
            min_spice=min_spice,
            max_spice=max_spice,
            max_eta_minutes=max_eta_minutes,
            veg_only=veg_only,
            only_open=only_open,
            limit=limit,
        )
        return SearchRestaurantsOutput(
            city=city or user.city,
            count=len(results),
            restaurants=results,
        )
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(
    description=(
        "Get the menu for a restaurant by restaurant_id (e.g. R001). "
        "Automatically filters out dishes that violate the authenticated user's diet or contain their allergens."
    )
)
def get_menu(ctx: Context, restaurant_id: str) -> MenuOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.get_menu(db, user, restaurant_id, apply_profile_filters=True)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(
    description=(
        "Add a dish (e.g. D0001) to the authenticated user's cart. "
        "Blocks closed restaurants, diet violations, and allergen conflicts."
    )
)
def add_to_cart(
    ctx: Context,
    dish_id: str,
    quantity: int = 1,
    replace_cart: bool = False,
) -> CartOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.add_to_cart(db, user, dish_id, quantity=quantity, replace_cart=replace_cart)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(description="View the authenticated user's current cart with server-computed prices and total.")
def view_cart(ctx: Context) -> CartOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.view_cart(db, user)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(
    description=(
        "Preview the current cart and generate a single-use, 5-minute confirmation_id bound to the user, cart hash, and total. "
        "Always call this and show the summary to the user before calling place_order."
    )
)
def preview_order(ctx: Context) -> PreviewOrderOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.preview_order(db, user)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(
    description=(
        "Place an order using a valid, unexpired confirmation_id from preview_order. "
        "If total_amount > 2000 INR, acknowledge_high_value must be true after explicit second user confirmation."
    )
)
def place_order(
    ctx: Context,
    confirmation_id: str,
    acknowledge_high_value: bool = False,
) -> OrderOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.place_order(db, user, confirmation_id, acknowledge_high_value=acknowledge_high_value)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(description="Track the live status of an order belonging to the authenticated user.")
def track_order(ctx: Context, order_id: str) -> OrderOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.track_order(db, user, order_id)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


@mcp.tool(description="Cancel an order belonging to the authenticated user (allowed while PLACED or ACCEPTED).")
def cancel_order(ctx: Context, order_id: str) -> OrderOut:
    db = SessionLocal()
    try:
        user = _resolve_user(ctx, db)
        return services.cancel_order(db, user, order_id)
    except services.ServiceError as exc:
        raise ValueError(f"[{exc.code}] {exc.message}") from exc
    finally:
        db.close()


def create_mcp_asgi_app():
    return mcp.streamable_http_app(
        streamable_http_path="/",
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
