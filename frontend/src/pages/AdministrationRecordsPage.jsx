import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardList, History, Edit3 } from 'lucide-react';
import {
  Card,
  Badge,
  Button,
  Modal,
  Select,
  Textarea,
  Loader,
  ErrorState,
  EmptyState,
  PageHeader,
} from '../components/ui';
import { administrationService, residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatTime12, formatDateTimeIST, statusMeta } from '../utils/formatters';

export default function AdministrationRecordsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [records, setRecords] = useState([]);
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [dateFilter, setDateFilter] = useState('');
  const [residentFilter, setResidentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [correctTarget, setCorrectTarget] = useState(null);
  const [correctStatus, setCorrectStatus] = useState('administered');
  const [correctReason, setCorrectReason] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);

  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recRes, resData] = await Promise.all([
        administrationService.list({
          date: dateFilter || undefined,
          resident_id: residentFilter || undefined,
          status: statusFilter || undefined,
        }),
        residentService.list(),
      ]);
      setRecords(recRes.records || []);
      setResidents(resData.residents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load administration records.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, residentFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCorrection = (rec) => {
    setCorrectTarget(rec);
    setCorrectStatus(rec.status);
    setCorrectReason('');
  };

  const handleSaveCorrection = async (e) => {
    e.preventDefault();
    if (!correctReason.trim()) {
      toast.error('Please provide a reason for this correction.');
      return;
    }
    setSavingCorrection(true);
    try {
      await administrationService.correct(correctTarget.id, {
        status: correctStatus,
        correction_reason: correctReason.trim(),
      });
      toast.success('Correction logged with audit trail.');
      setCorrectTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save correction.'));
    } finally {
      setSavingCorrection(false);
    }
  };

  const openHistory = async (rec) => {
    setHistoryLoading(true);
    setHistoryTarget({ ...rec, correction_history: [] });
    try {
      const full = await administrationService.get(rec.id);
      setHistoryTarget(full);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not load audit trail.'));
      setHistoryTarget(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration Records"
        subtitle="Permanent medication administration log with controlled correction audit trail"
      />

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          />

          <select
            value={residentFilter}
            onChange={(e) => setResidentFilter(e.target.value)}
            aria-label="Filter by resident"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="">All Residents</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="">All Statuses</option>
            <option value="administered">Administered</option>
            <option value="not_administered">Not Administered</option>
            <option value="missed">Missed</option>
          </select>

          {(dateFilter || residentFilter || statusFilter) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDateFilter('');
                setResidentFilter('');
                setStatusFilter('');
              }}
            >
              Clear Filters
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <Loader label="Loading administration records…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No administration records found"
          description="Records will appear here once caregivers mark scheduled doses."
        />
      ) : (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-5 py-3.5">Date &amp; Scheduled</th>
                  <th className="px-5 py-3.5">Resident</th>
                  <th className="px-5 py-3.5">Medicine &amp; Dosage</th>
                  <th className="px-5 py-3.5">Actual Time</th>
                  <th className="px-5 py-3.5">Caregiver</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map((r) => {
                  const meta = statusMeta(r.status);
                  return (
                    <tr key={r.id} className="hover:bg-background/60">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-primary">{r.scheduled_date}</p>
                        <p className="text-xs text-ink-muted">{formatTime12(r.scheduled_time)}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-ink">{r.resident_name}</p>
                        <p className="text-xs text-ink-muted">Room {r.room_number}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-ink">{r.medicine_name}</p>
                        <p className="text-xs text-ink-muted">{r.dosage}</p>
                        {r.reason && <p className="mt-0.5 text-xs text-ink-muted">Note: {r.reason}</p>}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-ink-muted">
                        {formatDateTimeIST(r.actual_administration_time)}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-ink">
                        {r.caregiver_name || 'Staff'}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          {r.is_corrected && (
                            <Badge variant="secondary">Corrected ({r.correction_count})</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {r.is_corrected && (
                            <Button size="sm" variant="outline" onClick={() => openHistory(r)}>
                              <History className="h-3.5 w-3.5" /> Trail
                            </Button>
                          )}
                          {isAdmin && (
                            <Button size="sm" variant="ghost" onClick={() => openCorrection(r)}>
                              <Edit3 className="h-3.5 w-3.5" /> Correct
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Correction Modal */}
      <Modal
        open={!!correctTarget}
        onClose={() => setCorrectTarget(null)}
        title="Controlled Record Correction"
        subtitle="Original record is preserved in the audit trail"
      >
        {correctTarget && (
          <form onSubmit={handleSaveCorrection} className="space-y-4">
            <div className="rounded-xl border border-border bg-background p-3.5 text-sm">
              <p className="font-bold text-primary">
                {correctTarget.resident_name} — {correctTarget.medicine_name}
              </p>
              <p className="text-xs text-ink-muted">
                {correctTarget.scheduled_date} at {formatTime12(correctTarget.scheduled_time)}
              </p>
            </div>

            <Select
              label="Updated Status"
              value={correctStatus}
              onChange={(e) => setCorrectStatus(e.target.value)}
            >
              <option value="administered">Administered</option>
              <option value="not_administered">Not Administered</option>
              <option value="missed">Missed</option>
            </Select>

            <Textarea
              label="Correction Reason (Required)"
              required
              value={correctReason}
              onChange={(e) => setCorrectReason(e.target.value)}
              placeholder="Explain why this record is being corrected…"
              rows={3}
            />

            <div className="flex justify-end gap-2.5">
              <Button variant="outline" onClick={() => setCorrectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingCorrection}>
                Save Correction
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Audit Trail Modal */}
      <Modal
        open={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        title="Correction Audit Trail"
        subtitle={
          historyTarget
            ? `${historyTarget.resident_name} • ${historyTarget.medicine_name}`
            : ''
        }
      >
        {historyLoading ? (
          <Loader label="Loading audit trail…" />
        ) : (
          <div className="space-y-3">
            {(historyTarget?.correction_history || []).map((item, idx) => (
              <div key={idx} className="rounded-xl border border-border bg-background p-3.5 text-xs">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span>{item.corrected_by_name}</span>
                  <span className="text-ink-muted">{formatDateTimeIST(item.corrected_at)}</span>
                </div>
                <p className="mt-1 text-ink">
                  Status: <strong>{item.previous_values?.status}</strong> →{' '}
                  <strong>{item.new_values?.status}</strong>
                </p>
                <p className="mt-1 text-ink-muted">Reason: {item.reason}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
