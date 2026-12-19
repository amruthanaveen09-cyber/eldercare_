from pymongo import MongoClient, ASCENDING, DESCENDING, TEXT
from pymongo.database import Database as PyMongoDatabase
from bson import ObjectId
import gridfs
from urllib.parse import urlparse
from config.settings import Config

_client = None
_db = None


def _extract_db_name(uri: str) -> str:
    parsed = urlparse(uri)
    path = (parsed.path or "").lstrip("/")
    if path:
        return path.split("?")[0]
    return Config.DB_NAME or "eldercare"


def init_db(mongo_client=None, db_name=None):
    """Initialize MongoDB client, database handle, and required indexes."""
    global _client, _db
    if mongo_client is not None:
        _client = mongo_client
        _db = _client[db_name or Config.DB_NAME or "eldercare"]
    else:
        Config.validate_required()
        _client = MongoClient(Config.MONGO_URI, serverSelectionTimeoutMS=5000)
        _db = _client[_extract_db_name(Config.MONGO_URI)]
    ensure_indexes(_db)
    return _db


def get_db():
    global _db
    if _db is None:
        init_db()
    return _db


class _MockGridOut:
    def __init__(self, data: bytes, filename: str, content_type: str):
        self._data = data
        self.filename = filename
        self.content_type = content_type

    def read(self):
        return self._data


class _MockGridFS:
    def __init__(self, db):
        self._db = db

    def put(self, data: bytes, filename: str = "", content_type: str = ""):
        res = self._db["fs.files"].insert_one(
            {"filename": filename, "contentType": content_type, "length": len(data)}
        )
        self._db["fs.chunks"].insert_one({"files_id": res.inserted_id, "n": 0, "data": data})
        return res.inserted_id

    def get(self, file_id: ObjectId):
        fdoc = self._db["fs.files"].find_one({"_id": file_id})
        if not fdoc:
            raise FileNotFoundError(file_id)
        cdoc = self._db["fs.chunks"].find_one({"files_id": file_id, "n": 0})
        return _MockGridOut(cdoc["data"] if cdoc else b"", fdoc.get("filename", ""), fdoc.get("contentType", ""))

    def delete(self, file_id: ObjectId):
        self._db["fs.files"].delete_one({"_id": file_id})
        self._db["fs.chunks"].delete_many({"files_id": file_id})


def get_gridfs(db=None):
    target = db if db is not None else get_db()
    if isinstance(target, PyMongoDatabase):
        return gridfs.GridFS(target)
    return _MockGridFS(target)


def ensure_indexes(db):
    """Create all indexes required for data integrity and query performance."""
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.residents.create_index([("resident_id", ASCENDING)], unique=True)
    db.residents.create_index([("is_archived", ASCENDING), ("name", ASCENDING)])
    db.medications.create_index([("resident_id", ASCENDING), ("status", ASCENDING)])
    db.administration_records.create_index(
        [("medication_id", ASCENDING), ("scheduled_date", ASCENDING), ("scheduled_time", ASCENDING)],
        unique=True,
        name="uniq_med_date_time",
    )
    db.administration_records.create_index([("scheduled_date", ASCENDING), ("status", ASCENDING)])
    db.administration_records.create_index([("resident_id", ASCENDING), ("scheduled_date", DESCENDING)])
    db.round_signoffs.create_index(
        [("date", ASCENDING), ("round", ASCENDING)],
        unique=True,
        name="uniq_date_round",
    )
    db.notifications.create_index([("user_id", ASCENDING), ("is_read", ASCENDING), ("created_at", DESCENDING)])
    db.emergency_logs.create_index([("called_at", DESCENDING)])
    db.doctors.create_index([("specialisation", ASCENDING)])
    db.medical_reports.create_index([("resident_id", ASCENDING), ("report_date", DESCENDING)])
    db.medical_reports.create_index([("report_type", ASCENDING)])
    db.medical_reports.create_index([("tags", ASCENDING)])
    db.medical_reports.create_index(
        [("title", TEXT), ("notes", TEXT), ("doctor_or_lab", TEXT)],
        name="medical_reports_text_idx",
    )
    db.report_access_logs.create_index([("report_id", ASCENDING), ("timestamp", DESCENDING)])
