import os
import re
from datetime import timedelta
from flask import Blueprint, request, jsonify, Response
from bson import ObjectId
from werkzeug.utils import secure_filename
from config.db import get_db, get_gridfs
from config.settings import Config
from middleware.auth import active_user_required, role_required, get_current_user_doc
from services.time_utils import now_ist, today_str, is_valid_date, get_tz
from services.notification_service import notify_admins

medical_reports_bp = Blueprint("medical_reports", __name__)

VALID_REPORT_TYPES = (
    "Lab Test",
    "Prescription",
    "Discharge Summary",
    "X-Ray",
    "Scan (CT/MRI/Ultrasound)",
    "ECG",
    "Doctor Consultation",
    "Vaccination Record",
    "Other",
)

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_FILES_PER_REPORT = 5


def _detect_magic_mime(header_bytes: bytes, ext: str):
    """Validate file magic bytes against allowed extension."""
    if ext == ".pdf" and header_bytes.startswith(b"%PDF-"):
        return "application/pdf"
    if ext in (".jpg", ".jpeg") and header_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if ext == ".png" and header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return None


def _parse_tags(raw_tags) -> list:
    if isinstance(raw_tags, list):
        items = raw_tags
    elif isinstance(raw_tags, str):
        items = raw_tags.split(",")
    else:
        items = []
    cleaned = []
    seen = set()
    for item in items:
        t = str(item).strip().lower()
        if t and t not in seen:
            seen.add(t)
            cleaned.append(t[:40])
        if len(cleaned) >= 10:
            break
    return cleaned


def _log_access(db, report_id, user_id, action: str):
    db.report_access_logs.insert_one(
        {
            "report_id": report_id,
            "user_id": user_id,
            "action": action,
            "timestamp": now_ist(),
        }
    )


def _can_caregiver_edit(report_doc: dict, user_doc: dict) -> bool:
    if user_doc.get("role") == "admin":
        return True
    if str(report_doc.get("uploaded_by")) != str(user_doc.get("_id")):
        return False
    created_at = report_doc.get("created_at")
    if not created_at:
        return False
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=get_tz())
    return (now_ist() - created_at) <= timedelta(hours=24)


def serialize_medical_report(doc: dict, res_map: dict, user_map: dict, current_user: dict = None) -> dict:
    rid = str(doc.get("resident_id"))
    res = res_map.get(rid, {})
    uid = str(doc.get("uploaded_by")) if doc.get("uploaded_by") else ""
    files = []
    for f in doc.get("files") or []:
        files.append(
            {
                "file_id": str(f.get("gridfs_id")),
                "original_name": f.get("original_name", "document"),
                "content_type": f.get("content_type", "application/octet-stream"),
                "size_bytes": f.get("size_bytes", 0),
            }
        )
    can_edit = _can_caregiver_edit(doc, current_user) if current_user else False
    return {
        "id": str(doc["_id"]),
        "resident_id": rid,
        "resident_code": res.get("resident_id", ""),
        "resident_name": res.get("name", ""),
        "room_number": res.get("room_number", ""),
        "title": doc.get("title", ""),
        "report_type": doc.get("report_type", "Other"),
        "report_date": doc.get("report_date", ""),
        "doctor_or_lab": doc.get("doctor_or_lab", ""),
        "notes": doc.get("notes", ""),
        "tags": doc.get("tags") or [],
        "files": files,
        "file_count": len(files),
        "uploaded_by": uid,
        "uploaded_by_name": user_map.get(uid, "Staff"),
        "is_deleted": bool(doc.get("is_deleted", False)),
        "deleted_at": doc.get("deleted_at").isoformat() if doc.get("deleted_at") else None,
        "created_at": doc.get("created_at").isoformat() if doc.get("created_at") else None,
        "updated_at": doc.get("updated_at").isoformat() if doc.get("updated_at") else None,
        "can_edit": can_edit,
    }


