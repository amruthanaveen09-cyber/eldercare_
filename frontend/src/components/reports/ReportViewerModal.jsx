import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Download,
  Printer,
  Edit2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Shield,
} from 'lucide-react';
import { Badge, Button, Loader, ErrorState } from '../ui';
import { medicalReportService } from '../../services/careService';
import { getApiErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeIST } from '../../utils/formatters';

export default function ReportViewerModal({ report, open, onClose, onEdit }) {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [fileIndex, setFileIndex] = useState(0);
  const [blobUrl, setBlobUrl] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [accessLogs, setAccessLogs] = useState([]);

  const files = report?.files || [];
  const currentFile = files[fileIndex] || null;

  const loadFile = useCallback(async () => {
    if (!open || !report || !currentFile) return;
    setLoadingFile(true);
    setFileError('');
    setZoom(1);
    setRotation(0);
    try {
      const blob = await medicalReportService.fetchFileBlob(report.id, currentFile.file_id, false);
      const url = URL.createObjectURL(blob);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } catch (err) {
      setFileError(getApiErrorMessage(err, 'Could not load report document.'));
    } finally {
      setLoadingFile(false);
    }
  }, [open, report, currentFile]);

  const loadLogs = useCallback(async () => {
    if (!open || !report || !isAdmin) return;
    try {
      const logs = await medicalReportService.accessLog(report.id);
      setAccessLogs(logs);
    } catch {
      setAccessLogs([]);
    }
  }, [open, report, isAdmin]);

  useEffect(() => {
    if (open) {
      setFileIndex(0);
    }
  }, [open, report?.id]);

  useEffect(() => {
    loadFile();
  }, [loadFile]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  if (!open || !report) return null;

  const isPdf = currentFile?.content_type === 'application/pdf';

  const handleDownload = async () => {
    if (!currentFile) return;
    try {
      const blob = await medicalReportService.fetchFileBlob(report.id, currentFile.file_id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = currentFile.original_name || 'medical-report';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      loadLogs();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Download failed.'));
    }
  };

  const handlePrint = () => {
    if (!blobUrl) return;
    const win = window.open(blobUrl, '_blank');
    if (win) {
      win.addEventListener('load', () => {
        win.focus();
        win.print();
      });
    } else {
      toast.info('Please allow pop-ups to print the document.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="fixed inset-0 bg-primary-dark/65 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-primary">{report.title}</h2>
            <p className="text-xs text-ink-muted">
              {report.resident_name} ({report.resident_code} • Room {report.room_number}) •{' '}
              {report.report_date}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleDownload} disabled={!currentFile}>
              <Download className="h-4 w-4" /> Download
            </Button>
            <Button size="sm" variant="outline" onClick={handlePrint} disabled={!blobUrl}>
              <Printer className="h-4 w-4" /> Print
            </Button>
            {report.can_edit && onEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onClose();
                  onEdit(report);
                }}
              >
                <Edit2 className="h-4 w-4" /> Edit
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="rounded-lg p-1.5 text-ink-muted hover:bg-primary-50 hover:text-primary"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Document Viewer Area */}
          <div className="flex flex-1 flex-col overflow-hidden bg-slate-100">
            {!isPdf && currentFile && (
              <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2">
                <span className="truncate text-xs font-semibold text-ink-muted">
                  {currentFile.original_name}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
                    <ZoomOut className="h-4 w-4" />
                  </Button>
                  <span className="text-xs font-semibold text-ink">{Math.round(zoom * 100)}%</span>
                  <Button size="sm" variant="ghost" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
                    <ZoomIn className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRotation((r) => (r + 90) % 360)}>
                    <RotateCw className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-1 items-center justify-center overflow-auto p-4">
              {loadingFile ? (
                <Loader label="Loading confidential document…" />
              ) : fileError ? (
                <ErrorState message={fileError} onRetry={loadFile} />
              ) : blobUrl ? (
                isPdf ? (
                  <iframe
                    src={blobUrl}
                    title={currentFile?.original_name || 'PDF Report'}
                    className="h-full w-full rounded-xl border border-border bg-white"
                  />
                ) : (
                  <img
                    src={blobUrl}
                    alt={currentFile?.original_name || 'Report image'}
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transition: 'transform 150ms ease',
                    }}
                    className="max-h-full max-w-full rounded-lg object-contain shadow-md"
                  />
                )
              ) : null}
            </div>

            {/* Multi-file strip */}
            {files.length > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-border bg-surface px-4 py-2.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={fileIndex === 0}
                  onClick={() => setFileIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <div className="flex items-center gap-2 overflow-x-auto">
                  {files.map((f, idx) => (
                    <button
                      key={f.file_id}
                      type="button"
                      onClick={() => setFileIndex(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        idx === fileIndex
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background text-ink-muted hover:text-primary'
                      }`}
                    >
                      {f.content_type === 'application/pdf' ? (
                        <FileText className="h-3.5 w-3.5" />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5" />
                      )}
                      File {idx + 1}
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={fileIndex === files.length - 1}
                  onClick={() => setFileIndex((i) => Math.min(files.length - 1, i + 1))}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Side Details Panel */}
          <aside className="w-full shrink-0 overflow-y-auto border-t border-border bg-surface p-5 lg:w-80 lg:border-l lg:border-t-0">
            <h3 className="text-sm font-bold uppercase tracking-wide text-primary">Report Details</h3>
            <div className="mt-3 space-y-2.5 text-sm">
              <div>
                <span className="text-xs font-semibold text-ink-muted">Type</span>
                <div className="mt-0.5">
                  <Badge variant="secondary">{report.report_type}</Badge>
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-ink-muted">Report Date</span>
                <p className="font-semibold text-ink">{report.report_date}</p>
              </div>
              {report.doctor_or_lab && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted">Doctor / Lab</span>
                  <p className="font-medium text-ink">{report.doctor_or_lab}</p>
                </div>
              )}
              {report.notes && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted">Notes</span>
                  <p className="text-xs leading-relaxed text-ink">{report.notes}</p>
                </div>
              )}
              {report.tags?.length > 0 && (
                <div>
                  <span className="text-xs font-semibold text-ink-muted">Tags</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {report.tags.map((t) => (
                      <Badge key={t} variant="neutral">
                        #{t}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              <div className="border-t border-border pt-2.5 text-xs text-ink-muted">
                <p>
                  Uploaded by <strong className="text-ink">{report.uploaded_by_name}</strong>
                </p>
                <p className="mt-0.5">{formatDateTimeIST(report.created_at)}</p>
              </div>
            </div>

            {isAdmin && (
              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
                  <Shield className="h-3.5 w-3.5 text-secondary-dark" /> Access Audit Log
                </div>
                {accessLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-muted">No access events recorded yet.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {accessLogs.slice(0, 12).map((l) => (
                      <div key={l.id} className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs">
                        <div className="flex items-center justify-between font-semibold text-ink">
                          <span className="capitalize">{l.action}</span>
                          <span className="text-ink-muted">{l.user_name}</span>
                        </div>
                        <p className="text-[11px] text-ink-muted">{formatDateTimeIST(l.timestamp)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
