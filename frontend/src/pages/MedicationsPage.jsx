import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Pill,
  Plus,
  Search,
  Edit2,
  Trash2,
  Clock,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  Card,
  Button,
  Badge,
  Input,
  Select,
  Textarea,
  Modal,
  ConfirmDialog,
  Loader,
  ErrorState,
  EmptyState,
  PageHeader,
} from '../components/ui';
import { medicationService, residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { FREQUENCY_TIME_DEFAULTS, formatTime12, getTodayIST } from '../utils/formatters';

const INITIAL_FORM = {
  resident_id: '',
  medicine_name: '',
  dosage: '',
  frequency: 'Once daily',
  scheduled_times: ['08:00'],
  start_date: getTodayIST(),
  end_date: '',
  prescribing_doctor: '',
  instructions: '',
  status: 'active',
};

export default function MedicationsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [medications, setMedications] = useState([]);
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [residentFilter, setResidentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [newTime, setNewTime] = useState('08:00');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [medList, resData] = await Promise.all([
        medicationService.list({
          search: search.trim() || undefined,
          resident_id: residentFilter || undefined,
          status: statusFilter || undefined,
        }),
        residentService.list(),
      ]);
      setMedications(medList || []);
      setResidents(resData.residents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load medications.'));
    } finally {
      setLoading(false);
    }
  }, [search, residentFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...INITIAL_FORM,
      resident_id: residents[0]?.id || '',
      start_date: getTodayIST(),
    });
    setFormOpen(true);
  };

  const openEdit = (m) => {
    setEditing(m);
    setForm({
      resident_id: m.resident_id || '',
      medicine_name: m.medicine_name || '',
      dosage: m.dosage || '',
      frequency: m.frequency || 'Once daily',
      scheduled_times: m.scheduled_times?.length ? [...m.scheduled_times] : ['08:00'],
      start_date: m.start_date || getTodayIST(),
      end_date: m.end_date || '',
      prescribing_doctor: m.prescribing_doctor || '',
      instructions: m.instructions || '',
      status: m.status || 'active',
    });
    setFormOpen(true);
  };

  const handleFrequencyChange = (freq) => {
    const defaults = FREQUENCY_TIME_DEFAULTS[freq] || ['08:00'];
    setForm((prev) => ({ ...prev, frequency: freq, scheduled_times: [...defaults] }));
  };

  const addTimeSlot = () => {
    if (!newTime || form.scheduled_times.includes(newTime)) return;
    setForm((prev) => ({
      ...prev,
      scheduled_times: [...prev.scheduled_times, newTime].sort(),
    }));
  };

  const removeTimeSlot = (t) => {
    if (form.scheduled_times.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      scheduled_times: prev.scheduled_times.filter((x) => x !== t),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        medicine_name: form.medicine_name.trim(),
        dosage: form.dosage.trim(),
        prescribing_doctor: form.prescribing_doctor.trim(),
        instructions: form.instructions.trim(),
        end_date: form.end_date || '',
      };
      if (editing) {
        await medicationService.update(editing.id, payload);
        toast.success('Medication updated.');
      } else {
        await medicationService.create(payload);
        toast.success('Medication added to schedule.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save medication.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await medicationService.remove(deleteTarget.id);
      toast.success('Medication deleted.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Cannot delete medication.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medications"
        subtitle="Manage prescribed medicines, dosages, frequencies, and scheduled timings"
        actions={
          isAdmin && (
            <Button variant="primary" onClick={openAdd} disabled={residents.length === 0}>
              <Plus className="h-4 w-4" /> Add Medication
            </Button>
          )
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-secondary/30 bg-secondary-50 px-4 py-3 text-xs text-primary">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-secondary-dark" />
        <p>
          <strong>Clinical Safety Notice:</strong> ElderCare records medication instructions entered
          by authorized staff only. It does not prescribe medicines or modify dosages independently.
        </p>
      </div>

      <Card padding="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine name, doctor, or instructions…"
              className="min-h-[42px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-sm text-ink focus:border-secondary focus:outline-none"
            />
          </div>

          <select
            value={residentFilter}
            onChange={(e) => setResidentFilter(e.target.value)}
            aria-label="Filter by resident"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-secondary focus:outline-none"
          >
            <option value="">All Residents</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (Room {r.room_number})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[42px] rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-secondary focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <Loader label="Loading medications…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : medications.length === 0 ? (
        <EmptyState
          icon={Pill}
          title="No medications found"
          description="No medications match your current filters."
          action={
            isAdmin && residents.length > 0 ? (
              <Button onClick={openAdd}>
                <Plus className="h-4 w-4" /> Add Medication
              </Button>
            ) : null
          }
        />
      ) : (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-5 py-3.5">Resident</th>
                  <th className="px-5 py-3.5">Medicine &amp; Dosage</th>
                  <th className="px-5 py-3.5">Schedule</th>
                  <th className="px-5 py-3.5">Duration</th>
                  <th className="px-5 py-3.5">Status</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {medications.map((m) => (
                  <tr key={m.id} className="hover:bg-background/60">
                    <td className="px-5 py-4">
                      <Link
                        to={`/residents/${m.resident_id}`}
                        className="font-bold text-primary hover:underline"
                      >
                        {m.resident_name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {m.resident_code} • Room {m.room_number}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-ink">{m.medicine_name}</p>
                      <p className="text-xs text-ink-muted">
                        {m.dosage}
                        {m.prescribing_doctor ? ` • ${m.prescribing_doctor}` : ''}
                      </p>
                      {m.instructions && (
                        <p className="mt-0.5 text-xs text-secondary-dark">{m.instructions}</p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-xs font-semibold text-ink">{m.frequency}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(m.scheduled_times || []).map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary"
                          >
                            <Clock className="h-3 w-3" /> {formatTime12(t)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs text-ink-muted">
                      <p>From: {m.start_date}</p>
                      <p>To: {m.end_date || 'Ongoing'}</p>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={m.status === 'active' ? 'success' : 'neutral'}>
                        {m.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEdit(m)}>
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger-light"
                            onClick={() => setDeleteTarget(m)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add/Edit Medication Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Medication' : 'Add Medication'}
        subtitle="Link prescribed medicine and scheduled timings to a resident"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Select
            label="Resident"
            required
            value={form.resident_id}
            onChange={(e) => setForm({ ...form, resident_id: e.target.value })}
            disabled={!!editing}
          >
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.resident_id} • Room {r.room_number})
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Medicine Name"
              required
              value={form.medicine_name}
              onChange={(e) => setForm({ ...form, medicine_name: e.target.value })}
              placeholder="e.g., Metformin"
            />
            <Input
              label="Dosage"
              required
              value={form.dosage}
              onChange={(e) => setForm({ ...form, dosage: e.target.value })}
              placeholder="e.g., 500 mg (1 tablet)"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Frequency"
              value={form.frequency}
              onChange={(e) => handleFrequencyChange(e.target.value)}
            >
              {Object.keys(FREQUENCY_TIME_DEFAULTS).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">
              Scheduled Time(s) <span className="text-danger">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {form.scheduled_times.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/20 bg-primary-50 px-3 py-1.5 text-sm font-semibold text-primary"
                >
                  {formatTime12(t)}
                  {form.scheduled_times.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTimeSlot(t)}
                      className="text-ink-muted hover:text-danger"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="min-h-[40px] rounded-xl border border-border bg-surface px-3 text-sm text-ink"
              />
              <Button type="button" size="sm" variant="outline" onClick={addTimeSlot}>
                + Add Time
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
            />
            <Input
              label="End Date (Optional)"
              type="date"
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
            />
          </div>

          <Input
            label="Prescribing Doctor (Optional)"
            value={form.prescribing_doctor}
            onChange={(e) => setForm({ ...form, prescribing_doctor: e.target.value })}
            placeholder="e.g., Dr. Priya Nair"
          />

          <Textarea
            label="Additional Instructions (Optional)"
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            placeholder="e.g., Take after breakfast with water"
            rows={2}
          />

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Save Changes' : 'Add Medication'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        confirmVariant="danger"
        confirmLabel="Delete Medication"
        title="Delete Medication"
        message={`Delete ${deleteTarget?.medicine_name} for ${deleteTarget?.resident_name}? If administration records exist, set status to Inactive instead.`}
      />
    </div>
  );
}
