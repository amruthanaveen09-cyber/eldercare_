from flask import Blueprint, jsonify
from bson import ObjectId
from config.db import get_db
from middleware.auth import active_user_required, get_current_user_doc

notifications_bp = Blueprint("notifications", __name__)


@notifications_bp.route("", methods=["GET"])
@active_user_required
def list_notifications():
    user = get_current_user_doc()
    db = get_db()
    docs = list(
        db.notifications.find({"user_id": user["_id"]})
        .sort("created_at", -1)
        .limit(30)
    )
    unread_count = db.notifications.count_documents({"user_id": user["_id"], "is_read": False})
    return jsonify(
        {
            "notifications": [
                {
                    "id": str(n["_id"]),
                    "message": n.get("message", ""),
                    "type": n.get("type", "info"),
                    "link": n.get("link", ""),
                    "is_read": bool(n.get("is_read", False)),
                    "created_at": n["created_at"].isoformat() if n.get("created_at") else None,
                }
                for n in docs
            ],
            "unread_count": unread_count,
        }
    ), 200


@notifications_bp.route("/<notif_id>/read", methods=["PUT"])
@active_user_required
def mark_read(notif_id):
    if not ObjectId.is_valid(notif_id):
        return jsonify({"error": "Invalid notification ID."}), 400
    user = get_current_user_doc()
    db = get_db()
    db.notifications.update_one(
        {"_id": ObjectId(notif_id), "user_id": user["_id"]}, {"$set": {"is_read": True}}
    )
    return jsonify({"message": "Notification marked as read."}), 200


@notifications_bp.route("/read-all", methods=["PUT"])
@active_user_required
def mark_all_read():
    user = get_current_user_doc()
    db = get_db()
    db.notifications.update_many(
        {"user_id": user["_id"], "is_read": False}, {"$set": {"is_read": True}}
    )
    return jsonify({"message": "All notifications marked as read."}), 200
