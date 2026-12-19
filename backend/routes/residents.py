import re
from flask import Blueprint, request, jsonify
from bson import ObjectId
from config.db import get_db
from middleware.auth import active_user_required, role_required, get_current_user_doc
from services.time_utils import now_ist, today_str
from services.schedule_service import build_schedule_for_date
from services.notification_service import notify_all_active_users

residents_bp = Blueprint("residents", __name__)
PHONE_RE = re.compile(r"^[0-9+\-\s()]{7,18}$")


def serialize_resident(doc: dict, med_count: int = None, report_count: int = None) -> dict:
    data = {
        "id": str(doc["_id"]),
        "resident_id": doc.get("resident_id", ""),
        "name": doc.get("name", ""),
        "age": doc.get("age"),
        "gender": doc.get("gender", ""),
        "room_number": doc.get("room_number", ""),
        "emergency_contact": doc.get("emergency_contact") or {"name": "", "phone": ""},
        "allergies": doc.get("allergies", ""),
        "medical_notes": doc.get("medical_notes", ""),
        "is_archived": bool(doc.get("is_archived", False)),
        "created_at": doc.get("created_at").isoformat() if doc.get("created_at") else None,
        "updated_at": doc.get("updated_at").isoformat() if doc.get("updated_at") else None,
    }
    if med_count is not None:
        data["active_medications_count"] = med_count
    if report_count is not None:
        data["medical_reports_count"] = report_count
    return data


def _generate_next_resident_id(db) -> str:
    last = db.residents.find_one(
        {"resident_id": {"$regex": r"^EC-R-\d+$"}},
        sort=[("resident_id", -1)],
    )
    if not last:
        return "EC-R-0001"
    try:
        num = int(last["resident_id"].split("-")[-1])
        return f"EC-R-{num + 1:04d}"
    except ValueError:
        return f"EC-R-{db.residents.count_documents({}) + 1:04d}"


def _validate_resident_payload(data: dict):
    name = (data.get("name") or "").strip()
    if not name:
        return None, "Full name is required."
    try:
        age = int(data.get("age"))
    except (TypeError, ValueError):
        return None, "Age must be a valid number."
    if not (40 <= age <= 120):
        return None, "Age must be between 40 and 120."

    gender = (data.get("gender") or "").strip()
    if gender not in ("Male", "Female", "Other"):
        return None, "Gender must be Male, Female, or Other."

    room_number = (data.get("room_number") or "").strip()
    if not room_number:
        return None, "Room number is required."

    ec = data.get("emergency_contact") or {}
    ec_name = (ec.get("name") or data.get("emergency_contact_name") or "").strip()
    ec_phone = (ec.get("phone") or data.get("emergency_contact_phone") or "").strip()
    if not ec_name or not ec_phone:
        return None, "Emergency contact name and phone are required."
    if not PHONE_RE.match(ec_phone):
        return None, "Please enter a valid emergency contact phone number."

    return {
        "name": name,
        "age": age,
        "gender": gender,
        "room_number": room_number,
        "emergency_contact": {"name": ec_name, "phone": ec_phone},
        "allergies": (data.get("allergies") or "").strip(),
        "medical_notes": (data.get("medical_notes") or "").strip(),
    }, None


