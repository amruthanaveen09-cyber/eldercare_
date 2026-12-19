import os
import sys
import mongomock
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app
from config.db import get_db
from seed import seed_database
from services.time_utils import today_str


@pytest.fixture
def client():
    mock_client = mongomock.MongoClient()
    app = create_app(mongo_client=mock_client, db_name="eldercare_test")
    app.config["TESTING"] = True
    seed_database(db=get_db(), reset=True)
    with app.test_client() as test_client:
        yield test_client


def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.get_json()["token"]


def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_auth_login_invalid_and_protected(client):
    assert client.get("/api/residents").status_code == 401
    bad = client.post("/api/auth/login", json={"email": "admin@eldercare.demo", "password": "wrong"})
    assert bad.status_code == 401
    assert "error" in bad.get_json()
    token = _login(client, "admin@eldercare.demo", "Admin@123")
    me = client.get("/api/auth/me", headers=_headers(token))
    assert me.status_code == 200
    assert me.get_json()["user"]["role"] == "admin"
    assert "password_hash" not in me.get_json()["user"]


def test_role_permissions_caregiver_403(client):
    cg_token = _login(client, "caregiver@eldercare.demo", "Care@123")
    # Caregiver cannot create users or residents or settings
    assert client.post(
        "/api/auth/register",
        headers=_headers(cg_token),
        json={"name": "Test", "email": "x@y.com", "password": "Password123"},
    ).status_code == 403
    assert client.post(
        "/api/residents",
        headers=_headers(cg_token),
        json={"name": "New Resident", "age": 75, "gender": "Male", "room_number": "301"},
    ).status_code == 403
    assert client.put(
        "/api/settings",
        headers=_headers(cg_token),
        json={"grace_period_min": 45},
    ).status_code == 403


def test_resident_crud_and_dependency_check(client):
    admin_token = _login(client, "admin@eldercare.demo", "Admin@123")
    # Create a new resident with no meds
    create_resp = client.post(
        "/api/residents",
        headers=_headers(admin_token),
        json={
            "name": "Test Elder",
            "age": 72,
            "gender": "Female",
            "room_number": "305",
            "emergency_contact": {"name": "Kin", "phone": "+91 90000 11111"},
            "allergies": "None",
        },
    )
    assert create_resp.status_code == 201
    new_res = create_resp.get_json()["resident"]
    assert new_res["resident_id"].startswith("EC-R-")

    # Delete succeeds when no meds/records exist
    assert client.delete(f"/api/residents/{new_res['id']}", headers=_headers(admin_token)).status_code == 200

    # Deleting a seeded resident with medications/records is blocked with 409
    res_list = client.get("/api/residents", headers=_headers(admin_token)).get_json()["residents"]
    ramesh = next(r for r in res_list if r["resident_id"] == "EC-R-0001")
    del_blocked = client.delete(f"/api/residents/{ramesh['id']}", headers=_headers(admin_token))
    assert del_blocked.status_code == 409
    assert del_blocked.get_json().get("can_archive") is True


def test_medication_validation_and_duplicate_dose(client):
    admin_token = _login(client, "admin@eldercare.demo", "Admin@123")
    cg_token = _login(client, "caregiver@eldercare.demo", "Care@123")

    # Invalid resident ID rejected
    bad_med = client.post(
        "/api/medications",
        headers=_headers(admin_token),
        json={
            "resident_id": "invalid-id",
            "medicine_name": "Zinc",
            "dosage": "10 mg",
            "frequency": "Once daily",
            "scheduled_times": ["10:00"],
            "start_date": today_str(),
        },
    )
    assert bad_med.status_code == 400

    # Add a fresh medication for today
    res_id = client.get("/api/residents", headers=_headers(admin_token)).get_json()["residents"][0]["id"]
    med_resp = client.post(
        "/api/medications",
        headers=_headers(admin_token),
        json={
            "resident_id": res_id,
            "medicine_name": "Test Vitamin C",
            "dosage": "500 mg",
            "frequency": "Once daily",
            "scheduled_times": ["11:15"],
            "start_date": today_str(),
            "instructions": "After food",
            "status": "active",
        },
    )
    assert med_resp.status_code == 201
    med_id = med_resp.get_json()["medication"]["id"]

    # Record administration once -> 201
    first = client.post(
        "/api/administration",
        headers=_headers(cg_token),
        json={
            "medication_id": med_id,
            "scheduled_date": today_str(),
            "scheduled_time": "11:15",
            "status": "administered",
        },
    )
    assert first.status_code == 201
    rec_id = first.get_json()["record"]["id"]

    # Duplicate dose rejected -> 409
    dup = client.post(
        "/api/administration",
        headers=_headers(cg_token),
        json={
            "medication_id": med_id,
            "scheduled_date": today_str(),
            "scheduled_time": "11:15",
            "status": "administered",
        },
    )
    assert dup.status_code == 409

    # Caregiver cannot correct -> 403
    assert client.put(
        f"/api/administration/{rec_id}/correct",
        headers=_headers(cg_token),
        json={"status": "not_administered", "correction_reason": "Mistake"},
    ).status_code == 403

    # Admin correction keeps full audit trail
    corr = client.put(
        f"/api/administration/{rec_id}/correct",
        headers=_headers(admin_token),
        json={
            "status": "not_administered",
            "dose_reason": "Refused",
            "correction_reason": "Entered on wrong resident row",
        },
    )
    assert corr.status_code == 200
    corr_rec = corr.get_json()["record"]
    assert corr_rec["is_corrected"] is True
    assert len(corr_rec["correction_history"]) == 1
    assert corr_rec["correction_history"][0]["previous_values"]["status"] == "administered"
    assert corr_rec["correction_history"][0]["new_values"]["status"] == "not_administered"


