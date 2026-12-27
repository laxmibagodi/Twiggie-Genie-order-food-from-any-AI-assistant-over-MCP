from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


CITY_COORDS: dict[str, tuple[float, float, str]] = {
    "bengaluru": (12.9716, 77.5946, "Indiranagar 100ft Road, Bengaluru"),
    "mumbai": (19.0760, 72.8777, "Bandra West, Mumbai"),
    "delhi": (28.6139, 77.2090, "Connaught Place, New Delhi"),
    "hyderabad": (17.3850, 78.4867, "Banjara Hills, Hyderabad"),
    "chennai": (13.0827, 80.2707, "T. Nagar, Chennai"),
    "pune": (18.5204, 73.8567, "Koregaon Park, Pune"),
}

DATASET_CUISINES: tuple[str, ...] = (
    "Biryani",
    "Chinese",
    "Desserts",
    "Healthy",
    "North Indian",
    "Seafood",
    "South Indian",
    "Street Food",
)

CUISINE_ALIASES: dict[str, str] = {
    "biryani": "Biryani",
    "dum biryani": "Biryani",
    "chinese": "Chinese",
    "indo chinese": "Chinese",
    "desserts": "Desserts",
    "dessert": "Desserts",
    "mithai": "Desserts",
    "meetha": "Desserts",
    "sweets": "Desserts",
    "healthy": "Healthy",
    "salad": "Healthy",
    "north indian": "North Indian",
    "punjabi": "North Indian",
    "tandoori": "North Indian",
    "seafood": "Seafood",
    "fish": "Seafood",
    "machli": "Seafood",
    "south indian": "South Indian",
    "dosa": "South Indian",
    "idli": "South Indian",
    "street food": "Street Food",
    "chaat": "Street Food",
    "chatpata": "Street Food",
}


def normalize_cuisine(cuisine: str | None) -> Optional[str]:
    if not cuisine:
        return None
    key = cuisine.strip().lower()
    if key in CUISINE_ALIASES:
        return CUISINE_ALIASES[key]
    for c in DATASET_CUISINES:
        if c.lower() == key:
            return c
    return "__INVALID_CUISINE__"

ALLERGEN_ALIASES: dict[str, str] = {
    "peanuts": "peanut",
    "peanut": "peanut",
    "tree nuts": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree_nut": "tree_nut",
    "nuts": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "eggs": "egg",
    "egg": "egg",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "shellfish": "shellfish",
    "shrimp": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    # Hindi / Hinglish allergen aliases
    "moongphali": "peanut",
    "mungfali": "peanut",
    "moongfali": "peanut",
    "singdana": "peanut",
    "doodh": "dairy",
    "milk": "dairy",
    "paneer": "dairy",
    "ghee": "dairy",
    "makkhan": "dairy",
    "gehun": "gluten",
    "atta": "gluten",
    "maida": "gluten",
    "anda": "egg",
    "ande": "egg",
    "jhinga": "shellfish",
    "kaju": "tree_nut",
    "badam": "tree_nut",
    "pista": "tree_nut",
    "akhrot": "tree_nut",
}


def normalize_diet(diet: str) -> str:
    d = (diet or "veg").strip().lower().replace("-", "").replace("_", "")
    if d in ("veg", "vegetarian", "shakahari"):
        return "veg"
    if d in ("jain",):
        return "jain"
    if d in ("eggetarian", "egg", "andahari"):
        return "eggetarian"
    if d in ("nonveg", "nonvegetarian", "maansahari"):
        return "nonveg"
    raise ValueError(f"Unsupported diet: {diet}")


def normalize_allergens(allergens: list[str] | None) -> list[str]:
    if not allergens:
        return []
    out: list[str] = []
    for a in allergens:
        key = a.strip().lower()
        if not key:
            continue
        norm = ALLERGEN_ALIASES.get(key, key)
        if norm not in out:
            out.append(norm)
    return out


def normalize_city(city: str | None) -> str:
    if not city:
        return "Bengaluru"
    c = city.strip().lower()
    mapping = {
        "bengaluru": "Bengaluru",
        "bangalore": "Bengaluru",
        "mumbai": "Mumbai",
        "delhi": "Delhi",
        "new delhi": "Delhi",
        "hyderabad": "Hyderabad",
        "chennai": "Chennai",
        "pune": "Pune",
    }
    return mapping.get(c, city.strip().title())


DietType = Literal["veg", "nonveg", "jain", "eggetarian", "non-veg"]


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    name: str = Field(default="Twiggy User", min_length=1, max_length=120)
    city: str = Field(default="Bengaluru")
    address: Optional[str] = None
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    default_budget: Optional[int] = Field(default=None, ge=50, le=50000)

    @field_validator("diet")
    @classmethod
    def check_diet(cls, v: str) -> str:
        return normalize_diet(v)


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    address: Optional[str] = None
    diet: Optional[str] = None
    allergens: Optional[list[str]] = None
    default_budget: Optional[int] = Field(default=None, ge=50, le=50000)

    @field_validator("diet")
    @classmethod
    def check_diet(cls, v: Optional[str]) -> Optional[str]:
        return normalize_diet(v) if v is not None else None


class EvalTokenRequest(BaseModel):
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: Optional[int] = Field(default=500, ge=50, le=50000)

    @field_validator("diet")
    @classmethod
    def check_diet(cls, v: str) -> str:
        return normalize_diet(v)


class UserProfileOut(BaseModel):
    id: str
    email: str
    name: str
    city: str
    address: str
    diet: str
    allergens: list[str]
    default_budget: Optional[int] = None


class AuthResponse(BaseModel):
    token: str
    user: UserProfileOut


class EvalTokenResponse(BaseModel):
    token: str
    user_id: str


class DishOut(BaseModel):
    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    eta_minutes: Optional[int] = None


class RestaurantSummaryOut(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    distance_km: Optional[float] = None
    estimated_eta_minutes: Optional[int] = None
    matching_dishes: list[DishOut] = Field(default_factory=list)


class MenuOut(BaseModel):
    restaurant: RestaurantSummaryOut
    dishes: list[DishOut]


class CartItemOut(BaseModel):
    dish_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    unit_price: int
    quantity: int
    line_total: int


class CartOut(BaseModel):
    restaurant_id: Optional[str] = None
    restaurant_name: Optional[str] = None
    is_open: Optional[bool] = None
    items: list[CartItemOut] = Field(default_factory=list)
    subtotal: int = 0
    delivery_fee: int = 0
    total_amount: int = 0
    item_count: int = 0
    eta_minutes: Optional[int] = None


class PreviewOrderOut(BaseModel):
    confirmation_id: str
    expires_at: str
    restaurant_id: str
    restaurant_name: str
    items: list[CartItemOut]
    subtotal: int
    delivery_fee: int
    total_amount: int
    delivery_address: str
    eta_minutes: int
    requires_high_value_confirmation: bool = False
    exceeds_default_budget: bool = False
    default_budget: Optional[int] = None
    warning: Optional[str] = None


class OrderOut(BaseModel):
    order_id: str
    restaurant_id: str
    restaurant_name: str
    items: list[CartItemOut]
    subtotal: int
    delivery_fee: int
    total_amount: int
    delivery_address: str
    status: str
    eta_minutes: int
    created_at: str


class AddToCartRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)
    replace_cart: bool = False


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str
    acknowledge_high_value: bool = False


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[dict] = Field(default_factory=list)
    pending_high_value_ack: bool = False
