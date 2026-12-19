import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Search, Check, XCircle, Sun, Sunset, Moon, Sunrise } from 'lucide-react';
import {
  Card,
  Badge,
  Button,
  ConfirmDialog,
  Select,
  Textarea,
  Loader,
  ErrorState,
  EmptyState,
  PageHeader,
} from '../components/ui';
import { scheduleService, administrationService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ROUNDS,
  NOT_GIVEN_REASONS,
  getTodayIST,
  formatTime12,
  statusMeta,
} from '../utils/formatters';

const ROUND_ICONS = {
  Morning: Sunrise,
  Afternoon: Sun,
  Evening: Sunset,
  Night: Moon,
};

export default function DailySchedulePage() {
  const toast = useToast();

  const [date, setDate] = useState(getTodayIST());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [scheduleData, setScheduleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionModal, setActionModal] = useState(null);
  const [reason, setReason] = useState(NOT_GIVEN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await scheduleService.byDate({
        date,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setScheduleData(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load daily schedule.'));
    } finally {
      setLoading(false);
    }
  }, [date, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadSchedule, 180);
    return () => clearTimeout(t);
  }, [loadSchedule]);

  const handleConfirm = async () => {
    if (!actionModal) return;
    const { slot, mode } = actionModal;
    setSubmitting(true);
    try {
      await administrationService.record({
        medication_id: slot.medication_id,
        scheduled_date: slot.scheduled_date,
        scheduled_time: slot.scheduled_time,
        status: mode,
        reason:
          mode === 'not_administered'
            ? `${reason}${notes.trim() ? `: ${notes.trim()}` : ''}`
            : notes.trim(),
      });
      toast.success(
        mode === 'administered'
          ? `Marked ${slot.medicine_name} as administered for ${slot.resident_name}.`
          : `Marked ${slot.medicine_name} as not administered.`
      );
      setActionModal(null);
      setNotes('');
      await loadSchedule();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save administration record.'));
    } finally {
      setSubmitting(false);
    }
  };

  const slots = scheduleData?.slots || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Medication Schedule"
        subtitle="View all scheduled doses organized by Morning, Afternoon, Evening, and Night"
        actions={
          <Link to="/checklist">
            <Button variant="secondary">Switch to Checklist View</Button>
          </Link>
        }
      />

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="schedule-date" className="sr-only">
              Select Date
            </label>
            <input
              id="schedule-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-primary focus:border-secondary focus:outline-none"
            />
          </div>

          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident, room, or medicine…"
              className="min-h-[42px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-sm text-ink focus:border-secondary focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-secondary focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="administered">Administered</option>
            <option value="missed">Missed</option>
            <option value="not_administered">Not Administered</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <Loader label="Loading schedule…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadSchedule} />
      ) : slots.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No scheduled doses for this date"
          description="Try selecting another date or clearing your search filters."
        />
      ) : (
        <div className="space-y-6">
          {ROUNDS.map((roundName) => {
            const roundSlots = slots.filter((s) => s.round === roundName);
            if (roundSlots.length === 0) return null;
            const RoundIcon = ROUND_ICONS[roundName] || CalendarClock;
            return (
              <Card key={roundName}>
                <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary">
                      <RoundIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-primary">{roundName}</h2>
                      <p className="text-xs text-ink-muted">{roundSlots.length} scheduled dose(s)</p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-border">
                  {roundSlots.map((s) => {
                    const meta = statusMeta(s.status);
                    const canAct =
                      !scheduleData?.is_future &&
                      (s.status === 'pending' || s.status === 'missed');
                    return (
                      <div
                        key={`${s.medication_id}_${s.scheduled_time}`}
                        className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-primary">{s.resident_name}</span>
                            <Badge variant="neutral">Room {s.room_number}</Badge>
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                          </div>
                          <p className="text-sm text-ink">
                            <span className="font-semibold">{s.medicine_name}</span> — {s.dosage}
                            <span className="ml-2 text-xs font-semibold text-secondary-dark">
                              @ {formatTime12(s.scheduled_time)}
                            </span>
                          </p>
                          {s.instructions && (
                            <p className="text-xs text-ink-muted">{s.instructions}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {canAct ? (
                            <>
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => {
                                  setNotes('');
                                  setActionModal({ slot: s, mode: 'administered' });
                                }}
                              >
                                <Check className="h-4 w-4" /> Mark as Administered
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
                            </>
                          ) : (
                            <span className="text-xs font-medium text-ink-muted">
                              {s.caregiver_name ? `Recorded by ${s.caregiver_name}` : '—'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!actionModal}
        onClose={() => setActionModal(null)}
        onConfirm={handleConfirm}
        loading={submitting}
        confirmVariant={actionModal?.mode === 'administered' ? 'success' : 'primary'}
        confirmLabel={
          actionModal?.mode === 'administered' ? 'Confirm Administered' : 'Save Deferral'
        }
        title={
          actionModal?.mode === 'administered'
            ? 'Confirm Medication Administration'
            : 'Mark Dose Not Administered'
        }
      >
        {actionModal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-background p-3.5 text-sm">
              <p className="font-bold text-primary">
                {actionModal.slot.resident_name} (Room {actionModal.slot.room_number})
              </p>
              <p className="mt-0.5 text-ink">
                {actionModal.slot.medicine_name} — {actionModal.slot.dosage}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Scheduled: {formatTime12(actionModal.slot.scheduled_time)} on {actionModal.slot.scheduled_date}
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
              label="Notes (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Add any caregiver notes…"
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
