import csv
import io
from bson import ObjectId
from config.db import get_db
from services.schedule_service import build_schedule_for_date
from services.time_utils import date_range_list, today_str, now_ist


def build_summary_report(from_date: str, to_date: str):
    db = get_db()
    days = date_range_list(from_date, to_date)
    total_scheduled = 0
    administered = 0
    pending = 0
    missed = 0
    not_administered = 0
    daily = []
    missed_by_resident = {}

    for d in days:
        slots = build_schedule_for_date(d)
        d_admin = sum(1 for s in slots if s["status"] == "administered")
        d_pend = sum(1 for s in slots if s["status"] == "pending")
        d_miss = sum(1 for s in slots if s["status"] == "missed")
        d_not = sum(1 for s in slots if s["status"] == "not_administered")

        total_scheduled += len(slots)
        administered += d_admin
        pending += d_pend
        missed += d_miss
        not_administered += d_not

        for s in slots:
            if s["status"] == "missed":
                key = (s["resident_id"], s["resident_name"], s["room_number"])
                missed_by_resident[key] = missed_by_resident.get(key, 0) + 1

        daily.append(
            {
                "date": d,
                "label": d[5:],
                "scheduled": len(slots),
                "administered": d_admin,
                "pending": d_pend,
                "missed": d_miss,
                "not_administered": d_not,
            }
        )

    due_so_far = administered + missed + not_administered
    adherence_rate = round((administered / due_so_far) * 100, 1) if due_so_far > 0 else 0.0

    missed_list = [
        {"resident_id": k[0], "resident_name": k[1], "room_number": k[2], "missed_count": v}
        for k, v in sorted(missed_by_resident.items(), key=lambda x: -x[1])
    ][:10]

    total_residents = db.residents.count_documents({"is_archived": {"$ne": True}})
    active_medications = db.medications.count_documents({"status": "active"})

    return {
        "from_date": from_date,
        "to_date": to_date,
        "total_residents": total_residents,
        "active_medications": active_medications,
        "total_scheduled": total_scheduled,
        "administered": administered,
        "pending": pending,
        "missed": missed,
        "not_administered": not_administered,
        "adherence_rate": adherence_rate,
        "daily": daily,
        "distribution": [
            {"name": "Administered", "value": administered, "key": "administered"},
            {"name": "Pending", "value": pending, "key": "pending"},
            {"name": "Missed", "value": missed, "key": "missed"},
            {"name": "Not Administered", "value": not_administered, "key": "not_administered"},
        ],
        "missed_by_resident": missed_list,
    }


def generate_records_csv(from_date: str = None, to_date: str = None, status: str = None, resident_id: str = None) -> str:
    db = get_db()
    query = {}
    if from_date or to_date:
        query["scheduled_date"] = {}
        if from_date:
            query["scheduled_date"]["$gte"] = from_date
        if to_date:
            query["scheduled_date"]["$lte"] = to_date
    if status:
        query["status"] = status
    if resident_id and ObjectId.is_valid(resident_id):
        query["resident_id"] = ObjectId(resident_id)

    records = list(
        db.administration_records.find(query).sort([("scheduled_date", -1), ("scheduled_time", -1)])
    )

    resident_map = {str(r["_id"]): r for r in db.residents.find({})}
    med_map = {str(m["_id"]): m for m in db.medications.find({})}
    user_map = {str(u["_id"]): u.get("name", "") for u in db.users.find({}, {"name": 1})}

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Date",
            "Scheduled Time",
            "Resident ID",
            "Resident Name",
            "Room",
            "Medicine",
            "Dosage",
            "Actual Administration Time",
            "Status",
            "Reason",
            "Caregiver",
            "Corrected",
        ]
    )

    for rec in records:
        res = resident_map.get(str(rec.get("resident_id")), {})
        med = med_map.get(str(rec.get("medication_id")), {})
        actual_dt = rec.get("actual_administration_time")
        actual_str = actual_dt.strftime("%Y-%m-%d %H:%M:%S") if actual_dt else ""
        writer.writerow(
            [
                rec.get("scheduled_date", ""),
                rec.get("scheduled_time", ""),
                res.get("resident_id", ""),
                res.get("name", ""),
                res.get("room_number", ""),
                med.get("medicine_name", ""),
                med.get("dosage", ""),
                actual_str,
                rec.get("status", ""),
                rec.get("reason", ""),
                user_map.get(str(rec.get("caregiver_id")), ""),
                "Yes" if rec.get("correction_history") else "No",
            ]
        )

    return buf.getvalue()
