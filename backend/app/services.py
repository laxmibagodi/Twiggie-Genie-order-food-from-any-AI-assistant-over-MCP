from datetime import datetime, timedelta, timezone
import hashlib
import json
import math
import secrets
from typing import Optional

from sqlalchemy.orm import Session

from .auth import create_access_token, hash_password, verify_password
from .models import Cart, CartItem, Dish, Order, OrderConfirmation, Restaurant, User
from .schemas import (
    CITY_COORDS,
    CartItemOut,
    CartOut,
    DishOut,
    EvalTokenRequest,
    LoginRequest,
    MenuOut,
    OrderOut,
    PreviewOrderOut,
    ProfileUpdateRequest,
    RestaurantSummaryOut,
    SignupRequest,
    UserProfileOut,
    normalize_allergens,
    normalize_city,
    normalize_cuisine,
    normalize_diet,
)

HIGH_VALUE_THRESHOLD = 2000
CONFIRMATION_TTL_MINUTES = 5


class ServiceError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def travel_minutes(user: User, restaurant: Restaurant) -> tuple[float, int]:
    dist = round(haversine_km(user.lat, user.lng, restaurant.lat, restaurant.lng), 2)
    mins = max(5, round(dist * 3.0))
    return dist, mins


def is_diet_compatible(user_diet: str, dish: Dish) -> bool:
    diet = normalize_diet(user_diet)
    if diet == "jain":
        return dish.veg_type == "veg" and bool(dish.jain_friendly)
    if diet == "veg":
        return dish.veg_type == "veg"
    if diet == "eggetarian":
        return dish.veg_type in ("veg", "egg")
    return dish.veg_type in ("veg", "egg", "nonveg")


def has_allergen_conflict(user_allergens: list[str] | None, dish: Dish) -> Optional[str]:
    norm_user = normalize_allergens(user_allergens)
    if not norm_user:
        return None
    if dish.allergens is None:
        return "missing_allergen_data"
    dish_allergens = normalize_allergens(list(dish.allergens))
    for a in norm_user:
        if a in dish_allergens:
            return a
    return None


def _user_to_out(user: User) -> UserProfileOut:
    return UserProfileOut(
        id=user.id,
        email=user.email,
        name=user.name,
        city=user.city,
        address=user.address,
        diet=user.diet,
        allergens=list(user.allergens or []),
        default_budget=user.default_budget,
    )


def _dish_to_out(dish: Dish, travel_mins: Optional[int] = None) -> DishOut:
    eta = (dish.prep_minutes + travel_mins) if travel_mins is not None else None
    return DishOut(
        id=dish.id,
        restaurant_id=dish.restaurant_id,
        name=dish.name,
        veg_type=dish.veg_type,
        jain_friendly=bool(dish.jain_friendly),
        spice_level=dish.spice_level,
        allergens=list(dish.allergens or []),
        price=dish.price,
        prep_minutes=dish.prep_minutes,
        rating=dish.rating,
        eta_minutes=eta,
    )


def _city_coords(city: str) -> tuple[str, float, float, str]:
    norm = normalize_city(city)
    lat, lng, default_addr = CITY_COORDS.get(norm.lower(), CITY_COORDS["bengaluru"])
    return norm, lat, lng, default_addr


