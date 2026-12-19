import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Pill,
  CalendarClock,
  CheckCircle2,
  Clock,
  Search,
  Check,
  XCircle,
  ArrowRight,
  PhoneCall,
  Stethoscope,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Card,
  Badge,
  Button,
  ConfirmDialog,
  ErrorState,
  Loader,
  PageHeader,
  Select,
  Textarea,
  EmptyState,
} from '../components/ui';
import { scheduleService, reportService, administrationService, doctorService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ROUNDS,
  NOT_GIVEN_REASONS,
  formatTime12,
  statusMeta,
  formatCountdown,
} from '../utils/formatters';

export default function DashboardPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [todayData, setTodayData] = useState(null);
  const [weeklyData, setWeeklyData] = useState([]);
  const [onDutyDoc, setOnDutyDoc] = useState(null);

  const [search, setSearch] = useState('');
  const [roundFilter, setRoundFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [actionModal, setActionModal] = useState(null); // { slot, mode: 'administered' | 'not_administered' }
  const [reason, setReason] = useState(NOT_GIVEN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [todayRes, weeklyRes, docRes] = await Promise.all([
        scheduleService.today(),
        reportService.weekly(),
        doctorService.onDuty().catch(() => null),
      ]);
      setTodayData(todayRes);
      setWeeklyData(weeklyRes?.daily || []);
      setOnDutyDoc(docRes);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    const { slot, mode } = actionModal;
    setSubmitting(true);
    try {
      await administrationService.record({
        medication_id: slot.medication_id,
        scheduled_date: slot.scheduled_date,
        scheduled_time: slot.scheduled_time,
        status: mode,
        reason: mode === 'not_administered' ? `${reason}${notes.trim() ? `: ${notes.trim()}` : ''}` : notes.trim(),
      });
      toast.success(
        mode === 'administered'
          ? `Recorded ${slot.medicine_name} for ${slot.resident_name}.`
          : `Marked ${slot.medicine_name} as not administered.`
      );
      setActionModal(null);
      setNotes('');
      await loadDashboard();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save administration record.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loader label="Loading ElderCare dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  const stats = todayData?.stats || {};
  const slots = (todayData?.slots || []).filter((s) => {
    if (roundFilter && s.round !== roundFilter) return false;
    if (statusFilter && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.resident_name?.toLowerCase().includes(q) ||
        s.medicine_name?.toLowerCase().includes(q) ||
        s.room_number?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const kpis = [
    {
      label: 'Total Residents',
      value: stats.total_residents ?? 0,
      icon: Users,
      tone: 'bg-primary-50 text-primary',
    },
    {
      label: 'Active Medications',
      value: stats.active_medications ?? 0,
      icon: Pill,
      tone: 'bg-secondary-50 text-secondary-dark',
    },
    {
      label: "Today's Scheduled",
      value: stats.today_scheduled ?? 0,
      icon: CalendarClock,
      tone: 'bg-primary-50 text-primary',
    },
    {
      label: 'Administered',
      value: stats.administered ?? 0,
      icon: CheckCircle2,
      tone: 'bg-success-light text-success-dark',
    },
    {
      label: 'Pending / Missed',
      value: (stats.pending ?? 0) + (stats.missed ?? 0),
      sub: stats.missed ? `${stats.missed} missed` : 'On track',
      icon: Clock,
      tone: stats.missed ? 'bg-danger-light text-danger-dark' : 'bg-warning-light text-warning-dark',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caregiver Dashboard"
        subtitle={`Today's overview (${todayData?.date}) • Current Round: ${todayData?.current_round || 'Morning'}`}
        actions={
          <Link to="/checklist">
            <Button variant="secondary">
              Open Medication Checklist <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map(({ label, value, sub, icon: Icon, tone }) => (
          <Card key={label} padding="p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
                <p className="mt-1.5 text-2xl font-extrabold text-primary">{value}</p>
                {sub && <p className="mt-0.5 text-xs font-medium text-ink-muted">{sub}</p>}
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Chart + On-Duty Doctor Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-primary">Medication Administration Overview</h2>
              <p className="text-xs text-ink-muted">7-day administered vs pending/missed doses</p>
            </div>
            <Link to="/reports" className="text-xs font-semibold text-secondary-dark hover:underline">
              Full Reports →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#546E7A' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#546E7A' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="administered" name="Administered" fill="#2E9D68" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#E9A23B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="missed" name="Missed" fill="#D9534F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-primary">On-Duty Doctor</h2>
              <Badge variant={onDutyDoc?.on_duty ? 'success' : 'neutral'}>
                {onDutyDoc?.on_duty ? 'On Duty' : 'On Call'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">Quick emergency medical contact</p>

            {onDutyDoc ? (
              <div className="mt-4 rounded-xl border border-border bg-background p-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-bold text-primary">{onDutyDoc.name}</p>
                    <p className="text-xs text-ink-muted">
                      {onDutyDoc.specialisation} • {onDutyDoc.qualification}
                    </p>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-xs text-ink-muted">
                  <p>
                    <span className="font-semibold text-ink">Phone:</span> {onDutyDoc.phone}
                  </p>
                  {onDutyDoc.hospital && (
                    <p>
                      <span className="font-semibold text-ink">Affiliation:</span> {onDutyDoc.hospital}
                    </p>
                  )}
                </div>
                <a
                  href={`tel:${onDutyDoc.phone}`}
                  className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-danger px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-danger-dark"
                >
                  <PhoneCall className="h-4 w-4" /> Call Doctor Now
                </a>
              </div>
            ) : (
              <p className="mt-4 text-sm text-ink-muted">No doctor directory entries found.</p>
            )}
          </div>

          <Link
            to="/emergency"
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary-50"
          >
            View All Emergency Doctors <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>

      {/* Today's Medication Schedule */}
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-primary">Today&apos;s Medication Schedule</h2>
            <p className="text-xs text-ink-muted">
              Track and record scheduled doses for all active residents
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search resident, room, medicine…"
                className="min-h-[40px] w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-ink focus:border-secondary focus:outline-none"
              />
            </div>

            <select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              aria-label="Filter by round"
              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-secondary focus:outline-none"
            >
              <option value="">All Rounds</option>
              {ROUNDS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-secondary focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="administered">Administered</option>
              <option value="missed">Missed</option>
              <option value="not_administered">Not Administered</option>
            </select>
          </div>
        </div>

        {slots.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No scheduled doses match your filters"
            description="Try clearing the search or status filters, or add medications for residents."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="py-3 pr-4">Resident</th>
                  <th className="py-3 pr-4">Medicine &amp; Dosage</th>
                  <th className="py-3 pr-4">Scheduled Time</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {slots.map((s) => {
                  const meta = statusMeta(s.status);
                  const canAct = s.status === 'pending' || s.status === 'missed';
                  return (
                    <tr key={`${s.medication_id}_${s.scheduled_time}`} className="hover:bg-background/60">
                      <td className="py-3.5 pr-4">
                        <Link
                          to={`/residents/${s.resident_id}`}
                          className="font-bold text-primary hover:underline"
                        >
                          {s.resident_name}
                        </Link>
                        <p className="text-xs text-ink-muted">Room {s.room_number}</p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-ink">{s.medicine_name}</p>
                        <p className="text-xs text-ink-muted">
                          {s.dosage}
                          {s.instructions ? ` • ${s.instructions}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-primary">{formatTime12(s.scheduled_time)}</p>
                        <p className="text-xs text-ink-muted">
                          {s.round} • {canAct ? formatCountdown(s.minutes_until_due) : 'Logged'}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </td>
                      <td className="py-3.5 text-right">
                        {canAct ? (
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="success"
                              onClick={() => {
                                setNotes('');
                                setActionModal({ slot: s, mode: 'administered' });
                              }}
                            >
                              <Check className="h-4 w-4" /> Mark Given
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReason(NOT_GIVEN_REASONS[0]);
                                setNotes('');
                                setActionModal({ slot: s, mode: 'not_administered' });
                              }}
                            >
                              <XCircle className="h-4 w-4" /> Defer
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-ink-muted">
                            {s.caregiver_name ? `By ${s.caregiver_name}` : 'Recorded'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Confirmation Modal */}
      <ConfirmDialog
        open={!!actionModal}
        onClose={() => setActionModal(null)}
        onConfirm={handleConfirmAction}
        loading={submitting}
        confirmVariant={actionModal?.mode === 'administered' ? 'success' : 'primary'}
        confirmLabel={
          actionModal?.mode === 'administered' ? 'Confirm Administered' : 'Save Deferral'
        }
        title={
          actionModal?.mode === 'administered'
            ? 'Confirm Medication Administration'
            : 'Record Deferred / Not Administered'
        }
      >
        {actionModal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-background p-3.5 text-sm">
              <p className="font-bold text-primary">
                {actionModal.slot.resident_name} (Room {actionModal.slot.room_number})
              </p>
              <p className="mt-0.5 text-ink">
                {actionModal.slot.medicine_name} — <span className="font-semibold">{actionModal.slot.dosage}</span>
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Scheduled: {formatTime12(actionModal.slot.scheduled_time)} ({actionModal.slot.round})
              </p>
            </div>

            {actionModal.mode === 'not_administered' && (
              <Select
                label="Reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              >
                {NOT_GIVEN_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            )}

            <Textarea
              label={actionModal.mode === 'administered' ? 'Optional Note' : 'Additional Details'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any observation or note…"
              rows={2}
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
