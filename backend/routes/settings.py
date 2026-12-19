from flask import Blueprint, request, jsonify
from config.db import get_db
from middleware.auth import active_user_required, role_required
from services.settings_service import get_app_settings
from services.time_utils import is_valid_time

settings_bp = Blueprint("settings", __name__)


@settings_bp.route("", methods=["GET"])
@active_user_required
def get_settings():
    return jsonify({"settings": get_app_settings()}), 200


@settings_bp.route("", methods=["PUT"])
@role_required("admin")
def update_settings():
    data = request.get_json(silent=True) or {}
    current = get_app_settings()

    home_name = (data.get("home_name") or current["home_name"]).strip()
    if not home_name:
        return jsonify({"error": "Old-age home name cannot be empty."}), 400

    try:
        grace = int(data.get("grace_period_min", current["grace_period_min"]))
    except (TypeError, ValueError):
        return jsonify({"error": "Grace period must be a valid number of minutes."}), 400
    if not (5 <= grace <= 360):
        return jsonify({"error": "Grace period must be between 5 and 360 minutes."}), 400

    rounds = current["rounds"]
    if isinstance(data.get("rounds"), dict):
        new_rounds = {}
        for rname in ("Morning", "Afternoon", "Evening", "Night"):
            cfg = data["rounds"].get(rname) or rounds[rname]
            start = (cfg.get("start") or "").strip()
            end = (cfg.get("end") or "").strip()
            if not is_valid_time(start) or not is_valid_time(end):
                return jsonify({"error": f"Invalid time range for {rname} round."}), 400
            new_rounds[rname] = {"start": start, "end": end}
        rounds = new_rounds

    ec = data.get("emergency_numbers") or current["emergency_numbers"]
    emergency_numbers = {
        "ambulance": str(ec.get("ambulance") or "108").strip(),
        "emergency": str(ec.get("emergency") or "112").strip(),
    }

    hosp = data.get("hospital") or current["hospital"]
    hospital = {
        "name": str(hosp.get("name") or "").strip(),
        "address": str(hosp.get("address") or "").strip(),
        "phone": str(hosp.get("phone") or "").strip(),
        "map_url": str(hosp.get("map_url") or "").strip(),
    }

    doc = {
        "key": "global",
        "home_name": home_name,
        "grace_period_min": grace,
        "rounds": rounds,
        "emergency_numbers": emergency_numbers,
        "hospital": hospital,
    }
    db = get_db()
    db.settings.update_one({"key": "global"}, {"$set": doc}, upsert=True)
    return jsonify({"settings": get_app_settings()}), 200
