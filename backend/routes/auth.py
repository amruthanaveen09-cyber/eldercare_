from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import timedelta
from config.db import get_db
from middleware.auth import active_user_required, role_required, get_current_user_doc, serialize_user
from services.time_utils import now_ist

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    db = get_db()
    user = db.users.find_one({"email": email})
    if not user or not check_password_hash(user.get("password_hash", ""), password):
        return jsonify({"error": "Invalid email or password."}), 401

    if not user.get("is_active", True):
        return jsonify({"error": "This account has been deactivated. Contact an administrator."}), 403

    token = create_access_token(
        identity=str(user["_id"]),
        additional_claims={"role": user.get("role", "caregiver")},
        expires_delta=timedelta(hours=12),
    )
    return jsonify({"token": token, "user": serialize_user(user)}), 200


@auth_bp.route("/logout", methods=["POST"])
@active_user_required
def logout():
    return jsonify({"message": "Logged out successfully."}), 200


@auth_bp.route("/me", methods=["GET"])
@active_user_required
def me():
    user = get_current_user_doc()
    return jsonify({"user": serialize_user(user)}), 200


@auth_bp.route("/register", methods=["POST"])
@role_required("admin")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "caregiver").strip().lower()

    if not name or not email or not password:
        return jsonify({"error": "Name, email and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400
    if role not in ("admin", "caregiver"):
        return jsonify({"error": "Role must be 'admin' or 'caregiver'."}), 400

    db = get_db()
    if db.users.find_one({"email": email}):
        return jsonify({"error": "An account with this email already exists."}), 409

    user_doc = {
        "name": name,
        "email": email,
        "password_hash": generate_password_hash(password),
        "role": role,
        "is_active": True,
        "alarm_settings": {
            "enabled": True,
            "sound": "gentle_chime",
            "volume": 0.8,
            "pre_alert_min": 10,
            "escalation_min": 30,
            "snooze_min": 5,
        },
        "created_at": now_ist(),
    }
    res = db.users.insert_one(user_doc)
    user_doc["_id"] = res.inserted_id
    return jsonify({"user": serialize_user(user_doc)}), 201
