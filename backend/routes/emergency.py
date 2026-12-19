from flask import Blueprint, request, jsonify
from bson import ObjectId
from config.db import get_db
from middleware.auth import active_user_required, get_current_user_doc
from services.settings_service import get_app_settings
from services.doctor_service import pick_on_duty_doctor
from services.time_utils import now_ist
from services.notification_service import notify_all_active_users

emergency_bp = Blueprint("emergency", __name__)


@emergency_bp.route("/info", methods=["GET"])
@active_user_required
def emergency_info():
    db = get_db()
    settings = get_app_settings()
    docs = list(db.doctors.find({}))
    on_duty = pick_on_duty_doctor(docs, now_ist())
    return jsonify(
        {
            "emergency_numbers": settings["emergency_numbers"],
            "hospital": settings["hospital"],
            "on_duty_doctor": on_duty,
            "home_name": settings["home_name"],
        }
    ), 200


@emergency_bp.route("/logs", methods=["POST"])
@active_user_required
def log_emergency_call():
    data = request.get_json(silent=True) or {}
    doctor_id = (data.get("doctor_id") or "").strip()
    resident_id = (data.get("resident_id") or "").strip()
    notes = (data.get("notes") or "").strip()

    if not doctor_id or not ObjectId.is_valid(doctor_id):
        return jsonify({"error": "Please select the doctor contacted."}), 400
    if not notes:
        return jsonify({"error": "Please add short notes about the emergency call."}), 400

    db = get_db()
    doctor = db.doctors.find_one({"_id": ObjectId(doctor_id)})
    if not doctor:
        return jsonify({"error": "Doctor not found."}), 404

    resident = None
    if resident_id:
        if not ObjectId.is_valid(resident_id):
            return jsonify({"error": "Invalid resident ID."}), 400
        resident = db.residents.find_one({"_id": ObjectId(resident_id)})
        if not resident:
            return jsonify({"error": "Resident not found."}), 404

    user = get_current_user_doc()
    now = now_ist()
    doc = {
        "resident_id": resident["_id"] if resident else None,
        "doctor_id": doctor["_id"],
        "caregiver_id": user["_id"],
        "notes": notes,
        "called_at": now,
    }
    res = db.emergency_logs.insert_one(doc)

    who = f" regarding {resident['name']}" if resident else ""
    notify_all_active_users(
        f"Emergency call logged: {user.get('name', 'Staff')} contacted {doctor.get('name', 'doctor')}{who}.",
        ntype="emergency",
        link="/emergency",
    )

    return jsonify(
        {
            "log": {
                "id": str(res.inserted_id),
                "doctor_id": str(doctor["_id"]),
                "doctor_name": doctor.get("name", ""),
                "resident_id": str(resident["_id"]) if resident else None,
                "resident_name": resident.get("name", "") if resident else "",
                "caregiver_name": user.get("name", "Staff"),
                "notes": notes,
                "called_at": now.isoformat(),
            }
        }
    ), 201


@emergency_bp.route("/logs", methods=["GET"])
@active_user_required
def list_emergency_logs():
    db = get_db()
    logs = list(db.emergency_logs.find({}).sort("called_at", -1).limit(50))
    doc_ids = list({l["doctor_id"] for l in logs if l.get("doctor_id")})
    res_ids = list({l["resident_id"] for l in logs if l.get("resident_id")})
    user_ids = list({l["caregiver_id"] for l in logs if l.get("caregiver_id")})

    doc_map = {str(d["_id"]): d.get("name", "") for d in db.doctors.find({"_id": {"$in": doc_ids}}, {"name": 1})} if doc_ids else {}
    res_map = {str(r["_id"]): r.get("name", "") for r in db.residents.find({"_id": {"$in": res_ids}}, {"name": 1})} if res_ids else {}
    user_map = {str(u["_id"]): u.get("name", "Staff") for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})} if user_ids else {}

    return jsonify(
        {
            "logs": [
                {
                    "id": str(l["_id"]),
                    "doctor_id": str(l["doctor_id"]) if l.get("doctor_id") else None,
                    "doctor_name": doc_map.get(str(l.get("doctor_id")), "Unknown"),
                    "resident_id": str(l["resident_id"]) if l.get("resident_id") else None,
                    "resident_name": res_map.get(str(l.get("resident_id")), "") if l.get("resident_id") else "",
                    "caregiver_name": user_map.get(str(l.get("caregiver_id")), "Staff"),
                    "notes": l.get("notes", ""),
                    "called_at": l["called_at"].isoformat() if l.get("called_at") else None,
                }
                for l in logs
            ]
        }
    ), 200