@residents_bp.route("", methods=["GET"])
@active_user_required
def list_residents():
    db = get_db()
    search = (request.args.get("search") or "").strip()
    room = (request.args.get("room") or "").strip()
    gender = (request.args.get("gender") or "").strip()
    archived = (request.args.get("archived") or "false").strip().lower()
    page = max(1, int(request.args.get("page", 1))) if request.args.get("page", "1").isdigit() else 1
    limit = min(100, max(1, int(request.args.get("limit", 50)))) if request.args.get("limit", "50").isdigit() else 50

    query = {}
    if archived == "true":
        query["is_archived"] = True
    elif archived == "all":
        pass
    else:
        query["is_archived"] = {"$ne": True}

    if room:
        query["room_number"] = room
    if gender in ("Male", "Female", "Other"):
        query["gender"] = gender
    if search:
        safe = re.escape(search)
        query["$or"] = [
            {"name": {"$regex": safe, "$options": "i"}},
            {"resident_id": {"$regex": safe, "$options": "i"}},
            {"room_number": {"$regex": safe, "$options": "i"}},
        ]

    total = db.residents.count_documents(query)
    skip = (page - 1) * limit
    docs = list(db.residents.find(query).sort("name", 1).skip(skip).limit(limit))

    # Count active medications & medical reports per resident
    rids = [d["_id"] for d in docs]
    med_counts = {}
    report_counts = {}
    if rids:
        for m in db.medications.find({"resident_id": {"$in": rids}, "status": "active"}, {"resident_id": 1}):
            k = str(m["resident_id"])
            med_counts[k] = med_counts.get(k, 0) + 1
        for rep in db.medical_reports.find(
            {"resident_id": {"$in": rids}, "is_deleted": {"$ne": True}}, {"resident_id": 1}
        ):
            k = str(rep["resident_id"])
            report_counts[k] = report_counts.get(k, 0) + 1

    rooms = sorted([r for r in db.residents.distinct("room_number") if r])

    return jsonify(
        {
            "residents": [
                serialize_resident(d, med_counts.get(str(d["_id"]), 0), report_counts.get(str(d["_id"]), 0))
                for d in docs
            ],
            "total": total,
            "page": page,
            "limit": limit,
            "rooms": rooms,
        }
    ), 200


@residents_bp.route("", methods=["POST"])
@role_required("admin")
def create_resident():
    data = request.get_json(silent=True) or {}
    payload, err = _validate_resident_payload(data)
    if err:
        return jsonify({"error": err}), 400

    db = get_db()
    now = now_ist()
    payload["resident_id"] = _generate_next_resident_id(db)
    payload["is_archived"] = False
    payload["created_at"] = now
    payload["updated_at"] = now

    res = db.residents.insert_one(payload)
    payload["_id"] = res.inserted_id

    user = get_current_user_doc()
    notify_all_active_users(
        f"New resident added: {payload['name']} (Room {payload['room_number']}).",
        ntype="resident",
        link=f"/residents/{str(res.inserted_id)}",
        exclude_user_id=user["_id"] if user else None,
    )
    return jsonify({"resident": serialize_resident(payload, 0)}), 201


@residents_bp.route("/<resident_id>", methods=["GET"])
@active_user_required
def get_resident(resident_id):
    if not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Invalid resident ID."}), 400
    db = get_db()
    doc = db.residents.find_one({"_id": ObjectId(resident_id)})
    if not doc:
        return jsonify({"error": "Resident not found."}), 404

    meds = list(db.medications.find({"resident_id": ObjectId(resident_id)}).sort("medicine_name", 1))
    med_map = {str(m["_id"]): m for m in meds}
    serialized_meds = [
        {
            "id": str(m["_id"]),
            "medicine_name": m.get("medicine_name", ""),
            "dosage": m.get("dosage", ""),
            "frequency": m.get("frequency", ""),
            "scheduled_times": m.get("scheduled_times") or [],
            "start_date": m.get("start_date", ""),
            "end_date": m.get("end_date") or "",
            "prescribing_doctor": m.get("prescribing_doctor", ""),
            "instructions": m.get("instructions", ""),
            "status": m.get("status", "active"),
        }
        for m in meds
    ]

    today_schedule = build_schedule_for_date(
        today_str(), resident_id_filter=resident_id, include_archived=True
    )

    recent_recs = list(
        db.administration_records.find({"resident_id": ObjectId(resident_id)})
        .sort([("scheduled_date", -1), ("scheduled_time", -1)])
        .limit(10)
    )
    cg_ids = list({r["caregiver_id"] for r in recent_recs if r.get("caregiver_id")})
    cg_map = {}
    if cg_ids:
        for u in db.users.find({"_id": {"$in": cg_ids}}, {"name": 1}):
            cg_map[str(u["_id"])] = u.get("name", "Staff")

    history = [
        {
            "id": str(r["_id"]),
            "scheduled_date": r.get("scheduled_date", ""),
            "scheduled_time": r.get("scheduled_time", ""),
            "medicine_name": med_map.get(str(r.get("medication_id")), {}).get("medicine_name", ""),
            "dosage": med_map.get(str(r.get("medication_id")), {}).get("dosage", ""),
            "status": r.get("status", ""),
            "reason": r.get("reason", ""),
            "actual_administration_time": r.get("actual_administration_time").isoformat()
            if r.get("actual_administration_time")
            else None,
            "caregiver_name": cg_map.get(str(r.get("caregiver_id")), ""),
            "is_corrected": bool(r.get("correction_history")),
        }
        for r in recent_recs
    ]

    return jsonify(
        {
            "resident": serialize_resident(doc, sum(1 for m in meds if m.get("status") == "active")),
            "medications": serialized_meds,
            "today_schedule": today_schedule,
            "recent_history": history,
        }
    ), 200


