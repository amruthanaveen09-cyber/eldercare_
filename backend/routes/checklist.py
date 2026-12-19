from flask import Blueprint, request, jsonify
from pymongo.errors import DuplicateKeyError
from config.db import get_db
from middleware.auth import active_user_required, get_current_user_doc
from services.schedule_service import build_schedule_for_date
from services.settings_service import get_app_settings
from services.time_utils import today_str, is_valid_date, get_current_round, now_ist
from services.notification_service import notify_all_active_users

checklist_bp = Blueprint("checklist", __name__)
VALID_ROUNDS = ("Morning", "Afternoon", "Evening", "Night")


@checklist_bp.route("", methods=["GET"])
@active_user_required
def get_checklist():
    settings = get_app_settings()
    date_str = (request.args.get("date") or today_str()).strip()
    if not is_valid_date(date_str):
        return jsonify({"error": "Invalid date format. Use YYYY-MM-DD."}), 400

    round_name = (request.args.get("round") or get_current_round(settings["rounds"])).strip()
    if round_name not in VALID_ROUNDS:
        return jsonify({"error": "Round must be Morning, Afternoon, Evening, or Night."}), 400

    search = (request.args.get("search") or "").strip() or None
    only_pending = (request.args.get("only_pending") or "false").lower() == "true"

    all_slots = build_schedule_for_date(date_str, round_filter=round_name)
    total_doses = len(all_slots)
    given = sum(1 for s in all_slots if s["status"] == "administered")
    not_given = sum(1 for s in all_slots if s["status"] == "not_administered")
    missed = sum(1 for s in all_slots if s["status"] == "missed")
    pending = sum(1 for s in all_slots if s["status"] == "pending")

    filtered = build_schedule_for_date(date_str, round_filter=round_name, search=search)
    if only_pending:
        filtered = [s for s in filtered if s["status"] in ("pending", "missed")]

    # Group by resident
    grouped_map = {}
    for s in filtered:
        rid = s["resident_id"]
        if rid not in grouped_map:
            grouped_map[rid] = {
                "resident_id": rid,
                "resident_code": s["resident_code"],
                "resident_name": s["resident_name"],
                "room_number": s["room_number"],
                "allergies": s["allergies"],
                "doses": [],
            }
        grouped_map[rid]["doses"].append(s)

    groups = sorted(grouped_map.values(), key=lambda g: (g["room_number"], g["resident_name"]))

    db = get_db()
    signoff = db.round_signoffs.find_one({"date": date_str, "round": round_name})
    signoff_data = None
    if signoff:
        cg = db.users.find_one({"_id": signoff.get("caregiver_id")}, {"name": 1})
        signoff_data = {
            "id": str(signoff["_id"]),
            "date": signoff["date"],
            "round": signoff["round"],
            "caregiver_name": cg.get("name", "Staff") if cg else "Staff",
            "completed_at": signoff["completed_at"].isoformat() if signoff.get("completed_at") else None,
            "total_doses": signoff.get("total_doses", 0),
            "given": signoff.get("given", 0),
            "not_given": signoff.get("not_given", 0),
        }

    return jsonify(
        {
            "date": date_str,
            "round": round_name,
            "current_round": get_current_round(settings["rounds"]),
            "is_past": date_str < today_str(),
            "is_future": date_str > today_str(),
            "summary": {
                "total": total_doses,
                "given": given,
                "not_given": not_given,
                "pending": pending,
                "missed": missed,
                "all_handled": total_doses > 0 and (given + not_given) == total_doses,
            },
            "signoff": signoff_data,
            "groups": groups,
        }
    ), 200


@checklist_bp.route("/signoff", methods=["POST"])
@active_user_required
def signoff_round():
    data = request.get_json(silent=True) or {}
    date_str = (data.get("date") or today_str()).strip()
    round_name = (data.get("round") or "").strip()

    if not is_valid_date(date_str):
        return jsonify({"error": "Invalid date format."}), 400
    if date_str > today_str():
        return jsonify({"error": "Cannot sign off a future date's round."}), 400
    if round_name not in VALID_ROUNDS:
        return jsonify({"error": "Invalid round name."}), 400

    slots = build_schedule_for_date(date_str, round_filter=round_name)
    if not slots:
        return jsonify({"error": "No scheduled doses found for this round."}), 400

    given = sum(1 for s in slots if s["status"] == "administered")
    not_given = sum(1 for s in slots if s["status"] == "not_administered")
    if given + not_given < len(slots):
        return jsonify(
            {"error": "Every dose in this round must be ticked or have a reason recorded before sign-off."}
        ), 400

    user = get_current_user_doc()
    db = get_db()
    now = now_ist()
    doc = {
        "date": date_str,
        "round": round_name,
        "caregiver_id": user["_id"],
        "completed_at": now,
        "total_doses": len(slots),
        "given": given,
        "not_given": not_given,
    }
    try:
        res = db.round_signoffs.insert_one(doc)
    except DuplicateKeyError:
        return jsonify({"error": f"{round_name} round for {date_str} has already been signed off."}), 409

    notify_all_active_users(
        f"{round_name} round completed on {date_str} by {user.get('name', 'Staff')} ({given}/{len(slots)} given).",
        ntype="round",
        link=f"/checklist?date={date_str}&round={round_name}",
    )

    return jsonify(
        {
            "signoff": {
                "id": str(res.inserted_id),
                "date": date_str,
                "round": round_name,
                "caregiver_name": user.get("name", "Staff"),
                "completed_at": now.isoformat(),
                "total_doses": len(slots),
                "given": given,
                "not_given": not_given,
            }
        }
    ), 201


@checklist_bp.route("/signoffs", methods=["GET"])
@active_user_required
def list_signoffs():
    date_str = (request.args.get("date") or "").strip()
    db = get_db()
    query = {}
    if date_str:
        if not is_valid_date(date_str):
            return jsonify({"error": "Invalid date format."}), 400
        query["date"] = date_str

    docs = list(db.round_signoffs.find(query).sort([("date", -1), ("completed_at", -1)]).limit(50))
    cg_ids = list({d["caregiver_id"] for d in docs if d.get("caregiver_id")})
    cg_map = {str(u["_id"]): u.get("name", "Staff") for u in db.users.find({"_id": {"$in": cg_ids}}, {"name": 1})}

    return jsonify(
        {
            "signoffs": [
                {
                    "id": str(d["_id"]),
                    "date": d["date"],
                    "round": d["round"],
                    "caregiver_name": cg_map.get(str(d.get("caregiver_id")), "Staff"),
                    "completed_at": d["completed_at"].isoformat() if d.get("completed_at") else None,
                    "total_doses": d.get("total_doses", 0),
                    "given": d.get("given", 0),
                    "not_given": d.get("not_given", 0),
                }
                for d in docs
            ]
        }
    ), 200
