import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckSquare,
  CheckCircle2,
  XCircle,
  Search,
  Printer,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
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
import { checklistService, administrationService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ROUNDS,
  NOT_GIVEN_REASONS,
  getTodayIST,
  formatTime12,
  formatDateTimeIST,
  statusMeta,
} from '../utils/formatters';

export default function ChecklistPage() {
  const toast = useToast();

  const [date, setDate] = useState(getTodayIST());
  const [round, setRound] = useState('Morning');
  const [roundInitialized, setRoundInitialized] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionModal, setActionModal] = useState(null);
  const [reason, setReason] = useState(NOT_GIVEN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingOff, setSigningOff] = useState(false);

  const loadChecklist = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await checklistService.get({
        date,
        round: roundInitialized ? round : undefined,
        search: search.trim() || undefined,
        only_pending: onlyPending ? 'true' : undefined,
      });
      setData(res);
      if (!roundInitialized && res.round) {
        setRound(res.round);
        setRoundInitialized(true);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load medication checklist.'));
    } finally {
      setLoading(false);
    }
  }, [date, round, roundInitialized, search, onlyPending]);

  useEffect(() => {
    const t = setTimeout(loadChecklist, 150);
    return () => clearTimeout(t);
  }, [loadChecklist]);

  const handleConfirmDose = async () => {
    if (!actionModal) return;
    const { dose, mode } = actionModal;
    setSubmitting(true);
    try {
      await administrationService.record({
        medication_id: dose.medication_id,
        scheduled_date: dose.scheduled_date,
        scheduled_time: dose.scheduled_time,
        status: mode,
        reason:
          mode === 'not_administered'
            ? `${reason}${notes.trim() ? `: ${notes.trim()}` : ''}`
            : notes.trim(),
      });
      toast.success(
        mode === 'administered'
          ? `Checked off ${dose.medicine_name} for ${dose.resident_name}.`
          : `Marked ${dose.medicine_name} as not given.`
      );
      setActionModal(null);
      setNotes('');
      await loadChecklist();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update checklist item.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignoff = async () => {
    setSigningOff(true);
    try {
      await checklistService.signoff(date, round);
      toast.success(`${round} round signed off successfully.`);
      await loadChecklist();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not complete round sign-off.'));
    } finally {
      setSigningOff(false);
    }
  };

  const summary = data?.summary || {};
  const completedCount = (summary.given || 0) + (summary.not_given || 0);
  const progressPct = summary.total ? Math.round((completedCount / summary.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medication Checklist"
        subtitle="Verify whether each scheduled medicine has been given and sign off completed rounds"
        actions={
          <Button variant="outline" className="no-print" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Checklist
          </Button>
        }
      />

      {/* Round Tabs & Filters */}
      <Card padding="p-4" className="no-print">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {ROUNDS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRoundInitialized(true);
                  setRound(r);
                }}
                className={`min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  round === r
                    ? 'bg-primary text-white shadow-sm'
                    : 'border border-border bg-surface text-ink-muted hover:bg-primary-50 hover:text-primary'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Checklist date"
              className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-primary"
            />
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search resident or medicine…"
                className="min-h-[40px] w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-ink focus:border-secondary focus:outline-none"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-muted">
              <input
                type="checkbox"
                checked={onlyPending}
                onChange={(e) => setOnlyPending(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary"
              />
              Pending only
            </label>
          </div>
        </div>
      </Card>

      {/* Progress Bar & Sign-Off */}
      {!loading && !error && (
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-primary">
                  {round} Round Progress ({completedCount} / {summary.total || 0} Checked)
                </span>
                <span className="font-bold text-secondary-dark">{progressPct}%</span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-primary-50">
                <div
                  className="h-full rounded-full bg-success transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-ink-muted">
                <span className="font-semibold text-success-dark">Given: {summary.given || 0}</span>
                <span className="font-semibold text-warning-dark">Pending: {summary.pending || 0}</span>
                <span className="font-semibold text-danger-dark">Missed: {summary.missed || 0}</span>
                <span className="font-semibold text-ink-muted">Not Given: {summary.not_given || 0}</span>
              </div>
            </div>

            <div className="no-print">
              {data?.signoff ? (
                <div className="rounded-xl border border-success/30 bg-success-light px-4 py-2.5 text-xs text-success-dark">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldCheck className="h-4 w-4" /> Round Signed Off
                  </div>
                  <p className="mt-0.5">
                    By {data.signoff.caregiver_name} • {formatDateTimeIST(data.signoff.completed_at)}
                  </p>
                </div>
              ) : (
                <Button
                  variant="primary"
                  disabled={!summary.all_handled || data?.is_future}
                  loading={signingOff}
                  onClick={handleSignoff}
                >
                  <ShieldCheck className="h-4 w-4" /> Sign Off {round} Round
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Checklist Groups */}
      {loading ? (
        <Loader label="Loading checklist…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadChecklist} />
      ) : (data?.groups || []).length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No checklist items"
          description={`No doses scheduled for the ${round} round on ${date}.`}
        />
      ) : (
        <div className="space-y-4">
          {data.groups.map((g) => (
            <Card key={g.resident_id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h3 className="text-lg font-bold text-primary">
                    {g.resident_name}{' '}
                    <span className="text-sm font-semibold text-ink-muted">• Room {g.room_number}</span>
                  </h3>
                  {g.allergies && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-warning-dark">
                      <AlertTriangle className="h-3.5 w-3.5" /> Allergies: {g.allergies}
                    </p>
                  )}
                </div>
                <Badge variant="primary">{g.resident_code}</Badge>
              </div>

              <div className="space-y-2.5">
                {g.doses.map((dose) => {
                  const meta = statusMeta(dose.status);
                  const canAct = !data.is_future && (dose.status === 'pending' || dose.status === 'missed');
                  const isGiven = dose.status === 'administered';
                  return (
                    <div
                      key={`${dose.medication_id}_${dose.scheduled_time}`}
                      className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                        isGiven
                          ? 'border-success/25 bg-success-light/40'
                          : 'border-border bg-background'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          disabled={!canAct}
                          onClick={() => {
                            setNotes('');
                            setActionModal({ dose, mode: 'administered' });
                          }}
                          aria-label={`Check ${dose.medicine_name}`}
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            isGiven
                              ? 'border-success bg-success text-white'
                              : canAct
                              ? 'border-primary/40 bg-white hover:border-success'
                              : 'border-border bg-slate-100 opacity-60'
                          }`}
                        >
                          {isGiven && <CheckCircle2 className="h-4 w-4" />}
                        </button>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-ink">{dose.medicine_name}</span>
                            <span className="text-sm text-ink-muted">({dose.dosage})</span>
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Scheduled: <strong>{formatTime12(dose.scheduled_time)}</strong>
                            {dose.instructions ? ` • ${dose.instructions}` : ''}
                            {dose.actual_administration_time
                              ? ` • Given at ${formatDateTimeIST(dose.actual_administration_time)}`
                              : ''}
                            {dose.reason ? ` • Note: ${dose.reason}` : ''}
                          </p>
                        </div>
                      </div>

                      {canAct && (
                        <div className="no-print flex items-center gap-2 pl-9 sm:pl-0">
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => {
                              setNotes('');
                              setActionModal({ dose, mode: 'administered' });
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4" /> Given
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setReason(NOT_GIVEN_REASONS[0]);
                              setNotes('');
                              setActionModal({ dose, mode: 'not_administered' });
                            }}
                          >
                            <XCircle className="h-4 w-4" /> Not Given
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!actionModal}
        onClose={() => setActionModal(null)}
        onConfirm={handleConfirmDose}
        loading={submitting}
        confirmVariant={actionModal?.mode === 'administered' ? 'success' : 'primary'}
        confirmLabel={actionModal?.mode === 'administered' ? 'Confirm Given' : 'Save Not Given'}
        title={
          actionModal?.mode === 'administered'
            ? 'Confirm Medicine Given'
            : 'Record Medicine Not Given'
        }
      >
        {actionModal && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-background p-3.5 text-sm">
              <p className="font-bold text-primary">
                {actionModal.dose.resident_name} (Room {actionModal.dose.room_number})
              </p>
              <p className="mt-0.5 text-ink">
                {actionModal.dose.medicine_name} — {actionModal.dose.dosage}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Scheduled: {formatTime12(actionModal.dose.scheduled_time)}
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
              placeholder="Optional observation…"
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
