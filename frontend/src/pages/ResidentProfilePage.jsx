import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  AlertTriangle,
  Pill,
  CalendarClock,
  ClipboardList,
  Clock,
  FileText,
  Plus,
  Eye,
} from 'lucide-react';
import {
  Card,
  Badge,
  Button,
  Loader,
  ErrorState,
  EmptyState,
  PageHeader,
} from '../components/ui';
import ReportUploadModal, { REPORT_TYPES } from '../components/reports/ReportUploadModal';
import ReportViewerModal from '../components/reports/ReportViewerModal';
import { residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { formatTime12, formatDateTimeIST, statusMeta } from '../utils/formatters';

export default function ResidentProfilePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [reports, setReports] = useState([]);
  const [reportTypeFilter, setReportTypeFilter] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingReport, setEditingReport] = useState(null);
  const [viewerReport, setViewerReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, repRes] = await Promise.all([
        residentService.get(id),
        residentService.reports(id).catch(() => ({ reports: [] })),
      ]);
      setData(res);
      setReports(repRes.reports || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load resident profile.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Loader label="Loading resident profile…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data?.resident) return null;

  const { resident, medications = [], today_schedule = [], recent_history = [] } = data;

  const filteredReports = reportTypeFilter
    ? reports.filter((r) => r.report_type === reportTypeFilter)
    : reports;

  const timelineGroups = filteredReports.reduce((acc, r) => {
    const dt = new Date(`${r.report_date}T00:00:00`);
    const label = Number.isNaN(dt.getTime())
      ? 'Other'
      : dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
    if (!acc[label]) acc[label] = [];
    acc[label].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/residents"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Residents
        </Link>
        <PageHeader
          title={resident.name}
          subtitle={`${resident.resident_id} • ${resident.age} yrs • ${resident.gender} • Room ${resident.room_number}`}
          actions={
            <div className="flex items-center gap-2">
              <Badge variant="primary">{resident.active_medications_count ?? 0} Active Medicines</Badge>
              {resident.is_archived && <Badge variant="neutral">Archived</Badge>}
            </div>
          }
        />
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">Room &amp; Basic Info</h3>
          <p className="mt-2 text-xl font-bold text-primary">Room {resident.room_number}</p>
          <p className="mt-1 text-sm text-ink-muted">
            ID: <span className="font-semibold text-ink">{resident.resident_id}</span>
          </p>
        </Card>

        <Card>
          <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">Emergency Contact</h3>
          <p className="mt-2 text-base font-bold text-primary">
            {resident.emergency_contact?.name || '—'}
          </p>
          {resident.emergency_contact?.phone && (
            <a
              href={`tel:${resident.emergency_contact.phone}`}
              className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-secondary-dark hover:underline"
            >
              <Phone className="h-4 w-4" /> {resident.emergency_contact.phone}
            </a>
          )}
        </Card>

        <Card>
          <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">Medical Notes &amp; Allergies</h3>
          {resident.allergies ? (
            <div className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-warning-dark">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Allergies: {resident.allergies}</span>
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-muted">No known allergies recorded.</p>
          )}
          {resident.medical_notes && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-ink-muted">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{resident.medical_notes}</span>
            </p>
          )}
        </Card>
      </div>

      {/* Assigned Medications */}
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pill className="h-5 w-5 text-secondary-dark" />
            <h2 className="text-lg font-bold text-primary">Assigned Medications</h2>
          </div>
          <Link to="/medications">
            <Button size="sm" variant="outline">Manage Medications</Button>
          </Link>
        </div>

        {medications.length === 0 ? (
          <EmptyState
            icon={Pill}
            title="No medications assigned"
            description="No medicines have been linked to this resident yet."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {medications.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-primary">{m.medicine_name}</p>
                    <p className="text-sm text-ink">
                      {m.dosage} • {m.frequency}
                    </p>
                  </div>
                  <Badge variant={m.status === 'active' ? 'success' : 'neutral'}>
                    {m.status === 'active' ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(m.scheduled_times || []).map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 text-xs font-medium text-primary border border-border"
                    >
                      <Clock className="h-3 w-3" /> {formatTime12(t)}
                    </span>
                  ))}
                </div>
                {m.instructions && (
                  <p className="mt-2 text-xs text-secondary-dark">Instructions: {m.instructions}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Today's Schedule & Recent History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold text-primary">Today&apos;s Schedule</h2>
          </div>
          {today_schedule.length === 0 ? (
            <p className="text-sm text-ink-muted">No doses scheduled for today.</p>
          ) : (
            <div className="space-y-2.5">
              {today_schedule.map((s) => {
                const meta = statusMeta(s.status);
                return (
                  <div
                    key={`${s.medication_id}_${s.scheduled_time}`}
                    className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-primary">{s.medicine_name}</p>
                      <p className="text-xs text-ink-muted">
                        {s.dosage} • {formatTime12(s.scheduled_time)} ({s.round})
                      </p>
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-secondary-dark" />
            <h2 className="text-lg font-bold text-primary">Recent Administration History</h2>
          </div>
          {recent_history.length === 0 ? (
            <p className="text-sm text-ink-muted">No administration history recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {recent_history.map((h) => {
                const meta = statusMeta(h.status);
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {h.medicine_name} <span className="font-normal text-ink-muted">({h.dosage})</span>
                      </p>
                      <p className="text-xs text-ink-muted">
                        {h.scheduled_date} • {formatTime12(h.scheduled_time)}
                        {h.actual_administration_time
                          ? ` • Given: ${formatDateTimeIST(h.actual_administration_time)}`
                          : ''}
                      </p>
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Medical Reports Timeline */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-secondary-dark" />
            <div>
              <h2 className="text-lg font-bold text-primary">Medical Reports</h2>
              <p className="text-xs text-ink-muted">
                Confidential uploaded documents grouped by year &amp; month
              </p>
            </div>
          </div>
          {!resident.is_archived && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setEditingReport(null);
                setUploadOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Upload Report
            </Button>
          )}
        </div>

        {/* Type filter chips */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setReportTypeFilter('')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              reportTypeFilter === ''
                ? 'bg-primary text-white'
                : 'border border-border bg-background text-ink-muted hover:text-primary'
            }`}
          >
            All ({reports.length})
          </button>
          {REPORT_TYPES.filter((t) => reports.some((r) => r.report_type === t)).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setReportTypeFilter(t)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                reportTypeFilter === t
                  ? 'bg-secondary text-white'
                  : 'border border-border bg-background text-ink-muted hover:text-primary'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {filteredReports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No medical reports yet"
            description="Upload lab results, prescriptions, or scans for this resident."
          />
        ) : (
          <div className="space-y-5">
            {Object.entries(timelineGroups).map(([monthLabel, items]) => (
              <div key={monthLabel}>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-secondary-dark">
                  {monthLabel}
                </h3>
                <div className="space-y-2 border-l-2 border-secondary/30 pl-4">
                  {items.map((rep) => (
                    <div
                      key={rep.id}
                      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-primary">{rep.title}</span>
                          <Badge variant="secondary">{rep.report_type}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {rep.report_date}
                          {rep.doctor_or_lab ? ` • ${rep.doctor_or_lab}` : ''} • {rep.file_count} file(s)
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setViewerReport(rep)}>
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ReportUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        residents={[resident]}
        defaultResidentId={resident.id}
        editingReport={editingReport}
        onSuccess={load}
      />

      <ReportViewerModal
        open={!!viewerReport}
        report={viewerReport}
        onClose={() => setViewerReport(null)}
        onEdit={(rep) => {
          setEditingReport(rep);
          setUploadOpen(true);
        }}
      />
    </div>
  );
}