def _validate_and_store_files(file_storages: list, fs):
    """Validate uploaded FileStorage objects and store them in GridFS."""
    max_bytes = Config.MAX_REPORT_FILE_MB * 1024 * 1024
    if len(file_storages) > MAX_FILES_PER_REPORT:
        return None, (f"A maximum of {MAX_FILES_PER_REPORT} files is allowed per report.", 400)

    validated = []
    for f in file_storages:
        raw_name = (f.filename or "").strip()
        if not raw_name:
            continue
        safe_name = secure_filename(raw_name) or "report_file"
        _, ext = os.path.splitext(safe_name.lower())
        if ext not in ALLOWED_EXTENSIONS:
            return None, (
                f"Unsupported file type '{ext or 'unknown'}'. Only PDF, JPG, JPEG, and PNG files are allowed.",
                415,
            )

        data = f.read()
        size_bytes = len(data)
        if size_bytes == 0:
            return None, (f"File '{safe_name}' is empty.", 400)
        if size_bytes > max_bytes:
            return None, (
                f"File '{safe_name}' exceeds the {Config.MAX_REPORT_FILE_MB} MB size limit.",
                413,
            )

        mime = _detect_magic_mime(data[:16], ext)
        if not mime:
            return None, (
                f"File '{safe_name}' content does not match a valid {ext.upper()} document.",
                415,
            )

        validated.append(
            {
                "original_name": safe_name,
                "content_type": mime,
                "size_bytes": size_bytes,
                "data": data,
            }
        )

    if not validated:
        return None, ("Please attach at least one valid PDF, JPG, JPEG, or PNG file.", 400)

    stored = []
    for item in validated:
        gid = fs.put(
            item["data"],
            filename=item["original_name"],
            content_type=item["content_type"],
        )
        stored.append(
            {
                "gridfs_id": gid,
                "original_name": item["original_name"],
                "content_type": item["content_type"],
                "size_bytes": item["size_bytes"],
            }
        )
    return stored, None


