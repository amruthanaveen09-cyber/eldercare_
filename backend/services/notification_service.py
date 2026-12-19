from config.db import get_db
from services.time_utils import now_ist


def notify_all_active_users(message: str, ntype: str = "info", link: str = "", exclude_user_id=None):
    """Create an in-app notification for every active user."""
    db = get_db()
    now = now_ist()
    users = db.users.find({"is_active": {"$ne": False}}, {"_id": 1})
    docs = []
    for u in users:
        if exclude_user_id and str(u["_id"]) == str(exclude_user_id):
            continue
        docs.append(
            {
                "user_id": u["_id"],
                "message": message,
                "type": ntype,
                "link": link,
                "is_read": False,
                "created_at": now,
            }
        )
    if docs:
        db.notifications.insert_many(docs)


def notify_admins(message: str, ntype: str = "report", link: str = "/medical-reports", exclude_user_id=None):
    """Create an in-app notification for every active admin user."""
    db = get_db()
    now = now_ist()
    admins = db.users.find({"role": "admin", "is_active": {"$ne": False}}, {"_id": 1})
    docs = []
    for u in admins:
        if exclude_user_id and str(u["_id"]) == str(exclude_user_id):
            continue
        docs.append(
            {
                "user_id": u["_id"],
                "message": message,
                "type": ntype,
                "link": link,
                "is_read": False,
                "created_at": now,
            }
        )
    if docs:
        db.notifications.insert_many(docs)
