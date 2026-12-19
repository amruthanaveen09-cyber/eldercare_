import re
from datetime import datetime
from flask import Blueprint, request, jsonify
from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from config.db import get_db
from middleware.auth import active_user_required, role_required, get_current_user_doc
from services.time_utils import now_ist, today_str, is_valid_date, is_valid_time, get_tz

administration_bp = Blueprint("administration", __name__)


def _serialize_record(rec: dict, res_map: dict, med_map: dict, user_map: dict, include_history: bool = False):
    res = res_map.get(str(rec.get("resident_id")), {})
    med = med_map.get(str(rec.get("medication_id")), {})
    actual_dt = rec.get("actual_administration_time")
    data = {
        "id": str(rec["_id"]),
        "resident_id": str(rec.get("resident_id")),
        "resident_name": res.get("name", ""),
        "resident_code": res.get("resident_id", ""),
        "room_number": res.get("room_number", ""),
        "medication_id": str(rec.get("medication_id")),
        "medicine_name": med.get("medicine_name", ""),
        "dosage": med.get("dosage", ""),
        "scheduled_date": rec.get("scheduled_date", ""),
        "scheduled_time": rec.get("scheduled_time", ""),
        "actual_administration_time": actual_dt.isoformat() if actual_dt else None,
        "status": rec.get("status", "administered"),
        "reason": rec.get("reason", ""),
        "caregiver_id": str(rec.get("caregiver_id")) if rec.get("caregiver_id") else None,
        "caregiver_name": user_map.get(str(rec.get("caregiver_id")), "Staff"),
        "is_corrected": bool(rec.get("correction_history")),
        "correction_count": len(rec.get("correction_history") or []),
        "created_at": rec.get("created_at").isoformat() if rec.get("created_at") else None,
    }
    if include_history:
        history = []
        for item in rec.get("correction_history") or []:
            cat = item.get("corrected_at")
            history.append(
                {
                    "previous_values": item.get("previous_values") or {},
                    "new_values": item.get("new_values") or {},
                    "corrected_by_name": user_map.get(str(item.get("corrected_by")), "Admin"),
                    "reason": item.get("reason", ""),
                    "corrected_at": cat.isoformat() if hasattr(cat, "isoformat") else str(cat or ""),
                }
            )
        data["correction_history"] = history
    return data


@administration_bp.route("", methods=["POST"])
@active_user_required
def record_administration():
    data = request.get_json(silent=True) or {}
    medication_id = (data.get("medication_id") or "").strip()
    scheduled_date = (data.get("scheduled_date") or today_str()).strip()
    scheduled_time = (data.get("scheduled_time") or "").strip()
    status = (data.get("status") or "administered").strip().lower()
    reason = (data.get("reason") or "").strip()

    if not medication_id or not ObjectId.is_valid(medication_id):
        return jsonify({"error": "A valid medication ID is required."}), 400
    if not is_valid_date(scheduled_date):
        return jsonify({"error": "Invalid scheduled date. Use YYYY-MM-DD."}), 400
    if scheduled_date > today_str():
        return jsonify({"error": "Cannot record administration for a future date."}), 400
    if not is_valid_time(scheduled_time):
        return jsonify({"error": "Invalid scheduled time. Use HH:MM."}), 400
    if status not in ("administered", "not_administered"):
        return jsonify({"error": "Status must be 'administered' or 'not_administered'."}), 400
    if status == "not_administered" and not reason:
        return jsonify({"error": "A reason is required when marking a dose as not administered."}), 400

    db = get_db()
    med = db.medications.find_one({"_id": ObjectId(medication_id)})
    if not med:
        return jsonify({"error": "Medication not found."}), 404
    if scheduled_time not in (med.get("scheduled_times") or []):
        return jsonify({"error": "This time slot does not match the medication's scheduled times."}), 400

    user = get_current_user_doc()
    now = now_ist()
    doc = {
        "resident_id": med["resident_id"],
        "medication_id": med["_id"],
        "scheduled_date": scheduled_date,
        "scheduled_time": scheduled_time,
        "actual_administration_time": now if status == "administered" else None,
        "status": status,
        "reason": reason if status == "not_administered" else "",
        "caregiver_id": user["_id"],
        "correction_history": [],
        "created_at": now,
    }
    try:
        res = db.administration_records.insert_one(doc)
        doc["_id"] = res.inserted_id
    except DuplicateKeyError:
        return jsonify(
            {
                "error": "This dose has already been recorded. To change it, ask an Administrator to submit a correction."
            }
        ), 409

    resident = db.residents.find_one({"_id": med["resident_id"]})
    return jsonify(
        {
            "record": _serialize_record(
                doc,
                {str(resident["_id"]): resident} if resident else {},
                {str(med["_id"]): med},
                {str(user["_id"]): user.get("name", "Staff")},
            )
        }
    ), 201


