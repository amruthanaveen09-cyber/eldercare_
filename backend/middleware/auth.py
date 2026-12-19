from functools import wraps
from flask import jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from bson import ObjectId
from config.db import get_db


def serialize_user(user: dict) -> dict:
    if not user:
        return None
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "role": user.get("role", "caregiver"),
        "is_active": bool(user.get("is_active", True)),
        "alarm_settings": user.get("alarm_settings") or {
            "enabled": True,
            "sound": "gentle_chime",
            "volume": 0.8,
            "pre_alert_min": 10,
            "escalation_min": 30,
            "snooze_min": 5,
        },
        "created_at": user.get("created_at").isoformat() if user.get("created_at") else None,
    }


def get_current_user_doc():
    identity = get_jwt_identity()
    if not identity or not ObjectId.is_valid(identity):
        return None
    db = get_db()
    return db.users.find_one({"_id": ObjectId(identity)})


def active_user_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request()
        user = get_current_user_doc()
        if not user:
            return jsonify({"error": "Authentication required. User not found."}), 401
        if not user.get("is_active", True):
            return jsonify({"error": "This account has been deactivated. Contact an administrator."}), 403
        return fn(*args, **kwargs)
    return wrapper


def role_required(*allowed_roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = get_current_user_doc()
            if not user:
                return jsonify({"error": "Authentication required. User not found."}), 401
            if not user.get("is_active", True):
                return jsonify({"error": "This account has been deactivated."}), 403
            if user.get("role") not in allowed_roles:
                return jsonify({"error": "You do not have permission to perform this action."}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator
