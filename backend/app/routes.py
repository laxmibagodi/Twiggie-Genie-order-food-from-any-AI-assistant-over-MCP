import asyncio
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from . import services
from .auth import get_current_user
from .database import SessionLocal, get_db
from .models import User
from .schemas import (
    AddToCartRequest,
    AuthResponse,
    CartOut,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    MenuOut,
    OrderOut,
    PlaceOrderRequest,
    PreviewOrderOut,
    ProfileUpdateRequest,
    RestaurantSummaryOut,
    SignupRequest,
    UpdateCartItemRequest,
    UserProfileOut,
    ChatRequest,
)
from .agent import run_agent_turn

router = APIRouter(prefix="/api")


def _raise_http(exc: services.ServiceError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={"code": exc.code, "message": exc.message},
    )


@router.get("/health")
def health():
    return {"status": "ok", "service": "twiggy-genie"}


@router.get("/meta")
def dataset_meta(db: Session = Depends(get_db)):
    """Return real dataset counts, cities, cuisines, diets, and allergens from the database."""
    from .models import Dish, Restaurant
    from .schemas import DATASET_CUISINES

    restaurants_count = db.query(Restaurant).count()
    dishes_count = db.query(Dish).count()
    cities = sorted({r[0] for r in db.query(Restaurant.city).distinct().all()})
    cuisines = sorted({r[0] for r in db.query(Restaurant.cuisine).distinct().all()}) or list(DATASET_CUISINES)
    allergen_set: set[str] = set()
    for (al,) in db.query(Dish.allergens).all():
        if al:
            allergen_set.update(al)
    return {
        "restaurants_count": restaurants_count,
        "dishes_count": dishes_count,
        "cities": cities,
        "cuisines": cuisines,
        "diets": ["veg", "jain", "eggetarian", "nonveg"],
        "allergens": sorted(allergen_set),
    }


@router.get("/featured")
def featured_dishes(city: str = Query(default="Bengaluru"), db: Session = Depends(get_db)):
    """Public endpoint returning real featured dishes from the seeded dataset with real prep+distance ETA."""
    from .models import Restaurant
    from .schemas import CITY_COORDS, normalize_city

    norm_city = normalize_city(city)
    u_lat, u_lng, _ = CITY_COORDS.get(norm_city.lower(), CITY_COORDS["bengaluru"])

    restaurants = (
        db.query(Restaurant)
        .filter(Restaurant.city.ilike(norm_city), Restaurant.is_open.is_(True))
        .order_by(Restaurant.rating.desc())
        .limit(6)
        .all()
    )
    items = []
    for r in restaurants:
        dist_km = services.haversine_km(u_lat, u_lng, r.lat, r.lng)
        travel_mins = max(5, round(dist_km * 3.0))
        veg_dishes = [d for d in r.dishes if d.veg_type == "veg"]
        pick = veg_dishes[0] if veg_dishes else (r.dishes[0] if r.dishes else None)
        if pick:
            items.append(
                {
                    "id": pick.id,
                    "restaurant_id": r.id,
                    "restaurant_name": r.name,
                    "city": r.city,
                    "cuisine": r.cuisine,
                    "name": pick.name,
                    "veg_type": pick.veg_type,
                    "spice_level": pick.spice_level,
                    "price": pick.price,
                    "prep_minutes": pick.prep_minutes,
                    "eta_minutes": pick.prep_minutes + travel_mins,
                    "rating": pick.rating,
                }
            )
    return items


