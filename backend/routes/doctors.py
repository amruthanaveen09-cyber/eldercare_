import re
from flask import Blueprint, request, jsonify
from bson import ObjectId
from config.db import get_db
from middleware.auth import active_user_required, role_required
from services.doctor_service import serialize_doctor, pick_on_duty_doctor
from services.time_utils import now_ist, is_valid_time, DAY_ABBRS

doctors_bp = Blueprint("doctors", __name__)
PHONE_RE = re.compile(r"^[0-9+\-\s()]{7,18}$")


def _validate_doctor_payload(data: dict):
    name = (data.get("name") or "").strip()
    if not name:
        return None, "Doctor name is required."
    qualification = (data.get("qualification") or "").strip()
    if not qualification:
        return None, "Qualification is required (e.g., MBBS, MD)."
    specialisation = (data.get("specialisation") or "").strip()
    if not specialisation:
        return None, "Specialisation is required."
    role = (data.get("role") or "on_call").strip().lower()
    if role not in ("onboard", "on_call"):
        return None, "Role must be 'onboard' or 'on_call'."
    phone = (data.get("phone") or "").strip()
    if not phone or not PHONE_RE.match(phone):
        return None, "A valid primary phone number is required."
    alt_phone = (data.get("alternate_phone") or "").strip()
    if alt_phone and not PHONE_RE.match(alt_phone):
        return None, "Alternate phone number is invalid."

    avail = data.get("availability") or []
    clean_avail = []
    if isinstance(avail, list):
        for w in avail:
            if not isinstance(w, dict):
                continue
            day = (w.get("day") or "")[:3].capitalize()
            start = (w.get("start") or "").strip()
            end = (w.get("end") or "").strip()
            if day in DAY_ABBRS and is_valid_time(start) and is_valid_time(end):
                clean_avail.append({"day": day, "start": start, "end": end})

    return {
        "name": name,
        "qualification": qualification,
        "specialisation": specialisation,
        "role": role,
        "phone": phone,
        "alternate_phone": alt_phone,
        "email": (data.get("email") or "").strip(),
        "hospital": (data.get("hospital") or "").strip(),
        "availability": clean_avail,
        "is_primary": bool(data.get("is_primary", False)),
        "notes": (data.get("notes") or "").strip(),
    }, None


@doctors_bp.route("", methods=["GET"])
@active_user_required
def list_doctors():
    db = get_db()
    search = (request.args.get("search") or "").strip().lower()
    specialisation = (request.args.get("specialisation") or "").strip().lower()
    on_duty_only = (request.args.get("on_duty") or "false").lower() == "true"

    docs = list(db.doctors.find({}).sort("name", 1))
    now = now_ist()
    serialized = [serialize_doctor(d, now) for d in docs]
    specs = sorted({d["specialisation"] for d in serialized if d["specialisation"]})

    if search:
        serialized = [
            d
            for d in serialized
            if search in d["name"].lower()
            or search in d["specialisation"].lower()
            or search in d["hospital"].lower()
        ]
    if specialisation:
        serialized = [d for d in serialized if d["specialisation"].lower() == specialisation]
    if on_duty_only:
        serialized = [d for d in serialized if d["on_duty"]]

    serialized.sort(key=lambda d: (not d["on_duty"], not d["is_primary"], d["name"]))
    return jsonify({"doctors": serialized, "specialisations": specs}), 200


@doctors_bp.route("/on-duty", methods=["GET"])
@active_user_required
def get_on_duty():
    db = get_db()
    docs = list(db.doctors.find({}))
    doctor = pick_on_duty_doctor(docs, now_ist())
    return jsonify({"doctor": doctor}), 200


@doctors_bp.route("", methods=["POST"])
@role_required("admin")
def create_doctor():
    data = request.get_json(silent=True) or {}
    payload, err = _validate_doctor_payload(data)
    if err:
        return jsonify({"error": err}), 400
    db = get_db()
    now = now_ist()
    if payload["is_primary"]:
        db.doctors.update_many({}, {"$set": {"is_primary": False}})
    payload["created_at"] = now
    payload["updated_at"] = now
    res = db.doctors.insert_one(payload)
    payload["_id"] = res.inserted_id
    return jsonify({"doctor": serialize_doctor(payload, now)}), 201


@doctors_bp.route("/<doctor_id>", methods=["PUT"])
@role_required("admin")
def update_doctor(doctor_id):
    if not ObjectId.is_valid(doctor_id):
        return jsonify({"error": "Invalid doctor ID."}), 400
    data = request.get_json(silent=True) or {}
    payload, err = _validate_doctor_payload(data)
    if err:
        return jsonify({"error": err}), 400
    db = get_db()
    if payload["is_primary"]:
        db.doctors.update_many({"_id": {"$ne": ObjectId(doctor_id)}}, {"$set": {"is_primary": False}})
    payload["updated_at"] = now_ist()
    res = db.doctors.update_one({"_id": ObjectId(doctor_id)}, {"$set": payload})
    if res.matched_count == 0:
        return jsonify({"error": "Doctor not found."}), 404
    updated = db.doctors.find_one({"_id": ObjectId(doctor_id)})
    return jsonify({"doctor": serialize_doctor(updated, now_ist())}), 200


@doctors_bp.route("/<doctor_id>", methods=["DELETE"])
@role_required("admin")
def delete_doctor(doctor_id):
    if not ObjectId.is_valid(doctor_id):
        return jsonify({"error": "Invalid doctor ID."}), 400
    db = get_db()
    res = db.doctors.delete_one({"_id": ObjectId(doctor_id)})
    if res.deleted_count == 0:
        return jsonify({"error": "Doctor not found."}), 404
    return jsonify({"message": "Doctor deleted successfully."}), 200
