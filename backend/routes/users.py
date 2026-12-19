from flask import Blueprint, request, jsonify
from bson import ObjectId
from werkzeug.security import generate_password_hash, check_password_hash
from config.db import get_db
from middleware.auth import active_user_required, role_required, get_current_user_doc, serialize_user

users_bp = Blueprint("users", __name__)


@users_bp.route("", methods=["GET"])
@role_required("admin")
def list_users():
    db = get_db()
    users = list(db.users.find({}).sort("created_at", -1))
    return jsonify({"users": [serialize_user(u) for u in users]}), 200


@users_bp.route("/<user_id>", methods=["PUT"])
@role_required("admin")
def update_user(user_id):
    if not ObjectId.is_valid(user_id):
        return jsonify({"error": "Invalid user ID."}), 400
    data = request.get_json(silent=True) or {}
    db = get_db()
    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        return jsonify({"error": "User not found."}), 404

    updates = {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if not name:
            return jsonify({"error": "Name cannot be empty."}), 400
        updates["name"] = name
    if "role" in data:
        role = (data.get("role") or "").strip().lower()
        if role not in ("admin", "caregiver"):
            return jsonify({"error": "Role must be 'admin' or 'caregiver'."}), 400
        updates["role"] = role
    if "new_password" in data and data.get("new_password"):
        npw = str(data["new_password"])
        if len(npw) < 6:
            return jsonify({"error": "New password must be at least 6 characters."}), 400
        updates["password_hash"] = generate_password_hash(npw)

    if updates:
        db.users.update_one({"_id": ObjectId(user_id)}, {"$set": updates})
    updated = db.users.find_one({"_id": ObjectId(user_id)})
    return jsonify({"user": serialize_user(updated)}), 200


@users_bp.route("/<user_id>/status", methods=["PUT"])
@role_required("admin")
def toggle_user_status(user_id):
    if not ObjectId.is_valid(user_id):
        return jsonify({"error": "Invalid user ID."}), 400
    data = request.get_json(silent=True) or {}
    if "is_active" not in data:
        return jsonify({"error": "is_active field is required."}), 400
    current = get_current_user_doc()
    if str(current["_id"]) == user_id and not data["is_active"]:
        return jsonify({"error": "You cannot deactivate your own account."}), 400

    db = get_db()
    res = db.users.update_one(
        {"_id": ObjectId(user_id)}, {"$set": {"is_active": bool(data["is_active"])}}
    )
    if res.matched_count == 0:
        return jsonify({"error": "User not found."}), 404
    updated = db.users.find_one({"_id": ObjectId(user_id)})
    return jsonify({"user": serialize_user(updated)}), 200


@users_bp.route("/me/alarm-settings", methods=["PUT"])
@active_user_required
def update_my_alarm_settings():
    data = request.get_json(silent=True) or {}
    user = get_current_user_doc()
    current = user.get("alarm_settings") or {}

    allowed_sounds = ("gentle_chime", "urgent_beep", "soft_bell")
    sound = data.get("sound", current.get("sound", "gentle_chime"))
    if sound not in allowed_sounds:
        return jsonify({"error": "Invalid alarm sound selection."}), 400

    try:
        volume = float(data.get("volume", current.get("volume", 0.8)))
        volume = max(0.0, min(1.0, volume))
        pre_alert_min = int(data.get("pre_alert_min", current.get("pre_alert_min", 10)))
        escalation_min = int(data.get("escalation_min", current.get("escalation_min", 30)))
        snooze_min = int(data.get("snooze_min", current.get("snooze_min", 5)))
    except (TypeError, ValueError):
        return jsonify({"error": "Alarm numeric settings must be valid numbers."}), 400

    if not (1 <= pre_alert_min <= 120):
        return jsonify({"error": "Pre-alert minutes must be between 1 and 120."}), 400
    if not (5 <= escalation_min <= 240):
        return jsonify({"error": "Escalation minutes must be between 5 and 240."}), 400
    if snooze_min not in (5, 10, 15, 30):
        return jsonify({"error": "Snooze default must be 5, 10, 15 or 30 minutes."}), 400

    new_settings = {
        "enabled": bool(data.get("enabled", current.get("enabled", True))),
        "sound": sound,
        "volume": round(volume, 2),
        "pre_alert_min": pre_alert_min,
        "escalation_min": escalation_min,
        "snooze_min": snooze_min,
    }
    db = get_db()
    db.users.update_one({"_id": user["_id"]}, {"$set": {"alarm_settings": new_settings}})
    return jsonify({"alarm_settings": new_settings}), 200


@users_bp.route("/me/profile", methods=["PUT"])
@active_user_required
def update_my_profile():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Name cannot be empty."}), 400
    user = get_current_user_doc()
    db = get_db()
    db.users.update_one({"_id": user["_id"]}, {"$set": {"name": name}})
    updated = db.users.find_one({"_id": user["_id"]})
    return jsonify({"user": serialize_user(updated)}), 200


@users_bp.route("/me/password", methods=["PUT"])
@active_user_required
def change_my_password():
    data = request.get_json(silent=True) or {}
    current_password = data.get("current_password") or ""
    new_password = data.get("new_password") or ""
    if not current_password or not new_password:
        return jsonify({"error": "Current and new password are required."}), 400
    if len(new_password) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400

    user = get_current_user_doc()
    if not check_password_hash(user.get("password_hash", ""), current_password):
        return jsonify({"error": "Current password is incorrect."}), 400

    db = get_db()
    db.users.update_one(
        {"_id": user["_id"]}, {"$set": {"password_hash": generate_password_hash(new_password)}}
    )
    return jsonify({"message": "Password updated successfully."}), 200