@medical_reports_bp.route("", methods=["GET"])
@active_user_required
def list_medical_reports():
    db = get_db()
    user = get_current_user_doc()

    resident_id = (request.args.get("resident_id") or "").strip()
    report_type = (request.args.get("type") or "").strip()
    from_date = (request.args.get("from") or "").strip()
    to_date = (request.args.get("to") or "").strip()
    search = (request.args.get("search") or "").strip()
    tag = (request.args.get("tag") or "").strip().lower()
    sort_by = (request.args.get("sort") or "date_desc").strip()
    include_deleted = (request.args.get("include_deleted") or "false").lower() == "true"

    try:
        page = max(1, int(request.args.get("page", 1)))
    except ValueError:
        page = 1
    try:
        limit = min(50, max(1, int(request.args.get("limit", 15))))
    except ValueError:
        limit = 15

    query = {}
    if not (include_deleted and user.get("role") == "admin"):
        query["is_deleted"] = {"$ne": True}

    if resident_id:
        if not ObjectId.is_valid(resident_id):
            return jsonify({"error": "Invalid resident_id."}), 400
        query["resident_id"] = ObjectId(resident_id)

    if report_type:
        query["report_type"] = report_type

    if from_date or to_date:
        date_q = {}
        if from_date:
            if not is_valid_date(from_date):
                return jsonify({"error": "Invalid 'from' date format. Use YYYY-MM-DD."}), 400
            date_q["$gte"] = from_date
        if to_date:
            if not is_valid_date(to_date):
                return jsonify({"error": "Invalid 'to' date format. Use YYYY-MM-DD."}), 400
            date_q["$lte"] = to_date
        query["report_date"] = date_q

    if tag:
        query["tags"] = tag

    if search:
        rx = re.compile(re.escape(search), re.IGNORECASE)
        matching_res_ids = [
            r["_id"]
            for r in db.residents.find(
                {"$or": [{"name": rx}, {"resident_id": rx}]},
                {"_id": 1},
            )
        ]
        or_clauses = [
            {"title": rx},
            {"doctor_or_lab": rx},
            {"notes": rx},
            {"tags": rx},
        ]
        if matching_res_ids:
            or_clauses.append({"resident_id": {"$in": matching_res_ids}})
        query["$or"] = or_clauses

    sort_spec = [("report_date", -1), ("created_at", -1)]
    if sort_by == "date_asc":
        sort_spec = [("report_date", 1), ("created_at", 1)]
    elif sort_by == "uploaded_desc":
        sort_spec = [("created_at", -1)]

    total = db.medical_reports.count_documents(query)
    skip = (page - 1) * limit
    docs = list(db.medical_reports.find(query).sort(sort_spec).skip(skip).limit(limit))

    res_ids = list({d["resident_id"] for d in docs if d.get("resident_id")})
    user_ids = list({d["uploaded_by"] for d in docs if d.get("uploaded_by")})
    res_map = {
        str(r["_id"]): r
        for r in db.residents.find({"_id": {"$in": res_ids}}, {"name": 1, "resident_id": 1, "room_number": 1})
    } if res_ids else {}
    user_map = {
        str(u["_id"]): u.get("name", "Staff")
        for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})
    } if user_ids else {}

    reports = [serialize_medical_report(d, res_map, user_map, user) for d in docs]
    return jsonify(
        {
            "reports": reports,
            "total": total,
            "page": page,
            "limit": limit,
            "pages": max(1, (total + limit - 1) // limit),
        }
    ), 200


@medical_reports_bp.route("", methods=["POST"])
@active_user_required
def upload_medical_report():
    db = get_db()
    fs = get_gridfs()
    user = get_current_user_doc()

    resident_id = (request.form.get("resident_id") or "").strip()
    title = (request.form.get("title") or "").strip()
    report_type = (request.form.get("report_type") or "").strip()
    report_date = (request.form.get("report_date") or "").strip()
    doctor_or_lab = (request.form.get("doctor_or_lab") or "").strip()
    notes = (request.form.get("notes") or "").strip()
    tags = _parse_tags(request.form.get("tags") or "")

    if not resident_id or not ObjectId.is_valid(resident_id):
        return jsonify({"error": "Please select a valid resident."}), 400
    resident = db.residents.find_one({"_id": ObjectId(resident_id)})
    if not resident:
        return jsonify({"error": "Resident not found."}), 404
    if resident.get("is_archived"):
        return jsonify({"error": "Cannot upload reports for an archived resident."}), 400

    if not title:
        return jsonify({"error": "Report title is required."}), 400
    if report_type not in VALID_REPORT_TYPES:
        return jsonify({"error": "Please select a valid report type."}), 400
    if not is_valid_date(report_date):
        return jsonify({"error": "Valid report date (YYYY-MM-DD) is required."}), 400
    if report_date > today_str():
        return jsonify({"error": "Report date cannot be in the future."}), 400
    if len(notes) > 500:
        return jsonify({"error": "Notes cannot exceed 500 characters."}), 400

    files = request.files.getlist("files")
    if not files and "file" in request.files:
        files = request.files.getlist("file")

    stored_files, err = _validate_and_store_files(files, fs)
    if err:
        return jsonify({"error": err[0]}), err[1]

    now = now_ist()
    doc = {
        "resident_id": resident["_id"],
        "title": title,
        "report_type": report_type,
        "report_date": report_date,
        "doctor_or_lab": doctor_or_lab,
        "notes": notes,
        "tags": tags,
        "files": stored_files,
        "uploaded_by": user["_id"],
        "is_deleted": False,
        "deleted_by": None,
        "deleted_at": None,
        "created_at": now,
        "updated_at": now,
    }
    res = db.medical_reports.insert_one(doc)
    doc["_id"] = res.inserted_id

    _log_access(db, doc["_id"], user["_id"], "upload")

    notify_admins(
        f"New {report_type} report uploaded for {resident['name']} (Room {resident.get('room_number', '')}) by {user.get('name', 'Staff')}.",
        ntype="report",
        link="/medical-reports",
        exclude_user_id=user["_id"],
    )

    res_map = {str(resident["_id"]): resident}
    user_map = {str(user["_id"]): user.get("name", "Staff")}
    return jsonify({"report": serialize_medical_report(doc, res_map, user_map, user)}), 201


@medical_reports_bp.route("/<report_id>", methods=["GET"])
@active_user_required
def get_medical_report(report_id):
    if not ObjectId.is_valid(report_id):
        return jsonify({"error": "Invalid report ID."}), 400
    db = get_db()
    user = get_current_user_doc()
    doc = db.medical_reports.find_one({"_id": ObjectId(report_id)})
    if not doc or (doc.get("is_deleted") and user.get("role") != "admin"):
        return jsonify({"error": "Medical report not found."}), 404

    res = db.residents.find_one({"_id": doc["resident_id"]}, {"name": 1, "resident_id": 1, "room_number": 1}) or {}
    uploader = db.users.find_one({"_id": doc.get("uploaded_by")}, {"name": 1}) or {}
    res_map = {str(doc["resident_id"]): res}
    user_map = {str(doc.get("uploaded_by")): uploader.get("name", "Staff")}
    return jsonify({"report": serialize_medical_report(doc, res_map, user_map, user)}), 200


@medical_reports_bp.route("/<report_id>", methods=["PUT"])
@active_user_required
def update_medical_report(report_id):
    if not ObjectId.is_valid(report_id):
        return jsonify({"error": "Invalid report ID."}), 400
    db = get_db()
    fs = get_gridfs()
    user = get_current_user_doc()

    doc = db.medical_reports.find_one({"_id": ObjectId(report_id)})
    if not doc or doc.get("is_deleted"):
        return jsonify({"error": "Medical report not found."}), 404

    if not _can_caregiver_edit(doc, user):
        return jsonify({"error": "You can only edit reports you uploaded within the last 24 hours."}), 403

    if request.content_type and "multipart/form-data" in request.content_type:
        payload = request.form
        remove_ids_raw = request.form.get("remove_file_ids") or ""
        remove_ids = {x.strip() for x in remove_ids_raw.split(",") if x.strip()}
        new_files = request.files.getlist("files")
    else:
        payload = request.get_json(silent=True) or {}
        remove_ids = {str(x).strip() for x in (payload.get("remove_file_ids") or [])}
        new_files = []

    title = (payload.get("title") if payload.get("title") is not None else doc.get("title", "")).strip()
    report_type = (payload.get("report_type") if payload.get("report_type") is not None else doc.get("report_type", "")).strip()
    report_date = (payload.get("report_date") if payload.get("report_date") is not None else doc.get("report_date", "")).strip()
    doctor_or_lab = (payload.get("doctor_or_lab") if payload.get("doctor_or_lab") is not None else doc.get("doctor_or_lab", "")).strip()
    notes = (payload.get("notes") if payload.get("notes") is not None else doc.get("notes", "")).strip()
    tags = _parse_tags(payload.get("tags")) if "tags" in payload else (doc.get("tags") or [])

    if not title:
        return jsonify({"error": "Report title is required."}), 400
    if report_type not in VALID_REPORT_TYPES:
        return jsonify({"error": "Please select a valid report type."}), 400
    if not is_valid_date(report_date) or report_date > today_str():
        return jsonify({"error": "Report date must be a valid date not in the future."}), 400
    if len(notes) > 500:
        return jsonify({"error": "Notes cannot exceed 500 characters."}), 400

    kept_files = []
    removed_gridfs_ids = []
    for f in doc.get("files") or []:
        if str(f.get("gridfs_id")) in remove_ids:
            removed_gridfs_ids.append(f.get("gridfs_id"))
        else:
            kept_files.append(f)

    added_files = []
    valid_new = [f for f in new_files if (f.filename or "").strip()]
    if valid_new:
        if len(kept_files) + len(valid_new) > MAX_FILES_PER_REPORT:
            return jsonify({"error": f"A maximum of {MAX_FILES_PER_REPORT} files is allowed per report."}), 400
        added_files, err = _validate_and_store_files(valid_new, fs)
        if err:
            return jsonify({"error": err[0]}), err[1]

    final_files = kept_files + added_files
    if len(final_files) == 0:
        return jsonify({"error": "A report must keep at least one attached file."}), 400

    for gid in removed_gridfs_ids:
        try:
            fs.delete(gid)
        except Exception:
            pass

    now = now_ist()
    db.medical_reports.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "title": title,
                "report_type": report_type,
                "report_date": report_date,
                "doctor_or_lab": doctor_or_lab,
                "notes": notes,
                "tags": tags,
                "files": final_files,
                "updated_at": now,
            }
        },
    )
    _log_access(db, doc["_id"], user["_id"], "edit")

    updated = db.medical_reports.find_one({"_id": doc["_id"]})
    res = db.residents.find_one({"_id": updated["resident_id"]}, {"name": 1, "resident_id": 1, "room_number": 1}) or {}
    uploader = db.users.find_one({"_id": updated.get("uploaded_by")}, {"name": 1}) or {}
    return jsonify(
        {
            "report": serialize_medical_report(
                updated,
                {str(updated["resident_id"]): res},
                {str(updated.get("uploaded_by")): uploader.get("name", "Staff")},
                user,
            )
        }
    ), 200