def test_not_administered_requires_reason_and_csv_export(client):
    cg_token = _login(client, "caregiver@eldercare.demo", "Care@123")
    admin_token = _login(client, "admin@eldercare.demo", "Admin@123")
    res_id = client.get("/api/residents", headers=_headers(admin_token)).get_json()["residents"][0]["id"]
    med_id = client.post(
        "/api/medications",
        headers=_headers(admin_token),
        json={
            "resident_id": res_id,
            "medicine_name": "Iron Tablet",
            "dosage": "1 tablet",
            "frequency": "Once daily",
            "scheduled_times": ["15:00"],
            "start_date": today_str(),
        },
    ).get_json()["medication"]["id"]

    no_reason = client.post(
        "/api/administration",
        headers=_headers(cg_token),
        json={
            "medication_id": med_id,
            "scheduled_date": today_str(),
            "scheduled_time": "15:00",
            "status": "not_administered",
        },
    )
    assert no_reason.status_code == 400

    # Export CSV
    exp = client.get("/api/reports/export", headers=_headers(cg_token))
    assert exp.status_code == 200
    assert "text/csv" in exp.content_type
    assert b"Resident ID,Resident Name" in exp.data
    assert b"eldercare-records-" in exp.headers.get("Content-Disposition", "").encode()


def test_medical_reports_upload_validation_rbac_and_audit(client):
    import io

    admin_token = _login(client, "admin@eldercare.demo", "Admin@123")
    cg_token = _login(client, "caregiver@eldercare.demo", "Care@123")
    rohan_token = _login(client, "rohan@eldercare.demo", "Care@123")

    res_id = client.get("/api/residents", headers=_headers(admin_token)).get_json()["residents"][0]["id"]

    # Unauthenticated file request -> 401
    assert client.get("/api/reports/medical").status_code == 401

    # Fake .pdf (plain text renamed) -> 415
    bad_pdf = client.post(
        "/api/reports/medical",
        headers=_headers(cg_token),
        data={
            "resident_id": res_id,
            "title": "Fake Report",
            "report_type": "Lab Test",
            "report_date": today_str(),
            "files": (io.BytesIO(b"not actually a pdf"), "fake.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert bad_pdf.status_code == 415

    # Wrong extension (.exe) -> 415
    bad_ext = client.post(
        "/api/reports/medical",
        headers=_headers(cg_token),
        data={
            "resident_id": res_id,
            "title": "Bad Ext",
            "report_type": "Lab Test",
            "report_date": today_str(),
            "files": (io.BytesIO(b"MZ1234"), "malware.exe"),
        },
        content_type="multipart/form-data",
    )
    assert bad_ext.status_code == 415

    # Valid PDF upload by caregiver
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
    up = client.post(
        "/api/reports/medical",
        headers=_headers(cg_token),
        data={
            "resident_id": res_id,
            "title": "Fasting Sugar Check",
            "report_type": "Lab Test",
            "report_date": today_str(),
            "doctor_or_lab": "CityCare Lab",
            "tags": "diabetes, fasting",
            "files": (io.BytesIO(pdf_bytes), "sugar_test.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert up.status_code == 201
    rep = up.get_json()["report"]
    rep_id = rep["id"]
    file_id = rep["files"][0]["file_id"]

    # Another caregiver cannot edit -> 403
    other_edit = client.put(
        f"/api/reports/medical/{rep_id}",
        headers=_headers(rohan_token),
        json={"title": "Tampered", "report_type": "Lab Test", "report_date": today_str()},
    )
    assert other_edit.status_code == 403

    # Uploader caregiver can edit within 24h -> 200
    own_edit = client.put(
        f"/api/reports/medical/{rep_id}",
        headers=_headers(cg_token),
        json={"title": "Fasting Sugar Check Updated", "report_type": "Lab Test", "report_date": today_str()},
    )
    assert own_edit.status_code == 200

    # Caregiver cannot delete -> 403
    assert client.delete(f"/api/reports/medical/{rep_id}", headers=_headers(cg_token)).status_code == 403

    # Stream file (inline view + download)
    assert client.get(f"/api/reports/medical/{rep_id}/files/{file_id}").status_code == 401
    view_res = client.get(f"/api/reports/medical/{rep_id}/files/{file_id}", headers=_headers(admin_token))
    assert view_res.status_code == 200
    assert view_res.data.startswith(b"%PDF-")

    dl_res = client.get(f"/api/reports/medical/{rep_id}/files/{file_id}?download=1", headers=_headers(admin_token))
    assert dl_res.status_code == 200
    assert "attachment;" in dl_res.headers.get("Content-Disposition", "")

    # Admin soft delete & restore + access log check
    assert client.delete(f"/api/reports/medical/{rep_id}", headers=_headers(admin_token)).status_code == 200
    assert client.get(f"/api/reports/medical/{rep_id}", headers=_headers(cg_token)).status_code == 404
    assert client.put(f"/api/reports/medical/{rep_id}/restore", headers=_headers(admin_token)).status_code == 200

    logs = client.get(f"/api/reports/medical/{rep_id}/access-log", headers=_headers(admin_token)).get_json()["logs"]
    actions = {l["action"] for l in logs}
    assert {"upload", "edit", "view", "download", "delete"}.issubset(actions)
