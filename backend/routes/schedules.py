from flask import Blueprint, request, jsonify
from middleware.auth import active_user_required
from services.schedule_service import build_schedule_for_date, get_dashboard_counts
from services.time_utils import today_str, is_valid_date, now_ist, get_current_round
from services.settings_service import get_app_settings

schedules_bp = Blueprint("schedules", __name__)


@schedules_bp.route("/today", methods=["GET"])
@active_user_required
def schedule_today():
    round_filter = (request.args.get("round") or "").strip() or None
    status_filter = (request.args.get("status") or "").strip() or None
    resident_id = (request.args.get("resident_id") or "").strip() or None
    search = (request.args.get("search") or "").strip() or None

    t = today_str()
    slots = build_schedule_for_date(
        t,
        round_filter=round_filter,
        status_filter=status_filter,
        resident_id_filter=resident_id,
        search=search,
    )
    stats = get_dashboard_counts(t)
    settings = get_app_settings()
    return jsonify(
        {
            "date": t,
            "current_time_ist": now_ist().strftime("%H:%M:%S"),
            "current_round": get_current_round(settings["rounds"]),
            "stats": stats,
            "slots": slots,
        }
    ), 200


@schedules_bp.route("", methods=["GET"])
@active_user_required
def schedule_by_date():
    date_str = (request.args.get("date") or today_str()).strip()
    if not is_valid_date(date_str):
        return jsonify({"error": "Invalid date format. Use YYYY-MM-DD."}), 400
    round_filter = (request.args.get("round") or "").strip() or None
    status_filter = (request.args.get("status") or "").strip() or None
    resident_id = (request.args.get("resident_id") or "").strip() or None
    search = (request.args.get("search") or "").strip() or None

    slots = build_schedule_for_date(
        date_str,
        round_filter=round_filter,
        status_filter=status_filter,
        resident_id_filter=resident_id,
        search=search,
    )
    return jsonify(
        {
            "date": date_str,
            "is_future": date_str > today_str(),
            "is_past": date_str < today_str(),
            "slots": slots,
        }
    ), 200


@schedules_bp.route("/due", methods=["GET"])
@active_user_required
def due_doses():
    """Return pending or missed doses for today within pre-alert window or overdue."""
    try:
        window = int(request.args.get("window", 15))
    except ValueError:
        window = 15
    window = max(0, min(120, window))

    t = today_str()
    slots = build_schedule_for_date(t)
    due = []
    for s in slots:
        if s["status"] in ("administered", "not_administered"):
            continue
        # minutes_until_due <= window means upcoming pre-alert, due now (<= 0), or overdue (< 0)
        if s["minutes_until_due"] <= window:
            due.append(s)

    return jsonify(
        {
            "date": t,
            "server_time_ist": now_ist().isoformat(),
            "window_min": window,
            "due": due,
        }
    ), 200
