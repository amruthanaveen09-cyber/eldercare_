from datetime import timedelta
from flask import Blueprint, request, jsonify, Response
from middleware.auth import active_user_required
from services.report_service import build_summary_report, generate_records_csv
from services.time_utils import today_str, is_valid_date, now_ist

reports_bp = Blueprint("reports", __name__)


@reports_bp.route("/summary", methods=["GET"])
@active_user_required
def summary():
    t = now_ist().date()
    default_from = (t - timedelta(days=6)).strftime("%Y-%m-%d")
    from_date = (request.args.get("from") or default_from).strip()
    to_date = (request.args.get("to") or today_str()).strip()

    if not is_valid_date(from_date) or not is_valid_date(to_date):
        return jsonify({"error": "Invalid date range. Use YYYY-MM-DD."}), 400
    if from_date > to_date:
        return jsonify({"error": "'from' date cannot be after 'to' date."}), 400
    # Cap range to 90 days for responsiveness
    data = build_summary_report(from_date, to_date)
    return jsonify(data), 200


@reports_bp.route("/weekly", methods=["GET"])
@active_user_required
def weekly():
    t = now_ist().date()
    from_date = (t - timedelta(days=6)).strftime("%Y-%m-%d")
    to_date = t.strftime("%Y-%m-%d")
    data = build_summary_report(from_date, to_date)
    return jsonify({"daily": data["daily"], "from_date": from_date, "to_date": to_date}), 200


@reports_bp.route("/export", methods=["GET"])
@active_user_required
def export_csv():
    from_date = (request.args.get("from") or "").strip() or None
    to_date = (request.args.get("to") or "").strip() or None
    status = (request.args.get("status") or "").strip().lower() or None
    resident_id = (request.args.get("resident_id") or "").strip() or None

    if from_date and not is_valid_date(from_date):
        return jsonify({"error": "Invalid 'from' date."}), 400
    if to_date and not is_valid_date(to_date):
        return jsonify({"error": "Invalid 'to' date."}), 400

    csv_data = generate_records_csv(from_date=from_date, to_date=to_date, status=status, resident_id=resident_id)
    filename = f"eldercare-records-{today_str()}.csv"
    return Response(
        csv_data,
        mimetype="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
