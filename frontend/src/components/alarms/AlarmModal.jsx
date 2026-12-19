import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, CheckSquare, BellOff, Clock, AlertTriangle } from 'lucide-react';
import { Modal, Button, Badge } from '../ui';
import { useMedicationAlarms } from '../../context/AlarmContext';
import { formatTime12 } from '../../utils/formatters';

export default function AlarmModal() {
  const navigate = useNavigate();
  const { activeAlarm, acknowledgeAlarm, snoozeAlarm } = useMedicationAlarms();

  if (!activeAlarm) return null;

  // Group doses by resident
  const grouped = {};
  for (const d of activeAlarm.doses || []) {
    if (!grouped[d.resident_id]) {
      grouped[d.resident_id] = {
        resident_name: d.resident_name,
        room_number: d.room_number,
        doses: [],
      };
    }
    grouped[d.resident_id].doses.push(d);
  }

  return (
    <Modal
      open={!!activeAlarm}
      onClose={acknowledgeAlarm}
      maxWidth="max-w-xl"
      title={
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              activeAlarm.isEscalation
                ? 'bg-danger-light text-danger'
                : 'bg-warning-light text-warning-dark'
            }`}
          >
            {activeAlarm.isEscalation ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <AlarmClock className="h-5 w-5" />
            )}
          </span>
          <span>
            {activeAlarm.isEscalation ? 'Overdue Medication Alert' : 'Medication Due Now'}
          </span>
        </div>
      }
      subtitle={`Scheduled around ${formatTime12(activeAlarm.time)} IST — ${activeAlarm.doses.length} dose(s) pending`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-ink-muted">Snooze:</span>
            {[5, 10, 15].map((m) => (
              <Button key={m} variant="outline" size="sm" onClick={() => snoozeAlarm(m)}>
                <Clock className="h-3.5 w-3.5" /> {m}m
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={acknowledgeAlarm}>
              <BellOff className="h-4 w-4" /> Acknowledge
            </Button>
            <Button
              variant={activeAlarm.isEscalation ? 'danger' : 'primary'}
              size="sm"
              onClick={() => {
                acknowledgeAlarm();
                navigate('/checklist');
              }}
            >
              <CheckSquare className="h-4 w-4" /> Go to Checklist
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        {Object.values(grouped).map((g) => (
          <div
            key={`${g.resident_name}_${g.room_number}`}
            className={`rounded-xl border p-3.5 ${
              activeAlarm.isEscalation
                ? 'border-danger/30 bg-danger-light/40'
                : 'border-border bg-background/70'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="font-bold text-primary">{g.resident_name}</p>
              <Badge variant="primary">Room {g.room_number}</Badge>
            </div>
            <ul className="space-y-1.5">
              {g.doses.map((d) => (
                <li
                  key={d.slot_key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm border border-border"
                >
                  <div>
                    <span className="font-semibold text-ink">{d.medicine_name}</span>{' '}
                    <span className="text-ink-muted">({d.dosage})</span>
                    {d.instructions && (
                      <p className="text-xs text-ink-muted">{d.instructions}</p>
                    )}
                  </div>
                  <Badge variant={d.minutes_until_due <= -30 ? 'danger' : 'warning'}>
                    {formatTime12(d.scheduled_time)}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="text-xs text-ink-muted">
          Acknowledging stops the alarm sound for this dose only; it does not mark the medicine as administered.
        </p>
      </div>
    </Modal>
  );
}