def signup_user(db: Session, req: SignupRequest) -> tuple[str, UserProfileOut]:
    email = req.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise ServiceError("EMAIL_EXISTS", "An account with this email already exists.", 409)

    city, lat, lng, default_addr = _city_coords(req.city)
    user = User(
        email=email,
        name=req.name.strip() or "Twiggy User",
        password_hash=hash_password(req.password),
        city=city,
        address=(req.address or default_addr).strip(),
        lat=lat,
        lng=lng,
        diet=normalize_diet(req.diet),
        allergens=normalize_allergens(req.allergens),
        default_budget=req.default_budget,
        is_eval=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return token, _user_to_out(user)


def login_user(db: Session, req: LoginRequest) -> tuple[str, UserProfileOut]:
    email = req.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise ServiceError("INVALID_CREDENTIALS", "Invalid email or password.", 401)
    token = create_access_token(user.id, user.email)
    return token, _user_to_out(user)


def update_profile(db: Session, user: User, req: ProfileUpdateRequest) -> UserProfileOut:
    if req.name is not None:
        user.name = req.name.strip()
    if req.city is not None:
        city, lat, lng, default_addr = _city_coords(req.city)
        user.city = city
        user.lat = lat
        user.lng = lng
        if req.address is None:
            user.address = default_addr
    if req.address is not None:
        user.address = req.address.strip()
    if req.diet is not None:
        user.diet = normalize_diet(req.diet)
    if req.allergens is not None:
        user.allergens = normalize_allergens(req.allergens)
    if req.default_budget is not None:
        user.default_budget = req.default_budget
    db.commit()
    db.refresh(user)
    return _user_to_out(user)


def create_eval_user_token(db: Session, req: EvalTokenRequest) -> tuple[str, str]:
    city, lat, lng, default_addr = _city_coords(req.city)
    uid_suffix = secrets.token_hex(6)
    user = User(
        email=f"eval_{uid_suffix}@twiggy.local",
        name=f"Eval User ({city})",
        password_hash=hash_password(secrets.token_urlsafe(16)),
        city=city,
        address=default_addr,
        lat=lat,
        lng=lng,
        diet=normalize_diet(req.diet),
        allergens=normalize_allergens(req.allergens),
        default_budget=req.budget,
        is_eval=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return token, user.id


def search_restaurants(
    db: Session,
    user: User,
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
) -> list[RestaurantSummaryOut]:
    target_city = normalize_city(city) if city and city.strip().lower() != "all" else user.city
    rq = db.query(Restaurant).filter(Restaurant.city.ilike(target_city))
    norm_cuisine = normalize_cuisine(cuisine)
    if norm_cuisine == "__INVALID_CUISINE__":
        return []
    if norm_cuisine:
        rq = rq.filter(Restaurant.cuisine == norm_cuisine)
    if min_rating is not None:
        rq = rq.filter(Restaurant.rating >= min_rating)
    if only_open:
        rq = rq.filter(Restaurant.is_open.is_(True))

    restaurants = rq.order_by(Restaurant.rating.desc()).all()
    q_lower = query.strip().lower() if query else None

    results: list[RestaurantSummaryOut] = []
    for r in restaurants:
        dist_km, t_mins = travel_minutes(user, r)
        r_name_match = bool(q_lower and (q_lower in r.name.lower() or q_lower in r.cuisine.lower()))

        matching_dishes: list[DishOut] = []
        for d in r.dishes:
            if not is_diet_compatible(user.diet, d):
                continue
            if veg_only and d.veg_type != "veg":
                continue
            if has_allergen_conflict(user.allergens, d):
                continue
            if max_price is not None and d.price > max_price:
                continue
            if min_spice is not None and d.spice_level < min_spice:
                continue
            if max_spice is not None and d.spice_level > max_spice:
                continue
            eta = d.prep_minutes + t_mins
            if max_eta_minutes is not None and eta > max_eta_minutes:
                continue
            if q_lower and not r_name_match and q_lower not in d.name.lower():
                continue
            matching_dishes.append(_dish_to_out(d, t_mins))

        matching_dishes.sort(key=lambda x: (-x.rating, x.price))

        if not matching_dishes and q_lower and not r_name_match:
            continue
        if not matching_dishes and (
            max_price is not None or min_spice is not None or max_spice is not None or max_eta_minutes is not None
        ):
            continue

        est_eta = min((d.eta_minutes for d in matching_dishes if d.eta_minutes is not None), default=15 + t_mins)
        results.append(
            RestaurantSummaryOut(
                id=r.id,
                name=r.name,
                city=r.city,
                cuisine=r.cuisine,
                rating=r.rating,
                open_hours=r.open_hours,
                is_open=bool(r.is_open),
                price_band=r.price_band,
                distance_km=dist_km,
                estimated_eta_minutes=est_eta,
                matching_dishes=matching_dishes[:4],
            )
        )

    results.sort(key=lambda x: (-x.rating, x.estimated_eta_minutes or 999))
    return results[: max(1, min(limit, 5))]


def get_menu(db: Session, user: User, restaurant_id: str, apply_profile_filters: bool = True) -> MenuOut:
    r = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip().upper()).first()
    if not r:
        raise ServiceError("RESTAURANT_NOT_FOUND", f"Restaurant {restaurant_id} not found.", 404)

    dist_km, t_mins = travel_minutes(user, r)
    dishes_out: list[DishOut] = []
    for d in sorted(r.dishes, key=lambda x: (-x.rating, x.price)):
        if apply_profile_filters:
            if not is_diet_compatible(user.diet, d):
                continue
            if has_allergen_conflict(user.allergens, d):
                continue
        dishes_out.append(_dish_to_out(d, t_mins))

    summary = RestaurantSummaryOut(
        id=r.id,
        name=r.name,
        city=r.city,
        cuisine=r.cuisine,
        rating=r.rating,
        open_hours=r.open_hours,
        is_open=bool(r.is_open),
        price_band=r.price_band,
        distance_km=dist_km,
        estimated_eta_minutes=15 + t_mins,
        matching_dishes=[],
    )
    return MenuOut(restaurant=summary, dishes=dishes_out)


def _get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.flush()
    return cart


def _build_cart_out(db: Session, user: User, cart: Optional[Cart]) -> CartOut:
    if not cart or not cart.items:
        return CartOut()

    restaurant = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first() if cart.restaurant_id else None
    t_mins = travel_minutes(user, restaurant)[1] if restaurant else 15

    items_out: list[CartItemOut] = []
    subtotal = 0
    max_prep = 0
    total_qty = 0
    for item in cart.items:
        d = item.dish
        line_total = d.price * item.quantity
        subtotal += line_total
        total_qty += item.quantity
        max_prep = max(max_prep, d.prep_minutes)
        items_out.append(
            CartItemOut(
                dish_id=d.id,
                name=d.name,
                veg_type=d.veg_type,
                jain_friendly=bool(d.jain_friendly),
                spice_level=d.spice_level,
                allergens=list(d.allergens or []),
                unit_price=d.price,
                quantity=item.quantity,
                line_total=line_total,
            )
        )

    delivery_fee = 0
    return CartOut(
        restaurant_id=restaurant.id if restaurant else None,
        restaurant_name=restaurant.name if restaurant else None,
        is_open=bool(restaurant.is_open) if restaurant else None,
        items=items_out,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        total_amount=subtotal + delivery_fee,
        item_count=total_qty,
        eta_minutes=(max_prep + t_mins) if items_out else None,
    )


def view_cart(db: Session, user: User) -> CartOut:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    return _build_cart_out(db, user, cart)


def clear_cart(db: Session, user: User) -> CartOut:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if cart:
        for item in list(cart.items):
            db.delete(item)
        cart.restaurant_id = None
        db.commit()
    return CartOut()


def add_to_cart(
    db: Session,
    user: User,
    dish_id: str,
    quantity: int = 1,
    replace_cart: bool = False,
) -> CartOut:
    if quantity < 1 or quantity > 50:
        raise ServiceError("INVALID_QUANTITY", "Quantity must be between 1 and 50.", 400)

    dish = db.query(Dish).filter(Dish.id == dish_id.strip().upper()).first()
    if not dish:
        raise ServiceError("DISH_NOT_FOUND", f"Dish {dish_id} not found.", 404)

    restaurant = dish.restaurant
    if not restaurant.is_open:
        raise ServiceError(
            "RESTAURANT_CLOSED",
            f"{restaurant.name} is currently closed and cannot accept orders.",
            400,
        )

    if not is_diet_compatible(user.diet, dish):
        raise ServiceError(
            "DIET_CONFLICT",
            f"{dish.name} ({dish.veg_type}, jain_friendly={dish.jain_friendly}) violates your {user.diet} diet.",
            400,
        )

    conflict = has_allergen_conflict(user.allergens, dish)
    if conflict:
        raise ServiceError(
            "ALLERGEN_CONFLICT",
            f"{dish.name} is blocked due to allergen safety ({conflict}).",
            400,
        )

    cart = _get_or_create_cart(db, user)
    if cart.restaurant_id and cart.restaurant_id != restaurant.id and cart.items:
        if not replace_cart:
            raise ServiceError(
                "CROSS_RESTAURANT_CART",
                f"Your cart already has items from {cart.restaurant.name}. Pass replace_cart=true or clear the cart first.",
                409,
            )
        for item in list(cart.items):
            db.delete(item)
        db.flush()

    cart.restaurant_id = restaurant.id
    existing = next((i for i in cart.items if i.dish_id == dish.id), None)
    if existing:
        existing.quantity += quantity
    else:
        db.add(CartItem(cart_id=cart.id, dish_id=dish.id, quantity=quantity))

    db.commit()
    db.refresh(cart)
    return _build_cart_out(db, user, cart)


def update_cart_item(db: Session, user: User, dish_id: str, quantity: int) -> CartOut:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart or not cart.items:
        raise ServiceError("EMPTY_CART", "Your cart is empty.", 400)

    target = next((i for i in cart.items if i.dish_id == dish_id.strip().upper()), None)
    if not target:
        raise ServiceError("DISH_NOT_IN_CART", f"Dish {dish_id} is not in your cart.", 404)

    if quantity <= 0:
        db.delete(target)
        db.flush()
        if not cart.items:
            cart.restaurant_id = None
    else:
        target.quantity = quantity

    db.commit()
    db.refresh(cart)
    return _build_cart_out(db, user, cart)


def _compute_cart_hash(cart: Cart) -> str:
    payload = {
        "restaurant_id": cart.restaurant_id,
        "items": sorted(
            [(i.dish_id, i.quantity, i.dish.price) for i in cart.items],
            key=lambda x: x[0],
        ),
    }
    raw = json.dumps(payload, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _validate_cart_for_checkout(user: User, cart: Optional[Cart]) -> tuple[Cart, Restaurant]:
    if not cart or not cart.items or not cart.restaurant_id:
        raise ServiceError("EMPTY_CART", "Your cart is empty. Add items before previewing or placing an order.", 400)

    restaurant = cart.restaurant
    if not restaurant or not restaurant.is_open:
        raise ServiceError(
            "RESTAURANT_CLOSED",
            f"{restaurant.name if restaurant else 'Restaurant'} is currently closed and cannot accept orders.",
            400,
        )

    for item in cart.items:
        if not is_diet_compatible(user.diet, item.dish):
            raise ServiceError("DIET_CONFLICT", f"{item.dish.name} violates your {user.diet} diet.", 400)
        conflict = has_allergen_conflict(user.allergens, item.dish)
        if conflict:
            raise ServiceError("ALLERGEN_CONFLICT", f"{item.dish.name} is blocked ({conflict}).", 400)

    return cart, restaurant


def preview_order(db: Session, user: User) -> PreviewOrderOut:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    cart, restaurant = _validate_cart_for_checkout(user, cart)
    cart_out = _build_cart_out(db, user, cart)
    cart_hash = _compute_cart_hash(cart)

    conf_id = f"conf_{secrets.token_hex(6)}"
    expires_at = _utcnow() + timedelta(minutes=CONFIRMATION_TTL_MINUTES)

    conf = OrderConfirmation(
        id=conf_id,
        user_id=user.id,
        cart_hash=cart_hash,
        total_amount=cart_out.total_amount,
        expires_at=expires_at,
        used=False,
    )
    db.add(conf)
    db.commit()

    requires_hv = cart_out.total_amount > HIGH_VALUE_THRESHOLD
    exceeds_budget = user.default_budget is not None and cart_out.total_amount > user.default_budget

    warnings = []
    if requires_hv:
        warnings.append(
            f"High-value order (₹{cart_out.total_amount} > ₹{HIGH_VALUE_THRESHOLD}). Requires explicit double confirmation."
        )
    if exceeds_budget:
        warnings.append(
            f"Total ₹{cart_out.total_amount} exceeds your default budget of ₹{user.default_budget}."
        )

    return PreviewOrderOut(
        confirmation_id=conf_id,
        expires_at=expires_at.isoformat(),
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        items=cart_out.items,
        subtotal=cart_out.subtotal,
        delivery_fee=cart_out.delivery_fee,
        total_amount=cart_out.total_amount,
        delivery_address=user.address,
        eta_minutes=cart_out.eta_minutes or 30,
        requires_high_value_confirmation=requires_hv,
        exceeds_default_budget=exceeds_budget,
        default_budget=user.default_budget,
        warning=" ".join(warnings) if warnings else None,
    )


def place_order(
    db: Session,
    user: User,
    confirmation_id: str,
    acknowledge_high_value: bool = False,
) -> OrderOut:
    if not confirmation_id or not confirmation_id.strip():
        raise ServiceError("CONFIRMATION_REQUIRED", "A valid confirmation_id from preview_order is required.", 400)

    conf = db.query(OrderConfirmation).filter(OrderConfirmation.id == confirmation_id.strip()).first()
    if not conf or conf.user_id != user.id:
        raise ServiceError("CONFIRMATION_INVALID", "Invalid confirmation_id for this user.", 403)
    if conf.used:
        raise ServiceError("CONFIRMATION_ALREADY_USED", "This confirmation_id has already been used.", 400)
    if _ensure_utc(conf.expires_at) < _utcnow():
        raise ServiceError("CONFIRMATION_EXPIRED", "This confirmation_id has expired. Please preview_order again.", 400)

    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    cart, restaurant = _validate_cart_for_checkout(user, cart)
    cart_out = _build_cart_out(db, user, cart)
    current_hash = _compute_cart_hash(cart)

    if current_hash != conf.cart_hash or cart_out.total_amount != conf.total_amount:
        raise ServiceError(
            "CART_CHANGED",
            "Your cart changed after preview_order. Please call preview_order again.",
            409,
        )

    if cart_out.total_amount > HIGH_VALUE_THRESHOLD and not acknowledge_high_value:
        raise ServiceError(
            "HIGH_VALUE_CONFIRMATION_REQUIRED",
            f"Order total ₹{cart_out.total_amount} exceeds ₹{HIGH_VALUE_THRESHOLD}. Explicit acknowledge_high_value=true confirmation is required.",
            400,
        )

    conf.used = True
    order_id = f"ORD-{secrets.token_hex(4).upper()}"
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        items_json=[item.model_dump() for item in cart_out.items],
        subtotal=cart_out.subtotal,
        delivery_fee=cart_out.delivery_fee,
        total_amount=cart_out.total_amount,
        delivery_address=user.address,
        status="PLACED",
        eta_minutes=cart_out.eta_minutes or 30,
        confirmation_id=conf.id,
    )
    db.add(order)

    for item in list(cart.items):
        db.delete(item)
    cart.restaurant_id = None

    db.commit()
    db.refresh(order)
    return _order_to_out(order)


def _advance_order_status(db: Session, order: Order) -> Order:
    if order.status in ("CANCELLED", "DELIVERED"):
        return order

    elapsed = (_utcnow() - _ensure_utc(order.created_at)).total_seconds()
    if elapsed >= 150:
        new_status = "DELIVERED"
    elif elapsed >= 90:
        new_status = "OUT_FOR_DELIVERY"
    elif elapsed >= 45:
        new_status = "PREPARING"
    elif elapsed >= 15:
        new_status = "ACCEPTED"
    else:
        new_status = "PLACED"

    if new_status != order.status:
        order.status = new_status
        db.commit()
        db.refresh(order)
    return order


def _order_to_out(order: Order) -> OrderOut:
    return OrderOut(
        order_id=order.id,
        restaurant_id=order.restaurant_id,
        restaurant_name=order.restaurant_name,
        items=[CartItemOut(**i) for i in order.items_json],
        subtotal=order.subtotal,
        delivery_fee=order.delivery_fee,
        total_amount=order.total_amount,
        delivery_address=order.delivery_address,
        status=order.status,
        eta_minutes=order.eta_minutes,
        created_at=_ensure_utc(order.created_at).isoformat(),
    )


def track_order(db: Session, user: User, order_id: str) -> OrderOut:
    order = db.query(Order).filter(Order.id == order_id.strip().upper(), Order.user_id == user.id).first()
    if not order:
        raise ServiceError("ORDER_NOT_FOUND", f"Order {order_id} not found.", 404)
    order = _advance_order_status(db, order)
    return _order_to_out(order)


def list_orders(db: Session, user: User) -> list[OrderOut]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
        .limit(20)
        .all()
    )
    return [_order_to_out(_advance_order_status(db, o)) for o in orders]


def cancel_order(db: Session, user: User, order_id: str) -> OrderOut:
    order = db.query(Order).filter(Order.id == order_id.strip().upper(), Order.user_id == user.id).first()
    if not order:
        raise ServiceError("ORDER_NOT_FOUND", f"Order {order_id} not found.", 404)
    order = _advance_order_status(db, order)
    if order.status not in ("PLACED", "ACCEPTED"):
        raise ServiceError(
            "ORDER_CANNOT_CANCEL",
            f"Order {order.id} is already {order.status} and cannot be cancelled.",
            400,
        )
    order.status = "CANCELLED"
    db.commit()
    db.refresh(order)
    return _order_to_out(order)