@administration_bp.route("", methods=["GET"])
@active_user_required
def list_administration():
    db = get_db()
    from_date = (request.args.get("from") or "").strip()
    to_date = (request.args.get("to") or "").strip()
    resident_id = (request.args.get("resident_id") or "").strip()
    caregiver_id = (request.args.get("caregiver_id") or "").strip()
    status = (request.args.get("status") or "").strip().lower()
    medicine = (request.args.get("medicine") or "").strip()
    page = max(1, int(request.args.get("page", 1))) if request.args.get("page", "1").isdigit() else 1
    limit = min(100, max(1, int(request.args.get("limit", 25)))) if request.args.get("limit", "25").isdigit() else 25

    query = {}
    if from_date or to_date:
        query["scheduled_date"] = {}
        if from_date:
            if not is_valid_date(from_date):
                return jsonify({"error": "Invalid 'from' date format."}), 400
            query["scheduled_date"]["$gte"] = from_date
        if to_date:
            if not is_valid_date(to_date):
                return jsonify({"error": "Invalid 'to' date format."}), 400
            query["scheduled_date"]["$lte"] = to_date
    if resident_id:
        if not ObjectId.is_valid(resident_id):
            return jsonify({"error": "Invalid resident ID."}), 400
        query["resident_id"] = ObjectId(resident_id)
    if caregiver_id:
        if not ObjectId.is_valid(caregiver_id):
            return jsonify({"error": "Invalid caregiver ID."}), 400
        query["caregiver_id"] = ObjectId(caregiver_id)
    if status in ("administered", "not_administered"):
        query["status"] = status
    if medicine:
        safe = re.escape(medicine)
        meds = list(db.medications.find({"medicine_name": {"$regex": safe, "$options": "i"}}, {"_id": 1}))
        query["medication_id"] = {"$in": [m["_id"] for m in meds]} if meds else {"$in": []}

    total = db.administration_records.count_documents(query)
    skip = (page - 1) * limit
    records = list(
        db.administration_records.find(query)
        .sort([("scheduled_date", -1), ("scheduled_time", -1)])
        .skip(skip)
        .limit(limit)
    )

    res_ids = list({r["resident_id"] for r in records if r.get("resident_id")})
    med_ids = list({r["medication_id"] for r in records if r.get("medication_id")})
    user_ids = list({r["caregiver_id"] for r in records if r.get("caregiver_id")})

    res_map = {str(r["_id"]): r for r in db.residents.find({"_id": {"$in": res_ids}})} if res_ids else {}
    med_map = {str(m["_id"]): m for m in db.medications.find({"_id": {"$in": med_ids}})} if med_ids else {}
    user_map = {str(u["_id"]): u.get("name", "Staff") for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})} if user_ids else {}

    return jsonify(
        {
            "records": [_serialize_record(rec, res_map, med_map, user_map) for rec in records],
            "total": total,
            "page": page,
            "limit": limit,
        }
    ), 200


