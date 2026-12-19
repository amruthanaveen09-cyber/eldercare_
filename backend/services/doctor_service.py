from services.time_utils import now_ist, DAY_ABBRS, parse_minutes


def is_doctor_on_duty(doc: dict, current_dt=None) -> bool:
    dt = current_dt or now_ist()
    day_abbr = DAY_ABBRS[dt.weekday()]
    now_min = dt.hour * 60 + dt.minute

    for window in doc.get("availability") or []:
        wday = (window.get("day") or "")[:3].capitalize()
        if wday != day_abbr:
            continue
        start = window.get("start")
        end = window.get("end")
        if not start or not end:
            continue
        s_min = parse_minutes(start)
        e_min = parse_minutes(end)
        if s_min <= e_min:
            if s_min <= now_min <= e_min:
                return True
        else:
            # Overnight shift
            if now_min >= s_min or now_min <= e_min:
                return True
    return False


def serialize_doctor(doc: dict, current_dt=None) -> dict:
    return {
        "id": str(doc["_id"]),
        "name": doc.get("name", ""),
        "qualification": doc.get("qualification", ""),
        "specialisation": doc.get("specialisation", ""),
        "role": doc.get("role", "on_call"),
        "phone": doc.get("phone", ""),
        "alternate_phone": doc.get("alternate_phone", ""),
        "email": doc.get("email", ""),
        "hospital": doc.get("hospital", ""),
        "availability": doc.get("availability") or [],
        "is_primary": bool(doc.get("is_primary", False)),
        "notes": doc.get("notes", ""),
        "on_duty": is_doctor_on_duty(doc, current_dt),
        "created_at": doc.get("created_at").isoformat() if doc.get("created_at") else None,
        "updated_at": doc.get("updated_at").isoformat() if doc.get("updated_at") else None,
    }


def pick_on_duty_doctor(doctors: list, current_dt=None):
    """Prefer an on-duty primary doctor, then any on-duty onboard doctor, then any on-duty, then primary."""
    serialized = [serialize_doctor(d, current_dt) for d in doctors]
    on_duty = [d for d in serialized if d["on_duty"]]
    if on_duty:
        on_duty.sort(key=lambda d: (not d["is_primary"], d["role"] != "onboard", d["name"]))
        return on_duty[0]
    primaries = [d for d in serialized if d["is_primary"]]
    if primaries:
        return primaries[0]
    return serialized[0] if serialized else None
