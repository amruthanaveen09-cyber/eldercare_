from config.db import get_db
from services.time_utils import DEFAULT_ROUNDS

DEFAULT_SETTINGS = {
    "key": "global",
    "home_name": "Sunrise Care Home (Demo)",
    "grace_period_min": 60,
    "rounds": DEFAULT_ROUNDS,
    "emergency_numbers": {
        "ambulance": "108",
        "emergency": "112",
    },
    "hospital": {
        "name": "CityCare Multi-Speciality Hospital (Demo)",
        "address": "14 MG Road, Indiranagar, Bengaluru 560038",
        "phone": "+91 80 4000 1122",
        "map_url": "https://maps.google.com/?q=MG+Road+Bengaluru",
    },
}


def get_app_settings() -> dict:
    db = get_db()
    doc = db.settings.find_one({"key": "global"})
    if not doc:
        return {k: v for k, v in DEFAULT_SETTINGS.items() if k != "key"}
    return {
        "home_name": doc.get("home_name", DEFAULT_SETTINGS["home_name"]),
        "grace_period_min": int(doc.get("grace_period_min", DEFAULT_SETTINGS["grace_period_min"])),
        "rounds": doc.get("rounds") or DEFAULT_ROUNDS,
        "emergency_numbers": doc.get("emergency_numbers") or DEFAULT_SETTINGS["emergency_numbers"],
        "hospital": doc.get("hospital") or DEFAULT_SETTINGS["hospital"],
    }
