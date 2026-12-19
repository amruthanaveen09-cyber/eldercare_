import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    MONGO_URI = os.getenv("MONGO_URI", "").strip()
    DB_NAME = os.getenv("DB_NAME", "eldercare").strip() or "eldercare"
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "").strip()
    TIMEZONE = os.getenv("TIMEZONE", "Asia/Kolkata")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
    PORT = int(os.getenv("PORT", "5000"))
    FLASK_ENV = os.getenv("FLASK_ENV", "development").strip().lower()
    IS_PRODUCTION = FLASK_ENV == "production"
    DEBUG = (
        False
        if IS_PRODUCTION
        else os.getenv("FLASK_DEBUG", "false").lower() == "true"
    )
    MAX_REPORT_FILE_MB = int(os.getenv("MAX_REPORT_FILE_MB", "10"))

    @classmethod
    def validate_required(cls):
        missing = []
        if not cls.MONGO_URI:
            missing.append("MONGO_URI")
        if not cls.JWT_SECRET_KEY:
            missing.append("JWT_SECRET_KEY")
        if missing:
            raise RuntimeError(
                f"Missing required environment variable(s): {', '.join(missing)}. "
                "Please configure them in backend/.env or your deployment environment."
            )
