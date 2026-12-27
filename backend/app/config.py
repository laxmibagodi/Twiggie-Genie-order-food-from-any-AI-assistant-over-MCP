from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent

REQUIRED_ENV_VARS = (
    "LLM_API_KEY",
    "LLM_BASE_URL",
    "LLM_MODEL",
    "DATABASE_URL",
    "JWT_SECRET",
    "ALLOWED_ORIGINS",
    "MCP_SERVER_URL",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(BACKEND_DIR / ".env"), str(ROOT_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = ""
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 10080

    LLM_BASE_URL: str = "https://api.groq.com/openai/v1"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "openai/gpt-oss-120b"
    FALLBACK_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    FALLBACK_API_KEY: str = ""
    FALLBACK_MODEL: str = "gemini-3.8-flash"

    ALLOWED_HOSTS: str = "*"
    CORS_ORIGINS: str = ""
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    MCP_SERVER_URL: str = "http://localhost:8000/mcp"
    PEXELS_API_KEY: str = ""

    DATA_DIR: Path = ROOT_DIR / "data" / "twiggy_genie_v1"

    def validate_required(self) -> None:
        missing = [k for k in REQUIRED_ENV_VARS if not str(getattr(self, k, "") or "").strip()]
        if missing:
            raise RuntimeError(
                f"Missing required environment variable(s) in backend/.env: {', '.join(missing)}. "
                "(PEXELS_API_KEY is optional.)"
            )

    @property
    def cors_origins_list(self) -> list[str]:
        raw = self.CORS_ORIGINS.strip() or self.ALLOWED_ORIGINS.strip() or "*"
        if raw == "*":
            return ["*"]
        return [o.strip() for o in raw.split(",") if o.strip()]

    @property
    def allowed_hosts_list(self) -> list[str]:
        if self.ALLOWED_HOSTS.strip() == "*":
            return ["*"]
        return [h.strip() for h in self.ALLOWED_HOSTS.split(",") if h.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