@router.post("/auth/signup", response_model=AuthResponse)
def signup(req: SignupRequest, db: Session = Depends(get_db)):
    try:
        token, user = services.signup_user(db, req)
        return AuthResponse(token=token, user=user)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.post("/auth/login", response_model=AuthResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    try:
        token, user = services.login_user(db, req)
        return AuthResponse(token=token, user=user)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.get("/auth/me", response_model=UserProfileOut)
def get_me(user: User = Depends(get_current_user)):
    return services._user_to_out(user)


@router.patch("/auth/me", response_model=UserProfileOut)
def update_me(
    req: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.update_profile(db, user, req)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.post("/eval/token", response_model=EvalTokenResponse)
def eval_token(req: EvalTokenRequest, db: Session = Depends(get_db)):
    try:
        token, user_id = services.create_eval_user_token(db, req)
        return EvalTokenResponse(token=token, user_id=user_id)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.get("/restaurants", response_model=list[RestaurantSummaryOut])
def search_restaurants(
    query: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    cuisine: Optional[str] = Query(default=None),
    max_price: Optional[int] = Query(default=None, ge=1),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    min_spice: Optional[int] = Query(default=None, ge=1, le=5),
    max_spice: Optional[int] = Query(default=None, ge=1, le=5),
    max_eta_minutes: Optional[int] = Query(default=None, ge=1),
    veg_only: Optional[bool] = Query(default=None),
    only_open: bool = Query(default=True),
    limit: int = Query(default=10, ge=1, le=30),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return services.search_restaurants(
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


@router.get("/restaurants/{restaurant_id}/menu", response_model=MenuOut)
def get_menu(
    restaurant_id: str,
    apply_profile_filters: bool = Query(default=True),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.get_menu(db, user, restaurant_id, apply_profile_filters=apply_profile_filters)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.get("/cart", response_model=CartOut)
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return services.view_cart(db, user)


@router.post("/cart/items", response_model=CartOut)
def add_cart_item(
    req: AddToCartRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.add_to_cart(db, user, req.dish_id, req.quantity, req.replace_cart)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.patch("/cart/items/{dish_id}", response_model=CartOut)
def update_cart_item(
    dish_id: str,
    req: UpdateCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.update_cart_item(db, user, dish_id, req.quantity)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.delete("/cart", response_model=CartOut)
def delete_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return services.clear_cart(db, user)


@router.post("/orders/preview", response_model=PreviewOrderOut)
def preview_order(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        return services.preview_order(db, user)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.post("/orders", response_model=OrderOut)
def place_order(
    req: PlaceOrderRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.place_order(db, user, req.confirmation_id, req.acknowledge_high_value)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.get("/orders", response_model=list[OrderOut])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return services.list_orders(db, user)


@router.get("/orders/{order_id}", response_model=OrderOut)
def track_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.track_order(db, user, order_id)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.post("/orders/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return services.cancel_order(db, user, order_id)
    except services.ServiceError as exc:
        _raise_http(exc)


@router.get("/orders/{order_id}/stream")
async def stream_order_status(
    order_id: str,
    user: User = Depends(get_current_user),
):
    async def event_gen():
        last_status = None
        for _ in range(45):
            db = SessionLocal()
            try:
                u = db.query(User).filter(User.id == user.id).first()
                order = services.track_order(db, u, order_id)
            except services.ServiceError as exc:
                yield f"event: error\ndata: {json.dumps({'code': exc.code, 'message': exc.message})}\n\n"
                return
            finally:
                db.close()

            if order.status != last_status:
                last_status = order.status
                yield f"event: status\ndata: {order.model_dump_json()}\n\n"
            if order.status in ("DELIVERED", "CANCELLED"):
                return
            await asyncio.sleep(4)

    return StreamingResponse(event_gen(), media_type="text/event-stream")


@router.post("/chat")
async def chat(
    req: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await run_agent_turn(
        db=db,
        user=user,
        user_message=req.message,
        history=req.history,
        pending_high_value_ack=req.pending_high_value_ack,
    )


@router.post("/chat/stream")
async def chat_stream(
    req: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    async def event_gen():
        result = await run_agent_turn(
            db=db,
            user=user,
            user_message=req.message,
            history=req.history,
            pending_high_value_ack=req.pending_high_value_ack,
        )
        for tc in result["tool_trace"]:
            yield f"event: tool\ndata: {json.dumps(tc)}\n\n"
            await asyncio.sleep(0.02)

        reply = result["reply"]
        chunk_size = 24
        for i in range(0, len(reply), chunk_size):
            yield f"event: delta\ndata: {json.dumps({'text': reply[i:i+chunk_size]})}\n\n"
            await asyncio.sleep(0.015)

        yield f"event: done\ndata: {json.dumps(result)}\n\n"

    return StreamingResponse(event_gen(), media_type="text/event-stream")
