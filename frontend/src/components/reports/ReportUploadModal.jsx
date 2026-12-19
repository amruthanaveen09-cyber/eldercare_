import React, { useState, useEffect, useRef } from 'react';
import { UploadCloud, FileText, Image as ImageIcon, Trash2, AlertCircle } from 'lucide-react';
import { Modal, Button, Input, Select, Textarea } from '../ui';
import { medicalReportService } from '../../services/careService';
import { getApiErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { getTodayIST } from '../../utils/formatters';

export const REPORT_TYPES = [
  'Lab Test',
  'Prescription',
  'Discharge Summary',
  'X-Ray',
  'Scan (CT/MRI/Ultrasound)',
  'ECG',
  'Doctor Consultation',
  'Vaccination Record',
  'Other',
];

const ALLOWED_EXTS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 5;

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ReportUploadModal({
  open,
  onClose,
  residents = [],
  defaultResidentId = '',
  editingReport = null,
  onSuccess,
}) {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    resident_id: '',
    title: '',
    report_type: 'Lab Test',
    report_date: getTodayIST(),
    doctor_or_lab: '',
    notes: '',
    tags: '',
  });
  const [existingFiles, setExistingFiles] = useState([]);
  const [removedFileIds, setRemovedFileIds] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]); // { file, previewUrl }
  const [dragActive, setDragActive] = useState(false);
  const [formError, setFormError] = useState('');
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setProgress(0);
    setRemovedFileIds([]);
    setSelectedFiles([]);
    if (editingReport) {
      setForm({
        resident_id: editingReport.resident_id || '',
        title: editingReport.title || '',
        report_type: editingReport.report_type || 'Lab Test',
        report_date: editingReport.report_date || getTodayIST(),
        doctor_or_lab: editingReport.doctor_or_lab || '',
        notes: editingReport.notes || '',
        tags: (editingReport.tags || []).join(', '),
      });
      setExistingFiles(editingReport.files || []);
    } else {
      setForm({
        resident_id: defaultResidentId || residents[0]?.id || '',
        title: '',
        report_type: 'Lab Test',
        report_date: getTodayIST(),
        doctor_or_lab: '',
        notes: '',
        tags: '',
      });
      setExistingFiles([]);
    }
  }, [open, editingReport, defaultResidentId, residents]);

  useEffect(() => {
    return () => {
      selectedFiles.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [selectedFiles]);

  const addFiles = (fileList) => {
    setFormError('');
    const incoming = Array.from(fileList || []);
    const activeExisting = existingFiles.filter((f) => !removedFileIds.includes(f.file_id)).length;
    if (activeExisting + selectedFiles.length + incoming.length > MAX_FILES) {
      setFormError(`Maximum ${MAX_FILES} files allowed per report.`);
      return;
    }

    const next = [];
    for (const file of incoming) {
      const lower = file.name.toLowerCase();
      const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
      if (!validExt) {
        setFormError(`Unsupported file "${file.name}". Only PDF, JPG, JPEG, and PNG are allowed.`);
        return;
      }
      if (file.size > MAX_BYTES) {
        setFormError(`"${file.name}" exceeds the 10 MB limit.`);
        return;
      }
      const isImg = lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
      next.push({
        file,
        previewUrl: isImg ? URL.createObjectURL(file) : null,
      });
    }
    setSelectedFiles((prev) => [...prev, ...next]);
  };

  const removeSelected = (idx) => {
    setSelectedFiles((prev) => {
      const target = prev[idx];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.resident_id) {
      setFormError('Please select a resident.');
      return;
    }
    if (!form.title.trim()) {
      setFormError('Report title is required.');
      return;
    }
    if (form.report_date > getTodayIST()) {
      setFormError('Report date cannot be in the future.');
      return;
    }
    if (form.notes.length > 500) {
      setFormError('Notes cannot exceed 500 characters.');
      return;
    }

    const remainingExisting = existingFiles.filter((f) => !removedFileIds.includes(f.file_id));
    if (remainingExisting.length + selectedFiles.length === 0) {
      setFormError('Please attach at least one PDF, JPG, JPEG, or PNG file.');
      return;
    }

    const fd = new FormData();
    fd.append('resident_id', form.resident_id);
    fd.append('title', form.title.trim());
    fd.append('report_type', form.report_type);
    fd.append('report_date', form.report_date);
    fd.append('doctor_or_lab', form.doctor_or_lab.trim());
    fd.append('notes', form.notes.trim());
    fd.append('tags', form.tags);
    if (removedFileIds.length > 0) {
      fd.append('remove_file_ids', removedFileIds.join(','));
    }
    selectedFiles.forEach((item) => fd.append('files', item.file));

    setSubmitting(true);
    setProgress(10);
    try {
      const saved = editingReport
        ? await medicalReportService.update(editingReport.id, fd, setProgress)
        : await medicalReportService.upload(fd, setProgress);
      toast.success(editingReport ? 'Medical report updated.' : 'Medical report uploaded.');
      if (onSuccess) onSuccess(saved);
      onClose();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to save medical report.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title={editingReport ? 'Edit Medical Report' : 'Upload Medical Report'}
      subtitle="Attach PDF, JPG, JPEG, or PNG documents (max 10 MB each, up to 5 files)"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-light px-3.5 py-2.5 text-sm font-medium text-danger-dark">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Resident"
            required
            value={form.resident_id}
            onChange={(e) => setForm({ ...form, resident_id: e.target.value })}
            disabled={!!editingReport}
          >
            <option value="">Select resident…</option>
            {residents
              .filter((r) => !r.is_archived)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.resident_id} • Room {r.room_number})
                </option>
              ))}
          </Select>

          <Select
            label="Report Type"
            required
            value={form.report_type}
            onChange={(e) => setForm({ ...form, report_type: e.target.value })}
          >
            {REPORT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Report Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g., Blood Sugar Test – Fasting"
          />
          <Input
            label="Report Date"
            type="date"
            required
            max={getTodayIST()}
            value={form.report_date}
            onChange={(e) => setForm({ ...form, report_date: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Doctor / Hospital / Lab (Optional)"
            value={form.doctor_or_lab}
            onChange={(e) => setForm({ ...form, doctor_or_lab: e.target.value })}
            placeholder="e.g., CityCare Diagnostics"
          />
          <Input
            label="Tags (Optional, comma-separated)"
            value={form.tags}
            onChange={(e) => setForm({ ...form, tags: e.target.value })}
            placeholder="e.g., diabetes, follow-up"
          />
        </div>

        <div>
          <Textarea
            label={`Notes (Optional, ${form.notes.length}/500)`}
            maxLength={500}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            rows={2}
            placeholder="Brief factual context (e.g., routine quarterly check)…"
          />
        </div>

        {/* Existing files when editing */}
        {existingFiles.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink">Attached Files</p>
            <div className="space-y-2">
              {existingFiles.map((f) => {
                const isRemoved = removedFileIds.includes(f.file_id);
                return (
                  <div
                    key={f.file_id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      isRemoved ? 'border-danger/30 bg-danger-light/40 opacity-60' : 'border-border bg-background'
                    }`}
                  >
                    <span className="truncate font-semibold text-primary">
                      {f.original_name} ({formatBytes(f.size_bytes)})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRemovedFileIds((prev) =>
                          isRemoved ? prev.filter((x) => x !== f.file_id) : [...prev, f.file_id]
                        )
                      }
                      className="font-semibold text-danger hover:underline"
                    >
                      {isRemoved ? 'Undo' : 'Remove'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Drag & Drop File Zone */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            {editingReport ? 'Add More Files (Optional)' : 'Upload Files *'}
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
              dragActive ? 'border-secondary bg-secondary-50' : 'border-border bg-background'
            }`}
          >
            <UploadCloud className="mb-2 h-8 w-8 text-secondary-dark" />
            <p className="text-sm font-semibold text-primary">
              Drag &amp; drop PDF, JPG, JPEG, or PNG files here
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">Up to 5 files, max 10 MB per file</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse files
            </Button>
          </div>

          {selectedFiles.length > 0 && (
            <div className="mt-3 space-y-2">
              {selectedFiles.map((item, idx) => (
                <div
                  key={`${item.file.name}_${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-10 w-10 rounded-lg object-cover border border-border"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary">
                        {item.file.name.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="h-5 w-5" />
                        ) : (
                          <ImageIcon className="h-5 w-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{item.file.name}</p>
                      <p className="text-xs text-ink-muted">{formatBytes(item.file.size)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSelected(idx)}
                    aria-label="Remove file"
                    className="rounded-lg p-1.5 text-danger hover:bg-danger-light"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {submitting && (
          <div>
            <div className="mb-1 flex justify-between text-xs font-semibold text-primary">
              <span>Uploading…</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-primary-50">
              <div
                className="h-full bg-secondary transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-border pt-4">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {editingReport ? 'Save Changes' : 'Upload Report'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
