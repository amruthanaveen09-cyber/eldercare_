import re
from flask import Blueprint, request, jsonify
from bson import ObjectId
from config.db import get_db
from middleware.auth import active_user_required, role_required, get_current_user_doc
from services.time_utils import now_ist, is_valid_date, is_valid_time
from services.notification_service import notify_all_active_users

medications_bp = Blueprint("medications", __name__)

VALID_FREQUENCIES = (
    "Once daily",
    "Twice daily",
    "Thrice daily",
    "Four times daily",
    "Custom",
)


def serialize_medication(doc: dict, resident_map: dict = None) -> dict:
    rid = str(doc.get("resident_id"))
    res = (resident_map or {}).get(rid)
    return {
        "id": str(doc["_id"]),
        "resident_id": rid,
        "resident_name": res.get("name", "") if res else "",
        "resident_code": res.get("resident_id", "") if res else "",
        "room_number": res.get("room_number", "") if res else "",
        "medicine_name": doc.get("medicine_name", ""),
        "dosage": doc.get("dosage", ""),
        "frequency": doc.get("frequency", "Once daily"),
        "scheduled_times": doc.get("scheduled_times") or [],
        "start_date": doc.get("start_date", ""),
        "end_date": doc.get("end_date") or "",
        "prescribing_doctor": doc.get("prescribing_doctor", ""),
        "instructions": doc.get("instructions", ""),
        "status": doc.get("status", "active"),
        "created_at": doc.get("created_at").isoformat() if doc.get("created_at") else None,
        "updated_at": doc.get("updated_at").isoformat() if doc.get("updated_at") else None,
    }


def _validate_medication_payload(data: dict, db):
    resident_id = (data.get("resident_id") or "").strip()
    if not resident_id or not ObjectId.is_valid(resident_id):
        return None, "Please select a valid resident."
    resident = db.residents.find_one({"_id": ObjectId(resident_id)})
    if not resident:
        return None, "Selected resident does not exist."

    medicine_name = (data.get("medicine_name") or "").strip()
    if not medicine_name:
        return None, "Medicine name is required."

    dosage = (data.get("dosage") or "").strip()
    if not dosage:
        return None, "Dosage is required (e.g., 500 mg, 1 tablet)."

    frequency = (data.get("frequency") or "Once daily").strip()
    if frequency not in VALID_FREQUENCIES:
        return None, "Invalid frequency selected."

    times = data.get("scheduled_times")
    if not isinstance(times, list) or len(times) == 0:
        return None, "At least one scheduled time is required."
    clean_times = []
    for t in times:
        ts = str(t).strip()
        if not is_valid_time(ts):
            return None, f"Invalid time format: '{ts}'. Use HH:MM (24-hour)."
        if ts not in clean_times:
            clean_times.append(ts)
    clean_times.sort()

    start_date = (data.get("start_date") or "").strip()
    if not is_valid_date(start_date):
        return None, "A valid start date (YYYY-MM-DD) is required."

    end_date = (data.get("end_date") or "").strip()
    if end_date:
        if not is_valid_date(end_date):
            return None, "End date must be in YYYY-MM-DD format."
        if end_date < start_date:
            return None, "End date cannot be before the start date."
    else:
        end_date = None

    status = (data.get("status") or "active").strip().lower()
    if status not in ("active", "inactive"):
        return None, "Status must be 'active' or 'inactive'."

    return {
        "resident_id": ObjectId(resident_id),
        "medicine_name": medicine_name,
        "dosage": dosage,
        "frequency": frequency,
        "scheduled_times": clean_times,
        "start_date": start_date,
        "end_date": end_date,
        "prescribing_doctor": (data.get("prescribing_doctor") or "").strip(),
        "instructions": (data.get("instructions") or "").strip(),
        "status": status,
    }, None