@residents_bp.route("/<resident_id>", methods=["PUT"])
@role_required("admin")
def update_resident(resident_id):
    if not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Invalid resident ID."}), 400
    data = request.get_json(silent=True) or {}
    payload, err = _validate_resident_payload(data)
    if err:
        return jsonify({"error": err}), 400

    db = get_db()
    payload["updated_at"] = now_ist()
    res = db.residents.update_one({"_id": ObjectId(resident_id)}, {"$set": payload})
    if res.matched_count == 0:
        return jsonify({"error": "Resident not found."}), 404
    updated = db.residents.find_one({"_id": ObjectId(resident_id)})
    return jsonify({"resident": serialize_resident(updated)}), 200


@residents_bp.route("/<resident_id>", methods=["DELETE"])
@role_required("admin")
def delete_resident(resident_id):
    if not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Invalid resident ID."}), 400
    db = get_db()
    oid = ObjectId(resident_id)
    doc = db.residents.find_one({"_id": oid})
    if not doc:
        return jsonify({"error": "Resident not found."}), 404

    med_count = db.medications.count_documents({"resident_id": oid})
    rec_count = db.administration_records.count_documents({"resident_id": oid})
    report_count = db.medical_reports.count_documents({"resident_id": oid})
    if med_count > 0 or rec_count > 0 or report_count > 0:
        return jsonify(
            {
                "error": f"Cannot delete resident because they have {med_count} medication(s), {rec_count} administration record(s), and {report_count} medical report(s). Please archive the resident instead to preserve history.",
                "can_archive": True,
                "med_count": med_count,
                "record_count": rec_count,
                "report_count": report_count,
            }
        ), 409

    db.residents.delete_one({"_id": oid})
    return jsonify({"message": "Resident deleted successfully."}), 200


@residents_bp.route("/<resident_id>/archive", methods=["PUT"])
@role_required("admin")
def archive_resident(resident_id):
    if not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Invalid resident ID."}), 400
    data = request.get_json(silent=True) or {}
    is_archived = bool(data.get("is_archived", True))

    db = get_db()
    res = db.residents.update_one(
        {"_id": ObjectId(resident_id)},
        {"$set": {"is_archived": is_archived, "updated_at": now_ist()}},
    )
    if res.matched_count == 0:
        return jsonify({"error": "Resident not found."}), 404
    updated = db.residents.find_one({"_id": ObjectId(resident_id)})
    return jsonify({"resident": serialize_resident(updated)}), 200


@residents_bp.route("/<resident_id>/reports", methods=["GET"])
@active_user_required
def list_resident_reports(resident_id):
    if not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Invalid resident ID."}), 400
    db = get_db()
    resident = db.residents.find_one({"_id": ObjectId(resident_id)})
    if not resident:
        return jsonify({"error": "Resident not found."}), 404

    from routes.medical_reports import serialize_medical_report

    user = get_current_user_doc()
    docs = list(
        db.medical_reports.find(
            {"resident_id": ObjectId(resident_id), "is_deleted": {"$ne": True}}
        ).sort([("report_date", -1), ("created_at", -1)])
    )
    user_ids = list({d["uploaded_by"] for d in docs if d.get("uploaded_by")})
    user_map = {
        str(u["_id"]): u.get("name", "Staff")
        for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})
    } if user_ids else {}
    res_map = {str(resident["_id"]): resident}
    return jsonify(
        {
            "resident_id": resident_id,
            "reports": [serialize_medical_report(d, res_map, user_map, user) for d in docs],
        }
    ), 200