@medical_reports_bp.route("/<report_id>", methods=["DELETE"])
@role_required("admin")
def soft_delete_medical_report(report_id):
    if not ObjectId.is_valid(report_id):
        return jsonify({"error": "Invalid report ID."}), 400
    db = get_db()
    user = get_current_user_doc()
    doc = db.medical_reports.find_one({"_id": ObjectId(report_id)})
    if not doc:
        return jsonify({"error": "Medical report not found."}), 404
    if doc.get("is_deleted"):
        return jsonify({"error": "Report is already deleted."}), 400

    now = now_ist()
    db.medical_reports.update_one(
        {"_id": doc["_id"]},
        {"$set": {"is_deleted": True, "deleted_by": user["_id"], "deleted_at": now, "updated_at": now}},
    )
    _log_access(db, doc["_id"], user["_id"], "delete")
    return jsonify({"message": "Medical report moved to deleted archive."}), 200


@medical_reports_bp.route("/<report_id>/restore", methods=["PUT"])
@role_required("admin")
def restore_medical_report(report_id):
    if not ObjectId.is_valid(report_id):
        return jsonify({"error": "Invalid report ID."}), 400
    db = get_db()
    user = get_current_user_doc()
    doc = db.medical_reports.find_one({"_id": ObjectId(report_id)})
    if not doc:
        return jsonify({"error": "Medical report not found."}), 404

    db.medical_reports.update_one(
        {"_id": doc["_id"]},
        {"$set": {"is_deleted": False, "deleted_by": None, "deleted_at": None, "updated_at": now_ist()}},
    )
    updated = db.medical_reports.find_one({"_id": doc["_id"]})
    res = db.residents.find_one({"_id": updated["resident_id"]}, {"name": 1, "resident_id": 1, "room_number": 1}) or {}
    uploader = db.users.find_one({"_id": updated.get("uploaded_by")}, {"name": 1}) or {}
    return jsonify(
        {
            "report": serialize_medical_report(
                updated,
                {str(updated["resident_id"]): res},
                {str(updated.get("uploaded_by")): uploader.get("name", "Staff")},
                user,
            )
        }
    ), 200


