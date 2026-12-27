from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(120), nullable=False, default="Twiggy User")
    password_hash = Column(String(255), nullable=False)
    city = Column(String(64), nullable=False, default="Bengaluru")
    address = Column(String(255), nullable=False, default="MG Road, Bengaluru")
    lat = Column(Float, nullable=False, default=12.9716)
    lng = Column(Float, nullable=False, default=77.5946)
    diet = Column(String(32), nullable=False, default="veg")
    allergens = Column(JSON, nullable=False, default=list)
    default_budget = Column(Integer, nullable=True)
    is_eval = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    cart = relationship("Cart", back_populates="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String(16), primary_key=True)
    name = Column(String(120), nullable=False, index=True)
    city = Column(String(64), nullable=False, index=True)
    cuisine = Column(String(64), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    rating = Column(Float, nullable=False)
    open_hours = Column(String(32), nullable=False)
    is_open = Column(Boolean, nullable=False, default=True)
    price_band = Column(Integer, nullable=False, default=2)

    dishes = relationship("Dish", back_populates="restaurant", cascade="all, delete-orphan")


class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String(16), primary_key=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id"), nullable=False, index=True)
    name = Column(String(160), nullable=False, index=True)
    veg_type = Column(String(16), nullable=False, index=True)
    jain_friendly = Column(Boolean, nullable=False, default=False)
    spice_level = Column(Integer, nullable=False, default=2)
    allergens = Column(JSON, nullable=True)
    price = Column(Integer, nullable=False, index=True)
    prep_minutes = Column(Integer, nullable=False)
    rating = Column(Float, nullable=False)

    restaurant = relationship("Restaurant", back_populates="dishes")


class Cart(Base):
    __tablename__ = "carts"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id"), unique=True, nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id"), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="cart")
    restaurant = relationship("Restaurant")
    items = relationship("CartItem", back_populates="cart", cascade="all, delete-orphan")


class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(String(36), primary_key=True, default=new_uuid)
    cart_id = Column(String(36), ForeignKey("carts.id"), nullable=False, index=True)
    dish_id = Column(String(16), ForeignKey("dishes.id"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)

    cart = relationship("Cart", back_populates="items")
    dish = relationship("Dish")


class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id = Column(String(32), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    cart_hash = Column(String(64), nullable=False)
    total_amount = Column(Integer, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class Order(Base):
    __tablename__ = "orders"

    id = Column(String(32), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id"), nullable=False)
    restaurant_name = Column(String(120), nullable=False)
    items_json = Column(JSON, nullable=False)
    subtotal = Column(Integer, nullable=False)
    delivery_fee = Column(Integer, nullable=False)
    total_amount = Column(Integer, nullable=False)
    delivery_address = Column(String(255), nullable=False)
    status = Column(String(32), nullable=False, default="PLACED")
    eta_minutes = Column(Integer, nullable=False, default=30)
    confirmation_id = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="orders")
    restaurant = relationship("Restaurant")
