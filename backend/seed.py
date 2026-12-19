"""
ElderCare Demo Seed Script
Inserts fictional demo data for academic demonstration.
Usage:
    python seed.py
    python seed.py --reset
"""
import io
import os
import sys
from datetime import timedelta, datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import gridfs
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from werkzeug.security import generate_password_hash
from config.db import init_db, get_gridfs
from services.time_utils import now_ist, get_tz, DEFAULT_ROUNDS


def seed_database(db=None, reset=False):
    if db is None:
        db = init_db()

    if reset:
        for col in (
            "users",
            "residents",
            "medications",
            "administration_records",
            "round_signoffs",
            "doctors",
            "emergency_logs",
            "notifications",
            "settings",
            "medical_reports",
            "report_access_logs",
            "fs.files",
            "fs.chunks",
        ):
            db[col].delete_many({})
        print("Cleared existing ElderCare collections.")

    now = now_ist()
    today = now.date()
    tz = get_tz()

    # 1. Settings
    db.settings.update_one(
        {"key": "global"},
        {
            "$set": {
                "key": "global",
                "home_name": "Sunrise Care Home (Demo)",
                "grace_period_min": 60,
                "rounds": DEFAULT_ROUNDS,
                "emergency_numbers": {"ambulance": "108", "emergency": "112"},
                "hospital": {
                    "name": "CityCare Multi-Speciality Hospital (Demo)",
                    "address": "14 MG Road, Indiranagar, Bengaluru 560038",
                    "phone": "+91 80 4000 1122",
                    "map_url": "https://maps.google.com/?q=MG+Road+Bengaluru",
                },
            }
        },
        upsert=True,
    )

    # 2. Users (1 admin, 2 caregivers)
    default_alarm = {
        "enabled": True,
        "sound": "gentle_chime",
        "volume": 0.8,
        "pre_alert_min": 10,
        "escalation_min": 30,
        "snooze_min": 5,
    }
    users_spec = [
        ("Dr. Meera Kulkarni (Demo)", "admin@eldercare.demo", "Admin@123", "admin"),
        ("Priya Nair (Demo)", "caregiver@eldercare.demo", "Care@123", "caregiver"),
        ("Rohan Verma (Demo)", "rohan@eldercare.demo", "Care@123", "caregiver"),
    ]
    user_ids = {}
    for name, email, pw, role in users_spec:
        existing = db.users.find_one({"email": email})
        if not existing:
            res = db.users.insert_one(
                {
                    "name": name,
                    "email": email,
                    "password_hash": generate_password_hash(pw),
                    "role": role,
                    "is_active": True,
                    "alarm_settings": default_alarm,
                    "created_at": now,
                }
            )
            user_ids[email] = res.inserted_id
        else:
            user_ids[email] = existing["_id"]

    admin_id = user_ids["admin@eldercare.demo"]
    priya_id = user_ids["caregiver@eldercare.demo"]
    rohan_id = user_ids["rohan@eldercare.demo"]

    # 3. Fictional Residents (6)
    residents_spec = [
        {
            "resident_id": "EC-R-0001",
            "name": "Ramesh Sharma",
            "age": 78,
            "gender": "Male",
            "room_number": "101",
            "emergency_contact": {"name": "Anil Sharma (Son)", "phone": "+91 98450 11223"},
            "allergies": "Penicillin",
            "medical_notes": "Hypertension; prefers lukewarm water with morning tablets.",
        },
        {
            "resident_id": "EC-R-0002",
            "name": "Lakshmi Iyer",
            "age": 82,
            "gender": "Female",
            "room_number": "102",
            "emergency_contact": {"name": "Kavitha Iyer (Daughter)", "phone": "+91 98450 22334"},
            "allergies": "Sulfa drugs",
            "medical_notes": "Type 2 Diabetes; monitor blood sugar before dinner.",
        },
        {
            "resident_id": "EC-R-0003",
            "name": "Harbhajan Singh",
            "age": 74,
            "gender": "Male",
            "room_number": "104",
            "emergency_contact": {"name": "Gurpreet Singh (Son)", "phone": "+91 98450 33445"},
            "allergies": "",
            "medical_notes": "Mild arthritis; walks with a cane.",
        },
        {
            "resident_id": "EC-R-0004",
            "name": "Savita Deshmukh",
            "age": 76,
            "gender": "Female",
            "room_number": "105",
            "emergency_contact": {"name": "Neha Deshmukh (Daughter)", "phone": "+91 98450 44556"},
            "allergies": "Aspirin",
            "medical_notes": "Hypothyroidism; morning dose on empty stomach.",
        },
        {
            "resident_id": "EC-R-0005",
            "name": "Joseph Mathew",
            "age": 85,
            "gender": "Male",
            "room_number": "201",
            "emergency_contact": {"name": "Thomas Mathew (Nephew)", "phone": "+91 98450 55667"},
            "allergies": "",
            "medical_notes": "Cardiac history; needs gentle reminder for evening walk.",
        },
        {
            "resident_id": "EC-R-0006",
            "name": "Kamala Banerjee",
            "age": 79,
            "gender": "Female",
            "room_number": "203",
            "emergency_contact": {"name": "Subhash Banerjee (Son)", "phone": "+91 98450 66778"},
            "allergies": "Ibuprofen",
            "medical_notes": "Asthma; keeps inhaler on bedside table.",
        },
    ]
    res_ids = {}
    for r in residents_spec:
        existing = db.residents.find_one({"resident_id": r["resident_id"]})
        if not existing:
            r_doc = {**r, "is_archived": False, "created_at": now - timedelta(days=30), "updated_at": now}
            inserted = db.residents.insert_one(r_doc)
            res_ids[r["resident_id"]] = inserted.inserted_id
        else:
            res_ids[r["resident_id"]] = existing["_id"]

    # 4. Fictional Medications (spread across Morning, Afternoon, Evening, Night)
    start_str = (today - timedelta(days=20)).strftime("%Y-%m-%d")
    meds_spec = [
        ("EC-R-0001", "Amlodipine", "5 mg", "Once daily", ["08:00"], "After breakfast", "Dr. Arjun Rao"),
        ("EC-R-0001", "Paracetamol", "500 mg", "Twice daily", ["09:00", "21:00"], "After food if fever or ache", "Dr. Arjun Rao"),
        ("EC-R-0002", "Metformin", "500 mg", "Twice daily", ["08:30", "19:30"], "With meals", "Dr. Arjun Rao"),
        ("EC-R-0002", "Vitamin D3", "1000 IU", "Once daily", ["13:30"], "After lunch", "Dr. Sunita Menon"),
        ("EC-R-0003", "Calcium Carbonate", "500 mg", "Twice daily", ["13:00", "20:00"], "After meals", "Dr. Sunita Menon"),
        ("EC-R-0003", "Glucosamine", "750 mg", "Once daily", ["09:00"], "After breakfast", "Dr. Sunita Menon"),
        ("EC-R-0004", "Levothyroxine", "50 mcg", "Once daily", ["07:00"], "On empty stomach, 30 min before tea", "Dr. Arjun Rao"),
        ("EC-R-0004", "Pantoprazole", "40 mg", "Once daily", ["18:00"], "Before evening snack", "Dr. Arjun Rao"),
        ("EC-R-0005", "Atorvastatin", "10 mg", "Once daily", ["21:30"], "At bedtime", "Dr. Vikram Joshi"),
        ("EC-R-0005", "Clopidogrel", "75 mg", "Once daily", ["14:00"], "After lunch", "Dr. Vikram Joshi"),
        ("EC-R-0005", "Bisoprolol", "2.5 mg", "Once daily", ["08:00"], "With water after breakfast", "Dr. Vikram Joshi"),
        ("EC-R-0006", "Montelukast", "10 mg", "Once daily", ["21:00"], "Before sleep", "Dr. Arjun Rao"),
        ("EC-R-0006", "Cetirizine", "5 mg", "Once daily", ["18:30"], "After evening tea", "Dr. Arjun Rao"),
        ("EC-R-0006", "Multivitamin Syrup", "10 ml", "Twice daily", ["10:00", "19:00"], "Shake well before use", "Dr. Sunita Menon"),
    ]
    med_docs = []
    for rcode, name, dosage, freq, times, instr, doc_name in meds_spec:
        rid = res_ids[rcode]
        existing = db.medications.find_one({"resident_id": rid, "medicine_name": name})
        if not existing:
            m = {
                "resident_id": rid,
                "medicine_name": name,
                "dosage": dosage,
                "frequency": freq,
                "scheduled_times": times,
                "start_date": start_str,
                "end_date": None,
                "prescribing_doctor": doc_name,
                "instructions": instr,
                "status": "active",
                "created_by": admin_id,
                "created_at": now - timedelta(days=20),
                "updated_at": now,
            }
            ins = db.medications.insert_one(m)
            m["_id"] = ins.inserted_id
            med_docs.append(m)
        else:
            med_docs.append(existing)

    # 5. Fictional Doctors (3)
    doctors_spec = [
        {
            "name": "Dr. Arjun Rao",
            "qualification": "MBBS, MD (General Medicine)",
            "specialisation": "General Physician",
            "role": "onboard",
            "phone": "+91 98000 10101",
            "alternate_phone": "+91 80 4111 2200",
            "email": "arjun.rao@eldercare.demo",
            "hospital": "Sunrise Care Home Medical Room (Demo)",
            "availability": [
                {"day": d, "start": "09:00", "end": "18:00"}
                for d in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
            ],
            "is_primary": True,
            "notes": "Onboard resident physician. Available in Room G-02 during daytime.",
        },
        {
            "name": "Dr. Vikram Joshi",
            "qualification": "MBBS, DM (Cardiology)",
            "specialisation": "Cardiologist",
            "role": "on_call",
            "phone": "+91 98000 20202",
            "alternate_phone": "+91 80 4222 3300",
            "email": "vikram.joshi@eldercare.demo",
            "hospital": "CityCare Multi-Speciality Hospital (Demo)",
            "availability": [
                {"day": d, "start": "18:00", "end": "09:00"}
                for d in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
            ],
            "is_primary": False,
            "notes": "On-call night emergency physician. Call alternate number after 10 PM.",
        },
        {
            "name": "Dr. Sunita Menon",
            "qualification": "MBBS, DNB (Geriatrics)",
            "specialisation": "Geriatric Specialist",
            "role": "on_call",
            "phone": "+91 98000 30303",
            "alternate_phone": "",
            "email": "sunita.menon@eldercare.demo",
            "hospital": "Harmony Elders Clinic (Demo)",
            "availability": [
                {"day": "Tue", "start": "10:00", "end": "14:00"},
                {"day": "Thu", "start": "10:00", "end": "14:00"},
                {"day": "Sat", "start": "10:00", "end": "13:00"},
            ],
            "is_primary": False,
            "notes": "Visiting geriatric specialist for weekly resident reviews.",
        },
    ]
    doctor_ids = {}
    for d in doctors_spec:
        existing = db.doctors.find_one({"name": d["name"]})
        if not existing:
            ins = db.doctors.insert_one({**d, "created_at": now, "updated_at": now})
            doctor_ids[d["name"]] = ins.inserted_id
        else:
            doctor_ids[d["name"]] = existing["_id"]

    # 6. Administration records for the past 7 days (including today's earlier doses)
    if db.administration_records.count_documents({}) == 0:
        reasons_pool = ["Asleep", "Refused", "Hospital visit"]
        corrected_done = False
        now_min = now.hour * 60 + now.minute

        for day_offset in range(6, -1, -1):
            d_obj = today - timedelta(days=day_offset)
            d_str = d_obj.strftime("%Y-%m-%d")
            for idx, m in enumerate(med_docs):
                for t_idx, t_str in enumerate(m["scheduled_times"]):
                    hh, mm = map(int, t_str.split(":"))
                    slot_min = hh * 60 + mm
                    # For today, leave future and very recent doses pending so checklist & alarms look live!
                    if day_offset == 0 and slot_min >= now_min - 45:
                        continue

                    # Deterministic variety: mostly administered, a few missed (no record), a few not_administered
                    seed_num = (day_offset * 17 + idx * 7 + t_idx * 3) % 20
                    if seed_num == 19:
                        # Leave as missed (no record inserted)
                        continue

                    caregiver = priya_id if (idx + day_offset) % 2 == 0 else rohan_id
                    actual_dt = datetime(d_obj.year, d_obj.month, d_obj.day, hh, mm, tzinfo=tz) + timedelta(minutes=(seed_num % 12))

                    if seed_num == 17:
                        rec = {
                            "resident_id": m["resident_id"],
                            "medication_id": m["_id"],
                            "scheduled_date": d_str,
                            "scheduled_time": t_str,
                            "actual_administration_time": None,
                            "status": "not_administered",
                            "reason": reasons_pool[(idx + day_offset) % len(reasons_pool)],
                            "caregiver_id": caregiver,
                            "correction_history": [],
                            "created_at": actual_dt,
                        }
                    else:
                        rec = {
                            "resident_id": m["resident_id"],
                            "medication_id": m["_id"],
                            "scheduled_date": d_str,
                            "scheduled_time": t_str,
                            "actual_administration_time": actual_dt,
                            "status": "administered",
                            "reason": "",
                            "caregiver_id": caregiver,
                            "correction_history": [],
                            "created_at": actual_dt,
                        }

                    if not corrected_done and day_offset == 2 and rec["status"] == "administered":
                        prev_time = (actual_dt - timedelta(minutes=18)).isoformat()
                        rec["correction_history"] = [
                            {
                                "previous_values": {
                                    "status": "administered",
                                    "reason": "",
                                    "actual_administration_time": prev_time,
                                },
                                "new_values": {
                                    "status": "administered",
                                    "reason": "",
                                    "actual_administration_time": actual_dt.isoformat(),
                                },
                                "corrected_by": admin_id,
                                "reason": "Caregiver verified actual clock time on round sheet.",
                                "corrected_at": actual_dt + timedelta(hours=1),
                            }
                        ]
                        corrected_done = True

                    try:
                        db.administration_records.insert_one(rec)
                    except Exception:
                        pass

    # 7. Sample Emergency Log
    if db.emergency_logs.count_documents({}) == 0:
        db.emergency_logs.insert_one(
            {
                "resident_id": res_ids["EC-R-0005"],
                "doctor_id": doctor_ids["Dr. Arjun Rao"],
                "caregiver_id": priya_id,
                "notes": "Mild dizziness reported after morning walk. Blood pressure checked (130/82); doctor advised rest and hydration.",
                "called_at": now - timedelta(days=1, hours=3),
            }
        )

    # 8. Sample Notifications
    if db.notifications.count_documents({}) == 0:
        for uid in (admin_id, priya_id, rohan_id):
            db.notifications.insert_many(
                [
                    {
                        "user_id": uid,
                        "message": "Welcome to ElderCare (Demo)! Enable alarm sounds from the top banner to receive audible dose reminders.",
                        "type": "info",
                        "link": "/settings",
                        "is_read": False,
                        "created_at": now - timedelta(minutes=25),
                    },
                    {
                        "user_id": uid,
                        "message": "Morning medication round is ready on the Medication Checklist.",
                        "type": "round",
                        "link": "/checklist",
                        "is_read": False,
                        "created_at": now - timedelta(minutes=10),
                    },
                ]
            )

    if db.medical_reports.count_documents({}) == 0:
        fs = get_gridfs(db)

        def _make_demo_pdf(res_name: str, res_code: str, title: str, rtype: str, rdate: str, lab: str, lines: list):
            buf = io.BytesIO()
            c = canvas.Canvas(buf, pagesize=A4)
            width, height = A4
            c.setFont("Helvetica-Bold", 18)
            c.setFillColorRGB(0.85, 0.2, 0.2)
            c.drawCentredString(width / 2, height - 55, "FICTIONAL DEMO REPORT - NOT REAL PATIENT DATA")
            c.setFillColorRGB(0.14, 0.22, 0.36)
            c.setFont("Helvetica-Bold", 15)
            c.drawString(50, height - 105, f"ElderCare Sample Document: {title}")
            c.setFont("Helvetica", 11)
            c.setFillColorRGB(0.2, 0.2, 0.2)
            c.drawString(50, height - 135, f"Resident: {res_name} ({res_code})")
            c.drawString(50, height - 155, f"Report Type: {rtype}    |    Report Date: {rdate}")
            c.drawString(50, height - 175, f"Doctor / Lab: {lab}")
            c.line(50, height - 190, width - 50, height - 190)
            y = height - 220
            for ln in lines:
                c.drawString(50, y, ln)
                y -= 22
            c.setFont("Helvetica-Bold", 10)
            c.setFillColorRGB(0.5, 0.5, 0.5)
            c.drawCentredString(width / 2, 45, "FICTIONAL DEMO REPORT - FOR ACADEMIC DEMONSTRATION ONLY")
            c.showPage()
            c.save()
            return buf.getvalue()

        sample_templates = [
            ("Fasting Blood Sugar & HbA1c", "Lab Test", 14, "CityCare Diagnostics (Demo)", ["diabetes", "blood-sugar"], ["Fasting Glucose: 118 mg/dL (Demo)", "HbA1c: 6.8% (Demo)"]),
            ("Monthly Geriatric Follow-Up Prescription", "Prescription", 45, "Dr. Priya Nair (Demo)", ["follow-up", "routine"], ["Continue current morning and evening tablets as recorded.", "Review blood pressure weekly."]),
            ("Routine Chest X-Ray Summary", "X-Ray", 120, "Sunrise Imaging Centre (Demo)", ["chest", "annual"], ["No acute cardiopulmonary abnormality noted (Fictional)."]),
        ]

        res_lookup = {r["resident_id"]: r for r in residents_spec}
        for rcode, rid in res_ids.items():
            r_info = res_lookup[rcode]
            # Pick 2 or 3 reports per resident
            chosen = sample_templates[:3] if rcode in ("EC-R-0001", "EC-R-0002", "EC-R-0005") else sample_templates[:2]
            for idx, (title, rtype, days_ago, lab, tags, lines) in enumerate(chosen):
                rdate = (today - timedelta(days=days_ago + idx * 5)).strftime("%Y-%m-%d")
                pdf_bytes = _make_demo_pdf(r_info["name"], rcode, title, rtype, rdate, lab, lines)
                fname = f"{rcode.lower()}_{rtype.lower().replace(' ', '_')}_{rdate}.pdf"
                gid = fs.put(pdf_bytes, filename=fname, content_type="application/pdf")
                uploader = priya_id if idx % 2 == 0 else admin_id
                rep_res = db.medical_reports.insert_one(
                    {
                        "resident_id": rid,
                        "title": title,
                        "report_type": rtype,
                        "report_date": rdate,
                        "doctor_or_lab": lab,
                        "notes": "Fictional sample report generated for academic demonstration.",
                        "tags": tags,
                        "files": [
                            {
                                "gridfs_id": gid,
                                "original_name": fname,
                                "content_type": "application/pdf",
                                "size_bytes": len(pdf_bytes),
                            }
                        ],
                        "uploaded_by": uploader,
                        "is_deleted": False,
                        "deleted_by": None,
                        "deleted_at": None,
                        "created_at": now - timedelta(days=days_ago),
                        "updated_at": now - timedelta(days=days_ago),
                    }
                )
                db.report_access_logs.insert_one(
                    {
                        "report_id": rep_res.inserted_id,
                        "user_id": uploader,
                        "action": "upload",
                        "timestamp": now - timedelta(days=days_ago),
                    }
                )

    print("ElderCare demo seed complete.")
    print("  Admin login:     admin@eldercare.demo / Admin@123")
    print("  Caregiver login: caregiver@eldercare.demo / Care@123")


if __name__ == "__main__":
    seed_database(reset=("--reset" in sys.argv))
