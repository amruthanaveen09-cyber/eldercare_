import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText,
  Image as ImageIcon,
  Plus,
  Search,
  Eye,
  Download,
  Edit2,
  Trash2,
  RotateCcw,
  Lock,
} from 'lucide-react';
import {
  Card,
  Button,
  Badge,
  ConfirmDialog,
  SkeletonRows,
  ErrorState,
  EmptyState,
  PageHeader,
} from '../components/ui';
import ReportUploadModal, { REPORT_TYPES } from '../components/reports/ReportUploadModal';
import ReportViewerModal from '../components/reports/ReportViewerModal';
import { medicalReportService, residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getTodayIST } from '../utils/formatters';

const TYPE_STYLES = {
  'Lab Test': 'bg-sky-50 text-sky-800 border-sky-200',
  Prescription: 'bg-teal-50 text-teal-800 border-teal-200',
  'Discharge Summary': 'bg-amber-50 text-amber-800 border-amber-200',
  'X-Ray': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Scan (CT/MRI/Ultrasound)': 'bg-purple-50 text-purple-800 border-purple-200',
  ECG: 'bg-rose-50 text-rose-800 border-rose-200',
  'Doctor Consultation': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Vaccination Record': 'bg-lime-50 text-lime-800 border-lime-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

function getPastDate(days) {
  const d = new Date(Date.now() - days * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export default function MedicalReportsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [residents, setResidents] = useState([]);
  const [reports, setReports] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [residentFilter, setResidentFilter] = useState(() => searchParams.get('resident_id') || '');
  const [typeFilter, setTypeFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [datePreset, setDatePreset] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingReport, setEditingReport] = useState(null);
  const [viewerReport, setViewerReport] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    residentService
      .list({ include_archived: 'true' })
      .then((d) => setResidents(d.residents || []))
      .catch(() => {});
  }, []);

  const handlePresetChange = (preset) => {
    setDatePreset(preset);
    setPage(1);
    const today = getTodayIST();
    if (preset === '30d') {
      setFromDate(getPastDate(30));
      setToDate(today);
    } else if (preset === '6m') {
      setFromDate(getPastDate(180));
      setToDate(today);
    } else if (preset === '1y') {
      setFromDate(getPastDate(365));
      setToDate(today);
    } else if (preset === '') {
      setFromDate('');
      setToDate('');
    }
  };

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await medicalReportService.list({
        resident_id: residentFilter || undefined,
        type: typeFilter || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        search: debouncedSearch.trim() || undefined,
        tag: tagFilter.trim() || undefined,
        sort: sortBy,
        page,
        limit: 12,
        include_deleted: includeDeleted && isAdmin ? 'true' : undefined,
      });
      setReports(data.reports || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load medical reports.'));
    } finally {
      setLoading(false);
    }
  }, [
    residentFilter,
    typeFilter,
    fromDate,
    toDate,
    debouncedSearch,
    tagFilter,
    sortBy,
    page,
    includeDeleted,
    isAdmin,
  ]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setResidentFilter('');
    setTypeFilter('');
    setTagFilter('');
    setDatePreset('');
    setFromDate('');
    setToDate('');
    setSortBy('date_desc');
    setIncludeDeleted(false);
    setPage(1);
  };

  const handleDownloadFirst = async (rep) => {
    const first = rep.files?.[0];
    if (!first) return;
    try {
      const blob = await medicalReportService.fetchFileBlob(rep.id, first.file_id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = first.original_name || 'medical-report';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Report downloaded.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to download report.'));
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await medicalReportService.remove(deleteTarget.id);
      toast.success('Report moved to deleted archive.');
      setDeleteTarget(null);
      await loadReports();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not delete report.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (rep) => {
    try {
      await medicalReportService.restore(rep.id);
      toast.success('Report restored.');
      await loadReports();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not restore report.'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medical Reports"
        subtitle="Store, search, and view uploaded lab results, prescriptions, scans, and consultation documents"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditingReport(null);
              setUploadOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Upload Report
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-primary/15 bg-primary-50/70 px-4 py-2.5 text-xs font-medium text-primary">
        <Lock className="h-4 w-4 shrink-0 text-secondary-dark" />
        <span>Medical reports are confidential. Access is recorded.</span>
      </div>

      {/* Search & Filters */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident name, EC-R-…, title, doctor/lab, or tag…"
              className="min-h-[42px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-sm text-ink focus:border-secondary focus:outline-none"
            />
          </div>

          <select
            value={residentFilter}
            onChange={(e) => {
              setResidentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by resident"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="">All Residents</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.resident_id})
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by report type"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="">All Report Types</option>
            {REPORT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <select
            value={datePreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            aria-label="Date range preset"
            className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="">Any Date</option>
            <option value="30d">Last 30 days</option>
            <option value="6m">Last 6 months</option>
            <option value="1y">Last year</option>
            <option value="custom">Custom range</option>
          </select>

          {datePreset === 'custom' && (
            <>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                aria-label="From date"
                className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                aria-label="To date"
                className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
              />
            </>
          )}

          <input
            type="text"
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by tag…"
            className="min-h-[40px] w-36 rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort reports"
            className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value="date_desc">Newest report date</option>
            <option value="date_asc">Oldest report date</option>
            <option value="uploaded_desc">Recently uploaded</option>
          </select>

          {isAdmin && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-muted">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => {
                  setIncludeDeleted(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-border text-primary"
              />
              Show deleted
            </label>
          )}

          <Button size="sm" variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </Card>

      {/* Results */}
      {loading ? (
        <SkeletonRows rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReports} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No reports found"
          description="Try adjusting your search or filters, or upload a new medical report."
          action={
            <Button
              onClick={() => {
                setEditingReport(null);
                setUploadOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Upload Report
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card padding="p-0" className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <thead className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-5 py-3.5">Report</th>
                    <th className="px-5 py-3.5">Resident</th>
                    <th className="px-5 py-3.5">Type</th>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Doctor / Lab</th>
                    <th className="px-5 py-3.5">Uploaded By</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reports.map((rep) => {
                    const firstIsPdf = rep.files?.[0]?.content_type === 'application/pdf';
                    const typeClass = TYPE_STYLES[rep.report_type] || TYPE_STYLES.Other;
                    return (
                      <tr
                        key={rep.id}
                        className={`hover:bg-background/60 ${rep.is_deleted ? 'opacity-60' : ''}`}
                      >
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => setViewerReport(rep)}
                            className="flex items-start gap-2.5 text-left"
                          >
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">
                              {firstIsPdf ? (
                                <FileText className="h-4 w-4" />
                              ) : (
                                <ImageIcon className="h-4 w-4" />
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-primary hover:underline">{rep.title}</p>
                              <p className="text-xs text-ink-muted">
                                {rep.file_count} file(s)
                                {rep.is_deleted ? ' • Deleted' : ''}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-ink">{rep.resident_name}</p>
                          <p className="text-xs text-ink-muted">
                            {rep.resident_code} • Room {rep.room_number}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${typeClass}`}
                          >
                            {rep.report_type}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-ink">{rep.report_date}</td>
                        <td className="px-5 py-3.5 text-xs text-ink-muted">
                          {rep.doctor_or_lab || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink-muted">
                          {rep.uploaded_by_name}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setViewerReport(rep)}
                              aria-label="View report"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDownloadFirst(rep)}
                              aria-label="Download report"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                            {rep.can_edit && !rep.is_deleted && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingReport(rep);
                                  setUploadOpen(true);
                                }}
                                aria-label="Edit report"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                            {isAdmin &&
                              (rep.is_deleted ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleRestore(rep)}
                                  aria-label="Restore report"
                                >
                                  <RotateCcw className="h-4 w-4 text-success" />
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-danger hover:bg-danger-light"
                                  onClick={() => setDeleteTarget(rep)}
                                  aria-label="Delete report"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {reports.map((rep) => {
              const typeClass = TYPE_STYLES[rep.report_type] || TYPE_STYLES.Other;
              return (
                <Card key={rep.id} padding="p-4" className={rep.is_deleted ? 'opacity-60' : ''}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-primary">{rep.title}</h3>
                      <p className="text-xs text-ink-muted">
                        {rep.resident_name} (Room {rep.room_number}) • {rep.report_date}
                      </p>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${typeClass}`}
                    >
                      {rep.report_type}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-xs text-ink-muted">{rep.file_count} file(s)</span>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setViewerReport(rep)}>
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDownloadFirst(rep)}>
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <span>
                Showing page {page} of {pages} ({total} total reports)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <ReportUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        residents={residents}
        defaultResidentId={residentFilter}
        editingReport={editingReport}
        onSuccess={loadReports}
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

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleSoftDelete}
        loading={deleting}
        confirmVariant="danger"
        confirmLabel="Delete Report"
        title="Delete Medical Report"
        message={`Move "${deleteTarget?.title}" for ${deleteTarget?.resident_name} to the deleted archive? Administrators can restore it later if needed.`}
      />
    </div>
  );
}
