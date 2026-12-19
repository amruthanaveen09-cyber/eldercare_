import React, { useState, useEffect, useCallback } from 'react';
import {
  PhoneCall,
  Ambulance,
  Stethoscope,
  Copy,
  Plus,
  Edit2,
  Trash2,
  Search,
  MapPin,
  ShieldAlert,
  ClipboardPlus,
} from 'lucide-react';
import {
  Card,
  Badge,
  Button,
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
import { doctorService, emergencyService, residentService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatAvailability, formatDateTimeIST } from '../utils/formatters';

const INITIAL_DOC_FORM = {
  name: '',
  qualification: '',
  specialisation: '',
  role: 'onboard',
  phone: '',
  alternate_phone: '',
  email: '',
  hospital: '',
  is_primary: false,
  notes: '',
};

export default function EmergencyDoctorsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [emergencyInfo, setEmergencyInfo] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [logs, setLogs] = useState([]);
  const [residents, setResidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [onDutyOnly, setOnDutyOnly] = useState(false);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [docForm, setDocForm] = useState(INITIAL_DOC_FORM);
  const [savingDoc, setSavingDoc] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logForm, setLogForm] = useState({ doctor_id: '', resident_id: '', notes: '' });
  const [savingLog, setSavingLog] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [infoRes, docRes, logsRes, resData] = await Promise.all([
        emergencyService.info(),
        doctorService.list({
          search: search.trim() || undefined,
          on_duty: onDutyOnly ? 'true' : undefined,
        }),
        emergencyService.logs(),
        residentService.list(),
      ]);
      setEmergencyInfo(infoRes);
      setDoctors(docRes.doctors || []);
      setLogs(logsRes || []);
      setResidents(resData.residents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load emergency doctor directory.'));
    } finally {
      setLoading(false);
    }
  }, [search, onDutyOnly]);

  useEffect(() => {
    const t = setTimeout(loadData, 180);
    return () => clearTimeout(t);
  }, [loadData]);

  const copyPhone = async (phone) => {
    try {
      await navigator.clipboard.writeText(phone);
      toast.success(`Copied ${phone} to clipboard.`);
    } catch {
      toast.info(`Phone: ${phone}`);
    }
  };

  const openAddDoc = () => {
    setEditingDoc(null);
    setDocForm(INITIAL_DOC_FORM);
    setDocModalOpen(true);
  };

  const openEditDoc = (d) => {
    setEditingDoc(d);
    setDocForm({
      name: d.name || '',
      qualification: d.qualification || '',
      specialisation: d.specialisation || '',
      role: d.role || 'onboard',
      phone: d.phone || '',
      alternate_phone: d.alternate_phone || '',
      email: d.email || '',
      hospital: d.hospital || '',
      is_primary: !!d.is_primary,
      notes: d.notes || '',
    });
    setDocModalOpen(true);
  };

  const handleSaveDoc = async (e) => {
    e.preventDefault();
    setSavingDoc(true);
    try {
      const payload = {
        ...docForm,
        availability: editingDoc?.availability?.length
          ? editingDoc.availability
          : [
              { day: 'Mon', start: '09:00', end: '18:00' },
              { day: 'Tue', start: '09:00', end: '18:00' },
              { day: 'Wed', start: '09:00', end: '18:00' },
              { day: 'Thu', start: '09:00', end: '18:00' },
              { day: 'Fri', start: '09:00', end: '18:00' },
              { day: 'Sat', start: '09:00', end: '14:00' },
            ],
      };
      if (editingDoc) {
        await doctorService.update(editingDoc.id, payload);
        toast.success('Doctor details updated.');
      } else {
        await doctorService.create(payload);
        toast.success('Doctor added to emergency directory.');
      }
      setDocModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save doctor details.'));
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!deleteTarget) return;
    setDeletingDoc(true);
    try {
      await doctorService.remove(deleteTarget.id);
      toast.success('Doctor removed from directory.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not remove doctor.'));
    } finally {
      setDeletingDoc(false);
    }
  };

  const handleLogCall = async (e) => {
    e.preventDefault();
    setSavingLog(true);
    try {
      await emergencyService.logCall(logForm);
      toast.success('Emergency call logged.');
      setLogModalOpen(false);
      setLogForm({ doctor_id: '', resident_id: '', notes: '' });
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to log emergency call.'));
    } finally {
      setSavingLog(false);
    }
  };

  const nums = emergencyInfo?.emergency_numbers || { ambulance: '108', emergency: '112' };
  const onDutyDoc = emergencyInfo?.on_duty_doctor;
  const hosp = emergencyInfo?.hospital;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Onboard Doctors & Emergency Contacts"
        subtitle="Immediate access to on-duty doctors, ambulance numbers, and emergency call logs"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setLogForm({
                  doctor_id: onDutyDoc?.id || doctors[0]?.id || '',
                  resident_id: '',
                  notes: '',
                });
                setLogModalOpen(true);
              }}
            >
              <ClipboardPlus className="h-4 w-4" /> Log Emergency Call
            </Button>
            {isAdmin && (
              <Button variant="primary" onClick={openAddDoc}>
                <Plus className="h-4 w-4" /> Add Doctor
              </Button>
            )}
          </div>
        }
      />

      {/* Immediate Emergency Banner */}
      <Card className="border-danger/30 bg-danger-light/30">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center gap-2 text-danger-dark">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-lg font-bold">Immediate Emergency Numbers</h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <a
                href={`tel:${nums.ambulance}`}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-danger px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-danger-dark"
              >
                <Ambulance className="h-5 w-5" /> Ambulance {nums.ambulance}
              </a>
              <a
                href={`tel:${nums.emergency}`}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-light"
              >
                <PhoneCall className="h-5 w-5" /> Helpline {nums.emergency}
              </a>
            </div>
            {hosp?.name && (
              <p className="flex items-start gap-1.5 text-xs text-ink">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <span>
                  <strong>Tie-up Hospital:</strong> {hosp.name}
                  {hosp.address ? ` — ${hosp.address}` : ''}
                  {hosp.phone ? ` (${hosp.phone})` : ''}
                </span>
              </p>
            )}
          </div>

          <div className="lg:col-span-7">
            {onDutyDoc ? (
              <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary">
                      <Stethoscope className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-secondary-dark">
                        Primary On-Duty Contact
                      </p>
                      <h3 className="text-lg font-bold text-primary">{onDutyDoc.name}</h3>
                      <p className="text-xs text-ink-muted">
                        {onDutyDoc.specialisation} • {onDutyDoc.qualification}
                      </p>
                    </div>
                  </div>
                  <Badge variant={onDutyDoc.on_duty ? 'success' : 'warning'}>
                    {onDutyDoc.on_duty ? 'On Duty Now' : 'On Call'}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={`tel:${onDutyDoc.phone}`}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-success px-4 py-2 text-sm font-bold text-white hover:bg-success-dark"
                  >
                    <PhoneCall className="h-4 w-4" /> Call {onDutyDoc.phone}
                  </a>
                  <Button variant="outline" onClick={() => copyPhone(onDutyDoc.phone)}>
                    <Copy className="h-4 w-4" /> Copy
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">No primary on-duty doctor configured.</p>
            )}
          </div>
        </div>
      </Card>

      {/* Search & Filter */}
      <Card padding="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor name, specialisation, or hospital…"
              className="min-h-[42px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-sm text-ink focus:border-secondary focus:outline-none"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-muted">
            <input
              type="checkbox"
              checked={onDutyOnly}
              onChange={(e) => setOnDutyOnly(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary"
            />
            Show On-Duty Now only
          </label>
        </div>
      </Card>

      {/* Doctors Grid */}
      {loading ? (
        <Loader label="Loading doctor directory…" />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No doctors found"
          description="No doctors match your current filter."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {doctors.map((d) => (
            <Card key={d.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-primary">{d.name}</h3>
                      {d.is_primary && <Badge variant="primary">Primary</Badge>}
                    </div>
                    <p className="text-sm font-medium text-secondary-dark">
                      {d.specialisation} • {d.qualification}
                    </p>
                  </div>
                  <Badge variant={d.on_duty ? 'success' : 'neutral'}>
                    {d.on_duty ? 'On Duty Now' : d.role === 'onboard' ? 'Onboard' : 'On Call'}
                  </Badge>
                </div>

                <div className="mt-3 space-y-1.5 rounded-xl border border-border bg-background p-3 text-xs">
                  <p>
                    <strong className="text-ink">Primary Phone:</strong> {d.phone}
                  </p>
                  {d.alternate_phone && (
                    <p>
                      <strong className="text-ink">Alternate:</strong> {d.alternate_phone}
                    </p>
                  )}
                  {d.hospital && (
                    <p>
                      <strong className="text-ink">Hospital / Clinic:</strong> {d.hospital}
                    </p>
                  )}
                  <p>
                    <strong className="text-ink">Availability:</strong> {formatAvailability(d.availability)}
                  </p>
                  {d.notes && (
                    <p className="text-ink-muted">
                      <strong className="text-ink">Emergency Notes:</strong> {d.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${d.phone}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-success px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-success-dark"
                  >
                    <PhoneCall className="h-4 w-4" /> Call
                  </a>
                  <Button size="sm" variant="outline" onClick={() => copyPhone(d.phone)}>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEditDoc(d)}>
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger hover:bg-danger-light"
                      onClick={() => setDeleteTarget(d)}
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

      {/* Recent Emergency Call Logs */}
      <Card>
        <h2 className="text-lg font-bold text-primary">Recent Emergency Call Logs</h2>
        <p className="mb-3 text-xs text-ink-muted">Accountability record of emergency medical calls</p>
        {logs.length === 0 ? (
          <p className="text-sm text-ink-muted">No emergency calls logged yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {logs.slice(0, 8).map((l) => (
              <div key={l.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  <span className="font-bold text-primary">{l.doctor_name}</span>
                  {l.resident_name && (
                    <span className="text-ink-muted"> • Re: {l.resident_name}</span>
                  )}
                  <p className="text-xs text-ink-muted">{l.notes}</p>
                </div>
                <div className="text-xs text-ink-muted sm:text-right">
                  <p className="font-medium text-ink">{l.caregiver_name}</p>
                  <p>{formatDateTimeIST(l.called_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Add/Edit Doctor Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={editingDoc ? 'Edit Doctor Details' : 'Add Onboard / On-Call Doctor'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Doctor Name"
              required
              value={docForm.name}
              onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
              placeholder="Dr. Priya Nair"
            />
            <Input
              label="Qualification"
              required
              value={docForm.qualification}
              onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })}
              placeholder="MBBS, MD (Geriatrics)"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Specialisation"
              required
              value={docForm.specialisation}
              onChange={(e) => setDocForm({ ...docForm, specialisation: e.target.value })}
              placeholder="Geriatrician"
            />
            <Select
              label="Role"
              value={docForm.role}
              onChange={(e) => setDocForm({ ...docForm, role: e.target.value })}
            >
              <option value="onboard">Onboard Doctor</option>
              <option value="on_call">On-Call Specialist</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Emergency Phone"
              required
              value={docForm.phone}
              onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
              placeholder="+91 98450 11223"
            />
            <Input
              label="Alternate Phone"
              value={docForm.alternate_phone}
              onChange={(e) => setDocForm({ ...docForm, alternate_phone: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Email (Optional)"
              type="email"
              value={docForm.email}
              onChange={(e) => setDocForm({ ...docForm, email: e.target.value })}
            />
            <Input
              label="Hospital / Clinic"
              value={docForm.hospital}
              onChange={(e) => setDocForm({ ...docForm, hospital: e.target.value })}
            />
          </div>

          <Textarea
            label="Emergency Protocol / Notes"
            value={docForm.notes}
            onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })}
            rows={2}
          />

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={docForm.is_primary}
              onChange={(e) => setDocForm({ ...docForm, is_primary: e.target.checked })}
              className="h-4 w-4 rounded border-border text-primary"
            />
            Mark as Primary Emergency Doctor
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="outline" onClick={() => setDocModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingDoc}>
              {editingDoc ? 'Save Changes' : 'Add Doctor'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Emergency Call Modal */}
      <Modal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        title="Log Emergency Medical Call"
      >
        <form onSubmit={handleLogCall} className="space-y-4">
          <Select
            label="Doctor Contacted"
            required
            value={logForm.doctor_id}
            onChange={(e) => setLogForm({ ...logForm, doctor_id: e.target.value })}
          >
            <option value="">Select doctor…</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.specialisation})
              </option>
            ))}
          </Select>

          <Select
            label="Resident (Optional)"
            value={logForm.resident_id}
            onChange={(e) => setLogForm({ ...logForm, resident_id: e.target.value })}
          >
            <option value="">General / Not resident-specific</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (Room {r.room_number})
              </option>
            ))}
          </Select>

          <Textarea
            label="Call Notes / Situation"
            required
            value={logForm.notes}
            onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
            placeholder="Describe the emergency and doctor's guidance…"
            rows={3}
          />

          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setLogModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={savingLog}>
              Save Call Log
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteDoc}
        loading={deletingDoc}
        confirmVariant="danger"
        confirmLabel="Remove Doctor"
        title="Remove Doctor"
        message={`Remove ${deleteTarget?.name} from the emergency directory?`}
      />
    </div>
  );
}
