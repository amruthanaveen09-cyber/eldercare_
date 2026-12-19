import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  Phone,
  AlertTriangle,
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
import { residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const INITIAL_FORM = {
  name: '',
  age: '',
  gender: 'Female',
  room_number: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  allergies: '',
  medical_notes: '',
};

export default function ResidentsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadResidents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await residentService.list({
        search: search.trim() || undefined,
        include_archived: showArchived ? 'true' : undefined,
      });
      setResidents(data.residents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load residents.'));
    } finally {
      setLoading(false);
    }
  }, [search, showArchived]);

  useEffect(() => {
    const t = setTimeout(loadResidents, 200);
    return () => clearTimeout(t);
  }, [loadResidents]);

  const openAdd = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({
      name: r.name || '',
      age: r.age ?? '',
      gender: r.gender || 'Female',
      room_number: r.room_number || '',
      emergency_contact_name: r.emergency_contact?.name || '',
      emergency_contact_phone: r.emergency_contact?.phone || '',
      allergies: r.allergies || '',
      medical_notes: r.medical_notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        age: Number(form.age),
        gender: form.gender,
        room_number: form.room_number.trim(),
        emergency_contact: {
          name: form.emergency_contact_name.trim(),
          phone: form.emergency_contact_phone.trim(),
        },
        allergies: form.allergies.trim(),
        medical_notes: form.medical_notes.trim(),
      };
      if (editing) {
        await residentService.update(editing.id, payload);
        toast.success('Resident details updated.');
      } else {
        await residentService.create(payload);
        toast.success('New resident registered.');
      }
      setFormOpen(false);
      await loadResidents();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save resident.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await residentService.remove(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.name}.`);
      setDeleteTarget(null);
      await loadResidents();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Cannot delete resident.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Residents"
        subtitle="Manage elderly resident profiles, rooms, emergency contacts, and assigned medicines"
        actions={
          isAdmin && (
            <Button variant="primary" onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add Resident
            </Button>
          )
        }
      />

      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by resident name, ID (EC-R-…), or room…"
              className="min-h-[42px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-sm text-ink focus:border-secondary focus:outline-none"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-muted">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-secondary"
            />
            Show archived residents
          </label>
        </div>
      </Card>

      {loading ? (
        <Loader label="Loading residents…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadResidents} />
      ) : residents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No residents found"
          description={
            search
              ? 'No residents match your search query.'
              : 'Get started by registering the first resident.'
          }
          action={
            isAdmin && !search ? (
              <Button onClick={openAdd}>
                <Plus className="h-4 w-4" /> Add Resident
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {residents.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between transition-shadow hover:shadow-card-hover">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wide text-secondary-dark">
                      {r.resident_id}
                    </span>
                    <h3 className="mt-0.5 text-lg font-bold text-primary">{r.name}</h3>
                    <p className="text-sm text-ink-muted">
                      {r.age} yrs • {r.gender} • Room {r.room_number}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant="primary">{r.active_medications_count ?? 0} Active Meds</Badge>
                    <Badge variant="secondary">{r.medical_reports_count ?? 0} Reports</Badge>
                    {r.is_archived && <Badge variant="neutral">Archived</Badge>}
                  </div>
                </div>

                {r.allergies && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-light px-3 py-2 text-xs text-warning-dark">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Allergies:</strong> {r.allergies}
                    </span>
                  </div>
                )}

                <div className="mt-3 rounded-xl border border-border bg-background px-3 py-2.5 text-xs">
                  <p className="font-semibold text-ink">Emergency Contact</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-ink-muted">
                    <Phone className="h-3.5 w-3.5 text-secondary-dark" />
                    {r.emergency_contact?.name} • {r.emergency_contact?.phone}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <Link to={`/residents/${r.id}`}>
                  <Button size="sm" variant="outline">
                    <Eye className="h-4 w-4" /> View Profile
                  </Button>
                </Link>
                {isAdmin && (
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(r)} aria-label="Edit resident">
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-light"
                      onClick={() => setDeleteTarget(r)}
                      aria-label="Delete resident"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Resident Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Resident' : 'Register New Resident'}
        subtitle={
          editing
            ? `Updating profile for ${editing.resident_id}`
            : 'Resident ID will be automatically generated'
        }
        maxWidth="max-w-xl"
      >
        <form id="resident-form" onSubmit={handleSave} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g., Lakshmi Devi"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Age"
              type="number"
              min={40}
              max={120}
              required
              value={form.age}
              onChange={(e) => setForm({ ...form, age: e.target.value })}
            />
            <Select
              label="Gender"
              required
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </Select>
            <Input
              label="Room Number"
              required
              value={form.room_number}
              onChange={(e) => setForm({ ...form, room_number: e.target.value })}
              placeholder="e.g., 102"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Emergency Contact Name"
              required
              value={form.emergency_contact_name}
              onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
              placeholder="e.g., Suresh Kumar (Son)"
            />
            <Input
              label="Emergency Contact Phone"
              required
              value={form.emergency_contact_phone}
              onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </div>

          <Input
            label="Known Allergies (Optional)"
            value={form.allergies}
            onChange={(e) => setForm({ ...form, allergies: e.target.value })}
            placeholder="e.g., Penicillin, Sulfa drugs"
          />

          <Textarea
            label="Relevant Medical Notes (Optional)"
            value={form.medical_notes}
            onChange={(e) => setForm({ ...form, medical_notes: e.target.value })}
            placeholder="e.g., Type 2 Diabetes, mild hypertension"
            rows={2}
          />

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Save Changes' : 'Register Resident'}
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
        confirmLabel="Delete Resident"
        title="Delete Resident"
        message={`Are you sure you want to delete ${deleteTarget?.name} (${deleteTarget?.resident_id})? Residents with existing medication or administration history cannot be deleted and should be archived instead.`}
      />
    </div>
  );
}
