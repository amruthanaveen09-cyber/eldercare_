from bson import ObjectId
from config.db import get_db
from services.settings_service import get_app_settings
from services.time_utils import (
    now_ist,
    today_str,
    get_round_for_time,
    slot_datetime_ist,
    parse_minutes,
)


def compute_slot_status(date_str: str, time_str: str, record: dict, grace_period_min: int, current_dt=None) -> str:
    """Single source of truth for Pending / Missed / Administered / Not Administered."""
    if record:
        return record.get("status", "administered")
    now = current_dt or now_ist()
    slot_dt = slot_datetime_ist(date_str, time_str)
    # Future dates or future times within grace period are pending
    elapsed_min = (now - slot_dt).total_seconds() / 60.0
    if elapsed_min > grace_period_min:
        return "missed"
    return "pending"


def build_schedule_for_date(
    date_str: str,
    round_filter: str = None,
    status_filter: str = None,
    resident_id_filter: str = None,
    search: str = None,
    include_archived: bool = False,
):
    """
    Dynamically build all dose slots for `date_str` from active medications
    whose date range covers `date_str`, merged with existing administration_records.
    """
    db = get_db()
    settings = get_app_settings()
    grace_period_min = settings["grace_period_min"]
    rounds_cfg = settings["rounds"]
    current_dt = now_ist()

    resident_query = {}
    if not include_archived:
        resident_query["is_archived"] = {"$ne": True}
    if resident_id_filter and ObjectId.is_valid(resident_id_filter):
        resident_query["_id"] = ObjectId(resident_id_filter)

    residents = list(db.residents.find(resident_query))
    resident_map = {str(r["_id"]): r for r in residents}
    if not resident_map:
        return []

    med_query = {
        "status": "active",
        "start_date": {"$lte": date_str},
        "$or": [{"end_date": None}, {"end_date": ""}, {"end_date": {"$gte": date_str}}],
        "resident_id": {"$in": [ObjectId(rid) for rid in resident_map.keys()]},
    }
    meds = list(db.medications.find(med_query))
    if not meds:
        return []

    med_ids = [m["_id"] for m in meds]
    records = list(
        db.administration_records.find(
            {"scheduled_date": date_str, "medication_id": {"$in": med_ids}}
        )
    )
    record_map = {
        (str(rec["medication_id"]), rec["scheduled_time"]): rec for rec in records
    }

    # Lookup caregiver names for records
    caregiver_ids = list({rec["caregiver_id"] for rec in records if rec.get("caregiver_id")})
    caregiver_map = {}
    if caregiver_ids:
        for u in db.users.find({"_id": {"$in": caregiver_ids}}, {"name": 1}):
            caregiver_map[str(u["_id"])] = u.get("name", "Staff")

    search_lc = (search or "").strip().lower()
    slots = []

    for med in meds:
        rid = str(med["resident_id"])
        resident = resident_map.get(rid)
        if not resident:
            continue
        for t in med.get("scheduled_times") or []:
            slot_round = get_round_for_time(t, rounds_cfg)
            if round_filter and slot_round.lower() != round_filter.lower():
                continue

            rec = record_map.get((str(med["_id"]), t))
            status = compute_slot_status(date_str, t, rec, grace_period_min, current_dt)

            if status_filter and status.lower() != status_filter.lower():
                continue

            if search_lc:
                hay = f"{resident.get('name','')} {resident.get('resident_id','')} {resident.get('room_number','')} {med.get('medicine_name','')}".lower()
                if search_lc not in hay:
                    continue

            slot_dt = slot_datetime_ist(date_str, t)
            diff_min = round((slot_dt - current_dt).total_seconds() / 60.0, 1)

            slots.append(
                {
                    "slot_key": f"{str(med['_id'])}_{date_str}_{t}",
                    "medication_id": str(med["_id"]),
                    "resident_id": rid,
                    "resident_code": resident.get("resident_id", ""),
                    "resident_name": resident.get("name", ""),
                    "room_number": resident.get("room_number", ""),
                    "allergies": resident.get("allergies", ""),
                    "medicine_name": med.get("medicine_name", ""),
                    "dosage": med.get("dosage", ""),
                    "instructions": med.get("instructions", ""),
                    "frequency": med.get("frequency", ""),
                    "scheduled_date": date_str,
                    "scheduled_time": t,
                    "round": slot_round,
                    "status": status,
                    "minutes_until_due": diff_min,
                    "record_id": str(rec["_id"]) if rec else None,
                    "actual_administration_time": rec.get("actual_administration_time").isoformat()
                    if rec and rec.get("actual_administration_time")
                    else None,
                    "reason": rec.get("reason", "") if rec else "",
                    "caregiver_name": caregiver_map.get(str(rec["caregiver_id"]), "")
                    if rec and rec.get("caregiver_id")
                    else "",
                    "is_corrected": bool(rec and rec.get("correction_history")),
                }
            )

    slots.sort(key=lambda s: (parse_minutes(s["scheduled_time"]), s["room_number"], s["resident_name"], s["medicine_name"]))
    return slots


def get_next_due_slot(slots: list):
    """Return the closest upcoming or currently due pending slot."""
    pending = [s for s in slots if s["status"] == "pending"]
    if not pending:
        return None
    pending.sort(key=lambda s: s["minutes_until_due"])
    return pending[0]


def get_dashboard_counts(date_str: str = None):
    db = get_db()
    target_date = date_str or today_str()
    slots = build_schedule_for_date(target_date)
    total_residents = db.residents.count_documents({"is_archived": {"$ne": True}})
    active_meds = db.medications.count_documents({"status": "active"})
    administered = sum(1 for s in slots if s["status"] == "administered")
    pending = sum(1 for s in slots if s["status"] == "pending")
    missed = sum(1 for s in slots if s["status"] == "missed")
    not_administered = sum(1 for s in slots if s["status"] == "not_administered")

    return {
        "date": target_date,
        "total_residents": total_residents,
        "active_medications": active_meds,
        "today_scheduled": len(slots),
        "administered": administered,
        "pending": pending,
        "missed": missed,
        "not_administered": not_administered,
        "next_due": get_next_due_slot(slots),
    }
