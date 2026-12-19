export const ROUNDS = ['Morning', 'Afternoon', 'Evening', 'Night'];

export const NOT_GIVEN_REASONS = [
  'Refused',
  'Asleep',
  'Hospital visit',
  'Out of stock',
  'Doctor advised hold',
  'Other',
];

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const FREQUENCY_TIME_DEFAULTS = {
  'Once daily': ['08:00'],
  'Twice daily': ['08:00', '20:00'],
  'Thrice daily': ['08:00', '14:00', '20:00'],
  'Four times daily': ['08:00', '12:00', '17:00', '21:00'],
  Custom: ['08:00'],
};

export function getTodayIST() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function formatISTClock(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatTime12(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatDateTimeIST(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatTimeOnlyIST(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatCountdown(minutesUntil) {
  if (minutesUntil === null || minutesUntil === undefined) return '—';
  const rounded = Math.round(minutesUntil);
  if (rounded === 0) return 'Due now';
  if (rounded < 0) return `Overdue by ${Math.abs(rounded)} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `In ${m} min`;
  return `In ${h}h ${m}m`;
}

export function getInitials(name = '') {
  return name
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'EC';
}

export function statusMeta(status) {
  switch (status) {
    case 'administered':
      return { label: 'Administered', variant: 'success' };
    case 'pending':
      return { label: 'Pending', variant: 'warning' };
    case 'missed':
      return { label: 'Missed', variant: 'danger' };
    case 'not_administered':
      return { label: 'Not administered', variant: 'neutral' };
    default:
      return { label: status || 'Unknown', variant: 'neutral' };
  }
}

export function formatAvailability(availability = []) {
  if (!availability.length) return 'By appointment';
  const byTime = {};
  for (const w of availability) {
    const key = `${w.start}–${w.end}`;
    if (!byTime[key]) byTime[key] = [];
    byTime[key].push(w.day);
  }
  return Object.entries(byTime)
    .map(([range, days]) => `${days.join(', ')} (${range})`)
    .join(' • ');
}
