import json
from pathlib import Path
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Dish, Restaurant


def seed_database(db: Session, data_dir: Path | None = None) -> tuple[int, int]:
    """Idempotently seed 120 restaurants and 3,000 dishes from dataset JSON files."""
    if data_dir is None:
        data_dir = get_settings().DATA_DIR

    existing_r = db.query(Restaurant).count()
    existing_d = db.query(Dish).count()
    if existing_r >= 120 and existing_d >= 3000:
        return existing_r, existing_d

    restaurants_path = data_dir / "restaurants.json"
    dishes_path = data_dir / "dishes.json"

    with open(restaurants_path, "r", encoding="utf-8") as f:
        restaurants_data = json.load(f)
    with open(dishes_path, "r", encoding="utf-8") as f:
        dishes_data = json.load(f)

    existing_r_ids = {row[0] for row in db.query(Restaurant.id).all()}
    new_restaurants = []
    for r in restaurants_data:
        if r["id"] not in existing_r_ids:
            new_restaurants.append(
                Restaurant(
                    id=r["id"],
                    name=r["name"],
                    city=r["city"],
                    cuisine=r["cuisine"],
                    description=r.get("description", ""),
                    lat=float(r["lat"]),
                    lng=float(r["lng"]),
                    rating=float(r["rating"]),
                    open_hours=r["open_hours"],
                    is_open=bool(r["is_open"]),
                    price_band=int(r["price_band"]),
                )
            )
    if new_restaurants:
        db.add_all(new_restaurants)
        db.flush()

    existing_d_ids = {row[0] for row in db.query(Dish.id).all()}
    new_dishes = []
    for d in dishes_data:
        if d["id"] not in existing_d_ids:
            new_dishes.append(
                Dish(
                    id=d["id"],
                    restaurant_id=d["restaurant_id"],
                    name=d["name"],
                    veg_type=d["veg_type"],
                    jain_friendly=bool(d["jain_friendly"]),
                    spice_level=int(d["spice_level"]),
                    allergens=d.get("allergens"),
                    price=int(d["price"]),
                    prep_minutes=int(d["prep_minutes"]),
                    rating=float(d["rating"]),
                )
            )
    if new_dishes:
        db.add_all(new_dishes)

    db.commit()
    return db.query(Restaurant).count(), db.query(Dish).count()
