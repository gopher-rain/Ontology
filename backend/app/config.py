from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = ""
    server_port: int = 8090
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173"
    debug: bool = False

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()