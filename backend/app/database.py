from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import get_settings

settings = get_settings()

connect_args = {}
db_url = settings.DATABASE_URL
is_postgres = False
if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
elif db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql+psycopg://", 1)
    is_postgres = True
elif db_url.startswith("postgresql://"):
    if "+psycopg" not in db_url:
        db_url = db_url.replace("postgresql://", "postgresql+psycopg://", 1)
    is_postgres = True
elif db_url.startswith("postgresql+psycopg://"):
    is_postgres = True

engine = create_engine(db_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def enable_rls_on_all_tables() -> None:
    """Enable Row Level Security with no public policies on all tables (Postgres/Supabase)."""
    if not is_postgres:
        return
    table_names = [
        "users",
        "restaurants",
        "dishes",
        "carts",
        "cart_items",
        "order_confirmations",
        "orders",
    ]
    with engine.begin() as conn:
        for tbl in table_names:
            conn.execute(text(f"ALTER TABLE IF EXISTS public.{tbl} ENABLE ROW LEVEL SECURITY;"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
