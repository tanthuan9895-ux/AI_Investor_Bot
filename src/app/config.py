"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # --- Application ---
    app_name: str = "AI Investor Bot"
    app_version: str = "0.1.0"
    debug: bool = False
    timezone: str = "Asia/Ho_Chi_Minh"

    # --- Database ---
    postgres_user: str = "investor_bot"
    postgres_password: str = "changeme"
    postgres_db: str = "investor_bot"
    postgres_host: str = "postgres"
    postgres_port: int = 5432

    @property
    def database_url(self) -> str:
        return (
            f"postgresql://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    # --- Binance (public data only — no trading credentials) ---
    binance_base_url: str = "https://api.binance.com"
    # USD-M futures PUBLIC market data only (depth, funding rates). No keys, no orders.
    binance_futures_base_url: str = "https://fapi.binance.com"
    # Paper signals that pass every check are executed (simulated) without waiting for a
    # click. Paper trading only. Set PAPER_AUTO_APPROVE=false to approve by hand.
    paper_auto_approve: bool = True

    # --- Paper Trading ---
    paper_equity: float = 10000.0
    risk_per_trade_pct: float = 0.5
    max_concurrent_positions: int = 4

    # --- Telegram (notify only: entries and exits; never reads commands) ---
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""

    # --- OpenAI (explanations only) ---
    openai_api_key: str = ""

    # --- Security ---
    secret_key: str = "changeme-generate-a-real-secret"
    allowed_hosts: str = "*"

    # .env also carries settings for other tools (e.g. BACKUP_*); ignore unknown keys
    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


settings = Settings()
