import re
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from config.settings import Config

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")

DAY_ABBRS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

DEFAULT_ROUNDS = {
    "Morning": {"start": "05:00", "end": "11:59"},
    "Afternoon": {"start": "12:00", "end": "16:59"},
    "Evening": {"start": "17:00", "end": "20:59"},
    "Night": {"start": "21:00", "end": "04:59"},
}


def get_tz() -> ZoneInfo:
    try:
        return ZoneInfo(Config.TIMEZONE)
    except Exception:
        return ZoneInfo("Asia/Kolkata")


def now_ist() -> datetime:
    return datetime.now(get_tz())


def today_str() -> str:
    return now_ist().strftime("%Y-%m-%d")


def is_valid_date(val: str) -> bool:
    if not isinstance(val, str) or not DATE_RE.match(val):
        return False
    try:
        datetime.strptime(val, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def is_valid_time(val: str) -> bool:
    return isinstance(val, str) and bool(TIME_RE.match(val))


def parse_minutes(hhmm: str) -> int:
    h, m = map(int, hhmm.split(":"))
    return h * 60 + m


def _time_in_range(t_min: int, start_min: int, end_min: int) -> bool:
    if start_min <= end_min:
        return start_min <= t_min <= end_min
    # Overnight range (e.g. 21:00 - 04:59)
    return t_min >= start_min or t_min <= end_min


def get_round_for_time(hhmm: str, round_ranges: dict = None) -> str:
    ranges = round_ranges or DEFAULT_ROUNDS
    t_min = parse_minutes(hhmm)
    for rname in ["Morning", "Afternoon", "Evening", "Night"]:
        cfg = ranges.get(rname) or DEFAULT_ROUNDS[rname]
        if _time_in_range(t_min, parse_minutes(cfg["start"]), parse_minutes(cfg["end"])):
            return rname
    return "Morning"


def get_current_round(round_ranges: dict = None) -> str:
    return get_round_for_time(now_ist().strftime("%H:%M"), round_ranges)


def slot_datetime_ist(date_str: str, time_str: str) -> datetime:
    tz = get_tz()
    y, m, d = map(int, date_str.split("-"))
    hh, mm = map(int, time_str.split(":"))
    return datetime(y, m, d, hh, mm, tzinfo=tz)


def date_range_list(from_date: str, to_date: str):
    start = datetime.strptime(from_date, "%Y-%m-%d").date()
    end = datetime.strptime(to_date, "%Y-%m-%d").date()
    days = []
    cur = start
    while cur <= end:
        days.append(cur.strftime("%Y-%m-%d"))
        cur += timedelta(days=1)
    return days
