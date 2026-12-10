import os
from dotenv import load_dotenv

load_dotenv()

def _database_url():
    url = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://fleet_user:fleet_pass@localhost:5432/fleet_db"
    )
    # Render/Supabase give "postgres://" or "postgresql://"; SQLAlchemy needs the psycopg3 driver name.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url

class Config:
    SQLALCHEMY_DATABASE_URI = _database_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SECRET_KEY = os.getenv("SECRET_KEY", "local-dev-only")
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173")
