from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Bracketeer API"
    environment: str = "development"
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "bracketeer"
    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7
    cors_origins: str = "http://localhost:3000"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def validate_security(self) -> None:
        if self.environment.lower() == "production" and (self.jwt_secret == "change-me" or len(self.jwt_secret) < 16):
            raise ValueError("JWT_SECRET must be set to a secure secret key (>16 chars) in production!")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