@medications_bp.route("", methods=["GET"])
@active_user_required
def list_medications():
    db = get_db()
    search = (request.args.get("search") or "").strip()
    resident_id = (request.args.get("resident_id") or "").strip()
    status = (request.args.get("status") or "").strip().lower()

    query = {}
    if resident_id:
        if not ObjectId.is_valid(resident_id):
            return jsonify({"error": "Invalid resident ID filter."}), 400
        query["resident_id"] = ObjectId(resident_id)
    if status in ("active", "inactive"):
        query["status"] = status
    if search:
        safe = re.escape(search)
        matching_res = list(
            db.residents.find({"name": {"$regex": safe, "$options": "i"}}, {"_id": 1})
        )
        res_ids = [r["_id"] for r in matching_res]
        or_clauses = [{"medicine_name": {"$regex": safe, "$options": "i"}}]
        if res_ids:
            or_clauses.append({"resident_id": {"$in": res_ids}})
        query["$or"] = or_clauses

    docs = list(db.medications.find(query).sort("medicine_name", 1))
    rids = list({d["resident_id"] for d in docs if d.get("resident_id")})
    res_map = {}
    if rids:
        for r in db.residents.find({"_id": {"$in": rids}}):
            res_map[str(r["_id"])] = r

    return jsonify({"medications": [serialize_medication(d, res_map) for d in docs]}), 200


@medications_bp.route("", methods=["POST"])
@role_required("admin")
def create_medication():
    db = get_db()
    data = request.get_json(silent=True) or {}
    payload, err = _validate_medication_payload(data, db)
    if err:
        return jsonify({"error": err}), 400

    user = get_current_user_doc()
    now = now_ist()
    payload["created_by"] = user["_id"] if user else None
    payload["created_at"] = now
    payload["updated_at"] = now

    res = db.medications.insert_one(payload)
    payload["_id"] = res.inserted_id
    resident = db.residents.find_one({"_id": payload["resident_id"]})
    res_map = {str(resident["_id"]): resident} if resident else {}

    notify_all_active_users(
        f"Medication assigned: {payload['medicine_name']} ({payload['dosage']}) for {resident['name'] if resident else 'resident'}.",
        ntype="medication",
        link=f"/residents/{str(payload['resident_id'])}",
        exclude_user_id=user["_id"] if user else None,
    )
    return jsonify({"medication": serialize_medication(payload, res_map)}), 201


@medications_bp.route("/<med_id>", methods=["GET"])
@active_user_required
def get_medication(med_id):
    if not ObjectId.is_valid(med_id):
        return jsonify({"error": "Invalid medication ID."}), 400
    db = get_db()
    doc = db.medications.find_one({"_id": ObjectId(med_id)})
    if not doc:
        return jsonify({"error": "Medication not found."}), 404
    resident = db.residents.find_one({"_id": doc["resident_id"]})
    res_map = {str(resident["_id"]): resident} if resident else {}
    return jsonify({"medication": serialize_medication(doc, res_map)}), 200


@medications_bp.route("/<med_id>", methods=["PUT"])
@role_required("admin")
def update_medication(med_id):
    if not ObjectId.is_valid(med_id):
        return jsonify({"error": "Invalid medication ID."}), 400
    db = get_db()
    data = request.get_json(silent=True) or {}
    payload, err = _validate_medication_payload(data, db)
    if err:
        return jsonify({"error": err}), 400

    payload["updated_at"] = now_ist()
    res = db.medications.update_one({"_id": ObjectId(med_id)}, {"$set": payload})
    if res.matched_count == 0:
        return jsonify({"error": "Medication not found."}), 404
    updated = db.medications.find_one({"_id": ObjectId(med_id)})
    resident = db.residents.find_one({"_id": updated["resident_id"]})
    res_map = {str(resident["_id"]): resident} if resident else {}
    return jsonify({"medication": serialize_medication(updated, res_map)}), 200


@medications_bp.route("/<med_id>", methods=["DELETE"])
@role_required("admin")
def delete_medication(med_id):
    if not ObjectId.is_valid(med_id):
        return jsonify({"error": "Invalid medication ID."}), 400
    db = get_db()
    doc = db.medications.find_one({"_id": ObjectId(med_id)})
    if not doc:
        return jsonify({"error": "Medication not found."}), 404

    rec_count = db.administration_records.count_documents({"medication_id": ObjectId(med_id)})
    if rec_count > 0:
        return jsonify(
            {
                "error": f"Cannot delete medication because it has {rec_count} administration record(s). Please mark it as Inactive instead to preserve history."
            }
        ), 409

    db.medications.delete_one({"_id": ObjectId(med_id)})
    return jsonify({"message": "Medication deleted successfully."}), 200