@medical_reports_bp.route("/<report_id>/files/<file_id>", methods=["GET"])
@active_user_required
def stream_medical_report_file(report_id, file_id):
    if not ObjectId.is_valid(report_id) or not ObjectId.is_valid(file_id):
        return jsonify({"error": "Invalid report or file ID."}), 400
    db = get_db()
    fs = get_gridfs()
    user = get_current_user_doc()

    doc = db.medical_reports.find_one({"_id": ObjectId(report_id)})
    if not doc or (doc.get("is_deleted") and user.get("role") != "admin"):
        return jsonify({"error": "Medical report not found."}), 404

    file_meta = next((f for f in (doc.get("files") or []) if str(f.get("gridfs_id")) == file_id), None)
    if not file_meta:
        return jsonify({"error": "Attached file not found."}), 404

    try:
        grid_out = fs.get(ObjectId(file_id))
    except Exception:
        return jsonify({"error": "File binary not found in storage."}), 404

    is_download = request.args.get("download") == "1"
    _log_access(db, doc["_id"], user["_id"], "download" if is_download else "view")

    disposition = "attachment" if is_download else "inline"
    filename = file_meta.get("original_name") or "report"
    return Response(
        grid_out.read(),
        mimetype=file_meta.get("content_type", "application/octet-stream"),
        headers={
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@medical_reports_bp.route("/<report_id>/access-log", methods=["GET"])
@role_required("admin")
def get_report_access_log(report_id):
    if not ObjectId.is_valid(report_id):
        return jsonify({"error": "Invalid report ID."}), 400
    db = get_db()
    logs = list(
        db.report_access_logs.find({"report_id": ObjectId(report_id)}).sort("timestamp", -1).limit(100)
    )
    user_ids = list({l["user_id"] for l in logs if l.get("user_id")})
    user_map = {
        str(u["_id"]): {"name": u.get("name", "Staff"), "role": u.get("role", "caregiver")}
        for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1, "role": 1})
    } if user_ids else {}

    serialized = [
        {
            "id": str(l["_id"]),
            "action": l.get("action", "view"),
            "user_name": user_map.get(str(l.get("user_id")), {}).get("name", "Staff"),
            "user_role": user_map.get(str(l.get("user_id")), {}).get("role", "caregiver"),
            "timestamp": l["timestamp"].isoformat() if l.get("timestamp") else None,
        }
        for l in logs
    ]
    return jsonify({"logs": serialized}), 200