@administration_bp.route("/<record_id>", methods=["GET"])
@active_user_required
def get_administration_record(record_id):
    if not ObjectId.is_valid(record_id):
        return jsonify({"error": "Invalid record ID."}), 400
    db = get_db()
    rec = db.administration_records.find_one({"_id": ObjectId(record_id)})
    if not rec:
        return jsonify({"error": "Administration record not found."}), 404

    resident = db.residents.find_one({"_id": rec.get("resident_id")})
    med = db.medications.find_one({"_id": rec.get("medication_id")})
    user_ids = {rec.get("caregiver_id")}
    for c in rec.get("correction_history") or []:
        if c.get("corrected_by"):
            user_ids.add(c["corrected_by"])
    user_ids = [uid for uid in user_ids if uid]
    user_map = {str(u["_id"]): u.get("name", "Staff") for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})}

    return jsonify(
        {
            "record": _serialize_record(
                rec,
                {str(resident["_id"]): resident} if resident else {},
                {str(med["_id"]): med} if med else {},
                user_map,
                include_history=True,
            )
        }
    ), 200


@administration_bp.route("/<record_id>/correct", methods=["PUT"])
@role_required("admin")
def correct_record(record_id):
    if not ObjectId.is_valid(record_id):
        return jsonify({"error": "Invalid record ID."}), 400
    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip().lower()
    correction_reason = (data.get("correction_reason") or data.get("reason") or "").strip()
    dose_reason = (data.get("dose_reason") or "").strip()
    new_actual_time_str = (data.get("actual_administration_time") or "").strip()

    if new_status not in ("administered", "not_administered"):
        return jsonify({"error": "Status must be 'administered' or 'not_administered'."}), 400
    if not correction_reason:
        return jsonify({"error": "A correction reason is required for the audit trail."}), 400
    if new_status == "not_administered" and not dose_reason:
        dose_reason = correction_reason

    db = get_db()
    rec = db.administration_records.find_one({"_id": ObjectId(record_id)})
    if not rec:
        return jsonify({"error": "Administration record not found."}), 404

    new_actual_dt = rec.get("actual_administration_time")
    if new_status == "administered":
        if new_actual_time_str:
            try:
                if "T" in new_actual_time_str:
                    parsed = datetime.fromisoformat(new_actual_time_str.replace("Z", "+00:00"))
                    new_actual_dt = parsed if parsed.tzinfo else parsed.replace(tzinfo=get_tz())
                elif is_valid_time(new_actual_time_str):
                    y, m, d = map(int, rec["scheduled_date"].split("-"))
                    hh, mm = map(int, new_actual_time_str.split(":"))
                    new_actual_dt = datetime(y, m, d, hh, mm, tzinfo=get_tz())
                else:
                    return jsonify({"error": "Invalid actual administration time format."}), 400
            except ValueError:
                return jsonify({"error": "Invalid actual administration time format."}), 400
        elif not new_actual_dt:
            new_actual_dt = now_ist()
    else:
        new_actual_dt = None

    prev_actual = rec.get("actual_administration_time")
    previous_values = {
        "status": rec.get("status", ""),
        "reason": rec.get("reason", ""),
        "actual_administration_time": prev_actual.isoformat() if prev_actual else None,
    }
    new_values = {
        "status": new_status,
        "reason": dose_reason if new_status == "not_administered" else "",
        "actual_administration_time": new_actual_dt.isoformat() if new_actual_dt else None,
    }

    admin = get_current_user_doc()
    audit_entry = {
        "previous_values": previous_values,
        "new_values": new_values,
        "corrected_by": admin["_id"],
        "reason": correction_reason,
        "corrected_at": now_ist(),
    }

    db.administration_records.update_one(
        {"_id": ObjectId(record_id)},
        {
            "$set": {
                "status": new_status,
                "reason": new_values["reason"],
                "actual_administration_time": new_actual_dt,
            },
            "$push": {"correction_history": audit_entry},
        },
    )

    updated = db.administration_records.find_one({"_id": ObjectId(record_id)})
    resident = db.residents.find_one({"_id": updated.get("resident_id")})
    med = db.medications.find_one({"_id": updated.get("medication_id")})
    user_ids = [uid for uid in [updated.get("caregiver_id"), admin["_id"]] if uid]
    user_map = {str(u["_id"]): u.get("name", "Staff") for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})}

    return jsonify(
        {
            "record": _serialize_record(
                updated,
                {str(resident["_id"]): resident} if resident else {},
                {str(med["_id"]): med} if med else {},
                user_map,
                include_history=True,
            )
        }
    ), 200
