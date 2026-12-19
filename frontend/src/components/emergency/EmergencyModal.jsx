import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Ambulance, MapPin, Stethoscope, ArrowRight, ShieldAlert } from 'lucide-react';
import { Modal, Button, Badge, Loader, ErrorState } from '../ui';
import { emergencyService } from '../../services/careService';
import { getApiErrorMessage } from '../../services/api';

export default function EmergencyModal({ open, onClose }) {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await emergencyService.info();
      setInfo(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load emergency contacts.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const doc = info?.on_duty_doctor;
  const nums = info?.emergency_numbers || { ambulance: '108', emergency: '112' };
  const hosp = info?.hospital;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-lg"
      title={
        <div className="flex items-center gap-2 text-danger-dark">
          <ShieldAlert className="h-5 w-5 text-danger" />
          <span>Emergency Contacts</span>
        </div>
      }
      subtitle="Immediate one-tap access to ambulance and on-duty doctor"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onClose();
              navigate('/emergency');
            }}
          >
            Open Full Directory <ArrowRight className="h-4 w-4" />
          </Button>
        </>
      }
    >
      {loading ? (
        <Loader label="Loading emergency contacts…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href={`tel:${nums.ambulance}`}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-danger px-4 py-3 font-bold text-white shadow-sm transition-colors hover:bg-danger-dark"
            >
              <Ambulance className="h-5 w-5" /> Ambulance: {nums.ambulance}
            </a>
            <a
              href={`tel:${nums.emergency}`}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-primary px-4 py-3 font-bold text-white shadow-sm transition-colors hover:bg-primary-light"
            >
              <Phone className="h-5 w-5" /> Emergency: {nums.emergency}
            </a>
          </div>

          {doc && (
            <div className="rounded-xl border border-danger/25 bg-danger-light/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-primary" />
                    <span className="font-bold text-primary">{doc.name}</span>
                  </div>
                  <p className="text-sm text-ink-muted">
                    {doc.specialisation} • {doc.qualification}
                  </p>
                </div>
                <Badge variant={doc.on_duty ? 'success' : 'neutral'}>
                  {doc.on_duty ? 'On duty now' : 'Off duty'}
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`tel:${doc.phone}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-success px-4 py-2 text-sm font-bold text-white hover:bg-success-dark"
                >
                  <Phone className="h-4 w-4" /> Call {doc.phone}
                </a>
                {doc.alternate_phone && (
                  <a
                    href={`tel:${doc.alternate_phone}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-primary-50"
                  >
                    Alt: {doc.alternate_phone}
                  </a>
                )}
              </div>
            </div>
          )}

          {hosp?.name && (
            <div className="rounded-xl border border-border bg-background p-3.5 text-sm">
              <p className="font-bold text-primary">{hosp.name}</p>
              {hosp.address && <p className="mt-0.5 text-ink-muted">{hosp.address}</p>}
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                {hosp.phone && (
                  <a href={`tel:${hosp.phone}`} className="inline-flex items-center gap-1 font-semibold text-secondary-dark hover:underline">
                    <Phone className="h-4 w-4" /> {hosp.phone}
                  </a>
                )}
                {hosp.map_url && (
                  <a
                    href={hosp.map_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <MapPin className="h-4 w-4" /> Get Directions
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
